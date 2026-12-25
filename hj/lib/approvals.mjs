// Plan 041 S4: the host-side owner-approval ledger.
//
// Submitting an application, signing a declaration, signing in, creating an account, sharing a one-time code,
// resetting a password, a mail action, an email or message in the person's name, or a standing-rule change needs the owner's own yes. The model can never approve
// itself: the owner's Allow in the app calls decideApproval on the host,
// which mints one single-use grant bound to the action's type, payload hash and any role, site, pack or declaration
// labels. Every request, grant, decline, revoke and spend is appended to campaign/actions/approvals.jsonl; old lines
// are never rewritten. Reads and checks fail closed: a missing file is an empty open ledger, while a corrupt,
// unreadable or inconsistent ledger closes it and refuses every action.
//
//   requestApproval(root, input)   -> { ok: true, request } (throws on bad input or a closed ledger)
//   decideApproval(root, input)    -> { ok: true, decision, request, grant?, declined? } | { ok: false, reason }
//   verifyGrant(root, binding)     -> { ok: true, grant } | { ok: false, reason, closed? }
//   consumeGrant(root, binding)    -> { ok: true, grant } | { ok: false, reason } (throws on a closed ledger)
//   revokeGrant(root, input)       -> { ok: true, grant } | { ok: false, reason }
//   readApprovals(root, { now })   -> { schema, state, valid, closed, requests, pending, grants, history, error? }
//
// Plan 042 hardening: the ledger sits in the person folder, which Hax can write, so a grant counts only when the
// owner's register (outside that folder) holds the same grant as still active. Spends and revocations are recorded
// there too, so deleting a ledger line never brings a used grant back.
//
// Only decideApproval mints a grant, and only from a pending request that is still unexpired. A refusal result leaves
// the ledger untouched; writers take the ledger lock and re-check before appending, so two callers cannot both spend
// or both decide one request. A corrupt ledger throws from every writer, and verifyGrant refuses with closed: true.
import { createHash, randomBytes } from 'node:crypto'
import { appendFileSync, lstatSync, mkdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { paths } from './root.mjs'
import { withLock } from './lock.mjs'
import { allowSigninSite } from './signin-rules.mjs'
import { CODE_PURPOSES, REFERENCE_RE } from './code-vault.mjs'
import { recordOwner, ownerSays } from './owner-register.mjs'

export const APPROVALS_FILE = 'campaign/actions/approvals.jsonl'
export const APPROVALS_SCHEMA = 'hax.approvals/1'
export const APPROVAL_TYPES = Object.freeze(['submit', 'declaration', 'sign_in', 'mail_action', 'standing_rule', 'signup', 'code_share', 'reset', 'send'])
export const APPROVAL_EVENTS = Object.freeze(['requested', 'granted', 'declined', 'revoked', 'spent'])
// Pending card lifetimes. A grant minted by decideApproval gets a fresh lifetime of its type's default unless ttl_ms
// is passed; standing_rule is longer because a standing change is not a one-off send.
export const DEFAULT_TTL_MS = Object.freeze({
  submit: 15 * 60_000, declaration: 15 * 60_000, mail_action: 15 * 60_000, sign_in: 2 * 60_000, standing_rule: 60 * 60_000,
  signup: 2 * 60_000, code_share: 2 * 60_000, reset: 2 * 60_000, send: 15 * 60_000,
})

const BINDING_KEYS = Object.freeze(['app_id', 'role', 'site', 'host', 'pack_hash', 'declaration_labels', 'origin', 'reference', 'purpose'])
const VERIFY_KEYS = Object.freeze(['grant_id', 'id', 'type', 'payload', 'payload_hash', 'now', ...BINDING_KEYS])
const COMMON_FIELDS = Object.freeze(['schema', 'event', 'id', 'at'])
const FIELDS = Object.freeze({
  requested: Object.freeze([...COMMON_FIELDS, 'type', 'summary', 'payload', 'payload_hash', 'requested_at', 'expires_at', 'single_use', 'by', 'reason', ...BINDING_KEYS]),
  granted: Object.freeze([...COMMON_FIELDS, 'grant_id', 'type', 'summary', 'payload_hash', 'issued_at', 'expires_at', 'single_use', 'by', ...BINDING_KEYS]),
  declined: Object.freeze([...COMMON_FIELDS, 'declined_at', 'by', 'reason']),
  revoked: Object.freeze([...COMMON_FIELDS, 'grant_id', 'by', 'reason']),
  spent: Object.freeze([...COMMON_FIELDS, 'grant_id']),
})
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/
const HASH = /^[0-9a-f]{64}$/
const SAFE_ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,239}$/
const CONTROL = /[\u0000-\u001f\u007f]/
const CONTROL_RUN = /[\u0000-\u001f\u007f]+/g
const MAX = Object.freeze({ summary: 240, label: 120, reason: 500, labels: 200, labelText: 2000, binding: 1000 })

const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const fileOf = (root) => join(paths(root).root, ...APPROVALS_FILE.split('/'))
const sha256 = (text) => createHash('sha256').update(text, 'utf8').digest('hex')
const noMs = (date) => date.toISOString().replace(/\.\d{3}Z$/, 'Z')
const cleanText = (v) => String(v ?? '').replace(CONTROL_RUN, ' ').replace(/\s+/g, ' ').trim()
const isLabel = (v) => typeof v === 'string' && v.trim() !== '' && v.trim().length <= MAX.label && !CONTROL.test(v)
const isSummary = (v) => typeof v === 'string' && v.trim() !== '' && v.length <= MAX.summary && !CONTROL.test(v)
const isReason = (v) => typeof v === 'string' && v.trim() !== '' && v.length <= MAX.reason && !CONTROL.test(v)
const isId = (v) => typeof v === 'string' && SAFE_ID.test(v)
const isHash = (v) => typeof v === 'string' && HASH.test(v)
const newId = (prefix) => `${prefix}_${randomBytes(9).toString('hex')}`

/** Stable JSON for hashing: object keys sorted at every level, arrays kept in order, undefined dropped. */
function canonical(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value)
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`
  return `{${Object.keys(value).filter((k) => value[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`).join(',')}}`
}

/** What the owner's register holds for one grant: the exact minted line, as a digest. */
const sealOf = (event) => ({ state: 'active', digest: sha256(canonical(event)) })

/** sha256 of the canonical JSON of a payload. Key order never changes the digest. */
export function payloadHash(payload) { return sha256(canonical(payload)) }

function toDate(value, what = 'now') {
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) throw new Error(`approvals: ${what} must be a date, an ISO time or epoch milliseconds`)
  return date
}
const nowDate = (value) => (value === undefined ? new Date() : toDate(value))
const isoMs = (value) => (typeof value === 'string' && ISO.test(value) ? Date.parse(value) : NaN)
const isIso = (value) => Number.isFinite(isoMs(value))

function writeLabel(value, what) {
  if (typeof value !== 'string' || !cleanText(value)) throw new Error(`approvals: ${what} must be a non-empty label`)
  const text = cleanText(value)
  if (text.length > MAX.label) throw new Error(`approvals: ${what} is longer than ${MAX.label} characters`)
  return text
}
function writeSummary(value) {
  if (typeof value !== 'string' || !cleanText(value)) throw new Error('approvals: summary must be plain one-line words')
  const text = cleanText(value)
  if (text.length > MAX.summary) throw new Error(`approvals: summary is longer than ${MAX.summary} characters`)
  return text
}
function writeReason(value) {
  if (value === undefined || value === null) return undefined
  if (typeof value !== 'string') throw new Error('approvals: reason must be text')
  const text = cleanText(value)
  if (!text) return undefined
  if (text.length > MAX.reason) throw new Error(`approvals: reason is longer than ${MAX.reason} characters`)
  return text
}
function writeTtl(value) {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value <= 0) throw new Error('approvals: ttl_ms must be a positive whole number of milliseconds')
  return value
}
function writePayload(payload) {
  if (payload === undefined) return {}
  if (!isPlainObject(payload)) throw new Error('approvals: payload must be a JSON object')
  let stored
  try { stored = JSON.parse(JSON.stringify(payload)) } catch (err) { throw new Error(`approvals: payload must be plain JSON (${err?.message ?? err})`) }
  if (!isPlainObject(stored)) throw new Error('approvals: payload must be a JSON object')
  return stored
}
function expiryOf(at, ttl) {
  const expires = new Date(at.getTime() + ttl)
  if (Number.isNaN(expires.getTime())) throw new Error('approvals: expiry is outside the supported date range')
  if (isoMs(noMs(expires)) <= isoMs(noMs(at))) throw new Error('approvals: expiry must fall in a whole second after now')
  return noMs(expires)
}

/** An exact HTTPS origin: lower-case scheme and host, optional port, no path, query, fragment or user name. */
function exactOriginValue(value) {
  if (typeof value !== 'string' || !value || value.length > 300 || value !== value.trim()) return null
  let url
  try { url = new URL(value) } catch { return null }
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || url.pathname !== '/') return null
  if (url.origin !== value) return null
  const host = url.hostname
  if (!host || host.length > 253 || host.endsWith('.') || host.startsWith('.') || host.includes('..')) return null
  for (const label of host.split('.')) {
    if (label.length > 63 || !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(label)) return null
  }
  return url.origin
}

/** The reason a malformed binding value is refused, or null when it is fine. */
export function bindingProblem(key, value) {
  if (key === 'origin') {
    return exactOriginValue(value) === null ? 'origin must be an exact HTTPS origin such as https://jobs.example.com or https://jobs.example.com:8443, with no path or query' : null
  }
  if (key === 'reference') {
    return typeof value === 'string' && REFERENCE_RE.test(value) ? null : 'reference must be an opaque one-time code reference shaped like [credential:<uuid>]'
  }
  if (key === 'purpose') {
    return typeof value === 'string' && CODE_PURPOSES.includes(value) ? null : 'purpose must be one of one_time, reset'
  }
  if (key === 'declaration_labels') {
    if (!Array.isArray(value)) return 'declaration_labels must be a list of labels'
    if (value.length > MAX.labels) return `declaration_labels has more than ${MAX.labels} labels`
    for (let i = 0; i < value.length; i += 1) {
      if (typeof value[i] !== 'string' || !value[i].trim()) return `declaration_labels[${i}] must be non-empty text`
      if (value[i].trim().length > MAX.labelText || CONTROL.test(value[i])) return `declaration_labels[${i}] is not plain text of at most ${MAX.labelText} characters`
    }
    return null
  }
  if (typeof value !== 'string' || !value.trim()) return `${key} must be a non-empty string`
  if (value.trim().length > MAX.binding || CONTROL.test(value)) return `${key} is not plain text of at most ${MAX.binding} characters`
  return null
}
const normalizeBinding = (key, value) => {
  if (key === 'declaration_labels') return value.map((item) => item.trim())
  if (key === 'origin' || key === 'reference' || key === 'purpose') return value
  return value.trim()
}
const sameBinding = (key, want, got) => (key === 'declaration_labels' ? Array.isArray(want) && Array.isArray(got) && want.length === got.length && want.every((item, i) => item === got[i]) : want === got)
const bindingsOf = (event) => Object.fromEntries(BINDING_KEYS.filter((key) => event[key] !== undefined).map((key) => [key, Array.isArray(event[key]) ? [...event[key]] : event[key]]))

/** The ledger text, or a clear missing/invalid signal. A dangling symlink or directory is invalid, not missing. */
function loadText(root) {
  const file = fileOf(root)
  try { return { kind: 'ok', text: readFileSync(file, 'utf8') } } catch (err) {
    if (err?.code === 'ENOENT') {
      try { lstatSync(file) } catch (entryErr) { if (entryErr?.code === 'ENOENT') return { kind: 'missing' } }
      return { kind: 'invalid', error: `${APPROVALS_FILE} cannot be read (${err?.message ?? err})` }
    }
    return { kind: 'invalid', error: `${APPROVALS_FILE} cannot be read (${err?.message ?? err})` }
  }
}

function parseLines(text) {
  const entries = []
  const rows = text.replace(/^\uFEFF/, '').split(/\r?\n/)
  for (let i = 0; i < rows.length; i += 1) {
    if (!rows[i].trim()) continue
    let value
    try { value = JSON.parse(rows[i]) } catch (err) { throw new Error(`line ${i + 1} is not valid JSON (${err?.message ?? err})`) }
    entries.push({ event: value, line: i + 1 })
  }
  return entries
}

/**
 * Validates every event, in order, and rebuilds the request and grant state. Unknown fields, unknown events or
 * schemas, duplicate ids, broken bindings, spend or revoke without a grant, and a decision on an expired request throw.
 */
function rebuild(entries, nowMs) {
  const fail = (line, message) => { throw new Error(`line ${line}: ${message}`) }
  const requestById = new Map(), requestOrder = [], grants = new Map(), grantOrder = [], decisions = new Map(), history = []
  const needIso = (value, name, line) => { if (!isIso(value)) fail(line, `${name} must be an ISO UTC time`); return isoMs(value) }
  const needLabel = (value, line) => { if (!isLabel(value)) fail(line, `by must be a non-empty label of at most ${MAX.label} characters`) }
  const needReason = (value, line) => { if (value !== undefined && !isReason(value)) fail(line, `reason must be non-empty text of at most ${MAX.reason} characters`) }
  const needBindings = (event, line) => { for (const key of BINDING_KEYS) { if (event[key] === undefined) continue; const problem = bindingProblem(key, event[key]); if (problem) fail(line, problem) } }

  for (const { event, line } of entries) {
    if (!isPlainObject(event)) fail(line, 'must hold a JSON object')
    if (event.schema !== APPROVALS_SCHEMA) fail(line, `has schema ${JSON.stringify(event.schema)}; expected ${JSON.stringify(APPROVALS_SCHEMA)}`)
    if (!APPROVAL_EVENTS.includes(event.event)) fail(line, `has unknown event ${JSON.stringify(event.event)}; expected one of ${APPROVAL_EVENTS.join(', ')}`)
    const extra = Object.keys(event).filter((k) => !FIELDS[event.event].includes(k))
    if (extra.length) fail(line, `has unknown field(s) ${extra.map((k) => JSON.stringify(k)).join(', ')}`)
    if (!isId(event.id)) fail(line, 'id must be a non-empty safe identifier')
    if (!isIso(event.at)) fail(line, 'at must be an ISO UTC time')

    if (event.event === 'requested') {
      if (requestById.has(event.id) || grants.has(event.id)) fail(line, `duplicate request id ${JSON.stringify(event.id)}`)
      if (!APPROVAL_TYPES.includes(event.type)) fail(line, `type ${JSON.stringify(event.type)} is not one of ${APPROVAL_TYPES.join(', ')}`)
      if (!isSummary(event.summary)) fail(line, `summary must be plain one-line words of at most ${MAX.summary} characters`)
      if (!isPlainObject(event.payload)) fail(line, 'payload must be a JSON object')
      if (!isHash(event.payload_hash)) fail(line, 'payload_hash must be a sha256 hex digest')
      if (payloadHash(event.payload) !== event.payload_hash) fail(line, 'payload_hash does not match payload')
      const requestedMs = needIso(event.requested_at, 'requested_at', line)
      if (needIso(event.expires_at, 'expires_at', line) <= requestedMs) fail(line, 'expires_at must be after requested_at')
      if (event.single_use !== true) fail(line, 'single_use must be true')
      needLabel(event.by, line); needReason(event.reason, line); needBindings(event, line)
      requestById.set(event.id, event); requestOrder.push(event)
    } else if (event.event === 'granted') {
      const request = requestById.get(event.id)
      if (!request) fail(line, `granted event refers to unknown request ${JSON.stringify(event.id)}`)
      if (decisions.has(event.id)) fail(line, `request ${JSON.stringify(event.id)} was already decided`)
      if (!isId(event.grant_id)) fail(line, 'grant_id must be a non-empty safe identifier')
      if (grants.has(event.grant_id) || requestById.has(event.grant_id)) fail(line, `duplicate grant id ${JSON.stringify(event.grant_id)}`)
      const issuedMs = needIso(event.issued_at, 'issued_at', line)
      if (needIso(event.expires_at, 'expires_at', line) <= issuedMs) fail(line, 'expires_at must be after issued_at')
      if (issuedMs < isoMs(request.requested_at)) fail(line, 'grant was issued before its request was made')
      if (issuedMs >= isoMs(request.expires_at)) fail(line, 'grant was issued after its request expired')
      if (event.type !== request.type) fail(line, 'grant type does not match its request')
      if (event.summary !== request.summary) fail(line, 'grant summary does not match its request')
      if (event.payload_hash !== request.payload_hash) fail(line, 'grant payload_hash does not match its request')
      if (event.single_use !== true) fail(line, 'single_use must be true')
      needLabel(event.by, line); needBindings(event, line)
      for (const key of BINDING_KEYS) {
        const want = request[key], got = event[key]
        if ((want === undefined) !== (got === undefined)) fail(line, want === undefined ? `grant adds binding ${key} that its request did not have` : `grant is missing binding ${key} from its request`)
        if (want !== undefined && !sameBinding(key, want, got)) fail(line, `grant ${key} does not match its request`)
      }
      const grant = { event, requestId: event.id, spent: null, revoked: null }
      grants.set(event.grant_id, grant); grantOrder.push(grant); decisions.set(event.id, { kind: 'granted', grantId: event.grant_id })
    } else if (event.event === 'declined') {
      const request = requestById.get(event.id)
      if (!request) fail(line, `declined event refers to unknown request ${JSON.stringify(event.id)}`)
      if (decisions.has(event.id)) fail(line, `request ${JSON.stringify(event.id)} was already decided`)
      const declinedMs = needIso(event.declined_at, 'declined_at', line)
      if (declinedMs < isoMs(request.requested_at)) fail(line, 'request was declined before it was made')
      if (declinedMs >= isoMs(request.expires_at)) fail(line, 'request was declined after it expired')
      needLabel(event.by, line); needReason(event.reason, line)
      decisions.set(event.id, { kind: 'declined', event })
    } else {
      if (!isId(event.grant_id)) fail(line, 'grant_id must be a non-empty safe identifier')
      const grant = grants.get(event.grant_id)
      if (!grant) fail(line, `${event.event} event refers to unknown grant ${JSON.stringify(event.grant_id)}`)
      if (event.id !== grant.requestId) fail(line, `${event.event} event id does not match grant ${JSON.stringify(event.grant_id)}`)
      if (grant.spent) fail(line, `grant ${JSON.stringify(event.grant_id)} was already spent`)
      if (grant.revoked) fail(line, `grant ${JSON.stringify(event.grant_id)} was already revoked`)
      if (isoMs(event.at) < isoMs(grant.event.issued_at)) fail(line, `grant was ${event.event === 'spent' ? 'spent' : 'revoked'} before it was issued`)
      if (event.event === 'revoked') { needLabel(event.by, line); needReason(event.reason, line); grant.revoked = event } else {
        if (isoMs(event.at) >= isoMs(grant.event.expires_at)) fail(line, 'grant was spent after it expired')
        grant.spent = event
      }
    }
    history.push(event)
  }

  const grantsOut = grantOrder.map((grant) => grantView(grant, nowMs))
  // Plan 047 S3: a Submit card that lists answers is retired by a newer card for the same job, so a yes can never be
  // given to answers that have since changed.
  const newest = new Map()
  for (const r of requestOrder) if (r.type === 'submit' && r.app_id) newest.set(r.app_id, r.id)
  const requests = requestOrder.map((request) => {
    const view = requestView(request, decisions.get(request.id), grants, nowMs)
    const replaced = view.state === 'pending' && request.type === 'submit' && request.payload?.answers_hash !== undefined && newest.has(request.app_id) && newest.get(request.app_id) !== request.id
    return replaced ? { ...view, state: 'replaced' } : view
  })
  return { requests, pending: requests.filter((r) => r.state === 'pending'), grants: grantsOut, history }
}

function grantView(grant, nowMs) {
  const event = grant.event
  const view = {
    grant_id: event.grant_id, request_id: event.id, type: event.type, summary: event.summary, payload_hash: event.payload_hash,
    issued_at: event.issued_at, expires_at: event.expires_at, single_use: true, by: event.by, ...bindingsOf(event),
  }
  if (grant.spent) return { ...view, state: 'spent', spent_at: grant.spent.at }
  if (grant.revoked) return { ...view, state: 'revoked', revoked_at: grant.revoked.at, revoked_by: grant.revoked.by, ...(grant.revoked.reason !== undefined ? { revoked_reason: grant.revoked.reason } : {}) }
  return { ...view, state: nowMs >= isoMs(event.expires_at) ? 'expired' : 'active' }
}

function requestView(request, decision, grants, nowMs) {
  const base = {
    id: request.id, type: request.type, summary: request.summary, payload: request.payload, payload_hash: request.payload_hash,
    requested_at: request.requested_at, expires_at: request.expires_at, single_use: true, by: request.by, ...bindingsOf(request),
    ...(request.reason !== undefined ? { reason: request.reason } : {}),
  }
  if (decision?.kind === 'granted') { const grant = grants.get(decision.grantId); return { ...base, state: grantView(grant, nowMs).state, grant_id: grant.event.grant_id } }
  if (decision?.kind === 'declined') {
    const event = decision.event
    return { ...base, state: 'declined', declined_at: event.declined_at, declined_by: event.by, ...(event.reason !== undefined ? { declined_reason: event.reason } : {}) }
  }
  return { ...base, state: nowMs >= isoMs(request.expires_at) ? 'expired' : 'pending' }
}

const emptyView = () => ({ requests: [], pending: [], grants: [], history: [] })
const invalidView = (error) => ({ schema: APPROVALS_SCHEMA, state: 'invalid', valid: false, closed: true, ...emptyView(), error })

/**
 * Reads the ledger without trusting it. Missing is a valid empty ledger; corrupt or unreadable is invalid and closed,
 * with empty lists so corrupt data never reads as an active grant. `pending` excludes decided and expired requests;
 * `grants` carries the latest state of each grant; `history` is every validated event in file order.
 */
export function readApprovals(root, { now = new Date() } = {}) {
  const at = nowDate(now)
  const loaded = loadText(root)
  if (loaded.kind === 'missing') return { schema: APPROVALS_SCHEMA, state: 'missing', valid: true, closed: false, ...emptyView() }
  if (loaded.kind === 'invalid') return invalidView(loaded.error)
  try { return { schema: APPROVALS_SCHEMA, state: 'ok', valid: true, closed: false, ...rebuild(parseLines(loaded.text), at.getTime()) } } catch (err) {
    return invalidView(`${APPROVALS_FILE} ${err?.message ?? err}`)
  }
}

function requireValid(root, at, action) {
  const view = readApprovals(root, { now: at })
  if (!view.valid) throw new Error(`approvals: the approvals ledger cannot be trusted (${view.error}); ${action} was refused and nothing was written`)
  return view
}
function afterWrite(root, at) {
  const view = readApprovals(root, { now: at })
  if (!view.valid) throw new Error(`approvals: the approvals ledger failed validation after writing (${view.error}); it is closed`)
  return view
}
function appendEvent(file, event) {
  let before = ''
  try { before = readFileSync(file, 'utf8') } catch (err) { if (err?.code !== 'ENOENT') throw err }
  appendFileSync(file, `${before && !before.endsWith('\n') ? '\n' : ''}${JSON.stringify(event)}\n`, 'utf8')
}
function withLedgerLock(root, fn) {
  const file = fileOf(root)
  mkdirSync(dirname(file), { recursive: true })
  return withLock(file, fn)
}

/** Appends a pending request. The id, payload hash, requested_at and expires_at are always set host-side. */
export function requestApproval(root, input = {}) {
  if (!isPlainObject(input)) throw new Error('approvals: requestApproval needs an options object')
  const at = nowDate(input.now)
  const atMs = at.getTime(), atIso = noMs(at)
  if (!APPROVAL_TYPES.includes(input.type)) throw new Error(`approvals: type must be one of ${APPROVAL_TYPES.join(', ')}`)
  const type = input.type, summary = writeSummary(input.summary), payload = writePayload(input.payload), hash = payloadHash(payload)
  const by = input.by === undefined ? 'hax' : writeLabel(input.by, 'by')
  const reason = writeReason(input.reason)
  let expiresIso
  if (input.expires_at !== undefined) {
    if (input.ttl_ms !== undefined) throw new Error('approvals: pass either ttl_ms or expires_at, not both')
    const expiresMs = toDate(input.expires_at, 'expires_at').getTime()
    if (expiresMs <= atMs) throw new Error('approvals: expires_at must be after now')
    expiresIso = expiryOf(at, expiresMs - atMs)
  } else expiresIso = expiryOf(at, input.ttl_ms === undefined ? DEFAULT_TTL_MS[type] : writeTtl(input.ttl_ms))
  const bindings = {}
  for (const key of BINDING_KEYS) {
    if (input[key] === undefined) continue
    const problem = bindingProblem(key, input[key])
    if (problem) throw new Error(`approvals: ${problem}`)
    bindings[key] = normalizeBinding(key, input[key])
  }
  requireValid(root, at, 'the approval request')
  return withLedgerLock(root, () => {
    const view = requireValid(root, at, 'the approval request')
    const used = new Set([...view.requests.map((r) => r.id), ...view.grants.map((g) => g.grant_id)])
    let id = newId('apr'); while (used.has(id)) id = newId('apr')
    const event = {
      schema: APPROVALS_SCHEMA, event: 'requested', id, at: atIso, type, summary, payload, payload_hash: hash,
      requested_at: atIso, expires_at: expiresIso, single_use: true, by, ...bindings, ...(reason !== undefined ? { reason } : {}),
    }
    appendEvent(fileOf(root), event)
    const request = afterWrite(root, at).requests.find((r) => r.id === id)
    if (!request) throw new Error(`approvals: request ${id} is missing after writing`)
    return { ok: true, request }
  })
}

function requestRefusalReason(request) {
  if (request.grant_id) return `approval request ${JSON.stringify(request.id)} has grant ${request.grant_id} in state ${request.state}`
  if (request.state === 'declined') return `approval request ${JSON.stringify(request.id)} was declined at ${request.declined_at}`
  if (request.state === 'expired') return `approval request ${JSON.stringify(request.id)} expired at ${request.expires_at} without a decision`
  return `approval request ${JSON.stringify(request.id)} is still waiting for the owner's decision`
}

function eligibleDecision(view, id, atMs) {
  const request = view.requests.find((r) => r.id === id)
  if (!request) return { ok: false, reason: `no approval request with id ${JSON.stringify(id)}` }
  if (request.grant_id) return { ok: false, reason: `approval request ${JSON.stringify(id)} was already granted (grant ${request.grant_id}, now ${request.state})` }
  if (request.state === 'declined') return { ok: false, reason: `approval request ${JSON.stringify(id)} was already declined at ${request.declined_at}` }
  if (atMs < isoMs(request.requested_at)) return { ok: false, reason: `approval request ${JSON.stringify(id)} is not valid until ${request.requested_at}` }
  if (atMs >= isoMs(request.expires_at)) return { ok: false, reason: `approval request ${JSON.stringify(id)} expired at ${request.expires_at}; ask the owner again` }
  if (request.state === 'replaced') return { ok: false, reason: `approval request ${JSON.stringify(id)} has been replaced: there is a newer card for this job` }
  if (request.state !== 'pending') return { ok: false, reason: `approval request ${JSON.stringify(id)} is ${request.state} and cannot be decided` }
  return { ok: true, request }
}

/**
 * The host path for the owner's decision. Allow mints one single-use grant bound to the request's type, payload hash
 * and bindings; decline records the refusal. Only a pending, unexpired request can be decided, and only once. Extra
 * input flags are ignored: no boolean can stand in for the owner's decision or change single_use.
 */
export function decideApproval(root, input = {}) {
  if (!isPlainObject(input)) throw new Error('approvals: decideApproval needs an options object')
  const at = nowDate(input.now)
  const atMs = at.getTime(), atIso = noMs(at)
  const id = input.id
  if (!isId(id)) return { ok: false, reason: 'decideApproval needs a request id' }
  if (input.decision !== 'allow' && input.decision !== 'decline') return { ok: false, reason: 'decision must be allow or decline' }
  const by = input.by === undefined ? 'owner' : writeLabel(input.by, 'by')
  const reason = writeReason(input.reason)
  const ttlOverride = input.ttl_ms === undefined ? null : writeTtl(input.ttl_ms)
  requireValid(root, at, 'the approval decision')
  const first = eligibleDecision(readApprovals(root, { now: at }), id, atMs)
  if (!first.ok) return first
  return withLedgerLock(root, () => {
    const view = requireValid(root, at, 'the approval decision')
    const again = eligibleDecision(view, id, atMs)
    if (!again.ok) return again
    if (input.decision === 'decline') {
      const event = { schema: APPROVALS_SCHEMA, event: 'declined', id, at: atIso, declined_at: atIso, by, ...(reason !== undefined ? { reason } : {}) }
      appendEvent(fileOf(root), event)
      const request = afterWrite(root, at).requests.find((r) => r.id === id)
      if (!request) throw new Error(`approvals: request ${id} is missing after declining`)
      return { ok: true, decision: 'decline', request, declined: { at: atIso, by, ...(reason !== undefined ? { reason } : {}) } }
    }
    const expiresIso = expiryOf(at, ttlOverride ?? DEFAULT_TTL_MS[again.request.type])
    const used = new Set([...view.requests.map((r) => r.id), ...view.grants.map((g) => g.grant_id)])
    let grantId = newId('grt'); while (used.has(grantId)) grantId = newId('grt')
    const event = {
      schema: APPROVALS_SCHEMA, event: 'granted', id, at: atIso, grant_id: grantId, type: again.request.type,
      summary: again.request.summary, payload_hash: again.request.payload_hash, issued_at: atIso, expires_at: expiresIso,
      single_use: true, by, ...bindingsOf(again.request),
    }
    // Recorded in the owner's register first: if this process may not write there, no grant is written at all.
    recordOwner(root, 'grant', grantId, sealOf(event), { now: at })
    appendEvent(fileOf(root), event)
    const after = afterWrite(root, at)
    const request = after.requests.find((r) => r.id === id), grant = after.grants.find((g) => g.grant_id === grantId)
    if (!request || !grant) throw new Error(`approvals: grant ${grantId} is missing after writing`)
    return { ok: true, decision: 'allow', request, grant }
  })
}

/** The hash a caller proves with: payload is hashed canonically; payload_hash is used as given. */
function suppliedPayload(input) {
  const hashArg = input.payload_hash
  if (input.payload !== undefined) {
    if (!isPlainObject(input.payload)) return { error: 'payload must be a JSON object' }
    let stored
    try { stored = JSON.parse(JSON.stringify(input.payload)) } catch { return { error: 'payload must be plain JSON' } }
    if (!isPlainObject(stored)) return { error: 'payload must be a JSON object' }
    const hash = payloadHash(stored)
    if (hashArg !== undefined) {
      if (!isHash(hashArg)) return { error: 'payload_hash must be a sha256 hex digest' }
      if (hashArg !== hash) return { error: 'payload and payload_hash disagree' }
    }
    return { hash }
  }
  if (hashArg !== undefined) return isHash(hashArg) ? { hash: hashArg } : { error: 'payload_hash must be a sha256 hex digest' }
  return { error: 'a payload or payload_hash is required to check a grant' }
}

function bindingMismatch(grant, supplied) {
  for (const key of BINDING_KEYS) {
    const want = grant[key], got = supplied[key]
    if (want === undefined && got === undefined) continue
    if (want !== undefined && got === undefined) return `this grant is bound to ${key} ${JSON.stringify(want)}, but the check did not supply it`
    if (want === undefined) return `this grant was not bound to ${key} and cannot be used with ${key} ${JSON.stringify(got)}`
    if (!sameBinding(key, want, got)) return `${key} does not match the approved ${key}`
  }
  return null
}

/**
 * Checks one grant without writing. Accepts grant_id or the request id as id. The grant must be active at `now` and
 * match the supplied type (when given), every binding field, and the payload or payload hash. A missing payload check
 * is refused. A corrupt ledger fails closed with closed: true.
 */
export function verifyGrant(root, input = {}) {
  if (!isPlainObject(input)) return { ok: false, reason: 'verifyGrant needs an options object' }
  const extraKeys = Object.keys(input).filter((key) => !VERIFY_KEYS.includes(key))
  if (extraKeys.length) return { ok: false, reason: `approval check has unknown field(s) ${extraKeys.map((key) => JSON.stringify(key)).join(', ')}` }
  const at = nowDate(input.now), atMs = at.getTime()
  const view = readApprovals(root, { now: at })
  if (!view.valid) return { ok: false, reason: `the approvals ledger cannot be trusted (${view.error})`, closed: true }
  const grantIdArg = input.grant_id, idArg = input.id
  if (grantIdArg !== undefined && !isId(grantIdArg)) return { ok: false, reason: 'grant_id must be a non-empty safe identifier' }
  if (idArg !== undefined && !isId(idArg)) return { ok: false, reason: 'id must be a non-empty safe identifier' }
  if (grantIdArg === undefined && idArg === undefined) return { ok: false, reason: 'pass grant_id or id to check a grant' }
  const byGrant = new Map(view.grants.map((g) => [g.grant_id, g])), byRequest = new Map(view.requests.map((r) => [r.id, r]))
  let candidate = null
  if (grantIdArg !== undefined) {
    candidate = byGrant.get(grantIdArg) ?? null
    if (!candidate) {
      const request = byRequest.get(grantIdArg)
      return { ok: false, reason: request ? requestRefusalReason(request) : `no approval grant with id ${JSON.stringify(grantIdArg)}` }
    }
  }
  if (idArg !== undefined) {
    const request = byRequest.get(idArg)
    const resolved = (request?.grant_id ? byGrant.get(request.grant_id) : null) ?? byGrant.get(idArg) ?? null
    if (!resolved) return { ok: false, reason: request ? requestRefusalReason(request) : `no approval grant or request with id ${JSON.stringify(idArg)}` }
    if (candidate && candidate.grant_id !== resolved.grant_id) return { ok: false, reason: 'grant_id and id refer to different grants' }
    candidate = resolved
  }
  if (!candidate) return { ok: false, reason: 'pass grant_id or id to check a grant' }
  const grant = candidate
  if (grant.state === 'revoked') return { ok: false, reason: `approval grant ${grant.grant_id} was revoked at ${grant.revoked_at}` }
  if (grant.state === 'spent') return { ok: false, reason: `approval grant ${grant.grant_id} was already used at ${grant.spent_at}` }
  if (grant.state === 'expired') return { ok: false, reason: `approval grant ${grant.grant_id} expired at ${grant.expires_at}` }
  if (grant.state !== 'active') return { ok: false, reason: `approval grant ${grant.grant_id} is not active (${grant.state})` }
  if (atMs < isoMs(grant.issued_at)) return { ok: false, reason: `approval grant ${grant.grant_id} is not valid before ${grant.issued_at}` }
  if (input.type !== undefined) {
    if (!APPROVAL_TYPES.includes(input.type)) return { ok: false, reason: `type ${JSON.stringify(input.type)} is not one of ${APPROVAL_TYPES.join(', ')}` }
    if (input.type !== grant.type) return { ok: false, reason: `approval grant ${grant.grant_id} is for ${grant.type}, not ${input.type}` }
  }
  const supplied = {}
  for (const key of BINDING_KEYS) {
    if (input[key] === undefined) continue
    const problem = bindingProblem(key, input[key])
    if (problem) return { ok: false, reason: problem }
    supplied[key] = normalizeBinding(key, input[key])
  }
  const mismatch = bindingMismatch(grant, supplied)
  if (mismatch) return { ok: false, reason: `approval grant ${grant.grant_id}: ${mismatch}` }
  const checked = suppliedPayload(input)
  if (checked.error) return { ok: false, reason: checked.error }
  if (checked.hash !== grant.payload_hash) return { ok: false, reason: `payload does not match the approved payload for grant ${grant.grant_id}` }
  const minted = view.history.find((e) => e.event === 'granted' && e.grant_id === grant.grant_id)
  if (!minted || !ownerSays(root, 'grant', grant.grant_id, sealOf(minted))) {
    return { ok: false, reason: `approval grant ${grant.grant_id} was not given by the owner in HaxJobs; ask again` }
  }
  return { ok: true, grant }
}

/**
 * Verifies then spends a grant in one locked step. A normal refusal returns { ok: false, reason } and writes nothing;
 * a corrupt or unreadable ledger throws so no caller can act on it. A second spend, or a spend racing another caller,
 * is refused inside the lock.
 */
export function consumeGrant(root, input = {}) {
  if (!isPlainObject(input)) return { ok: false, reason: 'consumeGrant needs an options object' }
  const at = nowDate(input.now), atIso = noMs(at), args = { ...input, now: at }
  const pre = verifyGrant(root, args)
  if (!pre.ok) {
    if (pre.closed) throw new Error(`approvals: ${pre.reason}; nothing was spent`)
    return { ok: false, reason: pre.reason }
  }
  return withLedgerLock(root, () => {
    const check = verifyGrant(root, args)
    if (!check.ok) {
      if (check.closed) throw new Error(`approvals: ${check.reason}; nothing was spent`)
      return { ok: false, reason: check.reason }
    }
    const grant = check.grant
    // A process that cannot record the spend (Hax's own shell) may not use the grant.
    recordOwner(root, 'grant', grant.grant_id, { state: 'spent' }, { now: at })
    appendEvent(fileOf(root), { schema: APPROVALS_SCHEMA, event: 'spent', id: grant.request_id, at: atIso, grant_id: grant.grant_id })
    const view = afterWrite(root, at)
    const spent = view.grants.find((g) => g.grant_id === grant.grant_id)
    if (!spent) throw new Error(`approvals: grant ${grant.grant_id} is missing after spending`)
    // Plan 042 S7: the owner asked for one approval per site. When a sign-in grant is used, remember that exact site so
    // the next sign-in attempt there does not ask again (Google, email link, one-time sign-in code or saved login).
    // Sign-up and password reset are not recorded. A failure here never undoes the spent grant.
    try {
      const request = view.requests.find((r) => r.id === grant.request_id)
      const payload = request?.payload ?? {}
      const kind = request?.type
      const purpose = String(payload.purpose ?? '')
      const signIn = kind === 'sign_in' || (kind === 'code_share' && (purpose === 'one_time' || purpose === 'link'))
      if (signIn) {
        let host = typeof payload.host === 'string' && payload.host ? payload.host : null
        if (!host && typeof payload.origin === 'string' && payload.origin) { try { host = new URL(payload.origin).hostname } catch { host = null } }
        if (host) allowSigninSite(root, host, { by: 'owner', now: at, note: 'approved with a sign-in card' })
      }
    } catch { /* the site list is best effort; the grant is already spent */ }
    return { ok: true, grant: spent }
  })
}

function revocableGrant(view, grantId, atMs) {
  const grant = view.grants.find((g) => g.grant_id === grantId)
  if (!grant) return { ok: false, reason: `no approval grant with id ${JSON.stringify(grantId)}` }
  if (grant.state === 'spent') return { ok: false, reason: `approval grant ${grantId} was already used at ${grant.spent_at} and cannot be revoked` }
  if (grant.state === 'revoked') return { ok: false, reason: `approval grant ${grantId} was already revoked at ${grant.revoked_at}` }
  if (grant.state !== 'active' && grant.state !== 'expired') return { ok: false, reason: `approval grant ${grantId} is ${grant.state} and cannot be revoked` }
  if (atMs < isoMs(grant.issued_at)) return { ok: false, reason: `approval grant ${grantId} is not valid before ${grant.issued_at}` }
  return { ok: true, grant }
}

/** Revokes an unspent, unrevoked grant (active or simply expired). Unknown, spent and revoked grants are refused. */
export function revokeGrant(root, input = {}) {
  if (!isPlainObject(input)) return { ok: false, reason: 'revokeGrant needs an options object' }
  const at = nowDate(input.now), atMs = at.getTime(), atIso = noMs(at)
  const grantId = input.grant_id
  if (!isId(grantId)) return { ok: false, reason: 'revokeGrant needs a grant_id' }
  const by = input.by === undefined ? 'owner' : writeLabel(input.by, 'by')
  const reason = writeReason(input.reason)
  requireValid(root, at, 'the grant revocation')
  const first = revocableGrant(readApprovals(root, { now: at }), grantId, atMs)
  if (!first.ok) return first
  return withLedgerLock(root, () => {
    const again = revocableGrant(requireValid(root, at, 'the grant revocation'), grantId, atMs)
    if (!again.ok) return again
    const event = { schema: APPROVALS_SCHEMA, event: 'revoked', id: again.grant.request_id, at: atIso, grant_id: grantId, by, ...(reason !== undefined ? { reason } : {}) }
    // Taking a yes back is always safe, so it goes ahead even where the register cannot be written.
    try { recordOwner(root, 'grant', grantId, { state: 'revoked' }, { now: at }) } catch { /* the ledger line still revokes it */ }
    appendEvent(fileOf(root), event)
    const grant = afterWrite(root, at).grants.find((g) => g.grant_id === grantId)
    if (!grant) throw new Error(`approvals: grant ${grantId} is missing after revocation`)
    return { ok: true, grant }
  })
}

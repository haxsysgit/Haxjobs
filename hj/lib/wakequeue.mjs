// Plan 042 S9: the saved wake queue. One append-only log of wake entries under the person
// folder named by its manifest (paths(root).root):
//   campaign/team/wake-queue.jsonl   one hax.wakequeue/1 snapshot per line
//
// Every change adds a new line holding the whole entry; the last line for an id is the
// current state. Each operation takes a short lock on the queue file only, so there is no
// global team lock and no worker is started here. A caller gives the clock as `now`, so the
// same calls with the same clock give the same entries and ids.
//
// No secret or personal body is stored. Payloads and results are small flat plain objects
// with safe values; secret-looking keys, credential masks, credential links, sign-in tokens
// and page bodies are refused. Error text that looks like a secret is replaced with a short
// safe note instead of being saved.
import { appendFileSync, closeSync, existsSync, mkdirSync, openSync, readFileSync, readSync, statSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { dirname, join } from 'node:path'
import { paths } from './root.mjs'
import { withLock } from './lock.mjs'

export const WAKEQUEUE_SCHEMA = 'hax.wakequeue/1'
export const WAKEQUEUE_FILE = 'campaign/team/wake-queue.jsonl'
export const KINDS = Object.freeze(['schedule', 'event', 'followup', 'approval_expiry', 'consolidation', 'mail', 'team_mark', 'strategy_step', 'strategy_look'])
/** Names once used. Their lines are still read, as skipped, so a renamed kind cannot stop a person's reminders. */
const RETIRED_KINDS = ['playbook_step', 'playbook_look']
export const STATES = Object.freeze(['pending', 'running', 'done', 'failed', 'skipped'])
export const DEFAULT_LEASE_MS = 5 * 60 * 1000
export const DEFAULT_MAX_ATTEMPTS = 3

const TERMINAL_STATES = ['done', 'failed', 'skipped']
const STORED_KEYS = [
  'schema', 'id', 'kind', 'due_at', 'created_at', 'idempotency_key', 'state', 'attempts',
  'payload', 'coalesced', 'started_at', 'finished_at', 'error', 'result', 'owner', 'lease_until',
]
const ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,119}$/
const PAYLOAD_KEY = /^[A-Za-z][A-Za-z0-9_]{0,39}$/
const MAX_PAYLOAD_KEYS = 16
const MAX_PAYLOAD_TEXT = 300
const MAX_PAYLOAD_ARRAY = 100
const MAX_PAYLOAD_SIZE = 4000
const MAX_SLOTS = 100
const REDACTED_ERROR = 'The error text was not stored because it looked like it held a secret.'

const isPlain = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)
const fail = (message) => { throw new Error(`wake queue: ${message}`) }
const cleanText = (value) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '')
const stamp = (date) => date.toISOString().replace(/\.\d{3}Z$/, 'Z')

function toTime(value, where) {
  if (value === undefined || value === null || value === '') fail(`${where} is required`)
  const date = value instanceof Date ? value : typeof value === 'string' && value.trim() ? new Date(value) : null
  if (!date || Number.isNaN(date.getTime())) fail(`${where} must be a real date and time like 2026-12-20T10:00:00Z`)
  return date
}

function nowTime(now) {
  if (now === undefined || now === null) return new Date()
  return toTime(now, 'now')
}

function readText(value, where, max = 160) {
  if (typeof value !== 'string' || !value.trim()) fail(`${where} must be a short piece of text`)
  const text = cleanText(value)
  if (text.length > max) fail(`${where} is too long; keep it to ${max} letters or fewer`)
  if (/[\u0000-\u001f\u007f]/.test(text)) fail(`${where} must not hold control characters`)
  return text
}

// ----- secret and page checks -----

const CRED_MASK = /\{\{\s*cred\b/i
const CRED_USERINFO = /[a-z][a-z0-9+.-]*:\/\/[^\s/?#@]+:[^\s/?#@]+@/i
const CRED_QUERY = /[?&](?:access[_-]?token|id[_-]?token|refresh[_-]?token|token|code|password|passwd|passphrase|secret|api[_-]?key|apikey|auth|authorization|authorisation|session|sessionid|sig|signature|otp|credential|reset[_-]?token|magic[_-]?token)=/i
const CRED_PATH = /(?:https?:\/\/|\/)(?:[^\s/?#]+\/)*(?:sign-?in|log-?in|oauth2?|authorize|authorise|auth|verify(?:-?email)?|magic-?link|one-?time-?code|otp|credential|credentials|reset-?password|forgot-?password|set-?password|change-?password)(?:[/?#\s]|$)/i
const JWT = /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/
const BEARER = /\bbearer\s+[a-z0-9._~+/-]{10,}/i
const PAGE_BODY = /<\s*(?:!doctype\s+html|html|head|body|script|style|form|input|textarea|button)\b/i
const SECRET_CLAIM = /\b(?:password|passwd|passphrase|one[- ]?time\s+code|otp|pin|token|api[_-]?key|secret(?:\s+answer)?|security\s+answer|cookie|authorization|authorisation)\s*[:=]\s*\S+/i

function secretText(value) {
  return CRED_MASK.test(value) || CRED_USERINFO.test(value) || CRED_QUERY.test(value) || CRED_PATH.test(value) ||
    JWT.test(value) || BEARER.test(value) || PAGE_BODY.test(value) || SECRET_CLAIM.test(value)
}

function checkSafeText(value, where) {
  if (CRED_MASK.test(value)) fail(`${where} holds a credential mask; save the outcome, never a secret or mask`)
  if (CRED_USERINFO.test(value) || CRED_QUERY.test(value) || CRED_PATH.test(value)) {
    fail(`${where} holds a sign-in or credential link; save a short safe note instead`)
  }
  if (JWT.test(value) || BEARER.test(value)) fail(`${where} looks like it holds a sign-in token; never save tokens`)
  if (PAGE_BODY.test(value)) fail(`${where} looks like a page body; save a short safe note instead`)
  if (SECRET_CLAIM.test(value)) fail(`${where} looks like it holds a password or secret; never save secrets`)
}

const SECRET_PARTS = new Set([
  'password', 'passwd', 'passphrase', 'pass', 'passcode', 'token', 'tokens', 'secret', 'secrets',
  'otp', 'pin', 'pins', 'cookie', 'cookies', 'authorization', 'authorisation', 'auth', 'credential',
  'credentials', 'bearer', 'cvv', 'session', 'sessionid', 'jwt', 'apikey',
])

function keyParts(key) {
  return String(key)
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
}

function isSecretKey(key) {
  const lower = String(key).toLowerCase()
  if (/api[_-]?key|apikey|private[_-]?key|access[_-]?key|secret[_-]?key|session[_-]?id/.test(lower)) return true
  if (keyParts(key).some((part) => SECRET_PARTS.has(part))) return true
  return /code/.test(lower)
}

function findSecretKey(value, where = '') {
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      const found = findSecretKey(value[i], `${where}[${i + 1}]`)
      if (found) return found
    }
    return null
  }
  if (!isPlain(value)) return null
  for (const [key, child] of Object.entries(value)) {
    const path = where ? `${where}.${key}` : key
    if (isSecretKey(key)) return path
    const found = findSecretKey(child, path)
    if (found) return found
  }
  return null
}

function checkNoSecretKeys(value, where) {
  const found = findSecretKey(value)
  if (found) fail(`secret-looking field "${found}" is not stored in ${where}; keep secrets out of wake entries`)
}

// ----- small safe values for payload and result -----

function safeScalar(value, where) {
  if (value === null || typeof value === 'boolean') return value
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) fail(`${where} must be a real number`)
    return value
  }
  if (typeof value === 'string') {
    const text = cleanText(value)
    if (!text) fail(`${where} must not be empty`)
    if (text.length > MAX_PAYLOAD_TEXT) fail(`${where} is too long; keep it to ${MAX_PAYLOAD_TEXT} letters or fewer`)
    if (/[\u0000-\u001f\u007f]/.test(text)) fail(`${where} must not hold control characters`)
    checkSafeText(text, where)
    return text
  }
  fail(`${where} must be plain text, a number, true or false, null, or a short list of those`)
}

function safePayload(value, where) {
  if (!isPlain(value)) fail(`${where} must be a small plain object`)
  checkNoSecretKeys(value, where)
  const keys = Object.keys(value)
  if (keys.length > MAX_PAYLOAD_KEYS) fail(`${where} has too many keys; keep it to ${MAX_PAYLOAD_KEYS} or fewer`)
  const out = {}
  for (const key of keys) {
    if (!PAYLOAD_KEY.test(key)) fail(`${where} key "${key}" must be a short word with letters, numbers or underscores`)
    const child = value[key]
    if (Array.isArray(child)) {
      if (child.length > MAX_PAYLOAD_ARRAY) fail(`${where}.${key} has too many items; keep it to ${MAX_PAYLOAD_ARRAY} or fewer`)
      out[key] = child.map((item, i) => {
        if (item !== null && typeof item === 'object') fail(`${where}.${key}[${i + 1}] must be a short value, not a list or object`)
        return safeScalar(item, `${where}.${key}[${i + 1}]`)
      })
    } else if (child !== null && typeof child === 'object') {
      fail(`${where}.${key} must be a short value, not a nested object`)
    } else {
      out[key] = safeScalar(child, `${where}.${key}`)
    }
  }
  const size = JSON.stringify(out).length
  if (size > MAX_PAYLOAD_SIZE) fail(`${where} is too large; keep it under ${MAX_PAYLOAD_SIZE} characters when written out`)
  return out
}

function safeResult(value, where = 'result') {
  if (value === undefined || value === null) return null
  if (Array.isArray(value)) fail(`${where} must be a small plain object or a short value`)
  if (typeof value === 'object') return safePayload(value, where)
  return safeScalar(value, where)
}

function safeError(value) {
  if (value === undefined || value === null) return null
  if (typeof value !== 'string') fail('error must be short plain text or left out')
  const text = cleanText(value)
  if (!text) return null
  if (secretText(text)) return REDACTED_ERROR
  if (/[\u0000-\u001f\u007f]/.test(text)) fail('error must not hold control characters')
  if (text.length > 500) return `${text.slice(0, 497)}...`
  return text
}

// ----- file and entry helpers -----

/** The wake queue file for this person, whether or not it exists yet. */
export function wakeQueueFile(root) {
  return join(paths(root).root, ...WAKEQUEUE_FILE.split('/'))
}

function compareEntries(a, b) {
  const dueA = Date.parse(a.due_at)
  const dueB = Date.parse(b.due_at)
  if (dueA !== dueB) return dueA - dueB
  const madeA = Date.parse(a.created_at)
  const madeB = Date.parse(b.created_at)
  if (madeA !== madeB) return madeA - madeB
  return String(a.id).localeCompare(String(b.id))
}

function optionalTime(value, where) {
  if (value === undefined || value === null) return null
  return stamp(toTime(value, where))
}

function validateStoredEntry(raw, line) {
  const where = `line ${line} of ${WAKEQUEUE_FILE}`
  if (!isPlain(raw)) fail(`${where} must hold a plain object`)
  if (raw.schema !== WAKEQUEUE_SCHEMA) fail(`${where} has the wrong tag; expected ${WAKEQUEUE_SCHEMA}`)
  for (const key of STORED_KEYS) if (!(key in raw)) fail(`${where} is missing "${key}"`)
  for (const key of Object.keys(raw)) if (!STORED_KEYS.includes(key)) fail(`${where} has an unknown field "${key}"`)
  try {
    const checked = {
      schema: WAKEQUEUE_SCHEMA,
      id: readText(raw.id, 'id', 120),
      kind: KINDS.includes(raw.kind) || RETIRED_KINDS.includes(raw.kind) ? raw.kind : fail(`${where} has an unknown kind`),
      due_at: stamp(toTime(raw.due_at, 'due_at')),
      created_at: stamp(toTime(raw.created_at, 'created_at')),
      idempotency_key: (() => {
        const key = readText(raw.idempotency_key, 'idempotency_key')
        checkSafeText(key, 'idempotency_key')
        return key
      })(),
      state: STATES.includes(raw.state) ? raw.state : fail(`${where} has an unknown state`),
      attempts: Number.isInteger(raw.attempts) && raw.attempts >= 0 ? raw.attempts : fail(`${where} attempts must be a whole number from 0 up`),
      payload: safePayload(raw.payload, 'payload'),
      coalesced: typeof raw.coalesced === 'boolean' ? raw.coalesced : fail(`${where} coalesced must be true or false`),
      started_at: optionalTime(raw.started_at, 'started_at'),
      finished_at: optionalTime(raw.finished_at, 'finished_at'),
      error: raw.error === null ? null : (() => {
        if (typeof raw.error !== 'string') fail(`${where} error must be text or null`)
        if (secretText(raw.error)) fail(`${where} error looks like it holds a secret`)
        return readText(raw.error, 'error', 600)
      })(),
      result: safeResult(raw.result, 'result'),
      owner: raw.owner === null ? null : readText(raw.owner, 'owner', 80),
      lease_until: optionalTime(raw.lease_until, 'lease_until'),
    }
    if (!ID_PATTERN.test(checked.id)) fail(`${where} id is not a safe id`)
    return RETIRED_KINDS.includes(checked.kind) ? { ...checked, state: 'skipped', lease_until: null } : checked
  } catch (err) {
    if (String(err.message).startsWith('wake queue: line ')) throw err
    fail(`${where} is not a good wake entry: ${String(err.message).replace(/^wake queue: /, '')}`)
  }
}

function readFileEntries(file) {
  if (!existsSync(file)) return []
  let text
  try {
    text = readFileSync(file, 'utf8').replace(/^\uFEFF/, '')
  } catch (err) {
    fail(`could not read ${WAKEQUEUE_FILE}: ${err.message}`)
  }
  const byId = new Map()
  const lines = text.split(/\r?\n/)
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i].trim()
    if (!line) continue
    let raw
    try {
      raw = JSON.parse(line)
    } catch {
      fail(`line ${i + 1} of ${WAKEQUEUE_FILE} is not valid JSON`)
    }
    const entry = validateStoredEntry(raw, i + 1)
    byId.set(entry.id, entry)
  }
  return [...byId.values()].sort(compareEntries)
}

function endsWithNewline(file) {
  const size = existsSync(file) ? statSync(file).size : 0
  if (size === 0) return true
  const fd = openSync(file, 'r')
  try {
    const byte = Buffer.alloc(1)
    readSync(fd, byte, 0, 1, size - 1)
    return byte[0] === 0x0a
  } finally {
    closeSync(fd)
  }
}

function appendLine(file, entry) {
  const prefix = endsWithNewline(file) ? '' : '\n'
  appendFileSync(file, `${prefix}${JSON.stringify(entry)}\n`, 'utf8')
}

function nextId(entries, nowDate) {
  const compact = nowDate.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z').replace(/[TZ]/g, '')
  const prefix = `wk-${compact}-`
  let max = 0
  for (const entry of entries) {
    if (entry.id.startsWith(prefix)) {
      const n = Number(entry.id.slice(prefix.length))
      if (Number.isInteger(n) && n > max) max = n
    }
  }
  return `${prefix}${String(max + 1).padStart(4, '0')}`
}

function newEntry(entries, nowDate, { kind, due_at, idempotency_key, payload, coalesced = false }) {
  const nowIso = stamp(nowDate)
  return {
    schema: WAKEQUEUE_SCHEMA,
    id: nextId(entries, nowDate),
    kind,
    due_at: stamp(due_at),
    created_at: nowIso,
    idempotency_key,
    state: 'pending',
    attempts: 0,
    payload,
    coalesced,
    started_at: null,
    finished_at: null,
    error: null,
    result: null,
    owner: null,
    lease_until: null,
  }
}

function duplicateFor(entries, key) {
  return entries.find((entry) => entry.idempotency_key === key && ['pending', 'running', 'done'].includes(entry.state)) ?? null
}

function checkKnown(where, keys, allowed) {
  for (const key of keys) {
    if (!allowed.includes(key)) fail(`${where} has an unknown field "${key}"`)
  }
}

function plainInput(input, where) {
  if (input === undefined || input === null) return {}
  if (!isPlain(input)) fail(`${where} needs an input object`)
  return input
}

function plainOptions(options, where) {
  if (options === undefined || options === null) return {}
  if (!isPlain(options)) fail(`${where} options must be an object`)
  return options
}

function kindOf(value, where = 'kind') {
  if (!KINDS.includes(value)) fail(`${where} must be one of ${KINDS.join(', ')}, got ${JSON.stringify(value ?? '')}`)
  return value
}

function leaseOf(value) {
  if (value === undefined || value === null) return DEFAULT_LEASE_MS
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) fail('leaseMs must be a number of milliseconds above 0')
  return value
}

// ----- queue operations -----

/**
 * Adds one pending wake. A duplicate idempotency key is refused while an earlier wake with
 * that key is pending, running or done: the earlier entry is returned with duplicate true
 * and nothing is written. A key whose earlier wake failed or was skipped can be added again.
 * With dryRun the check runs and the entry is returned, but nothing is written.
 */
export function enqueueWake(root, rawInput = {}, rawOptions = {}) {
  const input = plainInput(rawInput, 'enqueueWake')
  const options = plainOptions(rawOptions, 'enqueueWake')
  checkNoSecretKeys(input, 'the wake input')
  checkKnown('enqueueWake', Object.keys(input), ['kind', 'due_at', 'idempotency_key', 'payload'])
  const { kind, due_at, idempotency_key, payload = {} } = input
  const { now, dryRun = false } = options
  const nowDate = nowTime(now)
  const wakeKind = kindOf(kind)
  const due = toTime(due_at, 'due_at')
  const key = readText(idempotency_key, 'idempotency_key', 160)
  checkSafeText(key, 'idempotency_key')
  const safe = safePayload(payload, 'payload')
  // Plan 048: work HaxJobs starts for a strategy says which one, or is refused.
  if (wakeKind.startsWith('strategy_') && !(typeof safe.strategy === 'string' && safe.strategy && Number.isInteger(safe.version))) fail(`a ${wakeKind} wake needs its label: the strategy and its version`)
  const file = wakeQueueFile(root)
  const work = (entries) => {
    const existing = duplicateFor(entries, key)
    if (existing) return { entry: existing, duplicate: true }
    return { entry: newEntry(entries, nowDate, { kind: wakeKind, due_at: due, idempotency_key: key, payload: safe }), duplicate: false }
  }
  if (dryRun) return work(readFileEntries(file))
  mkdirSync(dirname(file), { recursive: true })
  return withLock(file, () => {
    const entries = readFileEntries(file)
    const result = work(entries)
    if (!result.duplicate) appendLine(file, result.entry)
    return result
  })
}

/**
 * Takes the earliest due pending wake, or reclaims a running wake whose lease has expired,
 * and marks it running with a new lease. Refuses with a plain error when another wake is
 * running and its lease has not expired. Returns the claimed entry, or null when nothing is
 * due and no lease is expired.
 */
export function claimNextWake(root, rawInput = {}) {
  const input = plainInput(rawInput, 'claimNextWake')
  checkNoSecretKeys(input, 'the claim options')
  checkKnown('claimNextWake', Object.keys(input), ['now', 'kinds', 'owner', 'leaseMs'])
  const { now, kinds, owner = 'worker', leaseMs } = input
  const nowDate = nowTime(now)
  const nowMs = nowDate.getTime()
  const lease = leaseOf(leaseMs)
  const who = readText(owner, 'owner', 80)
  checkSafeText(who, 'owner')
  let wantedKinds = null
  if (kinds !== undefined && kinds !== null) {
    if (!Array.isArray(kinds) || !kinds.length) fail('kinds must be a non-empty list of wake kinds when given')
    wantedKinds = new Set(kinds.map((k) => kindOf(k, 'kinds item')))
  }
  const file = wakeQueueFile(root)
  if (!existsSync(file)) return null
  return withLock(file, () => {
    const entries = readFileEntries(file)
    const active = entries.find((entry) => entry.state === 'running' && entry.lease_until !== null && Date.parse(entry.lease_until) > nowMs)
    if (active) {
      throw Object.assign(
        new Error(`wake queue: wake ${active.id} is running under ${active.owner ?? 'a worker'} until ${active.lease_until}; another wake cannot start until then`),
        { code: 'wake_queue_busy', running: active },
      )
    }
    const candidates = entries.filter((entry) => {
      if (wantedKinds && !wantedKinds.has(entry.kind)) return false
      if (entry.state === 'pending') return Date.parse(entry.due_at) <= nowMs
      if (entry.state === 'running') {
        const expired = entry.lease_until === null || Date.parse(entry.lease_until) <= nowMs
        return expired
      }
      return false
    }).sort(compareEntries)
    const chosen = candidates[0]
    if (!chosen) return null
    const claimed = {
      ...chosen,
      state: 'running',
      attempts: chosen.attempts + 1,
      started_at: stamp(nowDate),
      finished_at: null,
      error: null,
      result: null,
      owner: who,
      lease_until: stamp(new Date(nowMs + lease)),
    }
    appendLine(file, claimed)
    return claimed
  })
}

/**
 * Finishes a running wake with a terminal state: done, failed or skipped. The result and
 * error are checked; secret-looking result fields are refused and secret-looking error text
 * is replaced with a safe note. Clears the owner and lease.
 */
export function completeWake(root, rawInput = {}) {
  const input = plainInput(rawInput, 'completeWake')
  checkNoSecretKeys(input, 'the complete options')
  checkKnown('completeWake', Object.keys(input), ['id', 'state', 'result', 'error', 'now'])
  const { id, state = 'done', result, error, now } = input
  if (!TERMINAL_STATES.includes(state)) fail(`state must be one of ${TERMINAL_STATES.join(', ')} when completing a wake`)
  const wakeId = readText(id, 'id', 120)
  if (!ID_PATTERN.test(wakeId)) fail(`id "${wakeId}" is not a safe wake id`)
  const nowDate = nowTime(now)
  const savedResult = safeResult(result, 'result')
  const savedError = safeError(error)
  const file = wakeQueueFile(root)
  mkdirSync(dirname(file), { recursive: true })
  return withLock(file, () => {
    const entries = readFileEntries(file)
    const entry = entries.find((item) => item.id === wakeId)
    if (!entry) fail(`no wake with id "${wakeId}"`)
    if (entry.state !== 'running') fail(`wake ${wakeId} is ${entry.state}, not running; claim it first`)
    const done = {
      ...entry,
      state,
      result: savedResult,
      error: savedError,
      started_at: entry.started_at ?? stamp(nowDate),
      finished_at: stamp(nowDate),
      owner: null,
      lease_until: null,
    }
    appendLine(file, done)
    return done
  })
}

/**
 * Records a failed attempt on a running wake. While attempts is below maxAttempts the wake
 * goes back to pending for a retry; at or above maxAttempts it becomes failed. Returns the
 * updated entry.
 */
export function failWake(root, rawInput = {}) {
  const input = plainInput(rawInput, 'failWake')
  checkNoSecretKeys(input, 'the fail options')
  checkKnown('failWake', Object.keys(input), ['id', 'error', 'now', 'maxAttempts', 'max_attempts', 'retryAfterMs'])
  const { id, error, now, maxAttempts, max_attempts, retryAfterMs = 0 } = input
  const wakeId = readText(id, 'id', 120)
  if (!ID_PATTERN.test(wakeId)) fail(`id "${wakeId}" is not a safe wake id`)
  const nowDate = nowTime(now)
  const limit = maxAttempts ?? max_attempts ?? DEFAULT_MAX_ATTEMPTS
  if (!Number.isInteger(limit) || limit < 1) fail('maxAttempts must be a whole number from 1 up')
  if (!Number.isFinite(retryAfterMs) || retryAfterMs < 0) fail('retryAfterMs must be a number of milliseconds from 0 up')
  const savedError = safeError(error)
  const file = wakeQueueFile(root)
  mkdirSync(dirname(file), { recursive: true })
  return withLock(file, () => {
    const entries = readFileEntries(file)
    const entry = entries.find((item) => item.id === wakeId)
    if (!entry) fail(`no wake with id "${wakeId}"`)
    if (entry.state !== 'running') fail(`wake ${wakeId} is ${entry.state}, not running; claim it before failing it`)
    const retrying = entry.attempts < limit
    const next = retrying
      ? {
          ...entry,
          state: 'pending',
          due_at: retryAfterMs ? stamp(new Date(nowDate.getTime() + retryAfterMs)) : entry.due_at,
          error: savedError,
          result: null,
          started_at: null,
          finished_at: null,
          owner: null,
          lease_until: null,
        }
      : {
          ...entry,
          state: 'failed',
          error: savedError,
          result: null,
          finished_at: stamp(nowDate),
          owner: null,
          lease_until: null,
        }
    appendLine(file, next)
    return next
  })
}

/**
 * Turns missed scheduled slots into one pending wake. Give `slots` (the missed due times) or
 * `slotMs` with the last handled slot in `last_due_at` or `from`; without either anchor,
 * `slotMs` uses the latest non-coalesced wake of this kind as the anchor, or the current
 * slot edge when the queue has none. Only slots at or before now are kept. When more than
 * one slot is merged the entry is marked coalesced and the payload lists the missed times.
 * The wake is due now. A second call for the same missed times returns the earlier entry
 * with duplicate true. Returns { entry, duplicate, missed_due }.
 */
export function coalesceMissed(root, rawInput = {}) {
  const input = plainInput(rawInput, 'coalesceMissed')
  checkNoSecretKeys(input, 'the coalesce options')
  checkKnown('coalesceMissed', Object.keys(input), ['now', 'kind', 'slotMs', 'slot_ms', 'slots', 'last_due_at', 'from'])
  const { now, kind, slotMs, slot_ms, slots, last_due_at, from } = input
  const nowDate = nowTime(now)
  const nowMs = nowDate.getTime()
  const wakeKind = kindOf(kind)
  const interval = slotMs ?? slot_ms
  if (interval !== undefined && interval !== null) {
    if (typeof interval !== 'number' || !Number.isFinite(interval) || interval <= 0) fail('slotMs must be a number of milliseconds above 0')
  }
  if (slots !== undefined && slots !== null && !Array.isArray(slots)) fail('slots must be a list of due times')
  const hasSlots = slots !== undefined && slots !== null
  if (!hasSlots && (interval === undefined || interval === null)) fail('coalesceMissed needs slots or slotMs')

  const file = wakeQueueFile(root)
  mkdirSync(dirname(file), { recursive: true })
  return withLock(file, () => {
    const entries = readFileEntries(file)
    let missedMs = []
    if (hasSlots) {
      if (slots.length > MAX_SLOTS) fail(`slots has too many due times; keep it to ${MAX_SLOTS} or fewer`)
      for (let i = 0; i < slots.length; i += 1) {
        const at = toTime(slots[i], `slots[${i + 1}]`).getTime()
        if (at <= nowMs) missedMs.push(at)
      }
    } else {
      let anchorMs = null
      let hasAnchor = false
      if (last_due_at !== undefined && last_due_at !== null) {
        anchorMs = toTime(last_due_at, 'last_due_at').getTime()
        hasAnchor = true
      } else if (from !== undefined && from !== null) {
        anchorMs = toTime(from, 'from').getTime()
        hasAnchor = true
      } else {
        // Use the latest handled slot of this kind: a normal wake's due time, or the last
        // missed due time of an earlier coalesced catch-up.
        const anchors = []
        for (const entry of entries) {
          if (entry.kind !== wakeKind) continue
          const dueMs = Date.parse(entry.due_at)
          if (entry.coalesced && Array.isArray(entry.payload.missed_due) && entry.payload.missed_due.length) {
            for (const value of entry.payload.missed_due) {
              if (typeof value !== 'string') continue
              const ms = Date.parse(value)
              if (Number.isFinite(ms) && ms <= nowMs) anchors.push(ms)
            }
          } else if (dueMs <= nowMs) {
            anchors.push(dueMs)
          }
        }
        if (anchors.length) {
          anchorMs = Math.max(...anchors)
          hasAnchor = true
        }
      }
      if (!hasAnchor) {
        // With no earlier wake to anchor on, the current slot edge itself is the missed slot.
        missedMs = [Math.floor(nowMs / interval) * interval]
      } else {
        for (let at = anchorMs + interval; at <= nowMs; at += interval) {
          missedMs.push(at)
          if (missedMs.length > MAX_SLOTS) fail(`more than ${MAX_SLOTS} missed slots were found; coalesce them in smaller groups`)
        }
      }
    }
    missedMs = [...new Set(missedMs)].sort((a, b) => a - b)
    if (!missedMs.length) return { entry: null, duplicate: false, missed_due: [] }
    const missedDue = missedMs.map((ms) => stamp(new Date(ms)))
    const digest = createHash('sha256').update(missedDue.join('|')).digest('hex').slice(0, 24)
    const key = `coalesce:${wakeKind}:${digest}`
    const existing = duplicateFor(entries, key)
    if (existing) return { entry: existing, duplicate: true, missed_due: missedDue }
    const payload = { missed_due: missedDue, missed_count: missedDue.length }
    if (interval !== undefined && interval !== null) payload.slot_ms = interval
    const entry = newEntry(entries, nowDate, {
      kind: wakeKind,
      due_at: nowDate,
      idempotency_key: key,
      payload,
      coalesced: missedDue.length > 1,
    })
    appendLine(file, entry)
    return { entry, duplicate: false, missed_due: missedDue }
  })
}

/** Current wakes in queue order (earliest due first). Filters: state, kind, limit (first N). */
export function readQueue(root, rawFilter = {}) {
  const filter = plainOptions(rawFilter, 'readQueue')
  checkNoSecretKeys(filter, 'the read options')
  checkKnown('readQueue', Object.keys(filter), ['state', 'kind', 'limit'])
  const { state, kind, limit } = filter
  let entries = readFileEntries(wakeQueueFile(root))
  if (state !== undefined && state !== null) {
    if (!STATES.includes(state)) fail(`state must be one of ${STATES.join(', ')}`)
    entries = entries.filter((entry) => entry.state === state)
  }
  if (kind !== undefined && kind !== null) {
    const wanted = kindOf(kind)
    entries = entries.filter((entry) => entry.kind === wanted)
  }
  if (limit !== undefined && limit !== null) {
    if (!Number.isInteger(limit) || limit < 1) fail('limit must be a whole number from 1 up')
    entries = entries.slice(0, limit)
  }
  return entries
}

/** Counts by state, due pending wakes by kind, live and expired running leases, and the next due time. */
export function queueCounts(root, rawOptions = {}) {
  const options = plainOptions(rawOptions, 'queueCounts')
  checkNoSecretKeys(options, 'the count options')
  checkKnown('queueCounts', Object.keys(options), ['now'])
  const { now } = options
  const nowDate = nowTime(now)
  const nowMs = nowDate.getTime()
  const entries = readFileEntries(wakeQueueFile(root))
  const counts = { total: entries.length, pending: 0, running: 0, done: 0, failed: 0, skipped: 0 }
  const dueByKind = {}
  let due = 0
  let activeRunning = 0
  let expiredRunning = 0
  let nextDueAt = null
  for (const entry of entries) {
    if (entry.state === 'pending') counts.pending += 1
    else if (entry.state === 'running') counts.running += 1
    else if (entry.state === 'done') counts.done += 1
    else if (entry.state === 'failed') counts.failed += 1
    else if (entry.state === 'skipped') counts.skipped += 1
    if (entry.state === 'pending') {
      if (Date.parse(entry.due_at) <= nowMs) {
        due += 1
        dueByKind[entry.kind] = (dueByKind[entry.kind] ?? 0) + 1
      }
      if (nextDueAt === null || Date.parse(entry.due_at) < Date.parse(nextDueAt)) nextDueAt = entry.due_at
    }
    if (entry.state === 'running') {
      const live = entry.lease_until !== null && Date.parse(entry.lease_until) > nowMs
      if (live) activeRunning += 1
      else expiredRunning += 1
    }
  }
  const sortedDueByKind = Object.fromEntries(Object.keys(dueByKind).sort().map((key) => [key, dueByKind[key]]))
  return {
    ...counts,
    due,
    due_by_kind: sortedDueByKind,
    active_running: activeRunning,
    expired_running: expiredRunning,
    next_due_at: nextDueAt,
    as_of: stamp(nowDate),
  }
}

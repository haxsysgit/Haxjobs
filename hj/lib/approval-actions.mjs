// Plan 041 S4: typed host-side approval requests for the actions that need the owner's yes. Every action builds the
// same payload and bindings for its request and for consuming the grant, so one approval covers exactly one action.
// Pending requests are reused for the same action; a fresh decline refuses a retry until it expires; an expired grant
// or request means the owner is asked again. No model-facing flag or token is involved.
import { readApprovals, requestApproval, verifyGrant, consumeGrant, payloadHash, bindingProblem } from './approvals.mjs'

const BINDING_KEYS = Object.freeze(['app_id', 'role', 'site', 'host', 'pack_hash', 'declaration_labels', 'origin', 'reference', 'purpose'])
const nowOf = (value) => (value instanceof Date ? value : (value === undefined ? new Date() : new Date(value)))
const normBinding = (key, value) => (value === undefined ? undefined : key === 'declaration_labels' ? value.map((x) => String(x).trim()) : String(value).trim())
const isPlainObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)

function checkBindings(bindings) {
  if (!isPlainObject(bindings)) return 'approval action: bindings must be an object'
  const unknown = Object.keys(bindings).filter((key) => !BINDING_KEYS.includes(key))
  if (unknown.length) return `approval action: unknown binding key(s): ${unknown.map((key) => JSON.stringify(key)).join(', ')}`
  return null
}

function bindingsMatch(record, bindings = {}) {
  for (const key of BINDING_KEYS) {
    const want = normBinding(key, bindings[key])
    const got = record[key]
    if (want === undefined && got === undefined) continue
    if (want === undefined || got === undefined) return false
    if (key === 'declaration_labels') {
      if (!Array.isArray(want) || !Array.isArray(got) || want.length !== got.length || want.some((x, i) => x !== got[i])) return false
    } else if (want !== got) return false
  }
  return true
}

/** What the ledger currently holds for this exact action: granted, pending, declined (still unexpired), or none. */
export function findActionApproval(root, { type, payload, bindings = {}, now = new Date() } = {}) {
  if (!type || !payload || typeof payload !== 'object' || Array.isArray(payload)) throw new Error('approval action: type and a payload object are required')
  const badBindings = checkBindings(bindings)
  if (badBindings) throw new Error(badBindings)
  const at = nowOf(now)
  const view = readApprovals(root, { now: at })
  if (!view.valid || view.closed) return { ok: false, state: 'closed', error: view.error || 'the approval ledger is closed' }
  const hash = payloadHash(payload)
  for (const grant of view.grants ?? []) {
    if (grant.state !== 'active' || grant.type !== type || grant.payload_hash !== hash || !bindingsMatch(grant, bindings)) continue
    const verified = verifyGrant(root, { grant_id: grant.grant_id, type, payload, ...bindings, now: at })
    if (verified.ok) return { ok: true, state: 'granted', grant: verified.grant }
  }
  const pending = (view.pending ?? []).find((r) => r.type === type && r.payload_hash === hash && bindingsMatch(r, bindings))
  if (pending) return { ok: true, state: 'pending', request: pending }
  const nowMs = at.getTime()
  const declined = (view.requests ?? [])
    .filter((r) => r.state === 'declined' && r.type === type && r.payload_hash === hash && bindingsMatch(r, bindings) && Date.parse(r.expires_at) > nowMs)
    .sort((a, b) => String(b.declined_at || '').localeCompare(String(a.declined_at || '')))[0]
  if (declined) return { ok: true, state: 'declined', request: declined }
  return { ok: true, state: 'none' }
}

/**
 * The yes already used on this exact action, if it was used recently and nothing has been asked or refused since. It is
 * a record of what was agreed, never a new approval: nothing may be done with it.
 */
export function findSpentApproval(root, { type, payload, bindings = {}, within_ms, now = new Date() } = {}) {
  const at = nowOf(now)
  const current = findActionApproval(root, { type, payload, bindings, now: at })
  if (!current.ok || current.state !== 'none') return null
  const hash = payloadHash(payload)
  return (readApprovals(root, { now: at }).grants ?? [])
    .filter((g) => g.state === 'spent' && g.type === type && g.payload_hash === hash && bindingsMatch(g, bindings) && at.getTime() - Date.parse(g.spent_at) < within_ms)
    .sort((a, b) => String(b.spent_at).localeCompare(String(a.spent_at)))[0] ?? null
}

/** Find, reuse or create the one approval request for this exact action. Never approves anything itself. */
export function ensureActionApproval(root, { type, summary, payload, bindings = {}, now = new Date(), ttl_ms } = {}) {
  const at = nowOf(now)
  let found
  try { found = findActionApproval(root, { type, payload, bindings, now: at }) } catch (error) { return { ok: false, state: 'error', error: String(error?.message ?? error) } }
  if (!found.ok || found.state !== 'none') return found
  try {
    const request = requestApproval(root, { type, summary, payload, ...bindings, ...(ttl_ms !== undefined ? { ttl_ms } : {}), now: at }).request
    return { ok: true, state: 'pending', request, created: true }
  } catch (error) { return { ok: false, state: 'error', error: String(error?.message ?? error) } }
}

/** Spend the one grant bound to this exact action. Throws only when the ledger itself is closed. */
export function consumeActionGrant(root, spec, { grant_id, now = new Date() } = {}) {
  const { type, payload, bindings = {} } = spec
  const badBindings = checkBindings(bindings)
  if (badBindings) return { ok: false, reason: badBindings }
  return consumeGrant(root, { grant_id, type, payload, ...bindings, now: nowOf(now) })
}

/** A stable approval request for sending one application: bound to role, site, packed files and listed answers. */
export function submitSpec({ appId, role = null, employer = null, site = null, host = null, packSha, packSummary = 'Staged pack verified', answersHash = null, now = null } = {}) {
  const who = employer ? ` at ${employer}` : ''
  const payload = {
    app_id: appId, role: role || appId, employer: employer || null, site: site || null, host: host || null,
    pack_hash: packSha, pack: packSummary,
    // Plan 047 S3: the fingerprint of the answers and files on the card. The answers themselves stay in the role's folder.
    ...(answersHash ? { answers_hash: answersHash } : {}),
    title: `Submit ${role || 'this application'}${who}?`,
  }
  return { type: 'submit', summary: `Submit application: ${employer || 'this employer'}, ${role || appId}`, payload, bindings: { app_id: appId, role: role || appId, ...(site ? { site } : {}), ...(host ? { host } : {}), pack_hash: packSha } }
}

/** A stable approval request for one form's exact declaration wording, bound to role, site and labels. */
export function declarationSpec({ appId, role = null, employer = null, site = null, host = null, labels = [], form = 'Application form', now = null } = {}) {
  const clean = labels.map((x) => String(x).trim()).filter(Boolean)
  const wording = clean.join('\n\n')
  const payload = {
    app_id: appId, role: role || appId, employer: employer || null, site: site || null, host: host || null,
    form, labels: clean, quote: wording, wording,
    covered: 'No, because it is beyond your standing rules',
    title: `Approve these declarations${employer ? ` for ${employer}` : ''}?`,
  }
  return { type: 'declaration', summary: `Approve declarations: ${employer || 'this employer'}`, payload, bindings: { app_id: appId, role: role || appId, ...(site ? { site } : {}), ...(host ? { host } : {}), declaration_labels: clean } }
}

/** A stable approval request for saving or replacing one sign-in in the owner's password bank. */
export function signInSpec({ name, host, login = null, save_credential = true } = {}) {
  const h = String(host || '').trim(), n = String(name || '').trim()
  const save = save_credential !== false
  const payload = save
    ? {
        host: h, site: h, credential: n, login: login || null, save_credential: true,
        fills_into: 'Your password bank only',
        check: `I am looking at the real ${h || 'site'} sign-in page`,
        title: `Let Hax save a sign-in for ${h}?`,
        sub: 'Hax never sees your password. Choose one here or make one; it is saved in your password bank and never enters the approval record or the chat.',
        allow: 'Save password', deny: 'Cancel',
        note: 'Your password is saved only when you press Save password. If the address on the page is different, cancel. This approval is for this site only.',
      }
    : {
        host: h, site: h, credential: n, login: login || null, save_credential: false,
        fills_into: 'The saved login in your password bank',
        check: `I am looking at the real ${h || 'site'} sign-in page`,
        title: `Let Hax sign in to ${h}?`,
        sub: 'Hax never sees your password. It will use the saved sign-in for this exact site and nothing is saved or changed.',
        allow: 'Sign in', deny: 'Cancel',
        note: 'If the address on the page is different, cancel. This approval is for this site and this one sign-in only.',
      }
  return { type: 'sign_in', summary: save ? `Save a sign-in for ${h}` : `Sign in to ${h} with a saved login`, payload, bindings: { host: h } }
}


/** A stable approval request for one Continue with Google click on a site's sign-in/registration page. */
export function googleSignInSpec({ site = null, host = null } = {}) {
  const h = String(host || '').trim()
  const payload = {
    host: h, site: h, provider: 'google', google_click: true,
    fills_into: 'Continue with Google on the sign-in page',
    check: `I am looking at the real ${h || 'site'} sign-in page`,
    title: `Let Hax click Continue with Google on ${h}?`,
    sub: 'One click only: Hax follows the Google sign-in control your browser already uses. It never types a password or creates an account.',
    note: 'If the address on the page is different, decline. Approving also lets Hax sign in on this site later without asking; change that in Settings under Sign-in sites.',
    allow: 'Click Continue with Google', deny: 'Decline',
  }
  return { type: 'sign_in', summary: `Continue with Google on ${h}`, payload, bindings: { host: h } }
}

const MASK_TEXT = /\{\{\s*cred\s*:/i
const CONTROL = /[\u0000-\u001f\u007f]/

function specPlain(value, what, { required = false, max = 200 } = {}) {
  if (value === undefined || value === null || value === '') {
    if (!required) return null
    throw new Error(`an approval action needs a ${what}`)
  }
  if (typeof value !== 'string') throw new Error(`the ${what} must be text`)
  const text = value.trim()
  if (!text) {
    if (!required) return null
    throw new Error(`an approval action needs a ${what}`)
  }
  if (text.length > max) throw new Error(`the ${what} is too long`)
  if (CONTROL.test(text)) throw new Error(`the ${what} must be plain one-line text`)
  if (MASK_TEXT.test(text)) throw new Error(`the ${what} must not hold a credential mask`)
  return text
}

function specHost(value) {
  if (typeof value !== 'string') throw new Error('an approval action needs a site host')
  let text = value.trim().toLowerCase()
  if (text.endsWith('.')) text = text.slice(0, -1)
  if (!text || text.length > 253) throw new Error('an approval action needs a site host')
  if (text.includes('://') || text.includes('/') || text.includes(':') || /[\s*?#@]/.test(text)) {
    throw new Error('the site host must be an exact host name only, with no web address, path or port')
  }
  if (text.startsWith('.') || text.endsWith('.') || text.includes('..')) throw new Error('the site host must not have an empty label')
  for (const label of text.split('.')) {
    if (label.length > 63 || !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(label)) {
      throw new Error('the site host must use letters, digits and hyphens only, with no leading or trailing hyphen in a label')
    }
  }
  return text
}

function specLinkOrCode(value) {
  if (value === undefined || value === null || value === '') return null
  if (typeof value !== 'string') throw new Error('link_or_code must be a short label such as link or code, or null')
  const text = value.trim()
  if (!text || text.length > 40) throw new Error('link_or_code must be a short label of at most 40 characters, such as link or code')
  if (CONTROL.test(text) || MASK_TEXT.test(text)) throw new Error('link_or_code must be a plain label, not a link or code value')
  if (!/^[A-Za-z0-9][A-Za-z0-9 _.-]*$/.test(text)) {
    throw new Error('link_or_code must be a short label such as link or code, not a web address or code value')
  }
  if (/^\d{4,}$/.test(text) || /^[0-9a-fA-F]{16,}$/.test(text)) {
    throw new Error('link_or_code must be a short label such as link or code, not a link or code value')
  }
  return text
}

/** A stable approval request for creating one account on a site. The login and brief are bound by the payload hash. */
export function signupSpec({ site, host, login = null, name = null, fields_hash = null } = {}) {
  const s = specPlain(site, 'site name', { required: true, max: 120 })
  const h = specHost(host)
  const l = specPlain(login, 'login', { max: 200 })
  const n = specPlain(name, 'person name', { max: 200 })
  const fh = specPlain(fields_hash, 'fields hash', { max: 200 })
  const payload = { site: s, host: h, login: l, name: n, fields_hash: fh, title: `Create an account on ${s}?` }
  return { type: 'signup', summary: `Create an account on ${s}`, payload, bindings: { site: s, host: h } }
}

/** A stable approval request for sharing one opaque one-time code reference with one exact HTTPS origin. */
export function codeShareSpec({ reference, origin, purpose = 'one_time' } = {}) {
  for (const [key, value] of [['origin', origin], ['reference', reference], ['purpose', purpose]]) {
    const problem = bindingProblem(key, value)
    if (problem) throw new Error(`code share spec: ${problem}`)
  }
  const host = new URL(origin).host
  const link = purpose === 'link'
  const payload = { reference, origin, purpose, title: link ? `Open the one-time sign-in link for ${host}?` : `Share the one-time code with ${host}?` }
  return { type: 'code_share', summary: link ? `Open the one-time sign-in link for ${host}` : `Share the one-time code with ${host}`, payload, bindings: { origin, reference, purpose } }
}

/** A stable approval request for one password reset on a site. link_or_code is a label such as link or code, not the value. */
export function resetSpec({ site, host, login = null, link_or_code = null } = {}) {
  const s = specPlain(site, 'site name', { required: true, max: 120 })
  const h = specHost(host)
  const l = specPlain(login, 'login', { max: 200 })
  const route = specLinkOrCode(link_or_code)
  const payload = { site: s, host: h, login: l, link_or_code: route, title: `Reset the password on ${s}?` }
  return { type: 'reset', summary: `Reset the password on ${s}`, payload, bindings: { site: s, host: h } }
}

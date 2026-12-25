// Plan 042 S7: the pure host-side identity step for protected sign-in, sign-up, one-time codes and password reset.
//
// The main model gives only a non-secret request: signin, signup, code_share or reset. This module asks the owner's card
// when the rules require one, drives the host callbacks for ordinary fields, the password or code, the submit and the
// page evidence, and returns only a plain result: outcome, site, host, masked login, saved and use-once marks, evidence
// and a message. It never returns a password or a code. A value from the card goes straight to one fill callback and is
// not stored on any state. Page evidence decides the outcome; a submit click alone never counts as success.
//
// Authority: this module never submits an application and never sends an email or message. It only signs in, creates
// an account, shares a one-time code or resets a password, and only with the owner's approval. It never solves or works
// around a CAPTCHA, bot check, security check or refusal: those stop and go to the owner. The first-month rule on
// Submit and Send, and the host approval rules for applications and declarations, are unchanged and outside this module.
import { CODE_PURPOSES, REFERENCE_RE, exactOrigin } from './code-vault.mjs'

export const IDENTITY_KINDS = Object.freeze(['signin', 'signup', 'google', 'code_share', 'link_share', 'reset'])
export const PAGE_OUTCOMES = Object.freeze([
  'signed_in', 'account_created', 'code_accepted', 'code_rejected', 'wrong_password', 'no_account',
  'account_exists', 'verification_needed', 'check_page', 'error',
])
export const SECRET_FIELD_NAMES = Object.freeze(['password', 'passwd', 'code', 'token', 'secret', 'cookie', 'authorization'])
// Success comes only from the page outcome for this step, with evidence. Reset accepts a code or signed-in page.
export const SUCCESS_OUTCOMES = Object.freeze({
  signin: Object.freeze(['signed_in']),
  signup: Object.freeze(['account_created']),
  google: Object.freeze(['signed_in']),
  code_share: Object.freeze(['code_accepted']),
  link_share: Object.freeze(['signed_in', 'account_created']),
  reset: Object.freeze(['code_accepted', 'signed_in']),
})

const ALLOWED_FIELDS = Object.freeze({
  signin: Object.freeze(['kind', 'site', 'host', 'login']),
  signup: Object.freeze(['kind', 'site', 'host', 'name', 'login', 'fields']),
  google: Object.freeze(['kind', 'site', 'host', 'login']),
  code_share: Object.freeze(['kind', 'reference', 'origin', 'purpose']),
  link_share: Object.freeze(['kind', 'reference', 'origin', 'purpose']),
  reset: Object.freeze(['kind', 'site', 'host', 'login']),
})
const FAIL_OUTCOMES = Object.freeze([
  'wrong_password', 'no_account', 'account_exists', 'verification_needed', 'check_page', 'code_rejected', 'error',
])
const FAIL_MESSAGES = Object.freeze({
  wrong_password: 'the site said the password was wrong; stopped',
  no_account: 'the site said there is no account for that login; stopped',
  account_exists: 'the site said an account already exists; stopped',
  verification_needed: 'the site asked for another check before continuing; stopped and goes to the owner',
  check_page: 'the page shows a security or bot check; stopped and goes to the owner. HaxJobs never solves or works around a check',
  code_rejected: 'the site did not accept the code; stopped',
  error: 'the page reported an error; stopped',
})
const MASK_TEXT = /\{\{\s*cred\s*:/i
const CONTROL = /[\u0000-\u001f\u007f]/
const SECRET_KEY_SET = new Set([
  'password', 'passwd', 'pass', 'pwd', 'passcode',
  'code', 'otp', 'onetimecode', 'verificationcode', 'verifycode', 'resetcode', 'authcode', 'securitycode',
  'token', 'accesstoken', 'refreshtoken', 'idtoken', 'authtoken', 'sessiontoken',
  'secret', 'clientsecret', 'cookie', 'cookies', 'authorization', 'authorisation',
  'credential', 'credentials', 'session', 'sessionid', 'apikey',
])

const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const normalKey = (key) => String(key).toLowerCase().replace(/[\s_-]+/g, '')
const cloneJson = (value) => JSON.parse(JSON.stringify(value))

/** The exact host name for a site: lower-case, no wildcard, port or path, with one trailing dot removed. */
function exactHost(value) {
  if (typeof value !== 'string') throw new Error('a site host must be text, such as careers.example.com')
  let text = value.trim().toLowerCase()
  if (!text) throw new Error('a site host is needed, such as careers.example.com')
  if (text.endsWith('.')) text = text.slice(0, -1)
  if (!text) throw new Error('a site host is needed, such as careers.example.com')
  if (text.includes('://') || text.includes('/') || text.includes(':')) {
    throw new Error('a site host must be an exact host name only, with no web address, path or port')
  }
  if (/[\s*?#@]/.test(text)) {
    throw new Error('a site host must be an exact host name only, with no wildcard, spaces or user name')
  }
  if (text.startsWith('.') || text.endsWith('.') || text.includes('..')) throw new Error('a site host must not have an empty label')
  if (text.length > 253) throw new Error('a site host is longer than 253 characters')
  for (const label of text.split('.')) {
    if (label.length > 63 || !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(label)) {
      throw new Error('a site host must use letters, digits and hyphens only, with no leading or trailing hyphen in a label')
    }
  }
  return text
}

/** A short masked form of a login for the model-facing result, such as s***@example.com. */
export function maskLogin(login) {
  if (login === null || login === undefined) return null
  const text = String(login).trim()
  if (!text) return null
  const at = text.indexOf('@')
  if (at > 0) {
    const local = text.slice(0, at)
    const domain = text.slice(at + 1)
    return `${local.length > 1 ? local[0] : ''}***@${domain}`
  }
  return `${text.length > 1 ? text[0] : ''}***`
}

function textField(value, what, { required = true, max = 200 } = {}) {
  if (value === undefined || value === null || value === '') {
    if (!required) return null
    throw new Error(`a ${what} is needed`)
  }
  if (typeof value !== 'string') throw new Error(`the ${what} must be text`)
  const text = value.trim()
  if (!text) {
    if (!required) return null
    throw new Error(`a ${what} is needed`)
  }
  if (text.length > max) throw new Error(`the ${what} is too long`)
  if (CONTROL.test(text)) throw new Error(`the ${what} must be plain one-line text`)
  return text
}

function secretFieldProblem(value) {
  if (value === null || typeof value !== 'object') return null
  if (Array.isArray(value)) {
    for (const item of value) { if (secretFieldProblem(item)) return true }
    return null
  }
  for (const [key, item] of Object.entries(value)) {
    if (SECRET_KEY_SET.has(normalKey(key))) return true
    if (secretFieldProblem(item)) return true
  }
  return false
}

function maskProblem(value) {
  if (typeof value === 'string') return MASK_TEXT.test(value)
  if (Array.isArray(value)) return value.some(maskProblem)
  if (value !== null && typeof value === 'object') {
    for (const [key, item] of Object.entries(value)) {
      if (MASK_TEXT.test(String(key)) || maskProblem(item)) return true
    }
  }
  return false
}

function plainFieldValue(value, what) {
  if (value === null) return null
  if (typeof value === 'string') {
    if (value.length > 2000) throw new Error(`an ${what} is too long`)
    return value
  }
  if (typeof value === 'number' || typeof value === 'boolean') return value
  throw new Error(`an ${what} must be text, a number, true or false`)
}

function cleanFields(fields) {
  if (fields === undefined || fields === null) return undefined
  if (Array.isArray(fields)) {
    const out = []
    for (const entry of fields) {
      if (!isPlainObject(entry)) throw new Error('each ordinary field in a signup request must be an object with a name and a value')
      const rawName = entry.name !== undefined ? entry.name : entry.label
      if (typeof rawName !== 'string' || !rawName.trim()) throw new Error('each ordinary field needs a name')
      const name = rawName.trim()
      if (SECRET_KEY_SET.has(normalKey(name))) throw new Error('a model-facing signup request must not include a password, code or other secret field')
      if (CONTROL.test(name) || name.length > 120) throw new Error('an ordinary field name must be plain one-line text of at most 120 characters')
      if (!Object.hasOwn(entry, 'value')) throw new Error('each ordinary field needs a value')
      out.push({ name, value: plainFieldValue(entry.value, 'ordinary field value') })
    }
    return out
  }
  if (!isPlainObject(fields)) throw new Error('signup fields must be an object of ordinary field names to values, or a list of name and value pairs')
  const out = {}
  for (const [key, value] of Object.entries(fields)) {
    if (!key.trim()) throw new Error('each ordinary field needs a name')
    if (SECRET_KEY_SET.has(normalKey(key))) throw new Error('a model-facing signup request must not include a password, code or other secret field')
    if (CONTROL.test(key) || key.trim().length > 120) throw new Error('an ordinary field name must be plain one-line text of at most 120 characters')
    out[key.trim()] = plainFieldValue(value, 'ordinary field value')
  }
  return out
}

/**
 * Checks and cleans one model-facing request. Accepts (kind, input) or a request object with kind. Rejects secret
 * fields, credential-mask text, unknown fields and wrong shapes with plain errors that never echo a value. Returns
 * { kind, ...fields } with the exact host and origin.
 */
export function validateIdentityRequest(kind, input) {
  if (input === undefined && isPlainObject(kind)) { input = kind; kind = input.kind }
  if (typeof kind !== 'string' || !IDENTITY_KINDS.includes(kind)) {
    throw new Error('identity request kind must be one of signin, signup, code_share, reset')
  }
  if (!isPlainObject(input)) throw new Error('an identity request must be a JSON object')
  if (input.kind !== undefined && input.kind !== kind) throw new Error('the request kind does not match the step')
  if (secretFieldProblem(input)) throw new Error('model-facing input must not hold a password, passwd, code, token, secret, cookie or authorization field')
  if (maskProblem(input)) throw new Error('credential mask text such as {{cred:name}} is not allowed in a model-facing identity request')
  for (const key of Object.keys(input)) {
    if (!ALLOWED_FIELDS[kind].includes(key)) {
      const takes = ALLOWED_FIELDS[kind].filter((name) => name !== 'kind')
      throw new Error(`a ${kind} request only takes ${takes.join(', ')}`)
    }
  }
  if (kind === 'signin') {
    return {
      kind,
      site: textField(input.site, 'site name', { max: 120 }),
      host: exactHost(input.host),
      login: textField(input.login, 'login', { required: false, max: 200 }),
    }
  }
  if (kind === 'signup') {
    const clean = {
      kind,
      site: textField(input.site, 'site name', { max: 120 }),
      host: exactHost(input.host),
      name: textField(input.name, 'person name', { max: 200 }),
      login: textField(input.login, 'login', { required: true, max: 200 }),
    }
    const fields = cleanFields(input.fields)
    if (fields !== undefined) clean.fields = fields
    return clean
  }
  if (kind === 'google') {
    return {
      kind,
      site: textField(input.site, 'site name', { max: 120 }),
      host: exactHost(input.host),
      login: textField(input.login, 'login', { required: false, max: 200 }),
    }
  }
  if (kind === 'code_share' || kind === 'link_share') {
    if (typeof input.reference !== 'string' || !REFERENCE_RE.test(input.reference)) {
      throw new Error('a code share needs an opaque code reference shaped like [credential:<uuid>]')
    }
    if (!CODE_PURPOSES.includes(input.purpose)) throw new Error('a code share purpose must be one_time, reset or link')
    if (kind === 'link_share' && input.purpose !== 'link') throw new Error('a link share purpose must be link')
    return { kind, reference: input.reference, origin: exactOrigin(input.origin), purpose: input.purpose }
  }
  return {
    kind,
    site: textField(input.site, 'site name', { max: 120 }),
    host: exactHost(input.host),
    login: textField(input.login, 'login', { required: true, max: 200 }),
  }
}

function rememberLogin(raw, context) {
  if (typeof raw !== 'string' || !raw) return
  context.login = raw
  if (context.logins.some((item) => item.raw === raw)) return
  context.logins.push({ raw, masked: maskLogin(raw) })
}

function scrubText(text, context) {
  let out = typeof text === 'string' ? text : String(text ?? '')
  for (const secret of context.secrets) {
    if (typeof secret === 'string' && secret.length > 0) out = out.split(secret).join('[hidden]')
  }
  for (const { raw, masked } of context.logins) {
    if (raw.length >= 3 && masked) out = out.split(raw).join(masked)
  }
  return out
}

function buildResult(fields, context) {
  const rawLogin = fields.login ?? null
  if (rawLogin) rememberLogin(rawLogin, context)
  const result = {
    ok: fields.ok === true,
    outcome: String(fields.outcome ?? 'error'),
    site: fields.site ?? null,
    host: fields.host ?? null,
    login: rawLogin ? maskLogin(rawLogin) : null,
    saved: fields.saved === true,
    use_once: fields.use_once === true,
    evidence: fields.evidence ?? '',
    message: fields.message ?? '',
  }
  result.site = result.site === null ? null : scrubText(result.site, context)
  result.host = result.host === null ? null : scrubText(result.host, context)
  result.login = result.login === null ? null : scrubText(result.login, context)
  result.evidence = scrubText(result.evidence, context)
  result.message = scrubText(result.message, context)
  return result
}

function errorText(err) {
  if (err instanceof Error) return String(err.message ?? '')
  return typeof err === 'string' ? err : ''
}

function words(kind) {
  return String(kind).replace(/_/g, ' ')
}

async function finishOutcome({ flowKind, call, resultOf, base, login, saved, useOnce }) {
  const raw = await call('readOutcome')
  const kind = typeof raw?.kind === 'string' ? raw.kind : ''
  const evidence = typeof raw?.evidence === 'string' ? raw.evidence : ''
  const message = typeof raw?.message === 'string' ? raw.message : ''
  const common = { site: base.site, host: base.host, login, saved, use_once: useOnce }
  if (!PAGE_OUTCOMES.includes(kind)) {
    return resultOf({ ok: false, outcome: 'error', ...common, evidence, message: message || 'the page gave no clear outcome; stopped' })
  }
  if (SUCCESS_OUTCOMES[flowKind].includes(kind)) {
    if (!evidence.trim()) {
      return resultOf({ ok: false, outcome: 'error', ...common, evidence, message: `the page said ${words(kind)} but showed no evidence; the step stopped` })
    }
    return resultOf({ ok: true, outcome: kind, ...common, evidence, message: message || `the page showed ${words(kind)}` })
  }
  if (FAIL_OUTCOMES.includes(kind)) {
    return resultOf({ ok: false, outcome: kind, ...common, evidence, message: message || FAIL_MESSAGES[kind] })
  }
  return resultOf({ ok: false, outcome: 'error', ...common, evidence, message: message || `the page showed ${words(kind)}, which does not prove this step; stopped` })
}

async function askCard(call, kind, payload) {
  const card = await call('requestCard', kind, payload)
  if (!isPlainObject(card) || (card.decision !== 'allow' && card.decision !== 'deny')) {
    throw new Error('the card gave no clear decision')
  }
  return card
}

function collectCardSecrets(card, context) {
  if (typeof card?.value === 'string' && card.value.length > 0) context.secrets.add(card.value)
}

function cardChoices(card, context, { savedLogin = false } = {}) {
  let value = null
  if (card.value !== undefined && card.value !== null && card.value !== '') {
    if (typeof card.value !== 'string') throw new Error('the card gave no usable password')
    value = card.value
    context.secrets.add(value)
  }
  const useOnceChoice = card.use_once === true
  const save = useOnceChoice ? false : card.save !== false
  const hasValue = typeof value === 'string' && value.length > 0
  const saved = save && (hasValue || savedLogin === true)
  const useOnce = hasValue ? !save : useOnceChoice
  let login = null
  if (card.login !== undefined && card.login !== null) {
    if (typeof card.login !== 'string') throw new Error('the card gave no usable login')
    login = card.login.trim() || null
  }
  return { value, save, saved, useOnce, login }
}

function declinedResult(resultOf, base, login, message) {
  return resultOf({ ok: false, outcome: 'declined', site: base.site, host: base.host, login, saved: false, use_once: false, evidence: '', message })
}

async function runSigninFlow({ request, call, resultOf, context, base, finish }) {
  const host = request.host
  const savedLogin = (await call('isSavedLogin', host)) === true
  const alwaysAllowed = savedLogin ? (await call('isAlwaysAllowed', host)) === true : false
  let login = request.login ?? null
  let value = null
  let save = true
  let saved = savedLogin
  let useOnce = false
  if (!(savedLogin && alwaysAllowed)) {
    const card = await askCard(call, 'signin', { site: request.site, host, login, saved_login: savedLogin, always_allowed: alwaysAllowed })
    if (card.decision === 'deny') return declinedResult(resultOf, base, login, 'the owner declined; nothing was filled or submitted')
    const picked = cardChoices(card, context, { savedLogin })
    login = picked.login ?? login
    value = picked.value
    save = picked.save
    saved = picked.saved
    useOnce = picked.useOnce
  }
  rememberLogin(login, context)
  await call('fillPassword', { login, password: value, host, save })
  value = null
  await call('submitPage')
  return finish('signin', { login, saved, useOnce })
}

async function runSignupFlow({ request, call, resultOf, context, base, finish }) {
  const host = request.host
  const payload = { site: request.site, host, name: request.name, login: request.login }
  if (request.fields !== undefined) payload.fields = cloneJson(request.fields)
  const card = await askCard(call, 'signup', payload)
  if (card.decision === 'deny') return declinedResult(resultOf, base, request.login, 'the owner declined; nothing was filled or submitted')
  const picked = cardChoices(card, context, { savedLogin: false })
  const login = picked.login ?? request.login
  rememberLogin(login, context)
  if (request.fields !== undefined) await call('fillOrdinaryFields', cloneJson(request.fields))
  await call('fillPassword', { login, password: picked.value, host, save: picked.save })
  picked.value = null
  await call('submitPage')
  return finish('signup', { login, saved: picked.saved, useOnce: picked.useOnce })
}

async function runGoogleFlow({ request, call, resultOf, context, base, finish, siteAllowed }) {
  if (!(await siteAllowed(request.host))) {
    const card = await askCard(call, 'google', { site: request.site, host: request.host, ...(request.login ? { login: request.login } : {}) })
    if (card.decision === 'deny') return declinedResult(resultOf, base, request.login ?? null, 'the owner declined; the Google sign-in was not clicked')
  }
  await call('clickGoogle', { host: request.host, site: request.site, login: request.login ?? null })
  return finish('google', { login: request.login ?? null, saved: false, useOnce: false })
}

async function runCodeShareFlow({ request, call, resultOf, context, base, finish, siteAllowed }) {
  const site = new URL(request.origin).hostname
  if (request.purpose === 'reset' || !(await siteAllowed(site))) {
    const card = await askCard(call, 'code_share', { reference: request.reference, origin: request.origin, purpose: request.purpose })
    if (card.decision === 'deny') return declinedResult(resultOf, base, null, 'the owner declined; the code was not entered')
    collectCardSecrets(card, context)
  }
  await call('fillCode', request.reference, request.origin, request.purpose)
  await call('submitPage')
  return finish('code_share', { login: null, saved: false, useOnce: false })
}

async function runLinkShareFlow({ request, call, resultOf, context, base, finish, siteAllowed }) {
  const site = new URL(request.origin).hostname
  if (!(await siteAllowed(site))) {
    const card = await askCard(call, 'code_share', { reference: request.reference, origin: request.origin, purpose: 'link' })
    if (card.decision === 'deny') return declinedResult(resultOf, base, null, 'the owner declined; the sign-in link was not opened')
    collectCardSecrets(card, context)
  }
  await call('openLink', request.reference, request.origin, request.purpose)
  return finish('link_share', { login: null, saved: false, useOnce: false })
}

async function runResetFlow({ request, call, resultOf, context, base, finish }) {
  const host = request.host
  const card = await askCard(call, 'reset', { site: request.site, host, login: request.login, purpose: 'reset' })
  if (card.decision === 'deny') return declinedResult(resultOf, base, request.login, 'the owner declined; nothing was filled or submitted')
  const picked = cardChoices(card, context, { savedLogin: false })
  const login = picked.login ?? request.login
  rememberLogin(login, context)
  await call('fillPassword', { login, password: picked.value, host, save: picked.save })
  picked.value = null
  await call('submitPage')
  return finish('reset', { login, saved: picked.saved, useOnce: picked.useOnce })
}

const FLOWS = Object.freeze({ signin: runSigninFlow, signup: runSignupFlow, google: runGoogleFlow, code_share: runCodeShareFlow, link_share: runLinkShareFlow, reset: runResetFlow })

/**
 * Runs one identity step with injected callbacks. Accepts runIdentityStep(request, callbacks) where request holds
 * kind, or runIdentityStep(kind, input, callbacks). Input errors throw plain errors. Callback failures, declined cards,
 * wrong page evidence and check pages stop and return a plain result with no password or code.
 *
 * Callbacks: isSavedLogin(host), isAlwaysAllowed(host), requestCard(kind, payload), fillOrdinaryFields(fields),
 * fillPassword({ login, password, host, save }), fillCode(reference, origin, purpose), submitPage(),
 * readOutcome() -> { kind, evidence, message }, reset().
 */
export async function runIdentityStep(requestOrKind, inputOrCallbacks, maybeCallbacks) {
  let kind
  let raw
  let callbacks
  if (typeof requestOrKind === 'string') {
    kind = requestOrKind
    raw = inputOrCallbacks
    callbacks = maybeCallbacks
  } else {
    raw = requestOrKind
    callbacks = inputOrCallbacks
    kind = isPlainObject(raw) ? raw.kind : undefined
  }
  const request = validateIdentityRequest(kind, raw)
  if (!isPlainObject(callbacks)) throw new Error('the identity step needs a callbacks object')
  const context = { secrets: new Set(), logins: [], login: null }
  const base = (request.kind === 'code_share' || request.kind === 'link_share')
    ? { site: null, host: new URL(request.origin).hostname }
    : { site: request.site, host: request.host }
  const resultOf = (fields) => buildResult(fields, context)
  const call = async (name, ...args) => {
    const fn = callbacks[name]
    if (typeof fn !== 'function') throw new Error(`the identity step needs a ${name} callback`)
    const out = await fn(...args)
    if (['fillOrdinaryFields', 'fillPassword', 'fillCode', 'openLink', 'clickGoogle', 'submitPage'].includes(name)) {
      if (out === false || (isPlainObject(out) && out.ok === false)) {
        const why = typeof out?.error === 'string' && out.error.trim() ? out.error.trim() : `the ${name} step failed`
        throw new Error(why)
      }
    }
    return out
  }
  const siteAllowed = async (host) => typeof callbacks.isSiteAllowed === 'function' && (await callbacks.isSiteAllowed(host)) === true
  const finish = (flowKind, fields) => finishOutcome({ flowKind, call, resultOf, base, ...fields })
  try {
    const flow = FLOWS[request.kind]
    return await flow({ request, call, resultOf, context, base, finish, siteAllowed })
  } catch (err) {
    const message = scrubText(errorText(err), context) || 'the identity step stopped because of an error'
    return resultOf({ ok: false, outcome: 'error', site: base.site, host: base.host, login: context.login ?? request.login ?? null, saved: false, use_once: false, evidence: '', message })
  } finally {
    if (typeof callbacks.reset === 'function') {
      try { await callbacks.reset() } catch { /* cleanup must not hide the result */ }
    }
  }
}

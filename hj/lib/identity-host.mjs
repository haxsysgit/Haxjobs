// Plan 042 S7: the host side that connects the identity step to the real HaxJobs pieces.
//
// The main model only asks for a sign-in, sign-up, code share or reset. This module turns those requests into the
// owner's card checks (through the approval ledger and the action specs), fills ordinary fields, resolves a saved
// login or a use-once sign-up password on the host side, takes a one-time code from the code vault, and reads the
// page outcome. Password and code values never go into a result, an error message or a log.
//
// The browser, approval ledger and code vault are injected, so tests use fakes and the lead connects the real ones.
// This module never submits an application and never sends a message. It only signs in, creates an account, shares a
// one-time code or resets a password, with the owner's approval. The first-month rule on Submit and Send, and the
// host approval rules for applications and declarations, are unchanged and outside this module. It never solves or
// works around a CAPTCHA, bot check, security check or refusal: those stop and go to the owner.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { paths } from './root.mjs'
import { defaultBankPath, readBank, updateBank, setCredential, markCredentialUsed, isDeniedHost, normalizeHost } from './cred.mjs'
import { ensureActionApproval, consumeActionGrant, signupSpec, signInSpec, googleSignInSpec, codeShareSpec, resetSpec } from './approval-actions.mjs'
import { payloadHash } from './approvals.mjs'
import { isSigninAllowed, isCoveredBySigninAllow } from './signin-rules.mjs'
import { createCodeVault } from './code-vault.mjs'
import { peekPendingSignup, putPendingSignup, takePendingSignup } from './signup-pending.mjs'
import { runIdentityStep, validateIdentityRequest } from './identity-step.mjs'

const isPlainObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)
const slug = (text) => String(text ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')

function accountFilePath(root) {
  return join(paths(root).sites, 'accounts.json')
}

/** Records a created account for You > Accounts. No password, code or session value is ever written here. */
export function recordCreatedAccount(root, { site = null, host, method = 'password', now = new Date() } = {}) {
  const h = normalizeHost(host)
  if (!h) return null
  const file = accountFilePath(root)
  let accounts = []
  try { const doc = JSON.parse(readFileSync(file, 'utf8')); if (Array.isArray(doc?.accounts)) accounts = doc.accounts } catch { accounts = [] }
  const at = (now instanceof Date ? now : new Date(now)).toISOString().slice(0, 10)
  const found = accounts.find((a) => normalizeHost(a?.host) === h)
  if (found) { found.site = String(site ?? found.site ?? h); found.method = String(found.method ?? method); found.updated = at }
  else accounts.push({ site: String(site ?? h), host: h, kind: 'account', method: String(method), created: at })
  mkdirSync(dirname(file), { recursive: true })
  const tmp = `${file}.${process.pid}.tmp`
  writeFileSync(tmp, JSON.stringify({ schema: 'hax.accounts/1', accounts }, null, 2) + '\n', { mode: 0o600 })
  renameSync(tmp, file)
  return { host: h, site: String(site ?? h), accounts: accounts.length }
}

function signupCredentialName(host) {
  const base = `signup-${slug(host) || 'site'}`
  return base.slice(0, 48).replace(/-+$/g, '') || 'signup-site'
}

function signinCredentialName(host) {
  const base = `signin-${slug(host) || 'site'}`
  return base.slice(0, 48).replace(/-+$/g, '') || 'signin-site'
}

function canonicalHost(host) {
  return normalizeHost(host) ?? String(host ?? '').trim().toLowerCase().replace(/\.$/, '')
}

/** One saved bank entry on this exact host (after normalising the host). No subdomain match. */
function findSavedEntry(bank, host) {
  const want = canonicalHost(host)
  if (!want) return null
  return Object.values(bank?.entries ?? {}).find((entry) =>
    Array.isArray(entry?.hosts) && entry.hosts.some((site) => canonicalHost(site) === want)) ?? null
}

/**
 * Build the identity host. Options:
 *   root        person folder
 *   bankPath    password bank file (default: the app's bank in the home folder)
 *   browser     { fillOrdinary, fillSaved, fillPassword, enterCode, submitPage, readOutcome }
 *   approvals   optional { ensure(spec), consume(grant_id) }; defaults to the real approval actions
 *   now         clock returning a Date
 *   codeVault   optional code vault (default: createCodeVault({ now }))
 *   overrides   optional { ensure, consume, requestCard, codeToken } for tests or a custom card bridge
 *
 * The returned object is both the runner (`run(request)`) and the callback object for `runIdentityStep`. Call `run`
 * one request at a time per host. `holdCode` and `rememberCodeToken` let a host lookup keep a code's consume token
 * outside the model; `fillCode` takes the code once with that token and enters it once.
 */
export function makeIdentityHost({
  root, bankPath = defaultBankPath(), browser = null, approvals = null, now = () => new Date(), codeVault = null, overrides = {},
} = {}) {
  if (!root) throw new Error('the identity host needs a person folder')
  if (!isPlainObject(overrides)) throw new Error('the identity host overrides must be an object')
  const bankFile = bankPath
  const vault = codeVault ?? createCodeVault({ now })
  const codeTokens = new Map()
  const ensureFn = typeof overrides.ensure === 'function' ? overrides.ensure
    : (typeof approvals?.ensure === 'function' ? approvals.ensure : null)
  const consumeFn = typeof overrides.consume === 'function' ? overrides.consume
    : (typeof approvals?.consume === 'function' ? approvals.consume : null)
  const bridge = typeof overrides.requestCard === 'function' ? overrides.requestCard
    : (typeof overrides.cardRequest === 'function' ? overrides.cardRequest
      : (typeof approvals?.requestCard === 'function' ? approvals.requestCard : null))
  let active = null

  function nowDate() {
    const value = now()
    const date = value instanceof Date ? value : new Date(value)
    if (Number.isNaN(date.getTime())) throw new Error('the identity host clock gave an invalid time')
    return date
  }

  function newContext(request) {
    let host = null
    if (request?.host) host = request.host
    else if (request?.origin) { try { host = new URL(request.origin).hostname } catch { host = null } }
    return {
      request: request ?? null, kind: request?.kind ?? null, host,
      requestId: null, grantId: null, spec: null, secrets: new Set(),
      savedBank: false, usedPending: false, cardSaved: false,
    }
  }

  function ctxOf() {
    if (!active) active = newContext(null)
    return active
  }

  /** A plain error with every known secret value scrubbed out. Never includes a password or code value. */
  function scrubSecrets(text, ctx) {
    let out = typeof text === 'string' ? text : String(text ?? '')
    const values = new Set()
    for (const value of ctx?.secrets ?? []) if (typeof value === 'string' && value.length > 0) values.add(value)
    try {
      const bank = readBank(bankFile)
      for (const entry of Object.values(bank.entries ?? {})) {
        if (typeof entry.value === 'string' && entry.value.length > 0) values.add(entry.value)
      }
    } catch { /* the bank is unreadable; scrub what is known */ }
    for (const value of [...values].sort((a, b) => b.length - a.length)) out = out.split(value).join('[hidden]')
    return out
  }

  function hostError(err, ctx) {
    const raw = err instanceof Error ? err.message : (typeof err === 'string' ? err : '')
    return new Error(scrubSecrets(raw || 'the identity host step stopped', ctx))
  }

  async function callBrowser(ctx, name, ...args) {
    const fn = browser?.[name]
    if (typeof fn !== 'function') throw new Error(`the browser ${name} callback is missing`)
    let out
    try { out = await fn(...args) } catch (err) { throw hostError(err, ctx) }
    if (out === false || (isPlainObject(out) && out.ok === false)) {
      const why = isPlainObject(out) && typeof out.error === 'string' && out.error.trim() ? out.error.trim() : `the browser ${name} step failed`
      throw hostError(new Error(why), ctx)
    }
    return out
  }

  function buildSpec(kind, payload) {
    if (kind === 'signup') {
      const fields = payload?.fields
      return signupSpec({
        site: payload?.site, host: payload?.host, login: payload?.login ?? null, name: payload?.name ?? null,
        fields_hash: fields === undefined ? null : payloadHash(fields),
      })
    }
    if (kind === 'signin') {
      let saved = null
      try { saved = findSavedEntry(readBank(bankFile), payload?.host) } catch { saved = null }
      return signInSpec({ name: saved?.name ?? signinCredentialName(payload?.host), host: payload?.host, login: payload?.login ?? saved?.login ?? null, save_credential: !saved })
    }
    if (kind === 'google') return googleSignInSpec({ site: payload?.site, host: payload?.host })
    if (kind === 'code_share') return codeShareSpec({ reference: payload?.reference, origin: payload?.origin, purpose: payload?.purpose })
    if (kind === 'link_share') return codeShareSpec({ reference: payload?.reference, origin: payload?.origin, purpose: 'link' })
    if (kind === 'reset') return resetSpec({ site: payload?.site, host: payload?.host, login: payload?.login ?? null, link_or_code: null })
    throw new Error(`unknown identity card kind: ${String(kind)}`)
  }

  function applyApprovalIds(approval, ctx) {
    const requestId = approval?.request?.id ?? approval?.grant?.request_id ?? null
    if (typeof requestId === 'string' && requestId) ctx.requestId = requestId
    if (typeof approval?.grant?.grant_id === 'string' && approval.grant.grant_id) ctx.grantId = approval.grant.grant_id
  }

  async function ensureApproval(ctx, spec) {
    let out
    try { out = ensureFn ? await ensureFn(spec) : ensureActionApproval(root, { ...spec, now: nowDate() }) } catch (err) { throw hostError(err, ctx) }
    if (!isPlainObject(out)) throw new Error('the approval card could not be created')
    applyApprovalIds(out, ctx)
    if (out.ok === false) throw new Error(typeof out.error === 'string' && out.error ? out.error : 'the approval card could not be used')
    return out
  }

  async function consumeApproval(ctx, spec, approval) {
    const grantId = approval?.grant?.grant_id ?? ctx.grantId
    if (!grantId) throw new Error('the approval grant is missing')
    let out
    try {
      out = consumeFn ? await consumeFn(grantId) : await consumeActionGrant(root, spec, { grant_id: grantId, now: nowDate() })
    } catch (err) { throw hostError(err, ctx) }
    if (!out || out.ok === false) {
      const why = typeof out?.reason === 'string' && out.reason ? out.reason : 'the approval grant could not be used'
      throw new Error(why)
    }
    return out
  }

  async function askBridge(kind, payload, ctx, spec, approval) {
    try {
      return await bridge(kind, payload, { spec, approval, host: ctx.host, request_id: ctx.requestId, grant_id: ctx.grantId })
    } catch (err) { throw hostError(err, ctx) }
  }

  async function persistSignupCardValue(ctx, card) {
    if (ctx.kind !== 'signup' || typeof card.value !== 'string' || !card.value) return
    const host = canonicalHost(ctx.request?.host ?? ctx.host)
    if (isDeniedHost(host)) throw new Error(`HaxJobs never signs in or signs up on ${host}; that account is the owner's own`)
    const useOnce = card.use_once === true || card.save === false
    const login = typeof card.login === 'string' && card.login.trim() ? card.login.trim() : (ctx.request?.login ?? null)
    const made = card.generated === true ? 'generated' : 'owner_set'
    const name = signupCredentialName(host)
    if (useOnce) {
      if (!ctx.requestId) throw new Error('the sign-up card has no approval request to hold the one-time password')
      putPendingSignup(root, { request_id: ctx.requestId, name, host, login, value: card.value, now: nowDate() })
    } else {
      updateBank(bankFile, (bank, at) => {
        setCredential(bank, { name, hosts: [host], login, value: card.value, made, now: at })
        return { changed: true }
      }, { now: nowDate() })
      ctx.cardSaved = true
    }
  }

  function defaultCardResult(ctx, kind, payload) {
    if (kind === 'code_share' || kind === 'link_share') return { decision: 'allow' }
    const host = canonicalHost(ctx.request?.host ?? ctx.host)
    if (ctx.requestId) {
      const pending = peekPendingSignup(root, ctx.requestId, { now: nowDate() })
      if (pending && canonicalHost(pending.host) === host) {
        return { decision: 'allow', login: pending.login ?? payload?.login ?? null, save: false, use_once: true }
      }
    }
    let entry = null
    try { entry = findSavedEntry(readBank(bankFile), host) } catch { entry = null }
    if (entry) return { decision: 'allow', login: entry.login ?? payload?.login ?? null, ...(kind === 'signup' || kind === 'reset' ? { save: true, use_once: false } : {}) }
    if (kind === 'signup' || kind === 'reset') return { decision: 'allow', login: payload?.login ?? null, save: true, use_once: false }
    return { decision: 'allow', login: payload?.login ?? null }
  }

  async function requestCard(kind, payload) {
    const ctx = ctxOf()
    try {
      if (!ctx.request) {
        const host = payload?.host ?? (payload?.origin ? new URL(payload.origin).hostname : null)
        ctx.kind = kind
        ctx.host = host
        ctx.request = { kind, ...(payload ?? {}) }
      } else if (!ctx.kind) ctx.kind = kind
      const spec = buildSpec(kind, payload)
      ctx.spec = spec
      let approval = await ensureApproval(ctx, spec)
      if (approval.state === 'declined') return { decision: 'deny' }
      if (approval.state !== 'granted' && approval.state !== 'pending') {
        throw new Error(typeof approval.error === 'string' && approval.error ? approval.error : 'the approval card did not allow this action')
      }
      if (typeof bridge === 'function') {
        const card = await askBridge(kind, payload, ctx, spec, approval)
        if (!isPlainObject(card) || (card.decision !== 'allow' && card.decision !== 'deny')) throw new Error('the card gave no clear decision')
        if (card.decision === 'deny') return { decision: 'deny' }
        if (approval.state !== 'granted') {
          approval = await ensureApproval(ctx, spec)
          if (approval.state !== 'granted') {
            throw new Error(typeof approval.error === 'string' && approval.error ? approval.error : 'the owner has not approved this action')
          }
        }
        const out = { decision: 'allow' }
        if (card.login !== undefined) out.login = card.login
        if (card.value !== undefined) out.value = card.value
        if (card.generated === true) out.generated = true
        if (card.save !== undefined) out.save = card.save
        if (card.use_once === true) out.use_once = true
        if (typeof card.value === 'string' && card.value.length > 0) ctx.secrets.add(card.value)
        await consumeApproval(ctx, spec, approval)
        if (kind === 'signup') await persistSignupCardValue(ctx, out)
        return out
      }
      if (approval.state === 'pending') throw new Error('the approval card is waiting for the owner; answer it and run again')
      await consumeApproval(ctx, spec, approval)
      return defaultCardResult(ctx, kind, payload)
    } catch (err) {
      throw hostError(err, ctx)
    }
  }

  function isSavedLogin(host) {
    const ctx = ctxOf()
    try {
      const want = canonicalHost(host)
      if (!want) return false
      return Boolean(findSavedEntry(readBank(bankFile), want))
    } catch (err) { throw hostError(err, ctx) }
  }

  function isAlwaysAllowed(host) {
    const ctx = ctxOf()
    try {
      if (!isSavedLogin(host)) return false
      if (!isCoveredBySigninAllow(host, 'sign_in')) return false
      return isSigninAllowed(root, host) === true
    } catch (err) { throw hostError(err, ctx) }
  }

  // Plan 042 S7 follow-up: the owner approves a sign-in once per exact site. This checks that list.
  function isSiteAllowed(host) {
    const ctx = ctxOf()
    try {
      const want = canonicalHost(host)
      if (!want) return false
      return isSigninAllowed(root, want) === true
    } catch (err) { throw hostError(err, ctx) }
  }

  async function fillOrdinaryFields(fields) {
    const ctx = ctxOf()
    await callBrowser(ctx, 'fillOrdinary', fields)
  }

  async function fillPassword(input = {}) {
    const ctx = ctxOf()
    try {
      const { login = null, password = null, host } = input ?? {}
      if (isDeniedHost(host)) throw new Error(`HaxJobs never signs in or signs up on ${host}; that account is the owner's own`)
      const site = canonicalHost(host)
      let effectiveLogin = login
      let secret = typeof password === 'string' && password.length > 0 ? password : null
      let filled = false
      if (ctx.requestId && (ctx.kind === 'signup' || ctx.kind === 'reset' || ctx.kind === 'signin')) {
        const pending = takePendingSignup(root, { request_id: ctx.requestId, host: site, now: nowDate() })
        if (pending && canonicalHost(pending.host) === site && typeof pending.value === 'string' && pending.value.length > 0) {
          secret = pending.value
          ctx.secrets.add(pending.value)
          ctx.usedPending = true
          effectiveLogin = effectiveLogin ?? pending.login ?? null
          filled = true
        }
      }
      if (filled) {
        await callBrowser(ctx, 'fillPassword', { host, login: effectiveLogin ?? null, password: secret })
        return
      }
      if (secret) {
        ctx.secrets.add(secret)
        await callBrowser(ctx, 'fillPassword', { host, login: effectiveLogin ?? null, password: secret })
        return
      }
      const entry = findSavedEntry(readBank(bankFile), site)
      if (!entry) throw new Error('no saved login or pending one-time password is held for this site')
      const resolvedLogin = effectiveLogin ?? entry.login ?? null
      if (typeof browser?.fillSaved === 'function') {
        // A saved entry (including one just saved by the owner's sign-up or reset card) is filled through the helper
        // mask, so the plain password never goes through the ordinary fill path.
        await callBrowser(ctx, 'fillSaved', { host, login: resolvedLogin })
        ctx.savedBank = true
        return
      }
      const value = entry.value
      if (typeof value !== 'string' || !value) throw new Error('the saved login has no password')
      ctx.secrets.add(value)
      ctx.savedBank = true
      try { markCredentialUsed(bankFile, entry.name, nowDate()) } catch { /* marking used is best effort */ }
      await callBrowser(ctx, 'fillPassword', { host, login: resolvedLogin, password: value })
    } catch (err) { throw hostError(err, ctx) }
  }

  function tokenFor(reference) {
    if (codeTokens.has(reference)) return codeTokens.get(reference)
    if (typeof overrides.codeToken === 'function') { const t = overrides.codeToken(reference); if (t) return t }
    if (overrides.codeToken && typeof overrides.codeToken.get === 'function') { const t = overrides.codeToken.get(reference); if (t) return t }
    if (typeof vault?.tokenFor === 'function') { const t = vault.tokenFor(reference); if (t) return t }
    if (vault?.tokens && typeof vault.tokens.get === 'function') { const t = vault.tokens.get(reference); if (t) return t }
    return null
  }

  async function fillCode(reference, origin, purpose) {
    const ctx = ctxOf()
    try {
      if (!vault || typeof vault.take !== 'function') throw new Error('no code vault is available')
      const token = tokenFor(reference)
      if (!token) throw new Error('the one-time code has no host consume token')
      let taken
      try { taken = await vault.take({ reference, origin, purpose, token }) } catch (err) { throw hostError(err, ctx) }
      const value = typeof taken === 'string' ? taken : taken?.value
      if (typeof value !== 'string' || !value) throw new Error('the code vault gave no one-time code value')
      ctx.secrets.add(value)
      codeTokens.delete(reference)
      await callBrowser(ctx, 'enterCode', { reference, origin, value })
    } catch (err) { throw hostError(err, ctx) }
  }

  async function clickGoogle(input = {}) {
    const ctx = ctxOf()
    try {
      const host = canonicalHost(input?.host ?? ctx.host)
      if (isDeniedHost(host)) throw new Error(`HaxJobs never signs in or signs up on ${host}; that account is the owner's own`)
      await callBrowser(ctx, 'clickGoogle', { host, site: input?.site ?? host, login: input?.login ?? null })
    } catch (err) { throw hostError(err, ctx) }
  }

  // Plan 042 S7: open a one-time sign-in link held in the shared vault. It is taken once with the host token for the
  // exact origin and purpose, added to the scrub list, and opened by the browser worker; the link never goes to the model.
  async function openLink(reference, origin, purpose) {
    const ctx = ctxOf()
    try {
      if (!vault || typeof vault.take !== 'function') throw new Error('no code vault is available')
      const token = tokenFor(reference)
      if (!token) throw new Error('the sign-in link has no host consume token')
      let taken
      try { taken = await vault.take({ reference, origin, purpose, token }) } catch (err) { throw hostError(err, ctx) }
      const value = typeof taken === 'string' ? taken : taken?.value
      if (typeof value !== 'string' || !value) throw new Error('the code vault gave no sign-in link')
      ctx.secrets.add(value)
      codeTokens.delete(reference)
      await callBrowser(ctx, 'openLink', { reference, origin, value })
    } catch (err) { throw hostError(err, ctx) }
  }

  async function submitPage() {
    const ctx = ctxOf()
    await callBrowser(ctx, 'submitPage')
  }

  async function readOutcome() {
    const ctx = ctxOf()
    try {
      const raw = await callBrowser(ctx, 'readOutcome')
      const kind = raw && typeof raw === 'object' ? raw.kind : undefined
      const evidence = raw && typeof raw === 'object' && typeof raw.evidence === 'string' ? scrubSecrets(raw.evidence, ctx) : ''
      const message = raw && typeof raw === 'object' && typeof raw.message === 'string' ? scrubSecrets(raw.message, ctx) : ''
      return { kind, evidence, message }
    } catch (err) { throw hostError(err, ctx) }
  }

  function reset() {
    if (active) active.secrets.clear()
  }

  async function holdCode(input = {}) {
    const ctx = ctxOf()
    try {
      if (!vault || typeof vault.create !== 'function') throw new Error('the code vault cannot hold a code')
      if (typeof input?.value === 'string' && input.value.length > 0) ctx.secrets.add(input.value)
      const made = await vault.create(input)
      if (!made || typeof made.reference !== 'string' || !made.reference || typeof made.token !== 'string' || !made.token) {
        throw new Error('the code vault returned no code reference or host token')
      }
      codeTokens.set(made.reference, made.token)
      return { reference: made.reference, expires_at: made.expires_at ?? null }
    } catch (err) { throw hostError(err, ctx) }
  }

  function rememberCodeToken(reference, token) {
    if (typeof reference !== 'string' || !reference || typeof token !== 'string' || !token) {
      throw new Error('a code reference and its host token are needed')
    }
    codeTokens.set(reference, token)
    return { remembered: true }
  }

  async function run(requestOrKind, maybeInput) {
    const raw = typeof requestOrKind === 'string' ? maybeInput : requestOrKind
    const kind = typeof requestOrKind === 'string' ? requestOrKind : requestOrKind?.kind
    const request = validateIdentityRequest(kind, raw)
    const host = request.kind === 'code_share' || request.kind === 'link_share' ? new URL(request.origin).hostname : request.host
    if (isDeniedHost(host)) throw new Error(`HaxJobs never signs in or signs up on ${host}; that account is the owner's own`)
    const previous = active
    active = newContext(request)
    try {
      const result = await runIdentityStep(request, hostApi)
      // A created account is recorded for You > Accounts; no secret value is written.
      if (result?.ok === true && result.outcome === 'account_created' && active.kind === 'signup') {
        try { recordCreatedAccount(root, { site: request.site ?? request.host, host: request.host, now: nowDate() }) } catch { /* the account record is helpful, not a reason to hide a made account */ }
      }
      if (result && (active.kind === 'signup' || active.kind === 'reset')) {
        if (active.usedPending) { result.saved = false; result.use_once = true }
        else if (active.savedBank || active.cardSaved) { result.saved = true; result.use_once = false }
      }
      return result
    } finally {
      active = previous
    }
  }

  const hostApi = {
    run, holdCode, rememberCodeToken,
    requestCard, isSavedLogin, isAlwaysAllowed,
    fillOrdinaryFields, fillPassword, fillCode, openLink, clickGoogle, submitPage, readOutcome, reset, isSiteAllowed,
  }
  return hostApi
}

// Plan 011.5 M1: desktop Google sign-in for the Gmail connector.
//
// A Google OAuth client of type Desktop app opens the person's browser, listens on a loopback address
// (http://127.0.0.1:<random port>) and receives one authorisation code with PKCE (S256) and a checked state.
// Tokens live in one record per account label in the person's secrets folder:
//
//   gmail-client.json            the Desktop app OAuth client the owner downloaded from Google Cloud (read only here)
//   gmail-token-<label>.json     one account's sign-in record, mode 600, folder mode 700
//
// The token record has safe metadata at the top level (email, scopes, connected_at, updated_at, needs_reconnect,
// reconnect_reason) and the tokens nested under `tokens`. Nothing here returns, prints or throws a client secret or a
// token except getAccessToken, which hands the access token to the mail provider. Status and errors stay calm and
// carry no token.
//
// Google's installed-app OAuth does not support incremental authorisation (`include_granted_scopes`), so each
// switch-on re-consents with the cumulative scope set instead. See plans/011.5-gmail-connector.md, "OAuth for a local
// app" and "Google's policy" (checked 14 December 2026).
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { spawn } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { join } from 'node:path'
import { CodeChallengeMethod, OAuth2Client } from 'google-auth-library'
import { paths } from '../root.mjs'
import { loadAccounts, removeAccount, upsertAccount } from './store.mjs'

/** The six scopes the HaxJobs Cloud project declares, in the order the cumulative set asks for them. */
export const SCOPES = Object.freeze([
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/gmail.labels',
  'https://www.googleapis.com/auth/gmail.modify',
  'https://www.googleapis.com/auth/gmail.compose',
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/calendar.events',
])

/** The first connect asks for read only. */
export const READ_SCOPES = Object.freeze([SCOPES[0]])

/** Scope URLs by capability, for callers that want one by name. */
export const SCOPE_URLS = Object.freeze({
  readonly: SCOPES[0],
  labels: SCOPES[1],
  modify: SCOPES[2],
  compose: SCOPES[3],
  send: SCOPES[4],
  calendar: SCOPES[5],
})

/** The OAuth client file in the person's secrets folder. */
export const GMAIL_CLIENT_FILE = 'gmail-client.json'

/** What the person sees when Google no longer accepts the saved refresh token (Testing mode's seven-day lapse). */
export const RECONNECT_REASON = 'Google sign-in expired or was revoked; connect your email again'

const LABEL = /^[a-z][a-z0-9-]{0,23}$/
const DEFAULT_TIMEOUT_MS = 120000
const EXPIRY_SKEW_MS = 60000
const PROFILE_URL = 'https://gmail.googleapis.com/gmail/v1/users/me/profile'
const ON_VALUES = new Set(['on', 'true', 'yes', '1', 'enabled'])

/** A calm, typed auth failure. `code` is machine-readable; the message never holds a token or a secret. */
export class MailAuthError extends Error {
  constructor(code, message) {
    super(message)
    this.name = 'MailAuthError'
    this.code = code
  }
}

const isoTime = (date) => new Date(date).toISOString().replace(/\.\d{3}Z$/, 'Z')

function toDate(value) {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? new Date() : value
  const d = value === undefined || value === null ? new Date() : new Date(value)
  return Number.isNaN(d.getTime()) ? new Date() : d
}

function checkLabel(label) {
  if (typeof label !== 'string' || !LABEL.test(label)) {
    throw new MailAuthError('invalid_label', 'mail: the account label must be lower-case letters, digits or hyphens, for example "apply"')
  }
  return label
}

/** The token file name for one account label. */
export function tokenFileName(label) {
  return `gmail-token-${checkLabel(label)}.json`
}

function secretsFor(root, options = {}) {
  return options.secretsDir ?? paths(root).secrets
}

/** Where the OAuth client file lives (a path only; its contents are read by this module alone). */
export function clientConfigPath(root, options = {}) {
  return join(secretsFor(root, options), GMAIL_CLIENT_FILE)
}

/** Where one account's token record lives. */
export function tokenPath(root, label, options = {}) {
  return join(secretsFor(root, options), tokenFileName(label))
}

/** Whether the OAuth client file is there. Presence only: this never reads it. */
export function hasClientConfig(root, options = {}) {
  return existsSync(clientConfigPath(root, options))
}

function isOn(value) {
  if (typeof value === 'string') return ON_VALUES.has(value.trim().toLowerCase())
  return Boolean(value)
}

/**
 * The cumulative scope set for the switches that are on. Read is always included; filing needs labels and modify,
 * drafts compose, notification send, calendar calendar.events. Values may be booleans or 'on'/'off' strings.
 */
export function scopesFor(switches = {}) {
  const s = switches && typeof switches === 'object' && !Array.isArray(switches) ? switches : {}
  const wanted = new Set([SCOPE_URLS.readonly])
  if (isOn(s.filing)) { wanted.add(SCOPE_URLS.labels); wanted.add(SCOPE_URLS.modify) }
  if (isOn(s.drafts)) wanted.add(SCOPE_URLS.compose)
  if (isOn(s.notify)) wanted.add(SCOPE_URLS.send)
  if (isOn(s.calendar)) wanted.add(SCOPE_URLS.calendar)
  return SCOPES.filter((scope) => wanted.has(scope))
}

/** Scopes in `required` that are not in `granted`, in the order of `required`. */
export function missingScopes(granted = [], required = []) {
  const have = new Set(Array.isArray(granted) ? granted.filter((s) => typeof s === 'string') : [])
  return (Array.isArray(required) ? required : []).filter((s) => typeof s === 'string' && !have.has(s))
}

/** Whether every required scope is already granted. */
export function hasScopes(granted = [], required = []) {
  return missingScopes(granted, required).length === 0
}

function normalizeScopes(scopes) {
  if (scopes === undefined || scopes === null) return [...READ_SCOPES]
  if (!Array.isArray(scopes)) throw new MailAuthError('invalid_scopes', 'mail: scopes must be a list of Google scope URLs')
  const requested = new Set()
  for (const scope of scopes) {
    if (typeof scope !== 'string' || !SCOPES.includes(scope)) {
      throw new MailAuthError('invalid_scopes', 'mail: an unknown Google scope was requested')
    }
    requested.add(scope)
  }
  // Cumulative: read is always part of the set, in the order SCOPES lists.
  return SCOPES.filter((scope) => scope === SCOPE_URLS.readonly || requested.has(scope))
}

function readClientConfig(root, options = {}) {
  const file = clientConfigPath(root, options)
  if (!existsSync(file)) {
    throw new MailAuthError('client_missing', 'mail: Google sign-in is not set up yet; gmail-client.json is missing from the secrets folder')
  }
  let raw
  try {
    raw = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))
  } catch {
    // Never echo the parser error: it can quote part of the file, and that file holds the client secret.
    throw new MailAuthError('client_invalid', 'mail: gmail-client.json in the secrets folder is not valid JSON; replace it with the Desktop app client JSON from Google Cloud')
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new MailAuthError('client_invalid', 'mail: gmail-client.json does not hold an installed (Desktop app) OAuth client')
  }
  if (raw.web && typeof raw.web === 'object' && !raw.installed) {
    throw new MailAuthError('client_invalid', 'mail: gmail-client.json holds a web client, not a desktop app client; create a Desktop app OAuth client in Google Cloud and save its JSON in the secrets folder')
  }
  const installed = raw.installed
  if (!installed || typeof installed !== 'object' || Array.isArray(installed)) {
    throw new MailAuthError('client_invalid', 'mail: gmail-client.json does not hold an installed (Desktop app) OAuth client')
  }
  const clientId = typeof installed.client_id === 'string' ? installed.client_id.trim() : ''
  const clientSecret = typeof installed.client_secret === 'string' ? installed.client_secret.trim() : ''
  if (!clientId || !clientSecret) {
    throw new MailAuthError('client_invalid', 'mail: gmail-client.json is missing the Desktop app client id or secret')
  }
  return { clientId, clientSecret }
}

function readTokenRecordRaw(root, label, options = {}) {
  const file = tokenPath(root, label, options)
  if (!existsSync(file)) return { file, exists: false, record: null, error: null }
  let text
  try {
    text = readFileSync(file, 'utf8')
  } catch {
    return { file, exists: true, record: null, error: 'unreadable' }
  }
  let raw
  try {
    raw = JSON.parse(text.replace(/^\uFEFF/, ''))
  } catch {
    return { file, exists: true, record: null, error: 'invalid' }
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { file, exists: true, record: null, error: 'invalid' }
  return { file, exists: true, record: raw, error: null }
}

function writeTokenRecord(root, label, record, options = {}) {
  const dir = secretsFor(root, options)
  const file = join(dir, tokenFileName(label))
  let tmp = null
  try {
    mkdirSync(dir, { recursive: true, mode: 0o700 })
    chmodSync(dir, 0o700)
    tmp = `${file}.${process.pid}.${randomBytes(6).toString('hex')}.tmp`
    writeFileSync(tmp, `${JSON.stringify(record, null, 2)}\n`, { mode: 0o600 })
    chmodSync(tmp, 0o600)
    renameSync(tmp, file)
    tmp = null
    chmodSync(file, 0o600)
  } catch {
    if (tmp) { try { rmSync(tmp, { force: true }) } catch { /* the write already failed */ } }
    throw new MailAuthError('storage_failed', 'mail: could not save the Gmail sign-in record in the secrets folder; check the folder permissions')
  }
}

function deleteTokenRecord(root, label, options = {}) {
  const file = tokenPath(root, label, options)
  try {
    rmSync(file, { force: true })
  } catch {
    throw new MailAuthError('storage_failed', 'mail: could not remove the Gmail sign-in record from the secrets folder; check the folder permissions')
  }
}

/**
 * Safe status for one account's Gmail sign-in: metadata only, never a token, or null when there is no record.
 * `connected` means a sign-in record with tokens is stored; `needs_reconnect` says Google no longer accepts it.
 */
export function tokenStatus(root, label, options = {}) {
  checkLabel(label)
  const loaded = readTokenRecordRaw(root, label, options)
  if (!loaded.exists) return null
  if (loaded.error || !loaded.record) {
    return {
      label, email: null, connected: false, needs_reconnect: true,
      reconnect_reason: 'The saved Gmail sign-in could not be read; connect your email again',
      scopes: [], connected_at: null, updated_at: null,
    }
  }
  const record = loaded.record
  const tokens = record.tokens && typeof record.tokens === 'object' && !Array.isArray(record.tokens) ? record.tokens : null
  const email = typeof record.email === 'string' && record.email.includes('@') ? record.email : null
  const hasToken = Boolean(tokens && ((typeof tokens.refresh_token === 'string' && tokens.refresh_token) || (typeof tokens.access_token === 'string' && tokens.access_token)))
  const usable = Boolean(email && hasToken)
  const needs = record.needs_reconnect === true || !usable
  const connected = usable && !needs
  return {
    label,
    email,
    connected,
    needs_reconnect: needs,
    reconnect_reason: needs ? (typeof record.reconnect_reason === 'string' && record.reconnect_reason ? record.reconnect_reason : RECONNECT_REASON) : null,
    scopes: Array.isArray(record.scopes) ? record.scopes.filter((scope) => typeof scope === 'string') : [],
    connected_at: typeof record.connected_at === 'string' ? record.connected_at : null,
    updated_at: typeof record.updated_at === 'string' ? record.updated_at : null,
  }
}

function makeFetch(fetchImpl) {
  if (typeof fetchImpl === 'function') return (...args) => fetchImpl(...args)
  if (typeof globalThis.fetch === 'function') return (...args) => globalThis.fetch(...args)
  throw new MailAuthError('auth_failed', 'mail: no HTTP client is available for Google sign-in')
}

function oauthClient(client, fetchImpl) {
  const doFetch = makeFetch(fetchImpl)
  return new OAuth2Client({
    ...(client ? { clientId: client.clientId, clientSecret: client.clientSecret } : {}),
    transporterOptions: { fetchImplementation: (...args) => doFetch(...args) },
  })
}

function oauthErrorInfo(err) {
  const data = err?.response?.data
  let body = data
  if (typeof body === 'string') {
    try { body = JSON.parse(body) } catch { body = null }
  }
  const object = body && typeof body === 'object' ? body : null
  const message = typeof err?.message === 'string' ? err.message : ''
  const code = (typeof object?.error === 'string' ? object.error : null) ?? (message.match(/\b(invalid_grant|invalid_client|unauthorized_client|access_denied|invalid_token)\b/)?.[1] ?? null)
  const description = typeof object?.error_description === 'string' ? object.error_description : ''
  const status = typeof err?.response?.status === 'number' ? err.response.status : null
  return { code, description, status, message }
}

function isInvalidGrant(info) {
  if (info.code === 'invalid_grant' || info.code === 'invalid_token') return true
  if (/\binvalid_grant\b/i.test(info.message)) return true
  return /expired or revoked|token has been expired|token has been revoked/i.test(`${info.description} ${info.message}`)
}

function makePkce() {
  const verifier = randomBytes(32).toString('base64url')
  const challenge = createHash('sha256').update(verifier).digest('base64url')
  return { verifier, challenge }
}

function sameState(given, expected) {
  if (typeof given !== 'string' || !given) return false
  const a = Buffer.from(given, 'utf8')
  const b = Buffer.from(expected, 'utf8')
  return a.length === b.length && timingSafeEqual(a, b)
}

function callbackParams(value, redirectUri, expectedState) {
  let params
  if (value instanceof URL) value = value.toString()
  if (typeof value === 'string') {
    let url
    try { url = new URL(value, redirectUri) } catch { url = null }
    const base = new URL(redirectUri)
    if (!url || url.origin !== base.origin || (url.pathname !== '/' && url.pathname !== '')) {
      throw new MailAuthError('auth_failed', 'mail: Google sign-in returned an unexpected response; try connecting again')
    }
    params = url.searchParams
  } else if (value instanceof URLSearchParams) {
    params = value
  } else if (value && typeof value === 'object') {
    params = new URLSearchParams()
    for (const key of ['code', 'state', 'error']) {
      if (value[key] !== undefined && value[key] !== null) params.set(key, String(value[key]))
    }
  } else {
    throw new MailAuthError('auth_failed', 'mail: Google sign-in returned an unexpected response; try connecting again')
  }
  if (!sameState(params.get('state'), expectedState)) {
    throw new MailAuthError('state_mismatch', 'mail: Google sign-in returned a mismatched state value; the attempt was refused, try connecting again')
  }
  const error = params.get('error')
  if (error) {
    const message = error === 'access_denied'
      ? 'mail: Google sign-in was cancelled or refused; connect your email again when you are ready'
      : 'mail: Google sign-in did not complete; try connecting again'
    throw new MailAuthError('auth_failed', message)
  }
  const code = params.get('code')
  if (!code) throw new MailAuthError('auth_failed', 'mail: Google sign-in returned no authorisation code; try connecting again')
  return code
}

function simulateResult(value) {
  if (value && typeof value === 'object' && !(value instanceof URL) && !(value instanceof URLSearchParams) && typeof value.url === 'string') return value.url
  return value
}

function callbackPage(ok) {
  const title = ok ? 'You can return to HaxJobs' : 'Google sign-in did not complete'
  const body = ok
    ? 'Google sign-in is complete. You can close this tab and return to HaxJobs.'
    : 'Google sign-in was not completed. Return to HaxJobs and try connecting again.'
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${title}</title><style>body{font-family:system-ui,sans-serif;margin:3rem auto;max-width:32rem;padding:0 1rem;color:#1d1d1f}h1{font-size:1.25rem}</style></head><body><main><h1>${title}</h1><p>${body}</p></main></body></html>`
}

function closeServer(server) {
  if (!server || !server.listening) return Promise.resolve()
  return new Promise((resolve) => {
    try {
      server.close(() => resolve())
      server.closeAllConnections?.()
    } catch { resolve() }
  })
}

function openSystemBrowser(url) {
  return new Promise((resolve, reject) => {
    const [cmd, args] = process.platform === 'darwin'
      ? ['open', [url]]
      : process.platform === 'win32'
        ? ['cmd', ['/c', 'start', '', url]]
        : ['xdg-open', [url]]
    let child
    try {
      child = spawn(cmd, args, { stdio: 'ignore', detached: true })
    } catch {
      reject(new MailAuthError('browser_failed', 'mail: could not open your browser for Google sign-in; try connecting again'))
      return
    }
    let done = false
    const finish = (fn, value) => { if (done) return; done = true; fn(value) }
    child.once('error', () => finish(reject, new MailAuthError('browser_failed', 'mail: could not open your browser for Google sign-in; try connecting again')))
    child.once('spawn', () => { child.unref?.(); finish(resolve) })
  })
}

async function readJson(res) {
  if (!res) return null
  try {
    if (typeof res.json === 'function') return await res.json()
    if (typeof res.text === 'function') return JSON.parse(await res.text())
  } catch { /* not JSON */ }
  return null
}

async function profileEmail({ fetchImpl, accessToken }) {
  let res
  try {
    res = await fetchImpl(PROFILE_URL, {
      method: 'GET',
      headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
    })
  } catch {
    throw new MailAuthError('auth_failed', 'mail: could not reach Gmail to confirm the account; check your connection and try connecting again')
  }
  const data = await readJson(res)
  const address = data && typeof data === 'object' && typeof data.emailAddress === 'string' ? data.emailAddress.trim() : ''
  if (!address || !address.includes('@')) {
    throw new MailAuthError('auth_failed', 'mail: could not confirm the Gmail account for this sign-in; try connecting again')
  }
  return address.toLowerCase()
}

/**
 * Connects one Gmail account through Google's desktop OAuth flow (loopback on 127.0.0.1 with a random port, PKCE
 * S256, checked state, offline access, consent). Each call asks for the cumulative scope set it is given. When an
 * existing healthy record already covers those scopes, the browser is skipped. A successful connect writes the token
 * record (mode 600 in a 700 folder), clears any reconnect flag and upserts the account entry in accounts.json.
 *
 * Options are injectable for tests: openBrowser(authUrl), callback (a function, URL, or {code,state} object that
 * simulates the browser return), fetchImpl, onAuthUrl, now, timeoutMs, secretsDir, force.
 * Returns safe metadata only: { label, scopes, connected: true, needs_reconnect: false } (no email, no tokens).
 */
export async function connectMailAccount(root, {
  label = 'apply',
  scopes = READ_SCOPES,
  openBrowser = null,
  callback = null,
  callbackUrl = null,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  fetchImpl = null,
  onAuthUrl = null,
  now = new Date(),
  secretsDir = null,
  force = false,
  prompt = 'consent',
} = {}) {
  checkLabel(label)
  const options = { secretsDir }
  const requested = normalizeScopes(scopes)
  const client = readClientConfig(root, options)
  const nowDate = toDate(now)
  const nowIso = isoTime(nowDate)
  const doFetch = makeFetch(fetchImpl)
  const simulate = callback ?? callbackUrl ?? null

  // Plan: an already-granted scope set skips the browser. A lapsed sign-in re-consents, as does a new scope.
  if (!force) {
    const current = readTokenRecordRaw(root, label, options)
    if (current.exists && current.record && current.record.needs_reconnect !== true) {
      const status = tokenStatus(root, label, options)
      if (status?.connected && hasScopes(status.scopes, requested)) {
        if (status.email) {
          try {
            upsertAccount(paths(root).mail, { label, user: status.email, provider: 'gmail', host: null, mailboxes: ['INBOX'] })
          } catch {
            throw new MailAuthError('storage_failed', 'mail: could not record the Gmail account in accounts.json; check the mail folder')
          }
        }
        return { label, scopes: status.scopes, connected: true, needs_reconnect: false }
      }
    }
  }

  const { verifier, challenge } = makePkce()
  const state = randomBytes(24).toString('base64url')
  let settle
  let settled = false
  let timer = null
  let server = null
  let redirectUri = null
  const callbackPromise = new Promise((resolve, reject) => { settle = { resolve, reject } })
  // The rejection may settle while the browser opener is still awaiting its request; keep Node from treating that
  // short window as an unhandled rejection. The original promise still rejects for the caller below.
  callbackPromise.catch(() => {})
  const finish = (fn, value) => {
    if (settled) return
    settled = true
    if (timer) clearTimeout(timer)
    fn(value)
  }
  const succeed = (code) => finish(settle.resolve, code)
  const fail = (err) => finish(settle.reject, err instanceof MailAuthError ? err : new MailAuthError('auth_failed', 'mail: Google sign-in did not complete; try connecting again'))

  server = createServer((req, res) => {
    let url
    try { url = new URL(req.url ?? '/', redirectUri ?? 'http://127.0.0.1') } catch { url = null }
    if (!url || req.method !== 'GET' || (url.pathname !== '/' && url.pathname !== '')) {
      try { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('Not found') } catch { /* socket already gone */ }
      return
    }
    try {
      const code = callbackParams(url.searchParams, redirectUri, state)
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
      res.end(callbackPage(true), () => succeed(code))
    } catch (err) {
      const known = err instanceof MailAuthError ? err : new MailAuthError('auth_failed', 'mail: Google sign-in did not complete; try connecting again')
      try {
        res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' })
        res.end(callbackPage(false), () => fail(known))
      } catch { fail(known) }
    }
  })

  try {
    try {
      await new Promise((resolve, reject) => {
        const onError = (err) => reject(err)
        server.once('error', onError)
        server.listen(0, '127.0.0.1', () => { server.removeListener('error', onError); resolve() })
      })
    } catch {
      throw new MailAuthError('auth_failed', 'mail: could not open a local listener for Google sign-in; try connecting again')
    }
    const address = server.address()
    const port = address && typeof address === 'object' ? address.port : null
    if (!port) throw new MailAuthError('auth_failed', 'mail: could not open a local listener for Google sign-in; try connecting again')
    redirectUri = `http://127.0.0.1:${port}`

    const clientWithPort = new OAuth2Client({
      clientId: client.clientId,
      clientSecret: client.clientSecret,
      redirectUri,
      transporterOptions: { fetchImplementation: (...args) => doFetch(...args) },
    })
    // No include_granted_scopes: Google's installed-app OAuth does not support incremental authorisation. Each
    // switch-on re-consents with the whole cumulative set (prompt=consent) and offline access.
    const authOptions = {
      access_type: 'offline',
      scope: requested,
      state,
      code_challenge: challenge,
      code_challenge_method: CodeChallengeMethod.S256,
    }
    if (prompt !== false && prompt !== null) authOptions.prompt = String(prompt || 'consent')
    const finalAuthUrl = clientWithPort.generateAuthUrl(authOptions)
    if (!/access_type=offline/.test(finalAuthUrl)) throw new MailAuthError('auth_failed', 'mail: Google sign-in could not be prepared; try connecting again')

    timer = setTimeout(() => {
      fail(new MailAuthError('callback_timeout', 'mail: Google sign-in timed out; try connecting again'))
    }, Math.max(1, Number(timeoutMs) || DEFAULT_TIMEOUT_MS))
    timer.unref?.()

    if (typeof onAuthUrl === 'function') {
      try { await onAuthUrl(finalAuthUrl) } catch (err) {
        fail(err instanceof MailAuthError ? err : new MailAuthError('auth_failed', 'mail: Google sign-in did not start; try connecting again'))
      }
    }

    if (!settled) {
      try {
        if (simulate === null) {
          if (typeof openBrowser === 'function') await openBrowser(finalAuthUrl)
          else await openSystemBrowser(finalAuthUrl)
        } else if (typeof openBrowser === 'function') {
          await openBrowser(finalAuthUrl)
        }
      } catch (err) {
        fail(err instanceof MailAuthError ? err : new MailAuthError('browser_failed', 'mail: could not open your browser for Google sign-in; try connecting again'))
      }
    }

    if (!settled && simulate !== null) {
      let returned
      try {
        returned = typeof simulate === 'function'
          ? await simulate({ authUrl: finalAuthUrl, redirectUri, state, codeVerifier: verifier, timeoutMs })
          : simulate
      } catch (err) {
        fail(err instanceof MailAuthError ? err : new MailAuthError('auth_failed', 'mail: Google sign-in did not complete; try connecting again'))
      }
      if (!settled && returned !== undefined && returned !== null) {
        try { succeed(callbackParams(simulateResult(returned), redirectUri, state)) } catch (err) {
          fail(err instanceof MailAuthError ? err : new MailAuthError('auth_failed', 'mail: Google sign-in did not complete; try connecting again'))
        }
      }
    }

    const code = await callbackPromise
    await closeServer(server)
    server = null
    if (timer) { clearTimeout(timer); timer = null }

    let tokenResult
    try {
      tokenResult = await clientWithPort.getToken({ code, codeVerifier: verifier })
    } catch (err) {
      const info = oauthErrorInfo(err)
      if (info.code === 'invalid_client' || info.code === 'unauthorized_client') {
        throw new MailAuthError('client_invalid', 'mail: Google refused the OAuth client in gmail-client.json; check that it is a Desktop app client')
      }
      throw new MailAuthError('auth_failed', 'mail: Google sign-in could not be completed; try connecting again')
    }
    const tokens = tokenResult.tokens && typeof tokenResult.tokens === 'object' ? tokenResult.tokens : {}
    if (typeof tokens.access_token !== 'string' || !tokens.access_token) {
      throw new MailAuthError('auth_failed', 'mail: Google sign-in did not return an access token; try connecting again')
    }
    if (typeof tokens.refresh_token !== 'string' || !tokens.refresh_token) {
      throw new MailAuthError('auth_failed', 'mail: Google did not grant a lasting sign-in; try connecting again and keep every consent box ticked')
    }

    const scopeText = typeof tokens.scope === 'string' && tokens.scope.trim()
      ? tokens.scope
      : (typeof tokenResult.res?.data?.scope === 'string' ? tokenResult.res.data.scope : '')
    const granted = scopeText ? [...new Set(scopeText.split(/\s+/).filter(Boolean))] : [...requested]
    if (missingScopes(granted, requested).length) {
      throw new MailAuthError('scope_denied', 'mail: Google did not grant all the permissions HaxJobs asked for; connect again and keep every consent box ticked')
    }

    const email = await profileEmail({ fetchImpl: doFetch, accessToken: tokens.access_token })
    const existing = readTokenRecordRaw(root, label, options).record
    const previousEmail = existing && typeof existing.email === 'string' ? existing.email.toLowerCase() : null
    const record = {
      email,
      scopes: granted,
      connected_at: previousEmail === email && typeof existing?.connected_at === 'string' ? existing.connected_at : nowIso,
      updated_at: nowIso,
      needs_reconnect: false,
      reconnect_reason: null,
      tokens: {
        access_token: tokens.access_token,
        refresh_token: tokens.refresh_token,
        token_type: typeof tokens.token_type === 'string' && tokens.token_type ? tokens.token_type : 'Bearer',
        expiry_date: Number.isFinite(tokens.expiry_date) ? tokens.expiry_date : nowDate.getTime() + 3600000,
      },
    }
    const existedBefore = readTokenRecordRaw(root, label, options).exists
    writeTokenRecord(root, label, record, options)
    try {
      upsertAccount(paths(root).mail, { label, user: email, provider: 'gmail', host: null, mailboxes: ['INBOX'] })
    } catch {
      if (!existedBefore) { try { deleteTokenRecord(root, label, options) } catch { /* the account write already failed */ } }
      throw new MailAuthError('storage_failed', 'mail: could not record the Gmail account in accounts.json; check the mail folder')
    }
    return { label, scopes: granted, connected: true, needs_reconnect: false }
  } finally {
    if (timer) clearTimeout(timer)
    if (server) await closeServer(server)
  }
}

function markNeedsReconnect(root, label, record, nowDate, options) {
  const next = { ...record, updated_at: isoTime(nowDate), needs_reconnect: true, reconnect_reason: RECONNECT_REASON }
  try { writeTokenRecord(root, label, next, options) } catch { /* the caller still gets reconnect_required */ }
  return next
}

/**
 * The current access token for one account, refreshing it with Google when it is missing or near expiry. A rotated
 * refresh token is persisted. When Google no longer accepts the refresh token (invalid_grant, Testing mode's weekly
 * lapse), the record is marked needs_reconnect with a calm reason and MailAuthError('reconnect_required') is thrown.
 * The access token is returned by this function alone; errors never include it.
 */
export async function getAccessToken(root, label, { fetchImpl = null, now = new Date(), secretsDir = null, forceRefresh = false } = {}) {
  checkLabel(label)
  const options = { secretsDir }
  const loaded = readTokenRecordRaw(root, label, options)
  if (!loaded.exists) {
    throw new MailAuthError('reconnect_required', `mail: no Gmail sign-in for account "${label}"; connect your email first`)
  }
  if (!loaded.record) {
    throw new MailAuthError('reconnect_required', `mail: the Gmail sign-in for account "${label}" could not be read; connect your email again`)
  }
  const record = loaded.record
  if (record.needs_reconnect === true) {
    throw new MailAuthError('reconnect_required', `mail: Google sign-in for account "${label}" needs reconnecting; connect your email again`)
  }
  const nowDate = toDate(now)
  const tokens = record.tokens && typeof record.tokens === 'object' && !Array.isArray(record.tokens) ? record.tokens : {}
  const access = typeof tokens.access_token === 'string' && tokens.access_token ? tokens.access_token : null
  const refresh = typeof tokens.refresh_token === 'string' && tokens.refresh_token ? tokens.refresh_token : null
  const expiry = Number.isFinite(tokens.expiry_date) ? tokens.expiry_date : null
  if (!forceRefresh && access && expiry !== null && expiry > nowDate.getTime() + EXPIRY_SKEW_MS) return access

  if (!refresh) {
    markNeedsReconnect(root, label, record, nowDate, options)
    throw new MailAuthError('reconnect_required', `mail: Google sign-in for account "${label}" needs reconnecting; connect your email again`)
  }

  // Refresh needs the OAuth client. A missing or broken client is reported as such and does not mark the token lapsed.
  const client = readClientConfig(root, options)
  const oauth = oauthClient(client, fetchImpl)
  oauth.setCredentials({ ...(access ? { access_token: access } : {}), refresh_token: refresh, ...(expiry !== null ? { expiry_date: expiry } : {}) })

  let refreshed
  try {
    if (typeof oauth.refreshToken === 'function') {
      // refreshToken returns the token response unchanged, so a rotated refresh_token survives; refreshAccessToken
      // copies the old refresh_token over it.
      refreshed = await oauth.refreshToken(refresh)
    } else {
      const result = await oauth.refreshAccessToken()
      refreshed = { tokens: result.credentials, res: result.res }
    }
  } catch (err) {
    const info = oauthErrorInfo(err)
    if (isInvalidGrant(info)) {
      markNeedsReconnect(root, label, record, nowDate, options)
      throw new MailAuthError('reconnect_required', `mail: Google sign-in for account "${label}" has expired; connect your email again`)
    }
    if (info.code === 'invalid_client' || info.code === 'unauthorized_client') {
      throw new MailAuthError('client_invalid', 'mail: Google refused the OAuth client in gmail-client.json; check that it is a Desktop app client')
    }
    throw new MailAuthError('auth_failed', `mail: could not refresh the Gmail sign-in for account "${label}"; check your connection and try again`)
  }

  const fresh = refreshed?.tokens && typeof refreshed.tokens === 'object' ? refreshed.tokens : {}
  const freshAccess = typeof fresh.access_token === 'string' && fresh.access_token ? fresh.access_token : null
  if (!freshAccess) {
    throw new MailAuthError('auth_failed', `mail: Google returned no new access token for account "${label}"; try connecting again`)
  }
  const freshRefresh = typeof fresh.refresh_token === 'string' && fresh.refresh_token ? fresh.refresh_token : refresh
  const freshExpiry = Number.isFinite(fresh.expiry_date) ? fresh.expiry_date : nowDate.getTime() + 3600000
  const freshScopes = typeof fresh.scope === 'string' && fresh.scope.trim()
    ? [...new Set(fresh.scope.split(/\s+/).filter(Boolean))]
    : (Array.isArray(record.scopes) ? record.scopes : [])
  const nextRecord = {
    ...record,
    scopes: freshScopes,
    updated_at: isoTime(nowDate),
    needs_reconnect: false,
    reconnect_reason: null,
    tokens: {
      access_token: freshAccess,
      refresh_token: freshRefresh,
      token_type: typeof fresh.token_type === 'string' && fresh.token_type ? fresh.token_type : (typeof tokens.token_type === 'string' && tokens.token_type ? tokens.token_type : 'Bearer'),
      expiry_date: freshExpiry,
    },
  }
  writeTokenRecord(root, label, nextRecord, options)
  return freshAccess
}

/**
 * Disconnects one Gmail account: asks Google to revoke the refresh token (falling back to the access token), deletes
 * the token record and removes the Gmail account entry. Nothing in the mailbox is changed. A revoke that Google
 * refuses or that fails on the network still leaves the local record removed; `revoked` then says so.
 *
 * A label that belongs to an IMAP (or stub) account is refused with MailAuthError('not_gmail') before anything is
 * touched, so Disconnect can never remove a legacy account. With no Gmail account entry and no token record the call
 * changes nothing and returns { label, revoked: false, removed: false }.
 */
export async function disconnectMailAccount(root, { label = 'apply', fetchImpl = null, secretsDir = null } = {}) {
  checkLabel(label)
  const options = { secretsDir }
  const mailDir = paths(root).mail
  let accounts
  try {
    accounts = loadAccounts(mailDir)
  } catch {
    throw new MailAuthError('storage_failed', 'mail: could not read accounts.json; check the mail folder')
  }
  const entry = accounts.find((a) => a.label === label)
  if (entry && entry.provider !== 'gmail') {
    throw new MailAuthError('not_gmail', `mail: the account "${label}" is not a Gmail account; nothing to disconnect`)
  }
  const loaded = readTokenRecordRaw(root, label, options)
  if (!entry && !loaded.exists) return { label, revoked: false, removed: false }

  let revoked = false
  if (loaded.exists && loaded.record) {
    const tokens = loaded.record.tokens && typeof loaded.record.tokens === 'object' && !Array.isArray(loaded.record.tokens) ? loaded.record.tokens : {}
    const candidates = [...new Set([tokens.refresh_token, tokens.access_token].filter((t) => typeof t === 'string' && t))]
    if (candidates.length) {
      const oauth = oauthClient(null, fetchImpl)
      for (const token of candidates) {
        try {
          const res = await oauth.revokeToken(token)
          const status = typeof res?.status === 'number' ? res.status : 0
          if (status >= 200 && status < 300) { revoked = true; break }
        } catch { /* try the other token, then carry on with the local removal */ }
      }
    }
  }
  if (loaded.exists) deleteTokenRecord(root, label, options)
  let removed = false
  if (entry) {
    try {
      removeAccount(mailDir, label)
    } catch {
      throw new MailAuthError('storage_failed', 'mail: could not update accounts.json; check the mail folder')
    }
    removed = true
  }
  return { label, revoked, removed }
}

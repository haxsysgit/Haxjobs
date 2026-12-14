// Plan 011.5 M1: desktop Google OAuth (loopback + PKCE), token store and reconnect, against injected fetch/browser/
// callbacks and a temporary HAXJOBS_HOME. No real Google network, no real browser, no real client JSON or token.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync, chmodSync } from 'node:fs'
import { get as httpGet } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { writePerson } from './helpers.mjs'
import { loadAccounts } from '../lib/mail/store.mjs'
import {
  GMAIL_CLIENT_FILE,
  MailAuthError,
  READ_SCOPES,
  RECONNECT_REASON,
  SCOPES,
  SCOPE_URLS,
  clientConfigPath,
  connectMailAccount,
  disconnectMailAccount,
  getAccessToken,
  hasClientConfig,
  hasScopes,
  missingScopes,
  scopesFor,
  tokenFileName,
  tokenPath,
  tokenStatus,
} from '../lib/mail/auth.mjs'

const CLIENT_ID = 'client-123.apps.googleusercontent.com'
const CLIENT_SECRET = 'GOCSPX-test-client-secret'
const ACCESS_TOKEN = 'ya29.test-access-token'
const REFRESH_TOKEN = '1//test-refresh-token'
const EMAIL = 'owner@example.com'
const NOW = new Date('2026-12-14T12:00:00Z')
const NOW_ISO = '2026-12-14T12:00:00Z'

function assertNoLeak(value, where = 'value') {
  const text = typeof value === 'string' ? value : `${JSON.stringify(value)}\n${String(value?.stack ?? '')}`
  for (const secret of [ACCESS_TOKEN, REFRESH_TOKEN, CLIENT_SECRET, 'GOCSPX-']) {
    assert.ok(!text.includes(secret), `${where} leaks a secret`)
  }
}

function setup({ client = true, accounts = null, clientContent = undefined } = {}) {
  const tmp = mkdtempSync(join(tmpdir(), 'hj-oauth-'))
  const home = join(tmp, 'home')
  const savedHome = process.env.HAXJOBS_HOME
  process.env.HAXJOBS_HOME = home
  const root = join(tmp, 'person')
  writePerson(root)
  const secrets = join(home, 'secrets', 'test')
  const mailDir = join(root, 'campaign', 'mail')
  mkdirSync(secrets, { recursive: true, mode: 0o700 })
  if (accounts !== null) {
    mkdirSync(mailDir, { recursive: true })
    writeFileSync(join(mailDir, 'accounts.json'), `${JSON.stringify(accounts, null, 2)}\n`)
  }
  if (client) {
    const content = clientContent !== undefined
      ? clientContent
      : JSON.stringify({ installed: { client_id: CLIENT_ID, client_secret: CLIENT_SECRET, redirect_uris: ['http://localhost'] } })
    writeFileSync(join(secrets, GMAIL_CLIENT_FILE), content, { mode: 0o600 })
  }
  return {
    tmp, home, root, secrets, mailDir,
    tokenFile: join(secrets, 'gmail-token-apply.json'),
    cleanup() {
      if (savedHome === undefined) delete process.env.HAXJOBS_HOME
      else process.env.HAXJOBS_HOME = savedHome
      rmSync(tmp, { recursive: true, force: true })
    },
  }
}

function tokenRecord({
  scopes = [SCOPES[0]],
  expiry = Date.now() + 3600000,
  needs = false,
  reason = null,
  email = EMAIL,
  access = ACCESS_TOKEN,
  refresh = REFRESH_TOKEN,
  connectedAt = '2026-12-01T00:00:00Z',
  updatedAt = '2026-12-01T00:00:00Z',
} = {}) {
  return {
    email,
    scopes,
    connected_at: connectedAt,
    updated_at: updatedAt,
    needs_reconnect: needs,
    reconnect_reason: reason,
    tokens: { access_token: access, refresh_token: refresh, token_type: 'Bearer', expiry_date: expiry },
  }
}

function writeTokenRecord(secrets, record, label = 'apply') {
  mkdirSync(secrets, { recursive: true, mode: 0o700 })
  writeFileSync(join(secrets, `gmail-token-${label}.json`), `${JSON.stringify(record, null, 2)}\n`, { mode: 0o600 })
}

function tokenResponse(overrides = {}) {
  return {
    access_token: ACCESS_TOKEN,
    expires_in: 3600,
    refresh_token: REFRESH_TOKEN,
    scope: READ_SCOPES.join(' '),
    token_type: 'Bearer',
    ...overrides,
  }
}

function googleFetch({ code = tokenResponse(), refresh = null, profile = { emailAddress: EMAIL, historyId: '1000', messagesTotal: 3 }, revokeStatus = 200, onCall = null } = {}) {
  const calls = []
  const fetchImpl = async (input, init = {}) => {
    const url = typeof input === 'string' ? input : String(input?.url ?? input)
    const method = String(init?.method ?? 'GET').toUpperCase()
    const headers = init?.headers instanceof Headers ? init.headers : new Headers(init?.headers ?? {})
    let body = init?.body
    if (body instanceof URLSearchParams) body = Object.fromEntries(body.entries())
    else if (typeof body === 'string') { try { body = Object.fromEntries(new URLSearchParams(body)) } catch { /* keep raw */ } }
    const call = { url, method, headers, body, authorization: headers.get('authorization') }
    calls.push(call)
    if (onCall) {
      const custom = await onCall(call)
      if (custom !== undefined) return custom
    }
    if (url === 'https://oauth2.googleapis.com/token') {
      const payload = body?.grant_type === 'refresh_token' ? (refresh ?? code) : code
      if (payload && payload.__error) {
        return new Response(JSON.stringify({ error: payload.__error, error_description: payload.__description ?? '' }), { status: payload.__status ?? 400, headers: { 'content-type': 'application/json' } })
      }
      const out = typeof payload === 'function' ? await payload(call) : payload
      return new Response(JSON.stringify(out), { status: 200, headers: { 'content-type': 'application/json' } })
    }
    if (url === 'https://gmail.googleapis.com/gmail/v1/users/me/profile') {
      const payload = typeof profile === 'function' ? await profile(call) : profile
      if (payload && payload.__status) return new Response(JSON.stringify(payload.body ?? {}), { status: payload.__status, headers: { 'content-type': 'application/json' } })
      return new Response(JSON.stringify(payload), { status: 200, headers: { 'content-type': 'application/json' } })
    }
    if (url.startsWith('https://oauth2.googleapis.com/revoke')) {
      if (revokeStatus >= 200 && revokeStatus < 300) return new Response('', { status: revokeStatus })
      return new Response(JSON.stringify({ error: 'invalid_token' }), { status: revokeStatus, headers: { 'content-type': 'application/json' } })
    }
    throw new Error(`unexpected request ${method} ${url}`)
  }
  return { fetchImpl, calls }
}

function validCallback(ctx) {
  return { code: 'auth-code-123', state: new URL(ctx.authUrl).searchParams.get('state') }
}

function loopbackGet(url) {
  return new Promise((resolve, reject) => {
    const req = httpGet(url, { agent: false, headers: { Connection: 'close' } }, (res) => {
      let body = ''
      res.setEncoding('utf8')
      res.on('data', (chunk) => { body += chunk })
      res.on('end', () => resolve({ status: res.statusCode, body }))
    })
    req.setTimeout(3000, () => req.destroy(new Error('loopback request timed out')))
    req.on('error', reject)
  })
}

test('scopes: six URLs, read-only first, cumulative set for each switched-on capability', () => {
  assert.deepEqual(SCOPES, [
    'https://www.googleapis.com/auth/gmail.readonly',
    'https://www.googleapis.com/auth/gmail.labels',
    'https://www.googleapis.com/auth/gmail.modify',
    'https://www.googleapis.com/auth/gmail.compose',
    'https://www.googleapis.com/auth/gmail.send',
    'https://www.googleapis.com/auth/calendar.events',
  ])
  assert.deepEqual(READ_SCOPES, [SCOPE_URLS.readonly])
  assert.deepEqual(scopesFor(), READ_SCOPES)
  assert.deepEqual(scopesFor({ filing: 'off', drafts: 'off', notify: 'off', calendar: 'off' }), READ_SCOPES)
  assert.deepEqual(scopesFor({ filing: 'on' }), [SCOPE_URLS.readonly, SCOPE_URLS.labels, SCOPE_URLS.modify])
  assert.deepEqual(scopesFor({ drafts: true }), [SCOPE_URLS.readonly, SCOPE_URLS.compose])
  assert.deepEqual(scopesFor({ notify: 'on' }), [SCOPE_URLS.readonly, SCOPE_URLS.send])
  assert.deepEqual(scopesFor({ calendar: 'yes' }), [SCOPE_URLS.readonly, SCOPE_URLS.calendar])
  assert.deepEqual(scopesFor({ filing: 'on', drafts: 'on', notify: 'on', calendar: 'on' }), SCOPES)
  assert.deepEqual(scopesFor({ filing: 'on', drafts: 'off', notify: false }), [SCOPE_URLS.readonly, SCOPE_URLS.labels, SCOPE_URLS.modify])
  assert.equal(new Set(scopesFor({ filing: 'on', drafts: 'on' })).size, 4)
  assert.equal(hasScopes(SCOPES, [SCOPE_URLS.modify]), true)
  assert.deepEqual(missingScopes([SCOPE_URLS.readonly], [SCOPE_URLS.readonly, SCOPE_URLS.compose]), [SCOPE_URLS.compose])
})

test('client config: presence only, token filename checked, label cannot leave the secrets folder', () => {
  const env = setup({ client: false })
  try {
    assert.equal(hasClientConfig(env.root), false)
    assert.equal(existsSync(clientConfigPath(env.root)), false)
    assert.equal(tokenFileName('apply'), 'gmail-token-apply.json')
    assert.equal(tokenPath(env.root, 'apply'), join(env.secrets, 'gmail-token-apply.json'))
    assert.throws(() => tokenFileName('../apply'), (err) => err instanceof MailAuthError && err.code === 'invalid_label')
    assert.throws(() => tokenStatus(env.root, 'BAD'), (err) => err instanceof MailAuthError && err.code === 'invalid_label')
    assert.equal(tokenStatus(env.root, 'apply'), null)
    // Presence only: an invalid file still reports as present and is not read by hasClientConfig.
    writeFileSync(clientConfigPath(env.root), 'not json at all GOCSPX-should-not-leak', { mode: 0o600 })
    assert.equal(hasClientConfig(env.root), true)
  } finally { env.cleanup() }
})

test('connect: loopback + PKCE S256 + state + offline consent, token store modes, account entry and safe status', async () => {
  const env = setup({ accounts: null })
  try {
    // Start with a looser folder mode to prove connect tightens the secrets folder to 700.
    chmodSync(env.secrets, 0o755)
    const { fetchImpl, calls } = googleFetch({ code: tokenResponse() })
    const authUrls = []
    let opened = 0
    let ctxSeen = null
    let browserUrl = null
    const result = await connectMailAccount(env.root, {
      label: 'apply',
      fetchImpl,
      now: NOW,
      onAuthUrl: (url) => authUrls.push(url),
      openBrowser: async (url) => { opened++; browserUrl = url },
      callback: async (ctx) => { ctxSeen = ctx; return { code: 'auth-code-123', state: new URL(browserUrl).searchParams.get('state') } },
    })

    assert.equal(opened, 1)
    assert.equal(authUrls.length, 1)
    assert.equal(authUrls[0], browserUrl)
    assert.deepEqual(result, { label: 'apply', scopes: [SCOPE_URLS.readonly], connected: true, needs_reconnect: false })
    assert.equal('email' in result, false)
    assertNoLeak(result, 'connect result')
    assert.ok(!JSON.stringify(result).includes(EMAIL))

    const url = new URL(browserUrl)
    assert.equal(`${url.origin}${url.pathname}`, 'https://accounts.google.com/o/oauth2/v2/auth')
    assert.equal(url.searchParams.get('client_id'), CLIENT_ID)
    assert.equal(url.searchParams.get('response_type'), 'code')
    assert.equal(url.searchParams.get('scope'), SCOPE_URLS.readonly)
    assert.equal(url.searchParams.get('access_type'), 'offline')
    assert.equal(url.searchParams.get('prompt'), 'consent')
    assert.equal(url.searchParams.get('code_challenge_method'), 'S256')
    assert.ok((url.searchParams.get('state') ?? '').length >= 20)
    assert.ok((url.searchParams.get('code_challenge') ?? '').length >= 43)
    assert.match(url.searchParams.get('redirect_uri'), /^http:\/\/127\.0\.0\.1:\d+$/)
    assert.equal(url.searchParams.get('redirect_uri'), ctxSeen.redirectUri)
    assert.equal(url.searchParams.has('include_granted_scopes'), false)
    assert.equal(url.searchParams.has('client_secret'), false)
    assert.equal(url.searchParams.has('login_hint'), false)
    assert.ok(!browserUrl.includes(CLIENT_SECRET))
    assert.ok(!browserUrl.includes(EMAIL))

    assert.equal(calls.length, 2)
    const tokenCall = calls.find((c) => c.url === 'https://oauth2.googleapis.com/token')
    assert.equal(tokenCall.method, 'POST')
    assert.equal(tokenCall.body.grant_type, 'authorization_code')
    assert.equal(tokenCall.body.code, 'auth-code-123')
    assert.equal(tokenCall.body.client_id, CLIENT_ID)
    assert.equal(tokenCall.body.client_secret, CLIENT_SECRET)
    assert.equal(tokenCall.body.redirect_uri, ctxSeen.redirectUri)
    const expectedChallenge = createHash('sha256').update(tokenCall.body.code_verifier).digest('base64url')
    assert.equal(expectedChallenge, url.searchParams.get('code_challenge'))

    const profileCall = calls.find((c) => c.url === 'https://gmail.googleapis.com/gmail/v1/users/me/profile')
    assert.equal(profileCall.method, 'GET')
    assert.equal(profileCall.authorization, `Bearer ${ACCESS_TOKEN}`)
    assert.ok(!profileCall.url.includes(EMAIL))
    assert.equal(calls.filter((c) => c.url.startsWith('https://oauth2.googleapis.com/revoke')).length, 0)

    // Token record: mode 600 in a 700 folder, safe top-level metadata, tokens nested only.
    assert.equal(statSync(env.secrets).mode & 0o777, 0o700)
    assert.equal(statSync(env.tokenFile).mode & 0o777, 0o600)
    const record = JSON.parse(readFileSync(env.tokenFile, 'utf8'))
    assert.deepEqual(Object.keys(record).sort(), ['connected_at', 'email', 'needs_reconnect', 'reconnect_reason', 'scopes', 'tokens', 'updated_at'])
    assert.equal(record.email, EMAIL)
    assert.deepEqual(record.scopes, [SCOPE_URLS.readonly])
    assert.equal(record.connected_at, NOW_ISO)
    assert.equal(record.updated_at, NOW_ISO)
    assert.equal(record.needs_reconnect, false)
    assert.equal(record.reconnect_reason, null)
    assert.equal(record.tokens.access_token, ACCESS_TOKEN)
    assert.equal(record.tokens.refresh_token, REFRESH_TOKEN)
    assert.equal(record.tokens.token_type, 'Bearer')
    assert.ok(record.tokens.expiry_date > Date.now())
    for (const key of ['access_token', 'refresh_token', 'client_secret']) assert.equal(key in record, false)

    // Accounts entry is provider-aware, no password, and upsert worked on a fresh mail folder.
    const accounts = loadAccounts(env.mailDir)
    assert.equal(accounts.length, 1)
    assert.equal(accounts[0].label, 'apply')
    assert.equal(accounts[0].provider, 'gmail')
    assert.equal(accounts[0].user, EMAIL)
    assert.equal(accounts[0].host, null)
    assert.equal('password' in accounts[0], false)

    const status = tokenStatus(env.root, 'apply')
    assert.deepEqual(status, {
      label: 'apply', email: EMAIL, connected: true, needs_reconnect: false, reconnect_reason: null,
      scopes: [SCOPE_URLS.readonly], connected_at: NOW_ISO, updated_at: NOW_ISO,
    })
    assertNoLeak(status, 'tokenStatus')
    for (const key of ['tokens', 'access_token', 'refresh_token', 'client_secret']) assert.equal(key in status, false)
  } finally { env.cleanup() }
})

test('connect: state mismatch, missing state and access_denied are refused without exchanging a code', async () => {
  for (const [name, makeCallback, code, pattern] of [
    ['wrong state', (ctx) => ({ code: 'auth-code-123', state: `${ctx.state}-tampered` }), 'state_mismatch', /state/i],
    ['missing state', () => ({ code: 'auth-code-123' }), 'state_mismatch', /state/i],
    ['access denied', (ctx) => ({ error: 'access_denied', state: ctx.state }), 'auth_failed', /cancelled|refused/i],
  ]) {
    const env = setup({ accounts: null })
    try {
      const { fetchImpl, calls } = googleFetch()
      let opened = 0
      await assert.rejects(
        connectMailAccount(env.root, {
          label: 'apply',
          fetchImpl,
          now: NOW,
          openBrowser: async () => { opened++ },
          callback: makeCallback,
        }),
        (err) => {
          assert.ok(err instanceof MailAuthError, name)
          assert.equal(err.code, code, name)
          assert.match(err.message, pattern, name)
          assertNoLeak(err, name)
          return true
        },
      )
      assert.equal(opened, 1, name)
      assert.equal(calls.length, 0, `${name}: no token or profile request`)
      assert.equal(existsSync(env.tokenFile), false, `${name}: no token record`)
      assert.equal(existsSync(join(env.mailDir, 'accounts.json')), false, `${name}: no accounts entry`)
    } finally { env.cleanup() }
  }
})

test('connect: real loopback listener receives the callback and returns a calm page', async () => {
  const env = setup({ accounts: null })
  try {
    const { fetchImpl, calls } = googleFetch({ code: tokenResponse() })
    let page = null
    const result = await connectMailAccount(env.root, {
      label: 'apply',
      fetchImpl,
      now: NOW,
      openBrowser: async (authUrl) => {
        const url = new URL(authUrl)
        const redirect = url.searchParams.get('redirect_uri')
        page = await loopbackGet(`${redirect}?code=loopback-code&state=${encodeURIComponent(url.searchParams.get('state'))}`)
      },
    })
    assert.equal(result.connected, true)
    assert.equal(page.status, 200)
    assert.match(page.body, /return to HaxJobs/i)
    assert.ok(!page.body.includes('loopback-code'))
    assert.ok(!page.body.includes(REFRESH_TOKEN))
    const tokenCall = calls.find((c) => c.url === 'https://oauth2.googleapis.com/token')
    assert.equal(tokenCall.body.code, 'loopback-code')
    assert.equal(existsSync(env.tokenFile), true)
  } finally { env.cleanup() }
})

test('connect: a real loopback callback with a wrong state is refused with 400 and nothing is stored', async () => {
  const env = setup({ accounts: null })
  try {
    const { fetchImpl, calls } = googleFetch()
    let page = null
    await assert.rejects(
      connectMailAccount(env.root, {
        label: 'apply',
        fetchImpl,
        now: NOW,
        openBrowser: async (authUrl) => {
          const url = new URL(authUrl)
          const redirect = url.searchParams.get('redirect_uri')
          page = await loopbackGet(`${redirect}?code=stolen-code&state=wrong-state`)
        },
      }),
      (err) => err instanceof MailAuthError && err.code === 'state_mismatch',
    )
    assert.equal(page.status, 400)
    assert.match(page.body, /not completed/i)
    assert.equal(calls.length, 0)
    assert.equal(existsSync(env.tokenFile), false)
  } finally { env.cleanup() }
})

test('connect: callback timeout and browser failure are calm MailAuthErrors and leave no token', async () => {
  const env = setup({ accounts: null })
  try {
    const { fetchImpl, calls } = googleFetch()
    const started = Date.now()
    await assert.rejects(
      connectMailAccount(env.root, {
        label: 'apply',
        fetchImpl,
        now: NOW,
        timeoutMs: 60,
        openBrowser: async () => {},
      }),
      (err) => {
        assert.ok(err instanceof MailAuthError)
        assert.equal(err.code, 'callback_timeout')
        assert.match(err.message, /timed out/i)
        assertNoLeak(err, 'timeout error')
        return true
      },
    )
    assert.ok(Date.now() - started < 3000)
    assert.equal(calls.length, 0)
    assert.equal(existsSync(env.tokenFile), false)

    await assert.rejects(
      connectMailAccount(env.root, {
        label: 'apply',
        fetchImpl,
        now: NOW,
        timeoutMs: 2000,
        openBrowser: async () => { throw new Error('no browser on this desktop') },
      }),
      (err) => err instanceof MailAuthError && err.code === 'browser_failed' && /browser/i.test(err.message),
    )
    assert.equal(calls.length, 0)
    assert.equal(existsSync(env.tokenFile), false)
  } finally { env.cleanup() }
})

test('connect: client missing, invalid JSON, web client and missing secret are calm and never leak the file', async () => {
  // Missing file.
  let env = setup({ client: false })
  try {
    const { fetchImpl, calls } = googleFetch()
    let opened = 0
    await assert.rejects(
      connectMailAccount(env.root, { label: 'apply', fetchImpl, openBrowser: async () => { opened++ } }),
      (err) => {
        assert.ok(err instanceof MailAuthError)
        assert.equal(err.code, 'client_missing')
        assert.match(err.message, /gmail-client\.json/)
        assert.match(err.message, /missing/i)
        assertNoLeak(err, 'client missing')
        return true
      },
    )
    assert.equal(opened, 0)
    assert.equal(calls.length, 0)
    assert.equal(existsSync(env.tokenFile), false)
  } finally { env.cleanup() }

  // Invalid JSON that contains a client secret must not be quoted in the error.
  const brokenSecret = 'GOCSPX-broken-json-secret'
  env = setup({ client: false })
  try {
    writeFileSync(join(env.secrets, GMAIL_CLIENT_FILE), `{"installed": {"client_secret": "${brokenSecret}",`, { mode: 0o600 })
    assert.equal(hasClientConfig(env.root), true)
    await assert.rejects(
      connectMailAccount(env.root, { label: 'apply', fetchImpl: googleFetch().fetchImpl, openBrowser: async () => { assert.fail('must not open a browser') } }),
      (err) => {
        assert.ok(err instanceof MailAuthError)
        assert.equal(err.code, 'client_invalid')
        assert.match(err.message, /not valid JSON/i)
        assert.ok(!err.message.includes(brokenSecret))
        assert.ok(!String(err.stack).includes(brokenSecret))
        return true
      },
    )
  } finally { env.cleanup() }

  // A web client is the wrong kind.
  env = setup({ clientContent: JSON.stringify({ web: { client_id: 'web-id', client_secret: CLIENT_SECRET } }) })
  try {
    await assert.rejects(
      connectMailAccount(env.root, { label: 'apply', fetchImpl: googleFetch().fetchImpl, openBrowser: async () => { assert.fail('must not open a browser') } }),
      (err) => {
        assert.ok(err instanceof MailAuthError)
        assert.equal(err.code, 'client_invalid')
        assert.match(err.message, /desktop/i)
        assertNoLeak(err, 'web client error')
        return true
      },
    )
  } finally { env.cleanup() }

  // Installed client without its secret.
  env = setup({ clientContent: JSON.stringify({ installed: { client_id: 'desktop-id' } }) })
  try {
    await assert.rejects(
      connectMailAccount(env.root, { label: 'apply', fetchImpl: googleFetch().fetchImpl, openBrowser: async () => { assert.fail('must not open a browser') } }),
      (err) => err instanceof MailAuthError && err.code === 'client_invalid' && /client id or secret/i.test(err.message),
    )
  } finally { env.cleanup() }
})

test('connect: switch-on re-consents with the cumulative scope set, prompt=consent, no include_granted_scopes', async () => {
  const env = setup({ accounts: [{ label: 'apply', user: EMAIL, provider: 'gmail' }] })
  try {
    writeTokenRecord(env.secrets, tokenRecord({ scopes: [SCOPE_URLS.readonly] }))
    const cumulative = scopesFor({ filing: 'on', drafts: 'on' })
    assert.deepEqual(cumulative, [SCOPE_URLS.readonly, SCOPE_URLS.labels, SCOPE_URLS.modify, SCOPE_URLS.compose])
    const { fetchImpl, calls } = googleFetch({ code: tokenResponse({ scope: cumulative.join(' ') }) })
    let authUrl = null
    const result = await connectMailAccount(env.root, {
      label: 'apply',
      scopes: cumulative,
      fetchImpl,
      now: NOW,
      openBrowser: async (url) => { authUrl = url },
      callback: validCallback,
    })
    const url = new URL(authUrl)
    assert.equal(url.searchParams.get('scope'), cumulative.join(' '))
    assert.equal(url.searchParams.get('prompt'), 'consent')
    assert.equal(url.searchParams.get('access_type'), 'offline')
    assert.equal(url.searchParams.has('include_granted_scopes'), false)
    const tokenCall = calls.find((c) => c.url === 'https://oauth2.googleapis.com/token')
    assert.equal(tokenCall.body.grant_type, 'authorization_code')
    assert.equal('scope' in tokenCall.body, false) // scope is an authorisation parameter, not sent on token exchange
    assert.deepEqual(result, { label: 'apply', scopes: cumulative, connected: true, needs_reconnect: false })
    const record = JSON.parse(readFileSync(env.tokenFile, 'utf8'))
    assert.deepEqual(record.scopes, cumulative)
    assert.equal(record.connected_at, '2026-12-01T00:00:00Z') // preserved for the same account
    assert.equal(record.updated_at, NOW_ISO)
    assert.equal(record.needs_reconnect, false)
    assert.equal(record.reconnect_reason, null)
  } finally { env.cleanup() }
})

test('connect: an already-granted scope set skips the browser; a denied scope is calm and stores nothing', async () => {
  // Already granted: no browser, no fetch, no rewrite.
  let env = setup({ accounts: [{ label: 'apply', user: EMAIL, provider: 'gmail' }] })
  try {
    const before = tokenRecord({ scopes: [SCOPE_URLS.readonly, SCOPE_URLS.labels, SCOPE_URLS.modify] })
    writeTokenRecord(env.secrets, before)
    const beforeText = readFileSync(env.tokenFile, 'utf8')
    let opened = 0
    let fetched = 0
    const result = await connectMailAccount(env.root, {
      label: 'apply',
      scopes: scopesFor({ filing: 'on' }),
      fetchImpl: async () => { fetched++; throw new Error('must not call Google when the scopes are already granted') },
      openBrowser: async () => { opened++ },
    })
    assert.deepEqual(result, { label: 'apply', scopes: before.scopes, connected: true, needs_reconnect: false })
    assert.equal(opened, 0)
    assert.equal(fetched, 0)
    assert.equal(readFileSync(env.tokenFile, 'utf8'), beforeText)
  } finally { env.cleanup() }

  // User unticks a consent box: requested scopes are not all granted, so this is refused before profile or store.
  env = setup({ accounts: null })
  try {
    const cumulative = scopesFor({ filing: 'on', drafts: 'on' })
    const { fetchImpl, calls } = googleFetch({ code: tokenResponse({ scope: SCOPE_URLS.readonly }) })
    await assert.rejects(
      connectMailAccount(env.root, {
        label: 'apply',
        scopes: cumulative,
        fetchImpl,
        now: NOW,
        openBrowser: async () => {},
        callback: validCallback,
      }),
      (err) => {
        assert.ok(err instanceof MailAuthError)
        assert.equal(err.code, 'scope_denied')
        assert.match(err.message, /permissions/i)
        assertNoLeak(err, 'scope denied')
        return true
      },
    )
    assert.equal(calls.some((c) => c.url.includes('/profile')), false)
    assert.equal(existsSync(env.tokenFile), false)
    assert.equal(existsSync(join(env.mailDir, 'accounts.json')), false)
  } finally { env.cleanup() }
})

test('getAccessToken: a valid token needs no network, an expired one refreshes and persists a rotated refresh token', async () => {
  const env = setup({ accounts: [{ label: 'apply', user: EMAIL, provider: 'gmail' }] })
  try {
    writeTokenRecord(env.secrets, tokenRecord({ expiry: Date.now() + 3600000 }))
    let network = 0
    const valid = await getAccessToken(env.root, 'apply', { fetchImpl: async () => { network++; throw new Error('must not refresh a valid token') } })
    assert.equal(valid, ACCESS_TOKEN)
    assert.equal(network, 0)

    // Expire the token and refresh, with a rotated refresh token in the response.
    writeTokenRecord(env.secrets, tokenRecord({ expiry: Date.now() - 1000 }))
    const rotated = '1//rotated-refresh-token'
    const newAccess = 'ya29.new-access-token'
    const { fetchImpl, calls } = googleFetch({
      refresh: { access_token: newAccess, expires_in: 3600, refresh_token: rotated, scope: READ_SCOPES.join(' '), token_type: 'Bearer' },
    })
    const now = new Date()
    const fresh = await getAccessToken(env.root, 'apply', { fetchImpl, now })
    assert.equal(fresh, newAccess)
    assert.equal(calls.length, 1)
    const refreshCall = calls[0]
    assert.equal(refreshCall.url, 'https://oauth2.googleapis.com/token')
    assert.equal(refreshCall.method, 'POST')
    assert.equal(refreshCall.body.grant_type, 'refresh_token')
    assert.equal(refreshCall.body.refresh_token, REFRESH_TOKEN)
    assert.equal(refreshCall.body.client_id, CLIENT_ID)
    assert.equal(refreshCall.body.client_secret, CLIENT_SECRET)

    const record = JSON.parse(readFileSync(env.tokenFile, 'utf8'))
    assert.equal(record.needs_reconnect, false)
    assert.equal(record.reconnect_reason, null)
    assert.equal(record.connected_at, '2026-12-01T00:00:00Z')
    assert.equal(record.updated_at, now.toISOString().replace(/\.\d{3}Z$/, 'Z'))
    assert.equal(record.tokens.access_token, newAccess)
    assert.equal(record.tokens.refresh_token, rotated)
    assert.ok(record.tokens.expiry_date > Date.now())
    assert.equal(statSync(env.tokenFile).mode & 0o777, 0o600)

    // The refreshed token is used without another network call.
    let second = 0
    const again = await getAccessToken(env.root, 'apply', { fetchImpl: async () => { second++; throw new Error('must not refresh again') } })
    assert.equal(again, newAccess)
    assert.equal(second, 0)
  } finally { env.cleanup() }
})

test('getAccessToken: invalid_grant marks needs_reconnect, throws calm reconnect_required and never leaks; reconnect clears it', async () => {
  const env = setup({ accounts: [{ label: 'apply', user: EMAIL, provider: 'gmail' }] })
  try {
    writeTokenRecord(env.secrets, tokenRecord({ scopes: scopesFor({ filing: 'on' }), expiry: Date.now() - 1000 }))
    const { fetchImpl, calls } = googleFetch({ refresh: { __error: 'invalid_grant', __description: 'Token has been expired or revoked.', __status: 400 } })
    const now = new Date()
    await assert.rejects(
      getAccessToken(env.root, 'apply', { fetchImpl, now }),
      (err) => {
        assert.ok(err instanceof MailAuthError)
        assert.equal(err.code, 'reconnect_required')
        assert.equal(err.name, 'MailAuthError')
        assert.match(err.message, /expired/i)
        assert.match(err.message, /connect/i)
        assert.ok(!err.message.includes(EMAIL))
        assertNoLeak(err, 'invalid_grant error')
        return true
      },
    )
    assert.equal(calls.length, 1)
    const record = JSON.parse(readFileSync(env.tokenFile, 'utf8'))
    assert.equal(record.needs_reconnect, true)
    assert.equal(record.reconnect_reason, RECONNECT_REASON)
    assert.equal(record.updated_at, now.toISOString().replace(/\.\d{3}Z$/, 'Z'))
    assert.deepEqual(record.scopes, [SCOPE_URLS.readonly, SCOPE_URLS.labels, SCOPE_URLS.modify])
    assert.equal(record.tokens.refresh_token, REFRESH_TOKEN) // kept for a later revoke; nested, mode 600
    assert.equal(statSync(env.tokenFile).mode & 0o777, 0o600)

    const status = tokenStatus(env.root, 'apply')
    assert.equal(status.connected, false)
    assert.equal(status.needs_reconnect, true)
    assert.equal(status.reconnect_reason, RECONNECT_REASON)
    assertNoLeak(status, 'lapsed status')

    // A flagged record does not call Google again until the person reconnects.
    let secondCalls = 0
    await assert.rejects(
      getAccessToken(env.root, 'apply', { fetchImpl: async () => { secondCalls++; throw new Error('must not call Google') } }),
      (err) => err instanceof MailAuthError && err.code === 'reconnect_required',
    )
    assert.equal(secondCalls, 0)

    // Reconnect (even with the same scope set) consents again, replaces the token and clears the flag.
    const reconnectScopes = scopesFor({ filing: 'on' })
    const reconnect = googleFetch({ code: tokenResponse({ access_token: 'ya29.reconnected', refresh_token: '1//reconnected-refresh', scope: reconnectScopes.join(' ') }) })
    let authUrl = null
    const result = await connectMailAccount(env.root, {
      label: 'apply',
      scopes: reconnectScopes,
      fetchImpl: reconnect.fetchImpl,
      now: NOW,
      openBrowser: async (url) => { authUrl = url },
      callback: validCallback,
    })
    const url = new URL(authUrl)
    assert.equal(url.searchParams.get('prompt'), 'consent')
    assert.equal(url.searchParams.get('access_type'), 'offline')
    assert.equal(url.searchParams.has('include_granted_scopes'), false)
    assert.equal(url.searchParams.get('scope'), reconnectScopes.join(' '))
    assert.deepEqual(result, { label: 'apply', scopes: reconnectScopes, connected: true, needs_reconnect: false })
    const cleared = JSON.parse(readFileSync(env.tokenFile, 'utf8'))
    assert.equal(cleared.needs_reconnect, false)
    assert.equal(cleared.reconnect_reason, null)
    assert.equal(cleared.connected_at, '2026-12-01T00:00:00Z')
    assert.equal(cleared.updated_at, NOW_ISO)
    assert.equal(cleared.tokens.access_token, 'ya29.reconnected')
    assert.equal(cleared.tokens.refresh_token, '1//reconnected-refresh')
    const recovered = tokenStatus(env.root, 'apply')
    assert.equal(recovered.connected, true)
    assert.equal(recovered.needs_reconnect, false)
    assert.equal(recovered.reconnect_reason, null)
  } finally { env.cleanup() }
})

test('getAccessToken: a missing refresh token or a non-auth refresh failure is calm; only a lapse sets needs_reconnect', async () => {
  // Expired access token with no refresh token: needs reconnect, no network.
  let env = setup({ accounts: [{ label: 'apply', user: EMAIL, provider: 'gmail' }] })
  try {
    writeTokenRecord(env.secrets, tokenRecord({ expiry: Date.now() - 1000, refresh: null }))
    let calls = 0
    await assert.rejects(
      getAccessToken(env.root, 'apply', { fetchImpl: async () => { calls++; throw new Error('no network') } }),
      (err) => err instanceof MailAuthError && err.code === 'reconnect_required',
    )
    assert.equal(calls, 0)
    const record = JSON.parse(readFileSync(env.tokenFile, 'utf8'))
    assert.equal(record.needs_reconnect, true)
    assert.equal(record.reconnect_reason, RECONNECT_REASON)
  } finally { env.cleanup() }

  // Server error on refresh: calm auth_failed, but the record is not marked lapsed.
  env = setup({ accounts: [{ label: 'apply', user: EMAIL, provider: 'gmail' }] })
  try {
    writeTokenRecord(env.secrets, tokenRecord({ expiry: Date.now() - 1000 }))
    const before = readFileSync(env.tokenFile, 'utf8')
    const { fetchImpl } = googleFetch({ refresh: { __error: 'invalid_request', __status: 400 } })
    await assert.rejects(
      getAccessToken(env.root, 'apply', { fetchImpl }),
      (err) => {
        assert.ok(err instanceof MailAuthError)
        assert.equal(err.code, 'auth_failed')
        assert.match(err.message, /could not refresh/i)
        assertNoLeak(err, 'refresh server error')
        return true
      },
    )
    assert.equal(readFileSync(env.tokenFile, 'utf8'), before)
    const status = tokenStatus(env.root, 'apply')
    assert.equal(status.needs_reconnect, false)
    assert.equal(status.connected, true) // expired access token but refresh token not known bad yet
  } finally { env.cleanup() }

  // No token record at all: reconnect_required with no network.
  env = setup({ accounts: [] })
  try {
    await assert.rejects(
      getAccessToken(env.root, 'apply', { fetchImpl: async () => { assert.fail('must not call Google without a token') } }),
      (err) => err instanceof MailAuthError && err.code === 'reconnect_required' && /no Gmail sign-in/i.test(err.message),
    )
  } finally { env.cleanup() }
})

test('disconnect: revoke endpoint, token deleted, Gmail account entry removed, safe result', async () => {
  const env = setup({ accounts: null })
  try {
    const { fetchImpl: connectFetch } = googleFetch({ code: tokenResponse() })
    await connectMailAccount(env.root, { label: 'apply', fetchImpl: connectFetch, now: NOW, openBrowser: async () => {}, callback: validCallback })
    assert.equal(loadAccounts(env.mailDir).length, 1)

    const revokeCalls = []
    const revokeFetch = async (input, init = {}) => {
      const url = typeof input === 'string' ? input : String(input?.url ?? input)
      revokeCalls.push({ url, method: init.method })
      return new Response('', { status: 200 })
    }
    const result = await disconnectMailAccount(env.root, { label: 'apply', fetchImpl: revokeFetch })
    assert.deepEqual(result, { label: 'apply', revoked: true, removed: true })
    assertNoLeak(result, 'disconnect result')
    assert.equal(revokeCalls.length, 1)
    assert.equal(revokeCalls[0].method, 'POST')
    const revokeUrl = new URL(revokeCalls[0].url)
    assert.equal(`${revokeUrl.origin}${revokeUrl.pathname}`, 'https://oauth2.googleapis.com/revoke')
    assert.equal(revokeUrl.searchParams.get('token'), REFRESH_TOKEN)
    assert.equal(existsSync(env.tokenFile), false)
    assert.deepEqual(loadAccounts(env.mailDir), [])
    assert.equal(tokenStatus(env.root, 'apply'), null)
  } finally { env.cleanup() }
})

test('disconnect: a refused revoke still removes the local record and account; missing or IMAP accounts are safe', async () => {
  // Revoke fails with 400 for both refresh and access token: local removal still happens.
  let env = setup({ accounts: null })
  try {
    const { fetchImpl: connectFetch } = googleFetch({ code: tokenResponse() })
    await connectMailAccount(env.root, { label: 'apply', fetchImpl: connectFetch, now: NOW, openBrowser: async () => {}, callback: validCallback })
    const { fetchImpl: failingRevoke, calls } = googleFetch({ revokeStatus: 400 })
    const result = await disconnectMailAccount(env.root, { label: 'apply', fetchImpl: failingRevoke })
    assert.deepEqual(result, { label: 'apply', revoked: false, removed: true })
    assert.equal(calls.length, 2) // refresh token tried, then access token
    assert.ok(calls.every((c) => c.url.startsWith('https://oauth2.googleapis.com/revoke')))
    assert.equal(existsSync(env.tokenFile), false)
    assert.deepEqual(loadAccounts(env.mailDir), [])
    assertNoLeak(result, 'failed revoke result')
  } finally { env.cleanup() }

  // Nothing connected: no fetch, no file writes, removed: false.
  env = setup({ accounts: null })
  try {
    let called = 0
    const result = await disconnectMailAccount(env.root, { label: 'apply', fetchImpl: async () => { called++; throw new Error('must not call Google') } })
    assert.deepEqual(result, { label: 'apply', revoked: false, removed: false })
    assert.equal(called, 0)
    assert.equal(existsSync(env.tokenFile), false)
    assert.equal(existsSync(join(env.mailDir, 'accounts.json')), false)
  } finally { env.cleanup() }

  // A legacy IMAP account with the same label is never removed and nothing is revoked or deleted.
  const imapAccount = { label: 'apply', user: EMAIL, provider: 'imap', host: 'imap.example.com' }
  env = setup({ accounts: [imapAccount] })
  try {
    writeTokenRecord(env.secrets, tokenRecord())
    const beforeAccounts = readFileSync(join(env.mailDir, 'accounts.json'), 'utf8')
    const beforeToken = readFileSync(env.tokenFile, 'utf8')
    let called = 0
    await assert.rejects(
      disconnectMailAccount(env.root, { label: 'apply', fetchImpl: async () => { called++; throw new Error('must not call Google') } }),
      (err) => {
        assert.ok(err instanceof MailAuthError)
        assert.equal(err.code, 'not_gmail')
        assert.match(err.message, /not a Gmail account/i)
        assertNoLeak(err, 'imap guard error')
        return true
      },
    )
    assert.equal(called, 0)
    assert.equal(readFileSync(join(env.mailDir, 'accounts.json'), 'utf8'), beforeAccounts)
    assert.equal(readFileSync(env.tokenFile, 'utf8'), beforeToken)
  } finally { env.cleanup() }

  // Gmail account entry with no token record: removed true, revoked false, no network.
  env = setup({ accounts: [{ label: 'apply', user: EMAIL, provider: 'gmail' }] })
  try {
    let called = 0
    const result = await disconnectMailAccount(env.root, { label: 'apply', fetchImpl: async () => { called++; throw new Error('must not call Google') } })
    assert.deepEqual(result, { label: 'apply', revoked: false, removed: true })
    assert.equal(called, 0)
    assert.deepEqual(loadAccounts(env.mailDir), [])
  } finally { env.cleanup() }
})

test('tokenStatus: an unreadable token record is reported calmly and leaks nothing', async () => {
  const env = setup({ accounts: [{ label: 'apply', user: EMAIL, provider: 'gmail' }] })
  try {
    writeFileSync(env.tokenFile, `not json ${REFRESH_TOKEN} ${CLIENT_SECRET}`, { mode: 0o600 })
    const status = tokenStatus(env.root, 'apply')
    assert.equal(status.connected, false)
    assert.equal(status.needs_reconnect, true)
    assert.equal(status.email, null)
    assert.match(status.reconnect_reason, /could not be read/i)
    assertNoLeak(status, 'unreadable token status')
    assert.ok(!JSON.stringify(status).includes('gmail-token'))
    await assert.rejects(
      getAccessToken(env.root, 'apply', { fetchImpl: async () => { assert.fail('must not call Google with an unreadable token') } }),
      (err) => err instanceof MailAuthError && err.code === 'reconnect_required' && !String(err.message).includes(REFRESH_TOKEN),
    )
  } finally { env.cleanup() }
})

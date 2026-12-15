// Plan 011.5 M1: the Gmail REST provider against a fake Gmail API v1 and a temporary HAXJOBS_HOME. No real network,
// no real Gmail data, no real client config or tokens. Inline message resources follow Gmail API v1 shapes.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { writePerson } from './helpers.mjs'
import { getProvider } from '../lib/mail/provider.mjs'
import { listRecords, readCursor, recordId, writeCursor } from '../lib/mail/store.mjs'
import { MailAuthError } from '../lib/mail/auth.mjs'
import createGmailProviderDefault, { createGmailProvider, GmailApiError } from '../lib/mail/providers/gmail.mjs'

const OWNER = 'owner@example.com'
const ACCESS_TOKEN = 'ya29.test-access'
const REFRESH_TOKEN = '1//test-refresh'
const CLIENT_SECRET = 'GOCSPX-test-secret'
const ACCOUNT = { label: 'apply', user: OWNER, provider: 'gmail', host: null, mailboxes: ['INBOX'] }
const FIXED_NOW = new Date('2026-12-14T13:00:00Z')
const LAST_MODIFIED = '2026-12-14T14:00:00Z'

function setup({ token = true, client = true, accounts = [{ label: 'apply', user: OWNER, provider: 'gmail' }], cursor = null } = {}) {
  const tmp = mkdtempSync(join(tmpdir(), 'hj-gmail-'))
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
    writeFileSync(join(secrets, 'gmail-client.json'), JSON.stringify({ installed: { client_id: 'client-id', client_secret: CLIENT_SECRET } }), { mode: 0o600 })
  }
  const tokenFile = join(secrets, 'gmail-token-apply.json')
  if (token) {
    const record = {
      email: OWNER,
      scopes: ['https://www.googleapis.com/auth/gmail.readonly'],
      connected_at: '2026-12-01T00:00:00Z',
      updated_at: '2026-12-01T00:00:00Z',
      needs_reconnect: false,
      reconnect_reason: null,
      tokens: { access_token: ACCESS_TOKEN, refresh_token: REFRESH_TOKEN, token_type: 'Bearer', expiry_date: Date.now() + 3600000 },
    }
    writeFileSync(tokenFile, `${JSON.stringify(record, null, 2)}\n`, { mode: 0o600 })
  }
  if (cursor) {
    mkdirSync(mailDir, { recursive: true })
    writeCursor(mailDir, 'apply', cursor)
  }
  return {
    tmp, home, root, secrets, mailDir, tokenFile,
    provider(fetchImpl, options = {}) { return createGmailProvider(ACCOUNT, { mailDir, root, options: { fetchImpl, ...options } }) },
    cleanup() {
      if (savedHome === undefined) delete process.env.HAXJOBS_HOME
      else process.env.HAXJOBS_HOME = savedHome
      rmSync(tmp, { recursive: true, force: true })
    },
  }
}

function gmailMessage({
  id,
  threadId = 't1',
  subject = 'Thanks for applying to Acme',
  from = 'Acme Recruiting <jobs@acme.com>',
  to = 'Owner <owner@example.com>',
  replyTo = null,
  date = 'Tue, 08 Dec 2026 10:00:00 +0000',
  text = 'Thanks for applying to Acme.',
  html = null,
  messageId = null,
  labelIds = ['INBOX'],
  attachments = [],
  headers = [],
  snippet = undefined,
  historyId = '900',
  internalDate = undefined,
}) {
  const enc = (s) => Buffer.from(String(s), 'utf8').toString('base64url')
  const topHeaders = [
    { name: 'From', value: from },
    { name: 'To', value: to },
    { name: 'Subject', value: subject },
    { name: 'Date', value: date },
    { name: 'Message-ID', value: messageId ?? `<${id}@acme.example>` },
    ...(replyTo ? [{ name: 'Reply-To', value: replyTo }] : []),
    ...headers,
  ]
  const orDate = internalDate ?? String(Date.parse(date))
  const htmlText = typeof html === 'string' ? html : ''
  const textPart = { partId: '0', mimeType: 'text/plain', headers: [], body: { size: text.length, data: enc(text) } }
  const htmlPart = { partId: '1', mimeType: 'text/html', headers: [], body: { size: htmlText.length, data: enc(htmlText) } }
  const attachmentParts = attachments.map((a, i) => ({
    partId: String(i + 1),
    mimeType: a.mimeType ?? 'application/pdf',
    filename: a.filename,
    headers: [{ name: 'Content-Disposition', value: `attachment; filename="${a.filename}"` }],
    body: { attachmentId: a.id, size: a.size ?? 1000 },
  }))
  let payload
  if (attachments.length) {
    const contentPart = html
      ? { partId: '0', mimeType: 'multipart/alternative', headers: [], parts: [...(text ? [textPart] : []), htmlPart] }
      : textPart
    payload = { mimeType: 'multipart/mixed', headers: topHeaders, parts: [contentPart, ...attachmentParts] }
  } else if (html) {
    payload = {
      mimeType: 'multipart/alternative',
      headers: topHeaders,
      parts: [...(text ? [textPart] : []), htmlPart],
    }
  } else {
    payload = { mimeType: 'text/plain', headers: topHeaders, body: textPart.body }
  }
  return {
    id,
    threadId,
    labelIds,
    snippet: snippet ?? text.replace(/\s+/g, ' ').slice(0, 80),
    historyId,
    internalDate: orDate,
    payload,
  }
}

function gmailApi(handler) {
  const calls = []
  const fetchImpl = async (input, init = {}) => {
    const url = typeof input === 'string' ? input : String(input?.url ?? input)
    const method = String(init?.method ?? 'GET').toUpperCase()
    const headers = init?.headers instanceof Headers ? init.headers : new Headers(init?.headers ?? {})
    let body = init?.body
    if (body instanceof URLSearchParams) body = Object.fromEntries(body.entries())
    else if (typeof body === 'string') {
      const ct = headers.get('content-type') ?? ''
      if (ct.includes('json')) { try { body = JSON.parse(body) } catch { /* keep raw */ } }
    }
    const parsed = new URL(url)
    const call = { url, method, headers, body, authorization: headers.get('authorization'), path: parsed.pathname, params: parsed.searchParams }
    calls.push(call)
    const out = await handler(call)
    if (out instanceof Response) return out
    if (Array.isArray(out)) {
      const [status, payload] = out
      return new Response(payload === '' ? '' : JSON.stringify(payload), { status, headers: { 'content-type': 'application/json' } })
    }
    return new Response(JSON.stringify(out ?? {}), { status: 200, headers: { 'content-type': 'application/json' } })
  }
  return { fetchImpl, calls }
}

const API = '/gmail/v1/users/me'
const pathOf = (suffix) => `${API}${suffix}`

test('factory: provider.mjs call shape, legacy shape, default export and getProvider all work', async () => {
  const env = setup()
  try {
    const viaM0 = createGmailProvider(ACCOUNT, { mailDir: env.mailDir, root: env.root, options: {} })
    assert.equal(viaM0.name, 'gmail')
    assert.equal(viaM0.account, ACCOUNT)
    for (const method of ['listNew', 'search', 'getThread', 'getMessage', 'getAttachment', 'listLabels', 'createLabel', 'file', 'createDraft', 'sendFixed']) {
      assert.equal(typeof viaM0[method], 'function', method)
    }
    const viaLead = createGmailProvider(env.root, ACCOUNT, { mailDir: env.mailDir })
    assert.equal(viaLead.name, 'gmail')
    assert.equal(typeof viaLead.listNew, 'function')
    assert.equal(createGmailProviderDefault, createGmailProvider)
    const viaProvider = await getProvider(env.root, ACCOUNT)
    assert.equal(viaProvider.name, 'gmail')
    assert.equal(typeof viaProvider.getThread, 'function')
  } finally { env.cleanup() }
})

test('listNew: initial backfill is INBOX since campaign start, GET-only, paginated, records and history cursor stored', async () => {
  const env = setup()
  try {
    const m1 = gmailMessage({
      id: 'm1', threadId: 't1', subject: 'Thanks for applying to Acme',
      from: 'Acme Recruiting <jobs@acme.com>', to: 'Owner <owner@example.com>',
      date: 'Thu, 10 Dec 2026 09:00:00 +0000', text: 'Thanks for applying to Acme. We will review your application.',
      headers: [{ name: 'List-Unsubscribe', value: '<mailto:unsubscribe@acme.example>' }],
      messageId: '<ack-1@acme.example>',
    })
    const m2 = gmailMessage({
      id: 'm2', threadId: 't2', subject: 'Next steps: online assessment',
      from: 'Acme Recruiting <jobs@acme.com>', to: 'Owner <owner@example.com>',
      date: 'Sat, 12 Dec 2026 11:30:00 +0000',
      text: '',
      html: '<p>Please complete the <a href="https://app.codility.com/test/abc?t=1">assessment</a> by 20 November.</p>',
      attachments: [{ id: 'att-1', filename: 'task.pdf', mimeType: 'application/pdf', size: 2048 }],
      messageId: '<task-2@acme.example>',
    })
    const { fetchImpl, calls } = gmailApi((call) => {
      if (call.method === 'GET' && call.path === pathOf('/profile')) return { emailAddress: OWNER, historyId: '1000', messagesTotal: 2 }
      if (call.method === 'GET' && call.path === pathOf('/messages')) {
        if (call.params.get('pageToken') === 'p2') return { messages: [{ id: 'm2', threadId: 't2' }] }
        return { messages: [{ id: 'm1', threadId: 't1' }], nextPageToken: 'p2' }
      }
      if (call.method === 'GET' && call.path === pathOf('/messages/m1')) return m1
      if (call.method === 'GET' && call.path === pathOf('/messages/m2')) return m2
      throw new Error(`unexpected ${call.method} ${call.url}`)
    })
    const summary = await env.provider(fetchImpl).listNew({ now: FIXED_NOW })
    assert.equal(summary.account, 'apply')
    assert.equal(summary.provider, 'gmail')
    assert.equal(summary.fetched, 2)
    assert.equal(summary.new_records, 2)
    assert.equal(summary.already_kept, 0)
    assert.equal(summary.dry_run, false)
    assert.deepEqual(summary.mailboxes, [{
      mailbox: 'INBOX', messages: 2, unseen_before: null, unseen_after: null, unread_unchanged: null,
      from_scratch: true, history_id: '1000',
    }])

    // Every request is a GET with the bearer token; the read path never mutates the mailbox.
    assert.ok(calls.length >= 4)
    for (const call of calls) {
      assert.equal(call.method, 'GET', `${call.method} ${call.url}`)
      assert.equal(call.authorization, `Bearer ${ACCESS_TOKEN}`)
      assert.ok(!/modify|send|drafts|trash|labels/.test(call.path), call.path)
    }
    const profileCalls = calls.filter((c) => c.path === pathOf('/profile'))
    assert.equal(profileCalls.length, 1)
    const listCalls = calls.filter((c) => c.path === pathOf('/messages'))
    assert.equal(listCalls.length, 2)
    assert.equal(listCalls[0].params.get('labelIds'), 'INBOX')
    assert.equal(listCalls[0].params.get('q'), 'after:2026/10/20')
    assert.equal(listCalls[0].params.get('maxResults'), '100')
    assert.equal(listCalls[1].params.get('pageToken'), 'p2')
    assert.equal(calls.filter((c) => c.path === pathOf('/history')).length, 0)
    const messageCalls = calls.filter((c) => c.path.startsWith(pathOf('/messages/')) && c.path !== pathOf('/messages'))
    assert.deepEqual(messageCalls.map((c) => c.path).sort(), [pathOf('/messages/m1'), pathOf('/messages/m2')].sort())
    assert.ok(messageCalls.every((c) => c.params.get('format') === 'full'))

    // Stored records: the IMAP record shape plus thread_id/gmail_id, id from Message-ID, dedupe key stable.
    const records = listRecords(env.mailDir, 'apply')
    assert.deepEqual(records.map((r) => r.gmail_id), ['m1', 'm2'])
    const [r1, r2] = records
    assert.equal(r1.id, recordId('<ack-1@acme.example>', 'apply|t1|m1'))
    assert.equal(r2.id, recordId('<task-2@acme.example>', 'apply|t2|m2'))
    assert.equal(r1.account, 'apply')
    assert.equal(r1.mailbox, 'INBOX')
    assert.equal(r1.thread_id, 't1')
    assert.equal(r1.message_id, '<ack-1@acme.example>')
    assert.equal(r1.date, '2026-12-10T09:00:00.000Z')
    assert.deepEqual(r1.from, { address: 'jobs@acme.com', name: 'Acme Recruiting', domain: 'acme.com' })
    assert.deepEqual(r1.to, [OWNER])
    assert.equal(r1.reply_to, null)
    assert.equal(r1.subject, 'Thanks for applying to Acme')
    assert.match(r1.text, /Thanks for applying to Acme/)
    assert.equal(r1.text_cut, false)
    assert.deepEqual(r1.links, [])
    assert.deepEqual(r1.attachments, [])
    assert.equal(r1.own, false)
    assert.equal(r1.bulk, true)
    assert.equal(r1.fetched_at, '2026-12-14T13:00:00Z')
    assert.equal(r1.recognised, null)
    assert.equal(r1.match, null)
    assert.equal(r1.uid, null)
    assert.equal(r1.uid_validity, null)

    assert.equal(r2.date, '2026-12-12T11:30:00.000Z')
    assert.match(r2.text, /complete the assessment[\s\S]*by 20 November/)
    assert.deepEqual(r2.links, ['https://app.codility.com/test/abc?t=1'])
    assert.deepEqual(r2.attachments, ['task.pdf'])
    assert.equal(r2.bulk, false)
    assert.equal(r2.subject, 'Next steps: online assessment')

    assert.deepEqual(readCursor(env.mailDir, 'apply'), { gmail: { history_id: '1000' }, synced_at: '2026-12-14T13:00:00Z' })
  } finally { env.cleanup() }
})

test('listNew: later runs use history.list messageAdded, keep each message once and advance the cursor', async () => {
  const env = setup()
  try {
    const fixtures = {
      m1: gmailMessage({ id: 'm1', threadId: 't1', date: 'Thu, 10 Dec 2026 09:00:00 +0000', subject: 'Thanks for applying' }),
      m2: gmailMessage({ id: 'm2', threadId: 't2', date: 'Sat, 12 Dec 2026 09:00:00 +0000', subject: 'Task' }),
      m3: gmailMessage({ id: 'm3', threadId: 't3', date: 'Sun, 13 Dec 2026 09:00:00 +0000', subject: 'Interview invitation' }),
      m4: gmailMessage({ id: 'm4', threadId: 't4', date: 'Mon, 14 Dec 2026 09:00:00 +0000', subject: 'Rejection' }),
      m5: gmailMessage({ id: 'm5', threadId: 't5', date: 'Mon, 14 Dec 2026 10:00:00 +0000', subject: 'Offer' }),
    }
    let historyCalls = 0
    const { fetchImpl, calls } = gmailApi((call) => {
      if (call.method === 'GET' && call.path === pathOf('/profile')) return { emailAddress: OWNER, historyId: '1000' }
      if (call.method === 'GET' && call.path === pathOf('/messages')) return { messages: [{ id: 'm1', threadId: 't1' }, { id: 'm2', threadId: 't2' }] }
      if (call.method === 'GET' && call.path === pathOf('/history')) {
        historyCalls++
        const start = call.params.get('startHistoryId')
        if (start === '1000') return { history: [{ id: '1004', messagesAdded: [{ message: { id: 'm3', threadId: 't3' } }, { message: { id: 'm4', threadId: 't4' } }] }], historyId: '1004' }
        if (start === '1004') return { history: [{ id: '1005', messagesAdded: [{ message: { id: 'm3', threadId: 't3' } }, { message: { id: 'm5', threadId: 't5' } }] }], historyId: '1005' }
        throw new Error(`unexpected startHistoryId ${start}`)
      }
      const id = call.path.startsWith(pathOf('/messages/')) ? call.path.slice(pathOf('/messages/').length) : null
      if (call.method === 'GET' && id && fixtures[id]) return fixtures[id]
      throw new Error(`unexpected ${call.method} ${call.url}`)
    })
    const provider = env.provider(fetchImpl)

    // 1: initial backfill.
    const first = await provider.listNew({ now: new Date('2026-12-14T12:00:00Z') })
    assert.equal(first.fetched, 2)
    assert.equal(first.new_records, 2)
    assert.equal(first.mailboxes[0].from_scratch, true)
    assert.equal(readCursor(env.mailDir, 'apply').gmail.history_id, '1000')

    // 2: history from 1000 adds m3 and m4.
    const second = await provider.listNew({ now: FIXED_NOW })
    assert.equal(second.fetched, 2)
    assert.equal(second.new_records, 2)
    assert.equal(second.already_kept, 0)
    assert.equal(second.mailboxes[0].from_scratch, false)
    assert.equal(second.mailboxes[0].history_id, '1004')
    assert.deepEqual(readCursor(env.mailDir, 'apply'), { gmail: { history_id: '1004' }, synced_at: '2026-12-14T13:00:00Z' })
    assert.equal(listRecords(env.mailDir, 'apply').length, 4)
    const historyCallsSeen = calls.filter((c) => c.path === pathOf('/history'))
    assert.equal(historyCallsSeen.length, 1)
    assert.equal(historyCallsSeen[0].params.get('startHistoryId'), '1000')
    assert.equal(historyCallsSeen[0].params.get('historyTypes'), 'messageAdded')
    assert.equal(historyCallsSeen[0].params.get('labelId'), 'INBOX')

    // 3: history from 1004 repeats m3 (already kept) and adds m5 (new): writeRecord keeps each message once.
    const third = await provider.listNew({ now: new Date('2026-12-14T15:00:00Z') })
    assert.equal(third.fetched, 2)
    assert.equal(third.new_records, 1)
    assert.equal(third.already_kept, 1)
    assert.equal(third.mailboxes[0].history_id, '1005')
    assert.equal(readCursor(env.mailDir, 'apply').gmail.history_id, '1005')
    const all = listRecords(env.mailDir, 'apply')
    assert.equal(all.length, 5)
    assert.equal(all.filter((r) => r.gmail_id === 'm3').length, 1)
    assert.equal(historyCalls, 2)
    // messages.list was called only for the initial backfill (once), never on history runs.
    assert.equal(calls.filter((c) => c.path === pathOf('/messages')).length, 1)
    // The history runs stayed GET-only, and only the profile, history and messages GET endpoints were used.
    assert.ok(calls.every((c) => c.method === 'GET' && c.authorization === `Bearer ${ACCESS_TOKEN}`))
  } finally { env.cleanup() }
})

test('listNew: an expired historyId falls back to the INBOX backfill and dedupes through writeRecord', async () => {
  const env = setup()
  try {
    const fixtures = {
      m1: gmailMessage({ id: 'm1', threadId: 't1', date: 'Thu, 10 Dec 2026 09:00:00 +0000' }),
      m2: gmailMessage({ id: 'm2', threadId: 't2', date: 'Sat, 12 Dec 2026 09:00:00 +0000' }),
      m6: gmailMessage({ id: 'm6', threadId: 't6', date: 'Mon, 14 Dec 2026 09:00:00 +0000', subject: 'Fresh mail' }),
    }
    let messagesListCalls = 0
    const { fetchImpl, calls } = gmailApi((call) => {
      if (call.method === 'GET' && call.path === pathOf('/profile')) return { emailAddress: OWNER, historyId: '1010' }
      if (call.method === 'GET' && call.path === pathOf('/messages')) {
        messagesListCalls++
        return { messages: [{ id: 'm1', threadId: 't1' }, { id: 'm2', threadId: 't2' }, { id: 'm6', threadId: 't6' }] }
      }
      if (call.method === 'GET' && call.path === pathOf('/history')) {
        return [404, { error: { code: 404, message: 'Requested entity was not found.', errors: [{ reason: 'notFound' }] } }]
      }
      const id = call.path.startsWith(pathOf('/messages/')) ? call.path.slice(pathOf('/messages/').length) : null
      if (call.method === 'GET' && id && fixtures[id]) return fixtures[id]
      throw new Error(`unexpected ${call.method} ${call.url}`)
    })
    const provider = env.provider(fetchImpl)

    // Seed with an initial backfill, then move the cursor back to a history id Google will reject as too old.
    const initial = await provider.listNew({ now: new Date('2026-12-14T12:00:00Z') })
    assert.equal(initial.new_records, 3)
    writeCursor(env.mailDir, 'apply', { gmail: { history_id: '900' }, synced_at: '2026-12-13T00:00:00Z' })
    messagesListCalls = 0

    const fallback = await provider.listNew({ now: FIXED_NOW })
    assert.equal(fallback.fetched, 3)
    assert.equal(fallback.new_records, 0)
    assert.equal(fallback.already_kept, 3)
    assert.equal(fallback.mailboxes[0].from_scratch, true)
    assert.equal(fallback.mailboxes[0].history_id, '1010')
    assert.deepEqual(readCursor(env.mailDir, 'apply'), { gmail: { history_id: '1010' }, synced_at: '2026-12-14T13:00:00Z' })
    assert.equal(messagesListCalls, 1)
    const historyCall = calls.filter((c) => c.path === pathOf('/history')).at(-1)
    assert.equal(historyCall.params.get('startHistoryId'), '900')
    assert.equal(listRecords(env.mailDir, 'apply').length, 3)
    assert.ok(calls.every((c) => c.method === 'GET' && c.authorization === `Bearer ${ACCESS_TOKEN}`))
  } finally { env.cleanup() }
})

test('listNew: a dry run reads and counts, writes no record and no cursor', async () => {
  const env = setup()
  try {
    const fixtures = {
      m1: gmailMessage({ id: 'm1', threadId: 't1', date: 'Thu, 10 Dec 2026 09:00:00 +0000' }),
      m2: gmailMessage({ id: 'm2', threadId: 't2', date: 'Sat, 12 Dec 2026 09:00:00 +0000' }),
    }
    const { fetchImpl, calls } = gmailApi((call) => {
      if (call.method === 'GET' && call.path === pathOf('/profile')) return { emailAddress: OWNER, historyId: '1000' }
      if (call.method === 'GET' && call.path === pathOf('/messages')) return { messages: [{ id: 'm1', threadId: 't1' }, { id: 'm2', threadId: 't2' }] }
      const id = call.path.startsWith(pathOf('/messages/')) ? call.path.slice(pathOf('/messages/').length) : null
      if (call.method === 'GET' && id && fixtures[id]) return fixtures[id]
      throw new Error(`unexpected ${call.method} ${call.url}`)
    })
    const summary = await env.provider(fetchImpl).listNew({ dryRun: true, now: FIXED_NOW })
    assert.equal(summary.fetched, 2)
    assert.equal(summary.new_records, 0)
    assert.equal(summary.already_kept, 0)
    assert.equal(summary.dry_run, true)
    assert.equal(summary.mailboxes[0].messages, 2)
    assert.equal(summary.mailboxes[0].from_scratch, true)
    assert.equal(listRecords(env.mailDir, 'apply').length, 0)
    assert.equal(readCursor(env.mailDir, 'apply'), null)
    assert.ok(calls.every((c) => c.method === 'GET'))
  } finally { env.cleanup() }
})

test('search: threads.list then thread metadata, GET-only, summary shape', async () => {
  const env = setup()
  try {
    const t1m1 = gmailMessage({
      id: 'm1', threadId: 't1', subject: 'Interview invitation', from: 'Acme Recruiting <jobs@acme.com>',
      date: 'Sat, 12 Dec 2026 09:00:00 +0000', text: 'Earlier message', snippet: 'Earlier message',
    })
    const t1m2 = gmailMessage({
      id: 'm2', threadId: 't1', subject: 'Interview invitation', from: 'Jane Recruiter <jane@acme.example>',
      date: 'Mon, 14 Dec 2026 10:00:00 +0000', text: 'Can we talk Tuesday?', snippet: 'Can we talk Tuesday?',
    })
    const t2m1 = gmailMessage({
      id: 'm3', threadId: 't2', subject: 'Your application', from: 'Acme Recruiting <jobs@acme.com>',
      date: 'Mon, 14 Dec 2026 09:00:00 +0000', text: 'A rejection', snippet: 'A rejection',
    })
    const { fetchImpl, calls } = gmailApi((call) => {
      if (call.method === 'GET' && call.path === pathOf('/threads')) return { threads: [{ id: 't1', snippet: 'Can we talk Tuesday?' }, { id: 't2', snippet: 'A rejection' }], nextPageToken: 'page-2', resultSizeEstimate: 7 }
      if (call.method === 'GET' && call.path === pathOf('/threads/t1')) return { id: 't1', messages: [t1m1, t1m2] }
      if (call.method === 'GET' && call.path === pathOf('/threads/t2')) return { id: 't2', messages: [t2m1] }
      throw new Error(`unexpected ${call.method} ${call.url}`)
    })
    const found = await env.provider(fetchImpl).search({ q: 'acme interview', max: 2 })
    assert.equal(found.next_page_token, 'page-2')
    assert.equal(found.result_count_estimate, 7)
    const results = found.threads.map(({ messages, view_url, labels, ...rest }) => rest)
    assert.deepEqual(results, [
      {
        id: 't1', subject: 'Interview invitation', from: 'Jane Recruiter <jane@acme.example>',
        date: '2026-12-14T10:00:00.000Z', snippet: 'Can we talk Tuesday?', message_count: 2,
      },
      {
        id: 't2', subject: 'Your application', from: 'Acme Recruiting <jobs@acme.com>',
        date: '2026-12-14T09:00:00.000Z', snippet: 'A rejection', message_count: 1,
      },
    ])
    assert.deepEqual(found.threads[0].labels, ['INBOX'])
    assert.deepEqual(found.threads[0].messages.map((m) => [m.id, m.from, m.to]), [['m1', 'Acme Recruiting <jobs@acme.com>', [OWNER]], ['m2', 'Jane Recruiter <jane@acme.example>', [OWNER]]])
    assert.equal(found.threads[0].view_url, `https://mail.google.com/mail/?authuser=${encodeURIComponent(OWNER)}#all/t1`)
    assert.ok(calls.every((c) => c.method === 'GET' && c.authorization === `Bearer ${ACCESS_TOKEN}`))
    const listCall = calls.find((c) => c.path === pathOf('/threads'))
    assert.equal(listCall.params.get('q'), 'acme interview')
    assert.equal(listCall.params.get('maxResults'), '2')
    const threadCalls = calls.filter((c) => c.path === pathOf('/threads/t1') || c.path === pathOf('/threads/t2'))
    assert.equal(threadCalls.length, 2)
    for (const c of threadCalls) {
      assert.equal(c.params.get('format'), 'metadata')
      assert.deepEqual(c.params.getAll('metadataHeaders'), ['Subject', 'From', 'To', 'Cc', 'Date'])
    }
    // the next page starts from the token
    const second = await env.provider(fetchImpl).search({ q: 'acme interview', max: 1, page_token: 'page-2' })
    assert.equal(calls.filter((c) => c.path === pathOf('/threads')).at(-1).params.get('pageToken'), 'page-2')
    assert.equal(second.threads.length, 1)
  } finally { env.cleanup() }
})

test('getThread and getMessage: message views with bodies, links, attachment ids, labels, own and decoded headers', async () => {
  const env = setup()
  try {
    const m1 = gmailMessage({
      id: 'm1', threadId: 't1', subject: 'Thanks for applying to Acme',
      from: 'Acme Recruiting <jobs@acme.com>', to: 'Owner <owner@example.com>',
      date: 'Thu, 10 Dec 2026 09:00:00 +0000', text: 'Thanks for applying to Acme. We will review your application.',
      messageId: '<ack-1@acme.example>', labelIds: ['INBOX'],
    })
    const m2 = gmailMessage({
      id: 'm2', threadId: 't1', subject: 'Next steps: online assessment',
      from: 'Owner <owner@example.com>', to: 'Acme Recruiting <jobs@acme.com>', replyTo: 'jobs@acme.com',
      date: 'Sat, 12 Dec 2026 11:30:00 +0000', text: '',
      html: '<p>Please complete the <a href="https://app.codility.com/test/abc?t=1">assessment</a> by 20 November.</p>',
      attachments: [{ id: 'att-1', filename: 'task.pdf', mimeType: 'application/pdf', size: 2048 }],
      messageId: '<task-2@acme.example>', labelIds: ['INBOX', 'SENT'],
    })
    const encodedSubject = `=?UTF-8?B?${Buffer.from('Interview invitation').toString('base64')}?=`
    const encodedName = `=?UTF-8?B?${Buffer.from('Jane Récruiter').toString('base64')}?=`
    const m3 = gmailMessage({
      id: 'm3', threadId: 't2', subject: encodedSubject,
      from: `${encodedName} <jane@acme.example>`, to: 'Owner <owner@example.com>',
      date: 'Mon, 14 Dec 2026 10:00:00 +0000', text: 'Can we talk on Tuesday?',
      messageId: '<interview-3@acme.example>', labelIds: ['INBOX'],
    })
    const { fetchImpl, calls } = gmailApi((call) => {
      if (call.method === 'GET' && call.path === pathOf('/threads/t1')) return { id: 't1', messages: [m1, m2] }
      if (call.method === 'GET' && call.path === pathOf('/messages/m2')) return m2
      if (call.method === 'GET' && call.path === pathOf('/messages/m3')) return m3
      throw new Error(`unexpected ${call.method} ${call.url}`)
    })
    const provider = env.provider(fetchImpl)
    const thread = await provider.getThread('t1')
    assert.equal(thread.id, 't1')
    assert.equal(thread.subject, 'Thanks for applying to Acme')
    assert.equal(thread.messages.length, 2)
    const [v1, v2] = thread.messages
    assert.equal(v1.id, 'm1')
    assert.equal(v1.thread_id, 't1')
    assert.equal(v1.message_id, '<ack-1@acme.example>')
    assert.equal(v1.date, '2026-12-10T09:00:00.000Z')
    assert.deepEqual(v1.from, { address: 'jobs@acme.com', name: 'Acme Recruiting', domain: 'acme.com' })
    assert.equal(v1.reply_to, null)
    assert.deepEqual(v1.to, [OWNER])
    assert.equal(v1.subject, 'Thanks for applying to Acme')
    assert.match(v1.text, /Thanks for applying to Acme/)
    assert.equal(v1.text_cut, false)
    assert.deepEqual(v1.links, [])
    assert.deepEqual(v1.attachments, [])
    assert.deepEqual(v1.labels, ['INBOX'])
    assert.equal(v1.own, false)

    assert.equal(v2.id, 'm2')
    assert.equal(v2.from.address, OWNER)
    assert.equal(v2.own, true)
    assert.equal(v2.reply_to, 'jobs@acme.com')
    assert.deepEqual(v2.to, ['jobs@acme.com'])
    assert.match(v2.text, /Please complete the assessment by 20 November\./)
    assert.equal(v2.text_cut, false)
    assert.deepEqual(v2.links, ['https://app.codility.com/test/abc?t=1'])
    assert.deepEqual(v2.attachments, [{ id: 'att-1', filename: 'task.pdf', mime_type: 'application/pdf', size: 2048 }])
    assert.deepEqual(v2.labels, ['INBOX', 'SENT'])

    const single = await provider.getMessage('m2')
    assert.deepEqual(single, v2)
    const encoded = await provider.getMessage('m3')
    assert.equal(encoded.subject, 'Interview invitation')
    assert.deepEqual(encoded.from, { address: 'jane@acme.example', name: 'Jane Récruiter', domain: 'acme.example' })
    assert.equal(encoded.own, false)

    assert.ok(calls.every((c) => c.method === 'GET' && c.authorization === `Bearer ${ACCESS_TOKEN}`))
    for (const c of calls) assert.equal(c.params.get('format'), 'full')
    assert.equal(thread.view_url, `https://mail.google.com/mail/?authuser=${encodeURIComponent(OWNER)}#all/t1`)
    assert.deepEqual(v1.cc, [])
    assert.equal('html' in v2, false)
    // metadata asks Gmail for headers only and returns no body; full adds the html
    const meta = await provider.getMessage('m2', { format: 'metadata' })
    assert.equal(calls.at(-1).params.get('format'), 'metadata')
    assert.equal('text' in meta, false)
    const full = await provider.getMessage('m2', { format: 'full' })
    assert.match(full.html, /codility/)
    await assert.rejects(provider.getThread('t1', { format: 'raw' }), /format must be one of/)
  } finally { env.cleanup() }
})

test('getAttachment: message metadata supplies filename and type, data is returned base64url, GET-only', async () => {
  const env = setup()
  try {
    const m2 = gmailMessage({
      id: 'm2', threadId: 't1', date: 'Sat, 12 Dec 2026 11:30:00 +0000',
      text: 'Please complete the assessment.',
      attachments: [{ id: 'att-1', filename: 'task.pdf', mimeType: 'application/pdf', size: 2048 }],
    })
    const { fetchImpl, calls } = gmailApi((call) => {
      if (call.method === 'GET' && call.path === pathOf('/messages/m2')) return m2
      if (call.method === 'GET' && call.path === pathOf('/messages/m2/attachments/att-1')) return { size: 2048, data: 'JVBERi0xLjQK' }
      throw new Error(`unexpected ${call.method} ${call.url}`)
    })
    const provider = env.provider(fetchImpl)
    const file = await provider.getAttachment({ message_id: 'm2', attachment_id: 'att-1' })
    assert.deepEqual(file, {
      message_id: 'm2', attachment_id: 'att-1', filename: 'task.pdf', mime_type: 'application/pdf',
      size: 2048, data_base64url: 'JVBERi0xLjQK',
    })
    assert.equal(calls.length, 2)
    assert.ok(calls.every((c) => c.method === 'GET' && c.authorization === `Bearer ${ACCESS_TOKEN}`))
    await assert.rejects(provider.getAttachment({}), /message_id/i)
    await assert.rejects(provider.getAttachment({ message_id: 'm2' }), /attachment_id, filename or index/i)
    assert.equal(calls.length, 2)
    // by filename: the id comes from the message just read, as Gmail ids change between reads
    const byName = await provider.getAttachment({ message_id: 'm2', filename: 'task.pdf' })
    assert.equal(byName.attachment_id, 'att-1')
    assert.equal(calls.at(-1).path, pathOf('/messages/m2/attachments/att-1'))
    await assert.rejects(provider.getAttachment({ message_id: 'm2', filename: 'other.pdf' }), /no attachment named "other\.pdf"; attachments: 0: task\.pdf/)
  } finally { env.cleanup() }
})

test('labels: listLabels is GET-only; createLabel posts the name and returns the label', async () => {
  const env = setup()
  try {
    const { fetchImpl, calls } = gmailApi((call) => {
      if (call.method === 'GET' && call.path === pathOf('/labels')) {
        return { labels: [
          { id: 'INBOX', name: 'INBOX', type: 'system' },
          { id: 'Label_1', name: 'HaxJobs/Applied', type: 'user', color: { textColor: '#ffffff' } },
        ] }
      }
      if (call.method === 'POST' && call.path === pathOf('/labels')) return { id: 'Label_9', name: 'HaxJobs/Interview', type: 'user' }
      throw new Error(`unexpected ${call.method} ${call.url}`)
    })
    const provider = env.provider(fetchImpl)
    const labels = await provider.listLabels()
    assert.deepEqual(labels, [
      { id: 'INBOX', name: 'INBOX', type: 'system' },
      { id: 'Label_1', name: 'HaxJobs/Applied', type: 'user', color: { textColor: '#ffffff' } },
    ])
    const created = await provider.createLabel({ name: 'HaxJobs/Interview' })
    assert.deepEqual(created, { id: 'Label_9', name: 'HaxJobs/Interview', type: 'user' })
    const labelCalls = calls.filter((c) => c.path === pathOf('/labels'))
    assert.equal(labelCalls.length, 2)
    assert.equal(labelCalls[0].method, 'GET')
    assert.equal(labelCalls[1].method, 'POST')
    assert.deepEqual(labelCalls[1].body, { name: 'HaxJobs/Interview' })
    assert.match(labelCalls[1].headers.get('content-type'), /application\/json/)
    await assert.rejects(provider.createLabel({ name: '   ' }), /label name/i)
    assert.equal(calls.length, 2)
  } finally { env.cleanup() }
})

test('file: add/remove labels on a thread or message, archive by removing INBOX, refuses forbidden labels and bad shapes', async () => {
  const env = setup()
  try {
    const { fetchImpl, calls } = gmailApi((call) => {
      if (call.method === 'POST' && call.path === pathOf('/threads/t1/modify')) return { id: 't1', threadId: 't1', labelIds: ['INBOX', 'Label_1'] }
      if (call.method === 'POST' && call.path === pathOf('/messages/m2/modify')) return { id: 'm2', threadId: 't2', labelIds: ['Label_2'] }
      throw new Error(`unexpected ${call.method} ${call.url}`)
    })
    const provider = env.provider(fetchImpl)
    const threadResult = await provider.file({ thread_id: 't1', add_label_ids: ['Label_1'], remove_label_ids: ['INBOX'] })
    assert.deepEqual(threadResult, { thread_id: 't1', message_id: null, added: ['Label_1'], removed: ['INBOX'] })
    const threadCall = calls[0]
    assert.equal(threadCall.method, 'POST')
    assert.deepEqual(threadCall.body, { addLabelIds: ['Label_1'], removeLabelIds: ['INBOX'] })

    const messageResult = await provider.file({ message_id: 'm2', add_label_ids: ['Label_2'] })
    assert.deepEqual(messageResult, { thread_id: 't2', message_id: 'm2', added: ['Label_2'], removed: [] })
    const messageCall = calls[1]
    assert.equal(messageCall.method, 'POST')
    assert.deepEqual(messageCall.body, { addLabelIds: ['Label_2'], removeLabelIds: [] })
    assert.ok(calls.every((c) => c.authorization === `Bearer ${ACCESS_TOKEN}`))

    const before = calls.length
    for (const [label, args] of [
      ['UNREAD', { thread_id: 't1', add_label_ids: ['UNREAD'] }],
      ['SPAM', { thread_id: 't1', remove_label_ids: ['SPAM'] }],
      ['TRASH', { message_id: 'm2', add_label_ids: ['TRASH'] }],
      ['both', { thread_id: 't1', message_id: 'm2', add_label_ids: ['Label_1'] }],
      ['neither', { add_label_ids: ['Label_1'] }],
      ['empty', { thread_id: 't1', add_label_ids: [], remove_label_ids: [] }],
      ['bad list', { thread_id: 't1', add_label_ids: 'Label_1' }],
    ]) {
      await assert.rejects(provider.file(args), (err) => {
        assert.ok(err instanceof Error)
        if (['UNREAD', 'SPAM', 'TRASH'].includes(label)) assert.match(err.message, /UNREAD|SPAM|TRASH/)
        else if (['both', 'neither'].includes(label)) assert.match(err.message, /exactly one/)
        else if (label === 'empty') assert.match(err.message, /at least one label/)
        else assert.match(err.message, /list of label ids/)
        return true
      }, label)
    }
    assert.equal(calls.length, before)
    assert.ok(calls.every((c) => !/trash|delete/i.test(c.url)))
  } finally { env.cleanup() }
})

test('createDraft: builds a plain-text MIME draft, optional thread_id, never sends; validates recipients and headers', async () => {
  const env = setup()
  try {
    let draftCalls = 0
    const { fetchImpl, calls } = gmailApi((call) => {
      if (call.method === 'POST' && call.path === pathOf('/drafts')) {
        draftCalls++
        if (draftCalls === 1) return { id: 'draft-1', message: { id: 'msg-draft-1', threadId: 't1', labelIds: ['DRAFT'] } }
        return { id: 'draft-2', message: { id: 'msg-draft-2', threadId: 't-new', labelIds: ['DRAFT'] } }
      }
      throw new Error(`unexpected ${call.method} ${call.url}`)
    })
    const provider = env.provider(fetchImpl)
    const body = 'Thank you for the invitation.\nI am available Tuesday.'
    const draft = await provider.createDraft({ thread_id: 't1', to: 'recruiter@acme.example', subject: 'Re: Interview invitation', body })
    assert.deepEqual(draft, {
      id: 'draft-1', thread_id: 't1', message_id: 'msg-draft-1',
      to: 'recruiter@acme.example', subject: 'Re: Interview invitation',
    })
    assert.equal(calls[0].method, 'POST')
    assert.equal(calls[0].path, pathOf('/drafts'))
    assert.equal(calls[0].body.message.threadId, 't1')
    const raw = Buffer.from(calls[0].body.message.raw, 'base64url').toString('utf8')
    const [headers, encodedBody] = raw.split('\r\n\r\n')
    assert.match(headers, /^From: owner@example\.com$/m)
    assert.match(headers, /^To: recruiter@acme\.example$/m)
    assert.match(headers, /^Subject: Re: Interview invitation$/m)
    assert.match(headers, /^MIME-Version: 1\.0$/m)
    assert.match(headers, /^Content-Type: text\/plain; charset=UTF-8$/m)
    assert.match(headers, /^Content-Transfer-Encoding: base64$/m)
    assert.equal(Buffer.from(encodedBody.replace(/\r\n/g, ''), 'base64').toString('utf8'), body)
    assert.ok(!/^Cc:|^Bcc:/m.test(headers))

    // No thread_id: message carries raw only, and Gmail's returned thread id is used.
    const draft2 = await provider.createDraft({ to: 'recruiter@acme.example', subject: 'Hello', body: 'Short note' })
    assert.deepEqual(draft2, {
      id: 'draft-2', thread_id: 't-new', message_id: 'msg-draft-2', to: 'recruiter@acme.example', subject: 'Hello',
    })
    assert.equal('threadId' in calls[1].body.message, false)

    const before = calls.length
    await assert.rejects(provider.createDraft({ to: '', subject: 'x', body: 'y' }), /recipient/i)
    await assert.rejects(provider.createDraft({ to: 'not-an-address', subject: 'x', body: 'y' }), /recipient/i)
    await assert.rejects(provider.createDraft({ to: 'recruiter@acme.example', subject: 'bad\nsubject', body: 'y' }), /line break/i)
    assert.equal(calls.length, before)
    assert.ok(calls.every((c) => c.path !== pathOf('/messages/send')))
  } finally { env.cleanup() }
})

test('createDraft as a reply: reads the original headers only, threads it, Re: subject, to its Reply-To, cc; never sends', async () => {
  const env = setup()
  try {
    const original = gmailMessage({
      id: 'm9', threadId: 't9', subject: 'Interview invitation', from: 'Jane <jane@acme.example>', replyTo: 'talent@acme.example',
      messageId: '<inv-9@acme.example>', headers: [{ name: 'References', value: '<first@acme.example>' }],
    })
    const { fetchImpl, calls } = gmailApi((call) => {
      if (call.method === 'GET' && call.path === pathOf('/messages/m9')) return original
      if (call.method === 'POST' && call.path === pathOf('/drafts')) return { id: 'draft-9', message: { id: 'msg-draft-9', threadId: 't9' } }
      throw new Error(`unexpected ${call.method} ${call.url}`)
    })
    const draft = await env.provider(fetchImpl).createDraft({ reply_to_message_id: 'm9', cc: 'me@example.com', body: 'Tuesday works.' })
    assert.deepEqual(draft, { id: 'draft-9', thread_id: 't9', message_id: 'msg-draft-9', to: 'talent@acme.example', cc: 'me@example.com', subject: 'Re: Interview invitation' })
    assert.equal(calls[0].params.get('format'), 'metadata')
    assert.equal(calls[1].body.message.threadId, 't9')
    const raw = Buffer.from(calls[1].body.message.raw, 'base64url').toString('utf8').split('\r\n\r\n')[0]
    assert.match(raw, /^To: talent@acme\.example$/m)
    assert.match(raw, /^Cc: me@example\.com$/m)
    assert.match(raw, /^Subject: Re: Interview invitation$/m)
    assert.match(raw, /^In-Reply-To: <inv-9@acme\.example>$/m)
    assert.match(raw, /^References: <first@acme\.example> <inv-9@acme\.example>$/m)
    assert.ok(calls.every((c) => c.path !== pathOf('/messages/send')))
    await assert.rejects(env.provider(fetchImpl).createDraft({ reply_to_message_id: 'm9', thread_id: 'other', body: 'x' }), /different threads/)
  } finally { env.cleanup() }
})

test('sendFixed: only the account own address, fixed plain mail via messages.send, nothing else', async () => {
  const env = setup()
  try {
    const { fetchImpl, calls } = gmailApi((call) => {
      if (call.method === 'POST' && call.path === pathOf('/messages/send')) return { id: 'sent-1', threadId: 'thread-sent-1', labelIds: ['SENT'] }
      throw new Error(`unexpected ${call.method} ${call.url}`)
    })
    const provider = env.provider(fetchImpl)
    const text = 'Good morning. Your HaxJobs morning is ready in the app.\n\nThis is a fixed HaxJobs notification.\n'
    const sent = await provider.sendFixed({ to: OWNER, subject: 'HaxJobs: your morning', text })
    assert.deepEqual(sent, {
      id: 'sent-1', thread_id: 'thread-sent-1', message_id: 'sent-1', to: OWNER, subject: 'HaxJobs: your morning',
    })
    assert.equal(calls.length, 1)
    assert.equal(calls[0].method, 'POST')
    assert.equal(calls[0].path, pathOf('/messages/send'))
    assert.deepEqual(Object.keys(calls[0].body), ['raw'])
    const raw = Buffer.from(calls[0].body.raw, 'base64url').toString('utf8')
    const [headers, encodedBody] = raw.split('\r\n\r\n')
    assert.match(headers, /^From: owner@example\.com$/m)
    assert.match(headers, /^To: owner@example\.com$/m)
    assert.match(headers, /^Subject: HaxJobs: your morning$/m)
    assert.match(headers, /^Content-Type: text\/plain; charset=UTF-8$/m)
    assert.ok(!/^Cc:|^Bcc:|multipart/i.test(headers))
    assert.equal(Buffer.from(encodedBody.replace(/\r\n/g, ''), 'base64').toString('utf8'), text)

    // Case-insensitive own address is accepted and normalised to the signed-in address.
    const upper = await provider.sendFixed({ to: 'OWNER@EXAMPLE.COM', subject: 'HaxJobs: something needs you', text: 'Something needs you.' })
    assert.equal(upper.to, OWNER)
    assert.equal(calls.length, 2)

    const before = calls.length
    for (const to of ['recruiter@acme.example', `${OWNER}, other@example.com`, '', 'owner@example.com\r\nBcc: other@example.com', 'owner@other.example']) {
      await assert.rejects(
        provider.sendFixed({ to, subject: 'HaxJobs: your morning', text: 'Fixed.' }),
        (err) => /recipient|address|signed-in/i.test(err.message),
        `recipient ${JSON.stringify(to)}`,
      )
    }
    await assert.rejects(provider.sendFixed({ to: OWNER, subject: 'bad\nsubject', text: 'Fixed.' }), /line break/i)
    await assert.rejects(provider.sendFixed({ to: OWNER, subject: 'Subject', text: 42 }), /subject and text/i)
    assert.equal(calls.length, before)
    assert.ok(calls.every((c) => c.path === pathOf('/messages/send')))
  } finally { env.cleanup() }
})

test('auth through the provider: a missing token is reconnect_required; an expired token refreshes before the read', async () => {
  // No token at all: calm reconnect_required, no network.
  let env = setup({ token: false })
  try {
    const { fetchImpl, calls } = gmailApi(() => { throw new Error('must not call Gmail without a token') })
    await assert.rejects(
      env.provider(fetchImpl).listNew({}),
      (err) => err instanceof MailAuthError && err.code === 'reconnect_required' && /no Gmail sign-in/i.test(err.message),
    )
    assert.equal(calls.length, 0)
  } finally { env.cleanup() }

  // Expired access token: getAccessToken refreshes, persists the rotated refresh token, and the read uses the new one.
  env = setup()
  try {
    const record = JSON.parse(readFileSync(env.tokenFile, 'utf8'))
    record.tokens.expiry_date = Date.now() - 1000
    writeFileSync(env.tokenFile, `${JSON.stringify(record, null, 2)}\n`, { mode: 0o600 })
    const { fetchImpl, calls } = gmailApi((call) => {
      if (call.url === 'https://oauth2.googleapis.com/token') {
        return { access_token: 'ya29.refreshed', expires_in: 3600, refresh_token: '1//refreshed-refresh', token_type: 'Bearer' }
      }
      if (call.method === 'GET' && call.path === pathOf('/profile')) return { emailAddress: OWNER, historyId: '1000' }
      if (call.method === 'GET' && call.path === pathOf('/messages')) return { messages: [] }
      throw new Error(`unexpected ${call.method} ${call.url}`)
    })
    const summary = await env.provider(fetchImpl).listNew({ now: FIXED_NOW })
    assert.equal(summary.fetched, 0)
    assert.equal(summary.new_records, 0)
    assert.equal(summary.mailboxes[0].history_id, '1000')
    const tokenCall = calls[0]
    assert.equal(tokenCall.url, 'https://oauth2.googleapis.com/token')
    assert.equal(tokenCall.body.grant_type, 'refresh_token')
    assert.equal(tokenCall.body.refresh_token, REFRESH_TOKEN)
    assert.equal(tokenCall.body.client_id, 'client-id')
    assert.equal(tokenCall.body.client_secret, CLIENT_SECRET)
    const rest = calls.slice(1)
    assert.ok(rest.length >= 2)
    assert.ok(rest.every((c) => c.method === 'GET' && c.authorization === 'Bearer ya29.refreshed'))
    const updated = JSON.parse(readFileSync(env.tokenFile, 'utf8'))
    assert.equal(updated.tokens.access_token, 'ya29.refreshed')
    assert.equal(updated.tokens.refresh_token, '1//refreshed-refresh')
    assert.equal(updated.needs_reconnect, false)
    assert.equal(updated.reconnect_reason, null)
  } finally { env.cleanup() }
})

test('GmailApiError carries status and reason without echoing response bodies', async () => {
  const env = setup()
  try {
    const { fetchImpl } = gmailApi((call) => {
      if (call.method === 'GET' && call.path === pathOf('/messages/m1')) {
        return [404, { error: { code: 404, message: 'Requested entity was not found.', status: 'NOT_FOUND', errors: [{ reason: 'notFound' }] } }]
      }
      if (call.method === 'GET' && call.path === pathOf('/threads/t1')) {
        return [403, { error: { code: 403, message: 'Insufficient Permission', status: 'PERMISSION_DENIED', errors: [{ reason: 'insufficientPermissions' }] } }]
      }
      throw new Error(`unexpected ${call.method} ${call.url}`)
    })
    const provider = env.provider(fetchImpl)
    await assert.rejects(provider.getMessage('m1'), (err) => {
      assert.ok(err instanceof GmailApiError)
      assert.equal(err.status, 404)
      assert.equal(err.reason, 'NOT_FOUND')
      assert.match(err.message, /HTTP 404/)
      assert.ok(!err.message.includes('Requested entity'))
      return true
    })
    await assert.rejects(provider.getThread('t1'), (err) => {
      assert.ok(err instanceof GmailApiError)
      assert.equal(err.status, 403)
      assert.match(err.message, /HTTP 403/)
      assert.ok(!err.message.includes('Insufficient Permission'))
      return true
    })
    assert.equal(existsSync(join(env.mailDir, 'apply', '2026-12')), false)
  } finally { env.cleanup() }
})

test('listNew: a Gmail rate limit is waited out for a GET, kept records are not fetched again, and a refused retry is calm', async () => {
  const env = setup()
  try {
    let messageCalls = 0
    const { fetchImpl } = gmailApi((call) => {
      if (call.method === 'GET' && call.path === pathOf('/profile')) return { emailAddress: OWNER, historyId: '1000' }
      if (call.method === 'GET' && call.path === pathOf('/messages')) return { messages: [{ id: 'm1', threadId: 't1' }] }
      if (call.method === 'GET' && call.path === pathOf('/messages/m1')) {
        messageCalls++
        if (messageCalls === 1) {
          return [403, {
            error: {
              code: 403,
              message: "Quota exceeded for quota metric 'Total Query Cost' and limit 'Units per minute per user'",
              status: 'PERMISSION_DENIED',
              errors: [{ reason: 'rateLimitExceeded', message: 'Quota exceeded' }],
              details: [{ reason: 'RATE_LIMIT_EXCEEDED' }],
            },
          }]
        }
        return gmailMessage({ id: 'm1', threadId: 't1', date: 'Thu, 10 Dec 2026 09:00:00 +0000' })
      }
      throw new Error(`unexpected ${call.method} ${call.url}`)
    })
    const slept = []
    const summary = await env.provider(fetchImpl, { sleep: async (ms) => { slept.push(ms) }, rateLimitWaitMs: 1234, rateLimitRetries: 2 }).listNew({ now: FIXED_NOW })
    assert.equal(summary.new_records, 1)
    assert.equal(messageCalls, 2)
    assert.deepEqual(slept, [1234])

    // A later backfill over the same inbox skips m1 (already kept) without spending a GET on it.
    let laterGets = 0
    const { fetchImpl: fetch2 } = gmailApi((call) => {
      if (call.method === 'GET' && call.path === pathOf('/profile')) return { emailAddress: OWNER, historyId: '1000' }
      if (call.method === 'GET' && call.path === pathOf('/messages')) return { messages: [{ id: 'm1', threadId: 't1' }] }
      if (call.method === 'GET' && call.path === pathOf('/messages/m1')) { laterGets++; return gmailMessage({ id: 'm1', threadId: 't1' }) }
      throw new Error(`unexpected ${call.method} ${call.url}`)
    })
    const again = await env.provider(fetch2, { sleep: async () => {} }).listNew({ since: '2026-12-01', now: FIXED_NOW })
    assert.equal(laterGets, 0)
    assert.equal(again.fetched, 1)
    assert.equal(again.already_kept, 1)
    assert.equal(again.new_records, 0)

    // When the retries are used up, the error says rate limit calmly and never echoes the response body.
    const always = gmailApi((call) => {
      if (call.method === 'GET' && call.path === pathOf('/messages/m9')) {
        return [403, {
          error: {
            code: 403,
            message: "Quota exceeded for quota metric 'Total Query Cost'",
            status: 'PERMISSION_DENIED',
            errors: [{ reason: 'rateLimitExceeded' }],
            details: [{ reason: 'RATE_LIMIT_EXCEEDED' }],
          },
        }]
      }
      throw new Error(`unexpected ${call.method} ${call.url}`)
    })
    await assert.rejects(env.provider(always.fetchImpl, { sleep: async () => {}, rateLimitRetries: 1, rateLimitWaitMs: 1 }).getMessage('m9'), (err) => {
      assert.ok(err instanceof GmailApiError)
      assert.equal(err.reason, 'rateLimitExceeded')
      assert.match(err.message, /rate limit reached/i)
      assert.ok(!err.message.includes('Quota exceeded'))
      return true
    })
  } finally { env.cleanup() }
})

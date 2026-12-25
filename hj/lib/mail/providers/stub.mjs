// Plan 011.5 M0: the fixture-backed stub provider.
//
// It serves the recorded Gmail API v1 inbox in hj/test/fixtures/gmail/sandbox.json from memory and mimics enough of
// Gmail's behaviour for the read and write tools and the M0 guarantee tests: historyId-based listNew, Gmail-style
// search, threads, messages, attachments, labels, filing, drafts and the fixed notify send. No real mailbox, token
// or network is involved. Every method records itself in `calls`; the four writes also record in `mutations`, so
// tests can prove that read runs make zero provider mutations and a switched-on write makes only its own change.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { readCursor, writeCursor, writeRecord } from '../store.mjs'
import {
  gmailMessageToRecord, gmailMessageView, gmailThreadSummary, gmailBody,
  gmailViewUrl, headerMap, messageFormat, parseAddressList, pickAttachment,
} from '../provider.mjs'

/** The default recorded fixture; resolved from this module so tests work from any current directory. */
export const DEFAULT_FIXTURE = join(import.meta.dirname, '..', '..', '..', 'test', 'fixtures', 'gmail', 'sandbox.json')

const FORBIDDEN_LABELS = new Map([['UNREAD', 'UNREAD'], ['SPAM', 'SPAM'], ['TRASH', 'TRASH']])
const RESERVED_LABEL_NAMES = new Set(['INBOX', 'SENT', 'DRAFT', 'SPAM', 'TRASH', 'UNREAD', 'STARRED', 'IMPORTANT'])

const byDate = (a, b) => (Number(a.internalDate ?? 0) - Number(b.internalDate ?? 0)) || String(a.id).localeCompare(String(b.id))
const isJunk = (m) => (m.labelIds ?? []).some((l) => l === 'SPAM' || l === 'TRASH')
const isInInbox = (m) => (m.labelIds ?? []).includes('INBOX') && !isJunk(m)

/** Builds a plain Gmail API message resource from simple fields, for adding new mail to the stub between runs. */
export function buildGmailMessage({
  id = null, threadId = null, thread_id = null, from = 'Sandbox Sender <sender@example.test>',
  to = 'applicant@example.test', subject = '', text = '', date = new Date(), messageId = null, message_id = null, extraHeaders = [],
} = {}) {
  const parsedDate = date instanceof Date ? date : new Date(typeof date === 'number' ? date : String(date))
  const iso = Number.isNaN(parsedDate.getTime()) ? new Date().toISOString() : parsedDate.toISOString()
  const gid = id ?? null
  const mid = messageId ?? message_id ?? (gid ? `<${gid}@sandbox.example>` : null)
  const headers = [
    { name: 'From', value: from },
    { name: 'To', value: to },
    { name: 'Subject', value: subject },
    { name: 'Date', value: new Date(iso).toUTCString().replace(/GMT$/, '+0000') },
    ...(mid ? [{ name: 'Message-ID', value: mid }] : []),
    { name: 'MIME-Version', value: '1.0' },
    { name: 'Content-Type', value: 'text/plain; charset="UTF-8"' },
    ...extraHeaders,
  ]
  const payload = {
    partId: '', mimeType: 'text/plain', headers,
    body: { size: Buffer.byteLength(text, 'utf8'), data: Buffer.from(text, 'utf8').toString('base64url') },
  }
  return {
    id: gid,
    threadId: threadId ?? thread_id ?? null,
    labelIds: [],
    snippet: text.replace(/\s+/g, ' ').trim().slice(0, 140),
    historyId: null,
    internalDate: String(Date.parse(iso)),
    payload,
    sizeEstimate: Buffer.byteLength(JSON.stringify(payload), 'utf8'),
  }
}

function tokenizeQuery(q) {
  const raw = String(q ?? '').match(/"[^"]*"|\S+/g) ?? []
  return raw.map((tok) => {
    let t = tok
    if (t.startsWith('"') && t.endsWith('"') && t.length >= 2) t = t.slice(1, -1)
    const m = t.match(/^(from|to|subject|label|l|in|is|has|after|before|filename):(.*)$/i)
    if (m) return { op: m[1].toLowerCase(), value: m[2].replace(/^"|"$/g, '').toLowerCase() }
    return { op: 'text', value: t.toLowerCase() }
  })
}

function parseDateToken(value) {
  const v = String(value ?? '').trim()
  let m = v.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/)
  if (m) return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  m = v.match(/^(\d{4})[/-](\d{1,2})$/)
  if (m) return Date.UTC(Number(m[1]), Number(m[2]) - 1, 1)
  return Number.isNaN(Date.parse(v)) ? null : Date.parse(v)
}

/**
 * Creates an in-memory Gmail-like provider over a recorded fixture.
 * `account` is the loadAccounts entry; `fixture` (or `options.fixture`) overrides sandbox.json; `mailDir` is where
 * listNew keeps records and the cursor (required for listNew, not for tool calls).
 */
export function createStubProvider(account, { mailDir = null, root = null, fixture = null, options = {} } = {}) {
  const fixturePath = fixture ?? options.fixture ?? DEFAULT_FIXTURE
  let raw
  try { raw = JSON.parse(readFileSync(fixturePath, 'utf8').replace(/^\uFEFF/, '')) } catch (err) {
    throw new Error(`mail: the stub fixture ${fixturePath} could not be read (${err.message})`)
  }
  if (raw.schema !== 'hax.gmail-fixture/1') throw new Error(`mail: the stub fixture ${fixturePath} has schema ${JSON.stringify(raw.schema)}, not "hax.gmail-fixture/1"`)

  const state = {
    profile: structuredClone(raw.profile ?? {}),
    labels: structuredClone(raw.labels ?? []),
    messages: structuredClone(raw.messages ?? {}),
    history: structuredClone(raw.history ?? []),
    attachments: structuredClone(raw.attachments ?? {}),
    drafts: {},
    sent: [],
  }
  const calls = []
  const mutations = []
  let addedCounter = 0
  let draftCounter = 0
  let sentCounter = 0

  const log = (method, args = {}) => { const entry = { method, args: structuredClone(args) }; calls.push(entry); return entry }
  const mutate = (method, args = {}) => { const entry = log(method, args); mutations.push(entry); return entry }

  const messagesInThread = (threadId) => Object.values(state.messages).filter((m) => m.threadId === threadId).sort(byDate)
  const inboxMessages = () => Object.values(state.messages).filter(isInInbox).sort(byDate)
  const unreadCount = () => Object.values(state.messages).filter((m) => isInInbox(m) && (m.labelIds ?? []).includes('UNREAD')).length
  const nextHistoryId = () => {
    const nums = [state.profile.historyId, ...state.history.map((h) => h.id)].map(Number).filter(Number.isFinite)
    const next = String((nums.length ? Math.max(...nums) : 0) + 1)
    state.profile.historyId = next
    return next
  }
  const labelIdFor = (value) => {
    const v = String(value ?? '').trim().toLowerCase()
    if (!v) return null
    const found = state.labels.find((l) => l.id.toLowerCase() === v || String(l.name ?? '').toLowerCase() === v)
    return found?.id ?? null
  }
  const refreshTotals = () => {
    state.profile.messagesTotal = Object.keys(state.messages).length
    state.profile.threadsTotal = new Set(Object.values(state.messages).map((m) => m.threadId)).size
  }

  /** Adds a message between runs, as if it just arrived in Gmail: updates state and appends history. */
  function addMessage(message, { labels = null } = {}) {
    const isResource = Boolean(message && typeof message === 'object' && message.payload && typeof message.payload === 'object')
    addedCounter += 1
    const resource = isResource ? structuredClone(message) : buildGmailMessage({ id: `msg-added-${addedCounter}`, ...message, labels: undefined })
    resource.id = resource.id ?? `msg-added-${addedCounter}`
    if (state.messages[resource.id]) throw new Error(`mail: stub already has a message with id "${resource.id}"`)
    resource.threadId = resource.threadId ?? resource.thread_id ?? `t-added-${addedCounter}`
    delete resource.thread_id
    const labelIds = labels ?? (isResource ? resource.labelIds : null) ?? message?.labels ?? ['INBOX', 'UNREAD']
    resource.labelIds = [...labelIds]
    if (!resource.internalDate && message?.internalDate) resource.internalDate = String(message.internalDate)
    if (!resource.internalDate) {
      const at = message?.date instanceof Date ? message.date.getTime() : Date.parse(message?.date ?? '')
      resource.internalDate = String(Number.isNaN(at) ? Date.now() : at)
    }
    if (!resource.snippet) resource.snippet = gmailBody(resource).text.replace(/\s+/g, ' ').trim().slice(0, 140)
    const hid = nextHistoryId()
    resource.historyId = hid
    state.messages[resource.id] = resource
    state.history.push({
      id: hid,
      messages: [{ id: resource.id, threadId: resource.threadId }],
      messagesAdded: [{ message: { id: resource.id, threadId: resource.threadId, labelIds: [...resource.labelIds] } }],
    })
    refreshTotals()
    return resource
  }

  // ---- provider methods ----

  async function listNew({ since = null, dryRun = false, now = new Date(), mailDir: overrideDir = null } = {}) {
    log('listNew', { since, dryRun })
    const dir = overrideDir ?? mailDir
    if (!dir) throw new Error('mail: the stub provider needs a mailDir for listNew (use getProvider or pass mailDir)')
    const cursor = readCursor(dir, account.label)
    const nowIso = now.toISOString().replace(/\.\d{3}Z$/, 'Z')
    const summary = { account: account.label, provider: 'stub', fetched: 0, new_records: 0, already_kept: 0, dry_run: dryRun, mailboxes: [] }
    const unseenBefore = unreadCount()
    const mode = since ? 'backfill' : (cursor?.gmail?.history_id !== undefined && cursor?.gmail?.history_id !== null ? 'history' : 'backfill')
    let entry
    if (mode === 'backfill') {
      let list = inboxMessages()
      if (since) {
        const fromMs = parseDateToken(since)
        if (fromMs === null) throw new Error(`mail: since must be a date (YYYY-MM-DD), got ${JSON.stringify(since)}`)
        list = list.filter((m) => Date.parse(new Date(Number(m.internalDate)).toISOString()) >= fromMs)
      }
      for (const m of list) {
        summary.fetched += 1
        const record = gmailMessageToRecord(m, { account, mailbox: 'INBOX', now })
        if (!dryRun) { if (writeRecord(dir, record)) summary.new_records += 1; else summary.already_kept += 1 }
      }
      entry = { mailbox: 'INBOX', messages: list.length, from_scratch: true, mode, unseen_before: unseenBefore, unseen_after: unreadCount(), unread_unchanged: unseenBefore === unreadCount(), history_id: String(state.profile.historyId) }
    } else {
      const start = Number(cursor.gmail.history_id)
      const entries = state.history.filter((h) => Number(h.id) > start).sort((a, b) => Number(a.id) - Number(b.id))
      const seen = new Set()
      let count = 0
      for (const h of entries) {
        for (const added of h.messagesAdded ?? []) {
          const ref = added?.message ?? null
          if (!ref?.id || seen.has(ref.id)) continue
          const m = state.messages[ref.id]
          if (!m || isJunk(m)) continue
          const refLabels = ref.labelIds ?? []
          if (!refLabels.includes('INBOX') && !isInInbox(m)) continue
          seen.add(ref.id)
          count += 1
          summary.fetched += 1
          const record = gmailMessageToRecord(m, { account, mailbox: 'INBOX', now })
          if (!dryRun) { if (writeRecord(dir, record)) summary.new_records += 1; else summary.already_kept += 1 }
        }
      }
      entry = { mailbox: 'INBOX', messages: count, from_scratch: false, mode, unseen_before: unseenBefore, unseen_after: unreadCount(), unread_unchanged: unseenBefore === unreadCount(), history_id: String(state.profile.historyId) }
    }
    summary.mailboxes.push(entry)
    if (!dryRun) writeCursor(dir, account.label, { ...(cursor ?? {}), gmail: { history_id: String(state.profile.historyId) }, synced_at: nowIso })
    return summary
  }

  async function search({ q = '', max = 20, page_token = null } = {}) {
    log('search', { q, max, page_token })
    const limit = Number.isFinite(Number(max)) ? Math.max(1, Math.min(500, Math.floor(Number(max)))) : 20
    const tokens = tokenizeQuery(q)
    const allowJunk = tokens.some((t) => (t.op === 'in' && ['anywhere', 'all', 'spam', 'trash'].includes(t.value))
      || (t.op === 'label' && ['SPAM', 'TRASH'].includes(labelIdFor(t.value) ?? '')))
    const base = Object.values(state.messages).filter((m) => allowJunk || !isJunk(m))
    const matchToken = (view, m, t) => {
      const labels = m.labelIds ?? []
      const fromText = `${view.from.name} ${view.from.address}`.toLowerCase()
      const haystack = `${fromText} ${view.subject.toLowerCase()} ${view.text.toLowerCase()} ${view.snippet.toLowerCase()}`
      switch (t.op) {
        case 'text': return haystack.includes(t.value)
        case 'from': return fromText.includes(t.value)
        case 'to': return view.to.join(' ').toLowerCase().includes(t.value)
        case 'subject': return view.subject.toLowerCase().includes(t.value)
        case 'label': { const id = labelIdFor(t.value); return Boolean(id && labels.includes(id)) }
        case 'in':
          if (t.value === 'inbox') return labels.includes('INBOX')
          if (t.value === 'spam') return labels.includes('SPAM')
          if (t.value === 'trash') return labels.includes('TRASH')
          return ['anywhere', 'all'].includes(t.value)
        case 'is':
          if (t.value === 'unread') return labels.includes('UNREAD')
          if (t.value === 'read') return !labels.includes('UNREAD')
          if (t.value === 'starred') return labels.includes('STARRED')
          if (t.value === 'important') return labels.includes('IMPORTANT')
          return true
        case 'has': return t.value.startsWith('attachment') ? view.attachments.length > 0 : true
        case 'after': { const ms = parseDateToken(t.value); return ms !== null && Date.parse(view.date) >= ms }
        case 'before': { const ms = parseDateToken(t.value); return ms !== null && Date.parse(view.date) < ms }
        default: return haystack.includes(`${t.op}:${t.value}`)
      }
    }
    const matchedThreads = new Set()
    for (const m of base) {
      const view = gmailMessageView(m)
      if (tokens.every((t) => matchToken(view, m, t))) matchedThreads.add(m.threadId)
    }
    const summaries = [...matchedThreads].map((tid) => gmailThreadSummary(tid, messagesInThread(tid), { account }))
      .sort((a, b) => (Date.parse(b.date ?? 0) - Date.parse(a.date ?? 0)) || String(a.id).localeCompare(String(b.id)))
    // Pages as Gmail does, with an opaque token (here the offset as text).
    const start = page_token !== null && page_token !== undefined && /^\d+$/.test(String(page_token)) ? Number(page_token) : 0
    const page = summaries.slice(start, start + limit)
    const next = start + limit < summaries.length ? String(start + limit) : null
    return { threads: page, next_page_token: next, result_count_estimate: summaries.length }
  }

  async function getThread(threadId, { format = 'plain' } = {}) {
    log('getThread', { thread_id: threadId, format })
    const fmt = messageFormat(format)
    const msgs = messagesInThread(threadId)
    if (!msgs.length) throw new Error(`mail: no thread ${threadId}`)
    const views = msgs.map((m) => gmailMessageView(m, { account, format: fmt }))
    return { id: threadId, subject: views.find((v) => v.subject)?.subject ?? '', view_url: gmailViewUrl(threadId, { user: account?.user }), messages: views }
  }

  async function getMessage(messageId, { format = 'plain' } = {}) {
    log('getMessage', { message_id: messageId, format })
    const fmt = messageFormat(format)
    const m = state.messages[messageId]
    if (!m) throw new Error(`mail: no message ${messageId}`)
    return gmailMessageView(m, { account, format: fmt })
  }

  async function getAttachment({ message_id, attachment_id = null, filename = null, index = null } = {}) {
    log('getAttachment', { message_id, attachment_id, filename, index })
    const m = state.messages[message_id]
    if (!m) throw new Error(`mail: no message ${message_id}`)
    const part = pickAttachment(m, { attachment_id, filename, index })
    const data = state.attachments[part.id]
    if (!data) throw new Error(`mail: message ${message_id} has no attachment ${part.id}`)
    return { message_id, attachment_id: part.id, filename: part.filename, mime_type: part.mime_type, size: Number(part.size ?? data.size ?? 0), data_base64url: data.data }
  }

  async function listLabels() {
    log('listLabels', {})
    return structuredClone(state.labels)
  }

  async function createLabel({ name } = {}) {
    log('createLabel', { name })
    const clean = typeof name === 'string' ? name.trim() : ''
    if (!clean) throw new Error('mail: createLabel needs a non-empty label name')
    if (RESERVED_LABEL_NAMES.has(clean.toUpperCase())) throw new Error(`mail: the label name "${clean}" is reserved for Gmail`)
    if (state.labels.some((l) => String(l.name ?? '').toLowerCase() === clean.toLowerCase() || String(l.id ?? '').toLowerCase() === clean.toLowerCase())) {
      throw new Error(`mail: label "${clean}" already exists`)
    }
    let n = 1
    while (state.labels.some((l) => l.id === `Label_${n}`)) n += 1
    const label = { id: `Label_${n}`, name: clean, type: 'user', messageListVisibility: 'show', labelListVisibility: 'labelShow' }
    state.labels.push(label)
    mutate('createLabel', { name: clean })
    return structuredClone(label)
  }

  async function file({ thread_id = null, message_id = null, add_label_ids = [], remove_label_ids = [] } = {}) {
    log('file', { thread_id, message_id, add_label_ids, remove_label_ids })
    if (Boolean(thread_id) === Boolean(message_id)) throw new Error('mail: file needs exactly one of thread_id or message_id')
    const targets = message_id
      ? (state.messages[message_id] ? [state.messages[message_id]] : null)
      : (messagesInThread(thread_id).length ? messagesInThread(thread_id) : null)
    if (!targets) throw new Error(`mail: no ${message_id ? `message ${message_id}` : `thread ${thread_id}`}`)
    const addIds = [...new Set((add_label_ids ?? []).map(String))]
    const removeIds = [...new Set((remove_label_ids ?? []).map(String))]
    for (const id of [...addIds, ...removeIds]) {
      if (FORBIDDEN_LABELS.has(id.toUpperCase())) throw new Error(`mail: mail_file refuses to add or remove ${id.toUpperCase()}; HaxJobs never marks mail read, spam or trash`)
    }
    const both = addIds.filter((id) => removeIds.includes(id))
    if (both.length) throw new Error(`mail: label ${both.join(', ')} cannot be both added and removed`)
    const known = new Set(state.labels.map((l) => l.id))
    for (const id of [...addIds, ...removeIds]) if (!known.has(id)) throw new Error(`mail: unknown label id "${id}"`)
    const added = [], removed = []
    for (const m of targets) {
      const current = new Set(m.labelIds ?? [])
      for (const id of removeIds) if (current.has(id)) { current.delete(id); if (!removed.includes(id)) removed.push(id) }
      for (const id of addIds) if (!current.has(id)) { current.add(id); if (!added.includes(id)) added.push(id) }
      m.labelIds = [...current]
    }
    mutate('file', { thread_id, message_id, add_label_ids: addIds, remove_label_ids: removeIds })
    return { thread_id: thread_id ?? null, message_id: message_id ?? null, added, removed }
  }

  async function createDraft({ thread_id = null, reply_to_message_id = null, to = null, cc = null, subject = '', body = '' } = {}) {
    log('createDraft', { thread_id, reply_to_message_id, to, cc, subject })
    let original = null
    if (reply_to_message_id) {
      original = state.messages[reply_to_message_id]
      if (!original) throw new Error(`mail: no message ${reply_to_message_id}`)
      if (thread_id && thread_id !== original.threadId) throw new Error('mail: thread_id and reply_to_message_id name different threads')
      thread_id = original.threadId
      const h = headerMap(original.payload?.headers)
      if (!to) to = parseAddressList(h['reply-to'] ?? '')[0]?.address || parseAddressList(h.from ?? '')[0]?.address || ''
      if (!subject) subject = /^re:/i.test(String(h.subject ?? '').trim()) ? h.subject : `Re: ${h.subject ?? ''}`.trim()
    }
    if (typeof to !== 'string' || /\r|\n/.test(to)) throw new Error('mail: createDraft needs a valid recipient address')
    const recipients = parseAddressList(to)
    if (!recipients.length) throw new Error('mail: createDraft needs a valid recipient address')
    if (cc !== null && cc !== undefined && cc !== '' && (typeof cc !== 'string' || /\r|\n/.test(cc) || !parseAddressList(cc).length)) throw new Error('mail: cc must be valid addresses')
    const ccList = cc ? parseAddressList(cc).map((r) => r.address) : []
    if (typeof subject !== 'string' || /\r|\n/.test(subject)) throw new Error('mail: the draft subject cannot contain a line break')
    if (typeof body !== 'string') throw new Error('mail: the draft body must be text')
    if (thread_id && !messagesInThread(thread_id).length) throw new Error(`mail: no thread ${thread_id}`)
    draftCounter += 1
    const id = `draft-${draftCounter}`
    const messageId = `draft-msg-${draftCounter}`
    const tid = thread_id ?? `t-draft-${draftCounter}`
    const normalizedTo = recipients.map((r) => r.address).join(', ')
    const draft = {
      id,
      message: { id: messageId, threadId: tid, labelIds: ['DRAFT'] },
      to: normalizedTo,
      cc: ccList.join(', '),
      in_reply_to: original ? (headerMap(original.payload?.headers)['message-id'] ?? null) : null,
      subject,
      body,
      created_at: new Date().toISOString(),
    }
    state.drafts[id] = draft
    mutate('createDraft', { thread_id: thread_id ?? null, to: normalizedTo, subject })
    return { id, thread_id: tid, message_id: messageId, to: normalizedTo, ...(ccList.length ? { cc: ccList.join(', ') } : {}), subject }
  }

  async function send({ to, cc = [], subject = '', body = '', reply_to_message_id = null, from_name = '', attachments = [] } = {}) {
    log('send', { to, cc, subject, reply_to_message_id })
    const original = reply_to_message_id ? state.messages[reply_to_message_id] : null
    if (reply_to_message_id && !original) throw new Error(`mail: no message ${reply_to_message_id}`)
    sentCounter += 1
    const id = `sent-${sentCounter}`, thread_id = original?.threadId ?? `t-sent-${sentCounter}`
    state.sent.push({ id, thread_id, to, cc, subject, text: body, from_name, attachments: attachments.map((f) => ({ name: f.name, type: f.type, bytes: f.content.length })), at: new Date().toISOString() })
    mutate('send', { to, subject })
    return { id, thread_id, to, subject }
  }

  async function sendFixed({ to, subject, text } = {}) {
    log('sendFixed', { to, subject })
    const own = String(account?.user ?? '').trim().toLowerCase()
    const target = String(to ?? '').trim().toLowerCase()
    if (!own || target !== own) throw new Error('mail: sendFixed refused: the recipient must be the signed-in address')
    if (typeof subject !== 'string' || /\r|\n/.test(subject)) throw new Error('mail: the notify subject cannot contain a line break')
    if (typeof text !== 'string') throw new Error('mail: the notify text must be text')
    sentCounter += 1
    const id = `sent-${sentCounter}`
    const messageId = `<sent-${sentCounter}@haxjobs.example>`
    const threadId = `t-sent-${sentCounter}`
    state.sent.push({ id, thread_id: threadId, message_id: messageId, to: own, subject, text, at: new Date().toISOString() })
    mutate('sendFixed', { to: own, subject })
    return { id, thread_id: threadId, message_id: messageId, to: own, subject }
  }

  return {
    name: 'stub',
    account,
    calls,
    mutations,
    addMessage,
    listNew, search, getThread, getMessage, getAttachment, listLabels, createLabel, file, createDraft, send, sendFixed,
    get state() { return state },
    get fixture_path() { return fixturePath },
  }
}

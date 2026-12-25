// Plan 011.5 M1: the Gmail REST provider for the mail interface.
//
// OAuth and token refresh come from google-auth-library (auth.mjs); every Gmail API call is plain fetch to the REST
// v1 endpoints, no googleapis package. Reads are strictly GET: listNew uses users.messages.list for the initial
// backfill (INBOX since CAMPAIGN_START / `since`) and users.history.list with startHistoryId + messagesAdded
// afterwards, falling back to the backfill when Google says the history id is too old (the store's writeRecord
// dedupes). Nothing in the read path changes mailbox state: no message is marked read, moved or modified, and the
// only mutations are the explicit write methods (createLabel, file, createDraft, send, sendFixed), each gated by switches
// in tools.mjs; send is reached only from the person's own Send button (hj/lib/outbox.mjs). sendFixed only ever sends to the account's own signed-in address.
import { randomBytes } from 'node:crypto'
import { paths } from '../../root.mjs'
import { listRecords, readCursor, writeCursor, writeRecord } from '../store.mjs'
import { CAMPAIGN_START } from '../fetch.mjs'
import { getAccessToken } from '../auth.mjs'
import {
  gmailMessageToRecord,
  gmailMessageView,
  gmailThreadSummary,
  gmailViewUrl,
  headerMap,
  messageFormat,
  parseAddressList,
  pickAttachment,
} from '../provider.mjs'

export const GMAIL_API_BASE = 'https://gmail.googleapis.com/gmail/v1/users/me'
/** Where an email with files goes: Google takes a whole email of up to 35 MB here (Gmail API discovery document, v1). */
export const GMAIL_UPLOAD_BASE = 'https://gmail.googleapis.com/upload/gmail/v1/users/me'

/** A calm Gmail API failure; never holds a token or a response body. `detail` stays internal for error classification. */
export class GmailApiError extends Error {
  constructor(message, { status = 0, reason = null, detail = '' } = {}) {
    super(message)
    this.name = 'GmailApiError'
    this.status = status
    this.reason = reason
    this.detail = detail
  }
}

const SYSTEM_LABEL_IDS = new Set(['INBOX', 'SPAM', 'TRASH', 'UNREAD', 'STARRED', 'IMPORTANT', 'SENT', 'DRAFT'])
const FORBIDDEN_FILE_LABELS = new Set(['UNREAD', 'SPAM', 'TRASH'])
const MAX_LIST_MESSAGES = 100
const MAX_SEARCH_LIMIT = 500
const HEADER_DECODE = new Set(['subject', 'from', 'to', 'reply-to', 'cc'])

const isoTime = (date) => new Date(date).toISOString().replace(/\.\d{3}Z$/, 'Z')

function toDate(value) {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? new Date() : value
  const d = value === undefined || value === null ? new Date() : new Date(value)
  return Number.isNaN(d.getTime()) ? new Date() : d
}

/** Decodes RFC 2047 encoded words (=?UTF-8?B?...?= / =?UTF-8?Q?...?=) in a header value. */
function decodeHeaderWords(value) {
  let s = String(value ?? '')
  if (!s.includes('=?')) return s
  // Adjacent encoded words are joined without the whitespace between them (RFC 2047 section 6.2).
  s = s.replace(/(=\?[^?\s]+\?[bBqQ]\?[^?\s]*\?=)\s+(?==\?[^?\s]+\?[bBqQ]\?[^?\s]*\?=)/g, '$1')
  return s.replace(/=\?([^?\s]+)\?([bBqQ])\?([^?\s]*)\?=/g, (match, charset, encoding, data) => {
    try {
      let buf
      if (encoding.toUpperCase() === 'B') {
        buf = Buffer.from(data, 'base64')
      } else {
        const bytes = []
        const q = data.replace(/_/g, ' ')
        for (let i = 0; i < q.length; i++) {
          if (q[i] === '=' && /^[0-9a-fA-F]{2}$/.test(q.slice(i + 1, i + 3))) {
            bytes.push(parseInt(q.slice(i + 1, i + 3), 16))
            i += 2
          } else {
            bytes.push(q.charCodeAt(i) & 0xff)
          }
        }
        buf = Buffer.from(bytes)
      }
      return new TextDecoder(charset).decode(buf)
    } catch { return match }
  })
}

/** Decodes the display headers of a Gmail message before the shared provider.mjs helpers read them. */
function prepareMessage(message) {
  const payload = message?.payload
  if (!payload || !Array.isArray(payload.headers)) return message
  if (!payload.headers.some((h) => HEADER_DECODE.has(String(h?.name ?? '').toLowerCase()))) return message
  return {
    ...message,
    payload: {
      ...payload,
      headers: payload.headers.map((h) => (HEADER_DECODE.has(String(h?.name ?? '').toLowerCase()) ? { ...h, value: decodeHeaderWords(h?.value ?? '') } : h)),
    },
  }
}

function labelType(label) {
  if (label?.type === 'system' || label?.type === 'user') return label.type
  const id = String(label?.id ?? '')
  return SYSTEM_LABEL_IDS.has(id) || id.startsWith('CATEGORY_') ? 'system' : 'user'
}

function maxHistoryId(a, b) {
  const aa = a === null || a === undefined || a === '' ? null : String(a)
  const bb = b === null || b === undefined || b === '' ? null : String(b)
  if (aa === null) return bb
  if (bb === null) return aa
  try { return BigInt(aa) >= BigInt(bb) ? aa : bb } catch { return aa >= bb ? aa : bb }
}

/** The Gmail search date for the start of the campaign (or `since`), inclusive of its day. */
function backfillQuery(since = null) {
  let from = new Date(`${CAMPAIGN_START}T00:00:00Z`)
  if (since) {
    const s = String(since)
    const parsed = /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(`${s}T00:00:00Z`) : new Date(s)
    if (!Number.isNaN(parsed.getTime())) from = parsed
  }
  const dayBefore = new Date(from.getTime() - 86400000).toISOString().slice(0, 10).replace(/-/g, '/')
  return `after:${dayBefore}`
}

function isHistoryExpired(err) {
  if (!(err instanceof GmailApiError)) return false
  if (err.status === 404) return true
  return err.status === 400 && /history|startHistoryId|notFound/i.test(`${err.reason ?? ''} ${err.detail ?? ''}`)
}

function isEmailAddress(value) {
  return typeof value === 'string' && /^[^\s@,<>]+@[^\s@,<>]+$/.test(value) && !/[\r\n]/.test(value)
}

function encodeHeader(value, field) {
  const s = String(value ?? '')
  if (/[\r\n]/.test(s)) throw new Error(`gmail: the ${field} cannot contain a line break`)
  if (/^[\x20-\x7E]*$/.test(s)) return s
  return `=?UTF-8?B?${Buffer.from(s, 'utf8').toString('base64')}?=`
}

const wrapped = (buf) => buf.toString('base64').replace(/(.{76})/g, '$1\r\n')

/** One file as a part of the email. The plain name is for old mail programs; the encoded one keeps accents. */
function filePart({ name, type, content }) {
  const whole = String(name), plain = whole.normalize('NFKD').replace(/[^\x20-\x7e]/g, '').replace(/["\\\r\n]/g, '').trim() || 'file'
  const encoded = encodeURIComponent(whole).replace(/['()*!]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)
  if (!/^[a-z0-9.+-]+\/[a-z0-9.+-]+$/i.test(type)) throw new Error('gmail: a file needs a type')
  return [
    `Content-Type: ${type}; name="${plain}"`,
    'Content-Transfer-Encoding: base64',
    `Content-Disposition: attachment; filename="${plain}"${plain === whole ? '' : `; filename*=UTF-8''${encoded}`}`,
    '',
    wrapped(content),
  ]
}

function buildRaw(input) { return buildMime(input).toString('base64url') }

function buildMime({ from, to, cc = '', subject, text, inReplyTo = null, references = null, attachments = [] }) {
  const words = ['Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', wrapped(Buffer.from(String(text ?? ''), 'utf8'))]
  const edge = `haxjobs-${randomBytes(18).toString('hex')}`
  const lines = [
    `From: ${from}`,
    `To: ${to}`,
    ...(cc ? [`Cc: ${cc}`] : []),
    `Subject: ${encodeHeader(subject, 'subject')}`,
    ...(inReplyTo ? [`In-Reply-To: ${encodeHeader(inReplyTo, 'In-Reply-To')}`] : []),
    ...(references ? [`References: ${encodeHeader(references, 'References')}`] : []),
    'MIME-Version: 1.0',
    ...(attachments.length
      ? [`Content-Type: multipart/mixed; boundary="${edge}"`, '', `--${edge}`, ...words, ...attachments.flatMap((f) => [`--${edge}`, ...filePart(f)]), `--${edge}--`, '']
      : words),
  ]
  return Buffer.from(lines.join('\r\n'), 'utf8')
}

/** `Ada Example <ada@example.test>`, so the email shows the person's name as it would from Gmail itself. */
function fromHeader(name, address) {
  const text = String(name ?? '').replace(/[\u0000-\u001f\u007f"\\<>]/g, ' ').replace(/\s+/g, ' ').trim()
  return !text ? address : /^[\x20-\x7E]*$/.test(text) ? `"${text}" <${address}>` : `${encodeHeader(text, 'name')} <${address}>`
}

function parseRecipients(value) {
  const list = Array.isArray(value) ? value : (typeof value === 'string' ? value.split(',') : null)
  if (!list || !list.length) throw new Error('gmail: a message needs at least one recipient address')
  const out = []
  for (const item of list) {
    if (typeof item !== 'string') throw new Error('gmail: a recipient must be an email address')
    const address = item.trim()
    if (!isEmailAddress(address)) throw new Error('gmail: the recipient is not a valid email address')
    out.push(address)
  }
  return out
}

function idList(value, field) {
  if (value === undefined || value === null) return []
  if (!Array.isArray(value)) throw new Error(`gmail: ${field} must be a list of label ids`)
  return value.map((id) => {
    if (typeof id !== 'string' || !id.trim()) throw new Error(`gmail: ${field} must hold label ids`)
    return id.trim()
  })
}

/**
 * Builds a Gmail provider for one account. Accepts both call shapes:
 *   createGmailProvider(account, { mailDir, root, options })
 *   createGmailProvider(root, account, options)
 * `options` may carry fetchImpl (tests), secretsDir (tests), mailDir.
 */
export function createGmailProvider(first, second = {}, third = {}) {
  let root = null
  let account = null
  let options = {}
  if (typeof first === 'string') {
    root = first
    account = second
    options = { ...(third && typeof third === 'object' ? third : {}) }
  } else {
    account = first
    const ctx = second && typeof second === 'object' ? second : {}
    options = { ...(ctx.options && typeof ctx.options === 'object' ? ctx.options : {}) }
    root = ctx.root ?? options.root ?? null
    if (ctx.mailDir !== undefined) options.mailDir = ctx.mailDir
    if (ctx.secretsDir !== undefined) options.secretsDir = ctx.secretsDir
    if (ctx.fetchImpl !== undefined) options.fetchImpl = ctx.fetchImpl
  }
  if (!account || typeof account !== 'object') throw new Error('gmail: createGmailProvider needs an account')
  const label = typeof account.label === 'string' ? account.label : ''
  if (!label) throw new Error('gmail: the account needs a label')
  const ownAddress = typeof account.user === 'string' ? account.user.trim().toLowerCase() : ''
  const mailDir = options.mailDir ?? (root ? paths(root).mail : null)
  if (!mailDir) throw new Error('gmail: createGmailProvider needs root or mailDir')

  const fetchImpl = typeof options.fetchImpl === 'function' ? options.fetchImpl : null
  const doFetch = (...args) => {
    if (fetchImpl) return fetchImpl(...args)
    if (typeof globalThis.fetch === 'function') return globalThis.fetch(...args)
    throw new GmailApiError('gmail: no HTTP client is available', { status: 0, reason: 'network' })
  }
  const sleep = typeof options.sleep === 'function' ? options.sleep : (ms) => new Promise((resolve) => setTimeout(resolve, ms))
  const rateLimitWaitMs = Number.isFinite(Number(options.rateLimitWaitMs)) && Number(options.rateLimitWaitMs) >= 0 ? Number(options.rateLimitWaitMs) : 60000
  const rateLimitRetries = Number.isInteger(Number(options.rateLimitRetries)) && Number(options.rateLimitRetries) >= 0 ? Number(options.rateLimitRetries) : 4

  async function accessToken() {
    if (!root) throw new Error('gmail: the Gmail provider needs root to reach the token store')
    return getAccessToken(root, label, {
      fetchImpl,
      ...(options.secretsDir ? { secretsDir: options.secretsDir } : {}),
    })
  }

  async function request(token, method, path, { query = null, body = undefined, upload = null } = {}) {
    const url = new URL(`${upload ? GMAIL_UPLOAD_BASE : GMAIL_API_BASE}${path}`)
    if (query) {
      for (const [key, value] of Object.entries(query)) {
        if (value === undefined || value === null || value === '') continue
        if (Array.isArray(value)) for (const v of value) url.searchParams.append(key, String(v))
        else url.searchParams.set(key, String(value))
      }
    }
    const headers = { Authorization: `Bearer ${token}`, Accept: 'application/json' }
    const init = { method, headers }
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json'
      init.body = JSON.stringify(body)
    }
    if (upload) { headers['Content-Type'] = upload.type; init.body = upload.body }
    let attempt = 0
    for (;;) {
      let res
      try {
        res = await doFetch(url.toString(), init)
      } catch {
        throw new GmailApiError(`gmail: could not reach the Gmail API (${method})`, { status: 0, reason: 'network' })
      }
      const status = typeof res?.status === 'number' ? res.status : 0
      const ok = typeof res?.ok === 'boolean' ? res.ok : status >= 200 && status < 300
      let data = null
      let text = ''
      try { text = typeof res?.text === 'function' ? await res.text() : '' } catch { text = '' }
      if (text) { try { data = JSON.parse(text) } catch { data = null } }
      if (ok) return data ?? {}
      const apiError = data && typeof data === 'object' && data.error && typeof data.error === 'object' ? data.error : null
      const nestedReason = Array.isArray(apiError?.errors) && typeof apiError.errors[0]?.reason === 'string' ? apiError.errors[0].reason : null
      const detailReasons = Array.isArray(apiError?.details) ? apiError.details.map((d) => d?.reason).filter((x) => typeof x === 'string') : []
      const detail = typeof apiError?.message === 'string' ? apiError.message : ''
      const rateLimited = status === 429 || nestedReason === 'rateLimitExceeded' || detailReasons.includes('RATE_LIMIT_EXCEEDED') || /quota exceeded|rate limit/i.test(detail)
      const reason = rateLimited
        ? 'rateLimitExceeded'
        : typeof apiError?.status === 'string' && apiError.status
          ? apiError.status
          : nestedReason
      if (rateLimited && method === 'GET' && attempt < rateLimitRetries) {
        attempt += 1
        await sleep(rateLimitWaitMs)
        continue
      }
      if (rateLimited) {
        throw new GmailApiError(`gmail: Gmail rate limit reached (HTTP ${status}); wait a minute and try again`, { status, reason, detail })
      }
      throw new GmailApiError(`gmail: the Gmail API refused the request (HTTP ${status}${reason ? `, ${reason}` : ''})`, { status, reason, detail })
    }
  }

  async function historyMessageIds(token, startHistoryId) {
    const ids = []
    const seen = new Set()
    let pageToken = null
    let latest = null
    for (;;) {
      const data = await request(token, 'GET', '/history', {
        query: {
          startHistoryId,
          historyTypes: 'messageAdded',
          labelId: 'INBOX',
          maxResults: MAX_LIST_MESSAGES,
          ...(pageToken ? { pageToken } : {}),
        },
      })
      for (const entry of Array.isArray(data.history) ? data.history : []) {
        for (const added of Array.isArray(entry?.messagesAdded) ? entry.messagesAdded : []) {
          const id = added?.message?.id
          if (typeof id === 'string' && id && !seen.has(id)) { seen.add(id); ids.push(id) }
        }
        if (entry?.id !== undefined && entry?.id !== null) latest = maxHistoryId(latest, entry.id)
      }
      if (data.historyId !== undefined && data.historyId !== null) latest = maxHistoryId(latest, data.historyId)
      pageToken = typeof data.nextPageToken === 'string' && data.nextPageToken ? data.nextPageToken : null
      if (!pageToken) break
    }
    return { ids, historyId: latest }
  }

  async function backfillMessageIds(token, { since = null } = {}) {
    const q = backfillQuery(since)
    const ids = []
    const seen = new Set()
    let pageToken = null
    for (;;) {
      const data = await request(token, 'GET', '/messages', {
        query: {
          labelIds: 'INBOX',
          q,
          maxResults: MAX_LIST_MESSAGES,
          ...(pageToken ? { pageToken } : {}),
        },
      })
      for (const message of Array.isArray(data.messages) ? data.messages : []) {
        const id = message?.id
        if (typeof id === 'string' && id && !seen.has(id)) { seen.add(id); ids.push(id) }
      }
      pageToken = typeof data.nextPageToken === 'string' && data.nextPageToken ? data.nextPageToken : null
      if (!pageToken) break
    }
    return ids
  }

  /**
   * Reads new mail only. Initial read (or `since`) backfills INBOX from CAMPAIGN_START with messages.list; later
   * reads use history.list from the saved historyId. An expired historyId falls back to the backfill and the store's
   * writeRecord keeps each message once. Only GET requests are made; a dry run counts and writes nothing.
   */
  async function listNew({ since = null, dryRun = false, now = new Date() } = {}) {
    const token = await accessToken()
    const nowDate = toDate(now)
    const cursor = readCursor(mailDir, label) ?? {}
    const previousHistory = cursor.gmail?.history_id !== undefined && cursor.gmail?.history_id !== null
      ? String(cursor.gmail.history_id)
      : null
    const fresh = Boolean(since) || !previousHistory || !/^\d+$/.test(previousHistory)

    // The profile snapshot is taken before any list: mail arriving while the backfill pages is picked up next run.
    const profile = await request(token, 'GET', '/profile')
    const profileHistory = profile?.historyId !== undefined && profile?.historyId !== null ? String(profile.historyId) : null

    let mode = fresh ? 'backfill' : 'history'
    let messageIds = []
    let nextHistoryId = previousHistory
    if (mode === 'history') {
      try {
        const result = await historyMessageIds(token, previousHistory)
        messageIds = result.ids
        nextHistoryId = maxHistoryId(previousHistory, result.historyId)
      } catch (err) {
        if (!isHistoryExpired(err)) throw err
        mode = 'backfill'
      }
    }
    if (mode === 'backfill') {
      messageIds = await backfillMessageIds(token, { since })
      nextHistoryId = profileHistory ?? previousHistory
    }

    let fetched = 0
    let newRecords = 0
    let alreadyKept = 0
    let maxSeen = null
    // A Gmail list can be large and a first backfill can run out of the per-minute quota part way. Records already
    // kept are not fetched again, so the next run (or the retry above) resumes from the remaining messages.
    const known = new Set()
    try {
      for (const kept of listRecords(mailDir, label)) {
        if (kept?.gmail_id) known.add(String(kept.gmail_id))
      }
    } catch { /* a missing mail folder simply means nothing is known yet */ }
    for (const id of messageIds) {
      fetched++
      if (known.has(String(id))) { alreadyKept++; continue }
      let message
      try {
        message = await request(token, 'GET', `/messages/${encodeURIComponent(id)}`, { query: { format: 'full' } })
      } catch (err) {
        // A message added then deleted between the list and this GET is simply gone; read the rest.
        if (err instanceof GmailApiError && err.status === 404) { fetched--; continue }
        throw err
      }
      const record = gmailMessageToRecord(prepareMessage(message), { account, mailbox: 'INBOX', now: nowDate })
      if (record.gmail_id) known.add(String(record.gmail_id))
      if (!dryRun) {
        if (writeRecord(mailDir, record)) newRecords++
        else alreadyKept++
      }
      if (message?.historyId !== undefined && message?.historyId !== null) maxSeen = maxHistoryId(maxSeen, message.historyId)
    }
    if (mode === 'history') nextHistoryId = maxHistoryId(nextHistoryId, maxSeen)
    else nextHistoryId = nextHistoryId ?? maxSeen
    const nextHistory = nextHistoryId !== null && nextHistoryId !== undefined && /^\d+$/.test(String(nextHistoryId)) ? String(nextHistoryId) : null

    if (!dryRun) {
      writeCursor(mailDir, label, {
        ...cursor,
        gmail: { ...(cursor.gmail && typeof cursor.gmail === 'object' ? cursor.gmail : {}), history_id: nextHistory },
        synced_at: isoTime(nowDate),
      })
    }
    return {
      account: label,
      provider: 'gmail',
      fetched,
      new_records: newRecords,
      already_kept: alreadyKept,
      dry_run: dryRun,
      mailboxes: [{
        mailbox: 'INBOX',
        messages: fetched,
        // Gmail is read with GET requests only; no unread count is fetched or changed, so the read-only claim is null
        // (shown by the CLI as "read-only: Gmail state unchanged") rather than a measured before/after count.
        unseen_before: null,
        unseen_after: null,
        unread_unchanged: null,
        from_scratch: mode === 'backfill',
        history_id: nextHistory,
      }],
    }
  }

  /**
   * Thread search, as Claude's search_threads: users.threads.list with Gmail's query syntax, then each thread's
   * metadata (GET only). Returns the summaries, the token for the next page and Gmail's estimate of the total.
   */
  async function search({ q = '', max = 20, page_token: startToken = null } = {}) {
    const token = await accessToken()
    const text = typeof q === 'string' ? q.trim() : ''
    const wanted = Number.isFinite(Number(max)) ? Math.max(1, Math.min(Math.trunc(Number(max)), MAX_SEARCH_LIMIT)) : 20
    const threads = []
    let pageToken = typeof startToken === 'string' && startToken.trim() ? startToken.trim() : null
    let estimate = null
    while (threads.length < wanted) {
      const data = await request(token, 'GET', '/threads', {
        query: {
          ...(text ? { q: text } : {}),
          maxResults: Math.min(MAX_LIST_MESSAGES, wanted - threads.length),
          ...(pageToken ? { pageToken } : {}),
        },
      })
      if (estimate === null && Number.isFinite(Number(data.resultSizeEstimate))) estimate = Number(data.resultSizeEstimate)
      for (const thread of Array.isArray(data.threads) ? data.threads : []) {
        if (thread && typeof thread.id === 'string' && thread.id) threads.push(thread)
        if (threads.length >= wanted) break
      }
      pageToken = typeof data.nextPageToken === 'string' && data.nextPageToken ? data.nextPageToken : null
      if (!pageToken) break
    }
    const out = []
    for (const thread of threads) {
      const data = await request(token, 'GET', `/threads/${encodeURIComponent(thread.id)}`, {
        query: { format: 'metadata', metadataHeaders: ['Subject', 'From', 'To', 'Cc', 'Date'] },
      })
      const messages = (Array.isArray(data.messages) ? data.messages : []).map(prepareMessage)
      out.push(gmailThreadSummary(thread.id, messages, { account }))
    }
    return { threads: out, next_page_token: pageToken, result_count_estimate: estimate }
  }

  /** Gmail's resource format for a view format: metadata reads headers only, which costs less and fetches no body. */
  const apiFormat = (format) => (format === 'metadata' ? 'metadata' : 'full')

  async function getThread(threadId, { format = 'plain' } = {}) {
    if (typeof threadId !== 'string' || !threadId.trim()) throw new Error('gmail: getThread needs a thread id')
    const fmt = messageFormat(format)
    const token = await accessToken()
    const data = await request(token, 'GET', `/threads/${encodeURIComponent(threadId.trim())}`, { query: { format: apiFormat(fmt) } })
    const messages = (Array.isArray(data.messages) ? data.messages : []).map((m) => gmailMessageView(prepareMessage(m), { account, format: fmt }))
    const subject = messages.find((m) => typeof m.subject === 'string' && m.subject)?.subject ?? ''
    const id = data.id ?? threadId.trim()
    return { id, subject, view_url: gmailViewUrl(id, { user: account.user }), messages }
  }

  async function getMessage(messageId, { format = 'plain' } = {}) {
    if (typeof messageId !== 'string' || !messageId.trim()) throw new Error('gmail: getMessage needs a message id')
    const fmt = messageFormat(format)
    const token = await accessToken()
    const data = await request(token, 'GET', `/messages/${encodeURIComponent(messageId.trim())}`, { query: { format: apiFormat(fmt) } })
    return gmailMessageView(prepareMessage(data), { account, format: fmt })
  }

  /**
   * One attachment's bytes, chosen as Claude's download_gmail_attachment chooses: by filename (and index), or by id.
   * The message is read first so the attachment's current id, name and type come from Gmail, not from an old read.
   */
  async function getAttachment({ message_id: messageId, attachment_id: attachmentId = null, filename = null, index = null } = {}) {
    if (typeof messageId !== 'string' || !messageId.trim()) throw new Error('gmail: getAttachment needs message_id')
    const hasId = typeof attachmentId === 'string' && attachmentId.trim()
    const hasName = typeof filename === 'string' && filename.trim()
    const hasIndex = index !== null && index !== undefined && index !== ''
    if (!hasId && !hasName && !hasIndex) throw new Error('gmail: getAttachment needs attachment_id, filename or index')
    const id = messageId.trim()
    const token = await accessToken()
    const message = await request(token, 'GET', `/messages/${encodeURIComponent(id)}`, { query: { format: 'full' } })
    const part = pickAttachment(prepareMessage(message), { attachment_id: hasId ? attachmentId.trim() : null, filename, index })
    const data = await request(token, 'GET', `/messages/${encodeURIComponent(id)}/attachments/${encodeURIComponent(part.id)}`)
    if (!data || typeof data.data !== 'string') throw new GmailApiError('gmail: Gmail returned no attachment data', { status: 0 })
    return {
      message_id: id,
      attachment_id: part.id,
      filename: part.filename,
      mime_type: part.mime_type,
      size: Number(data.size ?? part.size ?? 0),
      data_base64url: data.data,
    }
  }

  async function listLabels() {
    const token = await accessToken()
    const data = await request(token, 'GET', '/labels')
    return (Array.isArray(data.labels) ? data.labels : []).filter((l) => l && typeof l === 'object').map((l) => ({ ...l, type: labelType(l) }))
  }

  async function createLabel({ name } = {}) {
    const labelName = typeof name === 'string' ? name.trim() : ''
    if (!labelName) throw new Error('gmail: createLabel needs a label name')
    if (/[\r\n]/.test(labelName)) throw new Error('gmail: a label name cannot contain a line break')
    const token = await accessToken()
    const data = await request(token, 'POST', '/labels', { body: { name: labelName } })
    if (!data || typeof data.id !== 'string' || !data.id) throw new GmailApiError('gmail: Gmail returned no label id for the new label', { status: 0 })
    return { id: data.id, name: typeof data.name === 'string' && data.name ? data.name : labelName, type: data.type === 'system' ? 'system' : 'user' }
  }

  async function file({ thread_id: threadId = null, message_id: messageId = null, add_label_ids: addLabelIds = [], remove_label_ids: removeLabelIds = [] } = {}) {
    const add = idList(addLabelIds, 'add_label_ids')
    const remove = idList(removeLabelIds, 'remove_label_ids')
    for (const id of [...add, ...remove]) {
      if (FORBIDDEN_FILE_LABELS.has(id)) {
        throw new Error('gmail: mail_file will not add or remove UNREAD, SPAM or TRASH; HaxJobs never marks mail read, spams or deletes')
      }
    }
    const hasThread = typeof threadId === 'string' && threadId.trim() !== ''
    const hasMessage = typeof messageId === 'string' && messageId.trim() !== ''
    if (hasThread === hasMessage) throw new Error('gmail: mail_file needs exactly one of thread_id or message_id')
    if (!add.length && !remove.length) throw new Error('gmail: mail_file needs at least one label to add or remove')
    const token = await accessToken()
    const path = hasMessage
      ? `/messages/${encodeURIComponent(messageId.trim())}/modify`
      : `/threads/${encodeURIComponent(threadId.trim())}/modify`
    const data = await request(token, 'POST', path, { body: { addLabelIds: add, removeLabelIds: remove } })
    if (hasMessage) {
      return {
        thread_id: typeof data?.threadId === 'string' ? data.threadId : null,
        message_id: typeof data?.id === 'string' ? data.id : messageId.trim(),
        added: add,
        removed: remove,
      }
    }
    return {
      thread_id: typeof data?.id === 'string' ? data.id : threadId.trim(),
      message_id: null,
      added: add,
      removed: remove,
    }
  }

  /** Writes one message out: the headers that keep a reply on its thread, and the words. Drafts and sends share it. */
  async function written({ thread_id: threadId = null, reply_to_message_id: replyTo = null, to = null, cc = null, subject = '', body = '', from_name: fromName = '', attachments = [] } = {}) {
    if (!isEmailAddress(ownAddress)) throw new Error('gmail: the account has no valid signed-in address')
    if (subject !== undefined && subject !== null && typeof subject !== 'string') throw new Error('gmail: the draft subject must be text')
    if (body !== undefined && body !== null && typeof body !== 'string') throw new Error('gmail: the draft body must be text')
    if (threadId !== undefined && threadId !== null && (typeof threadId !== 'string' || !threadId.trim())) throw new Error('gmail: a draft thread id must be text')
    if (replyTo !== undefined && replyTo !== null && (typeof replyTo !== 'string' || !replyTo.trim())) throw new Error('gmail: reply_to_message_id must be text')
    const hasTo = to !== null && to !== undefined && !(typeof to === 'string' && !to.trim()) && !(Array.isArray(to) && !to.length)
    if (!hasTo && !replyTo) parseRecipients(to)
    let recipients = hasTo ? parseRecipients(to) : []
    const ccList = cc === null || cc === undefined || (typeof cc === 'string' && !cc.trim()) || (Array.isArray(cc) && !cc.length) ? [] : parseRecipients(cc)
    let tid = typeof threadId === 'string' && threadId.trim() ? threadId.trim() : null
    let subjectText = subject ?? ''
    let inReplyTo = null, references = null
    const token = await accessToken()
    if (replyTo) {
      const original = await request(token, 'GET', `/messages/${encodeURIComponent(replyTo.trim())}`, {
        query: { format: 'metadata', metadataHeaders: ['Subject', 'From', 'Reply-To', 'Message-ID', 'References'] },
      })
      const headers = headerMap(original?.payload?.headers)
      if (tid && original?.threadId && tid !== original.threadId) throw new Error('gmail: thread_id and reply_to_message_id name different threads')
      tid = typeof original?.threadId === 'string' ? original.threadId : tid
      inReplyTo = headers['message-id'] || null
      references = [headers.references, inReplyTo].filter(Boolean).join(' ').trim() || null
      if (!subjectText.trim()) {
        const s0 = headers.subject ?? ''
        subjectText = /^re:/i.test(s0.trim()) ? s0 : `Re: ${s0}`.trim()
      }
      if (!recipients.length) {
        const back = parseAddressList(headers['reply-to'] ?? '')[0]?.address || parseAddressList(headers.from ?? '')[0]?.address
        recipients = parseRecipients(back ?? '')
      }
    }
    const mime = buildMime({ from: fromHeader(fromName, ownAddress), to: recipients.join(', '), cc: ccList.join(', '), subject: subjectText, text: body ?? '', inReplyTo, references, attachments })
    return { token, mime, message: { ...(attachments.length ? {} : { raw: mime.toString('base64url') }), ...(tid ? { threadId: tid } : {}) }, tid, recipients, ccList, subjectText }
  }

  /**
   * A draft for the person to read and send from Gmail; never sent here. With `reply_to_message_id`, as Claude's
   * create_draft, it is a reply: the original is read (headers only) for its thread, Message-ID, References and
   * subject, and the reply goes to its Reply-To, else its sender, unless `to` is given.
   */
  async function createDraft(input = {}) {
    const { token, message: draft, tid, recipients, ccList, subjectText } = await written(input)
    const data = await request(token, 'POST', '/drafts', { body: { message: draft } })
    const message = data?.message && typeof data.message === 'object' ? data.message : {}
    return {
      id: typeof data?.id === 'string' ? data.id : null,
      thread_id: typeof message.threadId === 'string' ? message.threadId : tid,
      message_id: typeof message.id === 'string' ? message.id : null,
      to: recipients.join(', '),
      ...(ccList.length ? { cc: ccList.join(', ') } : {}),
      subject: subjectText,
    }
  }

  /** Sends one email the person has just pressed Send on (hj/lib/outbox.mjs is the only caller). Never retried here. */
  async function send(input = {}) {
    const { token, mime, message, recipients, ccList, subjectText } = await written(input)
    let data
    if (input.attachments?.length) {
      const edge = `haxjobs-${randomBytes(18).toString('hex')}`
      const body = Buffer.concat([
        Buffer.from(`--${edge}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(message)}\r\n--${edge}\r\nContent-Type: message/rfc822\r\n\r\n`),
        mime, Buffer.from(`\r\n--${edge}--\r\n`),
      ])
      data = await request(token, 'POST', '/messages/send', { query: { uploadType: 'multipart' }, upload: { type: `multipart/related; boundary=${edge}`, body } })
    } else data = await request(token, 'POST', '/messages/send', { body: message })
    if (!data || typeof data.id !== 'string' || !data.id) throw new GmailApiError('gmail: Gmail returned no message id for the email', { status: 0 })
    return { id: data.id, thread_id: data.threadId ?? null, to: recipients.join(', '), ...(ccList.length ? { cc: ccList.join(', ') } : {}), subject: subjectText, view_url: gmailViewUrl(data.threadId ?? null, { user: ownAddress, messageId: data.id }) }
  }

  /** Sends one fixed plain-text notification to the account's own signed-in address and nowhere else. */
  async function sendFixed({ to, subject, text } = {}) {
    if (!isEmailAddress(ownAddress)) throw new Error('gmail: the account has no valid signed-in address')
    const target = typeof to === 'string' ? to.trim() : ''
    if (!target || /[\r\n<>]/.test(target) || target.toLowerCase() !== ownAddress) {
      throw new Error('gmail: sendFixed refuses this recipient; HaxJobs only sends to the account\'s own signed-in address')
    }
    if (typeof subject !== 'string' || typeof text !== 'string') throw new Error('gmail: sendFixed needs subject and text strings')
    const raw = buildRaw({ from: ownAddress, to: ownAddress, subject, text })
    const token = await accessToken()
    const data = await request(token, 'POST', '/messages/send', { body: { raw } })
    if (!data || typeof data.id !== 'string' || !data.id) throw new GmailApiError('gmail: Gmail returned no message id for the notification', { status: 0 })
    return {
      id: data.id,
      thread_id: typeof data.threadId === 'string' ? data.threadId : null,
      message_id: data.id,
      to: ownAddress,
      subject,
    }
  }

  return {
    name: 'gmail',
    account,
    listNew,
    search,
    getThread,
    getMessage,
    getAttachment,
    listLabels,
    createLabel,
    file,
    createDraft,
    send,
    sendFixed,
  }
}

export default createGmailProvider

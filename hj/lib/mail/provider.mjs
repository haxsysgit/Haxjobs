// Plan 011.5 M0: the provider interface behind the mail read/write tools, plus the shared conversions from Gmail
// API v1 resources to mail records and message views.
//
// One provider per account: `imap` (Plan 011's read-only IMAP fetch), `stub` (recorded fixtures, in memory) and
// `gmail` (M1: Google OAuth and the Gmail REST API). Tools and `mailSync`/`mailLive` speak only this interface, so
// recognise, match and the timeline do not change with the way mail gets in.
//
// Provider methods (all async), see the contract in task-1:
//   listNew({ since, dryRun, now }) -> { account, provider, fetched, new_records, already_kept, dry_run, mailboxes }
//   search({ q, max, page_token })  -> { threads: [threadSummary], next_page_token, result_count_estimate }
//   getThread(threadId, { format }) -> { id, subject, view_url, messages: [messageView] }
//   getMessage(messageId, { format }) -> messageView   (format: plain | metadata | full)
//   getAttachment({ message_id, attachment_id | filename | index }) -> { message_id, attachment_id, filename, mime_type, size, data_base64url }
//   listLabels()                    -> [{ id, name, type, ... }]
//   createLabel({ name })           -> label            (mutation)
//   file({ thread_id, message_id, add_label_ids, remove_label_ids }) -> { thread_id, message_id, added, removed } (mutation)
//   createDraft({ thread_id, reply_to_message_id, to, cc, subject, body }) -> { id, thread_id, message_id, to, cc, subject } (mutation)
//   sendFixed({ to, subject, text }) -> { id, thread_id, message_id, to, subject } (mutation; to must be account.user)
//
// The read path never imports notify.mjs; `sendFixed` exists on the provider only for that separate module.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { paths } from '../root.mjs'
import { loadAccounts, hasSecret, recordId } from './store.mjs'

/** The provider does not support this method for this account (for example IMAP search or filing). */
export class MailUnsupported extends Error {}

const TEXT_LIMIT = 20000
const LINK_LIMIT = 50
const SNIPPET_LIMIT = 200

/** Gmail body data is URL-safe base64; decode it as UTF-8 text. */
export function decodeBase64Url(data) {
  if (typeof data !== 'string' || !data) return ''
  try { return Buffer.from(data, 'base64url').toString('utf8') } catch { return '' }
}

export function stripHtml(html) {
  return (html ?? '').replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<br\s*\/?>|<\/p>|<\/div>|<\/tr>|<\/li>/gi, '\n').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"')
    .replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n\n').trim()
}

export function extractLinks(html, text) {
  const found = new Set()
  for (const m of (html ?? '').matchAll(/href\s*=\s*["']([^"']+)["']/gi)) if (/^https?:/i.test(m[1])) found.add(m[1])
  for (const m of (text ?? '').matchAll(/https?:\/\/[^\s<>()[\]"']+/gi)) found.add(m[0].replace(/[.,;:]+$/, ''))
  return [...found].slice(0, LINK_LIMIT)
}

/** Lower-cased header map from a Gmail payload.headers list (first value wins). */
export function headerMap(headers) {
  const out = {}
  for (const h of headers ?? []) {
    const name = String(h?.name ?? '').trim().toLowerCase()
    if (name && !(name in out)) out[name] = String(h?.value ?? '')
  }
  return out
}

/** Splits an address header on commas outside quotes and angle brackets. */
function splitAddresses(value) {
  const parts = []
  let cur = '', quote = false, angle = false
  for (const ch of String(value ?? '')) {
    if (ch === '"') quote = !quote
    else if (ch === '<' && !quote) angle = true
    else if (ch === '>' && !quote) angle = false
    if (ch === ',' && !quote && !angle) { parts.push(cur); cur = '' } else cur += ch
  }
  if (cur.trim()) parts.push(cur)
  return parts
}

/** Parses a header like `"Name" <a@b>, c@d` into [{ name, address }] with lower-cased addresses. */
export function parseAddressList(value) {
  const out = []
  for (const part of splitAddresses(value)) {
    let text = part.trim()
    if (!text) continue
    const m = text.match(/^(.*?)<([^>]*)>\s*$/)
    let name = '', address = text
    if (m) {
      name = m[1].trim().replace(/^"(.*)"$/, '$1').replace(/\\"/g, '"').trim()
      address = m[2].trim()
    } else {
      address = address.replace(/^<|>$/g, '').trim()
    }
    if (!address.includes('@')) continue
    out.push({ name, address: address.toLowerCase() })
  }
  return out
}

export const domainOf = (address) => (String(address ?? '').split('@')[1] ?? '').toLowerCase()

export const formatAddress = (a) => (!a ? '' : a.name ? `${a.name} <${a.address}>` : a.address ?? '')

/** Walks a Gmail payload tree, calling `visit(part, path)` on every part (the root included). */
function walkParts(part, visit, path = []) {
  if (!part || typeof part !== 'object') return
  visit(part, path)
  for (const child of part.parts ?? []) walkParts(child, visit, [...path, part])
}

/** The text of a Gmail message: text/plain parts first, else HTML stripped; attachments are skipped. */
export function gmailBody(message) {
  const texts = [], htmls = []
  walkParts(message?.payload, (part) => {
    if (part.filename || part.body?.attachmentId) return
    const mime = String(part.mimeType ?? '').toLowerCase()
    const data = part.body?.data
    if (!data) return
    if (mime === 'text/plain') texts.push(decodeBase64Url(data))
    else if (mime === 'text/html') htmls.push(decodeBase64Url(data))
  })
  const plain = texts.join('\n').trim()
  const html = htmls.join('\n')
  return { text: plain || stripHtml(html), html }
}

/** The attachment descriptors of a Gmail message: [{ id, filename, mime_type, size }]. */
export function gmailAttachments(message) {
  const out = []
  walkParts(message?.payload, (part) => {
    const attachmentId = part.body?.attachmentId
    if (!attachmentId && !part.filename) return
    const filename = part.filename || (attachmentId ? `attachment-${attachmentId}` : '')
    if (!filename) return
    out.push({ id: attachmentId ?? null, filename, mime_type: part.mimeType ?? 'application/octet-stream', size: Number(part.body?.size ?? 0) })
  })
  return out
}

/** The attachment part (with its metadata) matching one attachment id inside a message, or null. */
export function findAttachmentPart(message, attachmentId) {
  let found = null
  walkParts(message?.payload, (part) => {
    if (found) return
    if (part.body?.attachmentId === attachmentId) {
      found = { id: attachmentId, filename: part.filename || `attachment-${attachmentId}`, mime_type: part.mimeType ?? 'application/octet-stream', size: Number(part.body?.size ?? 0) }
    }
  })
  return found
}

/**
 * Picks one attachment of a Gmail message, the way Claude's download_gmail_attachment does: by filename (with
 * `index` to choose among several of that name or among all), or by attachment id. Gmail attachment ids change
 * between fetches, so a filename or index is matched against the message just fetched and its current id is used.
 * Throws with the numbered list of the message's attachments when the choice is missing or ambiguous.
 */
export function pickAttachment(message, { attachment_id = null, filename = null, index = null } = {}) {
  const all = gmailAttachments(message).filter((a) => a.id)
  const listing = () => all.map((a, i) => `${i}: ${a.filename} (${a.mime_type}, ${a.size} bytes)`).join('; ') || 'none'
  const wantIndex = index === null || index === undefined || index === '' ? null : Number(index)
  if (wantIndex !== null && (!Number.isInteger(wantIndex) || wantIndex < 0)) throw new Error('mail: the attachment index must be a whole number from 0')
  const name = typeof filename === 'string' && filename.trim() ? filename.trim() : null
  if (name) {
    const named = all.filter((a) => a.filename === name)
    if (named.length === 1 && wantIndex === null) return named[0]
    if (wantIndex !== null && all[wantIndex] && all[wantIndex].filename === name) return all[wantIndex]
    if (named.length > 1) throw new Error(`mail: ${named.length} attachments are named "${name}"; give index from: ${listing()}`)
    throw new Error(`mail: no attachment named "${name}"; attachments: ${listing()}`)
  }
  if (wantIndex !== null) {
    if (!all[wantIndex]) throw new Error(`mail: no attachment number ${wantIndex}; attachments: ${listing()}`)
    return all[wantIndex]
  }
  const id = typeof attachment_id === 'string' && attachment_id.trim() ? attachment_id.trim() : null
  if (!id) throw new Error(`mail: give a filename, an index or an attachment_id; attachments: ${listing()}`)
  return all.find((a) => a.id === id) ?? { id, filename: `attachment-${id}`, mime_type: 'application/octet-stream', size: 0 }
}

/**
 * A Gmail thread or message id in the form the API accepts. Gmail's web links hold the same id as a plain number
 * (thread-f:1883368589133394929 is 1a2311c0d86cb3f1), and the API refuses the number. An id is at most 16 characters, so
 * 17 digits or more is always the number; anything else is left as it is.
 */
export function gmailId(id) {
  const m = /^(?:(?:thread|msg)-f:)?(\d{17,20})$/.exec(id)
  const n = m ? BigInt(m[1]) : null
  return n !== null && n < 2n ** 64n ? n.toString(16) : id
}

/** Gmail's own web link for a thread (and a message in it), in the form Claude's connector returns. */
export function gmailViewUrl(threadId, { user = null, messageId = null } = {}) {
  if (!threadId) return null
  const who = typeof user === 'string' && user.includes('@') ? `?authuser=${encodeURIComponent(user)}` : 'u/0/'
  const decimal = (id) => (/^[0-9a-f]{8,16}$/i.test(String(id)) ? BigInt(`0x${id}`).toString() : null)
  const t = decimal(threadId)
  if (!t) return `https://mail.google.com/mail/${who}#all/${encodeURIComponent(threadId)}`
  const m = messageId ? decimal(messageId) : null
  return `https://mail.google.com/mail/${who}#all/thread-f:${t}${m ? `|msg-f:${m}` : ''}`
}

/**
 * A message's date: its Date header, unless Gmail's own receive time (internalDate) shows the header is wrong (a sender
 * once wrote the year 2612). The header wins within two days after and a year before the receive time; otherwise, or
 * when it cannot be read, the receive time is used.
 */
export function messageDate(header, internalDate) {
  const received = internalDate !== undefined && internalDate !== null && Number.isFinite(Number(internalDate)) ? Number(internalDate) : NaN
  const said = header ? Date.parse(header) : NaN
  if (Number.isFinite(said) && (!Number.isFinite(received) || (said <= received + 2 * 864e5 && said >= received - 365 * 864e5))) return new Date(said)
  return Number.isFinite(received) ? new Date(received) : new Date()
}

/** The message formats mail_thread and mail_message accept: plain (default), metadata (no body) and full (adds html). */
export const MESSAGE_FORMATS = ['plain', 'metadata', 'full']

export function messageFormat(value) {
  if (value === undefined || value === null || value === '') return 'plain'
  const f = String(value).trim().toLowerCase()
  if (!MESSAGE_FORMATS.includes(f)) throw new Error(`mail: format must be one of ${MESSAGE_FORMATS.join(', ')}`)
  return f
}

/**
 * The parsed view of a Gmail message resource (what mail_thread / mail_message return). `format` is plain (text,
 * links and attachments), metadata (headers, labels and link only) or full (plain plus the html body, cut).
 */
export function gmailMessageView(message, { account = null, format = 'plain' } = {}) {
  const headers = headerMap(message?.payload?.headers)
  const fromList = parseAddressList(headers.from ?? '')
  const from = fromList[0] ?? { name: '', address: '' }
  const dateValue = messageDate(headers.date, message?.internalDate)
  const { text, html } = gmailBody(message)
  const cut = text.slice(0, TEXT_LIMIT)
  const own = Boolean(account?.user && from.address && from.address === String(account.user).toLowerCase())
  const view = {
    id: message?.id ?? null,
    thread_id: message?.threadId ?? null,
    message_id: headers['message-id'] ?? null,
    date: dateValue.toISOString(),
    from: { address: from.address ?? '', name: from.name ?? '', domain: domainOf(from.address) },
    reply_to: parseAddressList(headers['reply-to'] ?? '')[0]?.address ?? null,
    to: parseAddressList(headers.to ?? '').map((x) => x.address).filter(Boolean),
    cc: parseAddressList(headers.cc ?? '').map((x) => x.address).filter(Boolean),
    subject: headers.subject ?? '',
    snippet: message?.snippet || text.replace(/\s+/g, ' ').trim().slice(0, SNIPPET_LIMIT),
    text: cut,
    text_cut: text.length > TEXT_LIMIT,
    links: extractLinks(html, text),
    attachments: gmailAttachments(message),
    labels: Array.isArray(message?.labelIds) ? [...message.labelIds] : [],
    own,
    view_url: gmailViewUrl(message?.threadId, { user: account?.user, messageId: message?.id }),
  }
  if (format === 'metadata') {
    for (const k of ['text', 'text_cut', 'links', 'attachments']) delete view[k]
  } else if (format === 'full') {
    view.html = html.slice(0, TEXT_LIMIT)
    view.html_cut = html.length > TEXT_LIMIT
  }
  return view
}

/** Turns a Gmail API message resource into the mail store record shape (the IMAP record shape plus ids). */
export function gmailMessageToRecord(message, { account, mailbox = 'INBOX', now = new Date() } = {}) {
  const view = gmailMessageView(message, { account })
  const headers = headerMap(message?.payload?.headers)
  const messageIdHeader = view.message_id || null
  const threadId = view.thread_id ?? null
  const gmailId = view.id ?? null
  const id = recordId(messageIdHeader, `${account?.label ?? ''}|${threadId ?? ''}|${gmailId ?? ''}`)
  const bulkHeader = Boolean(headers['list-unsubscribe'] || /bulk|list/i.test(String(headers.precedence ?? '')))
  return {
    id,
    account: account?.label ?? '',
    mailbox,
    uid: null,
    uid_validity: null,
    message_id: messageIdHeader,
    thread_id: threadId,
    gmail_id: gmailId,
    date: view.date,
    from: view.from,
    reply_to: view.reply_to,
    to: view.to,
    subject: view.subject,
    text: view.text,
    text_cut: view.text_cut,
    links: view.links,
    attachments: view.attachments.map((a) => a.filename),
    own: view.own,
    bulk: bulkHeader,
    fetched_at: now.toISOString().replace(/\.\d{3}Z$/, 'Z'),
    recognised: null,
    match: null,
  }
}


/** How many of a thread's messages a search result lists, newest last (Claude's connector lists up to five). */
export const SUMMARY_MESSAGES = 5

/**
 * A thread summary built from its messages in ascending date order (what mail_search returns): the thread's subject,
 * latest sender, date and snippet, every label on it, Gmail's link, and its latest five messages as metadata.
 */
export function gmailThreadSummary(threadId, messages, { account = null } = {}) {
  const ordered = [...messages]
  const views = ordered.map((m) => gmailMessageView(m, { account, format: 'metadata' }))
  const latestView = views.at(-1) ?? null
  const firstView = views[0] ?? latestView
  const subjectView = firstView?.subject ? firstView : latestView
  const id = threadId ?? latestView?.thread_id ?? firstView?.thread_id ?? null
  const labels = [...new Set(views.flatMap((v) => v.labels))]
  return {
    id,
    subject: subjectView?.subject ?? '',
    from: latestView ? formatAddress(latestView.from) : '',
    date: latestView?.date ?? null,
    snippet: latestView?.snippet ?? '',
    message_count: ordered.length,
    labels,
    view_url: gmailViewUrl(id, { user: account?.user }),
    messages: views.slice(-SUMMARY_MESSAGES).map((v) => ({
      id: v.id, from: formatAddress(v.from), to: v.to, cc: v.cc, date: v.date, labels: v.labels, view_url: v.view_url,
    })),
  }
}

// ---- account status (safe metadata only: never an address, a token or a client secret) ----

function readGmailToken(secretsDir, label) {
  const file = join(secretsDir, `gmail-token-${label}.json`)
  if (!existsSync(file)) return { state: 'missing' }
  let raw
  try { raw = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, '')) } catch { return { state: 'unreadable' } }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { state: 'unreadable' }
  // Only the safe top-level flags are kept. Token fields are checked for presence and immediately discarded.
  const tokens = raw.tokens && typeof raw.tokens === 'object' && !Array.isArray(raw.tokens) ? raw.tokens : null
  const hasTokens = Boolean(tokens && ((typeof tokens.refresh_token === 'string' && tokens.refresh_token) || (typeof tokens.access_token === 'string' && tokens.access_token)))
    || (typeof raw.refresh_token === 'string' && raw.refresh_token.length > 0)
  const reason = typeof raw.reconnect_reason === 'string' && raw.reconnect_reason.trim() ? raw.reconnect_reason.trim() : null
  return { state: 'present', needs_reconnect: raw.needs_reconnect === true, reconnect_reason: reason, has_tokens: hasTokens }
}

function resolveAccountForStatus(root, account) {
  if (account && typeof account === 'object') return account
  if (typeof account === 'string') {
    const found = loadAccounts(paths(root).mail).find((a) => a.label === account)
    if (!found) throw new Error(`mail: no account labelled "${account}" in accounts.json`)
    return found
  }
  throw new Error('mail: accountStatus needs an account object or label')
}

/**
 * The safe connection status of one account, sync and without touching any provider:
 * `{ provider, connected, needs_reconnect, reconnect_reason, password_set, client_ready }`.
 * For Gmail only top-level token metadata is read from `paths(root).secrets/gmail-token-<label>.json`; tokens and the
 * OAuth client file are never read into the result, logged or returned. A missing or unreadable token for an existing
 * Gmail account means connected:false, needs_reconnect:true, reconnect_reason:'sign-in needed'.
 */
export function accountStatus(root, account) {
  const p = paths(root)
  const acct = resolveAccountForStatus(root, account)
  const provider = acct.provider ?? 'imap'
  const clientReady = existsSync(join(p.secrets, 'gmail-client.json'))
  if (provider === 'gmail') {
    const t = readGmailToken(p.secrets, acct.label)
    if (t.state !== 'present') {
      return { provider, connected: false, needs_reconnect: true, reconnect_reason: 'sign-in needed', password_set: false, client_ready: clientReady }
    }
    if (t.needs_reconnect || !t.has_tokens) {
      return { provider, connected: false, needs_reconnect: true, reconnect_reason: t.reconnect_reason ?? 'sign-in needed', password_set: false, client_ready: clientReady }
    }
    return { provider, connected: true, needs_reconnect: false, reconnect_reason: null, password_set: false, client_ready: clientReady }
  }
  if (provider === 'stub') {
    return { provider, connected: true, needs_reconnect: false, reconnect_reason: null, password_set: false, client_ready: true }
  }
  const passwordSet = hasSecret(p.mail, acct.label)
  return { provider, connected: passwordSet, needs_reconnect: false, reconnect_reason: null, password_set: passwordSet, client_ready: true }
}

/**
 * The provider for one account. `account` may be an account object or a label; `mailDir` defaults to
 * `paths(root).mail`. `options` is passed to the provider factory (IMAP tests use `options.makeClient`; stub tests
 * use `options.fixture`). The Gmail provider module is imported only when a Gmail account is used, so IMAP and stub
 * work without the OAuth library installed.
 */
export async function getProvider(root, account, { mailDir = null, options = {} } = {}) {
  let acct = account
  if (typeof account === 'string') {
    const dir = mailDir ?? paths(root).mail
    acct = loadAccounts(dir).find((a) => a.label === account)
    if (!acct) throw new Error(`mail: no account labelled "${account}" in accounts.json`)
  }
  if (!acct || typeof acct !== 'object' || typeof acct.label !== 'string' || !acct.label) throw new Error('mail: getProvider needs an account (with a label)')
  const dir = mailDir ?? (root ? paths(root).mail : null)
  if (!dir) throw new Error('mail: getProvider needs a root or mailDir')
  const provider = acct.provider ?? 'imap'
  if (provider === 'imap') {
    const { createImapProvider } = await import('./providers/imap.mjs')
    return createImapProvider(acct, { mailDir: dir, root, options })
  }
  if (provider === 'stub') {
    const { createStubProvider } = await import('./providers/stub.mjs')
    return createStubProvider(acct, { mailDir: dir, root, options })
  }
  if (provider === 'gmail') {
    const mod = await import('./providers/gmail.mjs')
    const create = mod.createGmailProvider ?? mod.default
    if (typeof create !== 'function') throw new Error('mail: providers/gmail.mjs does not export createGmailProvider')
    return await create(acct, { mailDir: dir, root, options })
  }
  throw new Error(`mail: unknown provider ${JSON.stringify(provider)} for account "${acct.label ?? ''}"`)
}

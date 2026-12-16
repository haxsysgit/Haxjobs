// Plan 011.5 M0: the mail_* tools behind the provider interface.
//
// Every tool asks the Gmail connector's permissions first (campaign/mail/tool-permissions.json): a tool set to Never
// is refused, and one set to Needs approval is refused until Hax asks the person and calls again with owner_approved.
// Reads default to Always allow; tools that change Gmail default to Needs approval. Refusals happen before any
// provider call.
// mail_file can only add or remove labels (and archive by removing INBOX); it refuses UNREAD, SPAM and TRASH in both
// lists and there is no tool here that deletes, trashes, replies or marks mail read. `dryRun` validates the same way
// and reports what would happen without making any provider mutation.
import { mkdirSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { paths } from '../root.mjs'
import { loadAccounts } from './store.mjs'
import { getProvider, messageFormat, parseAddressList } from './provider.mjs'
import { requireMailTool } from './tool-permissions.mjs'

const FORBIDDEN_LABELS = new Map([['UNREAD', 'UNREAD'], ['SPAM', 'SPAM'], ['TRASH', 'TRASH']])
const RESERVED_LABEL_NAMES = new Set(['INBOX', 'SENT', 'DRAFT', 'SPAM', 'TRASH', 'UNREAD', 'STARRED', 'IMPORTANT'])

/** Resolves the account: a label string, an account object, or null for the first Gmail account else the first. */
function accountFor(root, ref) {
  const accounts = loadAccounts(paths(root).mail)
  if (ref && typeof ref === 'object') return ref
  if (typeof ref === 'string' && ref.trim()) {
    const found = accounts.find((a) => a.label === ref)
    if (!found) throw new Error(`mail: no account labelled "${ref}" in accounts.json`)
    return found
  }
  const chosen = accounts.find((a) => a.provider === 'gmail') ?? accounts[0]
  if (!chosen) throw new Error('mail: no accounts in accounts.json; connect your email first')
  return chosen
}

/** The provider for a tool call: an injected Provider object or factory for tests, else getProvider. */
async function providerFor(root, account, { provider = null } = {}) {
  if (typeof provider === 'function') {
    const made = await provider(account)
    if (made && typeof made === 'object') return made
  } else if (provider && typeof provider === 'object') {
    return provider
  }
  return getProvider(root, account)
}

const textArg = (value, name, tool) => {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`${tool}: ${name} must be a non-empty string`)
  return value.trim()
}

const labelArgList = (value, field) => {
  if (value === undefined || value === null) return []
  const list = typeof value === 'string' ? [value] : value
  if (!Array.isArray(list)) throw new Error(`mail_file: ${field} must be a list of label names or ids`)
  return list.map((x) => {
    if (typeof x !== 'string' || !x.trim()) throw new Error(`mail_file: ${field} contains an empty label`)
    return x.trim()
  })
}

function assertAllowedRawLabels(list) {
  for (const name of list) {
    const upper = name.toUpperCase()
    if (FORBIDDEN_LABELS.has(upper)) {
      throw new Error(`mail_file: refuses to add or remove ${upper}; HaxJobs never marks mail read, marks spam or trashes`)
    }
  }
}

/** Resolves label names or ids to provider label ids, refusing UNREAD/SPAM/TRASH and unknown names. */
async function resolveLabelIds(mail, names, field) {
  if (!names.length) return []
  let labels = null
  if (typeof mail.listLabels === 'function') {
    try { labels = await mail.listLabels() } catch { labels = null }
  }
  if (!Array.isArray(labels)) {
    // A minimal injected provider with no listLabels: pass ids through after the forbidden check.
    return [...new Set(names)]
  }
  const out = []
  for (const name of names) {
    const lower = name.toLowerCase()
    const found = labels.find((l) => String(l.id ?? '') === name || String(l.id ?? '').toLowerCase() === lower || String(l.name ?? '').toLowerCase() === lower)
    if (!found) throw new Error(`mail_file: unknown label "${name}" in ${field}; cannot ${field === 'add_labels' ? 'add' : 'remove'} it`)
    const id = String(found.id)
    if (FORBIDDEN_LABELS.has(id.toUpperCase()) || FORBIDDEN_LABELS.has(String(found.name ?? '').toUpperCase())) {
      throw new Error(`mail_file: refuses to add or remove ${String(found.name ?? id).toUpperCase()}; HaxJobs never marks mail read, marks spam or trashes`)
    }
    if (!out.includes(id)) out.push(id)
  }
  return out
}

const safeFilename = (name, fallback) => {
  const base = basename(String(name ?? '')).replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').replace(/^\.+/, '').trim()
  return (base || fallback).slice(0, 120)
}

const isDry = (dryRun, dry_run) => dryRun === true || dry_run === true

// ---- read tools ----

/**
 * Gmail search (users.threads.list semantics, as Claude's search_threads) behind the provider. Returns thread
 * summaries newest first, the next page's token (null on the last page) and Gmail's estimate of the total.
 */
export async function mailSearch(root, { q = '', account = null, max = 20, page_token = null, provider = null, ownerApproved = false } = {}) {
  requireMailTool(root, 'mail_search', { ownerApproved })
  if (q !== undefined && q !== null && typeof q !== 'string') throw new Error('mail_search: q must be text')
  const query = q ?? ''
  const limit = max === undefined || max === null ? 20 : Number(max)
  if (!Number.isInteger(limit) || limit < 1 || limit > 500) throw new Error('mail_search: max must be a whole number between 1 and 500')
  const acct = accountFor(root, account)
  const mail = await providerFor(root, acct, { provider })
  if (page_token !== null && page_token !== undefined && typeof page_token !== 'string') throw new Error('mail_search: page_token must be text')
  const found = await mail.search({ q: query, max: limit, page_token: page_token || null })
  const threads = Array.isArray(found) ? found : Array.isArray(found?.threads) ? found.threads : []
  return {
    account: acct.label,
    query,
    threads,
    next_page_token: Array.isArray(found) ? null : (found?.next_page_token ?? null),
    result_count_estimate: Array.isArray(found) ? threads.length : (found?.result_count_estimate ?? null),
  }
}

/** One whole thread with every message as data. `format`: plain (default), metadata (no bodies) or full (adds html). */
export async function mailThread(root, { thread_id, format = 'plain', account = null, provider = null, ownerApproved = false } = {}) {
  requireMailTool(root, 'mail_thread', { ownerApproved })
  const id = textArg(thread_id, 'thread_id', 'mail_thread')
  const fmt = messageFormat(format)
  const acct = accountFor(root, account)
  const mail = await providerFor(root, acct, { provider })
  const found = await mail.getThread(id, { format: fmt })
  const thread = found?.thread && !found?.messages ? found.thread : found
  return { account: acct.label, thread }
}

/** One message as data. `format`: plain (default), metadata (no body) or full (adds html). */
export async function mailMessage(root, { message_id, format = 'plain', account = null, provider = null, ownerApproved = false } = {}) {
  requireMailTool(root, 'mail_message', { ownerApproved })
  const id = textArg(message_id, 'message_id', 'mail_message')
  const fmt = messageFormat(format)
  const acct = accountFor(root, account)
  const mail = await providerFor(root, acct, { provider })
  const found = await mail.getMessage(id, { format: fmt })
  const message = found?.message && !found?.from && !found?.payload ? found.message : found
  return { account: acct.label, message }
}

/**
 * Downloads one attachment into the mail folder and returns where it is. A local file write, no mailbox change. The
 * attachment is named by `filename` (as mail_message lists it; `index` picks among several), or by `attachment_id`.
 */
export async function mailAttachment(root, { message_id, attachment_id = null, filename = null, index = null, account = null, provider = null, ownerApproved = false } = {}) {
  requireMailTool(root, 'mail_attachment', { ownerApproved })
  const mid = textArg(message_id, 'message_id', 'mail_attachment')
  const hasId = typeof attachment_id === 'string' && attachment_id.trim()
  const hasName = typeof filename === 'string' && filename.trim()
  const hasIndex = index !== null && index !== undefined && index !== ''
  if (!hasId && !hasName && !hasIndex) throw new Error('mail_attachment: give filename (as mail_message lists it), index or attachment_id')
  const acct = accountFor(root, account)
  const mail = await providerFor(root, acct, { provider })
  const att = await mail.getAttachment({ message_id: mid, attachment_id: hasId ? attachment_id.trim() : null, filename: hasName ? filename.trim() : null, index: hasIndex ? Number(index) : null })
  const aid = String(att?.attachment_id ?? (hasId ? attachment_id.trim() : `n${index ?? ''}`))
  if (!att || typeof att !== 'object') throw new Error(`mail_attachment: the provider returned no attachment for ${aid}`)
  let bytes
  if (Buffer.isBuffer(att.data)) bytes = att.data
  else if (typeof att.data_base64url === 'string') bytes = Buffer.from(att.data_base64url, 'base64url')
  else if (typeof att.data === 'string') bytes = Buffer.from(att.data, 'base64url')
  else throw new Error(`mail_attachment: the provider returned no data for attachment ${aid}`)
  const p = paths(root)
  const dir = join(p.mail, 'attachments', mid.replace(/[^A-Za-z0-9._-]/g, '_'))
  const name = att.filename || `attachment-${aid}`
  const file = join(dir, safeFilename(name, `attachment-${aid.replace(/[^A-Za-z0-9._-]/g, '_')}`))
  mkdirSync(dir, { recursive: true })
  writeFileSync(file, bytes)
  return {
    account: acct.label,
    message_id: mid,
    attachment_id: aid,
    filename: name,
    mime_type: att.mime_type ?? att.mimeType ?? 'application/octet-stream',
    size: Number.isFinite(Number(att.size)) ? Number(att.size) : bytes.length,
    path: file,
  }
}

/** The account's labels (system and user). */
export async function mailLabels(root, { account = null, provider = null, ownerApproved = false } = {}) {
  requireMailTool(root, 'mail_labels', { ownerApproved })
  const acct = accountFor(root, account)
  const mail = await providerFor(root, acct, { provider })
  const found = await mail.listLabels()
  const labels = Array.isArray(found) ? found : Array.isArray(found?.labels) ? found.labels : []
  return { account: acct.label, labels }
}

// ---- write tools (Needs approval by default) ----

/**
 * Creates a user label. Needs the mail_label_create permission. With dryRun it checks the name and permission and
 * returns what would happen, creating nothing.
 */
export async function mailLabelCreate(root, { name, account = null, provider = null, dryRun = false, dry_run = undefined, ownerApproved = false } = {}) {
  requireMailTool(root, 'mail_label_create', { ownerApproved })
  if (typeof name !== 'string' || !name.trim()) throw new Error('mail_label_create: name must be a non-empty string')
  const clean = name.trim()
  if (/[\r\n]/.test(clean)) throw new Error('mail_label_create: name cannot contain a line break')
  if (RESERVED_LABEL_NAMES.has(clean.toUpperCase())) throw new Error(`mail_label_create: "${clean}" is reserved for Gmail`)
  const acct = accountFor(root, account)
  const mail = await providerFor(root, acct, { provider })
  if (typeof mail.listLabels === 'function') {
    let labels = null
    try { labels = await mail.listLabels() } catch { labels = null }
    if (Array.isArray(labels) && labels.some((l) => String(l.name ?? '').toLowerCase() === clean.toLowerCase() || String(l.id ?? '').toLowerCase() === clean.toLowerCase())) {
      throw new Error(`mail_label_create: label "${clean}" already exists`)
    }
  }
  if (isDry(dryRun, dry_run)) return { account: acct.label, dry_run: true, would: { label: { name: clean } } }
  const label = await mail.createLabel({ name: clean })
  return { account: acct.label, label }
}

/**
 * Labels a message or a whole thread (one of thread_id / message_id), and archives by removing INBOX when
 * `archive` is true. Needs the mail_file permission. Refuses UNREAD, SPAM and TRASH in both lists, refuses unknown labels,
 * and never deletes, replies or marks anything read. With dryRun it validates and reports `would`, mutating nothing.
 */
export async function mailFile(root, {
  thread_id = null, message_id = null, add_labels = [], remove_labels = [], archive = false,
  account = null, provider = null, dryRun = false, dry_run = undefined, ownerApproved = false,
} = {}) {
  requireMailTool(root, 'mail_file', { ownerApproved })
  const hasThread = thread_id !== null && thread_id !== undefined && thread_id !== ''
  const hasMessage = message_id !== null && message_id !== undefined && message_id !== ''
  if (hasThread === hasMessage) throw new Error('mail_file: give exactly one of thread_id or message_id')
  if (hasThread && typeof thread_id !== 'string') throw new Error('mail_file: thread_id must be a string')
  if (hasMessage && typeof message_id !== 'string') throw new Error('mail_file: message_id must be a string')
  if (typeof archive !== 'boolean') throw new Error('mail_file: archive must be true or false')
  const addRaw = labelArgList(add_labels, 'add_labels')
  let removeRaw = labelArgList(remove_labels, 'remove_labels')
  assertAllowedRawLabels(addRaw)
  assertAllowedRawLabels(removeRaw)
  if (archive) {
    if (addRaw.some((x) => x.toUpperCase() === 'INBOX')) throw new Error('mail_file: cannot archive (remove INBOX) while adding INBOX')
    if (!removeRaw.some((x) => x.toUpperCase() === 'INBOX')) removeRaw = [...removeRaw, 'INBOX']
  }
  const acct = accountFor(root, account)
  const mail = await providerFor(root, acct, { provider })
  const addIds = await resolveLabelIds(mail, addRaw, 'add_labels')
  const removeIds = await resolveLabelIds(mail, removeRaw, 'remove_labels')
  const overlap = addIds.filter((id) => removeIds.includes(id))
  if (overlap.length) throw new Error(`mail_file: label ${overlap.join(', ')} cannot be both added and removed`)
  if (!addIds.length && !removeIds.length) throw new Error('mail_file: needs at least one label to add or remove, or archive: true')
  const dry = isDry(dryRun, dry_run)
  const target = { thread_id: hasThread ? thread_id : null, message_id: hasMessage ? message_id : null }
  if (dry) {
    return { account: acct.label, dry_run: true, would: { ...target, add_label_ids: addIds, remove_label_ids: removeIds, archive: archive === true } }
  }
  const res = await mail.file({ ...target, add_label_ids: addIds, remove_label_ids: removeIds })
  return {
    account: acct.label,
    thread_id: res?.thread_id ?? target.thread_id,
    message_id: res?.message_id ?? target.message_id,
    added: Array.isArray(res?.added) ? res.added : addIds,
    removed: Array.isArray(res?.removed) ? res.removed : removeIds,
  }
}

/**
 * Creates a draft for the person to review and send in Gmail. Needs the mail_draft permission. The draft is never sent
 * here. `reply_to_message_id` makes it a reply in that message's thread (to its sender, with Re: and the threading
 * headers) as Claude's create_draft does; `to` is then optional. With dryRun it validates and reports `would`.
 */
export async function mailDraft(root, {
  thread_id = null, reply_to_message_id = null, to = null, cc = null, subject = '', body,
  account = null, provider = null, dryRun = false, dry_run = undefined, ownerApproved = false,
} = {}) {
  requireMailTool(root, 'mail_draft', { ownerApproved })
  if (reply_to_message_id !== null && reply_to_message_id !== undefined && (typeof reply_to_message_id !== 'string' || !reply_to_message_id.trim())) throw new Error('mail_draft: reply_to_message_id must be a non-empty string when given')
  const replyId = reply_to_message_id ? reply_to_message_id.trim() : null
  const noTo = to === null || to === undefined || (typeof to === 'string' && !to.trim())
  if (noTo && !replyId) throw new Error('mail_draft: to must be a valid recipient address (or give reply_to_message_id)')
  if (!noTo && (typeof to !== 'string' || /[\r\n]/.test(to))) throw new Error('mail_draft: to must be a valid recipient address')
  const recipients = noTo ? [] : parseAddressList(to)
  if (!noTo && !recipients.length) throw new Error('mail_draft: to must be a valid recipient address')
  const noCc = cc === null || cc === undefined || (typeof cc === 'string' && !cc.trim())
  if (!noCc && (typeof cc !== 'string' || /[\r\n]/.test(cc) || !parseAddressList(cc).length)) throw new Error('mail_draft: cc must be valid addresses')
  const ccTo = noCc ? null : parseAddressList(cc).map((r) => r.address).join(', ')
  const subjectText = subject === undefined || subject === null ? '' : subject
  if (typeof subjectText !== 'string' || /[\r\n]/.test(subjectText)) throw new Error('mail_draft: subject must be text without line breaks')
  if (typeof body !== 'string' || !body.trim()) throw new Error('mail_draft: body must be non-empty text')
  if (thread_id !== null && thread_id !== undefined && (typeof thread_id !== 'string' || !thread_id.trim())) throw new Error('mail_draft: thread_id must be a non-empty string when given')
  const tid = thread_id ? thread_id.trim() : null
  const acct = accountFor(root, account)
  const mail = await providerFor(root, acct, { provider })
  const normalizedTo = recipients.length ? recipients.map((r) => r.address).join(', ') : null
  if (isDry(dryRun, dry_run)) {
    return { account: acct.label, dry_run: true, would: { draft: { thread_id: tid, reply_to_message_id: replyId, to: normalizedTo, cc: ccTo, subject: subjectText } } }
  }
  const draft = await mail.createDraft({ thread_id: tid, reply_to_message_id: replyId, to: normalizedTo, cc: ccTo, subject: subjectText, body })
  return { account: acct.label, draft }
}

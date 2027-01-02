// Plan 047 (owner, 23 December: "yes build this, this is very important, even do that for emails too"): words that leave
// in the person's name. Hax writes them; a card shows the person exactly what would go, to whom, and lets them change
// it; one press of Send sends that one and nothing else.
//
//   email    the app sends it itself, from the card. Hax never holds an approval for one, so it cannot send mail.
//   message  a site's own message box has to be typed into, so the yes is a single-use grant for that text, on that
//            page, to that person. The tool boundary (harness/dsh/hj-policy) spends it on the press.
//
// Hax's side:   cardFor, messageGate, justApproved.   The person's side, called only by the app: sendCard, askChange, original,
// choices, attach, detach, readFile. clearCopies runs after each of those that ends a file's use, and when the app starts.
import { appendFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { modelRevision, paths } from './root.mjs'
import { append, readTimeline } from './timeline.mjs'
import { consumeGrant, decideApproval, readApprovals, requestApproval } from './approvals.mjs'
import { ensureActionApproval } from './approval-actions.mjs'
import { ownerSays } from './owner-register.mjs'
import { attachable, fileRef, filesFor, isCopy, keepPicked, noteCopy, sweepCopies, typeOf } from './mail/files.mjs'
import { draftKeptFiles, markDraftAskedChange, markDraftSent, markDraftSendFailed } from './artifacts.mjs'

export const SENT_FILE = 'sent.jsonl'
export const TEXT_MAX = 12000
const DAY = 86400000
/** An email can wait a week for the person. A message belongs to an open conversation, so it waits a day. */
const WAITS = Object.freeze({ email: 7 * DAY, message: DAY })
/** After the yes Hax still has to find the box and type at the site's pace. */
const MESSAGE_GRANT_MS = 30 * 60000
const JUST_NOW_MS = 5 * 60000

const problem = (message, status = 400) => Object.assign(new Error(message), { status })
const lines = (v) => String(v ?? '').replace(/\r\n?/g, '\n').trim()
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

function words(value, what) {
  if (typeof value !== 'string' || !value.trim()) throw problem(`the ${what} is empty`)
  const text = lines(value)
  if (text.length > TEXT_MAX) throw problem(`the ${what} is longer than ${TEXT_MAX} characters`)
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(text)) throw problem(`the ${what} holds characters that cannot be shown`)
  if (/\{\{\s*cred\s*:/i.test(text)) throw problem(`the ${what} must not hold a saved password`)
  return text
}
function line(value, what, max = 300) {
  const text = String(value ?? '').trim()
  if (/[\u0000-\u001f\u007f]/.test(text) || text.length > max) throw problem(`the ${what} must be one line of at most ${max} characters`)
  return text
}
/** Plain addresses, each once. */
export function addresses(value, what) {
  const list = (Array.isArray(value) ? value : String(value ?? '').split(',')).map((a) => String(a ?? '').trim().replace(/^.*<([^<>]+)>$/, '$1').toLowerCase()).filter(Boolean)
  for (const a of list) if (!/^[^\s@,<>"]+@[^\s@,<>"]+\.[^\s@,<>"]+$/.test(a)) throw problem(`${what}: "${a.slice(0, 80)}" is not an email address`)
  if (list.length > 20) throw problem(`${what}: at most 20 addresses`)
  return [...new Set(list)]
}

/** The page a conversation is on, without what changes between two looks at it. */
export function pageKey(url) {
  try { const u = new URL(String(url)); return /^https?:$/.test(u.protocol) ? `${u.origin}${u.pathname.replace(/\/+$/, '')}` : null } catch { return null }
}

const nameOf = (p) => (p.channel === 'email' ? `Email to ${p.to.join(', ')}${p.subject ? `: ${p.subject}` : ''}` : `Message to ${p.to} on ${p.site}`).slice(0, 200)

/** Two versions of the same email or message. */
export const twinOf = (a, b) => b?.channel === a.channel && (a.channel === 'email'
  ? (a.reply_to_message_id ? b.reply_to_message_id === a.reply_to_message_id : same(b.to, a.to) && b.subject === a.subject && !b.reply_to_message_id)
  : b.page === a.page && b.to === a.to)
const CHANGE = 'Asked for a change: '

/**
 * Declines HaxJobs itself records when a draft is put aside, replaced or withdrawn. They are not the person's no, so
 * a restored draft or a new version asks again with a fresh request and never reuses a declined one.
 */
export const DRAFT_REASONS = Object.freeze({
  cancel: 'Draft put aside',
  withdraw: 'Hax withdrew the draft',
  update: 'Hax updated the draft',
  restoreVersion: 'Restored an older version',
})
const REASK_DECLINES = new Set(Object.values(DRAFT_REASONS))

/** Puts one email or message in front of the person, or finds the card that already does. Sends nothing. */
export function cardFor(root, payload, { now = new Date() } = {}) {
  const view = readApprovals(root, { now })
  if (!view.valid) throw problem(`the approval record cannot be trusted (${view.error}); nothing was written`, 409)
  const spec = { type: 'send', summary: nameOf(payload), payload }
  let found = ensureActionApproval(root, { ...spec, ttl_ms: WAITS[payload.channel], now })
  if (!found.ok) throw problem(`the approval record cannot be used (${found.error}); nothing was written`, 409)
  let created = Boolean(found.created)
  // A draft we put aside or replaced ourselves is not a refusal: make a fresh pending request for it.
  if (found.state === 'declined' && REASK_DECLINES.has(found.request?.declined_reason ?? '')) {
    try {
      const fresh = requestApproval(root, { type: 'send', summary: nameOf(payload), payload, ttl_ms: WAITS[payload.channel], now })
      found = { ok: true, state: 'pending', request: fresh.request, created: true }
      created = true
    } catch (error) {
      throw problem(`the approval record cannot be used (${error?.message ?? error}); nothing was written`, 409)
    }
  }
  // A newer version takes the older one's place, so the person never has two of the same to choose between.
  if (created) for (const r of view.pending) if (r.type === 'send' && twinOf(payload, r.payload)) decideApproval(root, { id: r.id, decision: 'decline', by: 'hax', reason: 'Hax wrote a newer version', now })
  return found
}

// ----- Hax's press on a site's own Send -----

/**
 * Whether this exact message may be sent now. `ok` spends the person's yes. Otherwise `state` is pending, declined or
 * edited, where `text` is the person's own version, which is the one they said yes to.
 */
export function messageGate(root, { url, site = null, to, text, now = new Date() } = {}) {
  const page = pageKey(url)
  if (!page) return { ok: false, state: 'unclear', error: 'it is not clear which page this is on. Call list_pages, find the message box again, then try once more' }
  let payload
  try {
    const who = line(to, 'name of the person', 120)
    if (!who) return { ok: false, state: 'unclear', error: 'say who the message is for in `to`, as their name shows on the page' }
    payload = { channel: 'message', site: site || new URL(page).hostname.replace(/^www\./, ''), page, to: who, text: words(text, 'message') }
  } catch (error) { return { ok: false, state: 'unclear', error: error.message } }
  const view = readApprovals(root, { now })
  if (!view.valid) return { ok: false, state: 'closed', error: `the approval record cannot be trusted (${view.error})` }
  const yes = view.requests.filter((r) => r.type === 'send' && r.state === 'active' && r.payload.channel === 'message' && r.payload.page === page && r.payload.to === payload.to)
  const mine = yes.find((r) => r.payload.text === payload.text)
  if (mine) {
    const used = consumeGrant(root, { grant_id: mine.grant_id, type: 'send', payload: mine.payload, now })
    return used.ok ? { ok: true } : { ok: false, state: 'closed', error: used.reason }
  }
  if (yes.length) return { ok: false, state: 'edited', text: yes.at(-1).payload.text }
  try {
    const card = cardFor(root, payload, { now })
    return { ok: false, state: card.state, request: card.request }
  } catch (error) { return { ok: false, state: 'closed', error: error.message } }
}

/** The browser's own lock asks this: did the person's yes for this very message get used a moment ago? */
export function justApproved(root, { url, text, now = new Date() } = {}) {
  try {
    const page = pageKey(url), said = lines(text), view = readApprovals(root, { now })
    if (!page || !said || !view.valid) return false
    return view.requests.some((r) => {
      if (r.type !== 'send' || r.state !== 'spent' || r.payload.channel !== 'message' || r.payload.page !== page || r.payload.text !== said) return false
      const grant = view.grants.find((g) => g.grant_id === r.grant_id)
      return now.getTime() - Date.parse(grant.spent_at) < JUST_NOW_MS && ownerSays(root, 'grant', grant.grant_id, { state: 'spent' })
    })
  } catch { return false }
}

// ----- the person's own buttons -----

function waiting(root, id, now) {
  const view = readApprovals(root, { now })
  if (!view.valid) throw problem(`the approval record cannot be trusted (${view.error})`, 409)
  const request = view.requests.find((r) => r.id === id && r.type === 'send')
  if (!request) throw problem('that card is not here any more', 404)
  if (request.state !== 'pending') throw problem(request.state === 'expired' ? 'this card has run out; ask Hax to write it again' : 'this one has already been answered', 409)
  return request
}

/** The payload as the person left it on the card: words, addresses and files can change, never where it goes from. */
function edited(root, p, edit) {
  if (!edit || typeof edit !== 'object') return p
  if (p.channel === 'message') return { ...p, text: words(edit.text ?? p.text, 'message') }
  const to = addresses(edit.to ?? p.to, 'To')
  if (!to.length) throw problem('add someone to send it to')
  const files = edit.files === undefined ? p.files : filesFor(root, edit.files)
  return { ...p, ...(files ? { files } : {}), to, cc: addresses(edit.cc ?? p.cc, 'Cc').filter((a) => !to.includes(a)), subject: line(edit.subject ?? p.subject, 'subject'), body: words(edit.body ?? p.body, 'email') }
}

/** The person's yes. An edited card is closed and their own version is the one approved, so the record shows what went. */
function allow(root, request, payload, { now, ttl_ms }) {
  let id = request.id
  if (!same(request.payload, payload)) {
    const closed = decideApproval(root, { id, decision: 'decline', by: 'owner', reason: 'Replaced by the person\'s own version', now })
    if (!closed.ok) throw problem(closed.reason, 409)
    id = requestApproval(root, { type: 'send', summary: nameOf(payload), payload, by: 'owner', now }).request.id
  }
  const out = decideApproval(root, { id, decision: 'allow', by: 'owner', ...(ttl_ms ? { ttl_ms } : {}), now })
  if (!out.ok) throw problem(out.reason, 409)
  return out
}

/** Whether a failed send certainly did not go. A lost connection or Gmail's own fault leaves it unknown, and says so. */
const surelyNot = (error) => !(error?.status === 0 || error?.status >= 500)

/**
 * Send, pressed by the person. `mailbox(account)` gives `{ send, view }` for an email's account and is asked before the
 * yes is recorded, so a mailbox that cannot send leaves the card as it was.
 */
export async function sendCard(root, { id, edit = null, mailbox, now = new Date() } = {}) {
  const request = waiting(root, id, now)
  const { problem: _, ...kept } = request.payload
  const payload = edited(root, kept, edit)
  if (payload.channel === 'message') {
    const allowed = allow(root, request, payload, { now, ttl_ms: MESSAGE_GRANT_MS })
    try { markDraftSent(root, { requestId: request.id, spentRequestId: allowed?.request?.id ?? request.id, payload, now }) } catch { /* the message is allowed; the draft link is best effort */ }
    return { channel: 'message', to: payload.to, site: payload.site, edited: payload.text !== kept.text }
  }
  const mail = await mailbox(payload.account)
  // Read before the yes is recorded: a file that changed or went leaves the card waiting, with its words.
  const attachments = filesFor(root, payload.files, { content: true })
  const { grant, request: allowed } = allow(root, request, payload, { now })
  const used = consumeGrant(root, { grant_id: grant.grant_id, type: 'send', payload, now })
  if (!used.ok) throw problem(used.reason, 409)
  let sent
  try {
    sent = await mail.send({ to: payload.to, cc: payload.cc, subject: payload.subject, body: payload.body, reply_to_message_id: payload.reply_to_message_id, ...(attachments.length ? { attachments } : {}) })
  } catch (error) {
    const why = surelyNot(error)
      ? `It was not sent. ${String(error?.message ?? error).replace(/^(?:gmail|mail): /, '')}`.slice(0, 300)
      : 'Gmail did not answer, so it may or may not have gone. Look in your Sent mail before you press Send again.'
    // Their words come straight back on a new card, never lost with the failed press.
    const again = requestApproval(root, { type: 'send', summary: nameOf(payload), payload: { ...payload, problem: why }, ttl_ms: WAITS.email, now })
    // The draft follows the new card, so the words and the problem stay on the same draft.
    try { markDraftSendFailed(root, { requestId: request.id, nextRequestId: again.request.id, payload, now }) } catch { /* the new card still holds the words */ }
    throw Object.assign(problem(why, 502), { request: again.request })
  }
  const record = {
    at: now.toISOString().replace(/\.\d{3}Z$/, 'Z'), card: request.id, account: payload.account, to: payload.to, cc: payload.cc, subject: payload.subject,
    message_id: sent?.id ?? null, thread_id: sent?.thread_id ?? null, ...(payload.app_id ? { app_id: payload.app_id } : {}), ...(payload.files?.length ? { files: payload.files.map(({ name, bytes, sha256, path }) => ({ name, bytes, sha256, ...(isCopy(path) ? {} : { path }) })) } : {}), edited: !same(kept, payload),
  }
  // It has gone: a record that cannot be written must not read as a failed send.
  try { noteOnJob(root, record) } catch { record.unrecorded = true }
  try { const file = join(paths(root).mail, SENT_FILE); mkdirSync(dirname(file), { recursive: true }); appendFileSync(file, `${JSON.stringify(record)}\n`) } catch { record.unrecorded = true }
  // The draft ends as sent: point it at the request that was actually spent, so it leaves the shelf honestly.
  try { markDraftSent(root, { requestId: request.id, spentRequestId: allowed?.id ?? request.id, payload, now }) } catch { /* the email has gone; the draft link is best effort */ }
  clearCopies(root, { now })
  return { channel: 'email', to: payload.to, subject: payload.subject, view_url: sent?.view_url ?? null, ...(record.unrecorded ? { unrecorded: true } : {}) }
}

/** "Ask Hax to change it": the card closes with the person's words on it, and Hax writes another. What they had already
 *  changed is kept with it, so a file or a copy they added is still there on the next one (changedCard). */
export function askChange(root, { id, words: said, edit = null, now = new Date() } = {}) {
  const request = waiting(root, id, now), text = String(said ?? '').replace(/\s+/g, ' ').trim()
  if (!text) throw problem('say what Hax should change')
  let mine = request.payload
  try { mine = edited(root, request.payload, edit) } catch {
    // Half-made changes are not worth stopping the question for, but files they added still come along.
    try { mine = edited(root, request.payload, edit?.files ? { files: edit.files } : null) } catch { /* as Hax wrote it */ }
  }
  let last = request.id
  if (!same(mine, request.payload)) {
    decideApproval(root, { id: last, decision: 'decline', by: 'owner', reason: 'Replaced by the person\'s own version', now })
    last = requestApproval(root, { type: 'send', summary: nameOf(mine), payload: mine, by: 'owner', now }).request.id
  }
  const out = decideApproval(root, { id: last, decision: 'decline', by: 'owner', reason: `${CHANGE}${text}`.slice(0, 480), now })
  if (!out.ok) throw problem(out.reason, 409)
  // The person's own changes and the request that now holds the question stay with the draft until Hax writes next.
  try { markDraftAskedChange(root, { requestId: request.id, nextRequestId: last, payload: mine, now }) } catch { /* the card still closes */ }
  return { channel: request.payload.channel, to: request.payload.to, subject: request.payload.subject ?? null, words: text }
}

/** Closed because the person asked for a change, recently enough that Hax is still writing the next one. */
const askedToChange = (r, now) => r.state === 'declined' && String(r.declined_reason ?? '').startsWith(CHANGE) && now.getTime() - Date.parse(r.declined_at) < DAY

/** An email about a job is part of that job's history, so it is written there when the person presses Send. */
function noteOnJob(root, sent) {
  if (!sent.app_id) return
  const p = paths(root)
  if (!readTimeline(p.timeline).events.some((e) => e.app_id === sent.app_id)) return
  append(p.timeline, {
    ts: sent.at, event: 'outreach/sent', app_id: sent.app_id, campaign_id: p.campaign.id, model_revision: modelRevision(root), by: 'owner', model: 'owner',
    channel: 'email', kind: 'email', recipient_role: 'not named', referenced_project: 'none', message_id: sent.message_id ?? sent.card,
    ...(sent.subject ? { subject: sent.subject } : {}), ...(sent.account ? { account: sent.account } : {}),
  }, { campaignId: p.campaign.id })
}

/**
 * Clears the copies of picked files that no card can still send: taken off, sent, discarded or run out. Only the copies
 * the card made go; the person's own files, CVs and documents are never touched. When in doubt it keeps them.
 */
export function clearCopies(root, { now = new Date() } = {}) {
  try {
    const view = readApprovals(root, { now })
    if (!view.valid) return []
    const cards = view.requests.filter((r) => r.type === 'send' && r.payload.channel === 'email')
    const needed = cards.filter((r, i) => r.state === 'pending' || r.state === 'active' || (askedToChange(r, now) && !cards.slice(i + 1).some((later) => twinOf(r.payload, later.payload))))
    let keptForDrafts = []
    try { keptForDrafts = draftKeptFiles(root) } catch { keptForDrafts = [] }
    const paths = new Set([...needed.flatMap((r) => (r.payload.files ?? []).map((f) => f.path)), ...keptForDrafts])
    const waitingFor = new Set(cards.filter((r) => r.state === 'pending').map((r) => r.id))
    return sweepCopies(root, (path, ids) => paths.has(path) || ids.some((id) => waitingFor.has(id)))
  } catch { return [] }
}

/** The last version of an email Hax is writing again: the card still waiting, or the one the person asked to have changed. */
export function changedCard(root, payload, { now = new Date() } = {}) {
  const view = readApprovals(root, { now })
  if (!view.valid) return null
  const last = view.requests.findLast((r) => r.type === 'send' && r.payload.channel === 'email' && twinOf(payload, r.payload))
  return last && (last.state === 'pending' || askedToChange(last, now)) ? last.payload : null
}

/** The files the person can add, one they picked from their computer, and one opened to be read. */
export const choices = (root, { id, now = new Date() } = {}) => attachable(root, { app_id: waiting(root, id, now).payload.app_id })
export function attach(root, { id, path = null, picked = null, now = new Date() } = {}) {
  if (waiting(root, id, now).payload.channel !== 'email') throw problem('a file can only go with an email')
  const file = picked ? keepPicked(root, picked) : fileRef(root, path)
  noteCopy(root, file.path, id, true)
  return file
}
/** A file taken off the card: its copy goes now unless the card as Hax wrote it, or another one, still has it. */
export function detach(root, { id, path, now = new Date() } = {}) {
  waiting(root, id, now)
  noteCopy(root, String(path ?? ''), id, false)
  return { removed: clearCopies(root, { now }).includes(path) }
}
export function readFile(root, { id, file, now = new Date() } = {}) {
  waiting(root, id, now)
  const [one] = filesFor(root, [file], { content: true })
  if (!one) throw problem('say which file to open')
  return { name: one.name, type: typeOf(one.name), base64: one.content.toString('base64') }
}

/** The email being answered, read from the mailbox when the person opens it. It is never copied into the record. */
export async function original(root, { id, mailbox, now = new Date() } = {}) {
  const { payload } = waiting(root, id, now)
  if (!payload.reply_to_message_id) throw problem('this is not a reply')
  const m = await (await mailbox(payload.account)).getMessage(payload.reply_to_message_id, { format: 'plain' })
  return { from: m.from, date: m.date, subject: m.subject, text: String(m.text ?? '').slice(0, 8000), view_url: m.view_url ?? null }
}

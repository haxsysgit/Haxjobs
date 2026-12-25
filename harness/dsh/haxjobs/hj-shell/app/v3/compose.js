// Plan 047 (owner, 23 December): the pure part of the compose card: what it says, and what the person has changed on it.
import { dayWords } from '../plan.js'

const str = (v) => (v === undefined || v === null ? '' : String(v))
const ADDRESS = /^[^\s@,<>"]+@[^\s@,<>"]+\.[^\s@,<>"]+$/
export const isAddress = (v) => ADDRESS.test(str(v).trim())
export const isCompose = (request) => request?.type === 'send' && Boolean(request.payload?.channel)

/** "Dana Smith <dana@example.test>" or an address, as a name a person would say. */
export function nameFrom(value) {
  const text = str(value).trim(), named = text.match(/^"?([^"<]+?)"?\s*<[^>]+>$/)
  return named ? named[1].trim() : text.replace(/[<>]/g, '')
}

export function composeView(request, now = new Date()) {
  const p = request?.payload ?? {}, email = p.channel === 'email', reply = p.replying ?? null
  const who = email ? (reply && p.to?.length === 1 && [reply.address].includes(p.to[0]) ? nameFrom(reply.from) : str(p.to?.[0])) : str(p.to)
  const more = email ? Math.max(0, (p.to?.length ?? 0) - 1) : 0
  return {
    email, who, site: str(p.site), page: /^https:\/\//.test(str(p.page)) ? p.page : null, from: str(p.from), why: str(p.why), problem: str(p.problem),
    title: email ? (reply ? `Your reply to ${who}` : `Your email to ${who}`) : `Your message to ${who}`,
    label: `${email ? (reply ? 'Reply' : 'Email') : 'Message'} to ${who}${more ? ` and ${more} more` : ''}`,
    files: p.files?.length ?? 0, text: str(email ? p.body : p.text), subject: str(p.subject),
    wrote: reply ? { name: nameFrom(reply.from), when: reply.date ? dayWords(reply.date, now) : '' } : null,
    send: email ? 'Send email' : 'Send message',
  }
}

export const startOf = (request) => {
  const p = request?.payload ?? {}
  return p.channel === 'email' ? { to: [...(p.to ?? [])], cc: [...(p.cc ?? [])], files: [...(p.files ?? [])], subject: str(p.subject), body: str(p.body) } : { text: str(p.text) }
}
/** Only what differs from Hax's version, or null when nothing does. */
export function editOf(request, draft) {
  const start = startOf(request), out = {}
  for (const [k, v] of Object.entries(start)) if (JSON.stringify(v) !== JSON.stringify(draft?.[k] ?? v)) out[k] = draft[k]
  return Object.keys(out).length ? out : null
}

/** What stands between this card and Send, in words, or null when it is ready. */
export function notReady(request, draft) {
  if (request?.payload?.channel !== 'email') return str(draft.text).trim() ? null : 'Write something first.'
  if (!draft.to.length) return 'Add someone to send it to.'
  const wrong = [...draft.to, ...draft.cc].find((a) => !isAddress(a))
  if (wrong) return `“${wrong}” is not a full email address.`
  return str(draft.body).trim() ? null : 'Write something first.'
}

/** A reply that goes anywhere but back to the person who wrote is worth a second look. */
export function elsewhere(request, draft) {
  const from = str(request?.payload?.replying?.address).toLowerCase()
  if (!from || !draft.to?.length || draft.to.some((a) => str(a).toLowerCase() === from)) return null
  return `This goes to ${draft.to[0]}, not to ${from}, the address that wrote to you.`
}

/** The words promise a file and none is there: worth saying before it goes, never a reason to stop it. */
export const forgotten = (draft) => !draft.files?.length && /\b(attach(?:ed|ment|ments|ing)?|enclosed)\b/i.test(str(draft.body)) ? 'The email mentions an attachment, but no file is on it.' : null

export const sizeWords = (n) => (n < 1048576 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1048576).toFixed(1)} MB`)
/** What the browser may show in a tab of its own. Anything that could run, such as a web page, is saved instead. */
export const opensInTab = (type) => /^(?:application\/pdf|image\/(?:png|jpeg)|text\/plain)$/.test(str(type))

/** The person's own words to Hax after a press, so the chat reads as they would say it. */
export function tellHax(kind, { channel, to, subject = null, words = '', edited = false, mine = null } = {}) {
  const what = `the ${channel} to ${Array.isArray(to) ? to.join(', ') : to}${subject ? ` (“${subject}”)` : ''}`
  return kind === 'change' ? `Please change ${what}: ${words}${mine ? `\n\nStart from my version:\n${mine}` : ''}` : `Yes, send ${what} now${edited ? ', with the changes I made' : ''}.`
}

/** Whether a waiting card opens by itself. What Hax is held up on always does; an email only when it is written while they
 *  are in the chat, never one that was already waiting when the window opened. */
const FRESH = 120000
const opened = Date.now()
export function opensItself(request, { inChat = false, now = Date.now(), since = opened } = {}) {
  if (!isCompose(request) || request.payload.channel !== 'email') return true
  const at = Date.parse(request.requested_at)
  return inChat && at + 1000 > since && now - at < FRESH
}

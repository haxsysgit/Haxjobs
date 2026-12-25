// Plan 011.5 M3: mail in its places. Read-only views over the kept mail records and the timeline, shaped for the
// places that show mail (A job, For you, People, Under the desk). Mail has no place of its own.
//
// What a message belongs to is decided in this order:
//   1. the timeline: a line written from this message (its `message_id`) names the job; strongest, because a person or
//      a checked run already settled it (many messages the matcher calls ambiguous were logged this way);
//   2. a decision (`mail decide`) or the matcher's own `matched` app_id;
//   3. otherwise the message is ambiguous (with the jobs it could be) or tied to no job.
//
// Privacy (Plan 033, rule 8): nothing here returns an email address, a message body or a link from a message. A
// sender is a display name and a domain; a message is its kind, date, subject and attachment count; `open_url` is
// Gmail's own web link for the thread without the person's address in it. Hax reads the text through mail_message.
import { paths } from '../root.mjs'
import { listRecords } from './store.mjs'
import { gmailViewUrl } from './provider.mjs'
import { readTimeline, effective } from '../timeline.mjs'

const DAY = 864e5
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** The kinds a person sees, in their words. noise never shows; unknown shows only where it is tied to a job. */
export const MAIL_KIND_LABEL = Object.freeze({
  acknowledged: 'Acknowledged', task: 'Task', intro_call: 'Intro call', interview: 'Interview', offer: 'Offer',
  rejection: 'Rejection', lead: 'A lead', unknown: 'Not sorted yet',
})
/** Kinds that ask something of the person: they can become a For you need. */
export const ANSWER_KINDS = Object.freeze(['interview', 'intro_call', 'offer', 'task'])
const REPLY_KINDS = new Set(['acknowledged', 'task', 'intro_call', 'interview', 'rejection', 'offer'])
/** How far back an unanswered message is still raised in For you. */
export const NEED_DAYS = 14

const dayOf = (iso) => (typeof iso === 'string' && /^\d{4}-\d{2}-\d{2}/.test(iso) ? iso.slice(0, 10) : null)
const dayWord = (day) => (day ? `${Number(day.slice(8, 10))} ${MONTHS[Number(day.slice(5, 7)) - 1]}` : null)
const ms = (iso) => { const t = Date.parse(String(iso ?? '')); return Number.isFinite(t) ? t : NaN }
const clean = (s, max = 160) => String(s ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max)
/**
 * The day a record shows under: its date, unless that is after the day it was fetched (a wrong Date header kept
 * before messageDate guarded it), then the fetch day.
 */
const recordDate = (r) => {
  const d = ms(r?.date), f = ms(r?.fetched_at)
  return Number.isFinite(d) && Number.isFinite(f) && d > f + DAY ? r.fetched_at : r?.date
}
/** Address local parts that are a system, not a person writing. */
const SYSTEM_SENDER = /^(no-?reply|do-?not-?reply|notifications?|notify|alerts?|mailer|bounce|info|hello|news|newsletter|updates?|support|team|jobs?|careers?|recruit(ment|ing)?|talent|hr|apply|applications?|hiring)([._+-]|\d|$)/i
/** Whether a record looks written by a person: not bulk, not the person's own, a non-system address, a two-word name. */
export function fromPerson(r) {
  if (!r || r.own === true || r.bulk === true) return false
  const local = String(r?.from?.address ?? '').split('@')[0]
  if (!local || SYSTEM_SENDER.test(local)) return false
  const name = clean(r?.from?.name, 80)
  if (ORG_WORDS.test(name)) return false
  return name.split(/[\s,]+/).filter((w) => /^\p{L}[\p{L}'.-]*$/u.test(w)).length >= 2
}
/** Words that make a sender's name a team or an organisation rather than a person. */
const ORG_WORDS = /\b(careers?|recruitment|recruiting|resourcing|talent|team|services?|support|association|alumni|university|college|office|summit|conference|limited|ltd|group|hr|jobs|customer|home office)\b/i
/** A sender's display words: their name, else the part of the domain a person recognises. */
const senderName = (from) => clean(from?.name, 80) || String(from?.domain ?? '').split('.').slice(-2, -1)[0] || 'Someone'

/** Gmail's thread link with no address in it (account 0); null for IMAP records, which have no Gmail thread id. */
export function openUrl(record) {
  if (!record?.gmail_id || !record?.thread_id) return null
  return gmailViewUrl(record.thread_id, { user: null })
}

/**
 * Everything the places need, read once: the records (noise left out unless asked), the timeline's effective events,
 * the lines written from mail by message_id, and each record's resolved job.
 */
export function loadMail(root, { withNoise = false } = {}) {
  const p = paths(root)
  let records = []
  try { records = listRecords(p.mail) } catch { records = [] }
  let events = []
  try { events = effective(readTimeline(p.timeline).events) } catch { events = [] }
  const logged = new Map()
  for (const e of events) if (typeof e.message_id === 'string' && e.message_id && e.app_id) logged.set(e.message_id, e)
  const kept = []
  for (const r of records) {
    const kind = r?.recognised?.kind ?? null
    if (!withNoise && (kind === 'noise' || r?.match?.status === 'skipped')) continue
    kept.push({ record: r, ...resolveJob(r, logged) })
  }
  return { records: kept, events, logged }
}

/** The job a record belongs to and how that is known: timeline, decided, matched, ambiguous or none. */
export function resolveJob(record, logged = new Map()) {
  const line = record?.message_id ? logged.get(record.message_id) : null
  if (line) return { app_id: line.app_id, how: 'timeline', line, among: [] }
  const m = record?.match ?? {}
  if (m.app_id && (m.status === 'matched' || m.status === 'decided' || m.decided_by)) {
    return { app_id: m.app_id, how: m.status === 'matched' ? 'matched' : 'decided', line: null, among: [] }
  }
  if (m.status === 'ambiguous') return { app_id: null, how: 'ambiguous', line: null, among: Array.isArray(m.among) ? [...m.among] : [] }
  return { app_id: null, how: 'none', line: null, among: [] }
}

/** One message as the places show it. */
function rowOf({ record: r, app_id, how, line }) {
  const kind = r?.recognised?.kind ?? 'unknown'
  const on = dayOf(recordDate(r))
  const deadline = dayOf(r?.recognised?.deadline)
  return {
    id: r.id,
    on,
    when: dayWord(on),
    kind,
    kind_label: MAIL_KIND_LABEL[kind] ?? MAIL_KIND_LABEL.unknown,
    subject: clean(r.subject),
    from: { name: senderName(r.from), domain: String(r?.from?.domain ?? '') },
    own: r.own === true,
    deadline,
    deadline_when: dayWord(deadline),
    attachments: Array.isArray(r.attachments) ? r.attachments.length : 0,
    app_id: app_id ?? null,
    how,
    logged: Boolean(line),
    open_url: openUrl(r),
  }
}

/**
 * A job's mail, oldest first: every kept message tied to it (by the timeline, a decision or a match), with its kind,
 * date, sender name and domain, subject, deadline and Gmail link. For A job's After part.
 */
export function mailForJob(root, appId, { loaded = null } = {}) {
  const { records } = loaded ?? loadMail(root)
  return records.filter((x) => x.app_id === appId).map(rowOf).sort((a, b) => String(a.on).localeCompare(String(b.on)) || a.id.localeCompare(b.id))
}

/**
 * Whether the timeline already answers this message: for its job (or, unplaced, any job it could be) a later outcome,
 * an interview booked, the job put aside, or a later reply of another kind; or a task whose deadline has passed.
 */
export function settled(row, at, events, now = new Date()) {
  if (row.kind === 'task' && row.deadline && ms(`${row.deadline}T23:59:00Z`) < now.getTime()) return true
  const after = ms(at)
  const apps = row.app_id ? [row.app_id] : row.among ?? []
  if (!apps.length || !Number.isFinite(after)) return false
  const later = events.filter((e) => apps.includes(e.app_id) && ms(e.ts) > after)
  if (later.some((e) => e.event === 'outcome/recorded' || e.event === 'interview/scheduled' || e.event === 'hold/set')) return true
  return later.some((e) => e.event === 'response/received' && e.kind && e.kind !== row.kind && e.kind !== 'acknowledged')
}

const NEED_TITLE = Object.freeze({
  interview: (who) => `Answer the interview invitation from ${who}`,
  intro_call: (who) => `Answer the intro call invitation from ${who}`,
  offer: (who) => `Answer the offer from ${who}`,
  task: (who) => `Do the task ${who} sent`,
})

/**
 * Mail that asks something of the person and is not in the timeline yet: an interview or intro call to answer, an
 * offer, a task with its deadline. A message already logged is left to the timeline's own need (today's
 * consultations), so nothing shows twice. Only messages tied to a job, or ambiguous between jobs, from the last
 * NEED_DAYS days; an unplaced message is Hax's to sort (mail review), not the person's. Raw needs, for foryou().
 */
export function mailNeeds(root, { now = new Date(), loaded = null } = {}) {
  const { records, events } = loaded ?? loadMail(root)
  const since = now.getTime() - NEED_DAYS * DAY
  const out = []
  for (const x of records) {
    const kind = x.record?.recognised?.kind
    if (!ANSWER_KINDS.includes(kind)) continue
    if (x.how === 'none' || x.line || x.record.own === true) continue
    if (!(ms(recordDate(x.record)) >= since)) continue
    const row = { ...rowOf(x), among: x.among }
    if (settled(row, recordDate(x.record), events, now)) continue
    const who = row.from.name
    const due = kind === 'task' && row.deadline ? `${row.deadline}T23:59:00Z` : null
    out.push({
      id: `mail:${row.id}`,
      kind: 'errand',
      title: NEED_TITLE[kind](who),
      work: row.subject || row.kind_label,
      app_id: row.app_id,
      say: row.app_id
        ? `${row.kind_label} from ${who}, ${row.when}: "${row.subject}".`
        : `${row.kind_label} from ${who}, ${row.when}: "${row.subject}". It could be one of ${row.among.length} jobs; Hax will tie it to the right one.`,
      more: null,
      meanwhile: null,
      due,
      when: null,
      answers: [
        // Stand-in answers until Hax words the card itself (need_frame): get help first, read the message second.
        kind === 'task'
          ? { label: 'Show me what it asks', reply: `Read the task from ${who} ("${row.subject}") and tell me what it asks and by when.`, primary: true }
          : { label: 'Help me reply', reply: `Read the message from ${who} ("${row.subject}"), tell me what it asks, and draft a reply for me to check. Send nothing.`, primary: true },
        ...(row.open_url ? [{ label: 'Open the email', reply: null, primary: false, open: row.open_url }] : []),
        { label: 'Done', reply: `Done: ${row.subject || row.kind_label}.`, primary: false },
      ],
      reply_hint: null,
      go: row.app_id ? { place: 'job', app_id: row.app_id } : null,
      urgentReplyKind: kind === 'task' ? null : kind,
      mail: { kind, how: row.how },
    })
  }
  return out
}

/**
 * People who wrote in person (fromPerson: not bulk, not a no-reply or team address, a person's name): each sender by
 * name and domain, how many messages and of what kinds, the last one, and the jobs their mail is tied to. For People;
 * no address leaves here.
 */
export function mailPeople(root, { loaded = null } = {}) {
  const { records } = loaded ?? loadMail(root)
  const people = new Map()
  for (const x of records) {
    const r = x.record
    if (!fromPerson(r)) continue
    const domain = String(r?.from?.domain ?? '')
    const name = senderName(r.from)
    const key = `${name.toLowerCase()}|${domain}`
    const row = rowOf(x)
    const p = people.get(key) ?? { id: `mail-sender:${domain}:${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`, name, domain, messages: 0, kinds: {}, last_on: null, last_subject: null, apps: [] }
    p.messages += 1
    p.kinds[row.kind] = (p.kinds[row.kind] ?? 0) + 1
    if (!p.last_on || String(row.on) >= p.last_on) { p.last_on = row.on; p.last_subject = row.subject }
    if (row.app_id && !p.apps.includes(row.app_id)) p.apps.push(row.app_id)
    people.set(key, p)
  }
  return [...people.values()]
    .map((p) => ({ ...p, last_when: dayWord(p.last_on), apps: p.apps.sort() }))
    .sort((a, b) => String(b.last_on).localeCompare(String(a.last_on)) || a.name.localeCompare(b.name))
}

/**
 * Plan 035: one mail summary, shared by brief, mail activity and the For you donut. `to_decide` is the union of the
 * three things that need Hax or the person: unknown kinds (`unsorted`), reply kinds whose match is not settled
 * (`unmatched_replies`), and rule-flagged suspicious messages (`suspicious`). `ambiguous` and `tied` are placement flags
 * that can overlap those; they are reported separately, never added to `to_decide`.
 */
export function mailSummary(root, { loaded = null } = {}) {
  const { records } = loaded ?? loadMail(root, { withNoise: true })
  const out = { records: records.length, noise: 0, non_noise: 0, tied: 0, by_timeline: 0, logged: 0, ambiguous: 0, unsorted: 0, unmatched_replies: 0, suspicious: 0, to_decide: 0 }
  for (const x of records) {
    const r = x.record
    const kind = r?.recognised?.kind ?? null
    const match = r?.match?.status ?? null
    const isNoise = kind === 'noise' || match === 'skipped'
    const ruleSuspicious = Boolean(r?.recognised?.suspicious && String(r?.recognised?.decided_by ?? 'rule:').startsWith('rule:'))
    const unmatchedReply = REPLY_KINDS.has(kind) && Boolean(match) && !['matched', 'confirmed'].includes(match)
    const unknown = !kind || kind === 'unknown'
    if (isNoise) { out.noise++; continue }
    out.non_noise++
    if (x.app_id) out.tied++
    if (x.how === 'timeline') out.by_timeline++
    if (x.line) out.logged++
    if (x.how === 'ambiguous') out.ambiguous++
    if (unknown) out.unsorted++
    if (unmatchedReply) out.unmatched_replies++
    if (ruleSuspicious) out.suspicious++
    if (unknown || unmatchedReply || ruleSuspicious) out.to_decide++
  }
  return out
}

/**
 * What Hax did with mail, by the day a message arrived: how many were kept, sorted into kinds, tied to a job (and
 * how), in the timeline, and waiting for Hax to sort. For Under the desk. `since` is a day (YYYY-MM-DD).
 */
export function mailActivity(root, { since = null, loaded = null } = {}) {
  const { records } = loaded ?? loadMail(root, { withNoise: true })
  const days = new Map()
  for (const x of records) {
    const on = dayOf(recordDate(x.record))
    if (!on || (since && on < since)) continue
    const d = days.get(on) ?? { on, when: dayWord(on), read: 0, noise: 0, kinds: {}, tied: 0, by_timeline: 0, logged: 0, ambiguous: 0, unsorted: 0, unmatched_replies: 0, suspicious: 0, to_decide: 0 }
    const kind = x.record?.recognised?.kind ?? null
    const match = x.record?.match?.status ?? null
    d.read += 1
    if (kind === 'noise' || match === 'skipped') { d.noise += 1; days.set(on, d); continue }
    d.kinds[kind ?? 'unknown'] = (d.kinds[kind ?? 'unknown'] ?? 0) + 1
    const unknown = !kind || kind === 'unknown'
    const unmatchedReply = REPLY_KINDS.has(kind) && Boolean(match) && !['matched', 'confirmed'].includes(match)
    const ruleSuspicious = Boolean(x.record?.recognised?.suspicious && String(x.record?.recognised?.decided_by ?? 'rule:').startsWith('rule:'))
    if (x.app_id) d.tied += 1
    if (x.how === 'timeline') d.by_timeline += 1
    if (x.line) d.logged += 1
    if (x.how === 'ambiguous') d.ambiguous += 1
    if (unknown) d.unsorted += 1
    if (unmatchedReply) d.unmatched_replies += 1
    if (ruleSuspicious) d.suspicious += 1
    if (unknown || unmatchedReply || ruleSuspicious) d.to_decide += 1
    days.set(on, d)
  }
  const list = [...days.values()].sort((a, b) => b.on.localeCompare(a.on))
  const total = list.reduce((t, d) => {
    for (const k of ['read', 'noise', 'tied', 'by_timeline', 'logged', 'ambiguous', 'unsorted', 'unmatched_replies', 'suspicious', 'to_decide']) t[k] += d[k]
    return t
  }, { read: 0, noise: 0, tied: 0, by_timeline: 0, logged: 0, ambiguous: 0, unsorted: 0, unmatched_replies: 0, suspicious: 0, to_decide: 0 })
  return { since, total, days: list }
}

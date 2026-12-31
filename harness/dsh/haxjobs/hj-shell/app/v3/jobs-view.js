// Plan 047 (owner, 24 December: "no one wants to keep clicking and checking each job individually"): what the Jobs page
// says, worked out from the jobs reads. Decisions come first and are answered in place; replies next; what is out there
// is counted and listed only as far as it helps. Pure functions; nothing is invented.
import { actionsOf, rowAge, shortPay, shortPlace } from './job.js'

const clean = (v) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '')
const list = (v) => (Array.isArray(v) ? v : [])
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/** The lists behind the page, each opened from its count. `found` waits on Hax's check, not on the person. */
export const LISTS = Object.freeze({
  found: { load: 'new', title: 'New finds', about: 'Found by the watch. Hax checks each one before it asks you anything.', empty: 'No new finds waiting to be checked.' },
  sent: { load: 'sent', title: 'Sent', about: 'Out with the employer, newest first.', empty: 'Nothing sent yet.' },
  back: { load: 'back', title: 'Replies', about: 'Employers who have answered.', empty: 'No replies yet.' },
  later: { load: 'later', title: 'Kept for later', about: 'Jobs you wanted to come back to.', empty: 'Nothing kept for later.' },
  aside: { load: 'aside', title: 'Put aside', about: 'Not for you. Any of them can come back.', empty: 'Nothing put aside.' },
})

const closesAt = (row) => { const t = Date.parse(String(row?.closes ?? '')); return Number.isFinite(t) ? t : null }

/** Days until a job closes, or null when it says no date or the date has gone. */
export function closesIn(row, now = Date.now()) {
  const t = closesAt(row)
  return t === null || t < now ? null : Math.ceil((t - now) / 86400000)
}

/** The jobs that want a yes or no: ready to go first, then the checked ones, each by what closes soonest. */
export function decisions({ ready = [], worth = [] } = {}, busy = () => false, now = Date.now()) {
  const rank = (r) => (clean(r.stage).toLowerCase() === 'packed' ? 0 : 1)
  const soon = (r) => { const t = closesAt(r); return t !== null && t >= now ? t : Infinity }
  return [...list(ready), ...list(worth)]
    .filter((r) => r?.app_id && !r.ended && !busy(r.app_id) && !/^kept for later/i.test(clean(r.answer)) && clean(r.stage).toLowerCase() !== 'drafted')
    .sort((a, b) => rank(a) - rank(b) || (soon(a) === soon(b) ? 0 : soon(a) - soon(b)) || (Number(b.score) || 0) - (Number(a.score) || 0))
}

/** The top of the page: what wants an answer, then the rest of the search in a quieter line. */
export function jobsLine({ decide = 0, back = 0, sent = 0, working = 0, fresh = 0 } = {}) {
  const lead = decide
    ? `${plural(decide, 'job')} ${decide === 1 ? 'wants' : 'want'} your answer`
    : fresh
      ? `${plural(fresh, 'new role')} to check`
      : working
        ? 'Hax is checking your next role'
        : back
          ? `${plural(back, 'reply')} ${back === 1 ? 'is' : 'are'} in`
          : 'Your job queue is clear'
  return {
    lead,
    rest: [
      working && !(lead === 'Hax is checking your next role') ? `Hax is working on ${working}.` : '',
      fresh && !lead.startsWith(`${fresh} new `) ? `${fresh} new ${fresh === 1 ? 'role' : 'roles'} not checked yet.` : '',
      back && !(lead === `${plural(back, 'reply')} ${back === 1 ? 'is' : 'are'} in`) ? `${plural(back, 'employer')} ${back === 1 ? 'has' : 'have'} replied.` : '',
      sent ? `${sent} ${sent === 1 ? 'is' : 'are'} out waiting.` : '',
    ].filter(Boolean).join(' '),
  }
}

/** What the card asks, in one question. */
export const askOf = (row) => (clean(row?.stage).toLowerCase() === 'packed' ? 'Ready to go. Shall I apply?' : 'Worth applying for?')

/** Where, pay and closing date, each once, closing marked when it is near. */
export function cardFacts(row, now = Date.now()) {
  const days = closesIn(row, now)
  const out = [shortPlace(row?.place), shortPay(row?.pay)].filter(Boolean).map((text) => ({ text, soon: false }))
  if (days !== null && clean(row?.closes_when)) out.push({ text: days <= 1 ? (days <= 0 ? 'Closes today' : 'Closes tomorrow') : clean(row.closes_when), soon: days <= 3 })
  return out
}

/** The buttons of a job in a list: what would move it, never the ones that open a run by surprise. */
export function rowActions(row, which) {
  const all = actionsOf(row)
  if (which === 'aside') return all.filter((a) => a.id === 'restore').map((a) => ({ ...a, label: 'Bring back' }))
  if (which === 'found') return all.filter((a) => a.id === 'aside')
  if (which === 'later') return [{ id: 'not_later', label: 'Bring back', op: 'not_later', kind: 'instant' }, ...all.filter((a) => a.id === 'aside')]
  return []
}

/** A list in quiet stretches of time, so a long one can be read at a glance. */
export function stretches(rows, today = new Date()) {
  const groups = [['This week', 7], ['The week before', 14], ['This month', 31], ['Longer ago', Infinity]].map(([label, upTo]) => ({ label, upTo, rows: [] }))
  for (const row of list(rows)) {
    const m = /(\d+) days? ago/.exec(rowAge(row, today).title)
    const days = m ? Number(m[1]) : /today/.test(rowAge(row, today).title) ? 0 : Infinity
    groups.find((g) => days < g.upTo || g.upTo === Infinity).rows.push(row)
  }
  return groups.filter((g) => g.rows.length)
}

/** Rows whose employer, role, place or family holds every word typed. */
export function findRows(rows, typed) {
  const words = clean(typed).toLowerCase().split(' ').filter(Boolean)
  if (!words.length) return list(rows)
  return list(rows).filter((r) => { const all = [r.company, r.role, r.place, r.path_name].map(clean).join(' ').toLowerCase(); return words.every((w) => all.includes(w)) })
}

const day = (v) => clean(v).slice(0, 10)
const subjectKey = (v) => clean(v).replace(/^(?:(?:re|fwd?|fw)\s*:\s*|\[external\]\s*)+/i, '').toLowerCase()

/** An event as the person would say it: their own quoted words and the date they were typed stay in the record. */
function eventWords(e) {
  const text = (clean(e.text) || clean(e.kind)).replace(/\s*Owner, \d{4}-\d{2}-\d{2}:.*$/, '').replace(/\.$/, '')
  const offer = /^Offer: (accepted|declined)\b/i.exec(text) ?? /^\w+: Offer (accepted|declined) by the owner/i.exec(text)
  return offer ? (offer[1].toLowerCase() === 'accepted' ? 'You accepted the offer' : 'You turned the offer down') : text
}

/**
 * One story of a job, newest first, each thing told once. The short line, the fuller event and the email can all record
 * the same moment: the email wins, because it can be opened, then the fuller event, then the line.
 */
export function jobStory({ story = [], after = [], mail = [] } = {}) {
  let lines = list(story).map((s, i) => ({ key: `s${i}`, on: day(s.on), when: clean(s.when), text: clean(s.text), rank: i })).filter((s) => s.text)
  // Kept for later and taken back on the same day is nothing that happened.
  for (let at; (at = lines.findIndex((s, i) => /^no longer kept/i.test(s.text) && lines[i - 1]?.on === s.on && /^kept for later/i.test(lines[i - 1].text))) > 0;) lines.splice(at - 1, 2)
  const drop = (test) => { const at = lines.findIndex(test); if (at >= 0) lines = lines.filter((_, i) => i !== at) }
  const events = [], bySubject = new Map()
  for (const [i, e] of list(after).entries()) {
    const text = eventWords(e)
    if (!text) continue
    drop((s) => s.text === clean(e.text) || (s.on === day(e.on) && ((e.event === 'interview/scheduled' && /^interview scheduled/i.test(s.text)) || (e.event === 'outcome/recorded' && /^offer/i.test(s.text) && /offer/i.test(text)))))
    if (e.subject) bySubject.set(subjectKey(e.subject), text)
    events.push({ key: `e${i}`, on: day(e.on), when: clean(e.when), text, subject: subjectKey(e.subject), rank: 100 + i })
  }
  const mails = [], seen = new Set()
  for (const [i, m] of list(mail).entries()) {
    const subject = subjectKey(m.subject), once = `${day(m.on)}|${subject}`
    if (seen.has(once)) continue
    seen.add(once)
    const said = bySubject.get(subject) || (m.kind === 'unknown' ? '' : clean(m.kindLabel))
    const title = clean(m.subject).replace(/^(?:(?:re|fwd?|fw)\s*:\s*|\[external\]\s*)+/i, '')
    mails.push({ key: `m${m.id ?? i}`, on: day(m.on), when: clean(m.when), text: said || title, more: said ? title : '', from: clean(m.fromName), url: m.url, mail: true, subject, deadline: clean(m.deadlineWhen) || clean(m.deadline), rank: 200 - i })
  }
  const kept = events.filter((e) => !e.subject || !mails.some((m) => m.subject === e.subject))
  return [...lines, ...kept, ...mails].sort((a, b) => (a.on === b.on ? b.rank - a.rank : a.on < b.on ? 1 : -1))
}

/** What happens next with a job, from its plan: the step, who does it, and whether it needs a yes. */
export function nextStep(path) {
  const step = list(path?.steps).find((s) => s && !['done', 'skipped'].includes(String(s.status || 'pending')))
  if (!step) return null
  const actor = String(step.actor || '').toLowerCase()
  const label = clean(step.label).split(/;\s+/)[0]
  if (!label) return null
  return { label, yours: ['owner', 'you'].includes(actor) || step.status === 'waiting_owner', asks: Boolean(step.approval), blocked: step.status === 'blocked' }
}

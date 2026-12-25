// Plan 047 step 4: what the Team page says, worked out from the reads and DSH's session list. No React here. The page
// answers three questions in this order: does anything need me, who is working on what, and what got done.
import { agentOfSession, agentRows } from '../agent-chats.js'
import { doingWords } from './team.js'
import { needWords } from './need-actions.js'
import { dateFormat } from '../when.js'

const words = (v) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '')
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
const london = (options) => { const f = dateFormat('en-GB', { timeZone: 'Europe/London', ...options }); return (v) => { const d = new Date(v); return Number.isNaN(d.getTime()) ? '' : f.format(d) } }
export const clock = london({ hour: '2-digit', minute: '2-digit', hour12: false })
const weekday = london({ weekday: 'long' })
const shortDay = london({ day: 'numeric', month: 'long' })
export const listOf = (names) => (names.length < 2 ? names[0] ?? '' : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`)

/** A job in the fewest words that still say which one it is. */
export const jobShort = (job) => words(job?.company) || words(job?.role) || 'A job'
export const jobLong = (job) => (words(job?.role) && words(job?.company) ? `${words(job.role)} at ${words(job.company)}` : jobShort(job))

export const STAGES = Object.freeze(['Found', 'Checked', 'Preparing', 'Sent', 'Reply'])
export const PART_WORDS = Object.freeze(['Advert saved', 'Checked for you', 'CV written for it', 'Ready to send', 'Sent'])
export const PART_DOING = Object.freeze(['Saving the advert', 'Checking it', 'Writing the CV', 'Getting it ready to send', 'Sending it'])

/** The five lines of a job's sheet: done, being written now (pen), waiting for the person (gap) or still to do. */
export function sheetLines(job) {
  const parts = Array.isArray(job?.parts) ? job.parts : []
  const next = parts.findIndex((p) => !p)
  return PART_WORDS.map((_, i) => (parts[i] ? 'done' : i !== next ? '' : job.yours && !job.working ? 'gap' : job.working ? 'pen' : ''))
}

const REPLY = { rejection: 'They said no', interview: 'Invited you to an interview', intro_call: 'Invited you to a call', screen: 'Invited you to a call', task: 'Sent you a task', offer: 'Made you an offer', reply: 'Wrote back' }
const OUTCOME = { rejection: 'They said no', withdrawn: 'You withdrew', ghosted: 'No answer', offer: 'Made you an offer' }
/** What a job is waiting for, in one short line. */
export function jobNext(job) {
  if (job.group === 'done') return OUTCOME[job.outcome] ?? REPLY[job.reply] ?? 'Finished'
  if (job.stage >= 4) return REPLY[job.reply] ?? 'They replied'
  if (job.stage === 3) return job.sent_at ? `Sent ${shortDay(job.sent_at)}, no answer yet` : 'No answer yet'
  if (job.working) return 'Being worked on now'
  if (job.yours) return 'Needs your yes'
  // Older records say it in the app's own terms.
  if (job.stage === 2) return /^Track agent/i.test(words(job.next)) ? 'Being prepared' : words(job.next) || 'Being prepared'
  return 'Not started yet'
}
const WEEK = 7 * 86400e3

/** What a running chat is on right now, from its own plan and steps: the step in words, how many are done, since when. */
export function liveOf(task) {
  const steps = (Array.isArray(task?.steps) ? task.steps : []).map((s) => ({ text: words(s?.text), state: s?.status === 'completed' ? 'done' : s?.status === 'in_progress' ? 'now' : 'next' })).filter((s) => s.text)
  const at = (Array.isArray(task?.steps) ? task.steps : []).find((s) => s?.status === 'in_progress')
  const last = (at?.actions?.length ? at.actions : steps.length ? [] : task?.before?.actions ?? []).at(-1)
  const detail = last ? doingWords(last) : ''
  const text = steps.find((s) => s.state === 'now')?.text || detail || 'Thinking'
  return { text, detail: detail === text ? '' : detail, steps, done: steps.filter((s) => s.state === 'done').length, since: Number(task?.turnAt) || null }
}

/** Hax and the agents, with one state each: asks, working, new, rest or paused. Hax leads; the order of the rest never moves, so each keeps its line. */
export function teamRows({ team = null, list = null, statuses = null, read = null, needs = [], approvals = [], next = '', now = Date.now() } = {}) {
  const status = (s) => (typeof statuses?.get === 'function' ? statuses.get(s.id) : statuses?.[s.id])
  const running = (s) => Boolean(status(s)?.running ?? s.running)
  const taskOf = (s) => s?.projectionValues?.['haxjobs.task'] ?? list?.projectionsBySession?.[s?.id]?.values?.['haxjobs.task'] ?? null
  const sessions = Object.values(list?.byId ?? {}).filter(Boolean)
  const jobs = read?.jobs ?? [], theirs = read?.theirs ?? {}
  const week = (read?.story ?? []).filter((i) => now - Date.parse(i.until) <= WEEK)
  const wanted = [...approvals.map((a) => ({ app_id: a.app_id, title: 'Waiting for your yes' })), ...needs]
  const row = (who, chat) => {
    const { id } = who, lead = id === 'hax'
    const belongs = (sid) => (lead ? String(sid ?? '').startsWith('session-') : agentOfSession(sid) === id)
    const need = lead ? null : wanted.find((n) => n.app_id && theirs[n.app_id] === id)
    const mine = jobs.filter((j) => j.agent === id), at = mine.find((j) => j.working)
    const chatNow = sessions.find((s) => s.origin !== 'subagent' && running(s) && belongs(s.id))
    const state = chat === 'paused' ? 'paused' : chat === 'asks' ? 'asks' : chat === 'working' || at || chatNow ? 'working' : need ? 'asks' : chat === 'new' ? 'new' : 'rest'
    const live = chatNow ? liveOf(taskOf(chatNow)) : at ? { text: 'Being worked on', detail: '', steps: [], done: 0, since: null } : null
    const about = at ?? jobs.find((j) => j.app_id === taskOf(chatNow)?.item) ?? null
    const did = (kind) => week.filter((i) => i.from === id && i.kind === kind).reduce((n, i) => n + i.jobs.length, 0)
    return {
      ...who, state, live, about, need: need ? { ...need, title: chat === 'asks' ? 'Has a question for you in its chat' : needWords(need).title } : chat === 'asks' ? { title: 'Has a question for you in its chat' } : null,
      says: { asks: 'Needs you', working: 'Working now', new: 'New reply for you', paused: 'Paused by you', rest: lead ? 'Leads your search' : mine.length ? 'Resting' : 'No jobs yet' }[state],
      jobs: mine.filter((j) => j.group === 'open').length, waiting: mine.filter((j) => j.group === 'wait').length,
      week: { checked: did('check'), sent: did('send'), heard: did('yes') + did('no') },
      helpers: sessions.filter((s) => s.origin === 'subagent' && belongs(s.parentId) && running(s)).map((s) => ({ id: s.id, name: words(s.title ?? s.displayTitle) || 'A helper', live: liveOf(taskOf(s)) })),
      next: lead ? next : '',
    }
  }
  return [row({ id: 'hax', name: 'Hax', role: 'Leads your search' }, ''), ...agentRows({ team, list, statuses }).map((a) => row({ id: a.id, name: a.name, role: a.role, look: a.look, tone: a.tone }, a.state))]
}

export function teamLine(rows, needs) {
  const busy = rows.filter((r) => r.state === 'working')
  if (rows.length < 2) return 'Hax and no agents yet'
  return [needs ? `${needs} ${needs === 1 ? 'thing needs' : 'things need'} you` : '', busy.length ? `${listOf(busy.map((r) => r.name))} working` : 'nobody working right now'].filter(Boolean).join(', ').replace(/^./, (c) => c.toUpperCase())
}

/** The week in one line, only the parts that happened. */
export function weekLine(read, now = Date.now()) {
  const items = (read?.story ?? []).filter((i) => now - Date.parse(i.until) <= WEEK), n = (kinds) => items.filter((i) => kinds.includes(i.kind)).reduce((sum, i) => sum + i.jobs.length, 0)
  const parts = [[n(['check']), 'checked'], [n(['send']), 'sent'], [n(['yes', 'no']), 'heard back']].filter(([c]) => c).map(([c, w]) => `${c} ${w}`)
  return parts.length ? `In the last 7 days: ${listOf(parts)}` : ''
}

/** One thing that happened, in words. `title` and `sub` fit on its mark; `says` is the whole sentence. */
export function itemWords(item, { names = {}, read = null } = {}) {
  const name = (id) => (id === 'person' ? 'You' : names[id] ?? (id === 'hax' ? 'Hax' : 'An agent no longer on your team'))
  const job = (id) => read?.named?.[id] ?? read?.jobs?.find((j) => j.app_id === id) ?? null
  const ids = item.jobs ?? [], n = ids.length, first = jobShort(job(ids[0])), who = name(item.from)
  const some = n === 1 ? first : n ? `${first} and ${n - 1} more` : ''
  if (item.kind === 'check') {
    const kept = ids.filter((id) => job(id)?.kept).length
    const sub = n === 1 ? first : kept ? `Kept ${kept}` : 'Kept none'
    return { title: n === 1 ? (kept ? 'Kept a job' : 'Left one out') : `Checked ${n} jobs`, sub, says: `${who} checked ${plural(n, 'job')} and kept ${kept || 'none'}` }
  }
  if (item.kind === 'pack') return { title: n === 1 ? 'Got one ready' : `Got ${n} ready`, sub: some, says: `${who} got ${some} ready to send` }
  if (item.kind === 'send') return { title: n === 1 ? 'Sent one' : `Sent ${n}`, sub: some, says: `${plural(n, 'application')} sent: ${some}` }
  if (item.kind === 'no') return { title: n === 1 ? 'Said no' : `${n} said no`, sub: some, says: `${some} said no` }
  if (item.kind === 'yes') {
    const say = REPLY[item.replies?.[ids[0]]] ?? 'They wrote back'
    return { title: n === 1 ? say.replace(/^(Invited you to|Sent you|Made you) /, '').replace(/^./, (c) => c.toUpperCase()) : `${n} wrote back`, sub: some, says: n === 1 ? `${first}: ${say.replace(/^./, (c) => c.toLowerCase())}` : `${some} wrote back` }
  }
  const to = (item.to ?? []).filter((id) => id !== item.from), text = words(item.text).replace(/^Waiting for your yes, and it runs out on [^:]*\d{2}:\d{2}: /, 'Asked for your yes: ')
  if (item.kind === 'hand') return { title: item.how === 'taken' ? 'Took a job' : `${item.how === 'offered' ? 'Offered' : 'Gave'} ${to.length ? listOf(to.map(name)) : 'it'} a job`, sub: n ? first : text, says: `${who} ${item.how === 'offered' ? 'offered' : item.how === 'taken' ? 'took over' : 'gave'} ${to.length && item.how !== 'taken' ? `${listOf(to.map(name))} ` : ''}${n ? first : 'a job'}`, text }
  return { title: to.length ? `To ${listOf(to.map(name))}` : 'Note', sub: text, says: to.length ? `${who} to ${listOf(to.map(name))}` : `${who} left a note`, text }
}

/** "Today", "Yesterday", or the day's name and number. */
export function dayWords(day, today) {
  const gap = Math.round((Date.parse(today) - Date.parse(day)) / 86400e3)
  return gap === 0 ? 'Today' : gap === 1 ? 'Yesterday' : gap < 7 ? `${weekday(day)} ${Number(day.slice(8))}` : shortDay(day)
}

/**
 * Where each mark stands: a line per person of the team, time running to the right. A mark never stands before an earlier
 * one, and two may share a place when they are on different lines. A message or a job passed on has a line drawn to whoever
 * it was for, so it also takes the places the line crosses.
 */
export function laneLayout(story = [], rows = [], today = '') {
  const line = new Map(rows.map((r, i) => [r.id, i])), marks = [], days = [], links = []
  let at = -1, taken = new Set()
  for (const item of story) {
    const lane = line.get(item.from) ?? 0, to = (item.to ?? []).map((id) => line.get(id)).filter((l) => l !== undefined && l !== lane)
    const low = Math.min(lane, ...to), needs = Array.from({ length: Math.max(lane, ...to) - low + 1 }, (_, i) => low + i)
    if (days.at(-1)?.day !== item.day) { at += 1; taken = new Set(); days.push({ day: item.day, label: dayWords(item.day, today), from: at, to: at }) } else if (needs.some((l) => taken.has(l))) { at += 1; taken = new Set() }
    for (const l of needs) taken.add(l)
    days.at(-1).to = at
    marks.push({ item, lane, at })
    for (const l of to) links.push({ id: `${item.id}-${l}`, item: item.id, at, from: lane, to: l, kind: item.kind })
  }
  return { marks, days, links, places: at + 1 }
}

/** The jobs as columns, in the order a job goes through them. Whatever needs the person's yes stands first in its column. */
export const COLUMNS = Object.freeze([['found', 'To start'], ['ready', 'Getting ready'], ['sent', 'Sent, waiting'], ['heard', 'Heard back'], ['done', 'Finished this week']])
export function boardOf(all = []) {
  // A record with neither an employer nor a role is not a job anyone could recognise (a person filed under a job's id).
  const jobs = all.filter((j) => words(j?.company) || words(j?.role))
  const column = (j) => (j.group === 'done' ? 'done' : j.stage >= 4 ? 'heard' : j.stage === 3 ? 'sent' : j.stage === 2 ? 'ready' : 'found')
  return COLUMNS.map(([id, label]) => ({ id, label, jobs: jobs.filter((j) => column(j) === id).sort((a, b) => Number(Boolean(b.yours && !b.working)) - Number(Boolean(a.yours && !a.working))) }))
}

/** Agents Hax suggests, each with the suggestion it came in. */
export const suggested = (proposals = []) => proposals.filter((p) => p.kind === 'team' || p.kind === 'add').flatMap((p) => (p.agents ?? []).map((agent) => ({ proposal: p, agent })))
const tokens = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}m` : n >= 1000 ? `${Math.round(n / 1000)}k` : String(n))
/** The technical line, for people who switched it on. Nothing is said that the chat's log does not hold. */
export function techWords(use) {
  if (!use || (!use.model && !use.replies)) return ['Not used today']
  return [use.model, use.full === null || use.full === undefined ? null : `Chat ${use.full}% full`, use.replies ? `${tokens(use.read)} tokens read, ${tokens(use.written)} written today` : 'Not used today'].filter(Boolean)
}

// Network's view shaping (owner, 2026-12-15). Network is everyone Hax knows or reaches for the person: the people behind
// their jobs (each tied to its job) and the people from the networking Hax does for them (events, LinkedIn, recruiters,
// communities). It opens on People, as a working view of whose move it is. Pure functions over shapeNetwork's output
// and the way-in read; Network.jsx only arranges what this returns.
import { WAY_STEPS, shapeNetwork } from './network-shape.mjs'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** "2026-11-23T18:59:29Z" or "2026-11-23" becomes "23 Nov"; anything else is empty. */
export function day(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''))
  return m ? `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]}` : ''
}

const daysBetween = (from, to) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000)

/** When a step is due, in words: "6 days late", "today", "tomorrow", "in 3 days". Empty without both dates. */
export function dueWords(due, today) {
  if (!due || !today) return ''
  const n = daysBetween(today, due)
  if (Number.isNaN(n)) return ''
  if (n < 0) return n === -1 ? '1 day late' : `${-n} days late`
  if (n === 0) return 'today'
  return n === 1 ? 'tomorrow' : `in ${n} days`
}

/** The due as a mark for a list row: today, tomorrow, 2d late, in 3d. */
export function dueMark(due, today) {
  return dueWords(due, today).replace(/^(\d+) days? late$/, '$1d late').replace(/^in (\d+) days$/, 'in $1d')
}

/** A job title from an app id the roles read does not know: "2026-11-17-brio-logic-ai-recruiter" at Brio Logic is "AI recruiter". */
export function titleFromAppId(appId, company) {
  let s = String(appId || '').replace(/^\d{4}-\d{2}-\d{2}-/, '')
  const slug = String(company || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  if (slug && s.startsWith(`${slug}-`)) s = s.slice(slug.length + 1)
  const words = s.split('-').filter(Boolean).map((w) => (/^(ai|ml|it|ui|ux|hr|bi|qa|llm)$/.test(w) ? w.toUpperCase() : w))
  if (!words.length) return ''
  const text = words.join(' ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** Two-letter marks: "Checkout.com" is "CC", "Dan Mason" is "DM". */
export function initials(s) {
  return String(s || '?').replace(/[^A-Za-z0-9 ]/g, ' ').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?'
}

/** Whose move it is, in the order the list shows them. Closed (and binned) is folded at the bottom. */
export const SECTIONS = Object.freeze([
  Object.freeze({ key: 'due', label: 'Due now' }),
  Object.freeze({ key: 'talking', label: 'Talking' }),
  Object.freeze({ key: 'waiting', label: 'Waiting on them' }),
  // 033 owner day: a step more than a week late is not "now" any more; it waits folded until Hax or he picks it up.
  Object.freeze({ key: 'stale', label: 'Over a week late', folded: true }),
  Object.freeze({ key: 'start', label: 'Not reached yet' }),
  Object.freeze({ key: 'closed', label: 'Closed' }),
])

/** The source filter over the people list. A person can match more than one. */
export const FILTERS = Object.freeze([
  Object.freeze({ id: 'all', label: 'Everyone' }),
  Object.freeze({ id: 'jobs', label: 'From jobs' }),
  Object.freeze({ id: 'linkedin', label: 'LinkedIn' }),
  Object.freeze({ id: 'recruiters', label: 'Recruiters' }),
])

const LINKEDIN_VIA = new Set(['my_connection', 'people_search', 'post', 'company_people'])
const RECRUITER_KINDS = new Set(['in_house_recruiter', 'agency_recruiter'])
const COMMUNITY_VIA = new Set(['community', 'meetup', 'slack', 'discord', 'github'])
const VIA_WORDS = {
  my_connection: 'Your LinkedIn connection',
  people_search: 'Found on LinkedIn',
  post: 'From a LinkedIn post',
  company_people: 'Found on LinkedIn',
  public_source: 'Found in a public source',
  owner: 'From you',
  job_thread: 'From a job thread',
  funding_round: 'From a funding round',
}

const WAITING = new Set(['asked', 'messaged'])

/** Which filters a person matches. */
export function filtersOf(p) {
  const out = new Set(['all'])
  if (p.appIds?.length) out.add('jobs')
  if (p.foundVia === 'event' || p.events?.length) out.add('events')
  if (LINKEDIN_VIA.has(p.foundVia)) out.add('linkedin')
  if (RECRUITER_KINDS.has(p.kind)) out.add('recruiters')
  if (COMMUNITY_VIA.has(p.foundVia)) out.add('communities')
  return out
}

/** The select's options: everyone, then only the sources that have people, each with its count. */
export function filterOptions(rows = []) {
  const list = Array.isArray(rows) ? rows : []
  return FILTERS
    .map((f) => ({ ...f, count: list.filter((r) => r?.filters?.has?.(f.id)).length }))
    .filter((f) => f.id === 'all' || f.count > 0)
}

/** A list row's second line: the company only, else their role, else where they came from. */
export function rowSecondLine(p) {
  if (!p || typeof p !== 'object') return ''
  const company = String(p.company ?? '').trim()
  if (company) return company
  const role = typeof p.role === 'string' ? p.role.trim() : ''
  if (role) return role
  return String(p.source ?? '').trim()
}

/** Where a person came from, in a few words: "For Product Engineer at STRATOS", "Met at London AI Meetup". */
export function sourceWords(p) {
  const job = p.jobs?.[0]
  if (job) {
    const more = p.jobs.length > 1 ? ` and ${p.jobs.length - 1} more ${p.jobs.length === 2 ? 'job' : 'jobs'}` : ''
    const at = job.company && String(job.company).toLowerCase() !== String(p.company || '').toLowerCase() ? ` at ${job.company}` : ''
    return `For ${job.title}${at}${more}`
  }
  if (p.events?.length) return `${p.events[0].past ? 'Met at' : 'Speaking at'} ${p.events[0].name}`
  if (p.foundVia === 'event') return 'Met at an event'
  if (COMMUNITY_VIA.has(p.foundVia)) return 'From a community'
  if (RECRUITER_KINDS.has(p.kind)) return p.kind === 'agency_recruiter' ? 'Agency recruiter' : 'Recruiter'
  return VIA_WORDS[p.foundVia] || (p.foundViaLabel ? `Found through ${p.foundViaLabel.toLowerCase()}` : '')
}

function groupOf(p, today) {
  if (p.binned || p.stageKey === 'closed') return 'closed'
  if (p.stageKey === 'talking') return 'talking'
  if (p.due && today && p.due <= today) {
    const week = new Date(Date.parse(`${today}T00:00:00Z`) - 7 * 86400000).toISOString().slice(0, 10)
    if (p.due < week) return 'stale'
    // 16 Dec, used as the owner: a late wait for an acceptance is still their move, not the person's; it stays under
    // Waiting on them with its late mark.
    return p.stageKey === 'asked' ? 'waiting' : 'due'
  }
  if (WAITING.has(p.stageKey)) return 'waiting'
  return 'start'
}

/**
 * Everyone in Network, one row each, grouped by whose move it is. A person tied to a job carries that job's title,
 * the job's way in (who goes first, the opener) and their contact routes from the way-in read, so Network and A job
 * show the same person.
 */
export function shapePeople(network, { ways = [], holds = [], today = '' } = {}) {
  const waysById = Object.fromEntries((Array.isArray(ways) ? ways : []).filter((w) => w?.app_id).map((w) => [w.app_id, w]))
  const routes = new Map()
  for (const w of Object.values(waysById)) for (const p of w.people || []) if (p?.id && p.reach && !routes.has(p.id)) routes.set(p.id, p.reach)
  const binned = new Set((Array.isArray(holds) ? holds : []).map((h) => h?.id).filter(Boolean))
  const waysLoaded = Object.keys(waysById).length > 0
  const jobsById = network?.jobsById || {}
  const rows = (network?.people || []).map((person) => {
    const jobs = (person.appIds || []).map((appId) => {
      const job = jobsById[appId]
      const way = waysById[appId] || null
      const company = job?.company || way?.company || person.company || ''
      const known = Boolean(job?.role || way?.title)
      return { appId, title: job?.role || way?.title || titleFromAppId(appId, company), company, known, way }
    })
    const events = (network?.events || []).filter((e) => (e.people || []).some((x) => x.id === person.id))
    const wayJob = jobs.find((j) => j.way && j.way.state !== 'closed') || null
    const plan = wayJob?.way?.plan || null
    const first = Boolean(plan && plan.first_contact === person.id)
    const row = {
      ...person,
      jobs,
      events,
      binned: binned.has(person.id),
      reach: routes.get(person.id) || person.reach || null,
      wayJob: wayJob ? { appId: wayJob.appId, title: wayJob.title, company: wayJob.company, hasPlan: Boolean(plan), first } : null,
      plan: first ? { channel: plan.channel || '', opener: plan.opener || '', why: plan.why || '', openerReason: plan.opener_reason || '' } : null,
    }
    // 033 owner day: people work lives in a job's way in. A person tied only to jobs with no open way in (an ended job,
    // or an AI data or hands-on role, person rule 29) has no step due; they wait in Not reached yet or Waiting.
    if (waysLoaded && jobs.length && !jobs.some((j) => j.way && j.way.state !== 'closed' && j.way.state !== 'binned') && row.stageKey !== 'talking') row.due = null
    row.filters = filtersOf(row)
    row.source = sourceWords(row)
    row.group = groupOf(row, today)
    return row
  })
  const order = Object.fromEntries(SECTIONS.map((s, i) => [s.key, i]))
  rows.sort((a, b) => order[a.group] - order[b.group] || (a.due || '9999').localeCompare(b.due || '9999') || a.displayName.localeCompare(b.displayName))
  return rows
}

/** The chosen person when they are in the filtered list, else the first open person, else the first row. */
export function currentPerson(list = [], selected = null) {
  const items = Array.isArray(list) ? list : []
  return items.find((r) => r.id === selected) || items.find((r) => r.group !== 'closed' && r.group !== 'stale') || items.find((r) => r.group !== 'closed') || items[0] || null
}

/** Where a person stands, in a few words, for their row. */
export function rowWord(p) {
  if (p.binned) return 'Binned'
  if (p.stageKey === 'closed') return 'Closed'
  if (p.stageKey === 'talking') return 'Talking'
  if (p.stageKey === 'messaged') return 'Messaged, no reply'
  if (p.stageKey === 'asked') return 'Asked to connect'
  return p.name ? 'To reach' : 'Name to find'
}

const stageAt = (p, keys) => [...(p.history || [])].reverse().find((h) => keys.includes(h.stageKey))?.at

/** The sentence at the top of a person and the next-step line under it. */
export function statusOf(p, today) {
  const who = p.displayName
  if (p.binned) return { head: `${who} is in the bin. Bring them back to pick this up again.`, sub: '', due: '', late: false }
  if (p.stageKey === 'closed') return { head: `Closed. Hax is not reaching ${who} now.`, sub: '', due: '', late: false }
  const on = (keys) => { const at = stageAt(p, keys); return at ? ` on ${day(at)}` : '' }
  let head
  if (p.stageKey === 'talking') head = stageAt(p, ['talking', 'replied']) ? `${who} replied${on(['talking', 'replied'])}.` : `You are talking to ${who}.`
  else if (p.stageKey === 'messaged') head = `Hax messaged ${who}${on(['messaged'])}. No reply yet.`
  else if (p.stageKey === 'asked') head = `Hax asked ${who} to connect${on(['asked'])}. No answer yet.`
  else if (!p.name) head = `Hax knows the role to look for${p.company ? ` at ${p.company}` : ''}, not a named person yet.`
  else head = `Hax found ${who} and has not reached out yet.`
  const sub = p.next?.action ? `Next step: ${p.next.action}.` : ''
  const when = p.due ? dueWords(p.due, today) : ''
  const due = p.due ? `Due ${day(p.due)}${when ? `, ${when}` : ''}.` : ''
  return { head, sub, due, late: Boolean(p.due && today && p.due < today) }
}

/** The step of the five-step way in a person has reached (1 to 5), or 0 when closed. */
export function wayStep(p) {
  if (p.binned || p.stageKey === 'closed') return 0
  const i = WAY_STEPS.findIndex((s) => s.id === p.wayStep)
  return i < 0 ? 1 : i + 1
}

export { WAY_STEPS }

/** Plan 035: the one summary of Network's people, shared by the Network header and the For you People tile. Overdue is a
 * stale step or a waiting step whose day has passed; a step still inside the due-now window is not double-counted. */
export function summarisePeople(rows = [], today = '') {
  const list = Array.isArray(rows) ? rows.filter(Boolean) : []
  const count = (key) => list.filter((r) => r.group === key).length
  // Late beyond the due-now window: a stale step, or a waiting-on-them step whose day has passed. A step due yesterday is
  // still shown under Due now, not double-counted as overdue.
  const overdue = list.filter((r) => r.group === 'stale' || (r.group === 'waiting' && r.due && today && r.due < today)).length
  const groups = { due: count('due'), talking: count('talking'), waiting: count('waiting'), stale: count('stale'), start: count('start'), closed: count('closed') }
  return {
    people: list.length, dueNow: groups.due, overdue, talking: groups.talking, waiting: groups.waiting, stale: groups.stale,
    start: groups.start, closed: groups.closed, groups,
  }
}

/** Build Network's rows and summary from the raw reads (Hub and Network use the same inputs and definitions). */
export function networkSummary({ people, roles, agencies, events, wayins, holds, today } = {}) {
  const network = shapeNetwork({ people, roles, agencies, events, wayins, today })
  const rows = shapePeople(network, { ways: wayins?.ways ?? (Array.isArray(wayins) ? wayins : []), holds, today })
  return { rows, network, counts: summarisePeople(rows, today), today }
}

/** The top bar's line: "3 due now · 2 overdue · 1 talking · 2 events in the next two weeks". */
export function subline(rows, events = [], today = '') {
  const due = rows.filter((r) => r.group === 'due').length
  const talking = rows.filter((r) => r.group === 'talking').length
  const overdue = summarisePeople(rows, today).overdue
  const end = today ? new Date(Date.parse(`${today}T00:00:00Z`) + 13 * 86400000).toISOString().slice(0, 10) : ''
  const soon = (events || []).filter((e) => e.date && today && e.date >= today && e.date <= end).length
  return [
    due ? `${due} due now` : '',
    overdue ? `${overdue} overdue` : '',
    talking ? `${talking} talking` : '',
    soon ? `${soon} ${soon === 1 ? 'event' : 'events'} in the next two weeks` : '',
  ].filter(Boolean).join(' · ')
}

/** A person's story: how they were found, then each step once, with its day. */
export function personStory(person) {
  const seen = new Set()
  const steps = (person.history || []).filter((h) => h.stageKey !== 'reach' && (seen.has(h.stageLabel) ? false : (seen.add(h.stageLabel), true)))
  const found = person.foundViaLabel ? `Found through ${person.foundViaLabel.toLowerCase()}${person.foundOn ? ` on ${day(person.foundOn)}` : ''}.` : ''
  const after = steps.length ? `${steps.map((h) => `${h.stageLabel} ${day(h.at)}`.trim()).join(', ')}.` : ''
  return [found, after].filter(Boolean).join(' ')
}

/** The others at a person's company, and that company's jobs and events. */
export function companyOf(rows, person, network) {
  const key = String(person.company || '').toLowerCase().trim()
  if (!key) return { name: '', people: [], jobs: [], events: [] }
  const people = rows.filter((r) => r.id !== person.id && String(r.company || '').toLowerCase().trim() === key)
  const jobs = new Map()
  for (const r of [person, ...people]) for (const j of r.jobs || []) if (!jobs.has(j.appId)) jobs.set(j.appId, j)
  const company = (network?.companies || []).find((c) => String(c.name || '').toLowerCase().trim() === key)
  return { name: person.company, people, jobs: [...jobs.values()], events: company?.events || [] }
}

/** 033 owner day: why a person was found, in the person's words: no file names from a move, no bare links or read dates. */
export function whyWords(why) {
  return String(why ?? '')
    .replace(/^\s*moved from [\w.-]+\.jsonl?:\s*/i, '')
    .replace(/,?\s*https?:\/\/\S+/g, '')
    .replace(/\s*\(read \d{4}-\d{2}-\d{2}\)/gi, '')
    .replace(/\s+([.,;])/g, '$1')
    .trim()
}

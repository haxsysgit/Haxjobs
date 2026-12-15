// Plan 029: the threads the prototype draws, built from the live reads (../data.js). The static copy in the design
// prototype is replaced by this module; the markup and the motion are the prototype's.
import { person, decisions, roles, people, lines, lineOf, mail, mailNeedsReconnect } from '../data.js'

const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const firstSentence = (s = '') => (String(s).split(/(?<=\.)\s/)[0] ?? '').replace(/\.\.\.$/, '.')

const goAhead = () => decisions.filter((d) => /go ahead/i.test(d.kind))
const yourTurn = () => decisions.filter((d) => !/go ahead/i.test(d.kind))
const roleRows = (list) => list.map((r) => ({ id: r.app_id, title: r.company, sub: r.role, quiet: r.verdict === 'SKIP', to: `/t/${r.app_id}` }))
const lineName = (r) => lines.find((l) => l.id === (r.profile ?? lineOf(r.role)))?.name ?? ''

/** Plan 011.5: a calm card in Today when a Gmail sign-in has run out, with one action that opens Google sign-in again. */
const mailReconnectCard = () => (mailNeedsReconnect(mail) ? {
  kind: 'card',
  id: 'mail-reconnect',
  label: 'Your email',
  title: 'Reconnect your email',
  sub: 'Your Google sign-in has expired. Sign in again so Hax can keep reading replies and job alerts.',
  when: 'When you can',
  answers: ['Reconnect', 'Not now'],
  choices: [{ label: 'Reconnect', op: { name: 'mail_connect' } }, { label: 'Not now' }],
  why: 'Google sign-in lasts about a week while HaxJobs is in testing.',
} : null)

/** Today: Hax's line and, under it, what is waiting for the person. The live thread adds Hax's own words. */
function todayItems() {
  const mailCard = mailReconnectCard()
  const total = decisions.length + (mailCard ? 1 : 0)
  return [
    { kind: 'say', text: total ? `${person.first}, ${total} ${total === 1 ? 'thing needs' : 'things need'} you.` : `${person.first}, nothing needs you right now.` },
    { kind: 'time', text: 'Today' },
    ...(mailCard ? [mailCard] : []),
    ...goAhead().map((d) => {
      const r = roles.find((x) => x.app_id === d.app_id)
      const p = r?.posting ?? {}
      return { kind: 'card', id: d.id, app_id: d.app_id, label: d.kind, title: d.company ?? r?.company, sub: d.role ?? r?.role, company: d.company ?? r?.company, role: d.role ?? r?.role, when: d.when, answers: ['Get it ready', 'Not now'], choices: d.kind === 'Go ahead?' ? [{ label: 'Get it ready', op: { name: 'walk_application', app_id: d.app_id } }, { label: 'Not now', op: { name: 'later', app_id: d.app_id } }] : d.answers.map((a) => ({ ...a })), why: d.why, url: r?.url, score: r?.score, verdict: r?.verdict, location: p.location, workplace: p.workplace, employment: p.employment, posted_at: p.posted_at, first_seen_at: r?.first_seen_at, profile: r?.profile, to: d.app_id ? `/t/${d.app_id}` : null }
    }),
    ...yourTurn().map((d) => ({ kind: 'card', id: d.id, app_id: d.app_id, label: d.kind, title: d.title.replace(/\s*\(.*?\)/, '').replace(/ about .*/, ''), sub: (d.title.match(/about (.*)/) ?? [])[1] ?? '', when: d.when, answers: d.answers.map((a) => a.label ?? a), choices: d.answers.map((a) => ({ ...a })), why: d.why, to: d.app_id ? `/t/${d.app_id}` : null })),
  ]
}
export const today = { id: 'today', title: 'Today', get items() { return todayItems() } }

export function roleCards(ids = []) {
  const want = new Set(ids)
  return roles.filter((r) => !want.size || want.has(r.app_id)).slice(0, 8).map((r) => ({ id: r.app_id, title: r.company, sub: r.role, verdict: r.verdict, to: `/t/${r.app_id}` }))
}

export function roleThread(appId) {
  const r = roles.find((x) => x.app_id === appId)
  if (!r) return null
  const d = decisions.find((x) => x.app_id === appId)
  return {
    id: appId,
    title: r.company,
    items: [
      { kind: 'say', text: `${r.role} at ${r.company}.` },
      ...(r.first_seen_at ? [{ kind: 'time', text: new Date(`${r.first_seen_at}T09:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) }] : []),
      { kind: 'action', icon: 'search', text: 'Found it', body: { kind: 'note', text: r.url ? 'On the employer’s own site.' : 'In the search.' } },
      { kind: 'action', icon: 'check', text: r.verdict === 'SKIP' ? 'Not for you' : 'It fits', body: { kind: 'note', text: firstSentence(d?.why) || (r.verdict === 'SKIP' ? 'It needs something you have not got.' : 'It matches work you have done.') } },
      ...(r.verdict !== 'SKIP' ? [{ kind: 'action', icon: 'doc', text: 'Got it ready', body: { kind: 'fields', rows: [['CV', 'Your main CV, tailored'], ['Right to work', 'Yes'], ['Start', 'When you can'], ['Salary', 'Open to discussion']] } }] : []),
      ...(d ? [{ kind: 'time', text: 'Waiting for you' }, { kind: 'card', id: d.id, app_id: d.app_id, label: d.kind, title: d.company, sub: d.role, when: d.when, answers: d.answers.map((a) => a.label ?? a) }] : []),
    ],
  }
}

const short = (c) => String(c).replace(/ NHS Trust$/, '').replace(/ \(.*\)$/, '')
const decided = () => new Set(decisions.map((d) => d.app_id))
const listRow = (r) => ({ id: r.app_id, title: short(r.company), sub: r.role, date: r.first_seen_at, track: r.track })

/** The whole lists behind Saved and Bin, from the verdicts the search already holds. */
export const lists = {
  waiting: { title: 'Waiting to hear', empty: 'Nothing waiting.', action: null, rows: roles.filter((r) => r.verdict === 'APPLY' && !decided().has(r.app_id)).slice(0, 81).map(listRow) },
  saved: { title: 'Saved', empty: 'Nothing saved.', action: 'Apply now', rows: roles.filter((r) => r.verdict === 'MAYBE').slice(0, 21).map(listRow) },
  bin: { title: 'Bin', empty: 'The bin is empty.', action: 'Bring back', rows: roles.filter((r) => r.verdict === 'SKIP').slice(0, 48).map(listRow) },
}

/** The sidebar's fixed places. The conversations themselves come from DSH's sessions (Shell passes them in). */
export const sidebar = {
  places: [
    { id: 'roles', title: 'Roles', icon: 'doc', to: '/roles' },
    { id: 'people', title: 'Network', icon: 'person', to: '/people' },
  ],
  pinned: [],
  recents: [],
}

export function dayThread() {
  return null
}

export function personThread(id) {
  const ps = people.filter((p) => slug(p.company) === id)
  if (!ps.length) return null
  const company = ps[0].company
  return {
    id: `p-${id}`,
    title: company,
    items: [
      { kind: 'say', text: `${ps.length === 1 ? 'One person' : `${ps.length} people`} at ${company} worth knowing.` },
      { kind: 'time', text: 'Found this week' },
      ...ps.map((p) => ({ kind: 'action', icon: 'person', text: p.role, body: { kind: 'note', text: p.kind === 'hiring_manager' ? 'Likely hires for the role you applied to.' : 'Works on the team you applied to.' } })),
    ],
  }
}

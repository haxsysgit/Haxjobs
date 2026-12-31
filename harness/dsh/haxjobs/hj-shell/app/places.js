// Plan 033 stream B: the HaxJobs v3 places. For you is the hub the app opens on; the rail is For you, Hax, Track
// team, Jobs and Network, and You opens from the profile at the bottom of the rail (like an account/settings row). Hax
// is DSH's own conversation panel (selected as null), with its own home path `/hax` so the hub owns `/`. A job,
// Under the desk and the You tabs are panels reached from inside those places, so they have panels of their own here
// but no rail row. Our own page keys are hj-*; routes and DSH packages keep their names.
import { countedSends } from './v3/needs-cards.js'
import { shapeForyou } from './foryou.js'

export const PANEL_PREFIX = 'hj-'

export const PLACES = Object.freeze([
  { id: 'hub', label: 'For you', icon: 'hub', home: '/', rail: true, key: 'hj-hub' },
  { id: 'search', label: 'Hax', icon: 'today', home: '/hax', rail: true, key: 'hj-hax' },
  { id: 'workshop', label: 'Workshop', icon: 'workshop', home: '/workshop', rail: true },
  { id: 'team', label: 'Team', icon: 'team', home: '/team', rail: true },
  { id: 'jobs', label: 'Jobs', icon: 'jobs', home: '/roles', rail: true },
  { id: 'people', label: 'Network', icon: 'people', home: '/people', rail: true },
  { id: 'you', label: 'You', icon: 'you', home: '/you', rail: false },
  { id: 'job', label: 'A job', icon: 'jobs', home: '/t', rail: false },
  { id: 'desk', label: 'Under the desk', icon: 'work', home: '/work', rail: false },
].map((p, i) => Object.freeze({ ...p, key: p.key ?? PANEL_PREFIX + p.id, order: (i + 1) * 10 })))

export const placeById = (id) => PLACES.find((p) => p.id === id) ?? null
export const placeByKey = (key) => PLACES.find((p) => p.key === key) ?? null

/** The rail, in order: For you, Hax, Workshop, Team, Jobs, Network. You opens from the profile row below it. */
export const COLUMN = Object.freeze(PLACES.filter((p) => p.rail))

/** The phone's bottom bar keeps a direct way into You, since the rail's profile row is hidden there. */
export const MOBILE_PLACES = Object.freeze(PLACES.filter((p) => p.id !== 'job' && p.id !== 'desk'))

/** Which rail row owns a panel: Hax is the conversation, A job and Under the desk sit inside Jobs / Track team. */
export function columnSectionOf(panelKey) {
  const place = placeByKey(panelKey)
  if (!place) return null
  if (place.id === 'job') return 'jobs'
  if (place.id === 'desk') return 'team'
  return place.id
}

/** Which mobile tab owns a place id: A job belongs to Jobs and Under the desk to Track team. */
export function sectionOfPlace(placeId) {
  if (placeId === 'job') return 'jobs'
  if (placeId === 'desk') return 'team'
  return placeId
}

export function placeSubnav() { return [] }

export function ownerOf(path = '/') {
  const p = String(path || '/')
  if (p === '/') return 'hub'
  if (p === '/hax' || p.startsWith('/hax/') || p.startsWith('/day/')) return 'search'
  if (p === '/workshop' || p.startsWith('/workshop/')) return 'workshop'
  if (p === '/t' || p.startsWith('/t/')) return 'job'
  if (p.startsWith('/roles') || p.startsWith('/list/')) return 'jobs'
  if (p.startsWith('/people') || p.startsWith('/p/')) return 'people'
  if (p.startsWith('/you')) return 'you'
  if (p.startsWith('/team')) return 'team'
  if (p.startsWith('/work') || p.startsWith('/desk')) return 'desk'
  return 'search'
}

/** For you's count from the `foryou` read: active needs, urgent needs, unread updates. */
/** Plan 042: what waits for the owner in Needs you: live approvals plus the truth-filtered owner needs. */
/** The recruiter leads still waiting for the owner: recorded leads that are not put aside. */
export function waitingLeads(data) {
  const heldList = Array.isArray(data?.holds) ? data.holds : Array.isArray(data?.holds?.holds) ? data.holds.holds : []
  const held = new Set(heldList.map((h) => h && h.id).filter(Boolean))
  const leadList = Array.isArray(data?.leads?.leads) ? data.leads.leads : Array.isArray(data?.leads) ? data.leads : []
  return leadList.filter((l) => l && l.app_id && !held.has(l.app_id))
}

export function needsWaitingCount(data) {
  const waiting = Array.isArray(data?.approvals?.pending) ? data.approvals.pending.length : 0
  const approvals = waiting
  const truth = Array.isArray(data?.foryou?.truth?.needs) ? data.foryou.truth.needs : []
  const leads = waitingLeads(data).length
  return { count: approvals + countedSends(data?.approvals?.sends).length + truth.length + leads, urgent: truth.filter((n) => n && n.urgent === true).length, approvals, needs: truth.length, leads }
}

export function forYouCount(read) {
  if (read && typeof read === 'object' && read.counts && typeof read.counts === 'object'
    && !Array.isArray(read.needsActive) && !Array.isArray(read.needsPutAway) && !Array.isArray(read.updates)) {
    return {
      items: Number(read.counts.needs) || 0,
      urgent: Number(read.counts.urgent) || 0,
      unread: Number(read.counts.updates_unread) || 0,
    }
  }
  const shaped = read && typeof read === 'object' && Array.isArray(read.needsActive)
    ? read
    : shapeForyou(read)
  return {
    items: shaped.counts?.needs ?? 0,
    urgent: shaped.counts?.urgent ?? 0,
    unread: shaped.counts?.updates_unread ?? 0,
  }
}

/** How many of Hax's sessions are running now, for the Track team rail dot. */
export function runningCount(list, statuses) {
  const ids = list?.ids ?? Object.keys(list?.byId ?? {})
  const get = (id) => (typeof statuses?.get === 'function' ? statuses.get(id) : statuses?.[id])
  let n = 0
  for (const id of ids) {
    const s = list?.byId?.[id]
    const st = get(id)
    if ((st?.running ?? s?.running) === true && !String(id).startsWith('side-')) n += 1
  }
  return n
}

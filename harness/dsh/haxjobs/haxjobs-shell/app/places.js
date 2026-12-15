// Plan 032 S1: the places each have a `main` panel under `haxjobs-<id>`. Plan 032 H1: the left column shows only
// Hax, the At work section (in `sidebar.workspaces`), Jobs, People and You; the other places keep their panels and
// routes, reached from inside Jobs and You. A path inside the app belongs to one place, so a link followed in one
// panel opens the place that owns it.
import { shapeForyou } from './foryou.js'

export const PANEL_PREFIX = 'haxjobs-'

export const PLACES = Object.freeze([
  { id: 'search', label: 'Your search', icon: 'search', home: '/' },
  { id: 'jobs', label: 'Jobs', icon: 'jobs', home: '/roles' },
  { id: 'job', label: 'A job', icon: 'briefcase', home: '/roles' },
  { id: 'paths', label: 'Paths', icon: 'paths', home: '/paths' },
  { id: 'people', label: 'People', icon: 'people', home: '/people' },
  { id: 'looks', label: 'Where Hax looks', icon: 'looks', home: '/looks' },
  { id: 'work', label: 'What Hax did', icon: 'work', home: '/work' },
  { id: 'you', label: 'You', icon: 'you', home: '/you' },
  { id: 'brief', label: 'Your brief', icon: 'brief', home: '/brief' },
].map((p, i) => Object.freeze({ ...p, key: PANEL_PREFIX + p.id, order: (i + 1) * 10 })))

export const placeById = (id) => PLACES.find((p) => p.id === id) ?? null
export const placeByKey = (key) => PLACES.find((p) => p.key === key) ?? null

/** Plan 032 H1: the left column, in order. At work is the `sidebar.workspaces` section, not a main panel. */
export const COLUMN = Object.freeze([
  Object.freeze({ id: 'hax', label: 'Hax', icon: 'convo' }),
  Object.freeze({ id: 'atwork', label: 'At work', icon: 'work' }),
  ...['jobs', 'people', 'you'].map((id) => PLACES.find((p) => p.id === id)),
])

/** The column row that owns a main panel: Paths and Where Hax looks sit under Jobs, Your brief under You. */
export function columnSectionOf(panelKey) {
  const place = placeByKey(panelKey)
  if (!place) return null
  if (place.id === 'job' || place.id === 'paths' || place.id === 'looks') return 'jobs'
  if (place.id === 'brief') return 'you'
  if (place.id === 'search' || place.id === 'work') return null
  return place.id
}

/** Plan 032 H1: the pages reached from inside Jobs and You once their own rows leave the column. */
export function placeSubnav(placeId) {
  if (placeId === 'jobs' || placeId === 'paths' || placeId === 'looks') {
    const links = [
      { id: 'roles', label: 'Jobs', path: '/roles', active: placeId === 'jobs' },
      { id: 'paths', label: 'Paths', path: '/paths', active: placeId === 'paths' },
      { id: 'looks', label: 'Where Hax looks', path: '/looks', active: placeId === 'looks' },
    ]
    // Jobs is already the page title on the Jobs place; keep the link only on Paths and Where Hax looks, where it
    // goes back to Jobs.
    return placeId === 'jobs' ? links.slice(1) : links
  }
  if (placeId === 'you' || placeId === 'brief') {
    return [
      { id: 'you', label: 'You', path: '/you', active: placeId === 'you' },
      { id: 'brief', label: 'Your brief', path: '/brief', active: placeId === 'brief' },
    ]
  }
  return []
}

/**
 * The place a path belongs to. Plan 032 S4: a job's own page is the `job` place, so a run header link and a For you
 * job link open A job, and its back goes to Jobs.
 */
export function ownerOf(path = '/') {
  const p = String(path || '/')
  if (p === '/' || p.startsWith('/day/')) return 'search'
  if (p === '/t' || p.startsWith('/t/')) return 'job'
  if (p.startsWith('/roles') || p.startsWith('/list/')) return 'jobs'
  if (p.startsWith('/paths') || p.startsWith('/line/')) return 'paths'
  if (p.startsWith('/people') || p.startsWith('/p/')) return 'people'
  if (p.startsWith('/you')) return 'you'
  if (p.startsWith('/looks')) return 'looks'
  if (p.startsWith('/work')) return 'work'
  if (p.startsWith('/brief')) return 'brief'
  return 'search'
}

/** For you's count from the `foryou` read (Plan 032 S2): active needs, urgent needs, unread updates. */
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

/** How many of Hax's sessions are running now, from DSH's session status (What Hax did's count in the column). */
export function runningCount(list, statuses) {
  const ids = list?.ids ?? Object.keys(list?.byId ?? {})
  const get = (id) => (typeof statuses?.get === 'function' ? statuses.get(id) : statuses?.[id])
  let n = 0
  for (const id of ids) {
    const s = list?.byId?.[id]
    const st = get(id)
    if ((st?.running ?? s?.running) === true) n += 1
  }
  return n
}

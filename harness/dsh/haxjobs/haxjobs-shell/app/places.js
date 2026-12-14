// Plan 032 S1: the eight places in the left column, in the design's order (`02-interaction-model.md`, Names). Each is
// a row in DSH's `sidebar.panellist` and a `main` panel under the same key. A path inside the app belongs to one place,
// so a link followed in one panel opens the place that owns it.

export const PANEL_PREFIX = 'haxjobs-'

export const PLACES = Object.freeze([
  { id: 'search', label: 'Your search', icon: 'search', home: '/' },
  { id: 'jobs', label: 'Jobs', icon: 'jobs', home: '/roles' },
  { id: 'paths', label: 'Paths', icon: 'paths', home: '/paths' },
  { id: 'people', label: 'People', icon: 'people', home: '/people' },
  { id: 'looks', label: 'Where Hax looks', icon: 'looks', home: '/looks' },
  { id: 'work', label: 'What Hax did', icon: 'work', home: '/work' },
  { id: 'you', label: 'About you', icon: 'you', home: '/you' },
  { id: 'brief', label: 'Your brief', icon: 'brief', home: '/brief' },
].map((p, i) => Object.freeze({ ...p, key: PANEL_PREFIX + p.id, order: (i + 1) * 10 })))

export const placeById = (id) => PLACES.find((p) => p.id === id) ?? null
export const placeByKey = (key) => PLACES.find((p) => p.key === key) ?? null

/**
 * The place a path belongs to. A role's own page stays in Your search until A job is its own place (S4), because its
 * talk with Hax needs the session that panel holds.
 */
export function ownerOf(path = '/') {
  const p = String(path || '/')
  if (p === '/' || p.startsWith('/t/') || p.startsWith('/day/')) return 'search'
  if (p.startsWith('/roles') || p.startsWith('/list/')) return 'jobs'
  if (p.startsWith('/paths') || p.startsWith('/line/')) return 'paths'
  if (p.startsWith('/people') || p.startsWith('/p/')) return 'people'
  if (p.startsWith('/you')) return 'you'
  if (p.startsWith('/looks')) return 'looks'
  if (p.startsWith('/work')) return 'work'
  if (p.startsWith('/brief')) return 'brief'
  return 'search'
}

/** For you's count from what already needs the person (S2 replaces it with the `foryou` read). */
export function forYouCount(decisions = [], reconnect = false) {
  const items = (decisions ?? []).length + (reconnect ? 1 : 0)
  const urgent = (decisions ?? []).filter((d) => d?.urgent === true).length
  return { items, urgent }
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

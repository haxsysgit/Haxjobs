// One vacancy is one job, however it is named or linked to (24 December 2026: five jobs were in the owner's search twice,
// sent twice, under two names). Two addresses are the same vacancy when they are the same page once tracking is set
// aside, or when the same site gives them the same posting number.
import { urlKey } from './watchinbox.mjs'

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g
const DATE = /^20\d{6}$/

const words = (role) => String(role ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

/** What names a vacancy: the page, and the site with its posting number; a page with no number needs the job's title too. */
export function vacancyKeys(url, role = null) {
  const page = urlKey(url)
  if (!page) return null
  const slash = page.indexOf('/')
  if (slash < 0 || !/^https?:/i.test(String(url).trim())) return { page, number: null }
  const host = page.slice(0, slash).replace(/^www\./, ''), path = page.slice(slash).split('?')[0]
  // The last number is the posting's own: an earlier one can be the employer's.
  const id = path.match(UUID)?.at(-1) ?? path.match(/\d{5,}/g)?.filter((n) => !DATE.test(n)).at(-1) ?? null
  // Many jobs can share one careers page, so a page with nothing that names one vacancy counts only with the title.
  const names = id !== null || page.includes('?') ? page : words(role) ? `${page} ${words(role)}` : null
  return { page: names, number: id ? `${host}#${id}` : null }
}

export const sameVacancy = (a, b) => Boolean(a && b && ((a.page && a.page === b.page) || (a.number && a.number === b.number)))

/** The ids of every other job in these lines that is the same vacancy as `url`. */
export function sameJobs(events, url, { not = null, role = null } = {}) {
  const want = vacancyKeys(url, role)
  if (!want) return []
  const out = new Set()
  for (const e of events) if (e?.app_id && e.app_id !== not && typeof e.url === 'string' && sameVacancy(want, vacancyKeys(e.url, e.role))) out.add(e.app_id)
  return [...out]
}

/** Every vacancy recorded under more than one name: [[ids, earliest first], ...]. `linked` pairs are already one hiring. */
export function sameJobGroups(events, linked = new Set()) {
  const byKey = new Map(), first = new Map(), root = new Map()
  const top = (id) => { let x = id; while (root.get(x) !== x) x = root.get(x); return x }
  for (const e of events) {
    if (!e?.app_id || typeof e.url !== 'string') continue
    const k = vacancyKeys(e.url, e.role)
    if (!k) continue
    if (!root.has(e.app_id)) { root.set(e.app_id, e.app_id); first.set(e.app_id, e.ts) }
    for (const key of [k.page && `p:${k.page}`, k.number && `n:${k.number}`].filter(Boolean)) {
      if (byKey.has(key)) { const a = top(byKey.get(key)), b = top(e.app_id); if (a !== b) root.set(b, a) } else byKey.set(key, e.app_id)
    }
  }
  const groups = new Map()
  for (const id of root.keys()) { const t = top(id); groups.set(t, [...(groups.get(t) ?? []), id]) }
  return [...groups.values()].filter((g) => g.length > 1 && !g.slice(1).every((id) => linked.has(id)))
    .map((g) => g.sort((a, b) => (first.get(a) < first.get(b) ? -1 : 1)))
}

// Plan 014 S5 (first half): trace a role found outside the employer's own system to that system, and refuse to build
// on a `plausible` role until the trace says it is open there. The trace is read, never guessed: the employer's own
// page or careers-system board says what is there, and the result is one `role/traced` line.
//
// `traceGate(events, appId)` is the one gate `hj timeline add` and `hj pack` both call. It never re-checks a line
// already in the timeline: it reads the latest role/scored and the trace written after it, and says what to do.
import { readPosting, listPostings, postingBoard } from './posting.mjs'

const HOUR = 3600e3
export const TRACE_STALE_MS = 24 * HOUR
const SENIORITY = new Set(['senior', 'staff', 'lead', 'principal', 'junior', 'sr', 'snr', 'jr', 'mid', 'midlevel', 'experienced'])
const CLOSED = [
  /no longer accepting applications/i,
  /this job is no longer available/i,
  /position has been filled/i,
  /this (?:role|job|vacancy|posting) (?:is|has been) (?:closed|filled|removed)/i,
]

/** A title's words, with punctuation set aside but C++ and C# kept whole. */
export const titleWords = (title) => String(title ?? '').toLowerCase().replace(/[^a-z0-9+#]+/g, ' ').split(' ').filter(Boolean)
/** A title split into its core words and the seniority words it names. */
export function titleParts(title) {
  const words = titleWords(title)
  return { core: words.filter((w) => !SENIORITY.has(w)), seniority: new Set(words.filter((w) => SENIORITY.has(w))) }
}
/** The same role once seniority words are set aside (Senior AI Product Engineer and AI Product Engineer). */
export function sameRoleTitle(a, b) {
  return titleParts(a).core.join(' ') === titleParts(b).core.join(' ')
}
/** The seniority words the employer's title adds to the scored one (Senior where the score had none). */
export function addedSeniority(found, scored) {
  const had = titleParts(scored).seniority
  return [...titleParts(found).seniority].filter((w) => !had.has(w))
}

const closedPhrase = (text) => CLOSED.map((re) => String(text ?? '').match(re)?.[0]).find(Boolean) ?? null
const titleOf = (text) => String(text ?? '').match(/^Title:\s*(.+)$/m)?.[1]?.trim() ?? null
const locationOf = (text) => String(text ?? '').match(/^Location:\s*(.+)$/m)?.[1]?.trim() ?? null
const placeKey = (s) => String(s ?? '').toLowerCase().replace(/\b(remote|hybrid|on-?site|worldwide|anywhere)\b/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim()
/** True when both name a place and they are the same place as far as the advert's wording shows. */
export function samePlace(a, b) {
  const x = placeKey(a), y = placeKey(b)
  return !x || !y || x === y || x.includes(y) || y.includes(x)
}

const nowIso = (now) => (now instanceof Date ? now : new Date(now)).toISOString().replace(/\.\d{3}Z$/, 'Z')

/**
 * Reads the employer's own posting and says whether the scored role is open there, changed, or gone.
 * `scored` is the role/scored line (its role title and, when it names one, city or location).
 * The page or board list is read through the injected fetch; no browser, nothing written.
 */
export async function tracePosting(scored, tracedTo, { fetchImpl = fetch, now = new Date() } = {}) {
  if (!/^https?:\/\//.test(String(tracedTo ?? ''))) throw new Error("hj source posting: --traced-to needs the employer's own posting URL")
  if (!scored?.role) throw new Error('hj source posting: the role/scored line has no title to compare with')
  const checked_at = nowIso(now)
  const url = String(tracedTo)
  const app = scored.app_id
  const change = (status, changes, extra = {}) => ({ app_id: app, url, status, checked_at, changes, ...extra })
  const board = postingBoard(url)
  let list = null
  try { list = await listPostings(url, { fetchImpl }) } catch (err) { throw new Error(`hj source posting: could not read ${url}: ${err.message}`) }

  let read = null
  // A specific posting is read as well as listed: its own page is what says "no longer accepting applications".
  if (!list || board?.id) {
    try { read = await readPosting(url, { fetchImpl }) } catch (err) {
      const status = String(err.message).match(/answered (404|410)\b/)?.[1]
      if (status) return change('gone', `the employer's page answered ${status}: the posting is gone`)
      throw new Error(`hj source posting: could not read ${url}: ${err.message}`)
    }
  }
  if (read) {
    const closed = closedPhrase(read.text)
    if (closed) return change('gone', `the page says "${closed}"`)
  }
  if (list && list.length === 0) return change('gone', "the employer's board lists no postings")

  let candidates
  if (list) {
    if (board?.id) {
      candidates = list.filter((p) => String(p.id) === String(board.id))
      if (!candidates.length) return change('gone', "the posting is no longer listed on the employer's board")
    } else candidates = list
  } else {
    candidates = [{ title: titleOf(read.text), location: locationOf(read.text), url }]
  }

  const scoredTitle = String(scored.role)
  const same = candidates.filter((c) => c.title && sameRoleTitle(c.title, scoredTitle))
  if (!same.length) {
    if (candidates.length === 1 && candidates[0].title) return change('changed', `the employer's page is titled "${candidates[0].title}", not "${scoredTitle}"`)
    return change('gone', `no posting on the employer's board has the title "${scoredTitle}"`)
  }
  // The plain role open beats a senior sibling also open: only a title that adds seniority, with no plain title there,
  // is a change.
  const exact = same.filter((c) => addedSeniority(c.title, scoredTitle).length === 0)
  if (!exact.length) {
    const senior = same.map((c) => ({ c, words: addedSeniority(c.title, scoredTitle) })).find((x) => x.words.length)
    return change('changed', `the employer's posting adds a seniority word (${senior.words.join(', ')}): "${senior.c.title}" where the scored role is "${scoredTitle}"`)
  }
  const pick = exact[0]
  const scoredPlace = scored.city ?? scored.location ?? scored.place ?? null
  if (scoredPlace && pick.location && !samePlace(scoredPlace, pick.location)) {
    return change('changed', `the place is "${pick.location}" on the employer's page, scored for "${scoredPlace}"`)
  }
  return { app_id: app, url, status: 'open', checked_at, changes: null, title: pick.title ?? null, location: pick.location ?? null,
    scored_title: scoredTitle, how: read?.how ?? "the employer's board list" }
}

/**
 * The gate (Plan 014 S5). A role whose latest role/scored is `plausible` may be staged only when the latest
 * role/traced written after that score says `open`. A trace is `stale` when it is over a day old: still a pass at
 * staging, but `hj next` asks for it again before Submit. Roles scored `verified` are not affected.
 */
export function traceGate(events, appId, { now = new Date() } = {}) {
  const evs = (events ?? []).filter((e) => e.app_id === appId)
  const score = evs.filter((e) => e.event === 'role/scored').at(-1)
  if (!score || score.source_verdict !== 'plausible') return { required: false, ok: true, status: null, stale: false }
  const trace = evs.filter((e) => e.event === 'role/traced' && e.ts > score.ts).at(-1)
  const cmd = `hj source posting ${appId} --traced-to <the employer's posting> --write`
  if (!trace) {
    return { required: true, ok: false, status: 'none', stale: false,
      error: `role ${appId} was scored plausible (found outside the employer's own system) and has not been traced; run: ${cmd}` }
  }
  if (trace.status !== 'open') {
    const why = trace.changes ? `: ${trace.changes}` : ''
    return { required: true, ok: false, status: trace.status, stale: false, trace, changes: trace.changes ?? null,
      error: `the employer's own posting is ${trace.status}${why}; score the role again before building on it, or run: ${cmd}` }
  }
  const age = (now instanceof Date ? now.getTime() : Date.parse(now)) - Date.parse(trace.ts)
  return { required: true, ok: true, status: 'open', stale: Number.isFinite(age) && age > TRACE_STALE_MS, trace, url: trace.url }
}

/** The trace as one or two plain lines: status, URL and what differs. */
export function asTraceText(r) {
  const where = r.written ? ' (role/traced written)' : r.dry_run ? ' (dry run: nothing written)' : ''
  return [`trace ${r.status}: ${r.url}${where}`,
    `  ${r.changes ?? (r.title ? `the same role is open there: "${r.title}"` : 'the same role is open there')}`].join('\n')
}

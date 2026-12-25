// Plan 047: one place that holds the session's `haxjobs.plan` projection for seats that are not given the projection
// hook (the turn's working area is a chat node). The input-dock seat, which is mounted while a session is open and is
// given `useProjection`, publishes into it.
let current
const listeners = new Set()

export function publishPlan(plan) {
  if (plan === current) return
  current = plan
  for (const fn of [...listeners]) { try { fn() } catch { /* a listener's failure is its own */ } }
}
export function readPlan() { return current }
export function subscribePlan(fn) { listeners.add(fn); return () => listeners.delete(fn) }

/** "40s", "1 min", "12 min", "1 h 5 min": how long a turn took, plainly. */
export function tookWords(ms) {
  const s = Math.max(1, Math.round(Number(ms) / 1000))
  if (!Number.isFinite(s)) return ''
  if (s < 60) return `${s}s`
  const m = Math.round(s / 60)
  if (m < 60) return `${m} min`
  return `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`
}

/**
 * What one turn's working area says. `steps` are the turn's own plan steps, else []. Running: Hax's opening sentence and how
 * far along (the live line under it has the time). Ended: what was really done; a step nobody ticked is counted as not done.
 */
export function workAreaView({ steps = [], intro = null, closed = false, stopped = false, failed = false, tookMs = null } = {}) {
  const list = Array.isArray(steps) ? steps : []
  const done = list.filter((s) => s.status === 'completed').length
  const took = tookMs != null ? tookWords(tookMs) : ''
  const far = list.length ? `${done} of ${list.length} done` : ''
  if (!closed) return { state: 'running', title: intro || 'Working on it', meta: far }
  if (stopped) return { state: 'stopped', title: 'Stopped', meta: far }
  if (failed) return { state: 'failed', title: 'Did not finish', meta: far }
  const title = !list.length || done === list.length ? 'Done' : `${done} of ${list.length} steps done`
  return { state: list.length && done < list.length ? 'partial' : 'done', title, meta: took }
}

const ING = 'answer ask build call check choose clear close collect compare confirm copy count create decide describe draft edit extract fetch fill filter find fix follow gather get go inspect list load look make map mark match measure move open parse pick plan prepare pull put rank read rebuild record remove render review rewrite run save scan score search see select send set show sort start stop submit summarise summarize take test tick tidy tie try update use verify wait weigh word work wrap write'.split(' ')
const DOUBLED = { get: 'getting', put: 'putting', run: 'running', set: 'setting', stop: 'stopping', plan: 'planning', submit: 'submitting', map: 'mapping', wrap: 'wrapping', scan: 'scanning', tie: 'tying', see: 'seeing' }

/** "Read the Anabas offer email" becomes "Reading the Anabas offer email"; words that are not a known verb stay as they are. */
export function doingWords(text) {
  const s = String(text ?? '').replace(/\s+/g, ' ').trim().replace(/\.$/, '')
  const m = /^([A-Za-z]+)(.*)$/.exec(s)
  if (!m) return s
  const verb = m[1].toLowerCase()
  if (!ING.includes(verb)) return s
  const ing = DOUBLED[verb] ?? (verb.endsWith('e') ? `${verb.slice(0, -1)}ing` : `${verb}ing`)
  return ing[0].toUpperCase() + ing.slice(1) + m[2]
}

/** How long a finished step keeps the live line before it says Hax is thinking it over; a shorter gap only flickers. */
const LINGER_MS = 7000

/** The live line: what Hax is doing this moment, or what it has just done while it takes it in, else that it is thinking. */
export function liveWords(plan, at = Date.now()) {
  const now = plan?.now
  if (!now?.text) return 'Thinking'
  return now.ended && at - now.ended > LINGER_MS ? 'Thinking it through' : doingWords(now.text)
}

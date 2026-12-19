// Plan 014 S4: the recon loop's machinery. A question is a saved search ("who employs office cleaners in East
// London?"), a run records what one search of it found, and a question is not searched again until its every_days has
// passed. Everything here is a pure function: campaign/bin/discover.mjs reads and writes the two files, and the
// discover-recon skill runs the searches in the browser. The budget bounds a run (owner, 2026-11-30: "not
// overwhelmingly mass searching the internet").
import { normaliseName } from '../../../hj/lib/source.mjs'

export const RECON_SCHEMA = 'hax.recon/1'
export const FOUND_KINDS = ['employer', 'agency', 'board', 'list']
const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const DAY = 864e5
const text = (v) => typeof v === 'string' && v.trim() !== ''
const positiveWhole = (v) => Number.isInteger(v) && v > 0
const timeOf = (ts) => {
  if (ts instanceof Date) return Number.isFinite(ts.getTime()) ? ts.getTime() : null
  if (typeof ts === 'number') return Number.isFinite(ts) ? ts : null
  const t = Date.parse(ts)
  return Number.isFinite(t) ? t : null
}
const dayOf = (now) => new Date(now).toISOString().slice(0, 10)
const iso = (now) => new Date(now).toISOString().replace(/\.\d{3}Z$/, 'Z')

/** The searches recorded on the same UTC day as now; the budget is spent by them. */
function runsToday(runs, now) {
  const today = dayOf(now)
  return (Array.isArray(runs) ? runs : []).filter((r) => {
    const t = timeOf(r?.ts)
    return t !== null && new Date(t).toISOString().slice(0, 10) === today
  })
}

/**
 * What is wrong with recon.json, as a list of lines with the question named. A sound file returns []. `profileIds`
 * are the person's own profile ids, so a question cannot point at work they do not do.
 */
export function checkRecon(data, profileIds) {
  const problems = []
  if (!data || data.schema !== RECON_SCHEMA) problems.push(`schema must be ${RECON_SCHEMA}`)
  if (!positiveWhole(data?.budget?.searches_per_run)) problems.push('budget.searches_per_run must be a positive whole number')
  const questions = Array.isArray(data?.questions) ? data.questions : []
  if (!questions.length) problems.push('questions must list at least one question')
  const known = new Set(profileIds ?? [])
  const ids = new Set()
  questions.forEach((q, i) => {
    const where = text(q?.id) ? q.id : `question ${i + 1}`
    if (!text(q?.id) || !ID.test(q.id)) problems.push(`${where}: id must be lower-case words joined by hyphens`)
    else if (ids.has(q.id)) problems.push(`${where}: id is used twice`)
    else ids.add(q.id)
    if (!text(q?.question)) problems.push(`${where}: no question text`)
    if (!Array.isArray(q?.profiles) || !q.profiles.length) problems.push(`${where}: no profiles`)
    else for (const p of q.profiles) if (!known.has(p)) problems.push(`${where}: unknown profile "${p}"`)
    if (!Array.isArray(q?.searches) || !q.searches.length) problems.push(`${where}: no searches`)
    else for (const s of q.searches) if (!text(s)) problems.push(`${where}: a search is empty`)
    if (!positiveWhole(q?.every_days)) problems.push(`${where}: every_days must be a positive whole number`)
  })
  return problems
}

/** The questions not searched in the last every_days days, in the file's order. */
export function dueQuestions(data, runs, now) {
  const at = timeOf(now) ?? Date.now()
  const lines = Array.isArray(runs) ? runs : []
  return (data?.questions ?? []).filter((q) => {
    if (!positiveWhole(q?.every_days)) return true
    const cutoff = at - q.every_days * DAY
    return !lines.some((r) => r?.question === q.id && timeOf(r?.ts) !== null && timeOf(r.ts) >= cutoff)
  })
}

/**
 * The searches to run now: the due questions' searches in the file's order, cut at what is left of today's budget.
 * Returns the searches with their question, and the budget arithmetic so a run can say how much it has left.
 */
export function plan(data, runs, now) {
  const lines = Array.isArray(runs) ? runs : []
  const budget = positiveWhole(data?.budget?.searches_per_run) ? data.budget.searches_per_run : 0
  const usedToday = runsToday(lines, now).length
  const left = Math.max(0, budget - usedToday)
  const due = dueQuestions(data, lines, now)
  const searches = []
  for (const q of due) {
    for (const search of q.searches ?? []) {
      if (searches.length >= left) break
      searches.push({ question: q.id, questionText: q.question, search })
    }
    if (searches.length >= left) break
  }
  return { now: iso(now), budget, usedToday, left, due: due.map((q) => q.id), searches }
}

/**
 * Every name the recorded searches found, once, case aside: the first line that named it is kept, with its
 * question, date, address, kind and note. A later line that repeats a name adds nothing (the same employer found by
 * two questions is one employer to check).
 */
export function foundSoFar(runs) {
  const out = []
  const seen = new Set()
  for (const r of Array.isArray(runs) ? runs : []) {
    const date = timeOf(r?.ts) === null ? null : new Date(r.ts).toISOString().slice(0, 10)
    for (const f of r?.found ?? []) {
      const name = text(f?.name) ? f.name.trim() : ''
      if (!name) continue
      const key = name.toLowerCase().replace(/\s+/g, ' ')
      if (seen.has(key)) continue
      seen.add(key)
      out.push({ name, question: r.question ?? null, date, url: f.url ?? null, kind: f.kind ?? null, note: f.note ?? '' })
    }
  }
  return out
}

/** Why one search may not be recorded now; [] when it may. */
export function recordProblems(data, runs, { question, search, now } = {}) {
  const q = (data?.questions ?? []).find((x) => x.id === question)
  if (!q) return [`no question "${question}" in recon.json`]
  const problems = []
  if (!text(search)) problems.push('--search must name the search')
  else if (!(q.searches ?? []).includes(search)) problems.push(`"${search}" is not listed under question "${question}"`)
  const budget = data?.budget?.searches_per_run
  if (!positiveWhole(budget)) problems.push('budget.searches_per_run must be a positive whole number')
  else {
    const used = runsToday(runs, now).length
    if (used >= budget) problems.push(`today's budget of ${budget} searches is spent (${used} recorded today)`)
  }
  return problems
}

/**
 * The one line to append for a recorded search, or the problems that stop it. A search that found nothing is a line
 * with `found: []`: that is an answer too (nothing named this time).
 */
export function runLine(data, runs, { question, search, found = [], by, model, now = Date.now() } = {}) {
  const problems = recordProblems(data, runs, { question, search, now })
  if (!['agent', 'owner'].includes(by)) problems.push('--by must be agent or owner')
  if (!text(model)) problems.push('--model must name the model id')
  const finds = []
  for (const f of found) {
    if (!text(f?.name)) { problems.push('a --found entry has no name'); continue }
    if (!text(f?.url)) { problems.push(`--found "${f.name}" has no url`); continue }
    if (!FOUND_KINDS.includes(f?.kind)) problems.push(`--found "${f.name}" has kind "${f.kind}": must be one of ${FOUND_KINDS.join(', ')}`)
    finds.push({ name: f.name.trim(), url: f.url.trim(), kind: f.kind, note: String(f.note ?? '').trim() })
  }
  if (problems.length) return { ok: false, problems, line: null }
  return { ok: true, problems: [], line: { ts: iso(now), question, search, found: finds, by, model } }
}

/**
 * What to do with one name found: "on file" when the employers record already has it (compared with
 * normaliseName, so "Acme Ltd" and "Acme Limited" are one company), else the source check that records it, then
 * probe for a careers-site entry. A board or a list is not an employer: it says how to read that.
 */
export function nextStep(found, employers) {
  const want = normaliseName(found?.name)
  if ((employers ?? []).some((e) => normaliseName(e?.name) === want)) return 'on file'
  if (found?.kind === 'board') return `node campaign/bin/discover.mjs boards --from <a file naming ${found.url}>`
  if (found?.kind === 'list') return `read the list at ${found.url} and add the employers it names`
  const kind = found?.kind === 'agency' ? 'agency' : 'employer'
  return `node hj/bin/hj.mjs source check "${found?.name}" --website ${found?.url} --add ${kind} --write\n` +
    `  node campaign/bin/discover.mjs probe ${found?.url}`
}

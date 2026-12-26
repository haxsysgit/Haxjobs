// Plan 053b slice 6: choose the worst fault that came back from the run record (hj/lib/runs.mjs). A fault counts as
// coming back when it was seen on two days, or three times in one day, which is the same line runs.mjs draws. The
// worst one comes first: most days, then most times, then by tool and reason so the choice never wobbles.
import { cleanInt, cleanText } from './store.mjs'

const isPlain = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)
const bad = (message) => { throw new Error(`creator: ${message}`) }

/** True when a fault has come back by the run record's rule: two days, or three times in one. */
export const qualifies = (fault) => isPlain(fault) && Number.isInteger(fault.days) && Number.isInteger(fault.times) && (fault.days >= 2 || fault.times >= 3)

function cleanFault(raw) {
  if (!isPlain(raw)) bad('a fault must be an object')
  const fault = {
    tool: cleanText(raw.tool, { field: 'fault.tool', max: 80 }),
    why: cleanText(raw.why, { field: 'fault.why', max: 200 }),
    times: cleanInt(raw.times, { field: 'fault.times', min: 0 }),
    days: cleanInt(raw.days, { field: 'fault.days', min: 0 }),
  }
  if (raw.first !== undefined) fault.first = cleanText(raw.first, { field: 'fault.first', max: 40 })
  if (raw.last !== undefined) fault.last = cleanText(raw.last, { field: 'fault.last', max: 40 })
  if (raw.worked_since !== undefined) fault.worked_since = cleanInt(raw.worked_since, { field: 'fault.worked_since', min: 0 })
  if (raw.chats !== undefined) {
    if (!Array.isArray(raw.chats)) bad('fault.chats must be a list')
    fault.chats = raw.chats.slice(0, 5).map((chat, n) => cleanText(chat, { field: `fault.chats[${n}]`, max: 80 }))
  }
  return fault
}

/** Counts the faults that come back from whole run rows, the same way runs.mjs does. */
function fromRuns(runs) {
  if (!Array.isArray(runs)) bad('runs must be a list')
  const seen = new Map()
  for (const run of runs) {
    if (!isPlain(run)) bad('each run must be an object')
    const runAt = run.at
    for (const fault of Array.isArray(run.faults) ? run.faults : []) {
      if (!isPlain(fault)) bad('each fault must be an object')
      const at = fault.at ?? runAt
      if (typeof at !== 'string') bad('a fault in a run needs a time')
      const key = `${fault.tool} | ${fault.why}`
      const found = seen.get(key) ?? { tool: fault.tool, why: fault.why, at: [], chats: new Set() }
      found.at.push(at)
      if (typeof run.chat === 'string') found.chats.add(run.chat)
      seen.set(key, found)
    }
  }
  return [...seen.values()].map((found) => {
    const days = new Set(found.at.map((at) => at.slice(0, 10))).size
    const first = found.at.reduce((a, b) => (a < b ? a : b)).slice(0, 10)
    const last = found.at.reduce((a, b) => (a > b ? a : b)).slice(0, 10)
    return { tool: found.tool, why: found.why, times: found.at.length, days, first, last, chats: [...found.chats].slice(0, 5) }
  })
}

/** The faults in a summary, a list of faults, or whole run rows. */
function faultsOf(source) {
  if (Array.isArray(source)) return source
  if (!isPlain(source)) bad('give the run summary, a list of faults, or run rows')
  if (Array.isArray(source.faults)) return source.faults
  if (Array.isArray(source.runs)) return fromRuns(source.runs)
  bad('the run record has no faults to read')
}

/** The faults that qualify as coming back, worst first. */
export function recurringFaults(source) {
  return faultsOf(source).map(cleanFault).filter(qualifies)
    .sort((a, b) => b.days - a.days || b.times - a.times || a.tool.localeCompare(b.tool) || a.why.localeCompare(b.why))
}

/** The worst fault that came back, or null when none has come back enough to fix. */
export function worstFaultOrNull(source) {
  return recurringFaults(source)[0] ?? null
}

/** The worst fault that came back. Refuses when none qualifies: Hax should not invent a fault to fix. */
export function worstFault(source) {
  const fault = worstFaultOrNull(source)
  if (fault) return fault
  throw Object.assign(new Error('creator: no fault has come back often enough to fix; a fault must be seen on two days, or three times in one day, before it is taken up'), { code: 'no-fault' })
}

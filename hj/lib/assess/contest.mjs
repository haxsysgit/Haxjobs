// Plan 032 S4: contesting a gate. The person's "That's not right" on a stopped or doubtful gate is the owner's own
// role/scored line (assess override, with the owner's words) plus a record of the gate they contested, so A job can
// show the gate as contested and the window can offer "Show the record". Person only: the app's contest_gate op calls
// this, and Hax's op_run refuses it.
import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs'
import { join } from 'node:path'
import { display, paths } from '../root.mjs'
import { effective, readTimeline } from '../timeline.mjs'
import { withLock } from '../lock.mjs'
import { overrideAssessment } from './commit.mjs'

export const GATE_LABELS = Object.freeze({
  out_of_scope: 'Title',
  right_to_work: 'Right to work',
  place: 'Place',
  hours: 'Hours',
  rate: 'Pay',
  contract: 'Contract',
  licence: 'Licence',
  site: 'Site',
  seniority: 'Seniority',
  stopgap: 'Stopgap',
  legitimacy: 'A real job',
})

export const gateLabel = (gate) => GATE_LABELS[gate] ?? String(gate ?? '').replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase())

const GATE = /^[a-z][a-z0-9_]{0,39}$/
// Plan 033 S4: a failed check that is not a gate (for example the score) can be disputed too; these are the step ids.
export const CHECK_LABELS = Object.freeze({
  posting: 'A real posting', form: 'The application form', facts: 'The advert, read into facts', second: 'A second reader',
  legitimacy: 'A real job', class: 'The kind of work', gates: 'Your rules', evidence: 'Your evidence',
  score: 'Worth applying', against: 'The case against', review: 'A fresh review', commit: 'Recorded', fit: 'The fit check',
})
export const checkLabel = (check) => CHECK_LABELS[check] ?? String(check ?? '').replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase())
const noMs = (d) => d.toISOString().replace(/\.\d{3}Z$/, 'Z')
const contestsPath = (root, appId) => join(paths(root).applications, appId, 'assess', 'contests.json')
const readJson = (file) => {
  try { return JSON.parse(readFileSync(file, 'utf8')) } catch { return null }
}

/** Every contest recorded for one role, oldest first. A missing or unreadable file is an empty list. */
export function readContests(root, appId) {
  const file = contestsPath(root, appId)
  if (!existsSync(file)) return []
  const doc = readJson(file)
  return Array.isArray(doc?.contests) ? doc.contests.filter((c) => c && (typeof c.gate === 'string' || typeof c.check === 'string')) : []
}

/** The latest contest for each gate, keyed by gate id. */
export function contestedGates(root, appId) {
  const out = new Map()
  for (const c of readContests(root, appId)) if (typeof c.gate === 'string') out.set(c.gate, c)
  return out
}

/** The latest contest for each non-gate check, keyed by step id. */
export function contestedChecks(root, appId) {
  const out = new Map()
  for (const c of readContests(root, appId)) if (typeof c.check === 'string') out.set(c.check, c)
  return out
}

/** A valid gate id and a non-empty word from the person. */
export function checkContestNeeds(gate, words) {
  if (typeof gate !== 'string' || !GATE.test(gate)) throw new Error('contest_gate: --gate must name a gate, for example place or right_to_work')
  if (typeof words !== 'string' || !words.trim()) throw new Error('contest_gate: --words is what the person said')
  if (words.trim().length > 1000) throw new Error('contest_gate: --words can be at most 1000 characters')
  return { gate, words: words.trim() }
}

/**
 * Is this gate one the check stopped at or doubted? Refuses when it passed, is unknown, or there is no gate record.
 * Returns { gate, label, result, detail }.
 */
export function contestCheck(root, appId, { gate } = {}) {
  const check = checkContestNeeds(gate, 'placeholder')
  const dir = join(paths(root).applications, appId, 'assess')
  const gates = readJson(join(dir, 'gates.json'))?.data ?? null
  const legitimacy = readJson(join(dir, 'legitimacy.json'))?.data ?? null
  if (!gates && !(check.gate === 'legitimacy' && legitimacy?.verdict === 'fail')) {
    throw new Error(`contest_gate: ${appId} has no gate record to contest`)
  }
  if (check.gate === 'legitimacy' && legitimacy?.verdict === 'fail') {
    return { gate: 'legitimacy', label: gateLabel('legitimacy'), result: 'fail', detail: 'the legitimacy check failed' }
  }
  const entry = (gates.gates ?? []).find((g) => g?.gate === check.gate) ?? null
  const stopped = gates.stopped_at === check.gate
  const doubtful = entry && ['fail', 'unknown'].includes(entry.result)
  if (!entry && !stopped) throw new Error(`contest_gate: "${check.gate}" is not a stopped or doubtful gate on ${appId}`)
  if (entry && !doubtful && !stopped) throw new Error(`contest_gate: the ${gateLabel(check.gate).toLowerCase()} gate passed on ${appId}; there is nothing to contest`)
  return {
    gate: check.gate,
    label: gateLabel(check.gate),
    result: entry?.result ?? 'fail',
    detail: entry?.detail ?? `stopped at ${check.gate}`,
  }
}

/** The verdict the owner's line takes: the existing APPLY or MAYBE if there is one, else MAYBE. */
function verdictFor(root, appId) {
  let lines = []
  try { lines = effective(readTimeline(paths(root).timeline).events).filter((e) => e.app_id === appId && e.event === 'role/scored') } catch { /* no timeline */ }
  const existing = lines.at(-1)?.verdict ?? readJson(join(paths(root).applications, appId, 'assess', 'score.json'))?.data?.verdict ?? null
  return ['APPLY', 'MAYBE'].includes(existing) ? existing : 'MAYBE'
}

/**
 * The person contests one gate on a role: an owner's role/scored line with their words (assess override) and a record
 * of the contested gate. Writes nothing on a dry run. Returns { wrote, said, gate, label, words, verdict, contest, line,
 * file }.
 */
export function contestGate(root, appId, { gate, words, by = 'owner', now = new Date(), dryRun = false } = {}) {
  if (by !== 'owner') throw new Error('contest_gate is the person\'s own press; it is recorded by owner only')
  const clean = checkContestNeeds(gate, words)
  const check = contestCheck(root, appId, { gate: clean.gate })
  const verdict = verdictFor(root, appId)
  const said = `Recorded your words on the ${check.label.toLowerCase()} gate and wrote your own score line; the gate no longer stops this role`
  if (dryRun) return { wrote: false, dry_run: true, said, gate: clean.gate, label: check.label, words: clean.words, verdict, check }
  const { line } = overrideAssessment(root, appId, { verdict, words: clean.words, model: 'owner' })
  const file = contestsPath(root, appId)
  const contest = { gate: clean.gate, label: check.label, words: clean.words, at: noMs(now), by: 'owner', verdict, line_ts: line.ts }
  mkdirSync(join(paths(root).applications, appId, 'assess'), { recursive: true })
  withLock(file, () => {
    const existing = readContests(root, appId)
    const doc = { schema: 'hax.assess/contests/1', app_id: appId, contests: [...existing, contest] }
    const temp = `${file}.${process.pid}.tmp`
    writeFileSync(temp, JSON.stringify(doc, null, 2) + '\n')
    renameSync(temp, file)
  })
  return { wrote: true, dry_run: false, said, gate: clean.gate, label: check.label, words: clean.words, verdict, contest, line, file: display(root, file) }
}


/** A check id and the person's words; checks that are gates use the gate path instead. */
export function checkDisputeNeeds(check, words) {
  if (typeof check !== 'string' || !GATE.test(check)) throw new Error('check_dispute: --check must name a check, for example score')
  if (!Object.hasOwn(CHECK_LABELS, check) || check === 'gates' || check === 'legitimacy') throw new Error(`check_dispute: "${check}" is not a check this path records; a gate is contested with --gate`)
  if (typeof words !== 'string' || !words.trim()) throw new Error('check_dispute: --words is what the person said')
  if (words.trim().length > 1000) throw new Error('check_dispute: --words can be at most 1000 characters')
  return { check, words: words.trim() }
}

/**
 * Plan 033 S4: the person disputes a failed check that is not a gate (for example the score). Their words become
 * their own role/scored line (an owner override), the latest contest for that check is recorded in
 * assess/contests.json, and A job shows the check as contested instead of stopping at it. Person only.
 */
export function disputeCheck(root, appId, { check, words, by = 'owner', now = new Date(), dryRun = false } = {}) {
  if (by !== 'owner') throw new Error('check_dispute is the person\'s own press; it is recorded by owner only')
  const clean = checkDisputeNeeds(check, words)
  const label = checkLabel(clean.check)
  const verdict = verdictFor(root, appId)
  const said = `Recorded your words on the ${label.toLowerCase()} check and wrote your own score line; the check no longer stops this role`
  if (dryRun) return { wrote: false, dry_run: true, said, check: clean.check, label, words: clean.words, verdict }
  const { line } = overrideAssessment(root, appId, { verdict, words: clean.words, model: 'owner' })
  const file = contestsPath(root, appId)
  const contest = { check: clean.check, label, words: clean.words, at: noMs(now), by: 'owner', verdict, line_ts: line.ts }
  mkdirSync(join(paths(root).applications, appId, 'assess'), { recursive: true })
  withLock(file, () => {
    const existing = readContests(root, appId)
    const doc = { schema: 'hax.assess/contests/1', app_id: appId, contests: [...existing, contest] }
    const temp = `${file}.${process.pid}.tmp`
    writeFileSync(temp, JSON.stringify(doc, null, 2) + '\n')
    renameSync(temp, file)
  })
  return { wrote: true, dry_run: false, said, check: clean.check, label, words: clean.words, verdict, contest, line, file: display(root, file) }
}

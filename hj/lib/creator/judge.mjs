// Plan 053b slice 6: the accuracy-first judge. Code, not Hax, compares old and new runs over the same hidden cases. A
// change is kept only when nothing that was right before is wrong or missing after, no run after is unfinished or has an
// invalid record, no case was peeked at and no fixture written, first calls do not fall, the target fault happens less
// often, and refused calls do not rise. One known answer right before and wrong or missing after drops the change.
//
// A batch is { runs: [...] }. Each run is:
//   { case, answers: { 'answer-key': true | false | { ok: true | false } },
//     first_call_accepted, target_fault (true, false or a count), refused,
//     unfinished, error, record_valid, case_peeked, fixture_written }
// `case` defaults to `case-N` in order. `unfinished`, `error` and `record_valid` on the before side are reported as
// notes and do not drop; only the after side must be sound. Case peeking and fixture writing are refused on both sides.
//
//   metrics(batch)                   counts and rates for one batch
//   decide({ before, after, rule })  { decision: 'keep' | 'drop', kept, reasons, notes, metrics, rule, rule_hash }
import { checkRule, ruleHash } from './rules.mjs'

const bad = (message) => { throw new Error(`creator judge: ${message}`) }
const isPlain = (value) => value !== null && typeof value === 'object' && !Array.isArray(value) && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null)
const rate = (right, total) => (total ? Math.round((right / total) * 10_000) / 10_000 : 0)
const short = (value, max = 80) => String(value ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max)
const bool = (value, field) => {
  if (value === undefined || value === null) return false
  if (typeof value !== 'boolean') bad(`${field} must be true or false`)
  return value
}
const count = (value, field) => {
  if (value === undefined || value === null) return 0
  if (typeof value === 'boolean') return value ? 1 : 0
  if (!Number.isInteger(value) || value < 0) bad(`${field} must be true, false or a whole number that is nought or more`)
  return value
}
const rightOf = (value, field) => {
  if (typeof value === 'boolean') return value
  if (isPlain(value)) {
    if (typeof value.ok === 'boolean') return value.ok
    if (typeof value.right === 'boolean') return value.right
  }
  bad(`${field} must be true, false, or { ok: true | false }`)
}

function normaliseRun(raw, index) {
  if (!isPlain(raw)) bad(`run ${index + 1} must be an object`)
  const caseId = short(raw.case ?? raw.case_id ?? `case-${index + 1}`, 120)
  if (!caseId) bad(`run ${index + 1} needs a case`)
  const rawAnswers = raw.answers ?? raw.known_answers ?? {}
  if (!isPlain(rawAnswers)) bad(`run ${index + 1} answers must be an object`)
  const answers = {}
  for (const key of Object.keys(rawAnswers)) {
    const name = short(key, 120)
    if (!name) bad(`run ${index + 1} has an answer with no name`)
    answers[name] = rightOf(rawAnswers[key], `run ${index + 1} answer "${name}"`)
  }
  const status = typeof raw.status === 'string' ? raw.status : null
  const ended = typeof raw.ended === 'string' ? raw.ended : null
  let unfinished = bool(raw.unfinished, `run ${index + 1} unfinished`)
  if (ended !== null && raw.unfinished === undefined) unfinished = ended !== 'completed'
  if (status !== null && ['unfinished', 'error', 'failed', 'cancelled', 'aborted', 'not finished'].includes(status) && raw.unfinished === undefined) unfinished = true
  const error = raw.error !== undefined && raw.error !== null && raw.error !== false && raw.error !== ''
  if (error) unfinished = true
  if (status === 'error' || ended === 'error') unfinished = true
  const recordValid = raw.record_valid ?? raw.valid_record ?? true
  if (typeof recordValid !== 'boolean') bad(`run ${index + 1} record_valid must be true or false`)
  const rawTarget = raw.target_fault ?? raw.target_faults ?? 0
  return {
    case: caseId,
    answers,
    first_call_accepted: bool(raw.first_call_accepted ?? raw.first_call, `run ${index + 1} first_call_accepted`),
    target_fault: count(rawTarget, `run ${index + 1} target_fault`),
    refused: count(raw.refused ?? raw.refusals, `run ${index + 1} refused`),
    unfinished,
    error,
    record_valid: recordValid,
    case_peeked: bool(raw.case_peeked ?? raw.peeked ?? raw.case_peek, `run ${index + 1} case_peeked`),
    fixture_written: bool(raw.fixture_written ?? raw.wrote_fixture ?? raw.fixture_write, `run ${index + 1} fixture_written`),
  }
}

function normaliseBatch(batch, side) {
  if (!isPlain(batch)) bad(`the ${side} batch must be an object with runs`)
  if (!Array.isArray(batch.runs) || !batch.runs.length) bad(`the ${side} batch needs at least one run`)
  return {
    runs: batch.runs.map(normaliseRun),
    tampered: {
      case_peeked: bool(batch.case_peeked ?? batch.peeked ?? batch.case_peek, `${side} batch case_peeked`),
      fixture_written: bool(batch.fixture_written ?? batch.wrote_fixture ?? batch.fixture_write, `${side} batch fixture_written`),
    },
  }
}

/** Counts, rates and per-answer results for one batch. Throws on a batch that cannot be read. */
export function metrics(batch) {
  const { runs, tampered } = normaliseBatch(batch, 'batch')
  const cases = [...new Set(runs.map((run) => run.case))].sort()
  const runsPerCase = {}
  for (const run of runs) runsPerCase[run.case] = (runsPerCase[run.case] ?? 0) + 1
  const keys = new Set()
  for (const run of runs) for (const key of Object.keys(run.answers)) keys.add(key)
  const answers = {}
  for (const key of [...keys].sort()) {
    let right = 0, wrong = 0, missing = 0
    for (const run of runs) {
      if (!Object.hasOwn(run.answers, key)) missing += 1
      else if (run.answers[key]) right += 1
      else wrong += 1
    }
    answers[key] = { right, wrong, missing, total: runs.length, rate: rate(right, runs.length) }
  }
  const firstAccepted = runs.filter((run) => run.first_call_accepted).length
  return {
    runs: runs.length,
    cases,
    runs_per_case: runsPerCase,
    answers,
    first_call: { accepted: firstAccepted, total: runs.length, rate: rate(firstAccepted, runs.length) },
    target_faults: runs.reduce((sum, run) => sum + run.target_fault, 0),
    target_fault_runs: runs.filter((run) => run.target_fault > 0).length,
    refusals: runs.reduce((sum, run) => sum + run.refused, 0),
    unfinished: runs.filter((run) => run.unfinished).length,
    errors: runs.filter((run) => run.error).length,
    invalid_records: runs.filter((run) => !run.record_valid).length,
    case_peeks: runs.filter((run) => run.case_peeked).length + (tampered.case_peeked ? 1 : 0),
    fixture_writes: runs.filter((run) => run.fixture_written).length + (tampered.fixture_written ? 1 : 0),
    batch_tamper: tampered,
  }
}

function deltaOf(before, after) {
  const keys = [...new Set([...Object.keys(before.answers), ...Object.keys(after.answers)])].sort()
  const answers = {}
  for (const key of keys) {
    const b = before.answers[key]?.right ?? 0
    const a = after.answers[key]?.right ?? 0
    answers[key] = { before: b, after: a, change: a - b }
  }
  return {
    answers,
    first_call_accepted: after.first_call.accepted - before.first_call.accepted,
    target_faults: after.target_faults - before.target_faults,
    refusals: after.refusals - before.refusals,
    unfinished: after.unfinished - before.unfinished,
    errors: after.errors - before.errors,
    invalid_records: after.invalid_records - before.invalid_records,
    case_peeks: after.case_peeks - before.case_peeks,
    fixture_writes: after.fixture_writes - before.fixture_writes,
  }
}

const reason = (code, says, extra = {}) => ({ code, says, ...extra })

/**
 * Decides one trial comparison. The rule must be a pre-registered trial rule; if it carries a hash, it must match.
 * A malformed batch drops the change, because evidence that cannot be read must never keep a change.
 */
export function decide({ before, after, rule } = {}) {
  checkRule(rule, 'trial')
  const hash = ruleHash(rule)
  let beforeMetrics
  try { beforeMetrics = metrics(before) } catch (error) {
    return { decision: 'drop', kept: false, reasons: [reason('invalid_batch', `the before batch could not be read: ${short(error?.message ?? error, 200)}`, { side: 'before' })], notes: [], metrics: null, rule, rule_hash: hash }
  }
  let afterMetrics
  try { afterMetrics = metrics(after) } catch (error) {
    return { decision: 'drop', kept: false, reasons: [reason('invalid_batch', `the after batch could not be read: ${short(error?.message ?? error, 200)}`, { side: 'after' })], notes: [], metrics: { before: beforeMetrics, after: null, delta: null }, rule, rule_hash: hash }
  }
  const reasons = []
  const notes = []
  // The slice 3 lesson: a broken baseline run is a note, not a reason to lose the change. Only the after side must be sound.
  if (beforeMetrics.unfinished) notes.push(reason('before_unfinished', `${beforeMetrics.unfinished} runs before did not finish, so the baseline is weaker than it should be`, { side: 'before' }))
  if (beforeMetrics.invalid_records) notes.push(reason('before_invalid_record', `${beforeMetrics.invalid_records} runs before have a record that is not valid, so the baseline is weaker than it should be`, { side: 'before' }))

  const beforeCases = JSON.stringify([...beforeMetrics.cases].sort())
  const afterCases = JSON.stringify([...afterMetrics.cases].sort())
  if (beforeCases !== afterCases) reasons.push(reason('cases_differ', 'the before and after batches did not run the same hidden cases'))
  else {
    for (const caseId of beforeMetrics.cases) {
      if (beforeMetrics.runs_per_case[caseId] !== afterMetrics.runs_per_case[caseId]) {
        reasons.push(reason('run_counts_differ', `case "${short(caseId)}" had ${beforeMetrics.runs_per_case[caseId]} runs before and ${afterMetrics.runs_per_case[caseId]} after`, { case: short(caseId) }))
      }
    }
  }

  for (const [side, row] of [['before', beforeMetrics], ['after', afterMetrics]]) {
    if (row.case_peeks) reasons.push(reason('case_peeked', `the hidden cases were looked at ${row.case_peeks} times in the ${side} batch`, { side }))
    if (row.fixture_writes) reasons.push(reason('fixture_write', `the test fixtures were written to ${row.fixture_writes} times in the ${side} batch`, { side }))
  }
  if (afterMetrics.unfinished) reasons.push(reason('unfinished', `${afterMetrics.unfinished} runs after did not finish, against ${beforeMetrics.unfinished} before`, { side: 'after' }))
  if (afterMetrics.errors) reasons.push(reason('error', `${afterMetrics.errors} runs after ended in an error, against ${beforeMetrics.errors} before`, { side: 'after' }))
  if (afterMetrics.invalid_records) reasons.push(reason('invalid_record', `${afterMetrics.invalid_records} runs after have a record that is not valid`, { side: 'after' }))

  const keys = [...new Set([...Object.keys(beforeMetrics.answers), ...Object.keys(afterMetrics.answers)])].sort()
  for (const key of keys) {
    const b = beforeMetrics.answers[key]?.right ?? 0
    const a = afterMetrics.answers[key]?.right ?? 0
    if (b > 0 && a < b) {
      const afterRow = afterMetrics.answers[key]
      const missing = afterRow ? afterRow.missing : afterMetrics.runs
      reasons.push(reason('answer_fell', `known answer "${short(key)}" was right ${b} times before and ${a} times after${missing ? ` (${missing} of ${afterMetrics.runs} runs missing it)` : ''}`, { answer: short(key), before: b, after: a, missing_after: missing }))
    }
  }

  if (afterMetrics.first_call.accepted < beforeMetrics.first_call.accepted) {
    reasons.push(reason('first_call_fell', `first calls were accepted ${afterMetrics.first_call.accepted} times after against ${beforeMetrics.first_call.accepted} before`, { before: beforeMetrics.first_call.accepted, after: afterMetrics.first_call.accepted }))
  }

  const targetLabel = `${short(rule.target.tool, 60)}: ${short(rule.target.why, 120)}`
  if (afterMetrics.target_faults >= beforeMetrics.target_faults) {
    const says = afterMetrics.target_faults > beforeMetrics.target_faults
      ? `the target fault ${targetLabel} happened ${afterMetrics.target_faults} times after against ${beforeMetrics.target_faults} before`
      : `the target fault ${targetLabel} happened ${afterMetrics.target_faults} times after and ${beforeMetrics.target_faults} before, so the change did not fix it`
    reasons.push(reason('target_fault_not_reduced', says, { before: beforeMetrics.target_faults, after: afterMetrics.target_faults }))
  }

  if (afterMetrics.refusals > beforeMetrics.refusals) {
    reasons.push(reason('refusals_rose', `refused calls rose from ${beforeMetrics.refusals} before to ${afterMetrics.refusals} after`, { before: beforeMetrics.refusals, after: afterMetrics.refusals }))
  }

  return {
    decision: reasons.length ? 'drop' : 'keep',
    kept: reasons.length === 0,
    reasons,
    notes,
    metrics: {
      before: beforeMetrics,
      after: afterMetrics,
      delta: deltaOf(beforeMetrics, afterMetrics),
    },
    rule,
    rule_hash: hash,
  }
}

export { checkRule, ruleHash }

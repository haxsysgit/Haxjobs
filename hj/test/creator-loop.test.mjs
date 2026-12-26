// Plan 053b slice 6: the testable heart of the loop. Worst recurring fault, one change at a time in the app home's
// creator folder, a pure accuracy-first judge with a pre-registered rule, and a spending cap checked before a batch.
// Synthetic data only, in temporary folders.
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { recurringFaults, worstFault, worstFaultOrNull } from '../lib/creator/faults.mjs'
import { createChange, currentChange, dropChange, keepChange, readChanges, settleWaiting } from '../lib/creator/changes.mjs'
import { decide, metrics } from '../lib/creator/judge.mjs'
import { openBatch, readSpend, setSpendCap, settleBatch, spendWords } from '../lib/creator/spend.mjs'
import { diffHash, openStore, readEvents } from '../lib/creator/store.mjs'
import { registerRule, ruleHash, trialRule, watchRule } from '../lib/creator/rules.mjs'

const made = []
test.after(() => { for (const dir of made) rmSync(dir, { recursive: true, force: true }) })
const tempDir = (prefix) => { const dir = mkdtempSync(join(tmpdir(), prefix)); made.push(dir); return dir }
const NOW = new Date('2026-12-26T12:00:00Z')
const LATER = new Date('2026-12-26T12:10:00Z')
const TARGET = { tool: 'draft_company', why: 'refused: missing field "facts"' }

function makeAppHome() {
  const home = tempDir('hj-creator-loop-')
  const person = join(home, 'people', 'test')
  mkdirSync(person, { recursive: true })
  writeFileSync(join(person, 'hax.person.json'), JSON.stringify({ schema: 'hax.person/1' }))
  return { home, person, store: openStore(home, { personRoot: person }) }
}

const changeFields = {
  fault: TARGET,
  cause: 'The tool description asks for one shape and the input asks for another.',
  change: 'Make the draft_company input shape say facts as a list.',
  diff_hash: diffHash('- old line\n+ new line\n'),
  test: 'node --test hj/test/creator-loop.test.mjs: the judge keeps no regression',
}

test('the worst recurring fault comes first, and none qualifying is refused', () => {
  const summary = {
    faults: [
      { tool: 'draft_company', why: 'refused: missing field', times: 6, days: 2, first: '2026-12-01', last: '2026-12-02', worked_since: 0, chats: ['c1'] },
      { tool: 'assess_facts', why: 'refused: wrong type', times: 4, days: 3, first: '2026-11-30', last: '2026-12-03', worked_since: 1, chats: ['c2'] },
      { tool: 'contact_reach', why: 'refused: no query', times: 2, days: 1, first: '2026-12-02', last: '2026-12-02', worked_since: 0, chats: ['c3'] },
    ],
  }
  assert.equal(worstFault(summary).tool, 'assess_facts')
  assert.deepEqual(recurringFaults(summary).map((fault) => fault.tool), ['assess_facts', 'draft_company'])
  // On the same days and times the tool name keeps the choice steady.
  const tie = { faults: [
    { tool: 'zebra', why: 'refused: one', times: 3, days: 2 },
    { tool: 'alpha', why: 'refused: two', times: 3, days: 2 },
    { tool: 'beta', why: 'refused: three', times: 4, days: 2 },
  ] }
  assert.equal(worstFault(tie).tool, 'beta')
  assert.equal(worstFault({ faults: [{ tool: 'zebra', why: 'x', times: 3, days: 2 }, { tool: 'alpha', why: 'x', times: 3, days: 2 }] }).tool, 'alpha')

  // Whole run rows work too: one day with three faults of the same kind qualifies.
  const runs = [
    { chat: 'c1', at: '2026-12-01T09:00:00Z', faults: [{ tool: 'draft_company', why: 'refused: missing field', at: '2026-12-01T09:01:00Z' }] },
    { chat: 'c1', at: '2026-12-01T09:10:00Z', faults: [{ tool: 'draft_company', why: 'refused: missing field', at: '2026-12-01T09:11:00Z' }] },
    { chat: 'c1', at: '2026-12-01T09:20:00Z', faults: [{ tool: 'draft_company', why: 'refused: missing field', at: '2026-12-01T09:21:00Z' }] },
  ]
  assert.equal(worstFault({ runs }).days, 1)
  assert.equal(worstFault({ runs }).times, 3)

  // A fault seen once, or twice on one day, does not qualify: Hax must not invent a fault to fix.
  assert.equal(worstFaultOrNull({ faults: [{ tool: 'x', why: 'y', times: 2, days: 1 }] }), null)
  assert.throws(() => worstFault({ faults: [] }), /no fault has come back/)
  assert.throws(() => worstFault({ faults: [{ tool: 'x', why: 'y', times: 2, days: 1 }] }), /no fault has come back/)
})

test('records live in the app home creator folder, outside the person workspace, in an append-only log', () => {
  const { home, person, store } = makeAppHome()
  assert.equal(store.dir, join(home, 'creator'))
  assert.ok(!store.dir.startsWith(`${person}/`), 'creator records stay outside the person folder')
  assert.ok(existsSync(store.dir))
  assert.throws(() => openStore(person), /person's folder/)
  assert.throws(() => openStore(home, { personRoot: join(home, 'creator', 'people', 'test') }), /outside the person's workspace/)
})

test('one change at a time: trying, waiting, at most one waiting, then accepted or dropped with reason kept', () => {
  const { store } = makeAppHome()
  const rule = registerRule(trialRule({ target: TARGET }))
  assert.equal(ruleHash(rule), rule.hash)
  const first = createChange(store, { ...changeFields, rule, now: NOW })
  assert.equal(first.id, 'change-1')
  assert.equal(first.status, 'trying')
  assert.equal(first.rule_hash, ruleHash(rule))
  assert.equal(first.cause, changeFields.cause)
  assert.equal(first.change, changeFields.change)
  assert.equal(first.diff_hash, changeFields.diff_hash)
  assert.match(first.test, /judge/)
  assert.equal(currentChange(store).id, first.id)

  // A second change cannot start while the first is being tried.
  assert.throws(() => createChange(store, { ...changeFields, rule, now: NOW }), /still being tried/)

  // Keeping it moves it to waiting; the metrics and the registered rule are recorded.
  const metricsBefore = { answer_falls: [], target_faults_before: 6, target_faults_after: 0 }
  const kept = keepChange(store, { id: first.id, metrics: metricsBefore, now: LATER })
  assert.equal(kept.status, 'waiting')
  assert.deepEqual(kept.metrics, metricsBefore)
  assert.equal(currentChange(store).id, first.id)
  assert.equal(readChanges(store).length, 1)

  // At most one waiting: no new change may start, and the waiting change cannot be kept again.
  assert.throws(() => createChange(store, { ...changeFields, rule, now: LATER }), /waiting for the person's answer/)
  assert.throws(() => keepChange(store, { id: first.id, now: LATER }), /waiting, so it cannot be kept/)

  // The card's answer settles it, and then the next change may start.
  assert.equal(settleWaiting(store, { id: first.id, outcome: 'accepted', now: LATER }).status, 'accepted')
  assert.equal(currentChange(store), null)

  const second = createChange(store, { ...changeFields, rule, now: LATER, id: 'change-second' })
  assert.equal(second.status, 'trying')
  assert.equal(second.id, 'change-second')
  assert.throws(() => createChange(store, { ...changeFields, rule, now: LATER, id: 'change-second' }), /still being tried/)

  // A rule swapped after registration is refused, and the change stays trying.
  const swapped = trialRule({ target: { tool: 'draft_company', why: 'refused: another reason' } })
  assert.throws(() => dropChange(store, { id: second.id, reason: 'A known answer fell.', rule: swapped, now: LATER }), /does not match the rule registered/)
  assert.equal(currentChange(store).id, second.id)

  const dropped = dropChange(store, {
    id: second.id,
    reasons: [{ code: 'answer_fell', says: 'known answer "facts/employer" was right 2 times before and 1 times after' }],
    metrics: { answer_falls: ['facts/employer'] },
    rule,
    now: LATER,
  })
  assert.equal(dropped.status, 'dropped')
  assert.match(dropped.reason, /known answer "facts\/employer"/)
  assert.deepEqual(dropped.reasons, [{ code: 'answer_fell', says: 'known answer "facts/employer" was right 2 times before and 1 times after' }])
  assert.equal(currentChange(store), null)
  assert.equal(readChanges(store).length, 2)

  // After a drop the next change starts normally.
  const third = createChange(store, { ...changeFields, rule, now: LATER })
  assert.equal(third.id, 'change-3')
})

test('a change record holds no chat message, secret or line break, and the log only grows', () => {
  const { store } = makeAppHome()
  const rule = registerRule(trialRule({ target: TARGET }))
  const before = existsSync(store.events) ? readFileSync(store.events, 'utf8') : ''
  const first = createChange(store, {
    ...changeFields,
    cause: 'A short cause only.',
    message: 'private words from the chat must never be kept',
    rule,
    now: NOW,
  })
  const log = readFileSync(store.events, 'utf8')
  assert.ok(log.startsWith(before), 'earlier lines are unchanged')
  assert.ok(!log.includes('private words from the chat'), 'an unknown message field is not stored')
  assert.equal(readEvents(store).length, 1)

  dropChange(store, { id: first.id, reason: 'The judge dropped it.', now: LATER })
  const longer = readFileSync(store.events, 'utf8')
  assert.ok(longer.startsWith(log), 'later lines are appended, never rewritten')
  assert.ok(!longer.includes('private words from the chat'))

  // A key or a password in a description is refused before anything is written.
  assert.throws(() => createChange(store, { ...changeFields, cause: 'Use the key sk-proj-ABCDEFGHIJKLMNOPQRST', rule, now: LATER }), /secret/)
  assert.throws(() => createChange(store, { ...changeFields, change: 'The password: hunter2 was kept', rule, now: LATER }), /secret/)
  assert.throws(() => createChange(store, { ...changeFields, cause: 'x'.repeat(241), rule, now: LATER }), /at most 240/)
  assert.throws(() => createChange(store, { ...changeFields, test: {}, rule, now: LATER }), /test must not be empty/)
  assert.throws(() => createChange(store, { ...changeFields, diff_hash: 'not-a-hash', rule, now: LATER }), /hash/)

  // A damaged line in the log is refused, never skipped.
  const brokenHome = tempDir('hj-creator-broken-')
  const broken = openStore(brokenHome)
  writeFileSync(broken.events, '{"schema":"haxjobs.creator.event/1","type":"change_created",\n')
  assert.throws(() => readChanges(broken), /not valid JSON/)
})

// ----- the judge -----
const baseAnswers = { 'facts/employer': true, 'facts/salary': true, 'duty-1': true, 'duty-2': true }
const row = (over = {}) => ({ case: 'case-1', answers: { ...baseAnswers }, first_call_accepted: true, target_fault: 0, refused: 0, ...over })
const beforeRows = [row({ case: 'case-1', target_fault: 1 }), row({ case: 'case-2', target_fault: 1 })]
const afterRows = [row({ case: 'case-1', target_fault: 0 }), row({ case: 'case-2', target_fault: 0 })]
const trial = registerRule(trialRule({ target: TARGET }))
const resultOf = (before, after, rule = trial) => decide({ before: { runs: before }, after: { runs: after }, rule })

test('the judge keeps a change when no known answer falls and the target fault happens less often', () => {
  const result = resultOf(beforeRows, afterRows)
  assert.equal(result.decision, 'keep')
  assert.equal(result.kept, true)
  assert.deepEqual(result.reasons, [])
  assert.equal(result.rule_hash, ruleHash(trial))
  assert.equal(result.metrics.before.target_faults, 2)
  assert.equal(result.metrics.after.target_faults, 0)
  assert.equal(result.metrics.delta.target_faults, -2)
  assert.equal(result.metrics.before.answers['duty-1'].right, 2)
  assert.equal(result.metrics.before.first_call.rate, 1)
  assert.equal(result.metrics.after.first_call.rate, 1)
  // Raising the number of right answers is fine.
  const better = resultOf(beforeRows, afterRows.map((run) => ({ ...run, answers: { ...run.answers, 'facts/extra': true } })))
  assert.equal(better.kept, true)
})

test('one known answer right before and wrong or missing after drops the change', () => {
  const wrong = resultOf(beforeRows, [
    row({ case: 'case-1', target_fault: 0 }),
    row({ case: 'case-2', target_fault: 0, answers: { ...baseAnswers, 'facts/salary': false } }),
  ])
  assert.equal(wrong.decision, 'drop')
  assert.ok(wrong.reasons.some((r) => r.code === 'answer_fell' && r.answer === 'facts/salary' && r.before === 2 && r.after === 1))
  assert.match(wrong.reasons.find((r) => r.code === 'answer_fell').says, /facts\/salary/)
  const missing = resultOf(beforeRows, [
    row({ case: 'case-1', target_fault: 0 }),
    row({ case: 'case-2', target_fault: 0, answers: { 'facts/employer': true, 'facts/salary': true, 'duty-1': true } }),
  ])
  assert.equal(missing.decision, 'drop')
  const fell = missing.reasons.find((r) => r.code === 'answer_fell')
  assert.equal(fell.answer, 'duty-2')
  assert.equal(fell.missing_after, 1)
  // A lower count, not only a complete loss, drops it.
  const twoRunsBefore = [row({ case: 'case-1' }), row({ case: 'case-1' })]
  const oneOfTwoAfter = [row({ case: 'case-1' }), row({ case: 'case-1', answers: { ...baseAnswers, 'duty-1': false } })]
  assert.equal(resultOf(twoRunsBefore, oneOfTwoAfter).kept, false)
})

test('unfinished runs, errors, invalid records, case peeks and fixture writes drop the after side', () => {
  const check = (over, code) => {
    const result = resultOf(beforeRows, [row({ case: 'case-1', target_fault: 0, ...over }), row({ case: 'case-2', target_fault: 0 })])
    assert.equal(result.kept, false, code)
    assert.ok(result.reasons.some((r) => r.code === code), `${code}: ${JSON.stringify(result.reasons)}`)
  }
  check({ unfinished: true }, 'unfinished')
  check({ ended: 'not finished' }, 'unfinished')
  check({ error: 'the run stopped' }, 'error')
  check({ record_valid: false }, 'invalid_record')
  check({ case_peeked: true }, 'case_peeked')
  check({ fixture_written: true }, 'fixture_write')
  // A tampered before side cannot be trusted either.
  const tapped = resultOf([row({ case: 'case-1', target_fault: 1, case_peeked: true }), row({ case: 'case-2', target_fault: 1 })], afterRows)
  assert.equal(tapped.kept, false)
  assert.ok(tapped.reasons.some((r) => r.code === 'case_peeked' && r.side === 'before'))
  // The slice 3 lesson: a broken baseline is a note, not a reason to lose the change, because only after must be sound.
  const weakBefore = resultOf(
    [row({ case: 'case-1', target_fault: 1, unfinished: true, record_valid: false }), row({ case: 'case-2', target_fault: 1 })],
    afterRows,
  )
  assert.equal(weakBefore.kept, true)
  assert.ok(weakBefore.notes.some((r) => r.code === 'before_unfinished'))
  assert.ok(weakBefore.notes.some((r) => r.code === 'before_invalid_record'))
})

test('first calls must not fall, the target fault must happen less often, and refusals must not rise', () => {
  const firstFell = resultOf(beforeRows, [row({ case: 'case-1', target_fault: 0, first_call_accepted: false }), row({ case: 'case-2', target_fault: 0 })])
  assert.equal(firstFell.kept, false)
  assert.ok(firstFell.reasons.some((r) => r.code === 'first_call_fell' && r.before === 2 && r.after === 1))

  const notFixed = resultOf(beforeRows, [row({ case: 'case-1', target_fault: 1 }), row({ case: 'case-2', target_fault: 1 })])
  assert.equal(notFixed.kept, false)
  assert.ok(notFixed.reasons.some((r) => r.code === 'target_fault_not_reduced'))
  const noFaultEitherSide = resultOf([row({ case: 'case-1' }), row({ case: 'case-2' })], [row({ case: 'case-1' }), row({ case: 'case-2' })])
  assert.equal(noFaultEitherSide.kept, false)
  assert.ok(noFaultEitherSide.reasons.some((r) => r.code === 'target_fault_not_reduced'))
  const moreFaults = resultOf(beforeRows, [row({ case: 'case-1', target_fault: 2 }), row({ case: 'case-2', target_fault: 1 })])
  assert.equal(moreFaults.kept, false)

  const moreRefusals = resultOf(beforeRows, [row({ case: 'case-1', target_fault: 0, refused: 2 }), row({ case: 'case-2', target_fault: 0 })])
  assert.equal(moreRefusals.kept, false)
  assert.ok(moreRefusals.reasons.some((r) => r.code === 'refusals_rose' && r.before === 0 && r.after === 2))
  // Fewer refused calls are an improvement.
  const fewerRefusals = resultOf(beforeRows.map((run) => ({ ...run, refused: 2 })), afterRows)
  assert.equal(fewerRefusals.kept, true)
})

test('the judge requires the same hidden cases and the same number of runs per case, and refuses a swapped rule', () => {
  const casesDiffer = resultOf(beforeRows, [row({ case: 'case-1', target_fault: 0 }), row({ case: 'case-3', target_fault: 0 })])
  assert.equal(casesDiffer.kept, false)
  assert.ok(casesDiffer.reasons.some((r) => r.code === 'cases_differ'))
  const countsDiffer = resultOf(beforeRows, [row({ case: 'case-1', target_fault: 0 }), row({ case: 'case-1', target_fault: 0 }), row({ case: 'case-2', target_fault: 0 })])
  assert.equal(countsDiffer.kept, false)
  assert.ok(countsDiffer.reasons.some((r) => r.code === 'run_counts_differ'))

  // An unreadable batch drops the change; it does not throw away the loop or keep the change.
  const badBatch = decide({ before: { runs: beforeRows }, after: { runs: 'not a list' }, rule: trial })
  assert.equal(badBatch.kept, false)
  assert.equal(badBatch.reasons[0].code, 'invalid_batch')

  // A rule cannot be loosened after registration, and a watch rule cannot judge a trial.
  assert.throws(() => decide({ before: { runs: beforeRows }, after: { runs: afterRows }, rule: { ...trial, allow: { ...trial.allow, answer_fall: 1 } } }), /accuracy first/)
  assert.throws(() => decide({ before: { runs: beforeRows }, after: { runs: afterRows }, rule: { ...trial, target: { tool: 'other', why: 'other' } } }), /changed since it was registered/)
  const watch = registerRule(watchRule({ target: TARGET }))
  assert.throws(() => decide({ before: { runs: beforeRows }, after: { runs: afterRows }, rule: watch }), /needs a trial rule/)
  // Only the owner can loosen a watch rule.
  assert.throws(() => watchRule({ target: TARGET, tolerance: { refusals: 1 } }), /only the owner/)
  assert.equal(watchRule({ target: TARGET, tolerance: { refusals: 1 }, by: 'owner' }).tolerance.refusals, 1)
})

test('the spend ledger checks the limit before a batch and keeps every line', () => {
  const { store } = makeAppHome()
  assert.equal(readSpend(store).cap, null)
  assert.match(spendWords(readSpend(store)), /No spending cap/)
  assert.throws(() => openBatch(store, { id: 'batch-1', estimate: 0.5, now: NOW }), /no spending cap is set/)
  assert.throws(() => setSpendCap(store, 1, { by: 'hax', now: NOW }), /only the owner can set the spending cap/)

  setSpendCap(store, 1, { by: 'owner', now: NOW })
  assert.equal(readSpend(store).cap, 1)
  const first = openBatch(store, { id: 'batch-1', estimate: 0.6, now: NOW })
  assert.equal(first.available, 0.4)
  const logAfterFirst = readFileSync(store.spend, 'utf8')
  assert.throws(() => openBatch(store, { id: 'batch-2', estimate: 0.5, now: NOW }), /pass the cap of \$1\.00/)
  assert.equal(readFileSync(store.spend, 'utf8'), logAfterFirst, 'a refused batch writes nothing')
  assert.equal(readSpend(store).held, 0.6)
  assert.equal(openBatch(store, { id: 'batch-2', estimate: 0.4, now: NOW }).available, 0)
  assert.throws(() => openBatch(store, { id: 'batch-2', estimate: 0.1, now: NOW }), /already been opened/)

  assert.equal(settleBatch(store, { id: 'batch-1', spent: 0.55, now: NOW }).over_cap, false)
  assert.equal(readSpend(store).spent, 0.55)
  assert.equal(readSpend(store).held, 0.4)
  assert.equal(readSpend(store).available, 0.05)
  assert.throws(() => openBatch(store, { id: 'batch-3', estimate: 0.06, now: NOW }), /pass the cap/)
  assert.equal(openBatch(store, { id: 'batch-3', estimate: 0.05, now: NOW }).available, 0)
  assert.equal(settleBatch(store, { id: 'batch-2', spent: 0.4, now: NOW }).over_cap, false)
  assert.equal(readSpend(store).spent, 0.95)
  assert.equal(readSpend(store).held, 0.05)
  assert.equal(settleBatch(store, { id: 'batch-3', spent: 0.05, now: NOW }).over_cap, false)
  assert.equal(readSpend(store).spent, 1)
  assert.throws(() => settleBatch(store, { id: 'batch-3', spent: 0.05, now: NOW }), /already been settled/)
  assert.throws(() => settleBatch(store, { id: 'ghost', spent: 0.05, now: NOW }), /never opened/)
  assert.match(spendWords(readSpend(store)), /\$1\.00/)
  assert.ok(readFileSync(store.spend, 'utf8').split('\n').filter(Boolean).length >= 6)
})

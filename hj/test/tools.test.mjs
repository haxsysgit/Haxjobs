// Plan 005 slice 4: hj answer, hj lint, hj model usable. Written before the code.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'
import { loadBank, answer, pickOption } from '../lib/answer.mjs'
import { usable } from '../lib/model.mjs'
import { lint } from '../lib/lint.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const bank = loadBank(ROOT)

test('answer: every recorded question variant finds its own entry (ties allowed)', () => {
  const misses = []
  for (const e of bank.entries) {
    for (const v of e.wordings ?? []) {
      const r = answer(bank, v)
      const best = r.matches[0]?.score ?? 0
      if (!r.matches.some((m) => m.id === e.id && m.score === best)) misses.push(`${e.id}: "${v}" -> ${r.matches[0]?.id}`)
    }
  }
  assert.deepEqual(misses, [])
})

test('answer: real-world wordings reach the right entry', () => {
  const cases = [
    ['Will you now, or in the future, require sponsorship for employment visa status?', 'question/sponsorship-now-or-future'],
    ['Are you legally authorised to work in the UK?', 'question/right-to-work'],
    ['What are your salary expectations?', 'question/salary-expectations'],
    ['When could you start?', 'question/start-date'],
    ['Link to LinkedIn', 'question/linkedin'],
    ['How did you hear about this job?', 'question/how-did-you-hear'],
    ['Do you have any unspent criminal convictions?', 'question/criminal-convictions'],
  ]
  for (const [q, id] of cases) assert.equal(answer(bank, q).best?.id, id, q)
})

test('answer: an unrelated question has no match, so the agent drafts and asks', () => {
  const r = answer(bank, 'What is your favourite colour of submarine?')
  assert.equal(r.best, null)
})

test('answer: an answer still waiting for the owner (pending) says ask, whatever its autonomy', () => {
  // Plan 010: the commitments answer waited for the owner until 2026-11-15 ("yes no cmmitment"); the live bank now
  // fills it, so the pending case is tried on a copy of that entry put back as it was.
  const q = 'Do you have any commitments or agreements with other employers that might affect your employment?'
  assert.match(answer(bank, q).best.todo, /without asking/i)
  const waiting = {
    ...bank,
    entries: bank.entries.map((e) => e.id === 'question/commitments-to-other-employers'
      ? { ...e, render: undefined, pending: 'waits for the owner', autonomy: 'agent_fills' } : e),
  }
  const r = answer(waiting, q)
  assert.equal(r.best.id, 'question/commitments-to-other-employers')
  assert.match(r.best.todo, /ask the owner/i)
  assert.ok(r.best.pending)
  assert.equal(answer(bank, 'How did you hear about this job?').best.answer_from, 'rule')
  assert.equal(answer(bank, 'What are your salary expectations?').best.answer_from, 'preference/pay.on_forms')
})

test('answer: tells the agent what to do for each autonomy level', () => {
  // Ethnicity became agent_fills on the owner's instruction (bank e07, now form.monitoring.03, 2026-11-06); adjustments
  // followed on 2026-11-16 (no disability); caring responsibilities stay owner_only.
  assert.match(answer(bank, 'Do you have caring responsibilities?').best.todo, /leave .*blank/i)
  assert.match(answer(bank, 'Do you require any reasonable adjustments?').best.todo, /fill/i)
  assert.match(answer(bank, 'Ethnicity').best.todo, /fill/i)
  assert.match(answer(bank, 'Expected salary').best.todo, /fill/i)
  assert.match(answer(bank, 'Years of Python experience').best.todo, /owner re-checks/i)
})

test('answer with options: the five-way right-to-work choice picks "temporary, will require sponsorship"', () => {
  const options = [
    'I am a British or Irish citizen',
    'I have settled or pre-settled status or indefinite leave to remain',
    'I hold another type of visa that gives me the temporary right to work in the UK and I will not require company visa sponsorship in the future',
    'I hold another type of visa that gives me the temporary right to work in the UK and I will require company visa sponsorship in the future',
    'I do not have the right to work in the UK',
  ]
  const r = answer(bank, 'Please confirm your right to work status', options)
  assert.equal(r.best.id, 'question/sponsorship-now-or-future')
  assert.equal(r.best.pick, options[3])
  assert.equal(pickOption(bank.entries.find((e) => e.id === 'question/sponsorship-now-or-future'), ['Yes', 'No']), null) // plain yes/no: use the answer
})

test('model usable: same claims as hj/model/build.mjs --usable', () => {
  const ref = JSON.parse(execFileSync(process.execPath, [join(ROOT, 'hj', 'model', 'build.mjs'), '--usable'], { cwd: ROOT, encoding: 'utf8' }))
  const mine = usable(ROOT)
  assert.equal(mine.revision, ref.revision)
  assert.deepEqual(mine.claims, ref.claims)
})

test('lint: a role lints its outgoing text; named files pass through; problems are reported', () => {
  const ok = lint(ROOT, ['2026-11-02-lendable-ai-engineer'])
  assert.equal(ok.ok, true, ok.report)
  assert.match(ok.report, /cv\.md: ok/)
  const dir = mkdtempSync(join(tmpdir(), 'hj-lint-'))
  const bad = join(dir, 'bad.md')
  writeFileSync(bad, 'I am passionate about this — truly.\n')
  const r = lint(ROOT, [bad])
  assert.equal(r.ok, false)
  assert.match(r.report, /em dash/)
  assert.match(r.report, /passionate/)
})

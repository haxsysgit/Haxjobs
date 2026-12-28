// Plan 043: elicitation is a working record, not a questionnaire. Facts live in the model with their sources.
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { ensure, setGoal, addHypothesis, ask, answer, linkStrategy, linkFirst, openQuestions, view, read } from '../lib/elicitation.mjs'
import { writePerson } from './helpers.mjs'

const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })
const fixture = () => {
  const dir = mkdtempSync(join(tmpdir(), 'hax-elicitation-')); made.push(dir)
  writePerson(dir)
  mkdirSync(join(dir, 'campaign', 'strategies'), { recursive: true })
  return dir
}

test('a new person has an empty working record, with no done state', () => {
  const root = fixture()
  const d = ensure(root)
  assert.equal(d.schema, 'haxjobs.elicitation/1')
  assert.equal(d.goal, null)
  assert.deepEqual(d.questions, [])
  assert.equal(view(root).ready, false)
  assert.equal(read(root).strategy, null)
})

test('goal, hypothesis and questions are recorded with open and answered states', () => {
  const root = fixture()
  setGoal(root, { text: 'Get a support role near Leeds', source: 'person', confirmed: true })
  addHypothesis(root, { text: 'They may be underrating their IT experience', about: 'skill', evidence: ['cv line 4'] })
  const q = ask(root, { text: 'Who used the system you built?', about: 'experience/0/used_by', why: 'changes the strongest proof' })
  assert.equal(q.open, 1)
  assert.equal(answer(root, { id: q.question.id, answer: 'A small charity; it is still running.' }).open, 0)
  const d = view(root)
  assert.equal(d.goal.text, 'Get a support role near Leeds')
  assert.equal(d.hypotheses.length, 1)
  assert.equal(d.questions[0].status, 'answered')
})

test('a deferred question leaves the blocker list and can be asked later', () => {
  const root = fixture()
  const q = ask(root, { text: 'What pay would you accept?', about: 'preference/pay' })
  answer(root, { id: q.question.id, status: 'deferred' })
  assert.equal(openQuestions(root).length, 0)
})

test('linking a first strategy requires a real strategy, a goal and no open questions', () => {
  const root = fixture()
  setGoal(root, { text: 'Get work', source: 'person' })
  writeFileSync(join(root, 'campaign', 'strategies', 'first.json'), JSON.stringify({ id: 'first', status: 'draft' }))
  const q = ask(root, { text: 'Where can you work?', about: 'preference/location' })
  assert.throws(() => linkStrategy(root, { id: 'first' }), /open question/)
  answer(root, { id: q.question.id, answer: 'Leeds or remote' })
  assert.throws(() => linkStrategy(root, { id: 'missing' }), /no strategy/)
  const out = linkStrategy(root, { id: 'first' })
  assert.equal(out.ready, true)
  assert.equal(view(root).strategy.id, 'first')
})

test('a question cannot be answered twice and a done flag cannot be invented', () => {
  const root = fixture()
  const q = ask(root, { text: 'What do you want next?', about: 'goal' })
  answer(root, { id: q.question.id, answer: 'A role in IT' })
  assert.throws(() => answer(root, { id: q.question.id, answer: 'again' }), /already answered/)
  assert.equal('done' in ensure(root), false)
})

test('linkFirst links a saved first strategy once and never overrides an open question', () => {
  const root = fixture()
  setGoal(root, { text: 'Get work', source: 'person' })
  writeFileSync(join(root, 'campaign', 'strategies', 'first.json'), JSON.stringify({ id: 'first', status: 'draft' }))
  const q = ask(root, { text: 'Where can you work?', about: 'preference/location' })
  assert.equal(linkFirst(root, { id: 'first' }).linked, false)
  answer(root, { id: q.question.id, answer: 'Leeds' })
  const out = linkFirst(root, { id: 'first' })
  assert.equal(out.linked, true)
  assert.equal(view(root).strategy.id, 'first')
  assert.equal(linkFirst(root, { id: 'first' }).linked, false)
})

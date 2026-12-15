// Plan 033 interface test fixes: pure shaping and source wiring for the defects found by using the app in HaxjobsDev.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { jobPeopleSummary } from '../hj-shell/app/v3/people.js'
import { currentPerson } from '../hj-shell/app/v3/networkView.js'
import { detailOf, messagesBetween, sessionRow, stepsOf } from '../hj-shell/app/v3/team.js'
import { bankReaders } from '../hj-shell/app/v3/bank.js'

const APP = join(import.meta.dirname, '..', 'hj-shell', 'app')
const src = (p) => readFileSync(join(APP, p), 'utf8')

test('033 interface: Make them first only offers when the way in has a plan', () => {
  const parts = src('v3/PersonParts.jsx')
  assert.match(parts, /const firstJob = person\.wayJob\?\.hasPlan \? person\.wayJob\.appId : null/)
  assert.match(parts, /\{firstJob && !isFirst && !closed \? <button/)
  assert.doesNotMatch(parts, /onJob \? appId : person\.wayJob/)
})

test('033 interface: a binned person is not called not found and does not offer Find the people again', () => {
  const way = { state: 'open', next: null }
  const binned = [{ id: 'p1', displayName: 'Pat Example', binned: true, stageKey: 'reach', wayJob: null }]
  const summary = jobPeopleSummary(way, binned, '2026-12-15')
  assert.equal(summary.head, 'The people for this job are in the bin.')
  assert.notEqual(summary.head, 'Hax has not found the people behind this job yet.')
  const closed = [{ id: 'p2', displayName: 'Sam Example', binned: false, stageKey: 'closed', wayJob: null }]
  assert.equal(jobPeopleSummary(way, closed, '2026-12-15').head, 'Hax is not reaching anyone for this job now.')
  assert.equal(jobPeopleSummary(way, [], '2026-12-15').head, 'Hax has not found the people behind this job yet.')
  const people = src('v3/JobPeople.jsx')
  assert.match(people, /!active\.length && !people\.some\(\(p\) => p\.binned\)/)
})

test('033 interface: Network keeps the chosen person inside the active filter', () => {
  const rows = [
    { id: 'a', group: 'due' },
    { id: 'b', group: 'talking' },
    { id: 'c', group: 'closed' },
  ]
  assert.equal(currentPerson(rows, 'b').id, 'b')
  const filtered = [rows[0], rows[2]]
  assert.equal(currentPerson(filtered, 'b').id, 'a', 'a selected person outside the filter falls back to the first open person')
  assert.equal(currentPerson([rows[2]], 'b').id, 'c')
  assert.equal(currentPerson([], 'b'), null)
  const network = src('v3/Network.jsx')
  assert.match(network, /import \{[^}]*\bcurrentPerson\b[^}]*\} from '\.\/networkView\.js'/)
  assert.match(network, /const current = currentPerson\(list, selected\)/)
})

test('033 interface: Under the desk shows the run\'s final answer from DSH assistant messages without a final flag', () => {
  const t = new Date('2026-12-15T19:37:21Z').getTime()
  const events = [
    { type: 'assistant/message', seq: 1, time: t - 1000, data: { turn: 1, step: 1, message: { role: 'assistant', content: [{ type: 'reasoning', text: 'Working out the answer.' }, { type: 'tool-call', name: 'run_code', arguments: '{}' }] } } },
    { type: 'assistant/message', seq: 2, time: t, data: { turn: 1, step: 2, message: { role: 'assistant', content: [{ type: 'reasoning', text: 'Now answer.' }, { type: 'text', text: '**Maya Chen** matters most for this job.' }] } } },
  ]
  const messages = messagesBetween(events, { agentName: 'the run' })
  assert.deepEqual(messages.map((m) => [m.from, m.to, m.text]), [['the run', 'the run', '**Maya Chen** matters most for this job.']])
  const team = src('v3/team.js')
  assert.match(team, /e\.type === 'assistant\/message'\)/)
  assert.doesNotMatch(team, /e\.type === 'assistant\/message' && data\.final === true/)
})

test('033 interface: Hax\'s report refreshes on focus and gently while open', () => {
  const report = src('Report.jsx')
  assert.match(report, /const refresh = \(\) => \{ run\(\) \}/)
  assert.match(report, /addEventListener\?\.\('focus', refresh\)/)
  assert.match(report, /const timer = setInterval\(/)
  assert.match(report, /\}, 20000\)/)
  assert.match(report, /clearInterval\(timer\)/)
  assert.match(report, /removeEventListener\?\.\('focus', refresh\)/)
})

test('033 interface: a dotted model field counts the answer-bank questions that read its subpaths', () => {
  const bank = { entries: [
    { id: 'q1', answer_from: ['person/contact.postal_address'] },
    { id: 'q2', answer_from: ['person/contact.postal_address.line1'] },
    { id: 'q3', answer_from: ['person/contact.postal_address.postcode'] },
    { id: 'q4', answer_from: ['person/contact.email'] },
    { id: 'q5', answer_from: ['person/availability.planned_absences'] },
  ] }
  assert.equal(bankReaders(bank, 'person/contact.postal_address'), 3)
  assert.equal(bankReaders(bank, 'person/contact.email'), 1)
  assert.equal(bankReaders(bank, 'person/availability'), 1, 'a group field counts its branch')
  assert.equal(bankReaders(bank, ''), 0)
  assert.equal(bankReaders(null, 'person/contact.email'), 0)
  const you = src('v3/You.jsx')
  assert.match(you, /import \{ bankReaders \} from '\.\/bank\.js'/)
  assert.doesNotMatch(you, /function bankReaders\(/)
})

test('033 interface: Under the desk counts the actions before a task and lead detail always says what Hax is for', () => {
  const task = {
    title: 'People: Acme, Analyst', prompt: 'the prompt', running: false, ended: { reason: 'completed' }, turn: 1,
    steps: [], before: { actions: [
      { id: 'a1', verb: 'way_show', target: 'role-1' },
      { id: 'a2', verb: 'contact_show', target: 'person-1' },
    ], more: 0 },
  }
  const row = sessionRow({ summary: { id: 'run-1', title: 'People: Acme, Analyst', updatedAt: 1 }, task })
  assert.equal(row.stepCount, 0)
  assert.equal(row.actionCount, 2, 'actions before the first step are counted')
  const steps = stepsOf(task, [])
  assert.deepEqual(steps[0].actions.map((a) => a.say), ['Read the way into the job', 'Read your people book'])
  const lead = detailOf({ row: { ...row, task, worker: { kind: 'hax', trackId: null, preset: 'hax' } }, isLead: true, events: [] })
  assert.equal(lead.whatFor, 'Your conversation with Hax: the morning, the one ask, and whatever you bring.')
  const run = detailOf({ row: { ...row, task, worker: { kind: 'hax', trackId: null, preset: 'hax' } }, isLead: false, events: [] })
  assert.equal(run.whatFor, 'the prompt')
})

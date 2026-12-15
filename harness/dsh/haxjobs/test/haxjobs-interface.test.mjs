// Plan 033 interface test fixes: pure shaping and source wiring for the defects found by using the app in HaxjobsDev.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { jobPeopleSummary } from '../hj-shell/app/v3/people.js'
import { currentPerson } from '../hj-shell/app/v3/networkView.js'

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
  assert.match(network, /import \{ SECTIONS, FILTERS, WAY_STEPS, shapePeople, rowWord, wayStep, subline, companyOf, initials, day, currentPerson \} from '\.\/networkView\.js'/)
  assert.match(network, /const current = currentPerson\(list, selected\)/)
})

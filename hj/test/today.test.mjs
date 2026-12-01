import { test } from 'node:test'
import assert from 'node:assert/strict'
import { oneLine, toClient, shortTitle, whenLabel, order, report, KINDS } from '../lib/today.mjs'

const NOW = new Date('2026-12-01T22:00:00Z')

test('oneLine keeps one sentence, cut at a word, without markdown', () => {
  assert.equal(oneLine('**Strong** fit. More text here.'), 'Strong fit.')
  const long = oneLine('word '.repeat(60), 40)
  assert.ok(long.length <= 40 && long.endsWith('...'))
  assert.equal(oneLine(''), null)
})

test('toClient speaks to the person: no rule numbers or tool names, "you" for "he"', () => {
  assert.equal(toClient('Every gate passes: 37.5 hours a week at £12.71, which clears the £12.71 line from 35 hours (person rules 16).'), '37.5 hours a week at £12.71.')
  assert.equal(toClient('the strongest thing he has: the system his team ran on'), 'The strongest thing you have: the system your team ran on')
  assert.equal(toClient('40 hours, no licence (hj profile gate).'), '40 hours, no licence.')
})

test('shortTitle takes the first clause and never ends in dots', () => {
  assert.equal(shortTitle('Randstad asks you to set up the app. It needs your sign-in.'), 'Randstad asks you to set up the app')
  assert.ok(!shortTitle('x '.repeat(80)).endsWith('.'))
})

test('whenLabel says deadlines the way a person does', () => {
  assert.equal(whenLabel('2026-12-02T11:15:00Z', NOW), 'Tomorrow 11:15')
  assert.equal(whenLabel('2026-12-02T00:00:00Z', NOW), 'By midnight')
  assert.equal(whenLabel('2026-12-01T23:00:00Z', NOW), 'Today 23:00')
  assert.equal(whenLabel('2026-12-04T12:50', NOW), 'Friday 12:50')
  assert.equal(whenLabel('2026-11-29T00:00:00Z', NOW), 'Overdue 3 days')
  assert.equal(whenLabel(null, NOW), null)
})

test('order: future deadlines first (a meeting before a send on the same footing), then none, then overdue', () => {
  const list = [
    { id: 'late', kind: 'go_ahead', due: '2026-11-29T00:00:00Z' },
    { id: 'none', kind: 'tell_me', due: null },
    { id: 'send', kind: 'go_ahead', due: '2026-12-02T00:00:00Z' },
    { id: 'meet', kind: 'get_ready', due: '2026-12-02T11:15:00Z' },
    { id: 'later', kind: 'go_ahead', due: '2026-12-03T00:00:00Z' },
  ]
  assert.deepEqual(order(list, NOW).map((c) => c.id), ['meet', 'send', 'later', 'none', 'late'])
})

test('report counts the last day: roles scored by verdict, replies by kind, with company names', () => {
  const roles = new Map([['a', { company: 'Acme', role: 'AI Engineer' }], ['b', { company: 'Beta' }]])
  const events = [
    { ts: '2026-12-01T20:00:00Z', event: 'role/scored', app_id: 'a', verdict: 'APPLY' },
    { ts: '2026-12-01T20:00:00Z', event: 'role/scored', app_id: 'c', verdict: 'SKIP' },
    { ts: '2026-12-01T21:00:00Z', event: 'response/received', app_id: 'b', kind: 'rejection' },
    { ts: '2026-11-20T21:00:00Z', event: 'response/received', app_id: 'a', kind: 'rejection' },
  ]
  const r = report(events, roles, { now: NOW })
  assert.deepEqual(r.roles, { found: 2, fit: ['Acme, AI Engineer'], maybe: 0, passed: 1 })
  assert.deepEqual(r.replies.rejections, ['Beta'])
  assert.equal(r.replies.total, 1)
})

test('every kind has a label a person reads', () => {
  for (const [k, label] of Object.entries(KINDS)) assert.ok(label && !/_/.test(label), k)
})

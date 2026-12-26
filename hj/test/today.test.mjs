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
  assert.equal(shortTitle('Exampleco21 asks you to set up the app. It needs your sign-in.'), 'Exampleco21 asks you to set up the app')
  assert.ok(!shortTitle('x '.repeat(80)).endsWith('.'))
})

test('whenLabel says deadlines the way a person does', () => {
  assert.equal(whenLabel('2026-12-02T11:15:00Z', NOW), 'Tomorrow 11:15')
  assert.equal(whenLabel('2026-12-02T00:00:00Z', NOW), 'By midnight')
  assert.equal(whenLabel('2026-12-01T23:00:00Z', NOW), 'Today 23:00')
  assert.equal(whenLabel('2026-12-04T12:50', NOW), 'Fri 4 Dec 12:50', 'a day name always carries its date')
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

test('report honours corrections: a voided submission and a repeated score count once or not at all', () => {
  const roles = new Map([['a', { company: 'Acme', role: 'AI Engineer' }], ['b', { company: 'Beta', role: 'Analyst' }]])
  const events = [
    { ts: '2026-12-01T19:00:00Z', event: 'application/submitted', app_id: 'a', submitted_at: '2026-12-01' },
    { ts: '2026-12-01T19:00:05Z', event: 'timeline/corrected', app_id: 'a', corrects_ts: '2026-12-01T19:00:00Z', corrects_event: 'application/submitted', void: true, reason: 'undone' },
    { ts: '2026-12-01T19:30:00Z', event: 'role/scored', app_id: 'a', verdict: 'MAYBE' },
    { ts: '2026-12-01T20:30:00Z', event: 'role/scored', app_id: 'a', verdict: 'MAYBE' },
    { ts: '2026-12-01T21:00:00Z', event: 'role/scored', app_id: 'b', verdict: 'SKIP' },
  ]
  const r = report(events, roles, { now: NOW })
  assert.deepEqual(r.sent, [], 'a voided submission is not an application sent')
  assert.equal(r.roles.found, 2, 'a role scored twice in the day is one role')
  assert.equal(r.roles.maybe, 1)
  assert.equal(r.roles.passed, 1)
})

test('every kind has a label a person reads', () => {
  for (const [k, label] of Object.entries(KINDS)) assert.ok(label && !/_/.test(label), k)
})

// Plan 017k: an answer is an operation the app runs through hj, not a sentence typed into a chat.
test('answers carry operations: Later and Not this one on a go-ahead, Prepare me on a meeting, Open your prep once it exists', async () => {
  const { mkdtempSync, mkdirSync, writeFileSync, rmSync } = await import('node:fs')
  const { tmpdir } = await import('node:os')
  const { join } = await import('node:path')
  const { writePerson } = await import('./helpers.mjs')
  const { consultations } = await import('../lib/today.mjs')
  const root = mkdtempSync(join(tmpdir(), 'hj-today-'))
  try {
    writePerson(root)
    const GO = '2026-12-05-acme-analyst', MEET = '2026-12-01-exampleco1-analyst'
    const steps = [
      { app_id: GO, state: 'to_send', step: 'packed; waiting for the owner to name it for sending. Due x', due: null },
      { app_id: MEET, state: 'replied', step: 'interview', due: '2026-12-09T14:00:00Z' },
    ]
    const roles = new Map([[GO, { company: 'Acme', role: 'Analyst' }], [MEET, { company: 'Exampleco1', role: 'Analyst', reply: { kind: 'interview' } }]])
    const by = (list, id) => Object.fromEntries(list.find((c) => c.app_id === id).answers.map((a) => [a.label, a]))
    let list = consultations(root, { now: NOW, steps, roles })
    const go = by(list, GO)
    assert.equal(go['Send it'].reply, `I name ${GO} for sending.`)
    assert.deepEqual(go['Later'].op, { name: 'later', app_id: GO })
    assert.deepEqual(go['Not this one'].op, { name: 'not_for_me', app_id: GO })
    assert.equal(go['Not this one'].reply, null, 'no sentence for Hax: the app runs the operation')
    assert.deepEqual(by(list, MEET)['Prepare me'].op, { name: 'prepare_interview', app_id: MEET })
    mkdirSync(join(root, 'campaign', 'applications', MEET), { recursive: true })
    writeFileSync(join(root, 'campaign', 'applications', MEET, 'interview.md'), '# Prep\n')
    list = consultations(root, { now: NOW, steps, roles })
    const met = by(list, MEET)
    assert.equal(met['Open your prep'].open, 'interview.md')
    assert.ok(met['Open your prep'].primary)
    assert.deepEqual(met['Prepare again'].op, { name: 'prepare_interview', app_id: MEET })
    // A role put aside or kept for later leaves Today with its owner actions.
    writeFileSync(join(root, 'campaign', 'owner-actions.md'), `- [ ] 2026-12-02 09:00 | ${GO} | Ready to send: Acme, Analyst. Packed.\n- [ ] 2026-12-02 10:00 | 2026-12-05-held-thing | Call them back. Soon.\n`)
    const held = new Map([...roles, ['2026-12-05-held-thing', { company: 'Held', state: 'held' }], [GO, { company: 'Acme', role: 'Analyst', state: 'held' }]])
    list = consultations(root, { now: NOW, steps: steps.slice(1), roles: held })
    assert.deepEqual(list.map((c) => c.app_id), [MEET])
    list = consultations(root, { now: NOW, steps: steps.slice(1), roles: new Map([...roles, [GO, { company: 'Acme', state: 'to_send' }]]) })
    assert.ok(list.some((c) => c.app_id === GO && c.kind === 'go_ahead'), 'a ready role still to send stays')
  } finally { rmSync(root, { recursive: true, force: true }) }
})

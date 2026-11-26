// Plan 011 slice 8: the feedback numbers from the timeline.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { report, sentRows, asReportText, baseVariant } from '../lib/report.mjs'

const ev = (ts, event, app_id, f) => ({ ts, event, app_id, ...f })
const EVENTS = [
  ev('2026-11-01T09:00:00Z', 'role/scored', 'a', { track: 't_ai' }),
  ev('2026-11-01T10:00:00Z', 'application/staged', 'a', { track: 't_ai', cv_variant: 't_ai' }),
  ev('2026-11-01T11:00:00Z', 'application/submitted', 'a', { submitted_at: '2026-11-01', treatment: 'T1', source: 'ashby' }),
  ev('2026-11-01T12:00:00Z', 'response/received', 'a', { kind: 'acknowledged', received_at: '2026-11-01' }),
  ev('2026-11-05T09:00:00Z', 'response/received', 'a', { kind: 'intro_call', received_at: '2026-11-05' }),
  ev('2026-11-02T09:00:00Z', 'role/scored', 'b', { track: 't_ai' }),
  ev('2026-11-02T11:00:00Z', 'application/submitted', 'b', { submitted_at: '2026-11-02', treatment: 'T1', source: 'ashby' }),
  ev('2026-11-08T09:00:00Z', 'response/received', 'b', { kind: 'rejection', received_at: '2026-11-08' }),
  ev('2026-11-03T09:00:00Z', 'role/scored', 'c', { track: 't_backend' }),
  ev('2026-11-03T11:00:00Z', 'application/submitted', 'c', { submitted_at: '2026-11-03', treatment: 'T4', source: 'indeed' }),
  ev('2026-11-03T12:00:00Z', 'role/scored', 'd', { track: 't_ai' }), // scored, never sent: not counted
]

test('a reply that only acknowledges is not a reply; positive is a call, task, interview or offer', () => {
  const r = report(EVENTS)
  assert.deepEqual({ sent: r.all.sent, ack: r.all.acknowledged, replied: r.all.replied, positive: r.all.positive, rejected: r.all.rejected, silent: r.all.silent },
    { sent: 3, ack: 1, replied: 2, positive: 1, rejected: 1, silent: 1 })
  assert.equal(r.all.positive_rate, 33)
  assert.equal(r.all.median_days_to_reply, 5)
  assert.equal(r.groups.track.find((g) => g.value === 't_ai').sent, 2)
  assert.equal(r.groups.treatment.find((g) => g.value === 'T4').silent, 1)
})

test('a correction is applied before counting', () => {
  const fixed = [...EVENTS, ev('2026-11-09T09:00:00Z', 'timeline/corrected', 'b', { corrects_ts: '2026-11-08T09:00:00Z', corrects_event: 'response/received', reason: 'it was a task', set: { kind: 'task' } })]
  const b = sentRows(fixed).find((r) => r.app_id === 'b')
  assert.equal(b.positive, true)
  assert.equal(b.rejected, false)
  assert.match(asReportText(report(fixed)), /positive +2 \(67%\)/)
})

test('a tailored CV counts under the base it was cut from', () => {
  assert.equal(baseVariant('t_ai-base reordered toward backend'), 'ai-agents')
  assert.equal(baseVariant('t_ai (makers-ai-coach)'), 'ai-agents')
  assert.equal(baseVariant('t_backend'), 'software')
  assert.equal(baseVariant('t_data_analyst'), 'data-analysis', 'the old ids are read as the CVs named after their profiles (2026-11-26)')
  assert.equal(baseVariant('analysis'), 'analysis')
  assert.equal(baseVariant('something else'), 'something else')
  assert.equal(baseVariant(undefined), undefined)
})

test('Plan 012: sent roles are grouped by the posting check and the city from role/scored; older roles say not checked', () => {
  const evs = [...EVENTS,
    ev('2026-11-16T09:00:00Z', 'role/scored', 'e', { track: 't_ai', source_verdict: 'verified', city: 'Manchester' }),
    ev('2026-11-16T11:00:00Z', 'application/submitted', 'e', { submitted_at: '2026-11-16', treatment: 'T1', source: 'workable' }),
  ]
  const r = report(evs)
  const v = Object.fromEntries(r.groups.source_verdict.map((g) => [g.value, g.sent]))
  assert.deepEqual(v, { 'not checked': 3, verified: 1 })
  const c = Object.fromEntries(r.groups.city.map((g) => [g.value, g.sent]))
  assert.deepEqual(c, { 'not recorded': 3, Manchester: 1 })
  assert.match(asReportText(r), /By city:/)
})

// Plan 011 slice 8: the feedback numbers from the timeline.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { report, sentRows, asReportText, baseVariant, cvBaseAliases } from '../lib/report.mjs'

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

test('Plan 015 C7: class, score band and the weekly lead, route, reader and CV order', () => {
  const evs = [
    ev('2026-11-02T09:00:00Z', 'role/scored', 'a', { class: 'career', score: 72, profile: 'analysis' }),
    ev('2026-11-02T10:00:00Z', 'application/submitted', 'a', { submitted_at: '2026-11-02', treatment: 'T1', source: 'ashby' }),
    ev('2026-11-02T11:00:00Z', 'response/received', 'a', { kind: 'interview', received_at: '2026-11-05' }),
  ]
  const info = () => ({ lead_detail: 'achievement/acme#built', piece_route: 'new', reader_verdict: 'agree', cv_order: 'experience first' })
  const r = report(evs, { roleInfo: info })
  assert.equal(r.groups.class.find((g) => g.value === 'career').sent, 1)
  assert.equal(r.groups.score_band.find((g) => g.value === '70+').sent, 1)
  assert.equal(r.groups.lead_detail.find((g) => g.value === 'achievement/acme#built').positive, 1)
  assert.equal(r.weekly.length, 1)
  assert.equal(r.weekly[0].week, '2026-11-02')
  assert.equal(r.weekly[0].groups.piece_route.find((g) => g.value === 'new').sent, 1)
  assert.match(asReportText(r), /By week/)
  assert.match(asReportText(r), /by reader verdict/)
})

test('a correction is applied before counting', () => {
  const fixed = [...EVENTS, ev('2026-11-09T09:00:00Z', 'timeline/corrected', 'b', { corrects_ts: '2026-11-08T09:00:00Z', corrects_event: 'response/received', reason: 'it was a task', set: { kind: 'task' } })]
  const b = sentRows(fixed).find((r) => r.app_id === 'b')
  assert.equal(b.positive, true)
  assert.equal(b.rejected, false)
  assert.match(asReportText(report(fixed)), /positive +2 \(67%\)/)
})

test('a tailored CV counts under the base it was cut from', () => {
  const aliases = cvBaseAliases({ profiles: [
    { id: 'zebra', cv: ['zebra-cv.md'], from_tracks: ['t_zebra'] },
    { id: 'kiwi', cv: ['kiwi-cv.md', 'kiwi-analysis.md'], from_tracks: ['t_kiwi', 't_kiwi_analysis'] },
  ] })
  assert.equal(baseVariant('t_zebra reordered toward backend', aliases), 'zebra-cv')
  assert.equal(baseVariant('t_zebra (old label)', aliases), 'zebra-cv')
  assert.equal(baseVariant('t_kiwi_analysis', aliases), 'kiwi-analysis', 'the closest CV file in the profile is the base')
  assert.equal(baseVariant('zebra-cv', aliases), 'zebra-cv')
  assert.equal(baseVariant('something else', aliases), 'something else')
  assert.equal(baseVariant(undefined, aliases), undefined)
  assert.equal(baseVariant('t_zebra old', null), 't_zebra old', 'without profiles no old id is guessed')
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

test('Plan 015 A: sent roles are counted by how they were found; older lines are read from the source and the inbox file', () => {
  const u = (n) => `https://example.test/jobs/${n}`
  const evs = [
    ev('2026-11-27T09:00:00Z', 'role/scored', 'f1', { url: u(1), found_via: 'traverse:exampleco8' }),
    ev('2026-11-27T09:05:00Z', 'application/submitted', 'f1', { submitted_at: '2026-11-27', treatment: 'T1', source: 'own_page' }),
    ev('2026-11-29T09:00:00Z', 'interview/scheduled', 'f1', { stage: 'intro_call', date: '2026-12-01', interviewer_role: 'manager' }),
    ev('2026-11-27T10:00:00Z', 'role/scored', 'f2', { url: u(2), found_via: 'traverse:exampleco8' }),
    ev('2026-11-27T10:05:00Z', 'application/submitted', 'f2', { submitted_at: '2026-11-27', treatment: 'T1', source: 'own_page' }),
    // older lines: no found_via
    ev('2026-11-10T09:00:00Z', 'role/scored', 'o1', { url: u(3) }), // in a watch-tower inbox: a feed
    ev('2026-11-10T09:05:00Z', 'application/submitted', 'o1', { submitted_at: '2026-11-10', treatment: 'T1', source: 'ashby' }),
    ev('2026-11-19T09:00:00Z', 'role/scored', 'o2', { url: u(4) }), // in an employer's own inbox file: a traversal
    ev('2026-11-19T09:05:00Z', 'application/submitted', 'o2', { submitted_at: '2026-11-19', treatment: 'T1', source: 'eploy' }),
    ev('2026-11-12T09:00:00Z', 'role/scored', 'o3', { url: u(5) }), // a job board
    ev('2026-11-12T09:05:00Z', 'application/submitted', 'o3', { submitted_at: '2026-11-12', treatment: 'T1', source: 'indeed' }),
    ev('2026-11-14T09:00:00Z', 'role/scored', 'o4', { url: u(6) }), // nowhere: not recorded
    ev('2026-11-14T09:05:00Z', 'application/submitted', 'o4', { submitted_at: '2026-11-14', treatment: 'T1', source: 'workday' }),
  ]
  const inbox = new Map([[u(3), '2026-11-10.md'], [u(4), 'example-co-2026-11-19.md']])
  const r = report(evs, { inbox })
  const g = Object.fromEntries(r.groups.found_via.map((x) => [x.value, { sent: x.sent, positive: x.positive, interviews: x.interviews }]))
  assert.deepEqual(g, {
    'traverse:exampleco8': { sent: 2, positive: 1, interviews: 1 },
    'feed:ashby': { sent: 1, positive: 0, interviews: 0 },
    'traverse:example-co': { sent: 1, positive: 0, interviews: 0 },
    'board:indeed': { sent: 1, positive: 0, interviews: 0 },
    'not recorded': { sent: 1, positive: 0, interviews: 0 },
  })
  assert.equal(r.groups.found_via[0].value, 'traverse:exampleco8', 'the way in with most sends comes first')
  const text = asReportText(r)
  assert.match(text, /By how it was found:/)
  assert.match(text, /traverse:exampleco8 +sent +2 .*positive +1 \(50%\) +interviews +1/)
  // without an inbox the older feed and traversal lines cannot be told apart
  assert.equal(report(evs).groups.found_via.find((x) => x.value === 'not recorded').sent, 3)
})

test('Plan 015 A: inboxIndex maps each url in the inbox files to the file that named it, the first file winning', async () => {
  const { mkdtempSync, writeFileSync, mkdirSync } = await import('node:fs')
  const { join } = await import('node:path')
  const { tmpdir } = await import('node:os')
  const { inboxIndex } = await import('../lib/report.mjs')
  const dir = mkdtempSync(join(tmpdir(), 'hj-inbox-'))
  mkdirSync(join(dir, 'inbox'))
  writeFileSync(join(dir, 'inbox', '2026-11-10.md'), '- [ ] Acme: AI Engineer | London | verified | https://jobs.ashbyhq.com/acme/1\n')
  writeFileSync(join(dir, 'inbox', 'example-co-2026-11-19.md'), '- [ ] Example Co: Cleaner | https://jobs.example-site-5.test/vacancies/2/cleaner.html (seen)\n- https://jobs.ashbyhq.com/acme/1\n')
  const idx = inboxIndex(join(dir, 'inbox'))
  assert.equal(idx.get('https://jobs.ashbyhq.com/acme/1'), '2026-11-10.md')
  assert.equal(idx.get('https://jobs.example-site-5.test/vacancies/2/cleaner.html'), 'example-co-2026-11-19.md')
  assert.equal(inboxIndex(join(dir, 'missing')).size, 0)
})

test('Plan 015 B: an inbox line that says how the role was found is read as it says', async () => {
  const { mkdtempSync, writeFileSync, mkdirSync } = await import('node:fs')
  const { join } = await import('node:path')
  const { tmpdir } = await import('node:os')
  const { inboxIndex, foundViaOf } = await import('../lib/report.mjs')
  const dir = mkdtempSync(join(tmpdir(), 'hj-inbox-'))
  writeFileSync(join(dir, '2026-11-27.md'), '- [ ] solve.ai: AI Engineer | London | 2.0h old | verified | found via sweep:ashby | https://jobs.ashbyhq.com/solve.ai/1\n- [ ] Exampleco3: AI Engineer | London | age ? | verified | contact jobs@exampleco3.com | found via board:hn | https://news.ycombinator.com/item?id=4601\n')
  const idx = inboxIndex(dir)
  assert.equal(foundViaOf({ url: 'https://jobs.ashbyhq.com/solve.ai/1', source: 'ashby' }, idx), 'sweep:ashby', 'not feed:ashby: the board was swept, not watched')
  assert.equal(foundViaOf({ url: 'https://news.ycombinator.com/item?id=4601', source: 'email' }, idx), 'board:hn')
})

test('Plan 014 S1: ways in are split by kind of work, and a way in with 8 or more sends and no positive reply is named keep or drop', () => {
  const evs = []
  const sent = (id, via, kind, positive = false) => {
    evs.push(ev('2026-11-28T09:00:00Z', 'role/scored', id, { found_via: via, profile: kind === 'hands_on' ? 'cleaning' : 'llm-applications' }))
    evs.push(ev('2026-11-28T09:05:00Z', 'application/submitted', id, { submitted_at: '2026-11-28', treatment: 'T1', source: 'x' }))
    if (positive) evs.push(ev('2026-11-29T09:00:00Z', 'response/received', id, { kind: 'intro_call', received_at: '2026-11-29' }))
  }
  for (let i = 0; i < 8; i++) sent(`a${i}`, 'feed:ashby', 'office')
  for (let i = 0; i < 9; i++) sent(`m${i}`, 'traverse:exampleco8', 'hands_on', i === 0)
  for (let i = 0; i < 3; i++) sent(`e${i}`, 'traverse:exampleco8', 'office')
  for (let i = 0; i < 7; i++) sent(`g${i}`, 'feed:greenhouse', 'office')
  const profileOf = ({ profile }) => ({ profile, kind: profile === 'cleaning' ? 'hands_on' : 'office' })
  const r = report(evs, { profileOf })
  const split = Object.fromEntries(r.groups.kind_found_via.map((x) => [x.value, x.sent]))
  assert.deepEqual(split, { 'hands_on / traverse:exampleco8': 9, 'office / feed:ashby': 8, 'office / feed:greenhouse': 7, 'office / traverse:exampleco8': 3 })
  assert.deepEqual(r.keep_or_drop.map((x) => [x.value, x.sent]), [['office / feed:ashby', 8]], 'exampleco8 has a positive reply; greenhouse has fewer than 8 sends')
  const text = asReportText(r)
  assert.match(text, /By kind of work and how it was found:/)
  assert.match(text, /Keep or drop \(8 or more sent, no positive reply; the owner decides\): office \/ feed:ashby \(8 sent\)/)
  // without profiles the split falls back to how it was found alone
  assert.deepEqual(report(evs).keep_or_drop.map((x) => x.value), ['feed:ashby'])
})

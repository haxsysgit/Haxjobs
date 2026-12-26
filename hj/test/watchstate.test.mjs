// Plan 033 S6: the watch tower's state read, the app's watch clock and the morning build op.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { writePerson } from './helpers.mjs'
import { readWatchState, watchSlotDue, nextWatchRun, readScheduleState, writeScheduleState, watchSources, WATCH_SCHEDULE_FILE } from '../lib/watchstate.mjs'
import { runOp, planOp, listOps } from '../lib/ops.mjs'

const NOW = new Date('2026-12-15T13:20:00Z')
const W = { by: 'owner', model: 'haxjobs-app', now: NOW }
const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })

function root() {
  const dir = mkdtempSync(join(tmpdir(), 'hj-watch-'))
  made.push(dir)
  writePerson(dir)
  const w = join(dir, 'campaign', 'watch')
  mkdirSync(join(w, 'inbox'), { recursive: true })
  writeFileSync(join(w, 'sources.json'), JSON.stringify({ filters: {}, companies: [{ name: 'A', ats: 'ashby', slug: 'a' }, { name: 'B', ats: 'lever', slug: 'b' }, { name: 'C', ats: 'greenhouse', slug: 'c' }] }))
  writeFileSync(join(w, 'boards.json'), JSON.stringify({ boards: { ashby: ['a', 'b'], greenhouse: ['c'], lever: [] } }))
  writeFileSync(join(w, 'careers-sites.json'), JSON.stringify({ sites: [{ name: 'A' }, { name: 'B' }] }))
  writeFileSync(join(w, 'notices.json'), JSON.stringify({ queries: ['q1', 'q2', 'q3', 'q4'] }))
  writeFileSync(join(w, 'recon.json'), JSON.stringify({ questions: [{}, {}] }))
  writeFileSync(join(w, 'sweep.json'), JSON.stringify({ systems: ['ashby', 'lever'], workable_search: { keywords: ['a', 'b'], places: ['London'] } }))
  writeFileSync(join(w, 'watch-tower.md'), 'The watch tower runs this file at 08:00 and 20:00, Europe/London.\n')
  writeFileSync(join(w, 'inbox', '2026-12-11.json'), JSON.stringify({ day: '2026-12-11', run: 'morning', at: '2026-12-11T08:05:00Z', read: { boards: 194, sites: 0, notices: 0 }, roles: [{ company: 'A', role: 'Engineer' }, { company: 'B', role: 'Analyst' }], dropped: [] }))
  return dir
}

test('033 S6: watch state shows the schedule, configured sources, last look, today and next look', () => {
  const r = root()
  assert.deepEqual(watchSources(r), { companies: 3, sweep_boards: 3, sweep_systems: ['ashby', 'lever'], sweep_keywords: 2, sites: 2, notices_queries: 4, recon_questions: 2 })
  const s = readWatchState(r, { now: NOW, auto: true })
  assert.deepEqual(s.schedule, { times: ['08:00', '20:00'], zone: 'Europe/London', doc: 'campaign/watch/watch-tower.md', auto: true })
  assert.equal(s.last_day, '2026-12-11')
  assert.equal(s.last_run, '2026-12-11T08:05:00Z')
  assert.equal(s.last_run_when, '08:05')
  assert.equal(s.last_found, 2)
  assert.deepEqual(s.read, { boards: 194, sites: 0, notices: 0 })
  assert.equal(s.today.day, '2026-12-15')
  assert.equal(s.today.record, null)
  assert.equal(s.next_run_when, '20:00')
  assert.equal(s.configured, true)
  assert.equal(s.schedule_state.last_slot, null)
  // Today's record appears when the watch has written it.
  writeFileSync(join(r, 'campaign', 'watch', 'inbox', '2026-12-15.json'), JSON.stringify({ day: '2026-12-15', run: 'morning', at: '2026-12-15T13:00:00Z', read: { boards: 194, sites: 0, notices: 0 }, roles: [{ company: 'C', role: 'Data Analyst' }], dropped: [{ reason: 'senior', count: 2 }] }))
  const now = readWatchState(r, { now: NOW })
  assert.deepEqual(now.today.record, { at: '2026-12-15T13:00:00Z', run: 'morning', read: { boards: 194, sites: 0, notices: 0 }, found: 1, matching: 1, dropped: 1 })
  assert.equal(now.latest_inbox_day, '2026-12-15')
  // An unconfigured folder reads as not configured rather than failing.
  const empty = mkdtempSync(join(tmpdir(), 'hj-watch-empty-')); made.push(empty); writePerson(empty)
  const e = readWatchState(empty, { now: NOW })
  assert.equal(e.configured, false)
  assert.equal(e.last_run, null)
  assert.equal(e.sources.companies, 0)
})

test('033 S6: the watch clock is due at 08:00 and 20:00 London, once per slot, and not otherwise', () => {
  const at = (iso) => new Date(iso)
  // 15 December is GMT: 08:00 London is 08:00Z; 20:00 is 20:00Z.
  assert.deepEqual(watchSlotDue(at('2026-12-15T08:00:00Z'), null, [8, 20], 'Europe/London'), { slot: '2026-12-15T08', hour: 8, day: '2026-12-15', at: '2026-12-15T08:00:00Z' })
  assert.equal(watchSlotDue(at('2026-12-15T08:03:00Z'), null, [8, 20], 'Europe/London').slot, '2026-12-15T08', 'the first minutes still count')
  assert.equal(watchSlotDue(at('2026-12-15T08:03:00Z'), '2026-12-15T08', [8, 20], 'Europe/London'), null, 'a slot runs once')
  assert.equal(watchSlotDue(at('2026-12-15T08:06:00Z'), null, [8, 20], 'Europe/London'), null)
  assert.equal(watchSlotDue(at('2026-12-15T13:00:00Z'), null, [8, 20], 'Europe/London'), null)
  assert.equal(watchSlotDue(at('2026-12-15T20:00:00Z'), null, [8, 20], 'Europe/London').hour, 20)
  assert.equal(watchSlotDue(at('2026-12-15T20:00:00Z'), null, [8, 20], 'Europe/London').slot, '2026-12-15T20')
  // In summer (BST), 08:00 London is 07:00Z.
  assert.equal(watchSlotDue(at('2026-07-01T07:00:00Z'), null, [8, 20], 'Europe/London').slot, '2026-07-01T08')
  assert.equal(watchSlotDue(at('2026-07-01T08:00:00Z'), null, [8, 20], 'Europe/London'), null)
  assert.deepEqual(nextWatchRun(at('2026-12-15T13:20:00Z'), [8, 20], 'Europe/London'), { iso: '2026-12-15T20:00:00Z', when: '20:00' })
  assert.deepEqual(nextWatchRun(at('2026-12-15T20:00:00Z'), [8, 20], 'Europe/London'), { iso: '2026-12-16T08:00:00Z', when: '08:00' })
  // Schedule state round-trips in the watch folder.
  const r = root()
  writeScheduleState(r, { last_slot: '2026-12-15T08', last_at: '2026-12-15T08:00:10Z', last_ok: true, found: 2, morning_id: '2026-12-15' })
  assert.deepEqual(readScheduleState(r), { schema: 'hax.watch-schedule/1', last_slot: '2026-12-15T08', last_at: '2026-12-15T08:00:10Z', last_ok: true, found: 2, morning_id: '2026-12-15' })
  assert.match(readFileSync(join(r, WATCH_SCHEDULE_FILE), 'utf8'), /hax\.watch-schedule\/1/)
})

test('033 S6: morning_build is an instant op that writes the day file through hj, and a dry run writes nothing', () => {
  const ops = Object.fromEntries(listOps().map((o) => [o.name, o]))
  assert.ok(ops.morning_build)
  assert.equal(ops.morning_build.kind, 'instant')
  const r = root()
  writeFileSync(join(r, 'campaign', 'watch', 'inbox', '2026-12-15.json'), JSON.stringify({ day: '2026-12-15', run: 'morning', at: '2026-12-15T13:00:00Z', read: { boards: 190, sites: 0, notices: 0 }, roles: [{ company: 'A', role: 'Engineer', note: '' }, { company: 'B', role: 'Analyst', note: '' }, { company: 'C', role: 'Old Role', note: 'already in the timeline: 2026-12-01-old' }], dropped: [] }))
  const plan = planOp(r, 'morning_build', {}, { now: NOW })
  assert.match(plan.says, /morning/i)
  const dry = runOp(r, 'morning_build', {}, { ...W, dryRun: true })
  assert.equal(dry.wrote, false)
  assert.equal(dry.id, '2026-12-15')
  const out = runOp(r, 'morning_build', {}, W)
  assert.equal(out.wrote, true)
  assert.equal(out.id, '2026-12-15')
  assert.equal(out.file, 'campaign/mornings/2026-12-15.json')
  assert.match(out.said, /Built the morning for 2026-12-15/)
  const stored = JSON.parse(readFileSync(join(r, 'campaign', 'mornings', '2026-12-15.json'), 'utf8'))
  assert.equal(stored.id, '2026-12-15')
  assert.equal(stored.when, '13:20')
  assert.equal(stored.came_in.found, 2, 'the two fresh inbox roles count as came in; the already-tracked one is not counted again')
})

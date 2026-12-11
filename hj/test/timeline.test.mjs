// Plan 005 slice 2: hj timeline. Written before the code.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, readFileSync, appendFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'
import { validate, append, readTimeline, inFlight, status, check } from '../lib/timeline.mjs'
import { writePerson } from './helpers.mjs'

const HJ = join(dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'hj.mjs')
const NEW = '2026-11-04T09:00:00Z'
const CAMPAIGN = 'c1'
// The campaign id is not a constant in the code any more: it comes from hax.person.json.
// These thin wrappers keep the tests reading as they did (Plan 007 slice 3).
const v = (e) => validate(e, CAMPAIGN)
const put = (path, e, opts = {}) => append(path, e, { campaignId: CAMPAIGN, ...opts })
const inspect = (path) => check(path, CAMPAIGN)

const scored = (over = {}) => ({
  ts: NEW, event: 'role/scored', app_id: '2026-11-04-acme-ai-engineer', campaign_id: 'c1',
  model_revision: 18, by: 'agent', model: 'deepseek-flash',
  company: 'Acme', role: 'AI Engineer', url: 'https://jobs.example.com/acme/1',
  first_seen_at: '2026-11-04', verdict: 'APPLY', score: 80, profile: 'ai-agents', ...over,
})

function tempRoot(lines = []) {
  const root = mkdtempSync(join(tmpdir(), 'hj-timeline-'))
  const manifest = writePerson(root)
  const timeline = join(root, manifest.paths.timeline)
  writeFileSync(timeline, lines.map((l) => JSON.stringify(l) + '\n').join(''))
  return { root, timeline }
}

test('validate: a complete new event passes; each missing or wrong field is named', () => {
  assert.deepEqual(v(scored()), [])
  assert.match(v(scored({ company: undefined })).join(' '), /company/)
  assert.match(v(scored({ verdict: 'YES' })).join(' '), /verdict/)
  assert.match(v(scored({ score: '80' })).join(' '), /score/)
  assert.match(v(scored({ event: 'role/liked' })).join(' '), /unknown event/)
  assert.match(v(scored({ app_id: 'acme' })).join(' '), /app_id/)
  assert.match(v(scored({ by: 'claude' })).join(' '), /by/)
  assert.match(v(scored({ model: undefined })).join(' '), /model/)
  assert.match(v(scored({ by: 'owner', model: 'deepseek-flash' })).join(' '), /model/)
  assert.match(v(scored({ campaign_id: 'c2' })).join(' '), /campaign_id/)
  assert.deepEqual(v({ ts: NEW, event: 'response/received', app_id: '2026-11-04-acme-ai-engineer', campaign_id: 'c1', model_revision: 18, by: 'owner', model: 'owner', kind: 'screen', received_at: '2026-11-05' }), [])
  assert.match(v({ ts: NEW, event: 'response/received', app_id: '2026-11-04-acme-ai-engineer', campaign_id: 'c1', model_revision: 18, by: 'owner', model: 'owner', kind: 'maybe', received_at: '2026-11-05' }).join(' '), /kind/)
})

test('validate: a second person has their own campaign id, and the old one is refused', () => {
  assert.deepEqual(validate(scored({ campaign_id: 't1' }), 't1'), [])
  assert.match(validate(scored({ campaign_id: 't1' }), 'c1').join(' '), /campaign_id must be "c1"/)
  assert.match(validate(scored(), 't1').join(' '), /campaign_id must be "t1"/)
  assert.match(validate(scored(), undefined).join(' '), /campaign id is missing/)
})

test('validate: lines written before 2026-11-03 are kept as written (legacy)', () => {
  const old = { ts: '2026-11-01T17:42:36Z', event: 'role/scored', app_id: '2026-11-01-rwa-ai-product-engineer', campaign_id: 'c1', model_revision: 11, by: 'claude', note: 'x', verdict: 'APPLY' }
  assert.deepEqual(v(old), [])
  assert.notDeepEqual(v({ ...old, ts: NEW }), [])
  assert.match(v({ ...old, event: 'nonsense' }).join(' '), /unknown event/) // structure still checked
})

test('append: one UTF-8 line ending in LF, nothing written for a bad event, no duplicates', () => {
  const { timeline } = tempRoot([scored({ app_id: '2026-11-04-other-role' })])
  const before = readFileSync(timeline)
  assert.throws(() => put(timeline, scored({ verdict: 'YES' })), /verdict/)
  assert.deepEqual(readFileSync(timeline), before) // untouched
  const line = put(timeline, scored())
  const after = readFileSync(timeline)
  assert.equal(after.length, before.length + Buffer.byteLength(line) + 1)
  assert.equal(after.subarray(0, before.length).toString(), before.toString()) // old bytes unchanged
  assert.ok(after.toString().endsWith('}\n'))
  assert.notEqual(after[0], 0xef) // no BOM
  assert.throws(() => put(timeline, { ...scored(), ts: '2026-11-04T09:00:05Z' }), /duplicate/)
  assert.equal(readTimeline(timeline).events.length, 2)
})

test('append: a file without a final newline gets one before the new line', () => {
  const { timeline } = tempRoot()
  writeFileSync(timeline, JSON.stringify(scored({ app_id: '2026-11-04-other-role' })))
  append(timeline, scored(), { campaignId: CAMPAIGN })
  const lines = readFileSync(timeline, 'utf8').split('\n')
  assert.equal(lines.length, 3)
  assert.equal(lines[2], '')
  for (const l of lines.slice(0, 2)) JSON.parse(l)
})

test('readTimeline and check: CRLF lines read fine; a broken line is reported with its number', () => {
  const { timeline } = tempRoot([scored()])
  appendFileSync(timeline, JSON.stringify(scored({ app_id: '2026-11-04-b-role' })) + '\r\n')
  appendFileSync(timeline, '{not json\n')
  const r = inspect(timeline)
  assert.equal(r.lines, 3)
  assert.equal(r.errors.length, 1)
  assert.equal(r.errors[0].line, 3)
})

test('inFlight matches the AGENTS.md jq query: latest event per role, last one wins on a tie', () => {
  const a = '2026-11-04-acme-ai-engineer', b = '2026-11-02-beta-dev'
  const events = [
    scored({ app_id: b, ts: '2026-11-02T10:00:00Z' }),
    scored({ ts: '2026-11-04T09:00:00Z' }),
    { ...scored({ ts: '2026-11-04T09:00:00Z' }), event: 'application/staged' },
    { ...scored({ app_id: b, ts: '2026-11-02T12:00:00Z' }), event: 'application/submitted' },
  ]
  assert.deepEqual(inFlight(events), [
    { app_id: b, event: 'application/submitted', ts: '2026-11-02T12:00:00Z' },
    { app_id: a, event: 'application/staged', ts: '2026-11-04T09:00:00Z' },
  ])
})

test('status: APPLY or MAYBE roles not yet submitted are due 72 hours after first seen', () => {
  const events = [
    scored({ app_id: '2026-11-01-late-role', first_seen_at: '2026-11-01', ts: '2026-11-01T10:00:00Z' }),
    scored({ app_id: '2026-11-04-fresh-role', first_seen_at: '2026-11-04' }),
    scored({ app_id: '2026-11-01-skip-role', first_seen_at: '2026-11-01', verdict: 'SKIP', ts: '2026-11-01T10:00:00Z' }),
    scored({ app_id: '2026-11-01-sent-role', first_seen_at: '2026-11-01', ts: '2026-11-01T10:00:00Z' }),
    { ...scored({ app_id: '2026-11-01-sent-role', ts: '2026-11-01T12:00:00Z' }), event: 'application/submitted' },
  ]
  const s = status(events, new Date('2026-11-05T12:00:00Z'))
  assert.deepEqual(s.overdue.map((r) => r.app_id), ['2026-11-01-late-role'])
  assert.deepEqual(s.open.map((r) => r.app_id), ['2026-11-04-fresh-role'])
  assert.equal(s.open[0].due, '2026-11-07T00:00:00Z')
})

test('CLI: hj timeline add fills ts, campaign_id and model_revision, and refuses bad input', () => {
  const { root, timeline } = tempRoot()
  const run = (args) => execFileSync(process.execPath, [HJ, ...args], { cwd: root, env: { ...process.env, HJ_ROOT: '' }, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
  const out = run(['timeline', 'add', 'role/scored', '--app', '2026-11-04-acme-ai-engineer', '--by', 'agent', '--model', 'deepseek-flash', '--field', 'ts=2026-11-04T00:00:00Z',
    '--field', 'company=Acme', '--field', 'role=AI Engineer', '--field', 'url=https://jobs.example.com/acme/1',
    '--field', 'first_seen_at=2026-11-04', '--field', 'verdict=APPLY', '--field', 'score=80', '--field', 'profile=ai-agents', '--field', 'found_via=feed:ashby'])
  assert.match(out, /added role\/scored/)
  const [e] = readTimeline(timeline).events
  assert.equal(e.model_revision, 18)
  assert.equal(e.campaign_id, 'c1')
  assert.equal(e.score, 80)
  assert.match(e.ts, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/)
  assert.throws(() => run(['timeline', 'add', 'role/scored', '--app', '2026-11-04-x-role', '--by', 'agent', '--model', 'deepseek-flash']), /company/)
  assert.equal(readTimeline(timeline).events.length, 1)
  const st = JSON.parse(run(['timeline', 'status', '--json']))
  assert.equal(st.counts.to_send, 1)
})

test('a send line may carry the moment Submit was pressed, and "now" means the line\'s own time (2026-11-26)', () => {
  const base = { ts: '2026-11-26T21:00:00Z', event: 'application/submitted', app_id: '2026-11-26-acme-cleaner', campaign_id: 'c1', model_revision: 1, by: 'agent', model: 'claude-opus-5-5', submitted_at: '2026-11-26', treatment: 'T1', source: 'eploy', first_seen_at: '2026-11-26' }
  assert.deepEqual(validate({ ...base, submitted_time: '2026-11-26T20:59:41Z' }, 'c1'), [])
  assert.ok(validate({ ...base, submitted_time: '20:59' }, 'c1').some((x) => x.includes('submitted_time')))
  const dir = mkdtempSync(join(tmpdir(), 'hj-st-'))
  try {
    const file = join(dir, 'timeline.jsonl'); writeFileSync(file, '')
    const line = JSON.parse(append(file, { ...base, submitted_time: 'now' }, { campaignId: 'c1' }))
    assert.equal(line.submitted_time, base.ts)
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('roleStatus: counts with no filter; one role by app_id with its events; by url, company or state, capped', async () => {
  const { roleStatus } = await import('../lib/timeline.mjs')
  const L = (o) => ({ campaign_id: 'c1', model_revision: 1, by: 'agent', model: 'test', ...o })
  const ev = [
    L({ ts: '2026-11-04T09:00:00Z', event: 'role/scored', app_id: '2026-11-04-acme-ai', company: 'Acme', role: 'AI', url: 'https://a.example/1', first_seen_at: '2026-11-04', verdict: 'APPLY', score: 70 }),
    L({ ts: '2026-11-04T09:00:00Z', event: 'role/scored', app_id: '2026-11-04-beta-ops', company: 'Beta', role: 'Ops', url: 'https://b.example/2', first_seen_at: '2026-11-04', verdict: 'SKIP', score: 20 }),
  ]
  const now = new Date('2026-11-05T00:00:00Z')
  const all = roleStatus(ev, {}, now)
  assert.deepEqual([all.counts.to_send, all.counts.skipped, all.roles], [1, 1, undefined])
  assert.match(all.hint, /app_id, url, company or state/)
  const one = roleStatus(ev, { app_id: '2026-11-04-acme-ai' }, now)
  assert.equal(one.roles[0].state, 'to_send')
  assert.equal(one.roles[0].events.length, 1)
  assert.equal(roleStatus(ev, { url: 'https://b.example/2' }, now).roles[0].app_id, '2026-11-04-beta-ops')
  assert.equal(roleStatus(ev, { company: 'acme' }, now).roles.length, 1)
  assert.equal(roleStatus(ev, { state: 'skipped' }, now).roles[0].app_id, '2026-11-04-beta-ops')
  assert.deepEqual(roleStatus(ev, { url: 'https://nowhere.example' }, now).roles, [])
  assert.throws(() => roleStatus(ev, { state: 'lost' }, now), /state must be one of/)
})

test('a line the owner reports is written as the owner\'s, whichever agent model typed it (2026-12-01 eval)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'hj-owner-'))
  try {
    const path = join(dir, 'timeline.jsonl')
    const line = JSON.parse(put(path, scored({ by: 'owner', model: 'deepseek-flash' })))
    assert.equal(line.model, 'owner')
    assert.equal(JSON.parse(readFileSync(path, 'utf8').trim()).model, 'owner')
    assert.match(v(scored({ by: 'owner', model: 'deepseek-flash' })).join('; '), /model must be "owner"/, 'a line already written is still checked')
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

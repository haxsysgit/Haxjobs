// Plan 005 slice 2: hj timeline. Written before the code.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, readFileSync, appendFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'
import { validate, append, readTimeline, inFlight, status, check, effective, roleStatus } from '../lib/timeline.mjs'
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
  const { timeline } = tempRoot([scored({ app_id: '2026-11-04-other-role', role: 'Another role', url: 'https://jobs.example.com/acme/2' })])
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
  writeFileSync(timeline, JSON.stringify(scored({ app_id: '2026-11-04-other-role', role: 'Another role', url: 'https://jobs.example.com/acme/2' })))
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
  // This test used to backdate the line with --field ts to skip the assess cutover, which is now refused. An owner
  // override is a valid post-cutover role/scored line without an assess chain; ts is stamped by the timeline.
  const out = run(['timeline', 'add', 'role/scored', '--app', '2026-11-04-acme-ai-engineer', '--by', 'owner', '--model', 'owner',
    '--field', 'company=Acme', '--field', 'role=AI Engineer', '--field', 'url=https://jobs.example.com/acme/1',
    '--field', 'first_seen_at=2026-11-04', '--field', 'verdict=APPLY', '--field', 'score=80', '--field', 'profile=ai-agents', '--field', 'found_via=feed:ashby',
    '--field', 'assess_sha=test', '--field', 'owner_words=owner asked', '--fields', '{"override":true}'])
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

test('Plan 041 S0: CLI timeline add refuses caller fields that override the envelope', () => {
  const { root, timeline } = tempRoot()
  const run = (args) => execFileSync(process.execPath, [HJ, ...args], { cwd: root, env: { ...process.env, HJ_ROOT: '' }, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
  const base = ['timeline', 'add', 'strategy/observed', '--app', '2026-11-04-acme-ai-engineer', '--by', 'agent', '--model', 'deepseek-flash', '--field', 'observation=a note']
  for (const [k, v] of [['ts', '2026-11-04T00:00:00Z'], ['event', 'role/scored'], ['app_id', '2026-11-04-evil-role'], ['by', 'owner'], ['model', 'other-model'], ['campaign_id', 'c2'], ['model_revision', '99']]) {
    assert.throws(() => run([...base, '--field', `${k}=${v}`]), (err) => {
      assert.equal(err.status, 1)
      assert.match(err.stderr, /protected envelope field/i)
      assert.ok(err.stderr.includes(k), err.stderr)
      return true
    }, k)
  }
  // --fields and --fields-file are checked too, and nothing is written by any refusal
  assert.throws(() => run([...base, '--fields', '{"campaign_id":"c2","model_revision":99}']), /protected envelope field/i)
  const fieldsFile = join(root, 'fields.json')
  writeFileSync(fieldsFile, JSON.stringify({ ts: '2026-11-04T00:00:00Z', observation: 'a note' }))
  assert.throws(() => run([...base, '--fields-file', fieldsFile]), /protected envelope field/i)
  assert.equal(readTimeline(timeline).events.length, 0)
  // the same payload without overrides writes, with the envelope filled by the timeline
  const out = run(base)
  assert.match(out, /added strategy\/observed/)
  const [line] = readTimeline(timeline).events
  assert.equal(line.event, 'strategy/observed')
  assert.equal(line.app_id, '2026-11-04-acme-ai-engineer')
  assert.equal(line.campaign_id, 'c1')
  assert.equal(line.model_revision, 18)
  assert.equal(line.by, 'agent')
  assert.equal(line.model, 'deepseek-flash')
  assert.match(line.ts, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/)
})

test('Plan 041 S0: a caller cannot backdate a new line, while historical legacy lines still read and audit', () => {
  const { root, timeline } = tempRoot()
  const run = (args) => execFileSync(process.execPath, [HJ, ...args], { cwd: root, env: { ...process.env, HJ_ROOT: '' }, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
  const legacyArgs = ['timeline', 'add', 'role/scored', '--app', '2026-11-01-rwa-ai-product-engineer', '--by', 'agent', '--model', 'deepseek-flash', '--field', 'ts=2026-11-01T17:42:36Z', '--field', 'verdict=APPLY']
  assert.throws(() => run(legacyArgs), (err) => err.status === 1 && /protected envelope field/i.test(err.stderr) && /before 2026-11-03T00:00:00Z/.test(err.stderr))
  assert.equal(readTimeline(timeline).events.length, 0)
  // Direct append refuses a legacy timestamp too, so no path can create a new old line.
  assert.throws(() => append(timeline, scored({ ts: '2026-11-01T17:42:36Z', by: 'claude' }), { campaignId: CAMPAIGN }), /before 2026-11-03T00:00:00Z/)
  assert.equal(readTimeline(timeline).events.length, 0)
  // A line already in a file before the cutoff still validates and audits as legacy.
  const old = { ts: '2026-11-01T17:42:36Z', event: 'role/scored', app_id: '2026-11-01-rwa-ai-product-engineer', campaign_id: 'c1', model_revision: 11, by: 'claude', note: 'x', verdict: 'APPLY' }
  const legacyFile = join(root, 'legacy.jsonl')
  writeFileSync(legacyFile, JSON.stringify(old) + '\n')
  assert.deepEqual(validate(old, CAMPAIGN), [])
  const r = check(legacyFile, CAMPAIGN)
  assert.deepEqual(r.errors, [])
  assert.equal(r.legacy, 1)
})

test('Plan 041 S0: effective() does not merge arbitrary or protected correction fields, and void lines stay faithful', () => {
  const line = {
    ts: '2026-11-15T09:00:00Z', event: 'response/received', app_id: '2026-11-14-acme-ai-engineer', campaign_id: 'c1', model_revision: 34,
    by: 'agent', model: 'deepseek-flash', kind: 'rejection', received_at: '2026-11-15',
  }
  const fix = (set, extra = {}) => ({ ts: '2026-11-16T09:00:00Z', event: 'timeline/corrected', app_id: line.app_id, campaign_id: 'c1', model_revision: 34, by: 'agent', model: 'deepseek-flash', corrects_ts: line.ts, corrects_event: 'response/received', reason: 'raw', set, ...extra })
  // An arbitrary field or a protected envelope field in a correction is never merged into the reader's view.
  const dirty = effective([line, fix({ kind: 'acknowledged', bogus: 'evil', ts: '1999-01-01T00:00:00Z', app_id: '2026-11-14-evil-role', by: 'owner' })])
  assert.equal(dirty.length, 1)
  assert.equal(dirty[0].kind, 'rejection')
  assert.equal(dirty[0].bogus, undefined)
  assert.equal(dirty[0].ts, line.ts)
  assert.equal(dirty[0].app_id, line.app_id)
  assert.equal(dirty[0].by, 'agent')
  // A schema-invalid value is not merged either.
  assert.equal(effective([line, fix({ kind: 'maybe' })])[0].kind, 'rejection')
  // A valid correction is applied, marks the line corrected, and keeps the reader interface.
  const good = effective([line, fix({ kind: 'acknowledged' })])
  assert.equal(good.length, 1)
  assert.equal(good[0].kind, 'acknowledged')
  assert.equal(good[0].corrected, true)
  // A void line still drops the corrected event.
  assert.deepEqual(effective([line, fix(undefined, { void: true })]), [])
})

// Owner, 23 Dec 2026: "fix the record linking between VA2895 and VA122". An employer can move the same hiring onto a new
// posting (a new recruitment system, a repost), and the new application must say which earlier one it carries on.
const OLD = '2026-11-23-anabas-evening-cleaning-operative-va2895'
const NEWAPP = '2026-11-26-anabas-cleaning-operative-va122'
const linked = (over = {}) => ({
  ts: NEW, event: 'role/linked', app_id: NEWAPP, campaign_id: 'c1', model_revision: 18, by: 'agent', model: 'deepseek-flash',
  links_to: OLD, relation: 'continues', reason: 'Adri asked for the application to be resubmitted through VA122 after a system change', ...over,
})

test('role/linked: a link names the earlier application, how they relate and why; a link to itself is refused', () => {
  assert.deepEqual(v(linked()), [])
  assert.deepEqual(v(linked({ relation: 'reposted' })), [])
  assert.match(v(linked({ links_to: 'va2895' })).join(' '), /links_to/)
  assert.match(v(linked({ relation: 'same' })).join(' '), /relation/)
  assert.match(v(linked({ reason: undefined })).join(' '), /reason/)
  assert.match(v(linked({ links_to: NEWAPP })).join(' '), /itself/)
})

test('role/linked: both applications must already be in the timeline, and a link is written once', () => {
  const oldScored = scored({ app_id: OLD, company: 'Anabas', role: 'Evening Cleaning Operative VA2895', url: 'https://example.com/2895' })
  const newScored = scored({ app_id: NEWAPP, company: 'Anabas', role: 'Cleaning Operative VA122', url: 'https://example.com/122' })
  {
    const { root, timeline } = tempRoot([newScored])
    assert.throws(() => put(timeline, linked()), /no line for 2026-11-23-anabas-evening-cleaning-operative-va2895/)
    rmSync(root, { recursive: true, force: true })
  }
  {
    const { root, timeline } = tempRoot([oldScored])
    assert.throws(() => put(timeline, linked()), /no line for 2026-11-26-anabas-cleaning-operative-va122/)
    rmSync(root, { recursive: true, force: true })
  }
  const { root, timeline } = tempRoot([oldScored, newScored])
  put(timeline, linked())
  assert.throws(() => put(timeline, linked({ ts: '2026-11-04T10:00:00Z', reason: 'a second reason' })), /already linked/)
  assert.deepEqual(inspect(timeline).errors, [])
  rmSync(root, { recursive: true, force: true })
})

test('role/linked: linksOf reads a link from both ends and leaves out a voided one', async () => {
  const { linksOf } = await import('../lib/timeline.mjs')
  const events = [linked()]
  assert.deepEqual(linksOf(events, NEWAPP), [{ app_id: OLD, relation: 'continues', direction: 'from', reason: linked().reason, ts: NEW }])
  assert.deepEqual(linksOf(events, OLD), [{ app_id: NEWAPP, relation: 'continues', direction: 'to', reason: linked().reason, ts: NEW }])
  const voided = [...events, { ts: '2026-11-05T09:00:00Z', event: 'timeline/corrected', app_id: NEWAPP, campaign_id: 'c1', model_revision: 18, by: 'owner', model: 'owner', corrects_ts: NEW, corrects_event: 'role/linked', reason: 'wrong job', void: true }]
  assert.deepEqual(linksOf(voided, NEWAPP), [])
  assert.deepEqual(linksOf(voided, OLD), [])
})

test('role/linked: timeline status for one role lists its links from either end', () => {
  const oldScored = scored({ app_id: OLD, company: 'Anabas', role: 'Evening Cleaning Operative VA2895', url: 'https://example.com/2895' })
  const newScored = scored({ app_id: NEWAPP, company: 'Anabas', role: 'Cleaning Operative VA122', url: 'https://example.com/122' })
  const events = [oldScored, newScored, linked()]
  const one = roleStatus(events, { app_id: OLD }).roles[0]
  assert.deepEqual(one.links.map((l) => [l.app_id, l.direction]), [[NEWAPP, 'to']])
})

test('a line written under the campaign\'s old id can still be corrected through timeline add (owner, 23 Dec 2026)', () => {
  const { root, timeline } = tempRoot([scored({ verdict: 'SKIP', score: 25 })])
  const person = JSON.parse(readFileSync(join(root, 'hax.person.json'), 'utf8'))
  person.campaign = { ...person.campaign, id: 'p1', aliases: ['c1'] }
  writeFileSync(join(root, 'hax.person.json'), JSON.stringify(person, null, 2))
  const run = (args) => execFileSync(process.execPath, [HJ, ...args], { cwd: root, env: { ...process.env, HJ_ROOT: '' }, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
  const out = run(['timeline', 'add', 'timeline/corrected', '--app', '2026-11-04-acme-ai-engineer', '--by', 'agent', '--model', 'deepseek-flash',
    '--fields', JSON.stringify({ corrects_ts: NEW, corrects_event: 'role/scored', set: { note: 'read again' }, reason: 'the old reading was out of date' })])
  assert.match(out, /added timeline\/corrected/)
  const lines = readTimeline(timeline).events
  assert.equal(lines.at(-1).campaign_id, 'p1', 'the new line carries the current id')
  rmSync(root, { recursive: true, force: true })
})

// The owner, 23 December: Anabas rejected at 09:58 and offered at 12:20. The rejection was written down a day later, and the
// offer left For you, because the last line written counted as the last thing heard.
test('a reply counts from when it arrived, not from when it was written down', () => {
  const app = '2026-11-23-anabas-cleaner'
  const at = (ts, event, extra) => ({ ts, event, app_id: app, campaign_id: 'c1', model_revision: 1, by: 'agent', model: 'deepseek-flash', ...extra })
  const sent = at('2026-12-01T10:00:00Z', 'application/submitted', { submitted_at: '2026-12-01', treatment: 'T1', source: 'x', first_seen_at: '2026-12-01' })
  const offer = at('2026-12-22T15:50:00Z', 'response/received', { kind: 'offer', received_at: '2026-12-22' })
  const no = (extra) => at('2026-12-23T22:39:00Z', 'response/received', { kind: 'rejection', received_at: '2026-12-22', ...extra })
  const state = (list) => { const [r] = roleStatus([scored({ app_id: app }), ...list], { app_id: app }).roles; return [r.state, r.reply.kind] }
  assert.deepEqual(state([sent, offer, no({ arrived_at: '2026-12-22T09:58:30Z' })]), ['replied', 'offer'])
  assert.deepEqual(state([sent, offer, no({ arrived_at: '2026-12-22T18:00:00Z' })]), ['closed', 'rejection'], 'a rejection after the offer still closes it')
  assert.deepEqual(state([sent, offer, no({ received_at: '2026-12-20' })]), ['replied', 'offer'], 'a day alone is enough when it is an earlier day')
  assert.deepEqual(state([sent, offer, no({ received_at: '2026-12-23' })]), ['closed', 'rejection'])
  assert.match(v(no({ arrived_at: 'yesterday' })).join(' '), /arrived_at/)
  // A line without its time is put right by a correction, never rewritten.
  const fix = at('2026-12-23T23:40:00Z', 'timeline/corrected', { corrects_ts: '2026-12-23T22:39:00Z', corrects_event: 'response/received', reason: 'the email came at 09:58', set: { arrived_at: '2026-12-22T09:58:30Z' } })
  assert.deepEqual(state([sent, offer, no({}), fix]), ['replied', 'offer'])
})

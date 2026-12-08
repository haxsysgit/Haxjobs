// Plan 017k: operations, one thing the person asks for with two callers (the app's button and Hax's tool).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { writePerson } from './helpers.mjs'
import { readTimeline, roleStates } from '../lib/timeline.mjs'
import { OPS, listOps, planOp, runOp } from '../lib/ops.mjs'

const HJ = join(import.meta.dirname, '..', 'bin', 'hj.mjs')
const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })

const base = (event, app_id, ts, extra) => ({ ts, event, app_id, campaign_id: 'c1', model_revision: 18, by: 'agent', model: 'claude-opus-5-5', ...extra })
const scored = (app, ts, company, extra = {}) => base('role/scored', app, ts, { company, role: 'Analyst', url: `https://x.test/${app}`, first_seen_at: ts.slice(0, 10), verdict: 'APPLY', score: 70, track: 't_operations', ...extra })
const T = '2026-12-05T10:00:00Z'
const NOW = new Date('2026-12-06T10:00:00Z')
const TO_SEND = '2026-12-05-acme-analyst'
const MET = '2026-12-01-kroo-analyst'

function campaign() {
  const root = mkdtempSync(join(tmpdir(), 'hj-ops-'))
  made.push(root)
  writePerson(root)
  const lines = [
    scored(TO_SEND, T, 'Acme'),
    scored(MET, '2026-12-01T10:00:00Z', 'Kroo'),
    base('application/submitted', MET, '2026-12-01T12:00:00Z', { submitted_at: '2026-12-01', treatment: 'T1', source: 'kroo', first_seen_at: '2026-12-01' }),
    base('response/received', MET, '2026-12-04T09:00:00Z', { kind: 'interview', received_at: '2026-12-04' }),
    base('interview/scheduled', MET, '2026-12-04T09:05:00Z', { stage: 'hiring_manager', date: '2026-12-09T14:00:00Z', interviewer_role: 'hiring manager' }),
  ]
  writeFileSync(join(root, 'campaign', 'timeline.jsonl'), lines.map((l) => JSON.stringify(l)).join('\n') + '\n')
  mkdirSync(join(root, 'campaign', 'applications', MET), { recursive: true })
  writeFileSync(join(root, 'campaign', 'applications', MET, 'posting.md'), '# Analyst at Kroo\n')
  return root
}

const state = (root, id) => roleStates(readTimeline(join(root, 'campaign', 'timeline.jsonl')).events, NOW).find((r) => r.app_id === id).state
const W = { by: 'owner', model: 'haxjobs-app', now: NOW }

test('every operation says what it is, and an undo names another operation', () => {
  const list = listOps()
  assert.deepEqual(list.map((o) => o.name).sort(), Object.keys(OPS).sort())
  for (const o of list) {
    assert.ok(['instant', 'task'].includes(o.kind), o.name)
    assert.ok(o.does && o.label, o.name)
    if (o.undo) assert.ok(OPS[o.undo], `${o.name} undo ${o.undo}`)
    if (o.kind === 'task') assert.ok(o.result, `${o.name} names its result file`)
  }
})

test('not_for_me puts the role aside with a checked hold line, and bring_back undoes it', () => {
  const root = campaign()
  const out = runOp(root, 'not_for_me', { app_id: TO_SEND }, W)
  assert.equal(out.wrote, true)
  assert.equal(out.undo, 'bring_back')
  assert.match(out.said, /Put Acme, Analyst aside/)
  assert.equal(state(root, TO_SEND), 'held')
  const line = readTimeline(join(root, 'campaign', 'timeline.jsonl')).events.at(-1)
  assert.equal(line.event, 'hold/set')
  assert.equal(line.by, 'owner')
  assert.throws(() => runOp(root, 'not_for_me', { app_id: TO_SEND }, W), /already in the bin/)
  runOp(root, 'bring_back', { app_id: TO_SEND }, W)
  assert.equal(state(root, TO_SEND), 'to_send')
})

test('later keeps the role for later, and not_later ends it', () => {
  const root = campaign()
  const out = runOp(root, 'later', { app_id: TO_SEND, by_date: '2026-12-10' }, W)
  assert.match(out.said, /by 2026-12-10/)
  assert.equal(state(root, TO_SEND), 'saved')
  runOp(root, 'not_later', { app_id: TO_SEND }, W)
  assert.equal(state(root, TO_SEND), 'to_send')
  assert.throws(() => runOp(root, 'later', { app_id: TO_SEND, by_date: 'Friday' }, W), /YYYY-MM-DD/)
})

test('a dry run writes nothing and says so', () => {
  const root = campaign()
  const before = readFileSync(join(root, 'campaign', 'timeline.jsonl'), 'utf8')
  const out = runOp(root, 'not_for_me', { app_id: TO_SEND }, { ...W, dryRun: true })
  assert.equal(out.wrote, false)
  assert.equal(out.dry_run, true)
  assert.equal(readFileSync(join(root, 'campaign', 'timeline.jsonl'), 'utf8'), before)
})

test('a task gives Hax its brief and writes nothing', () => {
  const root = campaign()
  const before = readFileSync(join(root, 'campaign', 'timeline.jsonl'), 'utf8')
  const p = planOp(root, 'prepare_interview', { app_id: MET }, { now: NOW })
  assert.equal(p.kind, 'task')
  assert.equal(p.title, 'Prep: Kroo, Analyst')
  assert.equal(p.result, `campaign/applications/${MET}/interview.md`)
  assert.equal(p.exists, false)
  assert.match(p.prompt, /^Prepare Test for the interview with Kroo for Analyst/)
  assert.match(p.prompt, /2026-12-09T14:00:00Z/)
  assert.match(p.prompt, /\(posting\.md\)/)
  assert.match(p.prompt, /todo_write/)
  assert.match(p.prompt, /Never send, message or apply/)
  const r = runOp(root, 'prepare_interview', { app_id: MET }, W)
  assert.equal(r.wrote, false)
  assert.equal(r.prompt, p.prompt)
  assert.equal(readFileSync(join(root, 'campaign', 'timeline.jsonl'), 'utf8'), before)
  writeFileSync(join(root, 'campaign', 'applications', MET, 'interview.md'), '# Prep\n')
  assert.equal(planOp(root, 'prepare_interview', { app_id: MET }, { now: NOW }).exists, true)
})

test('a bad name, a bad id, an unknown role, or a write with no caller is refused before anything is written', () => {
  const root = campaign()
  assert.throws(() => planOp(root, 'send_it', { app_id: TO_SEND }), /not an operation/)
  assert.throws(() => planOp(root, 'later', { app_id: '../../etc' }), /not a role id/)
  assert.throws(() => planOp(root, 'later', { app_id: '2026-12-05-nobody-here' }), /not in the timeline/)
  assert.throws(() => runOp(root, 'later', { app_id: TO_SEND }, { by: 'owner', now: NOW }), /model is required/)
  assert.throws(() => runOp(root, 'later', { app_id: TO_SEND }, { by: 'someone', model: 'x', now: NOW }), /by must be/)
})

test('hj op on the command line: list, plan, run, and the work log records the write with its caller', () => {
  const root = campaign()
  const cli = (...a) => JSON.parse(execFileSync(process.execPath, [HJ, 'op', ...a, '--json'], { cwd: root, encoding: 'utf8', env: { ...process.env, HJ_ROOT: root } }))
  assert.ok(cli('list').ops.some((o) => o.name === 'prepare_interview'))
  assert.equal(cli('plan', 'prepare_interview', '--app', MET).kind, 'task')
  const out = cli('run', 'not_for_me', '--app', TO_SEND, '--by', 'owner', '--model', 'haxjobs-app', '--client', 'HaxJobs app')
  assert.equal(out.wrote, true)
  const day = new Date().toISOString().slice(0, 10)
  const log = readFileSync(join(root, 'worklog', `${day}.md`), 'utf8')
  assert.match(log, /tool write: op_run \(owner, haxjobs-app, via HaxJobs app\)/)
  assert.match(log, /not_for_me/)
  assert.ok(existsSync(join(root, 'WORKLOG.md')))
})

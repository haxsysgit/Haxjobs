// Plan 017k: operations, one thing the person asks for with two callers (the app's button and Hax's tool).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { writePerson } from './helpers.mjs'
import { initPackAt } from '../lib/init.mjs'
import { answer, firstThree, needs, note, read, setPath } from '../lib/onboard.mjs'
import { loadProfiles } from '../lib/profile.mjs'
import { append, readTimeline, roleStates } from '../lib/timeline.mjs'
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

test('Plan 015: prepare_role is a task for Hax, from assess to pack, and writes nothing', () => {
  const root = campaign()
  const before = readFileSync(join(root, 'campaign', 'timeline.jsonl'), 'utf8')
  const p = planOp(root, 'prepare_role', { app_id: TO_SEND }, { now: NOW })
  assert.equal(p.kind, 'task')
  assert.equal(p.result, `campaign/applications/${TO_SEND}/SEND.md`)
  assert.match(p.prompt, /assess_status/)
  assert.match(p.prompt, /assess_commit/)
  assert.match(p.prompt, /draft_plan/)
  assert.match(p.prompt, /draft_commit/)
  assert.match(p.prompt, /pack_commit/)
  assert.match(p.prompt, /Stop before anything is sent or applied for/)
  const r = runOp(root, 'prepare_role', { app_id: TO_SEND }, W)
  assert.equal(r.wrote, false)
  assert.equal(readFileSync(join(root, 'campaign', 'timeline.jsonl'), 'utf8'), before)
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

// ---- Plan 029 slice 3: the model's ops ----
import { makeOwner } from '../../lab/fixtures/make.mjs'
import { leaseAcquire, leaseRelease } from '../lib/modellease.mjs'
import { get as modelGet } from '../lib/model.mjs'

test('029: edit_fact writes the person\'s words, refuses a stale page value, and waits for a held lease', () => {
  const root = makeOwner({ home: mkdtempSync(join(tmpdir(), 'hj-op-model-')) }).folder
  const path = 'person/availability.work_schedule'
  const before = modelGet(root, path)
  assert.equal(before.ok, true)
  const old = before.value
  const next = 'Mitie, Amazon DHA2, 14:00 to 22:00, four on two off, from the app'
  const out = runOp(root, 'edit_fact', { path, value: next, expect: old, words: 'The shift is 14:00 to 22:00, four on two off.' }, W)
  assert.equal(out.ok, true, out.error)
  assert.equal(modelGet(root, path).value, next)
  const stale = runOp(root, 'edit_fact', { path, value: 'something else', expect: old, words: 'A stale page.' }, W)
  assert.equal(stale.ok, false)
  assert.match(stale.error, /not the expected/)
  leaseAcquire(root, { holder: 'hax', model: 'deepseek-flash' })
  const busy = runOp(root, 'edit_fact', { path, value: 'while leased', expect: next, words: 'While Hax writes.' }, W)
  assert.equal(busy.ok, false)
  assert.equal(busy.busy, true)
  leaseRelease(root, { holder: 'hax' })
  rmSync(join(root, '..'), { recursive: true, force: true })
})

test('029: change_fact is a task for Hax, with the fact and its history', () => {
  const root = makeOwner({ home: mkdtempSync(join(tmpdir(), 'hj-op-change-')) }).folder
  const out = planOp(root, 'change_fact', { path: 'person/availability.interview_times', quote: 'Weekdays 13:00-18:00', ask: 'Is this still current?' })
  assert.equal(out.kind, 'task')
  assert.match(out.prompt, /person\/availability\.interview_times/)
  assert.match(out.prompt, /history/i)
  rmSync(join(root, '..'), { recursive: true, force: true })
})

test('Plan 016: the setup operations, the same two Hax calls, write the pack they are given', () => {
  const home = mkdtempSync(join(tmpdir(), 'hj-op-onboard-'))
  made.push(home)
  const root = join(home, 'person')
  initPackAt(root, { name: 'Ada Example' })
  const out = runOp(root, 'onboard_path', { path: 'uni' }, W)
  assert.equal(out.wrote, true)
  assert.equal(out.path, 'uni')
  assert.equal(out.next, 'name')
  const a = runOp(root, 'onboard_answer', { key: 'rtw', value: 'limits' }, W)
  assert.equal(a.key, 'rtw')
  assert.equal(a.value, 'limits')
  assert.deepEqual(a.paths, ['person/right-to-work added', 'person/right-to-work.public_wording'])
  assert.equal(a.next, 'name')
  assert.throws(() => runOp(root, 'onboard_answer', { key: 'rtw', value: 'maybe' }, W), /takes one of yes, limits, no/)
  assert.throws(() => runOp(root, 'onboard_path', { path: 'astronaut' }, W), /is not one of the paths/)
  assert.ok(listOps().some((o) => o.name === 'onboard_answer' && o.kind === 'instant'))
  assert.ok(listOps().some((o) => o.name === 'onboard_path' && o.kind === 'instant'))
  const before = readFileSync(join(root, 'onboarding.json'), 'utf8')
  assert.equal(runOp(root, 'onboard_answer', { key: 'name', value: 'Ada' }, { ...W, dryRun: true }).dry_run, true)
  assert.equal(readFileSync(join(root, 'onboarding.json'), 'utf8'), before)
})

test('Plan 016: reading the CV and finding the first three are tasks for Hax, with their briefs and no write', () => {
  const home = mkdtempSync(join(tmpdir(), 'hj-op-onboard-'))
  made.push(home)
  const root = join(home, 'person')
  initPackAt(root, { name: 'Ada Example' })
  const before = readFileSync(join(root, 'onboarding.json'), 'utf8')
  const read = planOp(root, 'onboard_read', {}, { now: NOW })
  assert.equal(read.kind, 'task')
  assert.equal(read.title, 'Reading your CV')
  assert.match(read.prompt, /document_list, then document_text for every document/)
  assert.match(read.prompt, /onboard_note/)
  assert.match(read.prompt, /Never add a date, employer, number/)
  const first = planOp(root, 'onboard_first', {}, { now: NOW })
  assert.equal(first.kind, 'task')
  assert.equal(first.title, 'Finding your first three')
  assert.match(first.prompt, /posting_save/)
  assert.match(first.prompt, /assess form and assess facts/)
  assert.match(first.prompt, /assess legitimacy, class and gates/)
  assert.match(first.prompt, /assess evidence, score, against and commit/)
  assert.match(first.prompt, /role\/scored/)
  assert.match(first.prompt, /Never apply, send, open a form or message anyone/)
  assert.match(first.prompt, new RegExp('--person ' + root.replace(/[.*+?^\${}()|[\]\\]/g, '\\$&')))
  assert.equal(readFileSync(join(root, 'onboarding.json'), 'utf8'), before)
})

test('Plan 016: the deck operations: get it ready is a task, never this kind bins and records the kind, finish ends setup', () => {
  const home = mkdtempSync(join(tmpdir(), 'hj-op-deck-'))
  made.push(home)
  const root = join(home, 'person')
  initPackAt(root, { name: 'Ada Example' })
  setPath(root, { ...W, path: 'grad' })
  answer(root, { ...W, key: 'rtw', value: 'yes' })
  answer(root, { ...W, key: 'want', value: ['analysis'] })
  const line = (app, verdict, score) => JSON.stringify({ ts: '2026-12-11T10:00:00Z', event: 'role/scored', app_id: app, campaign_id: 'x', model_revision: 1, by: 'owner', model: 'haxjobs-app', company: 'ElevenLabs', role: 'Content Operations', url: 'https://example.test/' + app, first_seen_at: '2026-12-11', verdict, score, track: 't1', profile: 'analysis', found_via: 'feed:ashby' })
  writeFileSync(join(root, 'campaign', 'timeline.jsonl'), [line('2026-12-11-a', 'APPLY', 82), line('2026-12-11-b', 'APPLY', 76), line('2026-12-11-c', 'APPLY', 71)].join('\n') + '\n')
  // the read the deck uses
  assert.deepEqual(firstThree(root).roles.map((r) => r.app_id), ['2026-12-11-a', '2026-12-11-b', '2026-12-11-c'])
  // right: a task for Hax, nothing written
  const pack = planOp(root, 'onboard_pack', { app_id: '2026-12-11-a' }, { now: NOW })
  assert.equal(pack.kind, 'task')
  assert.equal(pack.title, 'Getting it ready: ElevenLabs, Content Operations')
  assert.match(pack.prompt, /Run the pack skill/)
  assert.match(pack.prompt, /Nothing is applied for, nothing is sent/)
  assert.equal(pack.result, 'campaign/applications/2026-12-11-a/SEND.md')
  // down: binned and the kind kept
  const never = runOp(root, 'never_kind', { app_id: '2026-12-11-b' }, W)
  assert.equal(never.wrote, true)
  assert.match(never.said, /Never this kind: ElevenLabs, Content Operations/)
  assert.deepEqual(loadProfiles(root).out_of_scope.map((x) => x.covers), [['Content Operations']])
  assert.deepEqual(firstThree(root).roles.map((r) => r.app_id), ['2026-12-11-a', '2026-12-11-c'])
  // left: kept for later
  runOp(root, 'later', { app_id: '2026-12-11-c' }, W)
  assert.deepEqual(firstThree(root).roles.map((r) => r.app_id), ['2026-12-11-a'])
  // finish: the conditions hold (a line kept, three scored, the gates set), so setup ends
  const done = runOp(root, 'onboard_finish', {}, W)
  assert.equal(done.state, 'done')
  assert.equal(read(root).state, 'done')
})

test('Plan 016: answering the Hax still needs card is an op that writes one view object', () => {
  const home = mkdtempSync(join(tmpdir(), 'hj-op-needs-'))
  made.push(home)
  const root = join(home, 'person')
  initPackAt(root, { name: 'Ada Example' })
  note(root, { kind: 'unclear', about: 'experience/costa-coffee-barista', line: 'Barista, Costa Coffee, 2024 to 2026', note: 'No hours or whether it is still running.' })
  const card = needs(root, { now: NOW }).card
  assert.ok(card, 'a card today')
  const out = runOp(root, 'onboard_needs_answer', { id: card.id, value: 'It is still running: about 12 hours a week.' }, W)
  assert.equal(out.wrote, true)
  assert.equal(out.path, 'view/barista-costa-coffee-2024-to-2026-answered')
  assert.equal(out.waiting, 0)
  assert.throws(() => runOp(root, 'onboard_needs_answer', { id: 'note-9', value: 'x' }, W), /not one of the questions waiting/)
})

test('Plan 029: I sent it records the application, and a second press is refused', () => {
  const root = campaign()
  append(join(root, 'campaign', 'timeline.jsonl'), { ts: '2026-12-05T12:00:00Z', event: 'application/staged', app_id: TO_SEND, campaign_id: 'c1', model_revision: 18, by: 'agent', model: 'deepseek-flash', company: 'Acme', role: 'Analyst', url: 'https://x.test/' + TO_SEND, profile: 'analysis', cv_variant: 'analysis', claim_states_used: ['user_reported'], draft_sha: 'd', pack_sha: 'p' }, { campaignId: 'c1', packFrom: null, profiles: ['analysis'] })
  const sent = runOp(root, 'mark_sent', { app_id: TO_SEND }, W)
  assert.equal(sent.wrote, true)
  assert.equal(sent.submitted_at, '2026-12-06')
  const rows = roleStates(readTimeline(join(root, 'campaign', 'timeline.jsonl')).events, NOW)
  assert.equal(rows.find((r) => r.app_id === TO_SEND).state, 'waiting')
  assert.match(rows.find((r) => r.app_id === TO_SEND).sent_at, /2026-12-06/)
  const line = readTimeline(join(root, 'campaign', 'timeline.jsonl')).events.find((e) => e.event === 'application/submitted' && e.app_id === TO_SEND)
  assert.equal(line.by, 'owner')
  assert.equal(line.source, 'x.test')
  assert.throws(() => runOp(root, 'mark_sent', { app_id: TO_SEND }, W), /already marked sent/)
})

test('Plan 029: I sent it refuses a role with no staged pack', () => {
  const root = campaign()
  assert.throws(() => runOp(root, 'mark_sent', { app_id: TO_SEND }, W), /no staged pack/)
})

test('Plan 029: the walkthrough prepares the role, opens the form, asks for what is missing and stops before Submit', () => {
  const root = campaign()
  const plan = planOp(root, 'walk_application', { app_id: TO_SEND }, { now: NOW })
  assert.equal(plan.kind, 'task')
  assert.equal(plan.title, 'Walking through Acme, Analyst')
  assert.match(plan.prompt, /Prepare the role exactly as the prepare_role brief says/)
  assert.match(plan.prompt, /open the application URL with the browser tool that is mounted/)
  assert.match(plan.prompt, /ask .* one short question in the thread/)
  assert.match(plan.prompt, /Never solve a CAPTCHA/)
  assert.match(plan.prompt, /never click Submit/)
})

// Plan 011.5: the Gmail connection is an operation too; it names no role, and a rehearsal never opens the browser.
test('011.5: mail_connect and mail_disconnect are instant ops with no app_id, and a dry run touches nothing', async () => {
  const root = campaign()
  const plan = planOp(root, 'mail_connect', {}, { now: NOW })
  assert.equal(plan.kind, 'instant')
  assert.equal(plan.label, 'Connect your email')
  assert.equal(plan.app_id, undefined)
  assert.match(plan.says, /Connect your email/)
  assert.equal(planOp(root, 'mail_disconnect', {}, { now: NOW }).label, 'Disconnect your email')
  const dry = await runOp(root, 'mail_connect', {}, { ...W, dryRun: true })
  assert.equal(dry.dry_run, true)
  assert.equal(dry.wrote, false)
  const off = await runOp(root, 'mail_disconnect', {}, { ...W, dryRun: true })
  assert.equal(off.dry_run, true)
  assert.equal(off.wrote, false)
  assert.deepEqual(listOps().filter((o) => o.name.startsWith('mail_')).map((o) => o.name).sort(), ['mail_connect', 'mail_disconnect', 'mail_tool_permission_set'])
  const toolPlan = planOp(root, 'mail_tool_permission_set', { tool: 'mail_file', value: 'never' }, { now: NOW })
  assert.match(toolPlan.says, /File mail is off/)
  const groupPlan = planOp(root, 'mail_tool_permission_set', { group: 'write', value: 'always' }, { now: NOW })
  assert.match(groupPlan.says, /Write tools/)
  assert.equal(groupPlan.tools.length, 4)
  assert.throws(() => planOp(root, 'mail_tool_permission_set', { group: 'nope', value: 'always' }, { now: NOW }), /not a Gmail connector group/)
  const changed = runOp(root, 'mail_tool_permission_set', { tool: 'mail_file', value: 'always' }, W)
  assert.equal(changed.wrote, true)
  assert.equal(JSON.parse(readFileSync(join(root, 'campaign', 'mail', 'tool-permissions.json'), 'utf8')).tools.mail_file, 'always')
})

test('032 S4: bring_back ends a save from Later, while a held role still lifts its hold', () => {
  const root = campaign()
  runOp(root, 'later', { app_id: TO_SEND }, W)
  assert.equal(state(root, TO_SEND), 'saved')
  const back = runOp(root, 'bring_back', { app_id: TO_SEND }, W)
  assert.equal(back.wrote, true)
  assert.match(back.said, /Brought Acme, Analyst back/)
  assert.deepEqual(back.unsaved, [TO_SEND])
  assert.equal(state(root, TO_SEND), 'to_send')
  const line = readTimeline(join(root, 'campaign', 'timeline.jsonl')).events.at(-1)
  assert.equal(line.event, 'role/unsaved')
  assert.equal(line.by, 'owner')
  // the held path is unchanged
  runOp(root, 'not_for_me', { app_id: TO_SEND }, W)
  assert.equal(state(root, TO_SEND), 'held')
  const lifted = runOp(root, 'bring_back', { app_id: TO_SEND }, W)
  assert.deepEqual(lifted.lifted, [TO_SEND])
  assert.equal(state(root, TO_SEND), 'to_send')
})

test('033 S4: the app job ops: aside/restore, the get-ready brief, sent/unsent and the dispute name', () => {
  const root = campaign()
  const aside = runOp(root, 'job_aside', { app_id: TO_SEND }, W)
  assert.equal(aside.undo, 'job_restore')
  assert.match(aside.said, /Put Acme, Analyst aside/)
  assert.equal(state(root, TO_SEND), 'held')
  const back = runOp(root, 'job_restore', { app_id: TO_SEND }, W)
  assert.equal(back.undo, 'job_aside')
  assert.equal(state(root, TO_SEND), 'to_send')

  const ready = planOp(root, 'job_get_ready', { app_id: TO_SEND }, { now: NOW })
  assert.equal(ready.kind, 'task')
  assert.equal(ready.label, 'Get it ready')
  assert.match(ready.result, /SEND\.md$/)
  assert.match(ready.title, /^Getting it ready: Acme, Analyst$/)
  assert.match(ready.prompt, /tailored CV|pack/i)

  // A staged pack is needed before sent; after sent, unsent voids that line and sent can be pressed again.
  assert.throws(() => runOp(root, 'job_sent', { app_id: TO_SEND }, W), /no staged pack/)
  append(join(root, 'campaign', 'timeline.jsonl'), { ts: '2026-12-05T12:00:00Z', event: 'application/staged', app_id: TO_SEND, campaign_id: 'c1', model_revision: 18, by: 'agent', model: 'deepseek-flash', company: 'Acme', role: 'Analyst', url: 'https://x.test/' + TO_SEND, profile: 'analysis', cv_variant: 'analysis', claim_states_used: ['user_reported'], draft_sha: 'd', pack_sha: 'p' }, { campaignId: 'c1', packFrom: null, profiles: ['analysis'] })
  const sent = runOp(root, 'job_sent', { app_id: TO_SEND }, W)
  assert.equal(sent.undo, 'job_unsent')
  assert.equal(sent.submitted_at, '2026-12-06')
  assert.throws(() => runOp(root, 'job_sent', { app_id: TO_SEND }, W), /already marked sent/)
  const unsent = runOp(root, 'job_unsent', { app_id: TO_SEND }, W)
  assert.equal(unsent.undo, 'job_sent')
  const lines = readTimeline(join(root, 'campaign', 'timeline.jsonl')).events
  const correction = lines.find((e) => e.event === 'timeline/corrected' && e.app_id === TO_SEND)
  assert.equal(correction.corrects_event, 'application/submitted')
  assert.equal(correction.void, true)
  assert.equal(correction.by, 'owner')
  assert.equal(lines.filter((e) => e.event === 'application/submitted' && e.app_id === TO_SEND).length, 1, 'the record stays in the file')
  // Sent again after the undo (a later moment), and undone again.
  const W2 = { ...W, now: new Date('2026-12-06T11:00:00Z') }
  assert.equal(runOp(root, 'job_sent', { app_id: TO_SEND }, W2).undo, 'job_unsent')
  assert.equal(runOp(root, 'job_unsent', { app_id: TO_SEND }, { ...W2, now: new Date('2026-12-06T11:01:00Z') }).undo, 'job_sent')
  // A role not marked sent now cannot be unsent.
  assert.throws(() => runOp(root, 'job_unsent', { app_id: TO_SEND }, W2), /not marked sent/)
  // The dispute op has the person's caller and needs; it is tested against the assess fixture in contest-gate.test.mjs.
  const dispute = listOps().find((o) => o.name === 'check_dispute')
  assert.equal(dispute.kind, 'instant')
  assert.equal(dispute.caller, 'person')
  assert.deepEqual(dispute.needs, ['app_id', 'check', 'words'])
})

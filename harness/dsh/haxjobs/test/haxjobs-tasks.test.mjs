// Plan 017b S4: hj-tasks, the task projection. Written before the code. The events are hand-made in the shapes a
// real Hax session log has (plan, "Verified at"); no real session is copied into the repo.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { KEY, init, fold, view, schema, actionOf, itemOf, apply, name, inject } from '../hj-tasks/index.js'

let seq = 0
const ev = (type, data) => ({ type, seq: seq++, time: 1795600000000 + seq * 1000, data })

const EVENTS = [
  ev('turn/start', { turn: 1 }),
  ev('user/message', { content: [{ type: 'text', text: 'Work on 2026-11-20-ocs-cleaning-operative-se-london-69155. hj next says: "reply: an interview". List your steps with todo_write before you start.' }], role: 'user' }),
  ev('session/title', { title: 'Prepare the OCS interview' }),
  ev('tool/call', { callId: 'c0', name: 'run_code', arguments: '{"code":"..."}' }),
  ev('tool/ptc-dispatch-start', { rootCallId: 'c0', subCallId: 'c0:ptc:1', name: 'read', arguments: { file_path: 'state/handoff.json' } }),
  ev('tool/ptc-dispatch', { rootCallId: 'c0', subCallId: 'c0:ptc:1', name: 'read', arguments: { file_path: 'state/handoff.json' }, isError: false }),
  ev('tool/call', { callId: 'c1', name: 'todo_write', arguments: JSON.stringify({ todos: [] }) }),
  ev('todo/write', { todos: [
    { content: 'Read the interview mail', status: 'in_progress' },
    { content: 'Draft the answers', status: 'pending' },
    { content: 'Write the prep note', status: 'pending' },
  ] }),
  ev('tool/ptc-dispatch-start', { rootCallId: 'c2', subCallId: 'c2:ptc:1', name: 'model_get', arguments: { path: 'person/right-to-work.public_wording' } }),
  ev('tool/ptc-dispatch-start', { rootCallId: 'c2', subCallId: 'c2:ptc:2', name: 'bash', arguments: { command: 'node hj/bin/hj.mjs mail review --json' } }),
  ev('tool/ptc-dispatch', { rootCallId: 'c2', subCallId: 'c2:ptc:2', name: 'bash', arguments: {}, isError: true }),
  ev('todo/write', { todos: [
    { content: 'Read the interview mail', status: 'completed' },
    { content: 'Draft the answers', status: 'in_progress' },
    { content: 'Write the prep note', status: 'pending' },
  ] }),
  ev('tool/call', { callId: 'c3', name: 'mcp__hj__lint', arguments: '{"files":["campaign/applications/x/answers.md"]}' }),
  ev('tool/result', { message: { toolCallId: 'c3', isError: false } }),
  ev('turn/end', { turn: 1, reason: { kind: 'completed' } }),
]

const run = (events) => events.reduce((s, e) => fold(s, e), init({ id: 'session-x', cwd: '/sb/ws' }, 0))

test('the plugin names itself and needs only the projection registry', () => {
  assert.equal(name, 'hj-tasks')
  assert.deepEqual(inject, ['sessionProjections'])
  assert.equal(KEY, 'haxjobs.task')
})

test('the task: its title, its item, and whether it runs', () => {
  const s = run(EVENTS)
  assert.equal(s.title, 'Prepare the OCS interview')
  assert.equal(s.item, '2026-11-20-ocs-cleaning-operative-se-london-69155')
  assert.equal(s.running, false)
  assert.deepEqual(s.ended, { reason: 'completed' })
  const mid = run(EVENTS.slice(0, 8))
  assert.equal(mid.running, true)
  assert.equal(mid.ended, null)
  assert.equal(s.turn, 1, 'the turn the steps belong to')
  assert.equal(mid.turn, 1)
})

test('the steps are the latest to-do list, in order, with their state', () => {
  const s = run(EVENTS)
  assert.deepEqual(s.steps.map((x) => [x.text, x.status]), [
    ['Read the interview mail', 'completed'],
    ['Draft the answers', 'in_progress'],
    ['Write the prep note', 'pending'],
  ])
})

test('actions sit under the step in progress when they ran, and keep their place when the list is rewritten', () => {
  const s = run(EVENTS)
  assert.deepEqual(s.before.actions.map((a) => [a.verb, a.target]), [['read', 'state/handoff.json']], 'before any list')
  const first = s.steps[0].actions
  assert.deepEqual(first.map((a) => a.verb), ['model', 'run'])
  assert.equal(first[0].source, 'person/right-to-work.public_wording')
  assert.equal(first[1].failed, true, 'a failed command is marked')
  assert.deepEqual(s.steps[1].actions.map((a) => [a.verb, a.failed ?? false]), [['lint', false]])
  assert.deepEqual(s.steps[2].actions, [])
})

test('run_code and todo_write are not shown as actions themselves', () => {
  const all = (s) => [...s.before.actions, ...s.steps.flatMap((x) => x.actions)].map((a) => a.verb)
  const s = run(EVENTS)
  assert.ok(!all(s).includes('run_code'))
  assert.ok(!all(s).includes('todo_write'))
})

test('an event that changes nothing returns the same state, so the view is not sent again', () => {
  const s = run(EVENTS)
  for (const e of [ev('step/start', { turn: 2, step: 1 }), ev('request/header', {}), ev('assistant/message', {}), ev('tool/result', { message: { toolCallId: 'unknown' } })]) {
    assert.equal(fold(s, e), s, e.type)
  }
  assert.equal(view(s), view(s))
})

test('a step keeps at most 40 actions, and counts the rest', () => {
  const many = [ev('todo/write', { todos: [{ content: 'Sweep', status: 'in_progress' }] })]
  for (let i = 0; i < 55; i++) many.push(ev('tool/ptc-dispatch-start', { subCallId: `s${i}`, name: 'read', arguments: { file_path: `f${i}` } }))
  const s = run(many)
  assert.equal(s.steps[0].actions.length, 40)
  assert.equal(s.steps[0].more, 15)
  assert.equal(s.steps[0].actions.at(-1).target, 'f54', 'the newest are kept')
})

test('actionOf: the verb table and the target', () => {
  assert.deepEqual(actionOf('Read', { file_path: 'a.md' }, 'x'), { id: 'x', verb: 'read', target: 'a.md' })
  assert.equal(actionOf('bash', { command: 'ls -la' }, 'x').verb, 'run')
  assert.equal(actionOf('mcp__hj__model_find', { theme: 'agents' }, 'x').verb, 'model')
  assert.equal(actionOf('hj_timeline_status', {}, 'x').verb, 'timeline')
  assert.equal(actionOf('web_search', { query: 'Flo data team' }, 'x').verb, 'research')
  assert.equal(actionOf('subagent', { prompt: 'read the posting' }, 'x').verb, 'agent')
  assert.equal(actionOf('ask_user', { question: 'which time?' }, 'x').verb, 'ask')
  assert.equal(actionOf('grep', { pattern: 'Mitie' }, 'x').verb, 'search')
  assert.equal(actionOf('edit', { file_path: 'a.md' }, 'x').verb, 'edit')
  assert.equal(actionOf('something_else', {}, 'x').verb, 'something_else')
  assert.equal(actionOf('run_code', {}, 'x'), null)
  assert.equal(actionOf('todo_write', {}, 'x'), null)
  assert.equal(actionOf('update_plan', { items: [] }, 'x'), null)
  assert.equal(actionOf('wrap_up', { recap: 'x' }, 'x'), null)
  assert.ok(actionOf('bash', { command: 'x'.repeat(300) }, 'x').target.length <= 81)
})

test('itemOf: an app_id, or a contact named the way Ask Hax names one', () => {
  assert.equal(itemOf('Work on 2026-11-24-acme-data-analyst. hj next says'), '2026-11-24-acme-data-analyst')
  assert.equal(itemOf('Work on the contact jane-doe (Jane Doe, Acme), at stage messaged.'), 'contact:jane-doe')
  assert.equal(itemOf('find someone at Lendable'), null)
})

test('the schema accepts the state and refuses what is not one', () => {
  const s = run(EVENTS)
  assert.equal(schema.parse(s), s)
  assert.throws(() => schema.parse({ steps: 'no' }))
  assert.throws(() => schema.parse(null))
})

test('apply registers the task and the receipt with the registry, each with a wire view', async () => {
  const got = []
  await apply({ sessionProjections: { register: async (def) => { got.push(def); return { dispose: async () => {} } } } })
  assert.equal(got.length, 2)
  assert.equal(got[1].key, 'haxjobs.receipt')
  assert.equal(typeof got[1].wire.view, 'function')
  assert.equal(got[0].key, 'haxjobs.task')
  assert.equal(got[0].stateVersion, 1)
  assert.equal(typeof got[0].wire.view, 'function')
  assert.equal(got[0].wire.viewSchema, schema)
  assert.equal(got[0].wire.summary, true, 'Plan 032 H1: the task projection rides the session summary for At work')
})

test('the patch mounts it', () => {
  const patch = readFileSync(join(import.meta.dirname, '..', 'cordis.patch.yml'), 'utf8')
  assert.match(patch, /- id: hj-tasks\n\s+name: file:\/\/.*\/harness\/dsh\/haxjobs\/hj-tasks\/index\.js/)
})

// ---- Plan 017j S4: the receipt ----
import { receiptInit, receiptFold, receiptView, writeOf, RECEIPT_KEY } from '../hj-tasks/index.js'

test('017j: a receipt keeps each turn\'s successful hj writes, direct or from run_code, and nothing else', () => {
  const ev = (type, data) => ({ type, data })
  let s = receiptInit()
  const steps = [
    ev('turn/start', { turn: 1 }),
    ev('tool/call', { callId: 'a', name: 'mcp__hj__timeline_add', arguments: JSON.stringify({ app_id: '2026-12-01-kroo-x', event: 'application/submitted', submitted_time: 'x' }) }),
    ev('tool/result', { message: { toolCallId: 'a', isError: false } }),
    ev('tool/call', { callId: 'b', name: 'mcp__hj__timeline_status', arguments: '{}' }),
    ev('tool/result', { message: { toolCallId: 'b', isError: false } }),
    ev('tool/ptc-dispatch-start', { subCallId: 'c', name: 'mcp__hj__hold_set', arguments: { app_id: '2026-12-01-acme-y', reason: 'owner said so' } }),
    ev('tool/ptc-dispatch', { subCallId: 'c', isError: true }),
    ev('tool/ptc-dispatch-start', { subCallId: 'd', name: 'mcp__hj__model_set', arguments: { path: 'preference/location', set: { home: 'x' } } }),
    ev('tool/ptc-dispatch', { subCallId: 'd', isError: false }),
    ev('tool/call', { callId: 'e', name: 'mcp__hj__pack', arguments: { app_id: '2026-12-01-z', dry_run: true } }),
    ev('tool/result', { message: { toolCallId: 'e', isError: false } }),
    ev('turn/start', { turn: 2 }),
    ev('tool/call', { callId: 'f', name: 'bash', arguments: { command: 'node hj/bin/hj.mjs timeline add' } }),
    ev('tool/result', { message: { toolCallId: 'f', isError: false } }),
  ]
  for (const e of steps) s = receiptFold(s, e)
  const v = receiptView(s)
  assert.deepEqual(Object.keys(v.turns), ['1'])
  assert.deepEqual(v.turns['1'].map((w) => w.tool), ['timeline_add', 'model_set'])
  assert.deepEqual(v.turns['1'][0].args, { app_id: '2026-12-01-kroo-x', event: 'application/submitted' })
  assert.deepEqual(v.turns['1'][1].args, { path: 'preference/location', fields: ['home'] })
  assert.equal(receiptView(s), v, 'the same view object while nothing changed')
  assert.equal(receiptFold(s, ev('assistant/message', {})), s, 'an unrelated event changes nothing')
  assert.equal(RECEIPT_KEY, 'haxjobs.receipt')
  assert.equal(writeOf('mcp__other__timeline_add', {}), null, 'only the hj server')
  assert.equal(writeOf('mcp__hj__handoff', { doing: 'x' }), null, 'bookkeeping handoff is not a search change')
  assert.equal(writeOf('mcp__hj__log_entry', { title: 'x' }), null, 'the work log is not a search change')
})

// 017k: Hax's op_run is a write in the receipt when the op is instant; a task op writes nothing itself.
test('017k: an instant op_run is a receipt write, a task one is not, and the task list matches hj', async () => {
  const { TASK_OPS, writeOf } = await import('../hj-tasks/index.js')
  const { listOps } = await import('../../../../hj/lib/ops.mjs')
  assert.deepEqual([...TASK_OPS].sort(), listOps().filter((o) => o.kind === 'task').map((o) => o.name).sort())
  assert.deepEqual(writeOf('mcp__hj__op_run', JSON.stringify({ name: 'not_for_me', app_id: '2026-12-05-acme-analyst' })), { tool: 'op_run', args: { name: 'not_for_me', app_id: '2026-12-05-acme-analyst' } })
  assert.equal(writeOf('mcp__hj__op_run', { name: 'prepare_interview', app_id: '2026-12-05-acme-analyst' }), null)
})

// 032 H2: For you updates and a staged pack now show in the receipt with the few arguments that name them.
test('032 H2: foryou_tell and pack_commit are receipt writes, and a rehearsal still writes nothing', () => {
  assert.deepEqual(writeOf('mcp__hj__foryou_tell', { text: 'Referees needed by tonight', app_id: '2026-12-08-acme-analyst', place: 'job' }), {
    tool: 'foryou_tell',
    args: { app_id: '2026-12-08-acme-analyst', place: 'job', text: 'Referees needed by tonight' },
  })
  assert.equal(writeOf('mcp__hj__foryou_tell', { text: 'Referees needed', app_id: '2026-12-08-acme-analyst', dry_run: true }), null, 'a rehearsal writes nothing')
  const clipped = writeOf('mcp__hj__foryou_tell', { text: 'x'.repeat(200), app_id: '2026-12-08-acme-analyst', place: 'p'.repeat(140), dry_run: false })
  assert.equal(clipped.args.text.length, 120, 'ARG_LEN clips long text')
  assert.equal(clipped.args.place.length, 120, 'ARG_LEN clips long place')
  assert.deepEqual(writeOf('mcp__hj__pack_commit', { app_id: '2026-12-08-acme-analyst', model: 'deepseek-flash' }), {
    tool: 'pack_commit',
    args: { app_id: '2026-12-08-acme-analyst' },
  })
  assert.equal(writeOf('mcp__hj__pack_commit', { app_id: '2026-12-08-acme-analyst', dry_run: true }), null, 'a rehearsal writes nothing')
})

test('038 S1: bridge browser actions from site_fill appear under the current step and carry failure', () => {
  const s = [
    ev('todo/write', { todos: [{ content: 'Fill the form', status: 'in_progress' }] }),
    ev('haxjobs/browser-action', { id: 'b1', name: 'mcp__browser__take_snapshot', arguments: { pageId: 101 }, isError: false }),
    ev('haxjobs/browser-action', { id: 'b2', name: 'mcp__browser__fill', arguments: { pageId: 101, uid: '1_2' }, isError: false }),
    ev('haxjobs/browser-action', { id: 'b3', name: 'mcp__browser__upload_file', arguments: { pageId: 101, uid: '1_5' }, isError: true }),
  ]
  const state = run(s)
  assert.equal(state.steps.length, 1)
  assert.deepEqual(state.steps[0].actions.map((a) => [a.verb, a.failed === true]), [['take_snapshot', false], ['fill', false], ['upload_file', true]])
})

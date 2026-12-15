// Plan 033: Hax's turn plan (update_plan), its close (wrap_up), and the haxjobs.plan projection. The tests use the
// event shapes a real Hax session has (tool/call with JSON arguments, todo/write, turn/start, turn/end); no real
// session is copied into the repo.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  KEY,
  apply,
  bareName,
  foldPlan,
  initPlan,
  inject,
  name,
  schema,
  updatePlanTool,
  wrapUpTool,
} from '../hj-turn/index.js'
import {
  applyPlanCall,
  applyWrapCall,
  countsOf,
  currentStep,
  foldPlan as foldPure,
  normalizeClose,
  normalizeSteps,
  parseArgs,
} from '../hj-turn/plan.mjs'

const HERE = import.meta.dirname
let seq = 0
const ev = (type, data, time = 1795600000000 + seq * 1000) => ({ type, seq: seq++, time, data })

class FakeSession {
  constructor(events = []) { this.events = events; this.appends = [] }
  readEvents() { return this.events }
  async append(type, data) {
    this.appends.push({ type, data })
    const event = { type, seq: seq++, time: 1795600000000 + seq * 1000, data }
    this.events.push(event)
    return event
  }
}

const execOf = (session) => ({ agent: { session } })
const runFold = (events, start = initPlan()) => events.reduce((state, event) => foldPlan(state, event), start)

const PLAN = [
  { content: 'Read the role record', status: 'in_progress' },
  { content: 'Check the place gate', status: 'pending' },
  { content: 'Draft the note', status: 'pending' },
]

test('the tool parameter and output schemas use only the single types DSH accepts', () => {
  const walk = (node, path = '') => {
    if (!node || typeof node !== 'object') return
    if (Array.isArray(node.type)) assert.fail(`${path || 'schema'} uses a type array`)
    if (node.type !== undefined) assert.equal(typeof node.type, 'string', `${path || 'schema'} type must be a string`)
    for (const [key, value] of Object.entries(node)) walk(value, `${path}.${key}`)
  }
  for (const tool of [updatePlanTool(), wrapUpTool()]) {
    walk(tool.parameters, `${tool.name}.parameters`)
    walk(tool.output?.schema, `${tool.name}.output.schema`)
  }
})

test('the plugin names itself, needs the tool and projection registries, and exports its key', () => {
  assert.equal(name, 'hj-turn')
  assert.deepEqual(inject, ['tools', 'sessionProjections'])
  assert.equal(KEY, 'haxjobs.plan')
})

test('apply registers the haxjobs.plan projection and both tools', async () => {
  const tools = []
  let registered = null
  const ctx = {
    sessionProjections: { register: async (def) => { registered = def } },
    tools: { register: (tool) => { tools.push(tool); return () => {} } },
    effect: (fn) => fn(),
  }
  await apply(ctx)
  assert.equal(registered.key, 'haxjobs.plan')
  assert.equal(registered.stateVersion, 1)
  assert.equal(registered.wire.summary, false)
  assert.deepEqual(tools.map((t) => t.name).sort(), ['update_plan', 'wrap_up'])
  assert.deepEqual(registered.init(), initPlan())
})

test('the whole plan goes first: scope, short steps, first in progress, rest pending', () => {
  const next = applyPlanCall(initPlan(), { items: PLAN, scope: 'first_task' }, { at: 111 })
  assert.equal(next.scope, 'first_task')
  assert.deepEqual(next.steps, PLAN)
  assert.equal(next.close, null)
  assert.equal(next.planTurn, 0)
  assert.equal(next.planAt, 111)
  assert.deepEqual(countsOf(next.steps), { pending: 2, inProgress: 1, completed: 0, total: 3 })
  assert.equal(currentStep(next.steps)?.content, 'Read the role record')
  // Pending steps given first: the list starts on its first pending step rather than looking stalled.
  const noActive = applyPlanCall(initPlan(), { items: [{ content: 'One', status: 'pending' }, { content: 'Two', status: 'pending' }], scope: 'continuation' })
  assert.equal(noActive.steps[0].status, 'in_progress')
  assert.equal(noActive.steps[1].status, 'pending')
})

test('scope and step validation: a full list needs a scope, unique steps, and at most one in progress', () => {
  assert.throws(() => applyPlanCall(initPlan(), { items: PLAN }), /scope is required/)
  assert.throws(() => applyPlanCall(initPlan(), { items: PLAN, scope: 'new' }), /scope is required/)
  assert.throws(() => applyPlanCall(initPlan(), { items: [], scope: 'first_task' }), /at least one step/)
  assert.throws(() => applyPlanCall(initPlan(), { items: [{ content: ' ', status: 'pending' }], scope: 'first_task' }), /non-empty/)
  assert.throws(() => applyPlanCall(initPlan(), { items: [{ content: 'One', status: 'pending' }, { content: 'One', status: 'pending' }], scope: 'first_task' }), /duplicates/)
  assert.throws(() => applyPlanCall(initPlan(), { items: [{ content: 'A', status: 'in_progress' }, { content: 'B', status: 'in_progress' }], scope: 'first_task' }), /at most one step/)
  assert.throws(() => applyPlanCall(initPlan(), { items: [{ content: 'A', status: 'doing' }], scope: 'first_task' }), /status must be/)
  assert.throws(() => applyPlanCall(initPlan(), { items: PLAN, scope: 'first_task', advance: true }), /either the whole list/)
  assert.throws(() => applyPlanCall(initPlan(), { items: [{ content: 'A', status: 'pending', extra: 1 }], scope: 'first_task' }), /unknown field/)
  assert.throws(() => applyPlanCall(initPlan(), { advance: true }), /whole plan/)
})

test('advance ticks the current step and starts the next; the last advance completes the list', () => {
  const one = applyPlanCall(initPlan(), { items: PLAN, scope: 'first_task' })
  const two = applyPlanCall(one, { advance: true })
  assert.deepEqual(two.steps.map((s) => s.status), ['completed', 'in_progress', 'pending'])
  assert.equal(currentStep(two.steps)?.content, 'Check the place gate')
  const three = applyPlanCall(two, { advance: true })
  assert.deepEqual(three.steps.map((s) => s.status), ['completed', 'completed', 'in_progress'])
  const four = applyPlanCall(three, { advance: true })
  assert.deepEqual(four.steps.map((s) => s.status), ['completed', 'completed', 'completed'])
  assert.equal(currentStep(four.steps), null)
  assert.equal(four.scope, 'first_task', 'the scope stays with the plan')
  const again = applyPlanCall(four, { advance: true })
  assert.deepEqual(again.steps.map((s) => s.status), ['completed', 'completed', 'completed'])
})

test('done and start handle out-of-order steps by number and keep one step in progress', () => {
  const one = applyPlanCall(initPlan(), { items: PLAN, scope: 'continuation' })
  const two = applyPlanCall(one, { done: [1, 2], start: 3 })
  assert.deepEqual(two.steps.map((s) => s.status), ['completed', 'completed', 'in_progress'])
  assert.throws(() => applyPlanCall(one, { done: [9] }), /1 to 3/)
  assert.throws(() => applyPlanCall(one, { done: [1], start: 1 }), /cannot also be in done/)
  assert.throws(() => applyPlanCall(applyPlanCall(one, { advance: true }), { start: 1 }), /start must be a step that is not already completed/)
  const three = applyPlanCall(one, { done: [1] })
  assert.deepEqual(three.steps.map((s) => s.status), ['completed', 'in_progress', 'pending'], 'the current step starts the next pending one')
})

test('a changed plan sends the whole list again and replaces the old one, keeping the scope it names', () => {
  const one = applyPlanCall(initPlan(), { items: PLAN, scope: 'first_task' })
  const changed = applyPlanCall(one, { items: [{ content: 'Call the agency', status: 'in_progress' }, { content: 'Log the call', status: 'pending' }], scope: 'new_task' })
  assert.equal(changed.scope, 'new_task')
  assert.deepEqual(changed.steps.map((s) => s.content), ['Call the agency', 'Log the call'])
  assert.equal(changed.close, null)
})

test('wrap_up: recap, one question with one or two buttons, ticks the list off, keeps the first button recommended', () => {
  const one = applyPlanCall(initPlan(), { items: PLAN, scope: 'first_task' })
  const closed = applyWrapCall(one, {
    recap: 'I checked the place gate and drafted the note. Nothing is sent; the pack needs your yes.',
    question: 'Shall I send this pack to the employer?',
    options: [
      { label: 'Yes, send it', reply: 'Yes, send it.' },
      { label: 'Not this one', reply: 'Not this one, put it aside.' },
    ],
  }, { at: 999 })
  assert.deepEqual(closed.steps.map((s) => s.status), ['completed', 'completed', 'completed'])
  assert.equal(closed.close.recap, 'I checked the place gate and drafted the note. Nothing is sent; the pack needs your yes.')
  assert.equal(closed.close.question, 'Shall I send this pack to the employer?')
  assert.deepEqual(closed.close.options.map((o) => o.label), ['Yes, send it', 'Not this one'])
  assert.equal(closed.close.at, 999)
  assert.equal(closed.close.turn, 0)
})

test('wrap_up with nothing waiting sends the recap only; a question needs options and options need a question', () => {
  const closed = applyWrapCall(initPlan(), { recap: 'I checked the role and it does not fit the place gate. The timeline has the reason.' })
  assert.equal(closed.close.question, null)
  assert.deepEqual(closed.close.options, [])
  assert.throws(() => applyWrapCall(initPlan(), { recap: 'x', question: 'Which?' }), /one or two options/)
  assert.throws(() => applyWrapCall(initPlan(), { recap: 'x', options: [{ label: 'Yes', reply: 'Yes' }] }), /need a question/)
  assert.throws(() => applyWrapCall(initPlan(), { recap: 'x', question: 'Which?', options: [{ label: 'A', reply: 'A' }, { label: 'B', reply: 'B' }, { label: 'C', reply: 'C' }] }), /one or two buttons/)
  assert.throws(() => applyWrapCall(initPlan(), { recap: '' }), /recap is required/)
  assert.throws(() => applyWrapCall(initPlan(), { recap: 'x', question: 'Which?', options: [{ label: 'Yes' }] }), /reply must be/)
  assert.throws(() => applyWrapCall(initPlan(), { recap: 'x', question: 'Which?', options: [{ label: 'Yes', reply: 'Yes', op: {} }] }), /unknown field/)
})

test('normalizeSteps and normalizeClose keep the shapes the schema promises', () => {
  assert.deepEqual(normalizeSteps([{ content: '  One  ', status: 'completed' }]), [{ content: 'One', status: 'completed' }])
  assert.deepEqual(normalizeClose({ recap: '  Done.  ' }), { recap: 'Done.', question: null, options: [] })
  assert.deepEqual(parseArgs('{"advance":true}'), { advance: true })
  assert.deepEqual(parseArgs('not json'), {})
  assert.equal(bareName('mcp__hax__update_plan'), 'update_plan')
})

test('update_plan tool appends the todo/write event and returns the plan; no custom event is written', async () => {
  const session = new FakeSession()
  const tool = updatePlanTool()
  const out = await tool.execute({ items: PLAN, scope: 'first_task' }, execOf(session))
  assert.equal(out.ok, true)
  assert.equal(out.scope, 'first_task')
  assert.deepEqual(out.steps, PLAN)
  assert.deepEqual(out.counts, { pending: 2, inProgress: 1, completed: 0, total: 3 })
  assert.equal(out.current, 'Read the role record')
  assert.equal(session.appends.length, 1)
  assert.equal(session.appends[0].type, 'todo/write')
  assert.deepEqual(session.appends[0].data, { todos: PLAN })
  assert.deepEqual(session.events.map((e) => e.type), ['todo/write'])
})

test('the plan advances from the session log and wrap_up ticks the list off and appends only todo/write', async () => {
  const session = new FakeSession()
  const plan = updatePlanTool()
  const close = wrapUpTool()
  await plan.execute({ items: PLAN, scope: 'first_task' }, execOf(session))
  await plan.execute({ advance: true }, execOf(session))
  const wrapped = await close.execute({
    recap: 'I checked the role and drafted the note. The pack waits for your yes.',
    question: 'Send this pack?',
    options: [{ label: 'Yes, send it', reply: 'Yes, send it.' }, { label: 'Not this one', reply: 'Not this one.' }],
  }, execOf(session))
  assert.equal(wrapped.ok, true)
  assert.equal(wrapped.question, 'Send this pack?')
  assert.deepEqual(wrapped.steps.map((s) => s.status), ['completed', 'completed', 'completed'])
  assert.deepEqual(session.appends.map((a) => a.type), ['todo/write', 'todo/write', 'todo/write'])
  assert.deepEqual(session.appends.at(-1).data.todos.map((s) => s.status), ['completed', 'completed', 'completed'])
})

test('the tool sees its own in-flight call in the log and still advances once, not twice', async () => {
  // DSH logs tool/ptc-dispatch-start (or tool/call) before execute; the current call must not be folded twice.
  const session = new FakeSession()
  const plan = updatePlanTool()
  await plan.execute({ items: PLAN, scope: 'first_task' }, execOf(session))
  // PTC dispatch start for the advance call is already in the session when execute runs.
  const call = { type: 'tool/ptc-dispatch-start', seq: 50, time: 1795600050000, data: { rootCallId: 'r', subCallId: 'r:ptc:2', name: 'update_plan', arguments: { advance: true } } }
  session.events.push(call)
  const out = await plan.execute({ advance: true }, { agent: { session }, callId: 'r:ptc:2' })
  assert.deepEqual(out.steps.map((s) => s.status), ['completed', 'in_progress', 'pending'], 'one step advanced, not two')
  assert.equal(out.current, 'Check the place gate')
})

test('the tools refuse a call without an owning session, and wrap_up without steps writes no empty list', async () => {
  await assert.rejects(() => updatePlanTool().execute({ items: PLAN, scope: 'first_task' }, {}), /owning agent session/)
  const session = new FakeSession()
  const out = await wrapUpTool().execute({ recap: 'Answered the question from the record.' }, execOf(session))
  assert.equal(out.ok, true)
  assert.deepEqual(session.appends, [])
})

test('the projection folds update_plan, advance and wrap_up from the built-in tool calls, with the close under the reply', () => {
  const events = [
    ev('turn/start', { turn: 1 }),
    ev('tool/call', { callId: 'c1', name: 'update_plan', arguments: JSON.stringify({ items: PLAN, scope: 'first_task' }) }),
    ev('todo/write', { todos: PLAN }),
    ev('tool/call', { callId: 'c2', name: 'update_plan', arguments: JSON.stringify({ advance: true }) }),
    ev('todo/write', { todos: [{ ...PLAN[0], status: 'completed' }, { ...PLAN[1], status: 'in_progress' }, PLAN[2]] }),
    ev('tool/call', { callId: 'c3', name: 'wrap_up', arguments: JSON.stringify({ recap: 'Checked and drafted. One thing waits.', question: 'Send it?', options: [{ label: 'Send', reply: 'Send it.' }] }) }),
    ev('todo/write', { todos: PLAN.map((s) => ({ ...s, status: 'completed' })) }),
    ev('turn/end', { turn: 1, reason: { kind: 'completed' } }),
  ]
  const s = runFold(events)
  assert.equal(s.turn, 1)
  assert.equal(s.running, false)
  assert.equal(s.scope, 'first_task')
  assert.deepEqual(s.steps.map((x) => x.status), ['completed', 'completed', 'completed'])
  assert.equal(s.close.recap, 'Checked and drafted. One thing waits.')
  assert.equal(s.close.question, 'Send it?')
  assert.deepEqual(s.close.options, [{ label: 'Send', reply: 'Send it.' }])
  // Mid-turn, after advance and before wrap_up: the list is current and there is no close yet.
  const mid = runFold(events.slice(0, 5))
  assert.equal(mid.running, true)
  assert.deepEqual(mid.steps.map((x) => x.status), ['completed', 'in_progress', 'pending'])
  assert.equal(mid.close, null)
})

test('a new turn clears the plan and close; a close with no question stays a recap status', () => {
  const events = [
    ev('turn/start', { turn: 1 }),
    ev('tool/call', { callId: 'c1', name: 'update_plan', arguments: JSON.stringify({ items: PLAN, scope: 'first_task' }) }),
    ev('tool/call', { callId: 'c2', name: 'wrap_up', arguments: JSON.stringify({ recap: 'Read only; nothing changed.' }) }),
    ev('turn/end', { turn: 1, reason: { kind: 'completed' } }),
    ev('turn/start', { turn: 2 }),
  ]
  const s = runFold(events)
  assert.deepEqual(s.steps, [])
  assert.equal(s.close, null)
  assert.equal(s.scope, null)
  assert.equal(s.running, true)
  const ended = runFold(events.slice(0, 3))
  assert.deepEqual(ended.close, { recap: 'Read only; nothing changed.', question: null, options: [], at: events[2].time, turn: 1 })
  assert.deepEqual(ended.steps.map((x) => x.status), ['completed', 'completed', 'completed'])
})

test('the projection also folds legacy todo_write lists and ptc-dispatched plan calls', () => {
  const legacy = [
    ev('turn/start', { turn: 1 }),
    ev('tool/call', { callId: 'r', name: 'run_code', arguments: '{}' }),
    ev('tool/ptc-dispatch-start', { rootCallId: 'r', subCallId: 'r:1', name: 'update_plan', arguments: { items: PLAN, scope: 'continuation' } }),
    ev('todo/write', { todos: PLAN }),
    ev('tool/ptc-dispatch-start', { rootCallId: 'r', subCallId: 'r:2', name: 'wrap_up', arguments: { recap: 'Done via run_code.', options: [] } }),
    ev('tool/ptc-dispatch', { rootCallId: 'r', subCallId: 'r:1', name: 'update_plan', isError: false }),
  ]
  const s = runFold(legacy)
  assert.equal(s.scope, 'continuation')
  assert.equal(s.close.recap, 'Done via run_code.')
  assert.equal(s.close.question, null)
  const todo = runFold([
    ev('turn/start', { turn: 1 }),
    ev('tool/call', { callId: 't', name: 'todo_write', arguments: JSON.stringify({ todos: PLAN }) }),
    ev('todo/write', { todos: PLAN }),
  ])
  assert.equal(todo.scope, null)
  assert.deepEqual(todo.steps, PLAN)
})

test('malformed plan calls are ignored by the projection, and unrelated events keep the same state reference', () => {
  const base = runFold([ev('turn/start', { turn: 1 }), ev('tool/call', { name: 'update_plan', arguments: JSON.stringify({ items: PLAN, scope: 'first_task' }) })])
  const bad = foldPlan(base, ev('tool/call', { name: 'update_plan', arguments: JSON.stringify({ advance: true, items: [] }) }))
  assert.equal(bad, base)
  const untouched = [ev('step/start', { turn: 1 }), ev('assistant/message', {}), ev('tool/call', { name: 'bash', arguments: '{}' })]
  for (const event of untouched) assert.equal(foldPlan(base, event), base, event.type)
  assert.equal(foldPure(base, ev('turn/end', { turn: 1, reason: { kind: 'completed' } })).running, false)
})

test('the schema accepts a plan state and refuses what is not one', () => {
  const s = runFold([ev('turn/start', { turn: 1 })])
  assert.equal(schema.parse(s), s)
  assert.throws(() => schema.parse({ steps: 'no' }))
  assert.throws(() => schema.parse(null))
})

test('the Hax persona teaches update_plan and wrap_up, and todo reminders stay on', () => {
  const patch = readFileSync(join(HERE, '..', '..', 'hax', 'cordis.patch.yml'), 'utf8')
  const persona = readFileSync(join(HERE, '..', '..', 'hax', 'persona.md'), 'utf8')
  assert.match(persona, /update_plan/)
  assert.match(persona, /wrap_up/)
  assert.match(persona, /first_task/)
  assert.match(persona, /continuation/)
  assert.match(persona, /new_task/)
  assert.match(persona, /recommendation/)
  assert.match(persona, /before your final message/)
  assert.match(patch, /reminder:\n\s+enabled: true/)
  assert.equal(persona.includes('\u2014'), false, 'no em dashes in the persona')
})

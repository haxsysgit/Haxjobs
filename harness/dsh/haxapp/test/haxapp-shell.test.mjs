// Plan 017a S5 and 017b: haxapp-shell, the front door and, from 017b S1, the window's left column. Written before the
// code. The client is a classic ModuleLoader module, so it is loaded here in a VM with a stand-in loader and a stand-in
// React; the shaping helpers it returns are tested as plain functions, and apply() is run against a recording ctx.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import vm from 'node:vm'

const DIR = join(import.meta.dirname, '..', 'haxapp-shell')
const SRC = readFileSync(join(DIR, 'client.js'), 'utf8')
// Objects made inside the VM have the VM's own prototypes, so compare them as plain data.
const plain = (v) => JSON.parse(JSON.stringify(v))

function loadClient(extra = {}) {
  let mod
  const window = { __ModuleLoader__: { load: (m) => { mod = m } }, ...extra }
  const React = { createElement: (...a) => a, useState: (v) => [v, () => {}], useEffect: () => {}, useRef: (v) => ({ current: v }), useMemo: (f) => f(), useCallback: (f) => f, Fragment: 'F' }
  vm.runInNewContext(SRC, { window, globalThis: window, setTimeout, clearTimeout, console })
  assert.equal(mod.id, '@local/dsh-haxapp-shell')
  return mod.factory((name) => { assert.equal(name, 'react'); return React })
}

/** A ctx that records what apply registers. */
function recordingCtx() {
  const calls = { register: [], locale: [], select: [], toggles: 0 }
  const ctx = {
    effect: (fn) => fn(),
    get: () => undefined,
    slots: {
      inject: (_name, fn) => { const r = fn(); if (r && typeof r.next === 'function') for (const _ of r); return () => {} },
      register: (opts, comp) => { calls.register.push({ opts, comp }); return () => {} },
      entriesOfSlot: () => [],
      subscribe: () => () => {},
    },
    locale: { register: (ns, dicts) => { calls.locale.push({ ns, dicts }); return () => {} }, subscribe: () => () => {} },
    layout: { selectPanel: (id) => calls.select.push(id), toggleSidebar: () => { calls.toggles++ } },
  }
  return { ctx, calls }
}

const HELD = [
  { match: '2026-11-23-mitie-', why: 'Mitie batch, on hold (owner, 2026-11-23)' },
  { match: '2026-11-23-trainline-', why: 'Trainline, on hold (owner, 2026-11-23)' },
]
const NEXT = {
  steps: [
    { app_id: '2026-11-23-mitie-cleaning-and-waste-operative-106910', state: 'replied', due: '2026-11-26T12:00', step: 'reply: hiring_manager, by 2026-11-26T12:00. Prepare it' },
    { app_id: '2026-11-20-ocs-cleaning-operative-se-london-69155', state: 'replied', due: null, step: 'reply: an interview. Prepare it' },
    { app_id: '2026-11-23-mitie-cleaner-107157', state: 'to_send', due: '2026-11-26T00:00:00Z', step: 'APPLY: draft and pack it' },
    { app_id: '2026-11-23-trainline-machine-learning-engineer', state: 'to_send', due: null, step: 'APPLY: draft and pack it' },
    { app_id: '2026-11-24-acme-data-analyst', state: 'to_send', due: null, step: 'APPLY: draft and pack it' },
    { app_id: '2026-11-19-ocs-cleaner-london-70043', state: 'waiting', due: null, step: 'sent 2026-11-19, no reply' },
  ],
  inbox: { unscored: 2, roles: [
    { url: 'https://x/1', line: 'Plaid: New Business Associate | London Office | 11.9h old | verified | https://x/1' },
    { url: 'https://x/2', line: 'Version 1: Business Analyst | Edinburgh | 2h old | verified | https://x/2' },
  ] },
}
const BRIEF = { roles: { total: 171 }, mail: { to_decide: 18 }, questions: [{ app_id: 'handoff', text: 'Mitie needs a time' }], overdue: [] }
const PEOPLE = { contacts: [{ id: 'a', name: 'A', stage: 'messaged' }, { id: 'b', name: 'B', stage: 'found' }, { id: 'c', name: 'C', stage: 'messaged' }] }

test('the client declares what it injects and names its module', () => {
  const plugin = loadClient()
  assert.deepEqual(plain([...plugin.inject].sort()), ['layout', 'locale', 'slots'])
})

test('humanise: an app_id reads as words, without the date', () => {
  const { humanise } = loadClient().shape
  assert.equal(humanise('2026-11-23-mitie-cleaning-and-waste-operative-106910'), 'Mitie cleaning and waste operative 106910')
  assert.equal(humanise('handoff'), 'Handoff')
})

test('an inbox line splits into company, role and place', () => {
  const { inboxRole } = loadClient().shape
  assert.deepEqual(plain(inboxRole(NEXT.inbox.roles[0])), { company: 'Plaid', role: 'New Business Associate', place: 'London Office', url: 'https://x/1' })
})

test('held: only a role still to send is held; an interview from a held company never is', () => {
  const { isHeld } = loadClient().shape
  assert.ok(isHeld(NEXT.steps[2], HELD))
  assert.ok(isHeld(NEXT.steps[3], HELD))
  assert.equal(isHeld(NEXT.steps[0], HELD), false, 'the Mitie interview stays in view')
  assert.equal(isHeld(NEXT.steps[4], HELD), false)
})

test('waiting: replies first, then new roles, mail, questions, roles to send; held ones folded and counted', () => {
  const { waiting } = loadClient().shape
  const w = waiting({ next: NEXT, brief: BRIEF, held: HELD })
  assert.deepEqual(plain(w.groups.map((g) => g.id)), ['replies', 'inbox', 'mail', 'questions', 'to_send'])
  assert.equal(w.groups[0].items.length, 2)
  assert.equal(w.groups[0].items[0].app_id, '2026-11-23-mitie-cleaning-and-waste-operative-106910')
  assert.equal(w.groups.find((g) => g.id === 'to_send').items.length, 1, 'only the role not held')
  assert.equal(w.held.length, 2)
  assert.equal(w.count, 2 + 1 + 1 + 1 + 1, 'replies 2, inbox 1 card, mail 1, questions 1, to send 1')
})

test('waiting: empty groups are left out', () => {
  const { waiting } = loadClient().shape
  const w = waiting({ next: { steps: [], inbox: { roles: [] } }, brief: { mail: { to_decide: 0 }, questions: [] }, held: [] })
  assert.deepEqual(plain(w.groups), [])
  assert.equal(w.count, 0)
})

test('counts for the column come from the reads', () => {
  const { counts } = loadClient().shape
  const c = counts({ next: NEXT, brief: BRIEF, people: PEOPLE, held: HELD })
  assert.equal(c.roles, 171)
  assert.equal(c.people, 3)
  assert.equal(c.replies, 2)
  assert.equal(c.sent_no_reply, 1)
  assert.equal(c.on_hold, 2)
})

// ---- 017b S1: the window's left column ----

test('S1: the column takes the sidebar seat and declares Settings and the panel list for the plugins that fill them', () => {
  const plugin = loadClient()
  const { ctx, calls } = recordingCtx()
  plugin.apply(ctx)
  const side = calls.register.find((c) => c.opts.name === 'sidebar')
  assert.ok(side, 'a registration in the sidebar seat')
  assert.equal(side.opts.priority, -1, 'below the shipped sidebar, in case it is still mounted')
  assert.deepEqual(plain(side.opts.children['sidebar.settings']), { kind: 'single', scope: 'root' })
  assert.deepEqual(plain(side.opts.children['sidebar.panellist']), { kind: 'list', scope: 'root' })
  assert.equal(side.opts.children['sidebar.workspaces'], undefined, 'the folder-and-sessions list is not drawn')
  assert.equal(typeof side.opts.inject, 'function')
})

test('S1: one main page per view, and no entry of its own in the panel list any more', () => {
  const plugin = loadClient()
  const { ctx, calls } = recordingCtx()
  plugin.apply(ctx)
  const keys = calls.register.filter((c) => c.opts.name === 'main').map((c) => c.opts.key)
  for (const id of ['waiting', 'running', 'stale', 'roles', 'people', 'writing', 'cvs', 'sprint', 'replies', 'sent', 'held']) {
    assert.ok(keys.includes(`haxapp-${id}`), `main key haxapp-${id}`)
  }
  assert.equal(calls.register.filter((c) => c.opts.name === 'sidebar.panellist').length, 0)
  assert.deepEqual(plain(plugin.shape.viewKeys()).sort(), keys.slice().sort())
})

test('S1: opens Waiting for you once at start, and Chat hands main back to the conversation', async () => {
  const plugin = loadClient()
  const { ctx, calls } = recordingCtx()
  plugin.apply(ctx)
  await new Promise((r) => setTimeout(r, 30))
  plugin.openChat()
  assert.deepEqual(plain(calls.select), ['haxapp-waiting', null])
})

test('S1: the column passes select, chat, system pages and the campaign store to its component', () => {
  const plugin = loadClient()
  const { ctx, calls } = recordingCtx()
  ctx.slots.entriesOfSlot = (name) => name === 'sidebar.panellist'
    ? [{ options: { id: 'schedules', order: 10, label: () => 'Automation tasks' } }, { options: { id: 'plugins', order: 0, label: 'Plugins' } }]
    : []
  plugin.apply(ctx)
  const side = calls.register.find((c) => c.opts.name === 'sidebar')
  const face = side.opts.inject()
  face.select('haxapp-roles')
  assert.deepEqual(plain(calls.select), ['haxapp-roles'])
  assert.equal(typeof face.toChat, 'function')
  assert.equal(typeof face.hooks.campaign.getSnapshot, 'function')
  assert.equal(typeof face.hooks.system.subscribe, 'function')
  assert.deepEqual(plain(face.hooks.system.getSnapshot()), [{ id: 'plugins', label: 'Plugins' }, { id: 'schedules', label: 'Automation tasks' }])
})

test('S1: in the narrow drawer, choosing a view closes the drawer', () => {
  const plugin = loadClient()
  const { ctx, calls } = recordingCtx()
  plugin.apply(ctx)
  const face = calls.register.find((c) => c.opts.name === 'sidebar').opts.inject()
  face.select('haxapp-people', { drawer: true })
  assert.equal(calls.toggles, 1)
  face.select('haxapp-people', { drawer: false })
  assert.equal(calls.toggles, 1)
})

test('S1: the visible name comes from the config, never from the code (owner, 2026-11-24, the rename)', () => {
  const code = SRC.split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n')
  assert.doesNotMatch(code, /HaxApp/)
  const plugin = loadClient({ __HAXAPP_CONFIG__: { appName: 'Something', held: [], callKey: null } })
  assert.equal(plugin.shape.config().appName, 'Something')
  assert.equal(loadClient().shape.config().appName, 'App')
})

test('S1: the look uses the host theme tokens, with no literal colour for text or surfaces', () => {
  const css = SRC.slice(SRC.indexOf('const TOKENS = `'), SRC.indexOf('// 24px line icons'))
  assert.ok(css.length > 500, 'the tokens and the stylesheet were found')
  assert.match(css, /--dsw-alias-bg-base/)
  assert.match(css, /--dsw-alias-label-primary/)
  assert.match(css, /--dsw-alias-border-l1/)
  // every literal hex sits inside a var() fallback
  for (const m of css.matchAll(/#[0-9a-fA-F]{3,8}\b/g)) {
    const before = css.slice(Math.max(0, m.index - 60), m.index)
    assert.match(before, /var\(--dsw-alias-[a-z0-9-]+,\s*$/, `literal colour ${m[0]} outside a var() fallback`)
  }
})

test('the client reads only the 017a route, and never with a method that writes', () => {
  for (const m of SRC.matchAll(/fetch\(([^)]*)\)/g)) assert.match(m[1], /\/haxapp\/read/)
  assert.doesNotMatch(SRC, /method\s*:/)
})

test('the host half publishes the held list, the call key, the name and the sandbox to the page', async () => {
  const host = await import('../haxapp-shell/index.js')
  const table = []
  const on = {}
  host.apply({ on: (ev, fn) => { on[ev] = fn } }, { held: HELD, callKey: null, appName: 'HaxApp', sandbox: '/sb/ws' })
  on['webserver/index-inject'](table)
  assert.deepEqual(table, [{ kind: 'global', name: '__HAXAPP_CONFIG__', value: { held: HELD, callKey: null, appName: 'HaxApp', sandbox: '/sb/ws' } }])
})

test('the package and the patch row are in place', () => {
  const pkg = JSON.parse(readFileSync(join(DIR, 'package.json'), 'utf8'))
  assert.equal(pkg.name, '@local/dsh-haxapp-shell')
  assert.match(pkg.version, /^\d+\.\d+\.\d+/)
  assert.equal(pkg.exports['./client'], './client.js')
  for (const p of ['@deepseek-ai/dsh-client-ui-slots', '@deepseek-ai/dsh-client-ui-layout', '@deepseek-ai/dsh-client-locale']) assert.ok(pkg.dsh.client.inject.includes(p), p)
  assert.ok(!pkg.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-sidebar'), 'the shipped sidebar is switched off, so it is not waited for')
  const patch = readFileSync(join(import.meta.dirname, '..', 'cordis.patch.yml'), 'utf8')
  assert.match(patch, /- id: haxapp-shell\n\s+name: file:\/\/.*\/harness\/dsh\/haxapp\/haxapp-shell\/index\.js/)
  assert.match(patch, /match: 2026-11-23-mitie-/)
  assert.match(patch, /appName: HaxApp/)
})

// ---- 017b S2: the sandbox as HaxApp's workspace ----

test('S2: the sandbox workspace is found by its path, and added once when missing', async () => {
  const plugin = loadClient({ __HAXAPP_CONFIG__: { appName: 'X', held: [], callKey: null, sandbox: '/sb/ws' } })
  const { sandboxWorkspace } = plugin.shape
  assert.equal(sandboxWorkspace([{ workspaceId: 'a', path: '/home/x' }, { workspaceId: 'b', path: '/sb/ws' }], '/sb/ws').workspaceId, 'b')
  assert.equal(sandboxWorkspace([{ workspaceId: 'a', path: '/home/x' }], '/sb/ws'), null)
  assert.equal(plugin.shape.config().sandbox, '/sb/ws')

  const created = []
  let items = []
  const listeners = new Set()
  const workspaces = {
    list: { getSnapshot: () => ({ items }), subscribe: (fn) => { listeners.add(fn); return () => listeners.delete(fn) } },
    create: async (input) => { created.push(input); items = [...items, { workspaceId: 'new', path: input.path }]; for (const l of listeners) l(); return { workspaceId: 'new' } },
  }
  const { ctx } = recordingCtx()
  ctx.inject = (deps, fn) => { if (deps.includes('workspaces')) fn({ ...ctx, workspaces }) ; return () => {} }
  plugin.apply(ctx)
  items = [{ workspaceId: 'a', path: '/home/x' }]
  for (const l of listeners) l()
  await new Promise((r) => setTimeout(r, 20))
  for (const l of listeners) l()
  await new Promise((r) => setTimeout(r, 20))
  assert.deepEqual(plain(created), [{ path: '/sb/ws' }], 'created once, after the list has loaded')
})

// ---- 017b S3: chats with Hax, and "Ask Hax" on an item ----

const LIST = { byId: {
  s1: { id: 's1', title: 'Score the Plaid role', blank: false, updatedAt: 300, cwd: '/sb/ws', retainedBy: {} },
  s2: { id: 's2', title: 'Prepare the OCS interview', blank: false, updatedAt: 500, cwd: '/sb/ws', retainedBy: { mainView: 1 } },
  s3: { id: 's3', title: '', blank: true, updatedAt: 900, cwd: '/sb/ws', retainedBy: {} },
  s4: { id: 's4', title: 'Real repo chat', blank: false, updatedAt: 999, cwd: '/home/x', retainedBy: {} },
  s5: { id: 's5', title: 'Archived one', blank: false, updatedAt: 100, cwd: '/sb/ws', retainedBy: {} },
} }
const WORKSPACES = { items: [{ workspaceId: 'w1', path: '/sb/ws', sessionIds: ['s1', 's2', 's3', 's5'] }, { workspaceId: 'w2', path: '/home/x', sessionIds: ['s4'] }], archivedSessionIds: ['s5'] }
const STATUSES = new Map([['s1', { running: true }], ['s2', { pendingInteraction: { kind: 'question' } }]])

test('S3: chats are the sandbox workspace\'s sessions, newest first, without blank or archived ones', () => {
  const { chatRows } = loadClient().shape
  const rows = chatRows({ list: LIST, workspaces: WORKSPACES, statuses: STATUSES, sandbox: '/sb/ws' })
  assert.deepEqual(plain(rows.map((r) => r.id)), ['s2', 's1'])
  assert.equal(rows[0].state, 'waiting', 'a pending question is waiting for you')
  assert.equal(rows[1].state, 'running')
  assert.equal(rows[0].current, true, 'the chat shown in main')
  assert.deepEqual(plain(chatRows({ list: LIST, workspaces: WORKSPACES, statuses: STATUSES, sandbox: null })), [])
})

test('S3: the task prompt names the item, what hj next says, and asks for the steps first', () => {
  const { taskPrompt } = loadClient().shape
  const role = taskPrompt({ kind: 'step', s: NEXT.steps[1] })
  assert.match(role, /2026-11-20-ocs-cleaning-operative-se-london-69155/)
  assert.match(role, /reply: an interview\. Prepare it/)
  assert.match(role, /todo_write/)
  const inbox = taskPrompt({ kind: 'inbox', r: { company: 'Plaid', role: 'New Business Associate', place: 'London Office', url: 'https://x/1' } })
  assert.match(inbox, /Plaid/)
  assert.match(inbox, /https:\/\/x\/1/)
  assert.match(inbox, /fit/)
  const person = taskPrompt({ kind: 'person', p: { id: 'jane-doe', name: 'Jane Doe', company: 'Acme', stage: 'messaged' } })
  assert.match(person, /jane-doe/)
  assert.match(person, /messaged/)
  for (const t of [role, inbox, person]) assert.doesNotMatch(t, /—/)
  assert.equal(taskPrompt({ kind: 'nothing' }), '')
})

test('S3: Ask Hax starts a chat in the sandbox, in Hax mode, with the prompt as a draft the owner sends', async () => {
  const plugin = loadClient({ __HAXAPP_CONFIG__: { appName: 'X', held: [], callKey: null, sandbox: '/sb/ws' } })
  const started = []
  const opened = []
  const uiWorkspace = { startSession: (id, opts) => { started.push({ id, opts }) }, openSession: (id) => opened.push(id) }
  const workspaces = { list: { getSnapshot: () => WORKSPACES, subscribe: () => () => {} }, create: async () => ({}) }
  const { ctx, calls } = recordingCtx()
  ctx.inject = (deps, fn) => { fn({ ...ctx, workspaces, uiWorkspace }); return () => {} }
  plugin.apply(ctx)
  const face = calls.register.find((c) => c.opts.name === 'sidebar').opts.inject()
  face.newTask()
  face.openChat('s1')
  const page = calls.register.find((c) => c.opts.name === 'main' && c.opts.key === 'haxapp-waiting').opts.inject()
  page.ask({ kind: 'step', s: NEXT.steps[1] })
  assert.equal(started.length, 2)
  assert.deepEqual(plain(started[0]), { id: 'w1', opts: { agentPreset: 'hax' } })
  assert.equal(started[1].id, 'w1')
  assert.equal(started[1].opts.agentPreset, 'hax')
  assert.equal(started[1].opts.whenDraftExists, 'replace')
  assert.match(started[1].opts.prompt, /69155/)
  assert.deepEqual(opened, ['s1'])
})

test('S3: the client never sends a message itself: no submit or send call', () => {
  assert.doesNotMatch(SRC, /\.(submit|send|prompt|sendSession|beginSubmission)\(/)
})

// ---- 017b S5: the Running lanes ----

test('S5: lanes are the sandbox chats running, waiting, or changed today; running first; at most six', () => {
  const { laneIds } = loadClient().shape
  const now = new Date('2026-11-25T22:00:00Z').getTime()
  const rows = [
    { id: 'a', state: 'idle', updatedAt: now - 3600e3 },
    { id: 'b', state: 'running', updatedAt: now - 7200e3 },
    { id: 'c', state: 'idle', updatedAt: now - 3 * 86400e3 },
    { id: 'd', state: 'waiting', updatedAt: now - 5 * 86400e3 },
    { id: 'e', state: 'unread', updatedAt: now - 60e3 },
  ]
  assert.deepEqual(plain(laneIds(rows, now)), ['b', 'd', 'e', 'a'])
  const many = Array.from({ length: 9 }, (_, i) => ({ id: `r${i}`, state: 'running', updatedAt: now - i }))
  assert.equal(laneIds(many, now).length, 6)
})

test('S5: a step\'s state and whether it starts open', () => {
  const { stepState } = loadClient().shape
  const live = { running: true, waiting: false, ended: null }
  assert.deepEqual(plain(stepState({ status: 'in_progress' }, live)), { state: 'running', open: true })
  assert.deepEqual(plain(stepState({ status: 'completed' }, live)), { state: 'done', open: false })
  assert.deepEqual(plain(stepState({ status: 'pending' }, live)), { state: 'todo', open: false })
  assert.deepEqual(plain(stepState({ status: 'in_progress' }, { running: false, waiting: true, ended: null })), { state: 'waiting', open: true })
  assert.deepEqual(plain(stepState({ status: 'in_progress' }, { running: false, waiting: false, ended: { reason: 'error' } })), { state: 'failed', open: true })
  assert.deepEqual(plain(stepState({ status: 'in_progress' }, { running: false, waiting: false, ended: { reason: 'completed' } })), { state: 'stopped', open: true })
})

test('S5: the task\'s own state, for the lane header', () => {
  const { taskState } = loadClient().shape
  assert.equal(taskState({ running: true }, {}), 'running')
  assert.equal(taskState({ running: false }, { pendingInteraction: { kind: 'question' } }), 'waiting')
  assert.equal(taskState({ running: false, ended: { reason: 'error' } }, {}), 'failed')
  assert.equal(taskState({ running: false, ended: { reason: 'completed' }, steps: [{ status: 'completed' }] }, {}), 'done')
  assert.equal(taskState({ running: false, ended: { reason: 'completed' }, steps: [{ status: 'pending' }] }, {}), 'stopped')
  assert.equal(taskState(undefined, { running: true }), 'running')
})

test('S5: Running is a page with a lane seat per session, and the lane reads the task projection', () => {
  const plugin = loadClient()
  const { ctx, calls } = recordingCtx()
  plugin.apply(ctx)
  const running = calls.register.find((c) => c.opts.name === 'main' && c.opts.key === 'haxapp-running')
  assert.deepEqual(plain(running.opts.children['haxapp.lane']), { kind: 'single', scope: 'session' })
  const lane = calls.register.find((c) => c.opts.name === 'haxapp.lane')
  assert.ok(lane, 'a lane registered in its seat')
  assert.match(SRC, /useProjection\('haxapp\.task'\)/)
})

test('S5: a lane session is retained for the lanes and released after', () => {
  const plugin = loadClient()
  const { ctx, calls } = recordingCtx()
  const retained = []
  const sessions = { retain: (id, opts) => { const r = { id, source: opts.source, released: false, release() { this.released = true } }; retained.push(r); return r } }
  ctx.inject = (deps, fn) => { fn({ ...ctx, sessions }); return () => {} }
  plugin.apply(ctx)
  const face = calls.register.find((c) => c.opts.name === 'main' && c.opts.key === 'haxapp-running').opts.inject()
  const ref = face.retain('s1')
  assert.equal(ref.id, 's1')
  assert.equal(ref.source, 'haxappLane')
  ref.release()
  assert.equal(retained[0].released, true)
})

// ---- 017b S6: steering the steps not yet run ----

const TASK_STEPS = [
  { text: 'Read the rules', status: 'completed' },
  { text: 'Fetch the posting', status: 'in_progress' },
  { text: 'Run the hard gates', status: 'pending' },
  { text: 'Write fit.md', status: 'pending' },
  { text: 'Log the verdict', status: 'pending' },
]

test('S6: the editable part of a task is its pending steps, in order', () => {
  const { pendingOf } = loadClient().shape
  assert.deepEqual(plain(pendingOf(TASK_STEPS)), ['Run the hard gates', 'Write fit.md', 'Log the verdict'])
  assert.deepEqual(plain(pendingOf([])), [])
})

test('S6: remove, move and add make a new list and leave the old one alone', () => {
  const { editSteps } = loadClient().shape
  const list = ['a', 'b', 'c']
  assert.deepEqual(plain(editSteps(list, { kind: 'remove', at: 1 })), ['a', 'c'])
  assert.deepEqual(plain(editSteps(list, { kind: 'move', at: 2, by: -1 })), ['a', 'c', 'b'])
  assert.deepEqual(plain(editSteps(list, { kind: 'move', at: 0, by: -1 })), ['a', 'b', 'c'], 'the first cannot go up')
  assert.deepEqual(plain(editSteps(list, { kind: 'move', at: 2, by: 1 })), ['a', 'b', 'c'], 'the last cannot go down')
  assert.deepEqual(plain(editSteps(list, { kind: 'add', text: '  Draft a note  ' })), ['a', 'b', 'c', 'Draft a note'])
  assert.deepEqual(plain(editSteps(list, { kind: 'add', text: '   ' })), ['a', 'b', 'c'], 'an empty step is not added')
  assert.deepEqual(list, ['a', 'b', 'c'])
})

test('S6: the steer keeps the done and running steps, then names only the new steps not yet run', () => {
  const { steerText } = loadClient().shape
  const text = steerText(TASK_STEPS, ['Write fit.md', 'Check the salary band', 'Log the verdict'])
  assert.match(text, /Read the rules/)
  assert.match(text, /Fetch the posting/)
  assert.ok(text.indexOf('Read the rules') < text.indexOf('Write fit.md'), 'kept steps come first')
  assert.match(text, /1\. Write fit\.md\n2\. Check the salary band\n3\. Log the verdict/)
  assert.doesNotMatch(text, /Run the hard gates/, 'a removed step is not named')
  assert.match(text, /todo_write/)
})

test('S6: the steer with nothing left to run says so', () => {
  const { steerText } = loadClient().shape
  const text = steerText(TASK_STEPS, [])
  assert.match(text, /no further steps|stop after/i)
  assert.match(text, /todo_write/)
})

test('S6: a proposal clears when Hax\'s list of pending steps matches it, ignoring case, spacing and end stops', () => {
  const { proposalMatches } = loadClient().shape
  const steps = [{ text: 'Read', status: 'completed' }, { text: 'write  fit.md.', status: 'pending' }, { text: 'Log the verdict', status: 'pending' }]
  assert.equal(proposalMatches(steps, ['Write fit.md', 'log the verdict']), true)
  assert.equal(proposalMatches(steps, ['Log the verdict', 'Write fit.md']), false, 'order matters')
  assert.equal(proposalMatches(steps, ['Write fit.md']), false)
  const started = [{ text: 'Write fit.md', status: 'in_progress' }, { text: 'Log the verdict', status: 'pending' }]
  assert.equal(proposalMatches(started, ['Write fit.md', 'Log the verdict']), true, 'Hax may already have started the first')
})

test('S6: a proposal is kept per chat outside the lane, so it survives leaving Running', () => {
  const plugin = loadClient()
  const { ctx, calls } = recordingCtx()
  plugin.apply(ctx)
  const lane = calls.register.find((c) => c.opts.name === 'haxapp.lane')
  const face = lane.opts.inject()
  assert.equal(typeof face.propose, 'function')
  assert.ok(face.hooks?.proposals, 'the lane reads proposals through a hook')
  face.propose('s1', ['x'])
  assert.deepEqual(plain(face.hooks.proposals.getSnapshot().s1), { list: ['x'], sent: false })
  face.propose('s1', null)
  assert.equal(face.hooks.proposals.getSnapshot().s1, undefined)
})

test('S6: a step Hax started after the proposal was made is dropped from it, not asked for twice', () => {
  const { steerText, openPart } = loadClient().shape
  const moved = [
    { text: 'Read the rules', status: 'completed' },
    { text: 'Fetch the posting', status: 'completed' },
    { text: 'Run the hard gates', status: 'in_progress' },
    { text: 'Write fit.md', status: 'pending' },
  ]
  const proposal = ['run the hard gates.', 'Write fit.md', 'Name the weakest evidence']
  assert.deepEqual(plain(openPart(moved, proposal)), ['Write fit.md', 'Name the weakest evidence'])
  const text = steerText(moved, proposal)
  assert.equal(text.split('Run the hard gates').length - 1, 1, 'named once, as in progress')
  assert.match(text, /1\. Write fit\.md\n2\. Name the weakest evidence/)
})

test('S6: a steer with nothing started yet does not refer to earlier steps, and has no empty lines', () => {
  const { steerText } = loadClient().shape
  const text = steerText([{ text: 'a', status: 'pending' }, { text: 'b', status: 'pending' }], ['b', 'c'])
  assert.doesNotMatch(text, /After those|Keep these/)
  assert.match(text, /1\. b\n2\. c/)
  assert.doesNotMatch(text, /\n\n/)
})

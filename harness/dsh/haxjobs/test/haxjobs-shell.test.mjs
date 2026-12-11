// Plan 017a S5 and 017b: haxjobs-shell, the front door and, from 017b S1, the window's left column. Written before the
// code. The client is a classic ModuleLoader module, so it is loaded here in a VM with a stand-in loader and a stand-in
// React; the shaping helpers it returns are tested as plain functions, and apply() is run against a recording ctx.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import vm from 'node:vm'

const DIR = join(import.meta.dirname, '..', 'haxjobs-shell')
const SRC = readFileSync(join(DIR, 'client.js'), 'utf8')
// Objects made inside the VM have the VM's own prototypes, so compare them as plain data.
const plain = (v) => JSON.parse(JSON.stringify(v))

function loadClient(extra = {}) {
  let mod
  const window = { __ModuleLoader__: { load: (m) => { mod = m } }, ...extra }
  const React = { createElement: (...a) => a, useState: (v) => [v, () => {}], useEffect: () => {}, useRef: (v) => ({ current: v }), useMemo: (f) => f(), useCallback: (f) => f, Fragment: 'F' }
  vm.runInNewContext(SRC, { window, globalThis: window, setTimeout, clearTimeout, console })
  assert.equal(mod.id, '@local/dsh-haxjobs-shell')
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

test('017i: the rail takes the sidebar seat, keeps the shipped Settings seat, and gets the theme store', () => {
  const plugin = loadClient()
  const { ctx, calls } = recordingCtx()
  plugin.apply(ctx)
  const side = calls.register.find((c) => c.opts.name === 'sidebar')
  assert.ok(side, 'a registration in the sidebar seat')
  assert.equal(side.opts.priority, undefined, 'the only occupant: DSH\'s sidebar is not in the bundle (Plan 018), so no priority')
  assert.deepEqual(plain(side.opts.children['sidebar.settings']), { kind: 'single', scope: 'root' })
  assert.equal(side.opts.children['sidebar.panellist'], undefined, 'the raw plugin icons are not drawn in the rail')
  const face = side.opts.inject()
  assert.equal(typeof face.hooks.theme.getSnapshot, 'function')
})

test('017i: four pages of our own and Running, one page per view', () => {
  const plugin = loadClient()
  const { ctx, calls } = recordingCtx()
  plugin.apply(ctx)
  const keys = calls.register.filter((c) => c.opts.name === 'main').map((c) => c.opts.key)
  for (const id of ['running', 'today', 'search', 'you', 'plan']) assert.ok(keys.includes(`haxjobs-${id}`), `main key haxjobs-${id}`)
  assert.deepEqual(plain(plugin.shape.viewKeys()).sort(), ['haxjobs-plan', 'haxjobs-running', 'haxjobs-search', 'haxjobs-today', 'haxjobs-you'])
  assert.equal(calls.register.filter((c) => c.opts.name === 'sidebar.panellist').length, 0)
})

test('017g: at start the home chat opens (the stored one, or a new Hax chat in the sandbox), and Chat hands main back', async () => {
  const store = new Map([['haxjobs.home.v1', 'a']])
  const localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) }
  const ws = { phase: 'ready', items: [{ workspaceId: 'w', path: '/sb', sessionIds: ['a'] }], archivedSessionIds: [] }
  const run = async (stored) => {
    if (stored === null) store.delete('haxjobs.home.v1'); else store.set('haxjobs.home.v1', stored)
    const plugin = loadClient({ localStorage, __HAXJOBS_CONFIG__: { appName: 'X', held: [], callKey: null, workspace: '/sb' } })
    const opened = []
    const started = []
    const uiWorkspace = { mainReference: undefined, openSession: (id) => opened.push(id), startSession: (id, o) => { started.push({ id, o }); uiWorkspace.mainReference = { sessionId: 'new1' } } }
    const workspaces = { list: { getSnapshot: () => ws, subscribe: () => () => {} }, create: async () => ({}) }
    const sessions = { list: { getSnapshot: () => ({ phase: 'ready', byId: { a: { id: 'a' } } }), subscribe: () => () => {} } }
    const { ctx, calls } = recordingCtx()
    ctx.inject = (deps, fn) => { fn({ ...ctx, workspaces, uiWorkspace, sessions }); return () => {} }
    plugin.apply(ctx)
    await new Promise((r) => setTimeout(r, 300))
    plugin.openChat()
    return { opened, started: plain(started), select: plain(calls.select) }
  }
  const kept = await run('a')
  assert.deepEqual(kept.opened, ['a'])
  assert.deepEqual(kept.started, [])
  assert.ok(!kept.select.includes('haxjobs-today'), 'Plan 029 C1: the old Today page is not opened; the chat is Today')
  assert.deepEqual(kept.select.at(-1), null, 'Chat hands main back')
  const fresh = await run(null)
  assert.deepEqual(fresh.started, [{ id: 'w', o: { agentPreset: 'hax' } }])
  assert.equal(fresh.select.at(-1), null, 'Plan 029 C1: a new chat is Today')
  assert.equal(store.get('haxjobs.home.v1'), 'new1')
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
  face.select('haxjobs-roles')
  assert.deepEqual(plain(calls.select), ['haxjobs-roles'])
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
  face.select('haxjobs-people', { drawer: true })
  assert.equal(calls.toggles, 1)
  face.select('haxjobs-people', { drawer: false })
  assert.equal(calls.toggles, 1)
})

test('S1: the visible name comes from the config, never from the code (owner, 2026-11-24, the rename)', () => {
  const code = SRC.split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n')
  assert.doesNotMatch(code, /HaxJobs/)
  const plugin = loadClient({ __HAXJOBS_CONFIG__: { appName: 'Something', held: [], callKey: null } })
  assert.equal(plugin.shape.config().appName, 'Something')
  assert.equal(loadClient().shape.config().appName, 'App')
})

test('B1: the look is the Hax theme, five skins, mapped onto DSH\'s aliases, with no literal colour in the pages', () => {
  const tokens = SRC.slice(SRC.indexOf('const TOKENS = `'), SRC.indexOf('`', SRC.indexOf('const TOKENS = `') + 17))
  assert.match(tokens, /--bg:var\(--hj-bg\)/, 'the page ground is the theme ground')
  assert.match(tokens, /--text:var\(--hj-ink\)/, 'the page ink is the theme ink')
  assert.match(tokens, /--accent:var\(--hj-accent\)/, 'the accent is the theme accent')
  const themeStart = SRC.indexOf('const THEME_CSS = `')
  const theme = SRC.slice(themeStart, SRC.indexOf('`', themeStart + 'const THEME_CSS = `'.length))
  assert.match(theme, /:root\{--hj-bg:#111111;--hj-paper:#1b1b1b;--hj-sunk:#161616;--hj-ink:#edebe5/, 'Hax is the default, near-black and warm off-white')
  assert.match(theme, /--hj-accent:#1c9ce5/, 'the logo blue')
  assert.match(theme, /:root\[data-hx-theme='light'\]/, 'light follows the person\'s switch')
  for (const skin of ['paper', 'slate', 'moss', 'contrast']) assert.match(theme, new RegExp(`data-hj-skin='${skin}'`), skin)
  assert.match(theme, /--dsw-alias-bg-base:var\(--hj-bg\)!important/, 'DSH\'s own chrome takes the theme')
  const css = SRC.slice(SRC.indexOf('const CSS = `'), SRC.indexOf('// 24px line icons'))
  assert.ok(css.length > 500, 'the stylesheet was found')
  const literal = [...css.matchAll(/#[0-9a-fA-F]{3,8}\b/g)].map((m) => m[0])
  assert.deepEqual(literal, [], 'no literal colour outside the theme layer')
})

test('B1: the built client is one module, bundles framer-motion, and never a second React', () => {
  assert.equal([...SRC.matchAll(/window\.__ModuleLoader__\.load\(/g)].length, 1, 'one module registration')
  assert.equal([...SRC.matchAll(/function motionLib\(\)/g)].length, 1, 'the motion runtime is made once')
  assert.match(SRC, /framer-motion/, 'the motion library is inside the module')
  assert.ok(SRC.includes('require("react")') || SRC.includes("require('react')"), 'React is taken from the page')
  assert.doesNotMatch(SRC, /__SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED/, 'React is not bundled a second time')
  assert.doesNotMatch(SRC, /react-dom\/cjs\/react-dom/, 'ReactDOM is not bundled a second time')
})

test('017i, 017k, 021: the client reads the 017a route and posts only to the answer, operations and document routes', () => {
  const fetches = [...SRC.matchAll(/fetch\(([^)]*)\)/g)].map((m) => m[1])
  for (const f of fetches) assert.match(f, /\/haxjobs\/(read|answer|op|document)\b/)
  const posts = [...SRC.matchAll(/method:\s*'([A-Z]+)'/g)].map((m) => m[1])
  assert.deepEqual(posts, ['POST', 'POST', 'POST'], 'three writes: an answer, an operation, and the owner\'s own document')
})

test('the host half publishes the held list, the call key, the name and the sandbox to the page', async () => {
  const host = await import('../haxjobs-shell/index.js')
  const table = []
  const on = {}
  host.apply({ on: (ev, fn) => { on[ev] = fn } }, { held: HELD, callKey: null, appName: 'Haxjobs', workspace: '/sb/ws' })
  on['webserver/index-inject'](table)
  assert.equal(table.length, 1)
  const { brand, ...rest } = table[0].value
  assert.deepEqual({ ...table[0], value: rest }, { kind: 'global', name: '__HAXJOBS_CONFIG__', value: { held: HELD, callKey: null, appName: 'Haxjobs', workspace: '/sb/ws' } })
  assert.deepEqual(Object.keys(brand).sort(), ['logo', 'logoDark', 'mark'], 'the three brand files are sent')
  for (const svg of Object.values(brand)) assert.match(svg, /^\s*<svg[\s>]/)
})

test('the package and the patch row are in place', () => {
  const pkg = JSON.parse(readFileSync(join(DIR, 'package.json'), 'utf8'))
  assert.equal(pkg.name, '@local/dsh-haxjobs-shell')
  assert.match(pkg.version, /^\d+\.\d+\.\d+/)
  assert.equal(pkg.exports['./client'], './client.js')
  for (const p of ['@deepseek-ai/dsh-client-ui-slots', '@deepseek-ai/dsh-client-ui-layout', '@deepseek-ai/dsh-client-locale']) assert.ok(pkg.dsh.client.inject.includes(p), p)
  assert.ok(!pkg.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-sidebar'), 'the shipped sidebar is switched off, so it is not waited for')
  const patch = readFileSync(join(import.meta.dirname, '..', 'cordis.patch.yml'), 'utf8')
  assert.match(patch, /- id: haxjobs-shell\n\s+name: file:\/\/.*\/harness\/dsh\/haxjobs\/haxjobs-shell\/index\.js/)
  assert.match(patch, /match: 2026-11-23-mitie-/)
  assert.match(patch, /appName: HaxJobs/)
})

// ---- 017b S2: the sandbox as HaxJobs' workspace ----

test('S2: the sandbox workspace is found by its path, and added once when missing', async () => {
  const plugin = loadClient({ __HAXJOBS_CONFIG__: { appName: 'X', held: [], callKey: null, workspace: '/sb/ws' } })
  const { appWorkspace } = plugin.shape
  assert.equal(appWorkspace([{ workspaceId: 'a', path: '/home/x' }, { workspaceId: 'b', path: '/sb/ws' }], '/sb/ws').workspaceId, 'b')
  assert.equal(appWorkspace([{ workspaceId: 'a', path: '/home/x' }], '/sb/ws'), null)
  assert.equal(plugin.shape.config().workspace, '/sb/ws')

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
  const rows = chatRows({ list: LIST, workspaces: WORKSPACES, statuses: STATUSES, workspace: '/sb/ws' })
  assert.deepEqual(plain(rows.map((r) => r.id)), ['s2', 's1'])
  assert.equal(rows[0].state, 'waiting', 'a pending question is waiting for you')
  assert.equal(rows[1].state, 'running')
  assert.equal(rows[0].current, true, 'the chat shown in main')
  assert.deepEqual(plain(chatRows({ list: LIST, workspaces: WORKSPACES, statuses: STATUSES, workspace: null })), [])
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

test("S3, 017g and 017h: the client sends only on the person's press: a pin's answer, or their own words in the composer", () => {
  // 017g (owner approved 2026-12-02): answering a consultation sends it into the home chat as the person's message.
  // 017h S1: the composer sends what they typed, when they press Send or Enter. No send happens on its own.
  const sends = SRC.match(/\.(submit|send|prompt|sendSession|beginSubmission)\(/g) ?? []
  assert.deepEqual(sends, ['.submit('])
  assert.match(SRC, /function answerPin\([^)]*\)\s*\{[^}]*input\.submit\(\)/)
  // Plan 018 slice 4: the composer lives in haxjobs-conversation; the shell only starts the home chat with the words
  // the composer hands it on the person's press (haxjobs:start-chat).
  assert.match(SRC, /function listenStartChat\(\)[\s\S]*?postAnswer\(homeId\(\) \?\? null, text\)/)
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
  const running = calls.register.find((c) => c.opts.name === 'main' && c.opts.key === 'haxjobs-running')
  assert.deepEqual(plain(running.opts.children['haxjobs.lane']), { kind: 'single', scope: 'session' })
  const lane = calls.register.find((c) => c.opts.name === 'haxjobs.lane')
  assert.ok(lane, 'a lane registered in its seat')
  assert.match(SRC, /useProjection\('haxjobs\.task'\)/)
})

test('S5: a lane session is retained for the lanes and released after', () => {
  const plugin = loadClient()
  const { ctx, calls } = recordingCtx()
  const retained = []
  const sessions = { retain: (id, opts) => { const r = { id, source: opts.source, released: false, release() { this.released = true } }; retained.push(r); return r } }
  ctx.inject = (deps, fn) => { fn({ ...ctx, sessions }); return () => {} }
  plugin.apply(ctx)
  const face = calls.register.find((c) => c.opts.name === 'main' && c.opts.key === 'haxjobs-running').opts.inject()
  const ref = face.retain('s1')
  assert.equal(ref.id, 's1')
  assert.equal(ref.source, 'haxjobsLane')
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
  const lane = calls.register.find((c) => c.opts.name === 'haxjobs.lane')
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

// ---- 017g S1: the home ----

test('017g: homeSession is the stored session when it is in the sandbox and not archived; otherwise make one', () => {
  const { homeSession } = loadClient().shape
  const ws = { items: [{ workspaceId: 'w', path: '/sb', sessionIds: ['a', 'b'] }], archivedSessionIds: ['b'] }
  const list = { byId: { a: { id: 'a' }, b: { id: 'b' } } }
  assert.deepEqual(plain(homeSession({ list, workspaces: ws, workspace: '/sb', stored: 'a' })), { id: 'a', make: false })
  assert.deepEqual(plain(homeSession({ list, workspaces: ws, workspace: '/sb', stored: 'b' })), { id: null, make: true })
  assert.deepEqual(plain(homeSession({ list, workspaces: ws, workspace: '/sb', stored: 'gone' })), { id: null, make: true })
  assert.deepEqual(plain(homeSession({ list, workspaces: ws, workspace: '/sb', stored: null })), { id: null, make: true })
  // 2026-12-07: an empty draft is not a home (one left from HaxApp could not be opened, and Talk stayed blank).
  const draft = { byId: { a: { id: 'a', blank: true } } }
  assert.deepEqual(plain(homeSession({ list: draft, workspaces: ws, workspace: '/sb', stored: 'a' })), { id: null, make: true })
})

test('017g: the home chat is renamed Today once, after its first turn, and never again', async () => {
  const store = new Map([['haxjobs.home.v1', 'a']])
  const localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) }
  const plugin = loadClient({ localStorage, __HAXJOBS_CONFIG__: { appName: 'X', held: [], callKey: null, workspace: '/sb' } })
  const ws = { phase: 'ready', items: [{ workspaceId: 'w', path: '/sb', sessionIds: ['a'] }], archivedSessionIds: [] }
  let snap = { phase: 'ready', byId: { a: { id: 'a', blank: true, title: '' } } }
  const subs = new Set()
  const renamed = []
  const sessions = {
    list: { getSnapshot: () => snap, subscribe: (fn) => { subs.add(fn); return () => subs.delete(fn) } },
    using: async (id, _o, fn) => fn({ binding: { session: { rename: async (t) => { renamed.push([id, t]) } } } }),
  }
  const uiWorkspace = { openSession: () => {}, startSession: () => {} }
  const workspaces = { list: { getSnapshot: () => ws, subscribe: () => () => {} }, create: async () => ({}) }
  const { ctx } = recordingCtx()
  ctx.inject = (deps, fn) => { fn({ ...ctx, workspaces, uiWorkspace, sessions }); return () => {} }
  plugin.apply(ctx)
  const tick = async (next) => { snap = next; for (const fn of [...subs]) fn(); await new Promise((r) => setTimeout(r, 10)) }
  await tick(snap)
  assert.deepEqual(renamed, [], 'a blank chat is not renamed')
  await tick({ phase: 'ready', byId: { a: { id: 'a', blank: false, title: 'Prepare for Anabas' } } })
  await tick({ phase: 'ready', byId: { a: { id: 'a', blank: false, title: 'Something the owner chose' } } })
  assert.deepEqual(renamed, [['a', 'Today']])
})

test('017g: urgency: within 24 hours is now (overdue too), a later date is soon, no date is later', () => {
  const { urgency } = loadClient().shape
  const now = new Date('2026-12-02T09:00:00Z')
  assert.equal(urgency({ due: '2026-12-02T11:15:00Z' }, now), 'now')
  assert.equal(urgency({ due: '2026-12-04T12:50:00Z' }, now), 'soon')
  assert.equal(urgency({ due: null }, now), 'later')
  assert.equal(urgency({ due: '2026-11-29T00:00:00Z' }, now), 'now')
  assert.equal(urgency({ due: 'not a date' }, now), 'later')
})

test('017g: pinsView: greeting by part of day and first name, the lead counts everything, pins keep their order', () => {
  const { pinsView } = loadClient().shape
  const t = { person: 'Sam', consultations: [{ id: 'x', due: null, answers: [] }], more: [{ id: 'y', due: null }], more_total: 2 }
  const v = plain(pinsView(t, new Date('2026-12-02T09:00:00')))
  assert.equal(v.greeting, 'Morning, Sam.')
  assert.equal(v.lead, '3 things need you.')
  assert.deepEqual(v.pins.map((p) => [p.id, p.urgency]), [['x', 'later']])
  assert.deepEqual(v.more.map((p) => p.id), ['y'])
  assert.equal(pinsView({ person: null, consultations: [], more: [], more_total: 0 }, new Date('2026-12-02T20:00:00')).lead, 'Nothing needs you right now.')
  assert.equal(pinsView({ person: null, consultations: [{ id: 'z', due: null }], more: [], more_total: 0 }, new Date('2026-12-02T20:00:00')).greeting, 'Evening.')
})

test('017g: liveStrip names the newest running chat, counts the rest, and is null when nothing runs', () => {
  const { liveStrip } = loadClient().shape
  assert.equal(liveStrip([{ id: 'a', state: 'idle', title: 'x' }]), null)
  assert.equal(liveStrip([]), null)
  assert.deepEqual(plain(liveStrip([{ id: 'a', state: 'running', title: 'Scoring 3 roles' }])), { id: 'a', text: 'Hax is working: Scoring 3 roles' })
  assert.deepEqual(plain(liveStrip([{ id: 'a', state: 'running', title: 'A' }, { id: 'b', state: 'idle', title: 'C' }, { id: 'c', state: 'running', title: 'B' }])), { id: 'a', text: 'Hax is working: A, and 1 more' })
})

test('017g: the column offers the home chat and no numbers wall; the places are Today, Your search, You, Plan', () => {
  const plugin = loadClient()
  const { ctx, calls } = recordingCtx()
  plugin.apply(ctx)
  const face = calls.register.find((c) => c.opts.name === 'sidebar').opts.inject()
  assert.equal(typeof face.openHome, 'function')
  assert.deepEqual(plain(plugin.shape.places()), ['Today', 'Your search', 'You', 'Plan'])
})

test('017g: the pins leave room for the composer, so at 200% zoom they stay on screen', () => {
  const rule = SRC.match(/\.hxa-pins\{\$\{TOKENS\}[^}]*\}/)[0]
  assert.match(rule, /max-height:[^;]*100vh/)
})

test('017g: at start the home waits for the session list to be ready, and a new home is stored only once the view has switched to it', async () => {
  const store = new Map([['haxjobs.home.v1', 'a']])
  const localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) }
  const ws = { phase: 'ready', items: [{ workspaceId: 'w', path: '/sb', sessionIds: ['a'] }], archivedSessionIds: [] }
  const wait = (ms) => new Promise((r) => setTimeout(r, ms))
  const boot = (snap, uiWorkspace) => {
    const plugin = loadClient({ localStorage, __HAXJOBS_CONFIG__: { appName: 'X', held: [], callKey: null, workspace: '/sb' } })
    const workspaces = { list: { getSnapshot: () => ws, subscribe: () => () => {} }, create: async () => ({}) }
    const sessions = { list: { getSnapshot: () => snap.v, subscribe: () => () => {} } }
    const { ctx } = recordingCtx()
    ctx.inject = (deps, fn) => { fn({ ...ctx, workspaces, uiWorkspace, sessions }); return () => {} }
    plugin.apply(ctx)
  }
  // The list is still pending (DSH's state on a reload): nothing is opened or made until it is ready.
  const snap = { v: { phase: 'pending', byId: {} } }
  const opened = []; const started = []
  boot(snap, { mainReference: { sessionId: 'a' }, openSession: (id) => opened.push(id), startSession: (id) => started.push(id) })
  await wait(250)
  assert.deepEqual(started, [])
  assert.deepEqual(opened, [])
  snap.v = { phase: 'ready', byId: { a: { id: 'a' } } }
  await wait(250)
  assert.deepEqual(opened, ['a'])
  assert.deepEqual(started, [])
  // A new home: the view still shows the old chat for a moment; that id is not stored as the home.
  store.set('haxjobs.home.v1', 'gone')
  const ui = { mainReference: { sessionId: 'old' }, openSession: () => {}, startSession: () => { setTimeout(() => { ui.mainReference = { sessionId: 'new2' } }, 150) } }
  boot({ v: { phase: 'ready', byId: { a: { id: 'a' } } } }, ui)
  await wait(80)
  assert.equal(store.get('haxjobs.home.v1'), 'gone')
  await wait(400)
  assert.equal(store.get('haxjobs.home.v1'), 'new2')
})

// Plan 017g slice 2: the canvas.
test('017g S2: mdBlocks draws headings, list items and paragraphs, and drops comments', () => {
  const { mdBlocks } = loadClient().shape
  const text = '# Why it fits\n\nVigilis ran on it. <!-- claims: a b -->\nSecond line.\n\n- one\n* two <!-- claims: c -->\n\n<!-- public: x -->\n## Next'
  assert.deepEqual(plain(mdBlocks(text)), [
    { t: 'h', level: 1, text: 'Why it fits' },
    { t: 'p', text: 'Vigilis ran on it. Second line.' },
    { t: 'li', text: 'one' },
    { t: 'li', text: 'two' },
    { t: 'h', level: 2, text: 'Next' },
  ])
  assert.deepEqual(plain(mdBlocks('')), [])
})

test('017g S2: canvasStack opens once per item, steps back, and closes', () => {
  const { canvasStack } = loadClient().shape
  const a = { app_id: 'a' }; const b = { app_id: 'b' }
  let s = canvasStack([], { open: a })
  s = canvasStack(s, { open: { app_id: 'a' } })
  assert.equal(s.length, 1)
  s = canvasStack(s, { open: b })
  assert.deepEqual(plain(s.map((x) => x.app_id)), ['a', 'b'])
  s = canvasStack(s, { back: true })
  assert.deepEqual(plain(s.map((x) => x.app_id)), ['a'])
  assert.deepEqual(plain(canvasStack(s, { back: true })), [])
  assert.deepEqual(plain(canvasStack([a, b], { close: true })), [])
})

test('017g S2: paperOrder leads with what the pin is asking about', () => {
  const { paperOrder } = loadClient().shape
  const papers = ['SEND.md', 'fit.md', 'interview.md', 'cv.md', 'cover.md', 'answers.md', 'posting.md'].map((name) => ({ name }))
  assert.deepEqual(plain(paperOrder('go_ahead', papers).map((p) => p.name)), ['SEND.md', 'fit.md', 'cv.md', 'cover.md', 'answers.md', 'posting.md', 'interview.md'])
  assert.deepEqual(plain(paperOrder('your_turn', papers).map((p) => p.name)).slice(0, 3), ['interview.md', 'posting.md', 'fit.md'])
  assert.deepEqual(plain(paperOrder('other', papers).map((p) => p.name)), papers.map((p) => p.name))
})

test('017g S2: mdBlocks reads a table into rows, header first, without the rule line', () => {
  const { mdBlocks } = loadClient().shape
  const text = 'Fields:\n\n| Field | Answer |\n| --- | --- |\n| Name | from the model |\n| Pay | Open to discussion |\n\nAfter.'
  assert.deepEqual(plain(mdBlocks(text)), [
    { t: 'p', text: 'Fields:' },
    { t: 'table', rows: [['Field', 'Answer'], ['Name', 'from the model'], ['Pay', 'Open to discussion']] },
    { t: 'p', text: 'After.' },
  ])
})

test('017g S2: what the canvas shows survives a reload, as DSH keeps the tab open', () => {
  const store = new Map()
  const localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) }
  const first = loadClient({ localStorage })
  const { ctx } = recordingCtx()
  ctx.inject = (deps, fn) => { fn({ ...ctx, sidebarRight: { openTab: () => {} }, sidebarRightTabs: { register: () => () => {} } }); return () => {} }
  first.apply(ctx)
  first.openCanvas({ app_id: '2026-11-30-a', title: 'A', kind: 'go_ahead' })
  const again = loadClient({ localStorage })
  const r2 = recordingCtx()
  again.apply(r2.ctx)
  const hooks = r2.calls.register.find((c) => c.opts.name === 'sidebar.right.pane.tab').opts.inject().hooks
  assert.deepEqual(plain(hooks.canvas.getSnapshot()), [{ app_id: '2026-11-30-a', title: 'A', kind: 'go_ahead' }])
  localStorage.setItem('haxjobs.canvas.v1', 'not json')
  const third = loadClient({ localStorage })
  const r3 = recordingCtx()
  third.apply(r3.ctx)
  assert.deepEqual(plain(r3.calls.register.find((c) => c.opts.name === 'sidebar.right.pane.tab').opts.inject().hooks.canvas.getSnapshot()), [])
})

// Plan 017g slice 3: cards in the thread.
const S3_CAMPAIGN = {
  today: {
    consultations: [{ id: '2026-11-30-incident-founders-associate-product', app_id: '2026-11-30-incident-founders-associate-product', kind: 'go_ahead', kind_label: 'Go ahead?', title: 'incident.io, Founders Associate (Product)', why: 'Loosely defined problems.', when: 'By midnight', answers: [{ label: 'Send it', reply: 'I name it.', primary: true }] }],
    more: [{ id: '2026-11-30-kroo-junior-data-protection-analyst', app_id: '2026-11-30-kroo-junior-data-protection-analyst', kind: 'go_ahead', kind_label: 'Go ahead?', title: 'Kroo, Junior Data Protection Analyst', answers: [] }],
  },
  next: { steps: [
    { app_id: '2026-11-30-incident-founders-associate-product', state: 'to_send', step: 'APPLY: send it' },
    { app_id: '2026-12-01-monzo-anaplan-support-analyst', state: 'to_send', step: 'APPLY: draft and pack it' },
    { app_id: '2026-11-30-a', state: 'waiting', step: 'sent' },
  ] },
}

test('017g S3: turnText joins the turn\'s reply text, without reasoning or other turns', () => {
  const { turnText } = loadClient().shape
  const nodes = [
    { kind: 'user', turn: 1, seq: 1 },
    { kind: 'assistant', turn: 1, seq: 5, blocks: [{ kind: 'reasoning', text: 'think 2026-11-30-a' }, { kind: 'text', text: 'First.' }] },
    { kind: 'tool-result', turn: 1, seq: 6, content: '2026-11-30-a' },
    { kind: 'assistant', turn: 1, seq: 9, blocks: [{ kind: 'text', text: 'Second.' }] },
    { kind: 'assistant', turn: 2, seq: 20, blocks: [{ kind: 'text', text: 'Other turn.' }] },
  ]
  assert.equal(turnText(nodes, 1), 'First.\n\nSecond.')
  assert.equal(turnText(undefined, 1), '')
})

test('017g S3: roleCards finds roles by id or exact title, once each, at most three, only known ones', () => {
  const { roleCards } = loadClient().shape
  const text = 'Look at INCIDENT.IO, founders associate (product) first. Then 2026-12-01-monzo-anaplan-support-analyst, and 2026-11-30-incident-founders-associate-product again. 2026-11-30-ab is unknown; 2026-11-30-zzz too.'
  const cards = plain(roleCards(text, S3_CAMPAIGN))
  assert.deepEqual(cards.map((c) => c.app_id), ['2026-11-30-incident-founders-associate-product', '2026-12-01-monzo-anaplan-support-analyst'])
  assert.equal(cards[0].kind_label, 'Go ahead?', 'a consultation wins over a next step')
  assert.equal(cards[0].answers.length, 1)
  assert.equal(cards[1].step, 'APPLY: draft and pack it')
  assert.equal(cards[1].title, 'Monzo anaplan support analyst')
  assert.deepEqual(plain(roleCards('only 2026-11-30-ab here', S3_CAMPAIGN)), [], 'a longer id does not match a shorter one')
  const many = '2026-11-30-incident-founders-associate-product 2026-11-30-kroo-junior-data-protection-analyst 2026-12-01-monzo-anaplan-support-analyst 2026-11-30-a'
  assert.equal(roleCards(many, S3_CAMPAIGN).length, 3)
  assert.deepEqual(plain(roleCards('', S3_CAMPAIGN)), [])
  assert.deepEqual(plain(roleCards('2026-11-30-a', {})), [])
})

test('017g S3: humanStep drops the system prefix from a next step', () => {
  const { humanStep } = loadClient().shape
  assert.equal(humanStep('APPLY: draft and pack it'), 'Draft and pack it')
  assert.equal(humanStep('reply: an interview. Prepare it'), 'An interview. Prepare it')
  assert.equal(humanStep('sent 2026-11-19, no reply'), 'Sent 2026-11-19, no reply')
  assert.equal(humanStep(''), '')
})

// Owner, 2026-12-03: "always fold the pins". They open folded to one line; the person opens them.
test('017g: pinsFolded says how many and the first one, in one line', () => {
  const { pinsView, pinsFolded } = loadClient().shape
  const now = new Date('2026-12-03T15:00:00Z')
  const v = pinsView({ person: 'Sam', consultations: [{ id: 'a', title: 'incident.io, Founders Associate (Product)', when: 'By midnight', due: '2026-12-04T00:00:00Z' }], more: [], more_total: 3 }, now)
  assert.equal(pinsFolded(v), 'Next: incident.io, Founders Associate (Product), by midnight')
  assert.equal(pinsFolded(pinsView({ consultations: [{ id: 'b', title: 'Call back' }], more: [], more_total: 0 }, now)), 'Next: Call back')
  assert.equal(pinsFolded(pinsView({ consultations: [], more: [], more_total: 0 }, now)), null)
})

test('Plan 018 slice 4: the shell no longer takes the composer seat; it answers the fork composer\'s start-chat event', () => {
  const plugin = loadClient()
  const { ctx, calls } = recordingCtx()
  plugin.apply(ctx)
  assert.equal(calls.register.find((c) => c.opts.name === 'conversation.composer.bar'), undefined)
  assert.match(SRC, /window\.addEventListener\('haxjobs:start-chat', onStart\)/)
  assert.doesNotMatch(SRC, /function Composer\(/)
})


// ---- 017i: the window's own helpers ----

test('017i: openCount counts every open consultation once, and roleName reads the timeline index', () => {
  const { openCount, roleName } = loadClient().shape
  assert.equal(openCount(null), 0)
  // more_total is what lies past the first four (hj today), shown or not; 017k: what was answered today is not open.
  assert.equal(openCount({ consultations: [{}, {}], more: [{}], more_total: 9 }, {}), 11)
  assert.equal(openCount({ consultations: [{}], more: [{}, {}] }, {}), 3)
  assert.equal(openCount({ consultations: [{ id: 'a' }, { id: 'b' }], more: [{ id: 'c' }], more_total: 1 }, { b: '2026-12-07T10:00:00Z' }), 2)
  assert.equal(roleName('2026-11-23-anabas-evening-cleaning-operative-va2895', { '2026-11-23-anabas-evening-cleaning-operative-va2895': { company: 'Anabas', role: 'Evening Cleaning Operative' } }), 'Anabas, Evening Cleaning Operative')
  assert.equal(roleName('2026-11-23-anabas-evening-cleaning-operative-va2895'), 'Anabas evening cleaning operative')
})

test('017i: reportText is a sentence, and shortStep leaves one short line', () => {
  const { reportText, shortStep } = loadClient().shape
  assert.equal(reportText({ roles: { found: 0 }, replies: { total: 7, interviews: ['OCS'], rejections: [] } }), '7 replies came in (1 interview).')
  assert.equal(reportText({ roles: { found: 3 }, replies: { total: 0 } }), 'I read 3 new adverts.')
  assert.equal(shortStep('reply: an interview, by 2026-12-07T12:00. Prepare it with the owner (the mail has it)'), 'An interview')
  assert.equal(shortStep('past the 72-hour deadline (2026-11-29 00:00 UTC): send it if the owner names it'), 'Past the 72-hour deadline')
})

// ---- Plan 017j: the conversation is the app's own ----

test('017j: every hj tool the MCP server offers has words, and writes are told from reads', () => {
  const { hjSay, hjTools } = loadClient().shape
  const mcp = readFileSync(join(import.meta.dirname, '..', '..', '..', '..', 'hj', 'bin', 'hj-mcp.mjs'), 'utf8')
  const offered = [...new Set([...mcp.matchAll(/name: '([a-z_]+)'/g)].map((m) => m[1]))]
  assert.ok(offered.length > 40, 'the server lists its tools')
  const words = new Set(hjTools())
  for (const t of offered) assert.ok(words.has(t), `${t} has words`)
  assert.deepEqual(plain(hjSay('mcp__hj__timeline_add', { app_id: '2026-12-01-kroo-backend-engineer', event: 'application/submitted' })),
    { say: 'Wrote to your timeline: sent: Kroo backend engineer', write: true })
  assert.deepEqual(plain(hjSay('mcp__hj__timeline_add', { event: 'response/received', kind: 'interview' })), { say: 'Wrote to your timeline: an interview invitation', write: true })
  assert.deepEqual(plain(hjSay('mcp__hj__model_get', { path: 'preference/location' })), { say: 'Read your record: location', write: false })
  assert.deepEqual(plain(hjSay('mcp__hj__brand_new_tool', {})), { say: 'brand new tool', write: false }, 'an unknown tool keeps its own name, never invented words')
  for (const t of hjTools()) assert.equal(typeof hjSay(`mcp__hj__${t}`, {}).say, 'string', t)
})

test('017j: the receipt folds repeated writes into one line and keeps the role for its dossier', () => {
  const { receiptLines } = loadClient().shape
  const lines = plain(receiptLines([
    { tool: 'timeline_add', args: { app_id: '2026-12-01-kroo-x', event: 'application/submitted' } },
    { tool: 'timeline_add', args: { app_id: '2026-12-01-kroo-x', event: 'application/submitted' } },
    { tool: 'model_set', args: { path: 'person/contact' } },
  ]))
  assert.deepEqual(lines, [{ say: 'Wrote to your timeline: sent: Kroo x', app_id: '2026-12-01-kroo-x' }, { say: 'Changed your record: contact', app_id: null }])
  assert.deepEqual(plain(receiptLines(undefined)), [])
})

test('017j: a role fence takes ids one per line, comma-separated or as JSON, and drops anything that is not a role', () => {
  const { parseRoleIds } = loadClient().shape
  assert.deepEqual(plain(parseRoleIds('2026-12-01-kroo-x\n2026-12-02-acme-y\n2026-12-01-kroo-x')), ['2026-12-01-kroo-x', '2026-12-02-acme-y'])
  assert.deepEqual(plain(parseRoleIds('["2026-12-01-kroo-x", "../etc"]')), ['2026-12-01-kroo-x'])
  assert.deepEqual(plain(parseRoleIds('{"app_id": "2026-12-01-kroo-x"}')), ['2026-12-01-kroo-x'])
  assert.deepEqual(plain(parseRoleIds('rm -rf /')), [])
})

test('017j: a choice fence needs two to five answers, from JSON or "- " lines', () => {
  const { parseChoice } = loadClient().shape
  assert.deepEqual(plain(parseChoice('{"question":"Send Kroo today?","options":["Send it","Hold it","Not for me"]}')), { question: 'Send Kroo today?', options: ['Send it', 'Hold it', 'Not for me'] })
  assert.deepEqual(plain(parseChoice('Which CV goes to Plaid?\n- Analysis\n- Support\n- Support')), { question: 'Which CV goes to Plaid?', options: ['Analysis', 'Support'] })
  assert.equal(parseChoice('Just a question?\n- only one'), null)
  assert.equal(plain(parseChoice(JSON.stringify({ question: 'q', options: ['a', 'b', 'c', 'd', 'e', 'f'] }))).options.length, 5)
})

test('B2: one table names the views, and a body it cannot read stays the code block', () => {
  const { views, parseView } = loadClient().shape
  assert.deepEqual(plain(views()), ['role', 'choice', 'deck', 'roles', 'pack', 'preview', 'schedule'])
  assert.deepEqual(plain(parseView('role', '2026-12-01-kroo-x')), { ids: ['2026-12-01-kroo-x'] })
  assert.deepEqual(plain(parseView('role', '["2026-12-01-kroo-x", "../etc"]')), { ids: ['2026-12-01-kroo-x'] })
  assert.equal(parseView('role', 'rm -rf /'), null)
  assert.equal(parseView('role', ''), null)
  assert.deepEqual(plain(parseView('choice', '{"question":"q","options":["a","b"]}')), { question: 'q', options: ['a', 'b'] })
  assert.deepEqual(plain(parseView('choice', 'Which CV?\n- Analysis\n- Support')), { question: 'Which CV?', options: ['Analysis', 'Support'] })
  assert.equal(parseView('choice', 'junk'), null)
  assert.equal(parseView('not-a-view', 'x'), undefined)
})

test('B3: the deck shows todays consultations in their order, without the answered or the put-Later ones', () => {
  const { deckCards } = loadClient().shape
  const a = { id: 'a' }, b = { id: 'b' }, c = { id: 'c' }, d = { id: 'd' }
  const today = { consultations: [a, b, c], more: [d] }
  assert.deepEqual(plain(deckCards(today, { day: '2026-12-11' })).map((x) => x.id), ['a', 'b', 'c'])
  assert.deepEqual(plain(deckCards(today, { sent: { b: true }, day: '2026-12-11' }).map((x) => x.id)), ['a', 'c'])
  assert.deepEqual(plain(deckCards(today, { choices: { 'deck:c:2026-12-11': 'Later' }, day: '2026-12-11' }).map((x) => x.id)), ['a', 'b'])
  assert.deepEqual(plain(deckCards(today, { choices: { 'deck:c:2026-12-12': 'Later' }, day: '2026-12-11' }).map((x) => x.id)), ['a', 'b', 'c'], 'Later comes back the next day')
  assert.deepEqual(plain(deckCards({}, { day: '2026-12-11' })), [])
})

test('B3: the deck takes the cards own primary and dismiss answers', () => {
  const { primaryAnswer, dismissAnswer } = loadClient().shape
  const card = { answers: [{ label: "I've done it", reply: 'done', primary: true }, { label: 'Tomorrow', reply: null }, { label: "Can't make it", reply: 'ask for another slot' }] }
  assert.equal(plain(primaryAnswer(card)).label, "I've done it")
  assert.equal(plain(dismissAnswer(card)).label, "Can't make it")
  assert.equal(dismissAnswer({ answers: [plain(primaryAnswer(card))] }), null, 'no dismiss answer when the card has only one')
  assert.equal(dismissAnswer({ answers: [{ label: 'Tomorrow', reply: null, primary: false }] }), null)
  assert.equal(primaryAnswer({ answers: [] }), null)
})

test('B3: the preview is what the action sends, values only, from the roles papers', () => {
  const { sendRows, previewRows } = loadClient().shape
  const send = ['# SEND: OCS, Cleaning Operative', '', '## Fields', '', '| Field | Value | Bank |', '|---|---|---|', '| Name | Sam | p01 |', '| CV | `send/Sam_CV.pdf` | |', '| Right to work | Yes | a03 |', '| What is your notice period? | Immediately | d01 |', '| Salary expectations | Open to discussion | f01 |', ''].join('\n')
  const rows = plain(sendRows(send))
  assert.deepEqual(rows.map((r) => r.label), ['Name', 'CV', 'Right to work', 'What is your notice period?', 'Salary expectations'])
  const preview = plain(previewRows([
    { name: 'SEND.md', text: send },
    { name: 'answers.md', text: '- One? Yes\n- Two? No\n- Three? Maybe' },
    { name: 'cover.md', text: '# A note\n<!-- claims: x -->A short note about the work.' },
  ]))
  assert.deepEqual(preview.map((r) => r.label), ['CV', 'Right to work', 'Start', 'Pay', 'Answers', 'Message'])
  assert.equal(preview[0].value, 'Sam_CV.pdf')
  assert.equal(preview[4].value, '3 ready')
  assert.equal(preview[5].value, 'A short note about the work.')
  assert.deepEqual(plain(previewRows([])), [])
})

test('B2: local choices are one store keyed kind:id:day, and null clears one', () => {
  const plugin = loadClient()
  const { viewKey, viewChoices, setViewChoice } = plugin.shape
  assert.equal(viewKey('deck', 'abc', '2026-12-11'), 'deck:abc:2026-12-11')
  assert.equal(viewKey('choice', 'x', '*'), 'choice:x:*')
  assert.deepEqual(plain(viewChoices()), {})
  setViewChoice('deck', 'abc', 'Later', { day: '2026-12-11' })
  assert.deepEqual(plain(viewChoices()), { 'deck:abc:2026-12-11': 'Later' })
  setViewChoice('deck', 'abc', null, { day: '2026-12-11' })
  assert.deepEqual(plain(viewChoices()), {})
})

test('C1: the sidebar pins conversations and keeps the rest newest first', () => {
  const { sidebarChats, togglePin } = loadClient().shape
  const rows = [{ id: 'a', title: 'One' }, { id: 'b', title: 'Two' }, { id: 'c', title: 'Three' }]
  assert.deepEqual(plain(sidebarChats(rows, [])), { pinned: [], recents: rows })
  assert.deepEqual(plain(sidebarChats(rows, ['c'])).pinned.map((r) => r.id), ['c'])
  assert.deepEqual(plain(sidebarChats(rows, ['c'])).recents.map((r) => r.id), ['a', 'b'])
  assert.deepEqual(plain(sidebarChats(rows, ['gone', 'b'])).pinned.map((r) => r.id), ['b'], 'a gone pin is left out')
  assert.deepEqual(plain(sidebarChats(rows, [], 2)).recents.map((r) => r.id), ['a', 'b'])
  assert.deepEqual(plain(togglePin([], 'a')), ['a'])
  assert.deepEqual(plain(togglePin(['a', 'b'], 'a')), ['b'])
  assert.equal(togglePin(Array.from({ length: 12 }, (_, i) => `s${i}`), 'new').length, 12)
  assert.equal(plain(togglePin(Array.from({ length: 12 }, (_, i) => `s${i}`), 'new'))[0], 'new')
})

test('B5: the checklist is only for its own turn, and reads Hax\'s step states', () => {
  const { taskView } = loadClient().shape
  const task = { turn: 3, running: true, steps: [
    { text: 'Read the brief', status: 'completed' },
    { text: 'Find the roles', status: 'in_progress' },
    { text: 'Write the shortlist', status: 'pending' },
    { text: 'Check the board', status: 'failed' },
  ] }
  const v = plain(taskView(task, 3))
  assert.equal(v.running, true)
  assert.equal(v.done, 1)
  assert.equal(v.total, 4)
  assert.deepEqual(v.steps.map((s) => s.status), ['completed', 'in_progress', 'pending', 'failed'])
  assert.equal(taskView(task, 2), null, 'another turn shows nothing')
  assert.equal(taskView({ ...task, steps: [] }, 3), null)
  assert.equal(taskView(undefined, 3), null)
  assert.equal(plain(taskView({ ...task, turn: '3', running: false }, 3)).running, false)
})

test('B4: the roles list takes a title and up to eight ids, and nothing else', () => {
  const { parseRolesList } = loadClient().shape
  const code = ['# Worth a look', '2026-12-01-kroo-x', '2026-12-02-acme-y', 'not-an-id'].join('\n')
  assert.deepEqual(plain(parseRolesList(code)), { title: 'Worth a look', ids: ['2026-12-01-kroo-x', '2026-12-02-acme-y'] })
  assert.deepEqual(plain(parseRolesList('2026-12-01-kroo-x')), { title: '', ids: ['2026-12-01-kroo-x'] })
  const many = Array.from({ length: 10 }, (_, i) => `2026-12-0${(i % 9) + 1}-role-${i}`).join('\n')
  assert.equal(parseRolesList(many).ids.length, 8)
  assert.equal(parseRolesList('junk'), null)
})

test('B4: a preview names one role and optionally one group; a schedule names a window in days', () => {
  const { parsePreview, parseSchedule } = loadClient().shape
  assert.deepEqual(plain(parsePreview('2026-12-01-kroo-x')), { appId: '2026-12-01-kroo-x', group: null })
  assert.deepEqual(plain(parsePreview('2026-12-01-kroo-x', 'answers')), { appId: '2026-12-01-kroo-x', group: 'answers' })
  assert.equal(parsePreview('junk'), null)
  assert.deepEqual(plain(parseSchedule('3')), { days: 3 })
  assert.deepEqual(plain(parseSchedule('', '5')), { days: 5 })
  assert.deepEqual(plain(parseSchedule('')), { days: 2 })
  assert.equal(parseSchedule('soon'), null)
  assert.deepEqual(plain(parseSchedule('99')), { days: 31 })
})

test('B4: the schedule keeps the next days soonest first, from today, with today flagged', () => {
  const { scheduleRows } = loadClient().shape
  const now = new Date('2026-12-11T19:00:00Z')
  const next = { steps: [
    { app_id: '2026-12-02-acme-y', due: '2026-12-18T00:00:00Z', step: 'outside the window' },
    { app_id: '2026-12-01-kroo-x', due: '2026-12-12T00:00:00Z', step: 'reply: an interview. Prepare it.' },
    { app_id: '2026-12-03-beta-z', due: '2026-12-10T17:00:00Z', step: 'yesterday, left out' },
    { app_id: '2026-12-04-gamma-w', due: '2026-12-11T17:00:00Z', step: 'shift: 17:00 to 22:00' },
  ] }
  const rows = plain(scheduleRows(next, { days: 2, now }))
  assert.deepEqual(rows.map((r) => r.app_id), ['2026-12-04-gamma-w', '2026-12-01-kroo-x'])
  assert.equal(rows[0].today, true)
  assert.equal(rows[0].overdue, false, 'today is not late')
  assert.equal(rows[1].today, false)
  assert.equal(rows[1].step, 'An interview')
  assert.deepEqual(plain(scheduleRows({}, { days: 2, now })), [])
})

test('B4: a preview shows CV, answers and message as groups of values', () => {
  const { previewGroups } = loadClient().shape
  const groups = plain(previewGroups([
    { name: 'SEND.md', text: ['## Fields', '| Field | Value |', '|---|---|', '| CV | `send/CV.pdf` |'].join('\n') },
    { name: 'answers.md', text: '- Why this role? Because.\n- Notice? Immediately.' },
    { name: 'cover.md', text: '# Note\n<!-- claims: x -->Two lines about the work.' },
  ]))
  assert.deepEqual(groups.map((g) => g.id), ['cv', 'answers', 'message'])
  assert.deepEqual(groups[0].rows, ['CV.pdf'])
  assert.equal(groups[1].rows.length, 2)
  assert.equal(groups[1].rows[0].a, 'Why this role? Because.')
  assert.equal(groups[2].rows[0], 'Two lines about the work.')
  assert.deepEqual(plain(previewGroups([])), [])
  const pairs = plain(loadClient().shape.answerPairs(['## Sponsorship needed now', 'Yes <!-- claims: person/right-to-work -->', '## Notice period', 'Immediately'].join('\n')))
  assert.deepEqual(pairs, [{ q: 'Sponsorship needed now', a: 'Yes' }, { q: 'Notice period', a: 'Immediately' }])
})

test('C2: roles group by their profile through from_tracks, never a title guess', () => {
  const { profileOfTrack, roleLines, holdRows, savedList } = loadClient().shape
  const profiles = [
    { id: 'ai-agents', name: 'AI and agent engineering', from_tracks: ['t_ai', 't_ai_ops'] },
    { id: 'software', name: 'Software engineering', from_tracks: ['t_backend'] },
  ]
  assert.equal(plain(profileOfTrack(profiles, 't_backend')).id, 'software')
  assert.equal(profileOfTrack(profiles, 't_unknown'), null)
  const roles = { roles: {
    a: { app_id: 'a', company: 'A', role: 'AI', verdict: 'APPLY', track: 't_ai', first_seen_at: '2026-12-01' },
    b: { app_id: 'b', company: 'B', role: 'Backend', verdict: 'MAYBE', track: 't_backend', first_seen_at: '2026-12-02' },
    c: { app_id: 'c', company: 'C', role: 'Old', verdict: 'APPLY', track: 't_ai', submitted: true },
    d: { app_id: 'd', company: 'D', role: 'No', verdict: 'SKIP', track: 't_ai' },
    e: { app_id: 'e', company: 'E', role: 'Lost', verdict: 'APPLY', track: 'gone' },
  } }
  const lines = plain(roleLines(roles, profiles))
  assert.deepEqual(lines.map((l) => [l.id, l.roles.map((r) => r.app_id)]), [['ai-agents', ['a']], ['software', ['b']]])
  assert.deepEqual(plain(holdRows([{ id: 'd', since: '2026-12-03' }], roles)).map((r) => [r.app_id, r.company, r.role]), [['d', 'D', 'No']])
  assert.deepEqual(plain(savedList([{ id: 's1' }])), [{ id: 's1' }])
  assert.deepEqual(plain(savedList({ saves: [{ id: 's2' }] })), [{ id: 's2' }])
  assert.deepEqual(plain(savedList(undefined)), [])
})

test('C2: people group by company, the fullest first', () => {
  const { peopleGroups } = loadClient().shape
  const groups = plain(peopleGroups({ contacts: [
    { id: '1', name: 'Ada', role: 'Engineer', company: 'Kroo' },
    { id: '2', name: 'Bea', role: 'Recruiter', company: 'Kroo' },
    { id: '3', name: 'Cal', role: 'Manager', company: 'Acme' },
  ] }))
  assert.deepEqual(groups.map((g) => [g.company, g.people.length]), [['Kroo', 2], ['Acme', 1]])
  assert.deepEqual(groups[0].people.map((p) => p.name), ['Ada', 'Bea'])
  assert.deepEqual(plain(peopleGroups(undefined)), [])
})

test('C4: the modelling plan\'s proposed rules come with their index and answer', () => {
  const { proposalsOf } = loadClient().shape
  const modelling = { plan: { proposed_rules: [
    { text: 'A role asking for a degree is a SKIP', why: 'It has never got past that', raised_by: 'hax', answer: null },
    { text: 'A role below the pay floor is a SKIP', why: 'The floor', raised_by: 'hax', answer: 'yes', words: 'yes, that is right' },
  ] } }
  const out = plain(proposalsOf(modelling))
  assert.equal(out.rules.length, 2)
  assert.equal(out.rules[0].index, 0)
  assert.equal(out.rules[0].answer, null)
  assert.equal(out.rules[1].answer, 'yes')
  assert.equal(out.rules[1].words, 'yes, that is right')
  assert.deepEqual(plain(proposalsOf(null)), { plan: null, rules: [] })
  assert.deepEqual(plain(proposalsOf({ plan: null })), { plan: null, rules: [] })
  assert.deepEqual(plain(proposalsOf({ plan: { proposed_rules: [] } })), { plan: { proposed_rules: [] }, rules: [] })
})

test('C4: a gap becomes a plain question, and the bank answer is the fact it names', () => {
  const { gapQuestion, bankAnswer } = loadClient().shape
  assert.equal(gapQuestion({ label: 'No employed analytics role' }), 'What can you tell Hax about employed analytics role?')
  assert.match(gapQuestion({ label: 'No BI or warehouse tools (Looker, Tableau); Excel is unknown' }), /^What can you tell Hax about BI or warehouse tools\?$/)
  assert.match(gapQuestion({ label: 'No commerce work in the model; other' }), /^What can you tell Hax about commerce work\?$/)
  assert.equal(gapQuestion({}), 'What can you tell Hax?')
  const profile = { sections: [{ id: 'identity', facts: [{ path: 'person/identity.full_name', label: 'Name', display: 'Sam Okafor', value: 'Sam Okafor' }] }] }
  assert.equal(bankAnswer({ answer_from: ['person/identity.full_name'] }, profile), 'Sam Okafor')
  assert.equal(bankAnswer({ answer_from: ['person/unknown'] }, profile), 'Hax writes it for each form')
  assert.equal(bankAnswer({ answer_from: ['person/identity.full_name'] }, { sections: [{ id: 'x', facts: [{ path: 'person/identity.full_name', display: 'x', value: 'x', usage: 'history_only' }] }] }), 'Hax writes it for each form')
})

test('C3: You names every section in the person\'s words and never shows a path', () => {
  const plugin = loadClient()
  const ids = plugin.shape.youNav().flatMap((g) => g.items.map(([id]) => id))
  for (const id of ['overview', 'work', 'projects', 'skills', 'education', 'lines', 'rtw', 'when', 'where', 'pay', 'answers', 'may', 'accounts', 'notify', 'appearance']) assert.ok(ids.includes(id), id)
  const profile = { sections: [{ id: 'evidence', facts: [
    { path: 'experience/vigilis', label: 'Vigilis', display: 'Vigilis · Operations lead · 2024 to now', value: { title: 'Operations lead' } },
    { path: 'person/contact.phone', label: 'Phone', display: 'Number: 123', value: { number: '123' }, usage: 'form_only' },
    { path: 'skill/python', label: 'Python', display: 'Python', value: { name: 'Python', kind: 'language' } },
  ] }] }
  const facts = plain(plugin.shape.youFacts(profile))
  assert.deepEqual(facts.map((f) => f.section), ['evidence', 'evidence', 'evidence'])
  assert.equal(plugin.shape.factText(facts[0]), 'Vigilis · Operations lead · 2024 to now')
  assert.equal(plugin.shape.factText(facts[1]), 'Kept private')
  assert.equal(plugin.shape.factsUnder(profile, 'skill/').length, 1)
  assert.ok(!plugin.shape.youNav().some((g) => g.items.some(([, t]) => /[/.]/.test(t) && t.includes('/'))))
})

test('C3: a list edits as one item per line, and an edit carries the value the page showed', () => {
  const { factEditText, editPayload, askPayload, editOutcome, sectionEmpty } = loadClient().shape
  const list = { path: 'preference/location.places', label: 'Places', display: 'London · Croydon', value: ['London', 'Croydon'], meaning: 'Where Hax looks.' }
  assert.equal(factEditText(list), 'London\nCroydon')
  assert.deepEqual(plain(editPayload(list, 'London\nCroydon\nWatford')), { op: 'edit_fact', path: 'preference/location.places', value: 'London\nCroydon\nWatford', expect: ['London', 'Croydon'], words: 'Changed by hand in You: London Croydon Watford' })
  assert.deepEqual(plain(askPayload(list, 'Make it London only')), { op: 'change_fact', path: 'preference/location.places', ask: 'Make it London only' })
  assert.equal(editOutcome({ ok: true, now: 'Watford' }, 'Watford', 'London').state, 'saved')
  const changed = plain(editOutcome({ ok: false, changed: true, current: 'Croydon' }, 'Watford', 'London'))
  assert.equal(changed.state, 'changed'); assert.equal(changed.value, 'Croydon'); assert.equal(changed.keep, 'Watford')
  const busy = plain(editOutcome({ ok: false, busy: true }, 'Watford', 'London'))
  assert.equal(busy.state, 'busy'); assert.match(busy.note, /Hax is changing your record/)
  assert.equal(busy.keep, 'Watford')
  assert.equal(sectionEmpty('work'), 'Add a job and Hax can use it in your CV and your answers.')
  assert.ok(sectionEmpty('nonsense'))
})

test('017j: where a role stands is its last event that says something, in words', () => {
  const { standsLine } = loadClient().shape
  const s = plain(standsLine([
    { ts: '2026-12-01T09:00:00Z', event: 'role/scored', verdict: 'APPLY', score: 7 },
    { ts: '2026-12-02T10:00:00Z', event: 'application/submitted' },
    { ts: '2026-12-03T10:00:00Z', event: 'strategy/observed' },
  ]))
  assert.equal(s.words, 'Sent')
  assert.equal(s.event, 'application/submitted')
  assert.equal(plain(standsLine([{ ts: '2026-12-01T09:00:00Z', event: 'role/scored', verdict: 'APPLY', score: 7 }])).words, 'Scored apply, 7')
  assert.equal(standsLine([]), null)
})

test('017j: apply fills the tool rows, the receipt, the two fences and the empty chat', () => {
  const plugin = loadClient({ __HAXJOBS_CONFIG__: { appName: 'X', held: [], callKey: null, workspace: '/sb' } })
  const { ctx, calls } = recordingCtx()
  plugin.apply(ctx)
  const names = calls.register.map((r) => r.opts?.name)
  const reg = (name, pick) => calls.register.filter((r) => r.opts?.name === name).map((r) => pick(r.opts))
  assert.ok(reg('tool.call.toolview', (d) => d.key).includes('mcp__hj__timeline_add'))
  assert.ok(reg('tool.call.toolview', (d) => d.key).every((k) => k.startsWith('mcp__hj__') || k === 'todo_write'))
  assert.ok(reg('tool.call.toolview', (d) => d.key).includes('todo_write'))
  assert.deepEqual(plain(reg('conversation.chat.turnTail', (d) => d.id)), ['haxjobs-task', 'haxjobs-receipt'])
  assert.deepEqual(plain(reg('conversation.chat.markdown.fence', (d) => `${d.key}:${d.id}`)), ['role:haxjobs-view-role', 'choice:haxjobs-view-choice', 'deck:haxjobs-view-deck', 'roles:haxjobs-view-roles', 'pack:haxjobs-view-pack', 'preview:haxjobs-view-preview', 'schedule:haxjobs-view-schedule'])
  // Plan 018 slice 4: no shadow of DSH's whale (its brand plugin is cut) and no priority trick for the mark.
  assert.deepEqual(plain(reg('conversation.hero.frame', (d) => d.id)), [])
  assert.deepEqual(plain(reg('conversation.hero.brand.mark', (d) => d.priority ?? null)), [null])
  assert.doesNotMatch(SRC, /_titleGroup|_heroWorkspaceRow|_fishHitbox/)
  assert.ok(names.length > 0)
})

test('017k: mdBlocks joins a list item wrapped onto indented lines, and keeps an unindented line after it a paragraph', () => {
  const { mdBlocks } = loadClient().shape
  const plain = (x) => JSON.parse(JSON.stringify(x))
  assert.deepEqual(plain(mdBlocks('- OCS is a facilities company. It sells cleaning and\n  maintenance, security and catering.\n- Second item\n\nA paragraph\nthat wraps.')), [
    { t: 'li', text: 'OCS is a facilities company. It sells cleaning and maintenance, security and catering.' },
    { t: 'li', text: 'Second item' },
    { t: 'p', text: 'A paragraph that wraps.' },
  ])
})

test('the app says bin, never hold, to the person (person rules 27)', () => {
  const shown = [...SRC.matchAll(/(['`])((?:(?!\1).)*)\1/g)].map((m) => m[2])
  assert.deepEqual(shown.filter((s) => /\bon hold\b|\bOn hold\b|Nothing is on hold/.test(s)), [])
  assert.match(SRC, /label: 'Bin'/)
})

// Plan 020 slice 5: every reply re-reads its whole conversation, so a question asked in a day-long home chat cost about
// 1M tokens (Usage 999K on 8 December). "New chat" under Talk to Hax starts a fresh home; the old one stays in history.
test('020: New chat forgets the stored home and makes a fresh one in the app\'s workspace', async () => {
  const store = new Map([['haxjobs.home.v1', 'a']])
  const localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) }
  const ws = { phase: 'ready', items: [{ workspaceId: 'w', path: '/sb', sessionIds: ['a'] }], archivedSessionIds: [] }
  const plugin = loadClient({ localStorage, __HAXJOBS_CONFIG__: { appName: 'X', held: [], callKey: null, workspace: '/sb' } })
  const workspaces = { list: { getSnapshot: () => ws, subscribe: () => () => {} }, create: async () => ({}) }
  const sessions = { list: { getSnapshot: () => ({ phase: 'ready', byId: { a: { id: 'a' } } }), subscribe: () => () => {} } }
  const cleared = []
  const ui = { mainReference: { sessionId: 'a' }, openSession: () => {}, startSession: () => {}, clearMain: () => cleared.push(1) }
  const { ctx, calls } = recordingCtx()
  ctx.inject = (deps, fn) => { fn({ ...ctx, workspaces, uiWorkspace: ui, sessions }); return () => {} }
  plugin.apply(ctx)
  await new Promise((r) => setTimeout(r, 250))
  const face = calls.register.find((c) => c.opts.name === 'sidebar').opts.inject()
  assert.equal(typeof face.newHome, 'function')
  assert.equal(face.newHome(), true)
  assert.equal(store.get('haxjobs.home.v1') ?? null, null)
  assert.ok(cleared.length >= 1)
  assert.match(SRC, /'New chat'/)
})


// ---- Plan 021: the first session in place of Today ----

test('021: the first session opens only while onboarding is unfinished, and closes at done', () => {
  const { onboardingOpen } = loadClient().shape
  assert.equal(onboardingOpen({ onboarding: { state: 'questions' } }), true)
  assert.equal(onboardingOpen({ onboarding: { state: 'done' } }), false)
  assert.equal(onboardingOpen({ onboarding: null }), false)
  assert.equal(onboardingOpen({}), false)
  assert.equal(onboardingOpen(null), false)
})

test('021: the view payload becomes the screen data: stepper states, answered questions, model groups', () => {
  const { onboardingScreen } = loadClient().shape
  const v = {
    state: 'questions', label: 'Questions', step: { step: 'Hax asks about six questions', tool: 'onboard skill' },
    questions_asked: 2, of_about: 6,
    stepper: [
      { id: 'material', label: 'Your material', current: false, past: true },
      { id: 'reading', label: 'Hax reads it', current: false, past: true },
      { id: 'questions', label: 'Questions', current: true, past: false },
      { id: 'direction', label: 'Direction', current: false, past: false },
      { id: 'first_score', label: 'First score', current: false, past: false },
    ],
    questions: [
      { n: 1, about: 'view/objective', line: 'I want a career in data.', question: 'What are you after?', open: false },
      { n: 2, about: 'person/availability', line: 'I am still at Acme.', question: 'Are you still there?', open: true },
    ],
    documents: [{ stored: 'cv.txt', read: true, bytes: 300 }],
    model: { revision: 4, items: [
      { id: 'person/identity', type: 'person', title: 'Ada Example', line: null, origin_label: 'CV says', asking: false },
      { id: 'experience/acme', type: 'experience', title: 'Business analyst', line: 'Digitised the stock records.', origin_label: 'You said', asking: true },
      { id: 'skill/sql', type: 'skill', title: 'SQL', line: null, origin_label: 'CV says', asking: false },
    ] },
    notes: [{ id: 'note-1', kind: 'thin', note: 'SQL has no example yet' }], gaps: [], profiles: [{ id: 'data-analysis', name: 'Data analysis' }], scored: 0,
  }
  const s = onboardingScreen(v)
  assert.equal(s.steps.find((x) => x.state === 'current').id, 'questions')
  assert.deepEqual(plain(s.steps.map((x) => x.state)), ['past', 'past', 'current', 'next', 'next'])
  assert.deepEqual(plain(s.questions.map((q) => q.answered)), [true, false])
  assert.deepEqual(plain(s.groups.map((g) => [g.type, g.items.length])), [['person', 1], ['experience', 1], ['skill', 1]])
  assert.equal(s.groups[1].items[0].asking, true)
  assert.equal(s.notes.length, 1)
  assert.equal(s.revision, 4)
  assert.equal(onboardingScreen(null), null)
  assert.equal(onboardingScreen({}), null)
})


// Plan 016 S2: the setup flow, from the one table of paths and questions.
const FLOW = JSON.parse(readFileSync(join(DIR, '..', '..', '..', '..', 'hj', 'lib', 'onboard-paths.json'), 'utf8'))

test('016: the setup cards follow the path, and its own questions sit after right to work', () => {
  const { onboardingScreens, onboardingAt } = loadClient().shape
  const view = {
    state: 'questions', path: 'uni', next: 'year',
    answers: { name: 'Ada', place: 'Barking', travel: '1-hour', rtw: 'yes' },
    flow: FLOW,
  }
  const screens = onboardingScreens(view)
  assert.deepEqual(plain(screens.map((s) => s.id)), ['hello', 'path', 'name', 'where', 'rtw', 'year', 'international', 'done', 'want', 'when', 'doors', 'understood', 'may', 'deck'])
  assert.equal(onboardingAt(view), 5)
  // the visa date is asked only of an international student
  const international = { ...view, answers: { ...view.answers, international: 'yes' } }
  assert.ok(onboardingScreens(international).some((s) => s.id === 'visa_until'))
  assert.ok(!screens.some((s) => s.id === 'visa_until'))
  // a school student is never asked about a visa or a year
  const school = { ...view, path: 'school', next: 'age18' }
  assert.deepEqual(plain(onboardingScreens(school).map((s) => s.id)), ['hello', 'path', 'name', 'where', 'rtw', 'age18', 'finish', 'done', 'want', 'when', 'doors', 'understood', 'may', 'deck'])
})

test('016: the first unanswered card is where a reload lands', () => {
  const { onboardingAt } = loadClient().shape
  const base = { state: 'questions', path: 'now', answers: { name: 'Ada', place: 'Barking', rtw: 'yes' }, flow: FLOW }
  assert.equal(onboardingAt({ ...base, next: 'soon' }), 5)
  assert.equal(onboardingAt({ ...base, next: 'deck' }), 13)
  assert.equal(onboardingAt({ ...base, next: 'nowhere' }), 0)
})

test('016: Here is what I understood says each answer back, with the card to edit it', () => {
  const { onboardingSummary } = loadClient().shape
  const view = {
    state: 'questions', path: 'uni',
    answers: { name: 'Ada', place: 'Barking', travel: '1-hour', rtw: 'yes', want: ['analysis', 'support'], when: 'part-time', start: 'now', doors: ['food-hygiene'] },
    flow: FLOW,
  }
  const rows = plain(onboardingSummary(view))
  assert.deepEqual(rows.map((r) => r.id), ['path', 'where', 'rtw', 'want', 'when', 'doors'])
  assert.equal(rows[0].text, 'At university')
  assert.equal(rows[1].text, 'In Barking, 1 hour away')
  assert.equal(rows[2].text, 'Yes')
  assert.match(rows[3].text, /^Looking for Data and analysis, IT and tech support$/)
  assert.equal(rows[4].text, 'Part time, starting now')
  assert.equal(rows[5].text, 'Doors open: Food hygiene')
  // S4: the summary is built from the drafted model as well as the answers
  const withModel = { ...view, model: { revision: 20, items: [{ id: 'experience/costa' }, { id: 'education/uel' }, { id: 'skill/python' }] } }
  const more = plain(onboardingSummary(withModel))
  assert.equal(more.at(-1).id, 'done')
  assert.equal(more.at(-1).text, 'From your CV I read 1 job, your course, 1 more things')
})

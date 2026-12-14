// Plan 029: the app's own tests. The window is the prototype's React tree, so these test the shaping that feeds it:
// the thread from DSH's session nodes, the sidebar's sessions, and the live data the prototype's components read.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import vm from 'node:vm'

const DIR = join(import.meta.dirname, '..', 'haxjobs-shell')
const SRC = readFileSync(join(DIR, 'client.js'), 'utf8')
const plain = (v) => JSON.parse(JSON.stringify(v))

function loadClient(extra = {}, globals = {}) {
  let mod
  const window = { __ModuleLoader__: { load: (m) => { mod = m } }, ...extra }
  const any = () => null
  const React = { __esModule: true, createElement: (...a) => a, Fragment: 'F', createContext: () => ({ Provider: 'P', Consumer: 'C' }), useContext: () => null,
    useState: (v) => [typeof v === 'function' ? v() : v, () => {}], useEffect: () => {}, useLayoutEffect: () => {}, useRef: (v) => ({ current: v }),
    useMemo: (f) => f(), useCallback: (f) => f, useReducer: (r, i) => [i, () => {}], useId: () => '', forwardRef: (f) => f, memo: (f) => f,
    Children: { toArray: (x) => Array.isArray(x) ? x : [] }, StrictMode: 'S', Suspense: 'S', cloneElement: (x) => x, isValidElement: () => true, Component: class {}, PureComponent: class {} }
  const jsx = { jsx: (...a) => a, jsxs: (...a) => a, Fragment: 'F' }
  vm.runInNewContext(SRC, { window, globalThis: window, setTimeout, clearTimeout, console, ...globals })
  assert.equal(mod.id, '@local/dsh-haxjobs-shell')
  return mod.factory((name) => name === 'react/jsx-runtime' ? jsx : React)
}

test('the app is one ModuleLoader module that answers its own shape', () => {
  const plugin = loadClient()
  assert.deepEqual(plain([...plugin.inject].sort()), ['layout', 'locale', 'slots', 'theme'])
  assert.equal(typeof plugin.apply, 'function')
  assert.equal(typeof plugin.shape.threadItems, 'function')
})

test('a thread keeps the person the session said, not the app task brief', () => {
  const { threadItems } = loadClient().shape
  const node = (kind, data, turn = 1) => ({ kind, data, location: { turn: { turn } } })
  const nodes = {
    a: node('user', { content: [{ type: 'text', text: 'What needs me today?' }] }),
    b: node('assistant', { blocks: [{ kind: 'text', text: 'One thing: the ElevenLabs role is ready.' }] }),
    c: node('tool-call', { root: { name: 'run_code', phase: 'start', argsRaw: '{"description":"Read the role"}' } }),
    d: node('user', { content: [{ type: 'text', text: 'Find and check the roles. First list your steps with todo_write, and keep the list current as you work.' }] }, 2),
  }
  const items = plain(threadItems({ order: ['a', 'b', 'c', 'd'], node: (k) => nodes[k], staticThread: { items: [] } }))
  assert.deepEqual(items.filter((i) => i.kind === 'you').map((i) => i.text), ['What needs me today?'])
  assert.equal(items.find((i) => i.kind === 'say').text, 'One thing: the ElevenLabs role is ready.')
  assert.equal(items.find((i) => i.kind === 'action').text, 'Ran a check')
  assert.equal(items.find((i) => i.kind === 'action').body.rows[0].sub, 'Read the role')
})

test('a running turn has one live row, and the page does not append its static cards', () => {
  const { threadItems } = loadClient().shape
  const staticThread = { items: [{ kind: 'card', id: 'x', answers: ['Go ahead'] }, { kind: 'say', text: 'hello' }] }
  const items = plain(threadItems({ order: [], running: true, staticThread }))
  assert.ok(items.some((i) => i.kind === 'live'))
  assert.ok(!items.some((i) => i.kind === 'card' || i.kind === 'deck'))
})

test('the sidebar shows the app workspace sessions, newest first, never a blank one', () => {
  const { chatRows, appWorkspace } = loadClient().shape
  const workspaces = { items: [{ workspaceId: 'w1', path: '/p', sessionIds: ['b', 'a', 'blank'] }], archivedSessionIds: [] }
  const list = { byId: {
    a: { id: 'a', title: 'Older', updatedAt: 1, blank: false },
    b: { id: 'b', title: 'Newer', updatedAt: 2, blank: false },
    blank: { id: 'blank', title: 'New', updatedAt: 3, blank: true },
    other: { id: 'other', title: 'Elsewhere', updatedAt: 9, blank: false },
  } }
  assert.equal(appWorkspace(workspaces.items, '/p').workspaceId, 'w1')
  assert.deepEqual(plain(chatRows({ list, workspaces, statuses: null, workspace: '/p' }).map((r) => r.title)), ['Newer', 'Older'])
})

test('the live data keeps the lines a scored role names, even before profiles.json has them', async () => {
  const mod = await import('../haxjobs-shell/app/data.js')
  mod.fill({
    onboarding: { answers: { name: 'Nia' }, flow: { lines: [{ id: 'analysis', name: 'Data and analysis' }] } },
    profiles: [{ id: 'support', name: 'IT and tech support', kind: 'office', covers: [] }],
    roles: { roles: {
      r1: { app_id: 'r1', company: 'A', role: 'Analyst', verdict: 'APPLY', first_seen_at: '2026-12-11', profile: 'analysis' },
      r2: { app_id: 'r2', company: 'B', role: 'Support', verdict: 'APPLY', first_seen_at: '2026-12-11', profile: 'support' },
    } },
    today: { consultations: [] },
    next: { steps: [{ app_id: 'r1', state: 'to_send', step: 'APPLY: pack it' }] },
  })
  assert.deepEqual(plain(mod.lines.map((l) => [l.id, l.roles.length])), [['support', 1], ['analysis', 1]])
  assert.equal(mod.person.first, 'Nia')
  assert.equal(mod.decisions.length, 1)
  assert.equal(mod.decisions[0].company, 'A')
})

test('the app bundle carries no second React and uses DSH for React', () => {
  assert.ok(SRC.includes("require('react')") || SRC.includes('require("react")'))
  assert.ok(!/node_modules\/react\/index\.js/.test(SRC))
})

// ---- Plan 011.5: Connect your email, the reconnect prompt, and the You settings place ----

test('011.5: the bundled app reads the mail status and tells connected, lapsed and pending apart', () => {
  const shape = loadClient().shape
  shape.fill({ mail: { gmail_client_ready: true, accounts: [{ label: 'apply', provider: 'gmail', connected: true, needs_reconnect: false, password_set: false }] } })
  assert.equal(shape.mailStatus(), 'connected')
  assert.equal(shape.mailConnected(), true)
  assert.equal(shape.mailNeedsReconnect(), false)
  shape.fill({ mail: { gmail_client_ready: true, accounts: [{ label: 'apply', provider: 'gmail', connected: false, needs_reconnect: true, reconnect_reason: 'sign-in expired' }] } })
  assert.equal(shape.mailStatus(), 'needs_reconnect')
  assert.equal(shape.mailNeedsReconnect(), true)
  assert.equal(shape.mailConnected(), false)
  shape.fill({ mail: { gmail_client_ready: false, accounts: [] } })
  assert.equal(shape.mailStatus(), 'pending')
  shape.fill({ mail: { gmail_client_ready: true, accounts: [{ label: 'inbox', provider: 'imap', password_set: true }] } })
  assert.equal(shape.mailStatus(), 'connected', 'an existing app-password inbox still counts as connected')
  shape.fill({})
  assert.equal(shape.mailStatus(), 'none')
})

test('011.5: the first-run flow puts the email step after the review and before the last confirmation, and skips it once done', () => {
  const { setupScreens, setupTarget } = loadClient().shape
  const path = { qs: [{ key: 'travel' }, { key: 'night', when: { key: 'travel', equals: ['no'] } }] }
  const screens = setupScreens(path, { travel: 'yes' })
  assert.equal(screens[screens.indexOf('understood') + 1], 'email')
  assert.equal(screens[screens.indexOf('email') + 1], 'may')
  assert.ok(!screens.includes('night'), 'a question whose condition fails stays out, exactly as before')
  assert.equal(setupTarget(screens, 'may', false), screens.indexOf('email'), 'the pack next is may, so land on email until it is done')
  assert.equal(setupTarget(screens, 'may', true), screens.indexOf('may'))
  assert.equal(setupTarget(screens, 'done', false), screens.indexOf('done'), 'the email step never hijacks an earlier answer')
  assert.equal(setupTarget(screens, 'want', false), screens.indexOf('want'))
})

test('011.5: Today shows a calm reconnect card with a Reconnect op only while the mail read needs it', async () => {
  const mod = await import('../haxjobs-shell/app/data.js')
  const { today } = await import('../haxjobs-shell/app/proto/threads.js')
  mod.fill({
    mail: { gmail_client_ready: true, accounts: [{ label: 'apply', provider: 'gmail', connected: false, needs_reconnect: true }] },
    today: { consultations: [] },
    next: { steps: [] },
  })
  const card = today.items.find((it) => it.id === 'mail-reconnect')
  assert.ok(card, 'the reconnect card is in Today')
  assert.equal(card.kind, 'card')
  assert.equal(card.label, 'Your email')
  assert.equal(card.title, 'Reconnect your email')
  assert.match(card.sub, /sign-in has expired/)
  assert.deepEqual(card.answers, ['Reconnect', 'Not now'])
  assert.deepEqual(plain(card.choices), [{ label: 'Reconnect', op: { name: 'mail_connect' } }, { label: 'Not now' }])
  assert.match(today.items[0].text, /1 thing needs you/)
  mod.fill({ mail: { gmail_client_ready: true, accounts: [{ label: 'apply', provider: 'gmail', connected: true, needs_reconnect: false }] }, today: { consultations: [] }, next: { steps: [] } })
  assert.equal(today.items.find((it) => it.id === 'mail-reconnect'), undefined)
  assert.match(today.items[0].text, /nothing needs you right now/)
})

test('011.5: the first run has a skippable Connect your email step that calls mail_connect and copes with pending or failure', () => {
  const source = (f) => readFileSync(join(DIR, 'app', f), 'utf8')
  const welcome = source('Welcome.jsx')
  const app = source('HaxApp.jsx')
  const live = source('live.js')
  const threads = source(join('proto', 'threads.js'))
  const you = source(join('proto', 'YouPage.jsx'))
  const thread = source(join('proto', 'Thread.jsx'))
  const liveThread = source('LiveThread.jsx')
  const data = source('data.js')
  // First run: the step is in the flow, reachable, skippable, calm and calls the op.
  assert.match(welcome, /function EmailStep/)
  assert.match(welcome, /setupScreens\(path, a\)/)
  assert.match(welcome, /setupTarget\(screens, next, emailFinished\)/)
  assert.match(data, /'understood', 'email', 'may'/)
  assert.match(welcome, /<h1>Connect your email<\/h1>/)
  assert.match(welcome, /Connect with Google/)
  assert.match(welcome, /Waiting for Google…/)
  assert.match(welcome, /Email setup is not ready on this computer yet/)
  assert.match(welcome, /That did not finish/)
  assert.match(welcome, /connect later in You, under Notifications/)
  assert.match(welcome, /onMailConnect/)
  assert.match(welcome, />Not now</)
  assert.match(welcome, /Your email is connected/)
  assert.ok(!welcome.includes('—'), 'no em dashes in the first-run copy')
  // The app passes the mail read and the connect handler into the first run.
  assert.match(app, /mail=\{data\?\.mail \?\? null\}/)
  assert.match(app, /onMailConnect=\{connectMail\}/)
  assert.match(app, /op\(\{ op: 'mail_connect' \}\)/)
  assert.match(app, /loadMail\(\)/)
  assert.match(app, /onRefresh=\{reload\}/)
  assert.match(live, /read\('mail'\)/)
  assert.match(live, /export async function loadMail/)
  // Today: the reconnect card carries a Reconnect choice whose op is mail_connect; the card can run it.
  assert.match(threads, /Reconnect your email/)
  assert.match(threads, /op: \{ name: 'mail_connect' \}/)
  assert.match(thread, /it\.choices \?\? it\.answers/)
  assert.match(liveThread, /answer\?\.op\?\.name/)
  // You: the Notifications section carries email status and actions after setup was skipped.
  assert.match(you, /function EmailConnection/)
  assert.match(you, /<H>Email<\/H>/)
  assert.match(you, /mail_connect/)
  assert.match(you, /mail_disconnect/)
  assert.match(you, /Reconnect/)
  assert.match(you, /Connect email/)
  assert.match(you, /Disconnect/)
  assert.ok(!you.includes('—'), 'no em dashes in the You copy')
})

// ---- Plan 032 S1: the shell. Eight places in DSH's own left column, a main panel per place, no chats listed ----

function applied() {
  const plugin = loadClient({}, { document: { title: '', head: null } })
  const regs = []
  const calls = []
  const uiWorkspace = {
    openSession: (id) => { calls.push(['open', id]) },
    startSession: (id) => { calls.push(['new', id]) },
  }
  const ctx = {
    effect: (f) => f(),
    inject: (deps, cb) => { if (Array.isArray(deps) && deps.includes('uiWorkspace')) cb?.({ uiWorkspace }) },
    slots: { inject: (_owner, f) => f(), register: (opts, C) => { regs.push({ ...opts, C }); return () => {} } },
    layout: { selectPanel: () => {} },
    theme: { setTheme: () => {} },
  }
  plugin.apply(ctx, { workspace: '/p' })
  return { plugin, regs, calls }
}

test('032 H1: the column is Hax, At work, Jobs, People, You; the old place routes keep their panels', () => {
  const { plugin, regs } = applied()
  const { PLACES, COLUMN } = plugin.shape
  assert.deepEqual(plain(COLUMN.map((p) => p.label)), ['Hax', 'At work', 'Jobs', 'People', 'You'])
  assert.deepEqual(plain(PLACES.map((p) => p.label)), ['Your search', 'Jobs', 'Paths', 'People', 'Where Hax looks', 'What Hax did', 'You', 'Your brief'])
  assert.equal(regs.filter((r) => r.name === 'sidebar.panellist').length, 0, 'the column is our sidebar.workspaces occupant')
  const panels = new Set(regs.filter((r) => r.name === 'main').map((r) => r.key))
  for (const p of PLACES) assert.ok(panels.has(p.key), `${p.key} has its panel`)
  assert.ok(PLACES.every((p) => p.key.startsWith('haxjobs-')))
  // Only Your search holds a session; it gives the session-scoped seat the conversation is drawn in.
  const search = regs.find((r) => r.name === 'main' && r.key === 'haxjobs-search')
  assert.equal(search.children['haxjobs.app'].scope, 'session')
})

test('032 H1: DSH\'s conversation panel is not shadowed, and our column, brand and foot fill its seats', () => {
  const { regs, calls } = applied()
  const one = (name, extra = {}) => regs.filter((r) => r.name === name && Object.entries(extra).every(([k, v]) => r[k] === v))
  for (const name of ['sidebar.workspaces', 'sidebar.brand.mark', 'sidebar.brand.name', 'sidebar.settings']) {
    const [r] = one(name)
    assert.ok(r, `${name} is occupied`)
    assert.ok(r.priority < 0, `${name} outranks DSH's own occupant`)
  }
  assert.equal(one('main', { key: 'conversation' }).length, 0, 'DSH\'s conversation panel is shown as its own')
  // DSH's New session button stays: nothing registers over sidebar.session.action.
  assert.equal(one('sidebar.session.action').length, 0)
  const [workspaces] = one('sidebar.workspaces')
  const injected = workspaces.inject()
  assert.equal(injected.workspace, '/p')
  assert.equal(typeof injected.selectPanel, 'function')
  injected.openSession('s1')
  injected.startSession()
  assert.deepEqual(calls, [['open', 's1'], ['new', undefined]], 'At work opens through uiWorkspace and New Session stays DSH\'s')
  assert.equal(one('sidebar.panellist.trailing').length, 0)
})

test('032 H1: Paths and Where Hax looks open from inside Jobs, Your brief from inside You', () => {
  const shape = loadClient().shape
  assert.deepEqual(plain(shape.placeSubnav('jobs').map((l) => l.label)), ['Roles', 'Paths', 'Where Hax looks'])
  assert.deepEqual(plain(shape.placeSubnav('you').map((l) => l.label)), ['You', 'Your brief'])
  assert.deepEqual(plain(shape.placeSubnav('people')), [])
  assert.equal(shape.columnSectionOf('haxjobs-paths'), 'jobs')
  assert.equal(shape.columnSectionOf('haxjobs-looks'), 'jobs')
  assert.equal(shape.columnSectionOf('haxjobs-brief'), 'you')
  assert.equal(shape.columnSectionOf('haxjobs-jobs'), 'jobs')
  const place = readFileSync(join(DIR, 'app', 'Place.jsx'), 'utf8')
  assert.match(place, /export function PlaceSubnav/)
  assert.match(place, /placeSubnav\(place\.id\)/)
})

test('032 S1: a path belongs to one place, and a link into another place opens that place', () => {
  const { ownerOf } = loadClient().shape
  const cases = { '/': 'search', '/t/2026-12-08-x-y': 'search', '/roles': 'jobs', '/roles/apply': 'jobs', '/list/x': 'jobs', '/paths': 'paths', '/line/ai-agents': 'paths', '/people': 'people', '/p/acme': 'people', '/you': 'you', '/you/pay': 'you', '/looks': 'looks', '/work': 'work', '/brief': 'brief', '/nowhere': 'search' }
  for (const [path, place] of Object.entries(cases)) assert.equal(ownerOf(path), place, path)
})

test('032 S1: For you counts what waits; red only when the read marks something urgent', () => {
  const { forYouCount } = loadClient().shape
  assert.deepEqual(plain(forYouCount([], false)), { items: 0, urgent: 0 })
  assert.deepEqual(plain(forYouCount([{ id: 'a' }, { id: 'b', urgent: true }], true)), { items: 3, urgent: 1 })
})

test('032 S1: What Hax did counts the sessions running now', () => {
  const { runningCount } = loadClient().shape
  const list = { ids: ['a', 'b', 'c'], byId: { a: { id: 'a', running: true }, b: { id: 'b' }, c: { id: 'c' } } }
  assert.equal(runningCount(list, { b: { running: true }, c: { running: false } }), 2)
  assert.equal(runningCount(null, null), 0)
})

test('032 S1: Your search follows the Session DSH\'s main view holds in the app\'s folder (New session lands there)', () => {
  const { mainViewSession } = loadClient().shape
  const ws = { sessionIds: ['a', 'b', 'blank'] }
  const list = { byId: {
    a: { id: 'a', updatedAt: 1 },
    blank: { id: 'blank', blank: true, updatedAt: 3, retainedBy: { mainView: 1 } },
    other: { id: 'other', updatedAt: 9, retainedBy: { mainView: 1 } },
  } }
  assert.equal(mainViewSession(list, ws), 'blank')
  assert.equal(mainViewSession({ byId: { a: { id: 'a' } } }, ws), null)
})

// ---- Plan 032 H1: At work lists DSH's sessions grouped Now / Today / Earlier, with plain labels and status ----

test('032 H1: At work groups the app folder\'s sessions Now (running or waiting), Today and Earlier, newest first', () => {
  const { atWorkGroups } = loadClient().shape
  const now = new Date(2026, 11, 14, 12, 0, 0).getTime()
  const todayEarlier = new Date(2026, 11, 14, 9, 0, 0).getTime()
  const yesterday = new Date(2026, 11, 13, 18, 0, 0).getTime()
  const workspaces = {
    items: [{ workspaceId: 'w1', path: '/p', sessionIds: ['runA', 'waitB', 'doneC', 'stopD', 'taskE', 'oldF', 'blank', 'archived', 'sub'] }],
    archivedSessionIds: ['archived'],
  }
  const list = { byId: {
    runA: { id: 'runA', title: 'Applying to London Ambulance', updatedAt: now - 1000, running: true },
    waitB: { id: 'waitB', title: 'Ask about referees', updatedAt: now - 2000 },
    doneC: { id: 'doneC', title: 'Draft the cover note', updatedAt: todayEarlier },
    stopD: { id: 'stopD', title: 'Stopped run', updatedAt: todayEarlier - 1000 },
    taskE: { id: 'taskE', title: 'Session title', updatedAt: todayEarlier - 2000, projectionValues: { 'haxjobs.task': { title: 'Packing the OCS application', ended: { reason: 'completed' } } } },
    oldF: { id: 'oldF', title: 'Old run', updatedAt: yesterday },
    blank: { id: 'blank', title: 'New', blank: true, updatedAt: now + 4000 },
    archived: { id: 'archived', title: 'Archived run', updatedAt: now },
    sub: { id: 'sub', title: 'Subagent', origin: 'subagent', updatedAt: now },
  } }
  const statuses = {
    runA: { running: true },
    waitB: { running: false, pendingInteraction: { kind: 'question' } },
    doneC: { running: false },
    stopD: { running: false, completionFailed: true },
  }
  const groups = plain(atWorkGroups({ list, workspaces, statuses, workspace: '/p', now }))
  assert.deepEqual(groups.map((g) => [g.key, g.label]), [['now', 'Now'], ['today', 'Today'], ['earlier', 'Earlier']])
  assert.deepEqual(groups[0].rows.map((r) => [r.id, r.status]), [['runA', 'running'], ['waitB', 'waiting']])
  assert.deepEqual(groups[1].rows.map((r) => [r.id, r.status]), [['doneC', 'done'], ['stopD', 'stopped'], ['taskE', 'done']])
  assert.deepEqual(groups[2].rows.map((r) => [r.id, r.status]), [['oldF', 'done']])
  assert.equal(groups[1].rows[2].label, 'Packing the OCS application', 'a task projection labels the row when present')
  // Other workspace's sessions and archived or blank rows stay out.
  const elsewhere = atWorkGroups({ list, workspaces: { items: [{ workspaceId: 'w2', path: '/other', sessionIds: ['runA'] }], archivedSessionIds: [] }, statuses, workspace: '/p', now })
  assert.deepEqual(plain(elsewhere.map((g) => g.rows.length)), [0, 0, 0])
})

test('032 H1: At work labels from the task projection or session title and maps the four statuses', () => {
  const { workLabel, workStatus } = loadClient().shape
  assert.equal(workLabel({ id: 's1', title: 'Session title' }, { title: 'Applying to London Ambulance' }), 'Applying to London Ambulance')
  assert.equal(workLabel({ id: 's1', title: 'Session title' }, null), 'Session title')
  assert.equal(workLabel({ id: 's1' }, { prompt: 'Pack the role and prepare the form' }), 'Pack the role and prepare the form')
  assert.equal(workLabel({ id: 's1' }, null), 'Untitled')
  assert.equal(workStatus({ running: false }, null), 'done')
  assert.equal(workStatus({ running: true }, { running: true }), 'running')
  assert.equal(workStatus({ running: false }, { running: false, pendingInteraction: { kind: 'question' } }), 'waiting')
  assert.equal(workStatus({ running: false }, null, { ended: { reason: 'completed' } }), 'done')
  assert.equal(workStatus({ running: false }, null, { ended: { reason: 'cancelled' } }), 'stopped')
  assert.equal(workStatus({ running: false }, { running: false, completionFailed: true }), 'stopped')
})

test('032 H1: At work shows at most eight rows per group until Show all', () => {
  const { shownWorkRows, AT_WORK_LIMIT } = loadClient().shape
  const rows = Array.from({ length: 11 }, (_, i) => ({ id: `s${i}` }))
  assert.equal(AT_WORK_LIMIT, 8)
  assert.equal(shownWorkRows(rows).length, 8)
  assert.equal(shownWorkRows(rows, false).length, 8)
  assert.equal(shownWorkRows(rows, true).length, 11)
  const column = readFileSync(join(DIR, 'app', 'column.jsx'), 'utf8')
  assert.match(column, /Show all/)
  assert.match(column, /openSession\(id\)|openSession\?\./)
})

test('032 H1: Hax opens the lead talk and inspecting a run does not replace it', () => {
  const { createLeadTalk } = loadClient().shape
  const lead = createLeadTalk()
  lead.observe('lead')
  assert.equal(lead.current, 'lead')
  assert.deepEqual(plain(lead.haxTarget({ mainId: 'lead', alive: () => true })), { kind: 'panel' })
  lead.inspect('run')
  lead.observe('run')
  assert.equal(lead.current, 'lead', 'inspecting a run keeps the lead talk')
  assert.deepEqual(plain(lead.haxTarget({ mainId: 'run', alive: () => true })), { kind: 'open', id: 'lead' })
  lead.observe('new')
  assert.equal(lead.current, 'new', 'New Session starts the next talk with Hax')
  assert.deepEqual(plain(lead.haxTarget({ mainId: 'new', alive: () => true })), { kind: 'panel' })
  assert.deepEqual(plain(lead.haxTarget({ mainId: 'gone', alive: (id) => id === 'new' })), { kind: 'open', id: 'new' })
  assert.deepEqual(plain(lead.haxTarget({ mainId: null, alive: () => false })), { kind: 'new' })
})

test('032 H1: the column styles with DSH tokens and warm red for waiting, never orange', () => {
  const css = readFileSync(join(DIR, 'app', 'column.css'), 'utf8')
  assert.match(css, /--dsw-alias-/)
  assert.match(css, /#d92d3a/)
  assert.match(css, /#f2555f/)
  assert.ok(!/orange|state-warn-primary/i.test(css.replace(/\/\*[\s\S]*?\*\//g, '')), 'never orange')
})

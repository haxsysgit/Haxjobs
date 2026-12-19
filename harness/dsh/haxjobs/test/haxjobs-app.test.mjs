// Plan 029: the app's own tests. The window is the prototype's React tree, so these test the shaping that feeds it:
// the thread from DSH's session nodes, the sidebar's sessions, and the live data the prototype's components read.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import vm from 'node:vm'

const DIR = join(import.meta.dirname, '..', 'hj-shell')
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
  assert.equal(mod.id, '@local/dsh-hj-shell')
  return mod.factory((name) => name === 'react/jsx-runtime' ? jsx : React)
}

test('the app is one ModuleLoader module that answers its own shape', () => {
  const plugin = loadClient()
  assert.deepEqual(plain([...plugin.inject].sort()), ['layout', 'locale', 'slots', 'theme', 'uiConversation'])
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
  const mod = await import('../hj-shell/app/data.js')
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
  const mod = await import('../hj-shell/app/data.js')
  const { today } = await import('../hj-shell/app/proto/threads.js')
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
  assert.match(app, /<HjHax/, 'Plan 033: the app renders the v3 Today')
  assert.match(source(join('v3', 'Hax.jsx')), /answerForYouNeed|reloadV3/)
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

function applied(extra = {}, windowExtra = {}) {
  const plugin = loadClient(windowExtra, { document: { title: '', head: null } })
  const regs = []
  const calls = []
  const eventRegs = []
  const panels = []
  const uiWorkspace = {
    openSession: (id) => { calls.push(['open', id]) },
    startSession: (id) => { calls.push(['new', id]) },
  }
  const ctx = {
    effect: (f) => f(),
    inject: (deps, cb) => {
      if (Array.isArray(deps) && deps.includes('uiWorkspace')) cb?.({ uiWorkspace })
      if (Array.isArray(deps) && deps.includes('sessions') && extra.sessions) cb?.({ sessions: extra.sessions })
      if (Array.isArray(deps) && deps.includes('shortcuts') && extra.shortcuts) cb?.({ shortcuts: extra.shortcuts })
    },
    slots: { inject: (_owner, f) => f(), register: (opts, C) => { regs.push({ ...opts, C }); return () => {} } },
    uiConversation: { events: { register: (definition) => { eventRegs.push(definition); return () => {} } } },
    layout: { selectPanel: (id) => { panels.push(id) } },
    theme: { setTheme: () => {} },
  }
  plugin.apply(ctx, { workspace: '/p' })
  return { plugin, regs, calls, eventRegs, panels }
}

test('033 S1/S6/B: the rail is For you, Hax, Track team, Jobs, Network; You opens from the bottom profile row (and the phone bar); every place has its panel', () => {
  const { plugin, regs } = applied()
  const { PLACES, COLUMN, MOBILE_PLACES } = plugin.shape
  assert.deepEqual(plain(COLUMN.map((p) => p.label)), ['For you', 'Hax', 'Track team', 'Jobs', 'Network'])
  assert.deepEqual(plain(PLACES.map((p) => p.label)), ['For you', 'Hax', 'Track team', 'Jobs', 'Network', 'You', 'A job', 'Under the desk'])
  assert.equal(COLUMN.some((p) => p.id === 'job' || p.id === 'desk' || p.id === 'you'), false, 'You is not a rail row')
  assert.deepEqual(plain(MOBILE_PLACES.map((p) => p.label)), ['For you', 'Hax', 'Track team', 'Jobs', 'Network', 'You'], 'the phone bar gets the hub and keeps a direct way into You')
  // The bottom profile row opens You and the You panel still exists.
  const foot = regs.find((r) => r.name === 'sidebar.settings')
  assert.ok(foot, 'the footer profile row is registered')
  assert.equal(typeof foot.inject().openYou, 'function')
  assert.equal(regs.filter((r) => r.name === 'sidebar.panellist').length, 0, 'the rail is our sidebar.workspaces occupant')
  const panels = new Set(regs.filter((r) => r.name === 'main').map((r) => r.key))
  for (const p of PLACES) assert.ok(panels.has(p.key), `${p.key} has its panel`)
  assert.ok(PLACES.every((p) => p.key.startsWith('hj-')), 'our own page keys are hj-*')
  assert.equal(PLACES.find((p) => p.id === 'search').key, 'hj-hax')
  assert.equal(PLACES.find((p) => p.id === 'hub').key, 'hj-hub')
  // `hj-hax` is the unused fallback for first-run setup and the old thread; it still holds a session-scoped seat.
  const fallback = regs.find((r) => r.name === 'main' && r.key === 'hj-hax')
  assert.equal(fallback.children['hj-hax.app'].scope, 'session')
  // The v3 You panel is registered as its own main panel.
  assert.ok(regs.some((r) => r.name === 'main' && r.key === 'hj-you'))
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
  // Plan 033: the sidebar's New session row is gone in the hj-sidebar fork; nothing overlays DSH's slot for it.
  assert.equal(one('sidebar.session.action').length, 0)
  const [workspaces] = one('sidebar.workspaces')
  const injected = workspaces.inject()
  assert.equal(injected.workspace, '/p')
  assert.equal(typeof injected.selectPanel, 'function')
  injected.openSession('s1')
  injected.startSession()
  assert.deepEqual(calls, [['open', 's1'], ['new', undefined]], 'the places keep the session helpers; the sidebar draws no New session control')
  assert.equal(one('sidebar.panellist.trailing').length, 0)
})

test('033 Hax switch: the rail Hax row selects DSH conversation and opens the home session; other rows keep their panels', async () => {
  const list = {
    getSnapshot: () => ({ byId: { home: { id: 'home', blank: false, updatedAt: 2 } }, ids: ['home'] }),
    subscribe: () => () => {},
  }
  const requested = []
  const fetch = async (url) => {
    requested.push(String(url))
    return { ok: true, status: 200, json: async () => ({ ok: true, homeId: 'home' }) }
  }
  const { regs, panels, calls } = applied({ sessions: { list } }, { fetch })
  const rail = regs.find((r) => r.name === 'sidebar.workspaces').inject()
  await rail.selectPanel('hj-hax')
  assert.deepEqual(panels, [null], 'Hax selects DSH\'s conversation main panel, not a custom page')
  assert.deepEqual(calls, [['open', 'home']], 'Hax opens the noted home session through uiWorkspace')
  assert.equal(requested[0], '/haxjobs/home', 'the home session comes from the host note, never a guess')
  // A different rail row still opens its own main panel and leaves the conversation alone.
  panels.length = 0
  calls.length = 0
  rail.selectPanel('hj-team')
  assert.deepEqual(panels, ['hj-team'])
  assert.deepEqual(calls, [])
  // The rail no longer exposes a New session control; the helper remains only for automatic chat starts.
  assert.equal(regs.filter((r) => r.name === 'sidebar.session.action').length, 0)
  rail.startSession()
  assert.deepEqual(calls, [['new', undefined]])
})

test('Plan 033 one Hax: the New session shortcut gesture is consumed and other keys pass through', () => {
  let listener = null
  const shortcuts = {
    observeFixedInput: (fn) => { listener = fn; return () => {} },
  }
  applied({ shortcuts })
  assert.equal(typeof listener, 'function')
  let consumed = 0
  listener({ type: 'keydown', gesture: { code: 'KeyN', control: true, alt: true, meta: false, shift: false }, consume: () => { consumed += 1 } })
  assert.equal(consumed, 1)
  listener({ type: 'keydown', gesture: { code: 'KeyB', control: true, alt: false, meta: false, shift: false }, consume: () => { consumed += 1 } })
  assert.equal(consumed, 1)
})

test('033 S1: A job belongs to Jobs and Under the desk to Track team; there is no subnav', () => {
  const shape = loadClient().shape
  assert.deepEqual(plain(shape.placeSubnav('jobs')), [])
  assert.deepEqual(plain(shape.placeSubnav('you')), [])
  assert.equal(shape.columnSectionOf('hj-job'), 'jobs')
  assert.equal(shape.columnSectionOf('hj-desk'), 'team')
  assert.equal(shape.columnSectionOf('hj-jobs'), 'jobs')
  assert.equal(shape.columnSectionOf('hj-you'), 'you')
  assert.equal(shape.columnSectionOf('hj-team'), 'team')
})

test('033 S1: a path belongs to one place, and a link into another place opens that place', () => {
  const { ownerOf } = loadClient().shape
  const cases = { '/': 'hub', '/hax': 'search', '/hax/old': 'search', '/day/2026-12-15': 'search', '/t/2026-12-08-x-y': 'job', '/t': 'job', '/roles': 'jobs', '/roles/apply': 'jobs', '/list/x': 'jobs', '/people': 'people', '/p/acme': 'people', '/you': 'you', '/you/pay': 'you', '/team': 'team', '/work': 'desk', '/paths': 'search', '/nowhere': 'search' }
  for (const [path, place] of Object.entries(cases)) assert.equal(ownerOf(path), place, path)
})

test('032 S1: For you counts what waits from the foryou read; red only when the read marks something urgent', () => {
  const { forYouCount } = loadClient().shape
  assert.deepEqual(plain(forYouCount(null)), { items: 0, urgent: 0, unread: 0 })
  assert.deepEqual(plain(forYouCount({
    needs: [{ id: 'a' }, { id: 'b', urgent: true }, { id: 'c', put_away: true }],
    updates: [{ id: 'u1', read: false }, { id: 'u2', read: true }],
  })), { items: 2, urgent: 1, unread: 1 })
  assert.deepEqual(plain(forYouCount({ counts: { needs: 4, urgent: 2, updates_unread: 3 } })), { items: 4, urgent: 2, unread: 3 })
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

test('032 clean sweep: a new Hax talk starts in the person folder, not DSH\'s last Workspace', () => {
  const column = readFileSync(join(DIR, 'app', 'column.jsx'), 'utf8')
  assert.match(column, /startSession\(workspaceId\)/, 'the Hax row passes the person Workspace to New Session')
  assert.match(column, /workspaceId: ws\?\.workspaceId/, 'the Column hands its app Workspace to openHax')
  assert.match(column, /startSession\(ws\.workspaceId\)/, 'a restored blank outside the person folder is replaced by the person Workspace blank')
})

test('032 H1: the column styles with DSH tokens and warm red for waiting, never orange', () => {
  const css = readFileSync(join(DIR, 'app', 'column.css'), 'utf8')
  assert.match(css, /--dsw-alias-/)
  assert.match(css, /#d92d3a/)
  assert.match(css, /#f2555f/)
  assert.ok(!/orange|state-warn-primary/i.test(css.replace(/\/\*[\s\S]*?\*\//g, '')), 'never orange')
})

// ---- Plan 032 S2: For you's read, sheet and pop-up ----

test('032 S2: shapeForyou sorts, splits put away, orders updates and gives safe empty defaults', () => {
  const { shapeForyou } = loadClient().shape
  const empty = plain(shapeForyou(null))
  assert.deepEqual(empty.needsActive, [])
  assert.deepEqual(empty.needsPutAway, [])
  assert.deepEqual(empty.updates, [])
  assert.deepEqual(empty.counts, { needs: 0, urgent: 0, put_away: 0, updates: 0, updates_unread: 0, unread: 0, all: 0, done: 0 })
  assert.equal(empty.urgent, 0)
  assert.equal(empty.unread, 0)
  assert.deepEqual(empty.board.needsGroups, { now: [], week: [], later: [] })
  assert.deepEqual(empty.board.days, [])
  assert.deepEqual(empty.board.filters, [{ id: 'everything', label: 'Everything', group: null, count: 0 }])
  assert.deepEqual(plain(shapeForyou({ error: 'calm' }).counts), { needs: 0, urgent: 0, put_away: 0, updates: 0, updates_unread: 0, unread: 0, all: 0, done: 0 })
  const shaped = shapeForyou({
    needs: [
      { id: 'later', urgent: false, due: null },
      { id: 'due2', urgent: false, due: '2026-12-15T10:00:00Z' },
      { id: 'due1', urgent: false, due: '2026-12-14T10:00:00Z' },
      { id: 'urgent', urgent: true, due: '2026-12-20T00:00:00Z' },
      { id: 'away', urgent: false, put_away: true, due: null },
      { id: 'bad', urgent: false, due: 'not a date' },
    ],
    updates: [
      { id: 'old', at: '2026-12-14T07:00:00Z', read: true },
      { id: 'new', at: '2026-12-14T09:00:00Z', read: false },
      { id: 'newer', at: '2026-12-14T10:00:00Z', read: false },
    ],
  })
  assert.deepEqual(plain(shaped.needsActive.map((n) => n.id)), ['urgent', 'due1', 'due2', 'bad', 'later'], 'urgent first, due ascending, no or bad due last, then id')
  assert.deepEqual(plain(shaped.needsPutAway.map((n) => n.id)), ['away'])
  assert.deepEqual(plain(shaped.updates.map((u) => u.id)), ['newer', 'new', 'old'])
  assert.deepEqual(plain(shaped.counts), { needs: 5, urgent: 1, put_away: 1, updates: 3, updates_unread: 2, unread: 8, all: 9, done: 0 })
  assert.equal(shaped.urgent, 1)
  assert.equal(shaped.unread, 2, 'the legacy count stays the unread updates count')
  assert.equal(shaped.board.unread, 8)
})

test('032 S2: question ids, unseen ids, folds, popped ids, one-time popup and go paths are pure helpers', () => {
  const shape = loadClient().shape
  assert.deepEqual(plain(shape.parseQuestionId('question:sess-1:call-1')), { sessionId: 'sess-1', callId: 'call-1' })
  assert.deepEqual(plain(shape.parseQuestionId('question:sess:call:extra')), { sessionId: 'sess', callId: 'call:extra' })
  assert.equal(shape.parseQuestionId('action:x'), null)
  assert.equal(shape.parseQuestionId('question::x'), null)
  assert.equal(shape.parseQuestionId('question:x:'), null)
  assert.equal(shape.parseQuestionId(null), null)

  const shaped = shape.shapeForyou({
    needs: [
      { id: 'question:s:1', new: true, urgent: true },
      { id: 'item:2', new: false, urgent: false },
      { id: 'item:3', new: true, urgent: false, put_away: true },
    ],
    updates: [{ id: 'u1', read: false }, { id: 'u2', read: true }],
  })
  assert.deepEqual(plain(shape.unseenIds(shaped)), ['question:s:1', 'u1'], 'a put-away card is not on screen, so opening the sheet does not mark it seen')
  assert.equal(shape.isPrefixReply('About "x": '), true)
  assert.equal(shape.isPrefixReply('Describe:'), true)
  assert.equal(shape.isPrefixReply('Done: the thing.'), false)
  assert.equal(shape.isPrefixReply(''), false)
  assert.equal(shape.isPrefixReply(null), false)

  const mem = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) } }
  const storage = mem()
  assert.deepEqual(plain(shape.loadFolds(storage)), { needs: true, updates: true }, 'both start open')
  shape.saveFolds(storage, { needs: false, updates: true })
  assert.deepEqual(plain(shape.loadFolds(storage)), { needs: false, updates: true })
  shape.saveFolds(storage, { needs: true, updates: false })
  assert.deepEqual(plain(shape.loadFolds(storage)), { needs: true, updates: false })
  assert.deepEqual(plain(shape.loadPopped(storage)), [])
  const ids = shape.markPopped(storage, 'question:s:1', [])
  assert.deepEqual(plain(ids), ['question:s:1'])
  assert.deepEqual(plain(shape.loadPopped(storage)), ['question:s:1'])
  assert.deepEqual(plain(shape.markPopped(storage, 'item:9', ids)), ['question:s:1', 'item:9'])
  assert.deepEqual(plain(shape.savePopped(storage, ['a', 'a', 'b'])), ['a', 'b'])

  assert.equal(shape.urgentPopup(shaped, [], true), null, 'never pops while the sheet is open')
  assert.equal(shape.urgentPopup(shaped, ['question:s:1'], false), null, 'once per id')
  assert.equal(shape.urgentPopup(shaped, [], false).id, 'question:s:1')
  assert.equal(shape.urgentPopup(shape.shapeForyou({ needs: [{ id: 'q', new: true, urgent: false }] }), [], false), null, 'non-urgent only waits')

  assert.equal(shape.goPath({ place: 'job', app_id: 'role-1', tab: 'applying' }), '/t/role-1')
  assert.equal(shape.goPath({ place: 'jobs', tab: 'ready' }), '/roles/ready')
  assert.equal(shape.goPath({ place: 'work' }), '/work')
  assert.equal(shape.goPath(null), null)
})

test('032 S2: the shell loads foryou, and the sheet uses the portal, the ops and the answer route', () => {
  const source = (f) => readFileSync(join(DIR, 'app', f), 'utf8')
  const live = source('live.js')
  const store = source('store.js')
  const place = source('Place.jsx')
  const appRoot = source('AppRoot.jsx')
  const haxApp = source('HaxApp.jsx')
  const css = source('places.css')
  const entrySrc = source('entry.jsx')
  assert.match(live, /read\('foryou'\)\.catch\(\(\) => null\)/)
  assert.match(live, /export async function loadForyou/)
  assert.match(live, /\/haxjobs\/answer/)
  assert.match(live, /export async function answerQuestion/)
  assert.match(live, /export async function sendReply/)
  assert.match(store, /refreshForyou\(\)/)
  assert.match(store, /loadForyou\(\)/)
  assert.match(place, /useDocumentPortal/)
  assert.match(place, /useDocumentViewport/)
  assert.match(place, /<Portal onKeyDownCapture=/)
  assert.match(place, /seen_foryou/)
  assert.match(place, /answerQuestion\(/)
  assert.match(place, /sendReply\(/)
  for (const name of ['put_away', 'bring_back_item', 'dismiss_update', 'clear_updates']) {
    assert.ok(place.includes(`op: '${name}'`), name)
  }
  assert.match(place, /put away for now/)
  assert.match(place, /Bring back/)
  assert.match(place, /Clear all/)
  assert.match(place, /Show me/)
  assert.match(place, /setInterval\(\(\) => \{ appStore\.refreshForyou\(\) \}, 12000\)/)
  assert.match(appRoot, /useDocumentPortal/)
  assert.match(haxApp, /useDocumentPortal/)
  // A hidden search route (/t/<id>) stays in its panel; the chat is not opened over it.
  assert.match(appRoot, /showingRoute/)
  assert.match(appRoot, /placePaths\.get\('search'\)/)
  assert.ok(entrySrc.includes('shapeForyou') && entrySrc.includes('unseenIds') && entrySrc.includes('urgentPopup'))
  // Plan 032 S2: the Hax place is DSH's conversation panel, so For you also lives in its leading header seat.
  assert.match(entrySrc, /conversation\.header\.leading/)
  assert.match(entrySrc, /ConversationForYou/)
  assert.match(place, /export function ConversationForYou/)
  assert.match(place, /data-hax-profile-label/)
  assert.match(css, /\.hx-convo-head\b/)
  // Plan 032 S2: answers that open a paper or start a sentence are not sent as chat replies.
  assert.match(place, /answer\?\.open/)
  assert.match(place, /isPrefixReply\(answer\?\.reply\)/)
  assert.match(place, /loadRole\(need\.app_id\)/)
  assert.match(live, /export async function loadRole/)
  const convoSrc = place.slice(place.indexOf('export function ConversationForYou'))
  assert.match(convoSrc, /<style>\{CSS_PLACES \+ CONVO_CSS \+ CSS_RUN\}<\/style>/, 'the conversation header loads our prefixed rules and the run sheet, not the global app sheet')
  assert.ok(!/<Style \/>/.test(convoSrc), 'no body/button global rules leak into DSH conversation')
  const convo = applied().regs.filter((r) => r.name === 'conversation.header.leading')
  assert.equal(convo.length, 1, 'For you takes the one conversation leading seat')
  assert.ok(convo[0].priority < 0, 'it outranks hax-label, whose pill it draws itself')
  assert.match(css, /--dsw-alias-/)
  assert.ok(!css.replace(/#d92d3a|#f2555f/g, '').includes('#'), 'no literal colours beyond the urgent red pair')
  assert.ok(!place.includes('\u2014'), 'no em dashes in the For you copy')
})

test('032 S2: loadApp and the answer helpers call the foryou read and answer route as JSON', async () => {
  const live = await import('../hj-shell/app/live.js')
  const original = globalThis.fetch
  const gets = []
  globalThis.fetch = async (url) => {
    gets.push(String(url))
    return { ok: true, status: 200, json: async () => ({ ok: true, data: String(url).includes('q=foryou') ? { at: '2026-12-14T08:00:12Z', needs: [], updates: [], counts: { needs: 0, urgent: 0, put_away: 0, updates: 0, updates_unread: 0 } } : {} }) }
  }
  try {
    const data = await live.loadApp()
    assert.ok(gets.some((u) => u.includes('q=foryou')))
    assert.equal(data.foryou.at, '2026-12-14T08:00:12Z')
    const one = await live.loadForyou()
    assert.equal(one.at, '2026-12-14T08:00:12Z')
  } finally { globalThis.fetch = original }
  const posts = []
  globalThis.fetch = async (url, opts) => {
    posts.push({ url, method: opts?.method, body: JSON.parse(opts?.body ?? '{}') })
    return { ok: true, status: 200, json: async () => ({ ok: true }) }
  }
  try {
    await live.answerQuestion({ sessionId: 'sess-1', callId: 'call-1', text: 'Ada' })
    await live.answerQuestion({ sessionId: 'sess-1', callId: 'call-1', selected: ['Yes'] })
    await live.sendReply('A plain reply')
    await live.sendReply('In the open chat', 'sess-1')
    assert.deepEqual(plain(posts), [
      { url: '/haxjobs/answer', method: 'POST', body: { sessionId: 'sess-1', callId: 'call-1', text: 'Ada' } },
      { url: '/haxjobs/answer', method: 'POST', body: { sessionId: 'sess-1', callId: 'call-1', selected: ['Yes'] } },
      { url: '/haxjobs/answer', method: 'POST', body: { text: 'A plain reply' } },
      { url: '/haxjobs/answer', method: 'POST', body: { sessionId: 'sess-1', text: 'In the open chat' } },
    ])
  } finally { globalThis.fetch = original }
})

// ---- Plan 032 S3: the morning event, its read route and its chat row ----

test('032 S3: the morning event definition matches only haxjobs/morning and builds a chat node carrying only the id', () => {
  const { morningDefinition, MORNING_KIND, MORNING_EVENT } = loadClient().shape
  assert.equal(MORNING_KIND, 'haxjobs-morning')
  assert.equal(MORNING_EVENT, 'haxjobs/morning')
  assert.equal(morningDefinition.kind, 'haxjobs-morning')
  assert.equal(morningDefinition.target, 'chat')
  assert.equal(morningDefinition.match({ type: 'user/message', data: { id: '2026-12-14' } }), null)
  assert.equal(morningDefinition.match({ type: 'haxjobs/morning', data: {} }), null)
  assert.equal(morningDefinition.match(null), null)
  assert.deepEqual(plain(morningDefinition.match({ type: 'haxjobs/morning', data: { id: '2026-12-14' } })), { id: '2026-12-14', role: 'start' })
  const start = { event: { type: 'haxjobs/morning', seq: 7, data: { id: '2026-12-14' } }, location: { kind: 'session' } }
  const context = { key: 'k1', id: '2026-12-14', matches: [start], start }
  const state = morningDefinition.start(context, start, {})
  assert.deepEqual(plain(state), { id: '2026-12-14' })
  const node = morningDefinition.buildViewNode({ ...context, state })
  assert.equal(node.kind, 'haxjobs-morning')
  assert.equal(node.target, 'chat')
  assert.equal(node.key, 'k1')
  assert.equal(node.id, '2026-12-14')
  assert.equal(node.anchorSeq, 7)
  assert.deepEqual(plain(node.data), { id: '2026-12-14' })
  assert.equal(morningDefinition.buildViewNode({ ...context, state: { id: '' } }), null)
})

test('032 S3: shapeMorning shapes the read contract with safe defaults, open and settled needs, and long work folded', () => {
  const { shapeMorning } = loadClient().shape
  const empty = plain(shapeMorning(null))
  assert.equal(empty.id, '')
  assert.equal(empty.text, '')
  assert.equal(empty.urgent_at_build, null)
  assert.deepEqual(empty.came_in, { found: 0, worth_it: 0, put_aside: 0, replies: [], has: false })
  assert.deepEqual(empty.did, { items: [], long: false, foldLabel: 'What I did' })
  assert.deepEqual(empty.needs, [])
  assert.deepEqual(empty.needsOpen, [])
  assert.deepEqual(empty.needsSettled, [])
  assert.deepEqual(empty.standing, { waiting: null, replied: null, to_send: null, has: false })
  assert.equal(empty.summary, '')

  const read = {
    id: '2026-12-14', at: '2026-12-14T08:00:05Z', when: '08:00',
    text: 'Morning, Sam. Three things are urgent today.',
    urgent_at_build: 3,
    came_in: {
      found: 12, worth_it: 4, put_aside: 8,
      replies: [
        { app_id: 'role-1', company: 'Randstad', kind: 'interview', kind_label: 'Interview', text: 'Randstad asked you to an interview on Wednesday' },
        { company: '', kind_label: '', text: '' },
      ],
    },
    did: [
      { text: 'Packed Lovable and London Ambulance', go: { place: 'jobs', tab: 'ready' } },
      { text: 'Checked the new roles' },
      { text: 'Drafted the cover note' },
      { text: 'Wrote the morning' },
    ],
    needs: [
      { id: 'question:sess:call', title: 'Who are your two referees?', state: 'open' },
      { id: 'action:2026-11-23-mitie', title: 'Right-to-work check', state: 'settled', settled_by: 'you', settled_when: '09:40' },
    ],
    standing: { waiting: 81, replied: 5, to_send: 2 },
    summary: '3 urgent: referees for London Ambulance',
  }
  const shaped = shapeMorning(read)
  assert.equal(shaped.id, '2026-12-14')
  assert.equal(shaped.when, '08:00')
  assert.equal(shaped.text, read.text)
  assert.equal(shaped.urgent_at_build, 3)
  assert.equal(shaped.came_in.found, 12)
  assert.equal(shaped.came_in.worth_it, 4)
  assert.equal(shaped.came_in.put_aside, 8)
  assert.equal(shaped.came_in.replies.length, 1, 'an empty reply is dropped')
  assert.equal(shaped.came_in.replies[0].kind_label, 'Interview')
  assert.equal(shaped.came_in.has, true)
  assert.equal(shaped.did.items.length, 4)
  assert.equal(shaped.did.long, true, 'four items fold as long material')
  assert.equal(shaped.did.foldLabel, 'What I did')
  assert.equal(shaped.needs.length, 2)
  assert.deepEqual(shaped.needsOpen.map((n) => n.id), ['question:sess:call'])
  assert.equal(shaped.needsSettled.length, 1)
  assert.equal(shaped.needsSettled[0].settled, true)
  assert.equal(shaped.needsSettled[0].settled_by, 'you')
  assert.equal(shaped.needsSettled[0].settled_when, '09:40')
  assert.deepEqual(plain(shaped.standing), { waiting: 81, replied: 5, to_send: 2, has: true })
  assert.equal(shaped.summary, '3 urgent: referees for London Ambulance')
  const short = shapeMorning({ ...read, did: read.did.slice(0, 2), needs: [] })
  assert.equal(short.did.long, false)
  assert.equal(short.needsOpen.length, 0)
})

test('032 S3: applied ctx registers the morning event definition and its keyed chat node', () => {
  const { regs, eventRegs } = applied()
  assert.equal(eventRegs.length, 1)
  assert.equal(eventRegs[0].kind, 'haxjobs-morning')
  assert.equal(eventRegs[0].target, 'chat')
  assert.equal(eventRegs[0].match({ type: 'haxjobs/morning', data: { id: '2026-12-14' } }).id, '2026-12-14')
  const nodes = regs.filter((r) => r.name === 'conversation.chat.node' && r.key === 'haxjobs-morning')
  assert.equal(nodes.length, 1, 'the morning row takes the keyed conversation.chat.node seat')
  assert.equal(typeof nodes[0].C, 'function')
})

test('032 S3: the morning node reads live from the read route, refreshes, never shows stale data, and uses tokens only', async () => {
  const source = (f) => readFileSync(join(DIR, 'app', f), 'utf8')
  const entrySrc = source('entry.jsx')
  const morningSrc = source('morning.js')
  const nodeSrc = source('Morning.jsx')
  const css = source('morning.css')
  const live = source('live.js')
  const column = source('column.jsx')
  const place = source('Place.jsx')
  assert.match(entrySrc, /uiConversation\.events\.register\(morningDefinition\)/)
  assert.match(entrySrc, /conversation\.chat\.node/)
  assert.match(entrySrc, /key: MORNING_KIND/)
  assert.match(entrySrc, /MorningNode/)
  assert.match(morningSrc, /export function shapeMorning/)
  assert.match(morningSrc, /export const MORNING_EVENT = 'haxjobs\/morning'/)
  // The row takes only the id from the event and draws the read, never event state.
  assert.match(nodeSrc, /node\?\.data\?\.id/)
  assert.match(nodeSrc, /loadMorning\(id\)/)
  assert.match(nodeSrc, /shapeMorning\(read\)/)
  assert.match(nodeSrc, /setInterval\(\(\) => \{ load\(\) \}, REFRESH_MS\)/)
  assert.match(nodeSrc, /addEventListener\?\.\('focus', onFocus\)/)
  assert.match(nodeSrc, /data: null, error: String\(error\?\.message \?\? error\)/, 'a failed refresh drops the old data and shows the error')
  assert.match(morningSrc, /export const MORNING_OPEN_EVENT = 'haxjobs:open-foryou'/)
  assert.match(nodeSrc, /dispatchEvent\?\.\(new Event\(MORNING_OPEN_EVENT\)\)/)
  assert.match(nodeSrc, /settled_by/)
  assert.match(nodeSrc, /settled_when/)
  assert.match(nodeSrc, /aria-expanded=\{didOpen\}/)
  assert.ok(!nodeSrc.includes('\u2014'), 'no em dashes in the morning copy')
  assert.ok(!/node\.data\.(text|came_in|did|needs|standing|summary)/.test(nodeSrc), 'never reads morning fields from the event')
  assert.ok(!/from '@deepseek-ai\/|require\('@deepseek-ai\//.test(nodeSrc + morningSrc), 'no DSH client package imports')
  assert.match(live, /export async function loadMorning/)
  assert.match(live, /read\('morning', `&id=\$\{encodeURIComponent\(id\)\}`\)/)
  assert.match(live, /export async function noteHome/)
  assert.match(live, /\/haxjobs\/home/)
  // The lead talk is noted on load and change; For you listens for the morning's link.
  assert.match(column, /noteHome\(leadId\)/)
  assert.match(column, /notedLead/)
  assert.match(place, /haxjobs:open-foryou/)
  // Styles: DSH tokens, light/dark for the one urgent pair, no other literal colours.
  assert.match(css, /--dsw-alias-/)
  assert.match(css, /#d92d3a/)
  assert.match(css, /#f2555f/)
  assert.ok(!css.replace(/#d92d3a|#f2555f/g, '').includes('#'), 'no literal colours beyond the urgent red pair')
  assert.ok(!/rgb\(|hsl\(/.test(css), 'no literal rgb/hsl colours')
})

test('032 S3: loadMorning, noteHome and the lead note use the read and home routes as JSON', async () => {
  const live = await import('../hj-shell/app/live.js')
  const original = globalThis.fetch
  const gets = []
  globalThis.fetch = async (url) => {
    gets.push(String(url))
    return { ok: true, status: 200, json: async () => ({ ok: true, data: { id: '2026-12-14', when: '08:00', text: 'Morning', came_in: {}, did: [], needs: [], standing: {} } }) }
  }
  try {
    const morning = await live.loadMorning('2026-12-14')
    assert.equal(morning.id, '2026-12-14')
    assert.deepEqual(gets, ['/haxjobs/read?q=morning&id=2026-12-14'])
  } finally { globalThis.fetch = original }
  const posts = []
  globalThis.fetch = async (url, opts) => {
    posts.push({ url, method: opts?.method, body: JSON.parse(opts?.body ?? '{}') })
    return { ok: true, status: 200, json: async () => ({ ok: true, sessionId: 'lead-1' }) }
  }
  try {
    await live.noteHome('lead-1')
    await live.noteHome('   ')
    assert.deepEqual(plain(posts), [{ url: '/haxjobs/home', method: 'POST', body: { sessionId: 'lead-1' } }])
  } finally { globalThis.fetch = original }
})

test('032 S3: the watch tower builds the morning at 08:00 only and keeps its stop rule', () => {
  const tower = readFileSync(join(DIR, '..', '..', '..', '..', 'campaign', 'watch', 'watch-tower.md'), 'utf8')
  assert.match(tower, /morning build/)
  assert.match(tower, /08:00 run only/)
  assert.match(tower, /20:00 run does not build the morning/)
  assert.match(tower, /Stop rule:/)
})

// ---- Plan 032 H2: a run you can read (run header, tool rows, run receipt) ----

test('032 H2: applied ctx registers the run header, every hj and browser tool row, and the run receipt', async () => {
  const used = []
  const sessions = {
    using: async (id, options, operation) => {
      used.push({ id, options })
      return operation({ binding: { session: { cancel: async () => { used.push({ cancel: id }) } } } })
    },
  }
  const { plugin, regs, panels } = applied({ sessions })

  // The run header: session-scoped list entry beside DSH's own title, with openJob and stopRun injected per session.
  const headers = regs.filter((r) => r.name === 'conversation.session.header.actions' && r.id === 'hj-run')
  assert.equal(headers.length, 1, 'the run header takes the hj-run entry of conversation.session.header.actions')
  assert.equal(headers[0].order, 10)
  assert.equal(headers[0].locale, 'haxjobs')
  assert.equal(typeof headers[0].C, 'function')
  const injected = headers[0].inject('sess-1')
  assert.equal(typeof injected.openJob, 'function', 'the injected face opens a job')
  assert.equal(typeof injected.stopRun, 'function', 'the injected face stops this session')
  injected.openJob('2026-12-08-london-ambulance-assistant-digital-support-analyst')
  assert.deepEqual(panels, ['hj-job'], 'a job link opens A job')
  await injected.stopRun()
  assert.deepEqual(plain(used), [
    { id: 'sess-1', options: { source: 'haxjobsApp' } },
    { cancel: 'sess-1' },
  ], 'Stop cancels the session turn through the session service')
  const bare = applied()
  const bareHeader = bare.regs.find((r) => r.name === 'conversation.session.header.actions' && r.id === 'hj-run')
  await assert.rejects(bareHeader.inject('sess-1').stopRun(), /session service is not ready/)

  // Every hj and browser tool gets a row in the person's words; ask_user_question keeps its own row.
  const toolviews = regs.filter((r) => r.name === 'tool.call.toolview')
  const keys = toolviews.map((r) => r.key)
  assert.ok(keys.includes('mcp__hj__brief'), 'an hj tool has a row')
  assert.ok(keys.includes('mcp__hj__timeline_add'), 'another hj tool has a row')
  assert.ok(keys.includes('mcp__browser__take_snapshot'), 'a browser tool has a row')
  assert.ok(!keys.includes('ask_user_question'), 'DSH keeps the ask_user_question row')
  assert.ok(keys.every((k) => k.startsWith('mcp__hj__') || k.startsWith('mcp__browser__')), 'only hj and browser wire names')
  assert.equal(new Set(keys).size, keys.length, 'each tool key is registered once')
  assert.ok(toolviews.every((r) => typeof r.C === 'function' && r.locale === 'haxjobs'))
  const { shape } = loadClient()
  assert.deepEqual(plain([...keys].sort()), plain([...shape.toolTools()].sort()), 'every toolTools() key has its row')
  assert.ok(shape.hjTools().length > 0 && shape.browserTools().length > 0)

  // The plan/close seat and the receipt under the run's last turn.
  const tails = regs.filter((r) => r.name === 'conversation.chat.turnTail')
  const receipt = tails.find((r) => r.id === 'hj-receipt')
  assert.ok(receipt, 'the receipt takes the hj-receipt entry of conversation.chat.turnTail')
  assert.equal(receipt.order, 50)
  assert.equal(receipt.locale, 'haxjobs')
  assert.equal(typeof receipt.C, 'function')
  const planTail = tails.find((r) => r.id === 'hj-plan')
  assert.ok(planTail, 'the plan and close take the hj-plan turnTail entry')
  assert.equal(planTail.order, 40)
  assert.equal(typeof planTail.C, 'function')
  // The live working step above the composer and the v3 chat/fence style host; no second composer is registered
  // over DSH's own.
  const dock = regs.filter((r) => r.name === 'conversation.input.dock')
  assert.deepEqual(dock.map((r) => r.id).sort(), ['hj-chat-style', 'hj-working'])
  assert.equal(typeof dock.find((r) => r.id === 'hj-working').C, 'function')
  assert.equal(typeof dock.find((r) => r.id === 'hj-chat-style').C, 'function')
  assert.equal(regs.filter((r) => /^conversation\.composer/.test(r.name)).length, 0)
  // Plan 033 stream B: the morning moved to the hub's opening line, so no report seat sits in Hax's conversation.
  assert.equal(regs.filter((r) => r.name === 'conversation.hero.frame').length, 0)
})

test('032 H2: the run header reads run state, links the job and stops the run, never repeating DSH\'s title', () => {
  const source = (f) => readFileSync(join(DIR, 'app', f), 'utf8')
  const run = source('Run.jsx')
  const entrySrc = source('entry.jsx')
  assert.match(run, /export function RunHeader/)
  assert.match(run, /useSessions\(/)
  assert.match(run, /useSessionStatus\(/)
  assert.match(run, /useProjection\('haxjobs\.task'\)/)
  assert.match(run, /summary\?\.projectionValues\?\.\['haxjobs\.task'\]/)
  assert.match(run, /runHeaderModel\(\{ task, summary, status, role \}\)/)
  assert.match(run, /if \(!model \|\| model\.show !== true\) return null/)
  assert.match(run, /className="hx-run-head"/)
  assert.match(run, /data-theme=\{theme\}/)
  assert.match(run, /data-state=\{model\.state\}/)
  assert.match(run, /aria-label=\{label\}/)
  assert.match(run, /model\.statusLabel/)
  assert.match(run, /model\.job/)
  assert.match(run, /openJob\(model\.job\.app_id\)/)
  assert.match(run, /title="Open the job"/)
  assert.match(run, /model\.canStop/)
  assert.match(run, /onClick=\{onStop\}/)
  assert.match(run, /console\.warn\('haxjobs: could not stop this run', error\)/)
  assert.match(run, /role="alert"/)
  assert.match(run, /Stopping…/)
  assert.match(run, /setStopping\(false\)/)
  assert.match(run, /!hasSessionTitle\(summary\)/)
  assert.match(run, /useApp\(\)/)
  assert.match(run, /appStore\.ensure\(\)/)
  assert.match(entrySrc, /conversation\.session\.header\.actions/)
  assert.match(entrySrc, /id: 'hj-run', order: 10, locale: NS/)
  assert.match(entrySrc, /const openJob = \(appId\) => go\(`\/t\/\$\{encodeURIComponent\(appId\)\}`, select\)/)
  assert.match(entrySrc, /sessionsService\.using\(sessionId, \{ source: 'haxjobsApp' \}, \(ref\) => ref\.binding\.session\.cancel\(\)\)/)
  assert.match(entrySrc, /inject: \(sessionId\) => \(\{ openJob, stopRun: \(\) => stopRun\(sessionId\) \}\)/)
})

test('032 H2: a tool row is in the person\'s words, with the raw call and result one fold below', () => {
  const source = (f) => readFileSync(join(DIR, 'app', f), 'utf8')
  const run = source('Run.jsx')
  const entrySrc = source('entry.jsx')
  assert.match(run, /export function ToolRowView/)
  assert.match(run, /const args = toolArgs\(block\)/)
  assert.match(run, /const words = toolSay\(toolName, args, \{ roles: appRoles \}\)/)
  assert.match(run, /const state = toolState\(phase, block\)/)
  assert.match(run, /const raw = toolArgsRaw\(block\)/)
  assert.match(run, /const out = toolResultText\(block\)/)
  assert.match(run, /useDisclosure\(\)/)
  assert.match(run, /aria-expanded=\{expanded\}/)
  assert.match(run, /onClick=\{toggle\}/)
  assert.match(run, /args\?\.dry_run/)
  assert.match(run, /Rehearsal/)
  assert.match(run, /Working/)
  assert.match(run, /Failed: /)
  assert.match(run, /Stopped/)
  assert.match(run, /Call<\/span>/)
  assert.match(run, /Result<\/span>/)
  assert.match(run, /<pre className="hx-tool-pre">/)
  assert.match(run, /clip\(rawText, RAW_MAX\)/)
  assert.match(run, /clip\(outText, RESULT_MAX\)/)
  assert.match(run, /inspect\(\)/)
  assert.match(run, /Open the full trace/)
  assert.match(entrySrc, /for \(const tool of toolTools\(\)\)/)
  assert.match(entrySrc, /name: 'tool\.call\.toolview', key: tool, locale: NS/)
})

test('037: the receipt shows only this turn\'s writes, never replays an earlier turn under a later reply, and keeps waiting questions on the latest turn', () => {
  const source = (f) => readFileSync(join(DIR, 'app', f), 'utf8')
  const run = source('Run.jsx')
  const entrySrc = source('entry.jsx')
  assert.match(run, /export function Receipt/)
  assert.match(run, /useProjection\('haxjobs\.receipt'\)/)
  assert.match(run, /useProjection\('haxjobs\.task'\)/)
  assert.match(run, /useProjection\('userQuestions'\)/)
  assert.match(run, /const last = Number\(task\?\.turn \?\? 0\)/)
  assert.match(run, /const n = Number\(turn\?\.turn \?\? turn \?\? 0\)/)
  assert.match(run, /const latest = !last \|\| n === last/)
  assert.match(run, /receiptTurnWrites\(turns, \{ turn: n \}\)/)
  assert.match(run, /const waiting = latest \? waitingQuestions\(questions\) : \[\]/)
  assert.match(run, /receiptLines\(writes, \{ roles: appRoles \}\)/)
  assert.match(run, /waitingQuestions\(questions\)/)
  assert.ok(!/orderedWrites|orderedKeys|if \(last && n !== last\) return null/.test(run), 'earlier turns are never aggregated under a later reply')
  assert.match(run, /role="note"/)
  assert.match(run, /aria-label="What changed and what is waiting"/)
  assert.match(run, /Changed in your search/)
  assert.match(run, /Waiting on you/)
  assert.match(run, /globalThis\.dispatchEvent\?\.\(new Event\('haxjobs:open-foryou'\)\)/)
  assert.match(run, />Needs you</)
  assert.match(run, /Answer in the run/)
  assert.match(entrySrc, /conversation\.chat\.turnTail/)
  assert.match(entrySrc, /id: 'hj-receipt', order: 50, locale: NS/)
  assert.match(entrySrc, /id: 'hj-plan', order: 40, locale: NS/)
  const place = source('Place.jsx')
  assert.match(place, /haxjobs:open-foryou/)
})

test('032 H2: the run sheet uses DSH tokens only, with the urgent red pair as its one literal colour', () => {
  const source = (f) => readFileSync(join(DIR, 'app', f), 'utf8')
  const css = source('run.css')
  const run = source('Run.jsx')
  const entrySrc = source('entry.jsx')
  const place = source('Place.jsx')
  for (const sel of ['.hx-run-head', '.hx-run-status', '.hx-run-job', '.hx-run-stop', '.hx-tool', '.hx-tool-row', '.hx-tool-body', '.hx-receipt']) {
    assert.ok(css.includes(sel), `${sel} has styles`)
  }
  assert.match(css, /--dsw-alias-/)
  assert.match(css, /#d92d3a/)
  assert.match(css, /#f2555f/)
  assert.match(css, /\[data-theme='dark'\]/)
  assert.ok(!css.replace(/#d92d3a|#f2555f/g, '').includes('#'), 'no literal colours beyond the urgent red pair')
  assert.ok(!/rgb\(|hsl\(/.test(css), 'no literal rgb/hsl colours')
  assert.ok(!/orange|state-warn-primary/i.test(css.replace(/\/\*[\s\S]*?\*\//g, '')), 'never orange')
  // Copy and source hygiene: no em dashes, no DSH client imports, no DOM made in JS, no second composer.
  assert.ok(!run.includes('\u2014'), 'no em dashes in Run.jsx')
  assert.ok(!css.includes('\u2014'), 'no em dashes in run.css')
  assert.ok(!entrySrc.includes('\u2014'), 'no em dashes in entry.jsx')
  assert.ok(!/from '@deepseek-ai\/|require\('@deepseek-ai\//.test(run), 'no DSH client package imports')
  assert.ok(!/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/.test(run), 'no literal colours in JS')
  assert.ok(!/document\.createElement|document\.head|appendChild|innerHTML/.test(run), 'no DOM outside the component')
  assert.ok(!/conversation\.composer/.test(entrySrc), 'no second composer')
  assert.match(entrySrc, /conversation\.input\.dock/, 'the working step uses the input dock, not a composer')
  // The run sheet loads once with the conversation header's own prefixed rules.
  assert.match(place, /import CSS_RUN from '\.\/run\.css'/)
  assert.match(place, /<style>\{CSS_PLACES \+ CONVO_CSS \+ CSS_RUN\}<\/style>/)
})

test('032 H2: the shape exposes the pure run helpers for tests', () => {
  const { shape } = loadClient()
  for (const name of ['toolSay', 'toolTools', 'toolState', 'toolArgs', 'toolArgsRaw', 'toolResultText', 'receiptLines', 'waitingQuestions', 'runHeaderModel', 'hjSay', 'hjTools', 'browserSay', 'browserTools']) {
    assert.equal(typeof shape[name], 'function', `${name} is exported on shape`)
  }
  assert.ok(Array.isArray(shape.toolTools()))
  assert.ok(shape.toolTools().includes('mcp__hj__brief'))
  assert.ok(shape.toolTools().includes('mcp__browser__take_snapshot'))
})

// ---- Plan 032 S4: Jobs and A job ----

test('032 S4: A job has its own main panel, kept out of the column, and Jobs and A job take their routes', () => {
  const { plugin, regs } = applied()
  const jobPanels = regs.filter((r) => r.name === 'main' && r.key === 'hj-job')
  assert.equal(jobPanels.length, 1, 'the job panel is registered once')
  assert.equal(typeof jobPanels[0].C, 'function')
  assert.equal(plugin.shape.PLACES.find((p) => p.id === 'job').key, 'hj-job')
  assert.ok(!plugin.shape.COLUMN.some((p) => p.id === 'job'), 'A job stays out of the left column')
  assert.equal(plugin.shape.columnSectionOf('hj-job'), 'jobs')
  assert.ok(regs.every((r) => r.name === 'main' || typeof r.C === 'function'), 'every registration has a component')
  const place = readFileSync(join(DIR, 'app', 'Place.jsx'), 'utf8')
  assert.match(place, /<Route path="\/roles" element=\{<JobsPage select=\{select\} \/>\} \/>/)
  assert.match(place, /<Route path="\/roles\/:tab" element=\{<JobsPage select=\{select\} \/>\} \/>/)
  assert.match(place, /<Route path="\/t\/:id" element=\{<JobPage select=\{select\} \/>\} \/>/)
  assert.match(place, /import CSS_JOBS from '\.\/jobs\.css'/)
  assert.match(place, /const CSS = \[[^\]]*CSS_JOBS[^\]]*\]\.join/)
  assert.ok(!/import \{ RolesPage \}/.test(place), 'Jobs replaces the old Roles list in the Jobs place')
  const entrySrc = readFileSync(join(DIR, 'app', 'entry.jsx'), 'utf8')
  assert.match(entrySrc, /from '\.\/jobs\.js'/)
  for (const name of ['shapeJobs', 'rowActions', 'rowFlags', 'watchSummary', 'claimCounts', 'parseSendFields', 'trackSteps', 'assessSteps', 'failedGates', 'afterEvents', 'personRows']) {
    assert.equal(typeof plugin.shape[name], 'function', `${name} is on shape`)
  }
})

test('032 S4: the Jobs and A job copy has no em dashes and their sheets use DSH tokens with the urgent red pair only', () => {
  const source = (f) => readFileSync(join(DIR, 'app', f), 'utf8')
  const files = ['Jobs.jsx', 'Job.jsx', 'jobs.js', 'jobs.css']
  for (const file of files) assert.ok(!source(file).includes('\u2014'), `no em dashes in ${file}`)
  const css = source('jobs.css')
  assert.match(css, /--dsw-alias-/)
  assert.match(css, /#d92d3a/)
  assert.match(css, /#f2555f/)
  assert.match(css, /\[data-theme='dark'\]/)
  assert.ok(!css.replace(/#d92d3a|#f2555f/g, '').includes('#'), 'no literal colours beyond the urgent red pair')
  assert.ok(!/rgb\(|hsl\(/.test(css), 'no literal rgb/hsl colours')
  assert.ok(!/orange|state-warn-primary/i.test(css.replace(/\/\*[\s\S]*?\*\//g, '')), 'never orange')
  for (const file of ['Jobs.jsx', 'Job.jsx', 'jobs.js']) {
    assert.ok(!/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/.test(source(file)), `no literal colours in ${file}`)
    assert.ok(!/from '@deepseek-ai\/|require\('@deepseek-ai\//.test(source(file)), `no DSH client package imports in ${file}`)
  }
})

// ---- Plan 033 S3: Track team and Under the desk ----

test('033 S3: Under the desk stops, resumes and reads a run through DSH sessions, never a queue', async () => {
  const calls = []
  const sessions = {
    using: async (id, opts, fn) => fn({
      ready: Promise.resolve(),
      binding: {
        session: {
          cancel: async () => { calls.push(['cancel', id]); return { ok: true } },
          prompt: async (content, mode) => { calls.push(['prompt', id, content?.[0]?.text, mode]); return { ok: true } },
        },
        eventSource: { getSnapshot: () => ({ entries: [{ type: 'event', event: { type: 'session/title', seq: 0, time: 1, data: { title: 'One run' } } }], revision: 1 }) },
      },
    }),
  }
  const { regs } = applied({ sessions })
  const desk = regs.find((r) => r.name === 'main' && r.key === 'hj-desk')
  const injected = desk.inject()
  assert.equal(typeof injected.runStop, 'function')
  assert.equal(typeof injected.runResume, 'function')
  assert.equal(typeof injected.readRunEvents, 'function')
  await injected.runStop('s1')
  await injected.runResume('s1')
  const snap = await injected.readRunEvents('s1')
  assert.deepEqual(calls, [
    ['cancel', 's1'],
    ['prompt', 's1', 'Continue from where you stopped.', 'queue'],
  ])
  assert.equal(snap.entries[0].event.type, 'session/title')
  // A remote refusal is an error, not a quiet success.
  const refuses = applied({ sessions: { using: async () => ({ ok: false, error: { message: 'the run was already over' } }) } })
  const refused = refuses.regs.find((r) => r.name === 'main' && r.key === 'hj-desk').inject()
  await assert.rejects(refused.runStop('s1'), /already over/)
  await assert.rejects(refused.runResume('s1'), /already over/)
  // Without the sessions service the buttons say so instead of pretending.
  const bare = applied()
  const bareDesk = bare.regs.find((r) => r.name === 'main' && r.key === 'hj-desk').inject()
  await assert.rejects(bareDesk.runStop('s1'), /session service is not ready/)
  await assert.rejects(bareDesk.readRunEvents('s1'), /session service is not ready/)
})

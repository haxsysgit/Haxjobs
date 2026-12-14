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

function loadClient(extra = {}) {
  let mod
  const window = { __ModuleLoader__: { load: (m) => { mod = m } }, ...extra }
  const any = () => null
  const React = { __esModule: true, createElement: (...a) => a, Fragment: 'F', createContext: () => ({ Provider: 'P', Consumer: 'C' }), useContext: () => null,
    useState: (v) => [typeof v === 'function' ? v() : v, () => {}], useEffect: () => {}, useLayoutEffect: () => {}, useRef: (v) => ({ current: v }),
    useMemo: (f) => f(), useCallback: (f) => f, useReducer: (r, i) => [i, () => {}], useId: () => '', forwardRef: (f) => f, memo: (f) => f,
    Children: { toArray: (x) => Array.isArray(x) ? x : [] }, StrictMode: 'S', Suspense: 'S', cloneElement: (x) => x, isValidElement: () => true, Component: class {}, PureComponent: class {} }
  const jsx = { jsx: (...a) => a, jsxs: (...a) => a, Fragment: 'F' }
  vm.runInNewContext(SRC, { window, globalThis: window, setTimeout, clearTimeout, console })
  assert.equal(mod.id, '@local/dsh-haxjobs-shell')
  return mod.factory((name) => name === 'react/jsx-runtime' ? jsx : React)
}

test('the app is one ModuleLoader module that answers its own shape', () => {
  const plugin = loadClient()
  assert.deepEqual(plain([...plugin.inject].sort()), ['layout', 'locale', 'slots'])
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

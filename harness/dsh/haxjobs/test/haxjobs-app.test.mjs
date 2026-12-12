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

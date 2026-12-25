// Plan 011.5, 16 December 2026: Connectors in You and the Gmail connector page, after Claude's connector UI (owner's
// images): a status chip, Overview and Permissions tabs, read-only, write and sorting tools, and Always allow / Needs
// approval / Never per tool. The shaping is tested through the built client; the source floor keeps the wiring.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import vm from 'node:vm'

const DIR = join(import.meta.dirname, '..', 'hj-shell')
const SRC = readFileSync(join(DIR, 'client.js'), 'utf8')
const source = (f) => readFileSync(join(DIR, 'app', f), 'utf8')
const plain = (v) => JSON.parse(JSON.stringify(v))

function loadClient() {
  let mod
  const window = { __ModuleLoader__: { load: (m) => { mod = m } } }
  const React = { __esModule: true, createElement: (...a) => a, Fragment: 'F', createContext: () => ({ Provider: 'P', Consumer: 'C' }), useContext: () => null,
    useState: (v) => [typeof v === 'function' ? v() : v, () => {}], useEffect: () => {}, useLayoutEffect: () => {}, useRef: (v) => ({ current: v }),
    useMemo: (f) => f(), useCallback: (f) => f, useReducer: (r, i) => [i, () => {}], useId: () => '', forwardRef: (f) => f, memo: (f) => f,
    Children: { toArray: (x) => Array.isArray(x) ? x : [] }, StrictMode: 'S', Suspense: 'S', cloneElement: (x) => x, isValidElement: () => true, Component: class {}, PureComponent: class {} }
  const jsx = { jsx: (...a) => a, jsxs: (...a) => a, Fragment: 'F' }
  vm.runInNewContext(SRC, { window, globalThis: window, setTimeout, clearTimeout, console })
  return mod.factory((name) => name === 'react/jsx-runtime' ? jsx : React)
}

const POLICY = {
  schema: 'hax.mail-tool-permissions/1',
  tools: [
    { id: 'mail_search', name: 'Search mail', group: 'read', value: 'always', options: [] },
    { id: 'mail_thread', name: 'Read a thread', group: 'read', value: 'always', options: [] },
    { id: 'mail_file', name: 'File mail', group: 'write', value: 'ask', options: [] },
    { id: 'mail_draft', name: 'Write a draft', group: 'write', value: 'always', options: [] },
    { id: 'mail_live', name: 'Read new mail', group: 'sort', value: 'always', options: [] },
  ],
  groups: [
    { id: 'read', label: 'Read-only tools', note: 'Read only.', tools: ['mail_search', 'mail_thread'], value: 'always' },
    { id: 'write', label: 'Write tools', note: 'Changes Gmail.', tools: ['mail_file', 'mail_draft'], value: null },
    { id: 'sort', label: 'Sorting and recording', note: 'Sorts mail.', tools: ['mail_live'], value: 'always' },
  ],
}

test('Gmail connector status: connected, sign-in needed, not connected, not set up and an old IMAP account', () => {
  const { connectorStatus, lastReadLabel } = loadClient().shape
  const connected = plain(connectorStatus({ gmail_client_ready: true, accounts: [{ label: 'apply', provider: 'gmail', connected: true, needs_reconnect: false, synced_at: '2026-12-16T13:31:20Z', records: 859 }] }))
  assert.equal(connected.key, 'connected')
  assert.equal(connected.label, 'Connected')
  assert.equal(connected.tone, 'ok')
  assert.deepEqual(connected.lastRead, '16 Dec 13:31')
  assert.equal(connected.records, 859)
  assert.equal(connected.canDisconnect, true)
  const reconnect = plain(connectorStatus({ accounts: [{ provider: 'gmail', connected: false, needs_reconnect: true, reconnect_reason: 'sign-in needed' }] }))
  assert.equal(reconnect.key, 'reconnect')
  assert.equal(reconnect.label, 'Sign-in needed')
  assert.equal(reconnect.canConnect, true)
  const none = plain(connectorStatus({ gmail_client_ready: true, accounts: [] }))
  assert.equal(none.key, 'none')
  assert.equal(none.label, 'Not connected')
  assert.equal(none.canConnect, true)
  const notSetUp = plain(connectorStatus({ gmail_client_ready: false, accounts: [] }))
  assert.equal(notSetUp.key, 'not_set_up')
  assert.equal(notSetUp.canConnect, false)
  assert.match(notSetUp.detail, /not set up on this computer yet/)
  const ownImap = plain(connectorStatus({ gmail_client_ready: true, accounts: [{ provider: 'imap', connected: true, password_set: true }] }))
  assert.equal(ownImap.key, 'none', 'an old IMAP account is not the Gmail connector')
  assert.equal(lastReadLabel('nonsense'), null)
})

test('Gmail connector tools: overview lists raw names by group; permissions keep each group and show Mixed', () => {
  const { overviewTools, permissionGroups } = loadClient().shape
  const tools = plain(overviewTools(POLICY))
  assert.deepEqual(tools.read, ['mail_search', 'mail_thread'])
  assert.deepEqual(tools.write, ['mail_file', 'mail_draft'])
  assert.deepEqual(tools.sort, ['mail_live'])
  const groups = plain(permissionGroups(POLICY))
  assert.deepEqual(groups.map((g) => g.label), ['Read-only tools', 'Write tools', 'Sorting and recording'])
  assert.deepEqual(groups[0].tools.map((t) => t.id), ['mail_search', 'mail_thread'])
  assert.equal(groups[0].value, 'always')
  assert.equal(groups[1].value, null, 'a group with mixed tools reads Mixed')
  assert.equal(groups[2].value, 'always')
})

test('the connector page: Overview and Permissions, account actions, no em dashes, and the Settings section', () => {
  const settings = source('v3/Settings.jsx')
  const conn = source('v3/Connectors.jsx')
  const css = source('v3/connectors.css')
  const store = source('v3/store.js')
  const hub = source('v3/Hub.jsx')
  const style = source('v3/hub.js')
  for (const word of ['Connectors', 'YouConnectors']) assert.ok(settings.includes(word), word)
  assert.match(settings, /<YouConnectors \/>/)
  assert.match(source('v3/store.js'), /openSettings\('connectors'\)/)
  for (const word of ['Overview', 'Permissions', 'Always allow', 'Needs approval', 'Never', 'Connect with Google', 'Reconnect', 'Disconnect', 'mail_connect', 'mail_disconnect', 'mail_tool_permission_set']) assert.ok(conn.includes(word), word)
  assert.ok(!conn.includes('\u2014'), 'no em dashes in the connector copy')
  assert.ok(!css.includes('\u2014'), 'no em dashes in the connector styles')
  assert.match(conn, /conn-tabs/)
  assert.match(conn, /conn-tool-row/)
  assert.match(conn, /confirmOff/)
  assert.match(store, /mailPermissions/)
  assert.match(store, /youConnector/)
  assert.match(store, /export function openConnector/)
  assert.match(hub, /openConnector/)
  assert.match(style, /connectorLink/)
  assert.match(style, /type: 'you', tab: 'connectors', connector: 'gmail'/)
})

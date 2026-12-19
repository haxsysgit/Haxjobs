// profile-watch, Client half. The bundle is a classic browser module, so the test loads it the way
// the page does (a stub `window.__ModuleLoader__`) and then checks the two pieces it renders: the
// pill at the sidebar foot and the menu that opens from it. Plain objects stand in for React
// elements, so every kind, every menu row and the placement arithmetic are checkable without a
// browser.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const HERE = import.meta.dirname
const SOURCE = readFileSync(join(HERE, '..', 'client.js'), 'utf8')
const PACKAGE = JSON.parse(readFileSync(join(HERE, '..', 'package.json'), 'utf8'))

/** A minimal React stand-in: elements are plain objects, hooks are inert. */
const REACT = {
  createElement(type, props, ...children) {
    return { type, props: props ?? {}, children: children.filter((child) => child !== null && child !== undefined && child !== false) }
  },
  Fragment: 'fragment',
  useState: (initial) => [typeof initial === 'function' ? initial() : initial, () => {}],
  useEffect: () => {},
  useRef: (value) => ({ current: value }),
}

/** Load the bundle against a stub window and materialize its module. */
function loadModule() {
  let registration
  const window = { __ModuleLoader__: { load: (value) => { registration = value } } }
  new Function('window', SOURCE)(window)
  return {
    registration,
    module: registration.factory((name) => {
      assert.equal(name, 'react')
      return REACT
    }),
  }
}

const T = (key) => key

/** All text in an element tree. */
function textOf(node) {
  if (node === null || node === undefined) return ''
  if (typeof node === 'string') return node
  return node.children.map(textOf).join(' ')
}

/** Every button label in the tree. */
function buttons(node, found = []) {
  if (node === null || node === undefined || typeof node === 'string') return found
  if (node.type === 'button') found.push(textOf(node))
  for (const child of node.children) buttons(child, found)
  return found
}

/** Find the first element matching a predicate. */
function find(node, predicate) {
  if (node === null || node === undefined || typeof node === 'string') return undefined
  if (predicate(node)) return node
  for (const child of node.children) {
    const hit = find(child, predicate)
    if (hit !== undefined) return hit
  }
  return undefined
}

/** A state document as the Host publishes it. */
function state(kind, extra = {}) {
  return {
    seq: 7,
    kind,
    file: 'C:/Users/example/.dsh/profiles/desktop/cordis.patch.yml',
    detail: '',
    at: new Date().toISOString(),
    autoReload: false,
    delaySeconds: 5,
    ...extra,
  }
}

const menuBase = { t: T, open: true, onReload: () => {}, onRestart: () => {}, onClose: () => {}, onToggle: () => {}, onCancel: () => {} }
const pillBase = { t: T, wide: true, onOpen: () => {} }

test('the bundle is a client package the loader can take', () => {
  const { registration, module } = loadModule()
  assert.equal(registration.id, PACKAGE.name)
  assert.equal(PACKAGE.dsh.client.platform, 'web')
  assert.deepEqual(module.inject, ['slots', 'locale'])
  assert.equal(typeof module.apply, 'function')
})

test('it registers one pill in the sidebar foot, under its own id', () => {
  const { module } = loadModule()
  const registered = []
  const dictionaries = []
  module.apply({
    effect: (factory) => { factory(); return () => {} },
    locale: { register: (ns, dictionary) => { dictionaries.push([ns, dictionary]) } },
    slots: {
      inject: (name, register) => register(),
      register: (options, component) => {
        registered.push({ options, component })
        return () => {}
      },
    },
  })
  assert.equal(dictionaries.length, 1)
  assert.equal(dictionaries[0][0], 'profile-watch')
  assert.equal(typeof dictionaries[0][1].en['pill.reload'], 'string')
  assert.deepEqual(registered[0].options, { name: 'conversation.session.header.utilities', id: 'profile-watch', order: 100, locale: 'profile-watch' })
  assert.equal(typeof registered[0].component, 'function')
})

test('the pill is hidden entirely while nothing pends, and labelled when something does', () => {
  const { module } = loadModule()
  assert.equal(module.pillView(null, pillBase), null, 'no quiet dot when idle')
  assert.equal(module.pillView(state('idle'), pillBase), null)
  assert.equal(module.pillView(state('applied'), pillBase), null)

  const pending = module.pillView(state('reload'), pillBase)
  assert.equal(pending.type, 'button')
  assert.equal(pending.props['data-profile-watch-pill'], 'reload')
  assert.equal(pending.props.title, 'pill.reload')
  assert.match(textOf(pending), /pill\.reload/)
})

test('the state colour is a custom property on the pill, and the dot paints with it', () => {
  const { module } = loadModule()
  const pill = module.pillView(state('restart'), pillBase)
  assert.equal(pill.props.style['--pw-tone'], 'var(--dsw-alias-state-error-primary)', 'a restart is red')
  assert.equal(module.describe(state('reload'), T).tone, 'var(--dsw-alias-state-warn-primary)', 'a reload is amber')
  assert.equal(module.describe(state('session'), T).tone, 'var(--dsw-alias-brand-primary)', 'a new session is blue')
  const dot = pill.children.find((child) => child?.props?.className === 'pw-dot')
  assert.equal(dot.props.style.color, 'var(--dsw-alias-state-error-primary)')
})

test('each kind has honest, short words', () => {
  const { module } = loadModule()
  assert.equal(module.describe(state('reload'), T).pill, 'pill.reload')
  assert.equal(module.describe(state('restart'), T).pill, 'pill.restart')
  assert.equal(module.describe(state('session'), T).pill, 'pill.session')
  assert.equal(module.describe(state('error'), T).pill, 'pill.error')
  assert.equal(module.describe(null, T).pill, 'pill.idle')
  assert.match(module.describe(state('restart', { detail: 'module-comparison' }), T).meta, /^[^\/]+\/cordis\.patch\.yml \u00b7 just now$/, 'the file and the time, not the jargon')
  assert.match(module.describe(state('error', { detail: 'yaml: line 4' }), T).meta, /yaml: line 4$/, 'an error keeps what went wrong')
  const base = Date.parse('2026-11-05T14:35:00.000Z')
  assert.equal(module.since('2026-11-05T14:35:00.000Z', base + 20000), 'just now')
  assert.equal(module.since('2026-11-05T14:35:00.000Z', base + 300000), '5 min ago')
  assert.equal(module.since('2026-11-05T14:35:00.000Z', base + 10800000), '3 h ago')
  assert.equal(module.since('2026-11-05T14:35:00.000Z', base + 172800000), '2 d ago')
  assert.equal(module.since(undefined), '')
})

test('nothing opens while nothing is pending, and a reload offers reload and restart', () => {
  const { module } = loadModule()
  assert.equal(module.panelView(null, menuBase), null)
  assert.equal(module.panelView(state('reload'), { ...menuBase, open: false }), null)

  const menu = module.panelView(state('reload'), menuBase)
  assert.equal(menu.props['data-profile-watch-menu'], 'reload')
  assert.match(textOf(menu), /panel\.reload\.title/)
  assert.match(textOf(menu), /cordis\.patch\.yml/, 'the short file name')
  assert.deepEqual(buttons(menu), ['action.reload', 'action.dismiss'])
})

test('a restart cannot be done from the page, so it says where to do it', () => {
  const { module } = loadModule()
  const menu = module.panelView(state('restart', { detail: 'module-comparison' }), menuBase)
  assert.equal(textOf(menu).includes('module-comparison'), false, 'no jargon')
  assert.match(textOf(menu), /panel\.restart\.hint/, 'the tray instruction')
  assert.equal(module.describe(state('restart'), T).kind, 'restart')
  assert.deepEqual(buttons(menu), ['action.dismiss'], 'no dead button')
})

test('a new session and an error only let you leave', () => {
  const { module } = loadModule()
  assert.deepEqual(buttons(module.panelView(state('session'), menuBase)), ['action.dismiss'])
  const error = module.panelView(state('error', { detail: 'yaml: line 4' }), menuBase)
  assert.match(textOf(error), /yaml: line 4/)
  assert.deepEqual(buttons(error), ['action.dismiss'])
})

test('nothing reloads by itself: no tick box and no countdown in the menu', () => {
  const { module } = loadModule()
  const menu = module.panelView(state('reload'), menuBase)
  assert.equal(find(menu, (node) => node.type === 'input'), undefined, 'no checkbox')
  assert.equal(textOf(menu).includes('auto.'), false, 'no automatic-reload wording')
  assert.equal(buttons(menu).some((label) => /reload automatically/i.test(label)), false)
})

test('the menu hangs from the pill itself, so no transformed ancestor can move it', () => {
  const css = SOURCE.match(/const CSS = \[([\s\S]*?)\]\.join/)[1]
  assert.ok(css.includes('.pw-anchor{position:relative'), 'the wrapper owns the position')
  assert.ok(css.includes('.pw-menu{position:absolute'), 'the menu is absolute inside it')
  assert.ok(css.includes('top:calc(100% + 6px)'), 'directly under the pill')
  assert.ok(css.includes('right:0'), 'right-aligned with it')
  assert.equal(css.includes('position:fixed'), false, 'no viewport coordinates at all')
})

test('the file label keeps the last two path segments and survives an empty path', () => {
  const { module } = loadModule()
  assert.equal(module.shortFile('/a/b/c/index.js'), 'c/index.js')
  assert.equal(module.shortFile('C:\\x\\y\\cordis.patch.yml'), 'y/cordis.patch.yml')
  assert.equal(module.shortFile(''), '')
  assert.equal(module.shortFile(undefined), '')
})

test('the half reports to the Host, and a failing registration says why', () => {
  const { module } = loadModule()
  const events = []
  const original = globalThis.fetch
  globalThis.fetch = (url, options) => {
    events.push({ url, body: JSON.parse(options.body) })
    return Promise.resolve({ ok: true })
  }
  try {
    const applyWith = (register) => module.apply({
      effect: (factory) => { factory(); return () => {} },
      locale: { register: () => () => {} },
      slots: { inject: (name, callback) => callback(), register },
    })

    applyWith(() => () => {})
    assert.deepEqual(events.map((event) => event.body.event), ['loaded', 'registered'])
    assert.ok(events.every((event) => event.url === '/profile-watch/client'))

    events.length = 0
    assert.throws(() => applyWith(() => {
      throw new Error('slot "conversation.session.header.utilities" is not declared')
    }), /not declared/)
    const failure = events.find((event) => event.body.event === 'error')
    assert.equal(failure.body.where, 'register')
    assert.match(failure.body.message, /not declared/)
  } finally {
    globalThis.fetch = original
  }
})

test('the stylesheet copies the harness values and respects reduced motion', () => {
  const css = SOURCE.match(/const CSS = \[([\s\S]*?)\]\.join/)[1]
  for (const needle of [
    'var(--dsw-menu-surface-fill)',
    'var(--dsw-menu-backdrop-filter)',
    'var(--dsw-elevation-prominent)',
    'var(--dsw-radius-lg)',
    'var(--dsw-alias-bg-layer-2)',
    'var(--dsw-alias-interactive-bg-hover)',
    'prefers-reduced-motion',
  ]) {
    assert.ok(css.includes(needle), needle)
  }
  assert.equal(SOURCE.includes('\u2014'), false, 'an em dash is in client.js')
})

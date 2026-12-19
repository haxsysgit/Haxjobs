// The HaxJobs profile label (added 2026-11-04): a Client plugin inside this bundle that shows
// the profile name in the window header. These tests keep the patch row, the configured text and
// both halves of the plugin from drifting apart, and they check the two halves for real: the
// Host half is imported and its injection table read, the Client half is loaded against a
// stub window and its component rendered. Written before the bundle was refreshed.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { GLOBAL_NAME, apply as hostApply } from '../hax-label/index.js'

const HERE = import.meta.dirname
const DIR = join(HERE, '..')
const PLUGIN_DIR = join(DIR, 'hax-label')
// This checkout's root as a file URL, so the row is checked on any OS (2026-11-18).
const ROOT_URL = pathToFileURL(resolve(DIR, '..', '..', '..')).href
const PATCH = readFileSync(join(DIR, 'cordis.patch.yml'), 'utf8').replaceAll(ROOT_URL, 'file://<ROOT>').replaceAll('file://$HAXJOBS_ROOT', 'file://<ROOT>')
const BUNDLE = JSON.parse(readFileSync(join(DIR, 'package.json'), 'utf8'))
const PACKAGE = JSON.parse(readFileSync(join(PLUGIN_DIR, 'package.json'), 'utf8'))
const HOST = readFileSync(join(PLUGIN_DIR, 'index.js'), 'utf8')
const CLIENT = readFileSync(join(PLUGIN_DIR, 'client.js'), 'utf8')

const ROW_START = '- id: hax-label\n'
const ROW = PATCH.slice(PATCH.indexOf(ROW_START), PATCH.indexOf('# deepseek-flash on the owner'))

// The owner asked for a label that always shows "HaxJobs", so the text is asserted literally
// here: changing it means changing the row, this test and nothing else.
const LABEL = 'HaxJobs'

/** A Host context that records listeners instead of running them. */
function hostContext() {
  const listeners = new Map()
  const warnings = []
  return {
    listeners,
    warnings,
    ctx: {
      on(event, listener) {
        listeners.set(event, listener)
      },
      logger: {
        warn(message) {
          warnings.push(message)
        },
      },
    },
  }
}

/** Load the Client bundle against a stub window and return its registration. */
function clientRegistration() {
  let registration
  const window = {
    __ModuleLoader__: {
      load(value) {
        registration = value
      },
    },
  }
  new Function('window', CLIENT)(window)
  return registration
}

/** A minimal React stand-in: enough to render one element with children. */
const REACT = {
  createElement(type, props, ...children) {
    return { type, props: props ?? {}, children }
  },
}

/** A Client context whose slot service records the registration. */
function clientContext() {
  const registered = []
  const injected = []
  return {
    registered,
    injected,
    ctx: {
      slots: {
        inject(name, register) {
          injected.push(name)
          return register()
        },
        register(options, component) {
          registered.push({ options, component })
          return () => {}
        },
      },
    },
  }
}

test('the bundle patch carries the label row with label HaxJobs', () => {
  assert.equal((PATCH.match(/- id: hax-label\n/g) ?? []).length, 1, 'exactly one hax-label row')
  assert.match(ROW, /- id: hax-label\n\s+name: file:\/\/<ROOT>\/harness\/dsh\/hax\/hax-label\/index\.js\n/)
  assert.match(ROW, /\n\s+config:\n\s+label: HaxJobs\n/)
})

test('the row loads this bundle\'s own plugin, and the bundle ships it', () => {
  // Loaded by absolute path like hax-activity and hj-policy, so a new session reads the checkout.
  assert.match(ROW, /hax-label\/index\.js/)
  assert.equal(existsSync(join(PLUGIN_DIR, 'index.js')), true)
  assert.equal(existsSync(join(PLUGIN_DIR, 'client.js')), true)
  assert.equal(BUNDLE.files.includes('hax-label'), true, 'the bundle lists the plugin folder in files')
})

test('the plugin is a package the Client loader can take', () => {
  // A client package needs a name, a version, and an exports["./client"] the loader can read.
  assert.equal(typeof PACKAGE.name, 'string')
  assert.notEqual(PACKAGE.name.trim(), '')
  assert.equal(typeof PACKAGE.version, 'string')
  assert.notEqual(PACKAGE.version.trim(), '')
  assert.equal(PACKAGE.exports['.'], './index.js')
  assert.equal(PACKAGE.exports['./client'], './client.js')
  assert.equal(PACKAGE.dsh.client.platform, 'web')
  // The slot owner and the slot service, named as packages, as the plugin contract requires.
  assert.deepEqual(PACKAGE.dsh.client.inject, [
    '@deepseek-ai/dsh-client-ui-slots',
    '@deepseek-ai/dsh-client-ui-conversation',
  ])
  // Display metadata for the bundle's plugin row, and an icon inside the package.
  assert.equal(existsSync(join(PLUGIN_DIR, 'locale', 'en.json')), true)
  assert.equal(existsSync(join(PLUGIN_DIR, 'icon.svg')), true)
  const meta = JSON.parse(readFileSync(join(PLUGIN_DIR, 'locale', 'en.json'), 'utf8'))
  assert.notEqual(meta.meta.title, undefined)
  assert.notEqual(meta.meta.description, undefined)
})

test('the Host half publishes the configured label to the page, and only that', () => {
  const host = hostContext()
  hostApply(host.ctx, { label: LABEL })
  assert.equal(host.listeners.has('webserver/index-inject'), true)
  const table = []
  host.listeners.get('webserver/index-inject')(table)
  assert.deepEqual(table, [{ kind: 'global', name: GLOBAL_NAME, value: { label: LABEL } }])
  assert.deepEqual(host.warnings, [])
})

test('the Host half draws nothing when the row carries no label, instead of guessing one', () => {
  for (const config of [undefined, {}, { label: '   ' }, { label: 7 }]) {
    const host = hostContext()
    hostApply(host.ctx, config)
    assert.equal(host.listeners.size, 0, JSON.stringify(config))
    assert.equal(host.warnings.length, 1, JSON.stringify(config))
  }
})

test('the Client half registers the resident header seat once, as the configured module', () => {
  const registration = clientRegistration()
  assert.equal(registration.id, PACKAGE.name, 'the factory id is the package name')
  const client = clientContext()
  const module = registration.factory((specifier) => {
    assert.equal(specifier, 'react')
    return REACT
  })
  assert.deepEqual(module.inject, ['slots'])
  module.apply(client.ctx)
  assert.deepEqual(client.injected, ['conversation.header.leading'])
  assert.equal(client.registered.length, 1)
  assert.deepEqual(client.registered[0].options, { name: 'conversation.header.leading' })
})

test('the Client half draws the published label and nothing without it', () => {
  const client = clientContext()
  clientRegistration().factory(() => REACT).apply(client.ctx)
  const Label = client.registered[0].component
  assert.equal(Label(), null, 'no published label')
  globalThis[GLOBAL_NAME] = { label: LABEL }
  try {
    const element = Label()
    assert.equal(element.type, 'span')
    assert.equal(element.props['data-hax-profile-label'], LABEL)
    assert.deepEqual(element.children, [LABEL])
    assert.equal(element.props.style.pointerEvents, 'none', 'the label is a marker, not a control')
  // The pill is green to mark the active profile, from the theme's success step.
  assert.match(element.props.style.background, /linear-gradient\(180deg/, 'a silver sheen, not a flat fill')
  assert.match(element.props.style.background, /--dsw-alias-bg-layer-2/, 'built on the surface')
  assert.match(element.props.style.boxShadow, /inset 0 1px 0/, 'a highlight along the top edge')
  assert.equal(/green/i.test(element.props.style.background), false, 'no green left')
  assert.match(element.props.style.border, /--dsw-alias-border-l1/, 'the original quiet border')
  assert.equal(element.props.style.color, 'var(--dsw-alias-label-secondary)', 'the original muted text')
  } finally {
    delete globalThis[GLOBAL_NAME]
  }
  assert.equal(Label(), null, 'unpublished again')
})

test('the label text lives in the row, not in the code', () => {
  // The owner asked for the text to come from the plugin config, so neither half may carry it.
  assert.equal(HOST.includes(LABEL), false, 'index.js hard-codes the label')
  assert.equal(CLIENT.includes(LABEL), false, 'client.js hard-codes the label')
  assert.equal(HOST.includes('\u2014'), false, 'an em dash is in index.js')
  assert.equal(CLIENT.includes('\u2014'), false, 'an em dash is in client.js')
})

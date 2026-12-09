// Plan 029 slice 1: the app's map. Every hj command has a home; every home is a view or Hax's tools; an unbuilt area
// says which plan builds it and still offers Ask Hax.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import vm from 'node:vm'
import { readScreens } from '../haxjobs-shell/index.js'

const ROOT = join(import.meta.dirname, '..', '..', '..', '..')
const DIR = join(import.meta.dirname, '..', 'haxjobs-shell')
const SRC = readFileSync(join(DIR, 'client.js'), 'utf8')

function loadClient() {
  let mod
  const window = { __ModuleLoader__: { load: (m) => { mod = m } } }
  const React = { createElement: (...a) => a, useState: (v) => [v, () => {}], useEffect: () => {}, useRef: (v) => ({ current: v }), useMemo: (f) => f(), useCallback: (f) => f, Fragment: 'F' }
  vm.runInNewContext(SRC, { window, globalThis: window, setTimeout, clearTimeout, console })
  assert.equal(mod.id, '@local/dsh-haxjobs-shell')
  return mod.factory((name) => { assert.equal(name, 'react'); return React })
}

function helpCommands() {
  const help = execFileSync(process.execPath, [join(ROOT, 'hj', 'bin', 'hj.mjs'), '--help'], { encoding: 'utf8' })
  return [...new Set(help.split('\n').map((l) => l.match(/^\s{2}hj\s+([a-z][a-z-]*)/)?.[1]).filter(Boolean))].sort()
}

test('029 map: every hj command has a home', () => {
  const map = readScreens()
  const commands = helpCommands()
  assert.ok(commands.length > 30)
  for (const command of commands) assert.ok(Object.hasOwn(map.commands, command), `${command} has no home`)
  for (const [command, home] of Object.entries(map.commands)) assert.ok(commands.includes(command), `${command} is not a command hj lists`)
})

test('029 map: every home is an area view or agent', () => {
  const map = readScreens()
  const { shape } = loadClient()
  const views = new Set(shape.screenIds())
  for (const area of map.areas) {
    assert.ok(area.id && area.label && typeof area.built !== 'undefined', JSON.stringify(area))
    assert.ok(views.has(area.id), `${area.id} is not a view in the client`)
  }
  const ids = new Set(map.areas.map((a) => a.id))
  for (const home of Object.values(map.commands)) assert.ok(home === 'agent' || ids.has(home), `${home} is not an area`)
})

test('029 map: an unbuilt area says which plan builds it, and offers Ask Hax', () => {
  const { shape } = loadClient()
  const text = shape.unbuiltArea({ id: 'looking_for', label: 'What you are looking for', built: '029' })
  assert.match(text, /029/)
  assert.match(text, /Ask Hax/)
  assert.match(text, /What you are looking for/)
})

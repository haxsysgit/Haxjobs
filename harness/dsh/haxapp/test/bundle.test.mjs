// Plan 017a S2 and 017b: the HaxApp bundle's manifest and patch. Written before the files.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'

const HERE = import.meta.dirname
const PKG = JSON.parse(readFileSync(join(HERE, '..', 'package.json'), 'utf8'))
// Comments explain the rules in words; only the rows count.
const PATCH = readFileSync(join(HERE, '..', 'cordis.patch.yml'), 'utf8').split('\n').filter((l) => !/^\s*#/.test(l)).join('\n')

/** The top-level rows that override a shipped row by id (`- id: x` at column 0), with their text. */
function overrides() {
  const out = {}
  const re = /^- id: ([\w-]+)\n((?:[ \t]+.*\n?)*)/gm
  for (const m of PATCH.matchAll(re)) out[m[1]] = m[2]
  return out
}

test('the package has the name and a non-empty version the loader needs (dsh-client-plugin skill, rule 1)', () => {
  assert.equal(PKG.name, '@local/dsh-haxapp')
  assert.match(PKG.version, /^\d+\.\d+\.\d+/)
  assert.equal(PKG.dsh?.bundle?.patch, './cordis.patch.yml')
})

test('the chat stays on (017a S1 gate (b), owner 2026-11-24): no row disables it', () => {
  const o = overrides()
  for (const id of ['ui-chat', 'ui-conversation']) assert.doesNotMatch(o[id] ?? '', /disabled:\s*true/, id)
})

test('017b S1: DSH\'s sidebar is switched off, and nothing else of the window is', () => {
  const o = overrides()
  assert.match(o['ui-sidebar'] ?? '', /disabled:\s*true/)
  for (const [id, body] of Object.entries(o)) {
    if (id === 'ui-sidebar' || !id.startsWith('ui-')) continue
    assert.doesNotMatch(body, /disabled:\s*true/, `${id} stays on`)
  }
})

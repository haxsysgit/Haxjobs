// Plan 017a S2: the HaxApp bundle's manifest and patch. Written before the files.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'

const HERE = import.meta.dirname
const PKG = JSON.parse(readFileSync(join(HERE, '..', 'package.json'), 'utf8'))
// Comments explain the rules in words; only the rows count.
const PATCH = readFileSync(join(HERE, '..', 'cordis.patch.yml'), 'utf8').split('\n').filter((l) => !/^\s*#/.test(l)).join('\n')

test('the package has the name and a non-empty version the loader needs (dsh-client-plugin skill, rule 1)', () => {
  assert.equal(PKG.name, '@local/dsh-haxapp')
  assert.match(PKG.version, /^\d+\.\d+\.\d+/)
  assert.equal(PKG.dsh?.bundle?.patch, './cordis.patch.yml')
})

test('the chat stays on (017a S1 gate (b), owner 2026-11-24): no row disables it', () => {
  for (const id of ['ui-chat', 'ui-conversation']) {
    const at = PATCH.indexOf(`- id: ${id}\n`)
    if (at === -1) continue
    const row = PATCH.slice(at, PATCH.indexOf('\n- ', at + 1) === -1 ? undefined : PATCH.indexOf('\n- ', at + 1))
    assert.doesNotMatch(row, /disabled:\s*true/, id)
  }
})

test('no write path to the campaign: no hj MCP server, no browser, no hax-activity row', () => {
  assert.doesNotMatch(PATCH, /hj-mcp\.mjs/)
  assert.doesNotMatch(PATCH, /serverName:\s*(hj|browser|hax-browser)\b/)
  assert.doesNotMatch(PATCH, /hax-activity/)
  assert.doesNotMatch(PATCH, /harness\/dsh\/hax\//)
})

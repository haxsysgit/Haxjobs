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

// ---- 017b S2: Hax inside HaxApp works in the sandbox, with no browser ----

const SANDBOX_WS = '/tmp/dsh/haxapp-sandbox/ws'

test('S2: the campaign tools run from the sandbox copy, with its own code and HJ_ROOT pinned to it', () => {
  const row = overrides()['mcp-hj'] ?? ''
  assert.match(row, /name: '@deepseek-ai\/dsh-mcp-client'/)
  assert.match(row, /serverName: hj\b/)
  assert.ok(row.includes(`- ${SANDBOX_WS}/hj/bin/hj-mcp.mjs`), 'the copy\'s own hj-mcp')
  assert.ok(row.includes(`cwd: ${SANDBOX_WS}\n`), 'cwd the copy')
  assert.ok(row.includes(`HJ_ROOT: ${SANDBOX_WS}\n`), 'HJ_ROOT the copy')
  assert.match(row, /failOnStartupError: true/, 'a missing copy stops the session instead of running Hax without tools')
})

test('S2: the activity log of a HaxApp task goes into the copy, not the real logs/hax', () => {
  const row = overrides()['hax-activity'] ?? ''
  assert.ok(row.includes(`logDir: ${SANDBOX_WS}/logs/hax`))
})

test('S2: no browser in HaxApp: both browser rows are switched off for good', () => {
  const o = overrides()
  for (const id of ['mcp-browser', 'mcp-browser-owner']) assert.match(o[id] ?? '', /^\s+disabled: true\s*$/m, id)
})

test('S2: nothing in the patch points a tool at the real campaign folder', () => {
  assert.doesNotMatch(PATCH, /\/home\/haxsys\/HJharness\/hj\/bin\/hj-mcp\.mjs/)
  assert.doesNotMatch(PATCH, /\/home\/haxsys\/HJharness\/logs\//)
  assert.doesNotMatch(PATCH, /cwd: \/home\/haxsys\/HJharness\s*$/m)
})

test('S2: a new chat in HaxApp starts in Hax mode', () => {
  const row = overrides()['agent-preset-registry'] ?? ''
  assert.match(row, /default: hax/)
  assert.match(row, /selectedDefault: hax/)
})

test('S2: a HaxApp chat may write only inside its workspace, the sandbox, and is never asked to allow more', () => {
  const row = overrides()['permission'] ?? ''
  assert.match(row, /name: '@deepseek-ai\/dsh-permission-presets'/)
  assert.match(row, /defaultPreset: sandbox-copy/)
  const preset = row.slice(row.indexOf('sandbox-copy:'))
  assert.match(preset, /sandbox: workspace-write/)
  assert.match(preset, /approval: never/)
  assert.doesNotMatch(row, /danger-full-access/, 'no full-access preset to switch to')
})

test('S2: the column is told where the sandbox is', () => {
  assert.match(PATCH, /- id: haxapp-shell[\s\S]*sandbox: \/home\/haxsys\/\.dsh\/haxapp-sandbox\/ws\n/)
})

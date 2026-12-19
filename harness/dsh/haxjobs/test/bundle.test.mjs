// Plan 017a S2 and 017b: the HaxJobs bundle's manifest and patch. Written before the files.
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
  assert.equal(PKG.name, '@local/dsh-haxjobs')
  assert.match(PKG.version, /^\d+\.\d+\.\d+/)
  assert.equal(PKG.dsh?.bundle?.patch, './cordis.patch.yml')
})

test('the chat stays on (017a S1 gate (b), owner 2026-11-24): no row disables it', () => {
  const o = overrides()
  for (const id of ['ui-chat', 'ui-conversation']) assert.doesNotMatch(o[id] ?? '', /disabled:\s*true/, id)
})

test('Plan 018: no window row is switched off here; Plan 032 S1: DSH\'s sidebar is the left column again', () => {
  const o = overrides()
  for (const [id, body] of Object.entries(o)) {
    if (!id.startsWith('ui-')) continue
    assert.doesNotMatch(body, /disabled:\s*true/, `${id} stays on`)
  }
  const web = readFileSync(join(import.meta.dirname, '..', '..', 'haxjobs-web', 'cordis.patch.yml'), 'utf8')
  // The places are its panel rows; the sidebar is HaxJobs' fork without New session, ui-workspace stays for the
  // navigation service, and its chat list is outranked by the app's rail.
  assert.match(web, /- id: hj-sidebar\n/)
  assert.match(web, /- id: ui-workspace\n/)
})

// ---- 2026-12-07: the app works on the real search through hj; since Plan 021 it works in the open person's folder --

// The checkout this test runs in: the bundle names its own checkout (live's is HJharness, dev's HJharness-dev).
// The bundle resolves its checkout and the active workspace from the environment.
const WS = 'process\\.env\\.HAXJOBS_WORKSPACE \\|\\| process\\.env\\.HJ_WORKSPACE \\|\\| process\\.cwd\\(\\)'
const workspaceOf = () => new RegExp(WS)
const CODE = 'process\\.env\\.HJ_CODE \\|\\| process\\.env\\.HAXJOBS_ROOT \\|\\| process\\.cwd\\(\\)'
const DEV = readFileSync(join(HERE, '..', 'dev.patch.yml'), 'utf8').split('\n').filter((l) => !/^\s*#/.test(l)).join('\n')
function rows(text) {
  const out = {}
  for (const m of text.matchAll(/^\s*- id: ([\w-]+)\n((?:[ \t]+(?!- id:).*\n?)*)/gm)) out[m[1]] = m[2]
  return out
}

test('Plan 018.5: the PII mask is on, messages only, so Hax still reads the person\'s own data', () => {
  const overrides = rows(readFileSync(join(HERE, '..', 'cordis.patch.yml'), 'utf8'))
  const mask = overrides.mask ?? ''
  assert.match(mask, /scope:\n\s+- messages/, 'the mask must not cover tool results: Hax drafts with them')
  assert.match(mask, /enabled: true/)
  assert.match(mask, /persistRestoreTable: true/)
})

test('the app keeps the Hax bundle\'s own hj and activity rows, so Hax writes the real search through hj', () => {
  const o = overrides()
  assert.equal(o['mcp-hj'], undefined, 'no override of mcp-hj in the bundle')
  assert.equal(o['hax-activity'], undefined, 'no override of hax-activity in the bundle')
  assert.doesNotMatch(PATCH, /haxjobs-sandbox/, 'the product names no sandbox')
})

test('the app reads and works in the open person folder, with the code kept apart', () => {
  const r = rows(PATCH)
  assert.match(r['hj-data'], workspaceOf())
  assert.match(r['hj-data'], new RegExp(`code: !!js "${CODE}"\\n`))
  assert.match(r['hj-shell'], workspaceOf())
})

test('Plan 020 slice 2: Hax has the owner\'s Chrome in the app, never the headless browser, and none in the sandbox', () => {
  const o = overrides()
  assert.match(o['mcp-browser'] ?? '', /^\s+disabled: true\s*$/m)
  assert.match(o['mcp-browser-owner'] ?? '', /^\s+disabled: false\s*$/m)
  const dev = rows(readFileSync(join(HERE, '..', 'dev.patch.yml'), 'utf8'))
  assert.match(dev['mcp-browser-owner'] ?? '', /^\s+disabled: true\s*$/m)
})

test('a new chat in the app starts in Hax mode', () => {
  const row = overrides()['agent-preset-registry'] ?? ''
  assert.match(row, /default: hax/)
  assert.match(row, /selectedDefault: hax/)
})

test('a chat in the app may write only inside its workspace and is never asked to allow more', () => {
  const row = overrides()['permission'] ?? ''
  assert.match(row, /name: '@deepseek-ai\/dsh-permission-presets'/)
  assert.match(row, /defaultPreset: campaign/)
  const preset = row.slice(row.indexOf('campaign:'))
  assert.match(preset, /sandbox: workspace-write/)
  assert.match(preset, /approval: never/)
  assert.doesNotMatch(row, /danger-full-access/, 'no full-access preset to switch to')
})

test('HaxjobsDev: every tool, log, read and chat points at the open person folder, and never falls back to the real search', () => {
  const r = rows(DEV)
  const hjBin = '(process.env.HJ_CODE || process.env.HAXJOBS_ROOT || process.cwd()) + \'/hj/bin/hj-mcp.mjs\''
  assert.ok(r['mcp-hj'].includes(hjBin), 'the dev checkout\'s own hj-mcp')
  assert.match(r['mcp-hj'], workspaceOf())
  assert.doesNotMatch(r['mcp-hj'], /HJ_ROOT/, 'no pinned root: the manifest in the cwd names the person')
  assert.match(r['mcp-hj'], /failOnStartupError: true/)
  assert.match(r['hax-activity'], workspaceOf())
  assert.match(r['hax-activity'], /\/logs\/hax/)
  assert.match(r['hj-data'], workspaceOf())
  assert.match(r['hj-data'], new RegExp(`code: !!js "${CODE}"\\n`))
  assert.match(r['hj-shell'], workspaceOf())
  // No Dev row may fall back to a fixed checkout or the real search.
  assert.doesNotMatch(DEV, /file:\/\//, 'no file URL rows')
  assert.doesNotMatch(DEV, /\/home\/|\/opt\//, 'no absolute checkout path')
  assert.doesNotMatch(DEV, /haxjobs-sandbox/, 'Dev no longer works in the sandbox copy')
})

test('HaxjobsDev restates the shell and data rows exactly, apart from the folders', () => {
  const r = rows(PATCH), d = rows(DEV)
  // Plan 021: both name the open person's folder for data and their own checkout for code.
  const norm = (s) => s.replace(/^\s+/gm, '').replace(/^#.*$/gm, '').replace(/\n+/g, '\n').trim()
  assert.equal(norm(d['hj-shell']), norm(r['hj-shell']))
  assert.equal(norm(d['hj-data']), norm(r['hj-data']))
})

test('one working copy: HaxjobsDev rows name local packages and carry no absolute path', () => {
  assert.doesNotMatch(DEV, /file:\/\//)
  assert.doesNotMatch(DEV, /\/home\/|\/opt\//)
  for (const id of ['hj-data', 'hj-shell', 'hj-sites', 'hj-context']) {
    assert.match(rows(DEV)[id], new RegExp(`name: '@local/dsh-haxjobs/${id}'`), id)
  }
})

// Plan 020, dev and live: a profile loads only its own checkout's code. DSH refuses a patch row whose name differs from
// the row it overrides ("name mismatch"), and then quietly keeps the other checkout's plugin; found 2026-12-08, when
// HaxJobs Dev still ran live's hj-tasks, hj-data and hj-shell.
test('the resolved config of this checkout\'s profile names no other checkout and has no name mismatch', async (t) => {
  const { existsSync } = await import('node:fs')
  const { execFileSync } = await import('node:child_process')
  const APP = process.env.DSH_APP || '/opt/DSH NEXT'
  const bin = join(APP, 'resources/app.asar/node_modules/@deepseek-ai/dsh/lib/bin.js')
  if (!existsSync(join(APP, 'dsh-desktop-next'))) return t.skip('DSH is not installed here')
  const root = join(HERE, '..', '..', '..', '..')
  const dev = root.endsWith('-dev')
  const args = dev ? ['--profile', 'HaxjobsDev', '--patch', join(HERE, '..', 'dev.patch.yml')] : ['--profile', 'Haxjobs']
  let out
  try {
    out = execFileSync(join(APP, 'dsh-desktop-next'), [bin, ...args, '--dump-config'], { env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 60_000 })
  } catch (error) { out = `${error.stdout ?? ''}${error.stderr ?? ''}` }
  assert.doesNotMatch(out, /name mismatch/)
  const other = dev ? root.replace(/-dev$/, '') : `${root}-dev`
  assert.ok(!out.includes(`${other}/`), `the config names ${other}`)
})

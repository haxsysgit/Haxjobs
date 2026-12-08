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

test('Plan 018: no window row is switched off here; DSH\'s sidebar is not in the web bundle at all', () => {
  const o = overrides()
  for (const [id, body] of Object.entries(o)) {
    if (!id.startsWith('ui-')) continue
    assert.doesNotMatch(body, /disabled:\s*true/, `${id} stays on`)
  }
  const web = readFileSync(join(import.meta.dirname, '..', '..', 'haxjobs-web', 'cordis.patch.yml'), 'utf8')
  assert.doesNotMatch(web, /- id: ui-sidebar\n/)
})

// ---- 2026-12-07: the app works on the real search through hj; HaxjobsDev rehearses on the sandbox copy ----

// The checkout this test runs in: the bundle names its own checkout (live's is HJharness, dev's HJharness-dev).
const REPO = join(HERE, '..', '..', '..', '..')
const SANDBOX_WS = '/tmp/dsh/haxjobs-sandbox/ws'
const DEV = readFileSync(join(HERE, '..', 'dev.patch.yml'), 'utf8').split('\n').filter((l) => !/^\s*#/.test(l)).join('\n')
function rows(text) {
  const out = {}
  for (const m of text.matchAll(/^\s*- id: ([\w-]+)\n((?:[ \t]+(?!- id:).*\n?)*)/gm)) out[m[1]] = m[2]
  return out
}

test('the app keeps the Hax bundle\'s own hj and activity rows, so Hax writes the real search through hj', () => {
  const o = overrides()
  assert.equal(o['mcp-hj'], undefined, 'no override of mcp-hj in the bundle')
  assert.equal(o['hax-activity'], undefined, 'no override of hax-activity in the bundle')
  assert.doesNotMatch(PATCH, /haxjobs-sandbox/, 'the product names no sandbox')
})

test('the app reads and works in the campaign folder', () => {
  const r = rows(PATCH)
  assert.match(r['haxjobs-data'], new RegExp(`root: ${REPO}\\n`))
  assert.match(r['haxjobs-data'], new RegExp(`workspace: ${REPO}\\n`))
  assert.match(r['haxjobs-shell'], new RegExp(`workspace: ${REPO}\\n`))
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

test('HaxjobsDev: every tool, log, read and chat points at the sandbox copy', () => {
  const r = rows(DEV)
  assert.ok(r['mcp-hj'].includes(`- ${SANDBOX_WS}/hj/bin/hj-mcp.mjs`), 'the copy\'s own hj-mcp')
  assert.ok(r['mcp-hj'].includes(`cwd: ${SANDBOX_WS}\n`))
  assert.ok(r['mcp-hj'].includes(`HJ_ROOT: ${SANDBOX_WS}\n`))
  assert.match(r['mcp-hj'], /failOnStartupError: true/)
  assert.ok(r['hax-activity'].includes(`logDir: ${SANDBOX_WS}/logs/hax`))
  assert.ok(r['haxjobs-data'].includes(`root: ${SANDBOX_WS}\n`))
  assert.ok(r['haxjobs-data'].includes(`workspace: ${SANDBOX_WS}\n`))
  assert.ok(r['haxjobs-shell'].includes(`workspace: ${SANDBOX_WS}\n`))
  assert.doesNotMatch(DEV, /\/home\/haxsys\/HJharness\/hj\/bin\/hj-mcp\.mjs/)
  assert.doesNotMatch(DEV, /\/home\/haxsys\/HJharness\/logs\//)
})

test('HaxjobsDev restates the shell and data rows exactly, apart from the folders', () => {
  const r = rows(PATCH), d = rows(DEV)
  // Plan 020: Dev's rows name the dev worktree's code and the sandbox's data; the bundle's name the live checkout for both.
  const norm = (s) => s.replace(/^\s+/gm, '').replace(/^#.*$/gm, '').replace(/\n+/g, '\n')
    .replace(/file:\/\/\S+?\/harness\//g, 'file://<CODE>/harness/').replace(/^(root|workspace): \S+$/gm, '$1: <DATA>').trim()
  assert.equal(norm(d['haxjobs-shell']), norm(r['haxjobs-shell']))
  assert.equal(norm(d['haxjobs-data']), norm(r['haxjobs-data']))
})

test('Plan 020: every plugin row HaxjobsDev loads by path comes from the dev worktree, never the live checkout', () => {
  const names = [...DEV.matchAll(/name: file:\/\/(\S+)/g)].map((m) => m[1])
  assert.ok(names.length >= 5)
  for (const n of names) assert.match(n, /^\/home\/haxsys\/HJharness-dev\//, n)
  assert.match(rows(DEV)['haxjobs-tasks'] ?? '', /HJharness-dev\/harness\/dsh\/haxjobs\/haxjobs-tasks/)
})

// Plan 020, dev and live: a profile loads only its own checkout's code. DSH refuses a patch row whose name differs from
// the row it overrides ("name mismatch"), and then quietly keeps the other checkout's plugin; found 2026-12-08, when
// HaxJobs Dev still ran live's haxjobs-tasks, haxjobs-data and haxjobs-shell.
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

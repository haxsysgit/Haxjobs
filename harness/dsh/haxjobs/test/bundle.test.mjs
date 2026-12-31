// Plan 017a S2 and 017b: the HaxJobs bundle's manifest and patch. Written before the files.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { dshFolder } from '../../bin/dsh-app.mjs'
import { haxjobsDshHome } from '../../bin/dsh-home.mjs'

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
  assert.equal(PKG.name, '@haxjobs/dsh-haxjobs')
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

// The checkout this test runs in.
const REPO = join(HERE, '..', '..', '..', '..')
// Plan 021: the data rows follow the open person under the profile's home; code stays this checkout.
// Plan 054: neither names a folder; the environment serve.mjs sets says both.
const WORKSPACE = 'process.env.HAXJOBS_WORKSPACE || process.env.HJ_WORKSPACE || process.cwd()'
const DEV_WORKSPACE = "process.env.HAXJOBS_WORKSPACE || process.env.HOME + '/.haxjobs-dev'"
const CODE = 'process.env.HJ_CODE || process.env.HAXJOBS_ROOT || process.cwd()'
const has = (row, text, what) => assert.ok((row ?? '').includes(text), `${what} reads ${text}`)
const DEV = readFileSync(join(HERE, '..', 'dev.patch.yml'), 'utf8').split('\n').filter((l) => !/^\s*#/.test(l)).join('\n')
function rows(text) {
  const out = {}
  for (const m of text.matchAll(/^\s*- id: ([\w-]+)\n((?:[ \t]+(?!- id:).*\n?)*)/gm)) out[m[1]] = m[2]
  return out
}

test('dsh-annotation is not bundled: the app ships without the third-party annotation plugin', () => {
  const snap = JSON.parse(readFileSync(join(HERE, '..', 'profile', 'package.json'), 'utf8'))
  assert.equal(snap.dependencies?.['@changfenhuang/dsh-annotation'], undefined)
  assert.equal((snap.dsh?.profile?.bundles ?? []).includes('@changfenhuang/dsh-annotation'), false)
  assert.doesNotMatch(readFileSync(join(HERE, '..', 'README.md'), 'utf8'), /then dsh-annotation/)
})

test('dsh-mask is not bundled: the app has no mask row and no plugin override', () => {
  const overrides = rows(readFileSync(join(HERE, '..', 'cordis.patch.yml'), 'utf8'))
  assert.equal(overrides.mask, undefined, 'no mask override row')
  assert.doesNotMatch(PATCH, /dsh-mask/, 'the bundle names no dsh-mask row')
})

test('the app keeps the Hax bundle\'s own hj and activity rows, so Hax writes the real search through hj', () => {
  const o = overrides()
  assert.equal(o['mcp-hj'], undefined, 'no override of mcp-hj in the bundle')
  assert.equal(o['hax-activity'], undefined, 'no override of hax-activity in the bundle')
  assert.doesNotMatch(PATCH, /haxjobs-sandbox/, 'the product names no sandbox')
})

test('the app reads and works in the open person folder, with the code kept apart', () => {
  const r = rows(PATCH)
  has(r['hj-data'], WORKSPACE, 'hj-data')
  has(r['hj-data'], `code: !!js "${CODE}"`, 'hj-data')
  has(r['hj-shell'], WORKSPACE, 'hj-shell')
})

test('Plan 020 slice 2: Hax has the owner\'s Chrome in the app, never the headless browser, and none in the sandbox', () => {
  const o = overrides()
  assert.match(o['mcp-browser'] ?? '', /^\s+disabled: true\s*$/m)
  assert.match(o['mcp-browser-owner'] ?? '', /^\s+disabled: false\s*$/m)
  const dev = rows(readFileSync(join(HERE, '..', 'dev.patch.yml'), 'utf8'))
  assert.match(dev['mcp-browser-owner'] ?? '', /^\s+disabled: true\s*$/m)
})

test('Plan 041 S3: the safety policy and HaxJobs permission gate are mounted on the open person workspace', () => {
  const row = rows(readFileSync(join(HERE, '..', 'cordis.patch.yml'), 'utf8'))['hj-policy'] ?? ''
  assert.match(row, /name: \.\.\/dsh-hj-policy\/index\.js\n/)
  assert.match(row, /workspace: !!js "process\.env\.HAXJOBS_WORKSPACE/)
  assert.match(row, /manifest: !!js "\(process\.env\.HAXJOBS_WORKSPACE/)
})

test('a new chat in the app starts in Hax mode', () => {
  const row = overrides()['agent-preset-registry'] ?? ''
  assert.match(row, /default: hax/)
  assert.match(row, /selectedDefault: hax/)
})

test('a new chat starts in HaxJobs access (workspace-write + ask); Full access is an explicit opt-in', () => {
  const row = overrides()['permission'] ?? ''
  assert.match(row, /name: '@deepseek-ai\/dsh-permission-presets'/)
  assert.match(row, /defaultPreset: campaign/)
  const campaign = row.slice(row.indexOf('campaign:'), row.indexOf('read-only:'))
  assert.match(campaign, /name: HaxJobs/)
  assert.match(campaign, /sandbox: workspace-write/)
  assert.match(campaign, /approval: ask/)
  const readOnly = row.slice(row.indexOf('read-only:'), row.indexOf('danger-full-access:'))
  assert.match(readOnly, /sandbox: read-only/)
  assert.match(readOnly, /approval: ask/)
  const full = row.slice(row.indexOf('danger-full-access:'))
  assert.match(full, /name: Full access/)
  assert.match(full, /sandbox: danger-full-access/)
  assert.match(full, /approval: never/)
  const defaultRow = row.slice(row.indexOf('defaultPreset:'))
  assert.match(defaultRow, /defaultPreset: campaign/)
  assert.doesNotMatch(defaultRow, /defaultPreset: danger-full-access/, 'Full access is never the default out of the box')
})

test('HaxjobsDev: every tool, log, read and chat points at the open person folder, and never falls back to the real search', () => {
  const r = rows(DEV)
  has(r['mcp-hj'], `(${CODE}) + '/hj/bin/hj-mcp.mjs'`, 'mcp-hj')
  has(r['mcp-hj'], DEV_WORKSPACE, 'mcp-hj')
  assert.doesNotMatch(r['mcp-hj'], /HJ_ROOT/, 'no pinned root: the manifest in the cwd names the person')
  assert.match(r['mcp-hj'], /failOnStartupError: true/)
  has(r['hax-activity'], DEV_WORKSPACE, 'hax-activity')
  assert.match(r['hax-activity'], /\/logs\/hax/)
  has(r['hj-data'], DEV_WORKSPACE, 'hj-data')
  has(r['hj-data'], `code: !!js "${CODE}"`, 'hj-data')
  has(r['hj-shell'], DEV_WORKSPACE, 'hj-shell')
  // One working copy (2026-12-09): this checkout holds the real search, so no Dev data row may fall back to it.
  assert.doesNotMatch(DEV, /file:|\/home\//)
  assert.doesNotMatch(DEV.replaceAll(CODE, ''), /process\.cwd\(\)/, 'a practice start with nobody named never works in the checkout')
  assert.doesNotMatch(DEV, /haxjobs-sandbox/, 'Dev no longer works in the sandbox copy')
})

test('HaxjobsDev restates the shell and data rows exactly, apart from the folders', () => {
  const r = rows(PATCH), d = rows(DEV)
  // Plan 021: both name the open person's folder for data and their own checkout for code. Dev leaves the plugin's name out: it changes
  // the settings of the bundle's row and cannot swap the plugin.
  const norm = (s) => s.replace(/^\s+/gm, '').replace(/^#.*$/gm, '').replace(/^name: .*$/gm, '').replaceAll(WORKSPACE, '<DATA>').replaceAll(DEV_WORKSPACE, '<DATA>').replace(/\n+/g, '\n').trim()
  assert.equal(norm(d['hj-shell']), norm(r['hj-shell']))
  assert.equal(norm(d['hj-data']), norm(r['hj-data']))
})

test('Plan 054: HaxjobsDev changes settings only; every plugin of ours comes from the bundle, once', () => {
  assert.doesNotMatch(DEV, /insert:/)
  assert.doesNotMatch(DEV, /name: '?(\.|file:|@local)/)
})

// Plan 020, dev and live: a profile loads only its own checkout's code. DSH refuses a patch row whose name differs from
// the row it overrides ("name mismatch"), and then quietly keeps the other checkout's plugin; found 2026-12-08, when
// HaxJobs Dev still ran live's hj-tasks, hj-data and hj-shell.
test('the resolved config of this checkout\'s profile names no other checkout and has no name mismatch', async (t) => {
  const { existsSync } = await import('node:fs')
  const { execFileSync } = await import('node:child_process')
  const APP = dshFolder()
  const bin = join(APP, 'resources/app.asar/node_modules/@deepseek-ai/dsh/lib/bin.js')
  if (!existsSync(join(APP, 'dsh-desktop-next'))) return t.skip('DSH is not installed here')
  const root = join(HERE, '..', '..', '..', '..')
  const dev = root.endsWith('-dev')
  const profile = dev ? 'HaxjobsDev' : 'Haxjobs'
  const args = dev ? ['--profile', 'HaxjobsDev', '--patch', join(HERE, '..', 'dev.patch.yml')] : ['--profile', 'Haxjobs']
  const dshHome = haxjobsDshHome()
  if (!existsSync(join(dshHome, 'profiles', profile, 'cordis.patch.yml'))) return t.skip('no HaxJobs profile is installed in this DSH home')
  let out
  try {
    out = execFileSync(join(APP, 'dsh-desktop-next'), [bin, ...args, '--dump-config'], { env: { ...process.env, ELECTRON_RUN_AS_NODE: '1', DSH_HOME: dshHome }, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 60_000 })
  } catch (error) { out = `${error.stdout ?? ''}${error.stderr ?? ''}` }
  assert.doesNotMatch(out, /name mismatch/)
  for (const id of ['hj-sites', 'hj-context', 'hj-policy', 'hj-shell']) assert.equal(out.split(`- id: ${id}\n`).length, 2, `${id} is loaded once`)
  const other = dev ? root.replace(/-dev$/, '') : `${root}-dev`
  assert.ok(!out.includes(`${other}/`), `the config names ${other}`)
})

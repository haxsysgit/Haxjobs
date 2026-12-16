// Plan 018.5 S1: the composition is the app, and the app's web bundle is a generated copy of DSH's own.
//
// The 2.0.25 upgrade found the 0.2.2 fork 43 rows behind upstream, and nothing failed until the app refused to start.
// These tests read the installed DSH and the bundle's file, so the same gap is one failing test naming the rows.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'

import { CUTS, FORK_ROWS, INSTALL, OUT, build, readInstalled } from '../../bin/web-bundle.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = join(HERE, '..', '..', '..', '..')
const file = readFileSync(OUT, 'utf8')
const installed = readInstalled()
const rows = (text) => [...text.matchAll(/^\s*- id: ([\w-]+)\s*$/gm)].map((m) => m[1])
const named = (text) => [...text.matchAll(/^\s*name: '([^']+)'/gm)].map((m) => m[1])

test('the web bundle is current for the installed DSH (the drift test)', () => {
  assert.equal(file, build(installed.patch, { version: installed.version }), 'run: node harness/dsh/bin/web-bundle.mjs')
})

test('HaxJobs 0.2.3: the cut rows leave the roster, and nothing else does', () => {
  const cut = CUTS.map(([id]) => id)
  assert.equal(new Set(cut).size, cut.length, 'the cut list repeats an id')
  const gone = rows(file)
  for (const id of cut) assert.ok(!gone.includes(id), `${id} is cut but still a row`)
  // Every row the shipped patch has, minus the cuts, is ours: the generator deletes nothing else.
  const shipped = rows(installed.patch)
  const replaced = new Set(FORK_ROWS.map((fork) => fork.replaces))
  assert.deepEqual(gone.filter((id) => shipped.includes(id)), shipped.filter((id) => !cut.includes(id) && !replaced.has(id)))
  // A forked row stays in the roster under its hj-* id, mounted from this checkout's fork.
  for (const fork of FORK_ROWS) {
    assert.ok(gone.includes(fork.id), `${fork.id} replaces ${fork.replaces} and must be a row`)
    assert.ok(named(file).includes(fork.url), `${fork.id} must name ${fork.url}`)
  }
})

test('HaxJobs 0.2.3: the page infrastructure DSH 0.2.3 needs is all there', () => {
  const keep = ['ui-react', 'ui-slots', 'ui-primitives', 'ui-dockkit', 'ui-responsive', 'script-realm',
    'script-realm-iframe', 'shared-texture', 'authentication-token', 'remote-connection', 'ui-session-status']
  const gone = rows(file)
  for (const id of keep) assert.ok(gone.includes(id), `${id} is missing; the client will not boot without it`)
})

test('Plan 033: the conversation is HaxJobs\' fork hj-conversation, and the layout is DSH\'s own', () => {
  assert.doesNotMatch(file, /@local\//)
  for (const fork of FORK_ROWS) {
    assert.ok(rows(file).includes(fork.id), `${fork.id} is not a row`)
    assert.ok(named(file).includes(fork.url), `${fork.id} is not mounted from the checkout's fork`)
  }
  assert.ok(named(file).includes('@deepseek-ai/dsh-client-ui-layout'))
})

test('Plan 033: the conversation fork is built and carries the HaxJobs compact composer', () => {
  const dir = join(REPO, 'harness', 'dsh', 'hj-conversation')
  const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))
  assert.equal(pkg.name, '@local/dsh-hj-conversation')
  assert.equal(pkg.dsh.client.platform, 'web')
  assert.equal(pkg.exports['./client'], './lib/client.js')
  const client = readFileSync(join(dir, 'lib', 'client.js'), 'utf8')
  assert.match(client, /__ModuleLoader__\.load\(\{id:"@local\/dsh-hj-conversation"/)
  assert.match(client, /Message Hax/)
  assert.match(client, /Ask Hax anything/)
  assert.match(client, /data-hj-composer/)
  assert.ok(readFileSync(join(dir, 'lib', 'index.js'), 'utf8').includes('maxConcurrentFileUploads'))
})

test('Plan 033 one Hax: the sidebar fork is built and carries no New session control', () => {
  const dir = join(REPO, 'harness', 'dsh', 'hj-sidebar')
  const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))
  assert.equal(pkg.name, '@local/dsh-hj-sidebar')
  assert.equal(pkg.dsh.client.platform, 'web')
  assert.equal(pkg.exports['./client'], './lib/client.js')
  const client = readFileSync(join(dir, 'lib', 'client.js'), 'utf8')
  assert.match(client, /__ModuleLoader__\.load\(\{id:"@local\/dsh-hj-sidebar"/)
  const root = readFileSync(join(dir, 'src', 'client', 'SidebarRoot.tsx'), 'utf8')
  assert.ok(!root.includes('newSessionRow'))
  assert.ok(!root.includes('openNewSession'))
  const leading = readFileSync(join(dir, 'src', 'client', 'HeaderLeadingControls.tsx'), 'utf8')
  assert.ok(!leading.includes('startSession'))
  assert.ok(readFileSync(join(dir, 'lib', 'index.js'), 'utf8').includes('export function apply'))
})

/** Every package HaxJobs' own patches name, checked against what this installation ships. */
test('HaxJobs 0.2.3: every package our patches name is installed', () => {
  const have = installedPackages()
  const patches = ['harness/dsh/hax/cordis.patch.yml', 'harness/dsh/haxjobs/cordis.patch.yml',
    'harness/dsh/haxjobs/dev.patch.yml', 'harness/dsh/haxjobs-web/cordis.patch.yml']
  const missing = []
  for (const rel of patches) {
    const text = readFileSync(join(REPO, rel), 'utf8')
    for (const m of text.matchAll(/^\s*name: '(@deepseek-ai\/[^']+)'/gm)) {
      const pkg = m[1].split('/')[1]
      if (!have.has(pkg)) missing.push(`${rel}: ${m[1]}`)
    }
  }
  assert.deepEqual([...new Set(missing)], [])
})

function installedPackages() {
  const report = spawnSync(join(INSTALL, 'dsh-desktop-next'), ['-e',
    `process.stdout.write(JSON.stringify(require('fs').readdirSync(${JSON.stringify(join(INSTALL, 'resources/app.asar/node_modules/@deepseek-ai'))})))`,
  ], { env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, encoding: 'utf8' })
  assert.equal(report.status, 0, report.stderr)
  return new Set(JSON.parse(report.stdout))
}

test('HaxJobs 0.2.3: every @deepseek-ai package the bundle names is installed', () => {
  const have = installedPackages()
  const missing = named(file).filter((n) => n.startsWith('@deepseek-ai/')).map((n) => n.split('/')[1])
    .filter((n) => !have.has(n))
  assert.deepEqual([...new Set(missing)], [])
})

test('HaxJobs 0.2.3: the preset registry is switched on here and the app keeps Hax as the default', () => {
  assert.match(file, /- id: agent-preset-registry\n  disabled: false\n  config:\n    default: standard/)
  const app = readFileSync(join(REPO, 'harness/dsh/haxjobs/cordis.patch.yml'), 'utf8')
  assert.match(app, /- id: agent-preset-registry\n[\s\S]{0,120}default: hax/)
})

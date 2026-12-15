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

import { CUTS, INSTALL, OUT, build, readInstalled } from '../../bin/web-bundle.mjs'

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
  assert.deepEqual(gone.filter((id) => shipped.includes(id)), shipped.filter((id) => !cut.includes(id)))
})

test('HaxJobs 0.2.3: the page infrastructure DSH 0.2.3 needs is all there', () => {
  const keep = ['ui-react', 'ui-slots', 'ui-primitives', 'ui-dockkit', 'ui-responsive', 'script-realm',
    'script-realm-iframe', 'shared-texture', 'authentication-token', 'remote-connection', 'ui-session-status']
  const gone = rows(file)
  for (const id of keep) assert.ok(gone.includes(id), `${id} is missing; the client will not boot without it`)
})

test('HaxJobs 0.2.3: no 0.2.2 fork is loaded, and the conversation and layout are DSH\'s own', () => {
  assert.doesNotMatch(file, /@local\//)
  for (const pkg of ['@deepseek-ai/dsh-client-ui-conversation', '@deepseek-ai/dsh-client-ui-layout']) {
    assert.ok(named(file).includes(pkg), `${pkg} is not named`)
  }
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

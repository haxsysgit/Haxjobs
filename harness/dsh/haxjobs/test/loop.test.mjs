// The DSH upgrade loop: the pure parts of port-verdict.mjs and fork-sync.mjs, then one live run of each against this
// machine's installed DSH.
//
// The live runs are the loop's own smoke test: both scripts judge the current checkout and install and must agree the
// surfaces are in place and no fork is out of line. The pure runs feed the same functions fixtures, so an upgrade that
// breaks a surface fails one named test instead of only the live script's exit code.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { test } from 'node:test'

import {
  findSlotDeclarations,
  judgePort,
  normalizeName,
  parseComposedConfig,
  parseStartupDiagnostics,
  readSurfaces,
} from '../../bin/port-verdict.mjs'
import {
  diffTrees,
  judgeFork,
  judgeForks,
  lineDiff,
  readInstalledSource,
  readLocalSource,
} from '../../bin/fork-sync.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = join(HERE, '..', '..', '..', '..')
const PROVEN = JSON.parse(readFileSync(join(REPO, 'harness/dsh/proven-dsh.json'), 'utf8'))

const surfaces = ({ rows = [], services = [], slots = [], forks = [] } = {}) => ({ note: 'fixture', rows, services, slots, forks })

/** A boot result as bootProfile returns one: `diagnostics` null is a clean boot. */
const bootClean = { ok: true, clean: true, url: 'http://127.0.0.1:1/', diagnosticsPath: null, diagnostics: null, error: null }
const failedLog = 'startup-2026-12-13T18-28-18.223Z-c929e23c-3f51-46c1-b817-3cf19a4907a8.log'

/** The shape DSH writes: the summary message, then the captured plugin and service state. */
const failureLog = `WARNING: Raw diagnostics may contain configuration or credential values from plugin errors. Review before sharing.

{
  timestamp: '2026-12-13T18:28:18.223Z',
  dshVersion: '0.2.3-alpha.4',
  profile: 'HaxjobsDev',
  error: StartupError: dsh: startup failed: 2 required plugins did not activate

  Failed plugins (1):
    webserver (required)
      Package: @deepseek-ai/dsh-host-webserver
      Error: listen EADDRINUSE: address already in use 127.0.0.1:3182
          at Server.setupListenHandle [as _listen2] (node:net:2390:16)

  Plugins waiting for services (2):
    Plugin                  Missing services
    hj-shell           webServer
    hj-data            webServer, agentPresets
      at auditStartupEntries (file:///opt/DSH%20NEXT/resources/app.asar/node_modules/@deepseek-ai/dsh-app-boot/lib/index.js:12433:31)
    [cause]: AggregateError: Plugin activation failures
  plugins: [
    {
      id: 'include:webserver',
      module: '@deepseek-ai/dsh-host-webserver',
      version: '0.2.3-alpha.4',
      state: 'failed',
      source: 'file:///home/example/.dsh/profiles/HaxjobsDev/',
      missing: [ [length]: 0 ]
    },
    {
      id: 'include:hj-shell',
      module: 'file:///home/example/HJharness/harness/dsh/haxjobs/hj-shell/index.js',
      version: 'unknown',
      state: 'pending',
      source: 'file:///home/example/.dsh/profiles/HaxjobsDev/',
      missing: [ 'webServer', [length]: 1 ]
    },
    {
      id: 'include:session',
      module: '@deepseek-ai/dsh-session-store',
      version: '0.2.3-alpha.4',
      state: 'active',
      source: 'file:///home/example/.dsh/profiles/HaxjobsDev/',
      missing: [ [length]: 0 ]
    },
  ],
  services: [
    {
      consumer: 'include:hj-shell',
      service: 'webServer',
      providers: [ [length]: 0 ]
    }
  ]
}
`

test('upgrade loop: a composed tree is read as id, name and disablement, with the line each row came from', () => {
  const composed = parseComposedConfig(`# == @deepseek-ai/dsh-base
- id: session
  name: '@deepseek-ai/dsh-session-store'
- id: tools
  name: '@deepseek-ai/dsh-tools'
  disabled: !!js "!ctx.get('profileContext')"
- id: hj-shell
  name: file:///srv/haxjobs/harness/dsh/haxjobs/hj-shell/index.js
  config:
    held:
      - match: 2026-11-23-exampleco8-
        why: held
# == @haxjobs/dsh-haxjobs
- id: preset-hax
  name: '@deepseek-ai/dsh-agent-preset'
`)
  assert.deepEqual(composed.rows.map((row) => row.id), ['session', 'tools', 'hj-shell', 'preset-hax'])
  assert.equal(composed.rows[0].name, '@deepseek-ai/dsh-session-store')
  assert.equal(composed.rows[0].line, 2)
  assert.equal(composed.rows[1].disabled, `!!js "!ctx.get('profileContext')"`)
  assert.equal(composed.rows[2].nameLine, 8)
  assert.match(composed.rows[2].nameText, /^name: file:\/\/\/srv\/haxjobs\//)
})

test('upgrade loop: a file: name compares through realpath, because the checkout has two spellings', () => {
  const dir = mkdtempSync(join(tmpdir(), 'port-verdict-'))
  try {
    mkdirSync(join(dir, 'real'))
    writeFileSync(join(dir, 'real', 'index.js'), 'export {}\n')
    symlinkSync(join(dir, 'real'), join(dir, 'link'))
    const real = pathToFileURL(join(dir, 'real', 'index.js')).href
    const linked = pathToFileURL(join(dir, 'link', 'index.js')).href
    assert.equal(normalizeName(linked), normalizeName(real))
    assert.equal(normalizeName(`'${linked}'`), normalizeName(real))
    assert.equal(normalizeName('@deepseek-ai/dsh-tools'), '@deepseek-ai/dsh-tools')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('upgrade loop: a row is MISSING by no id, a changed name, or a disabled row', () => {
  const composed = parseComposedConfig(`- id: session
  name: '@deepseek-ai/dsh-session-store'
- id: hj-shell
  name: '@deepseek-ai/dsh-client-ui-shell'
- id: hax-label
  name: 'file:///gone/index.js'
  disabled: true
`)
  const wanted = surfaces({
    rows: [
      { surface: 'foundation', id: 'session', name: '@deepseek-ai/dsh-session-store' },
      { surface: 'app', id: 'hj-shell', name: '@deepseek-ai/dsh-client-ui-shell-new' },
      { surface: 'hax', id: 'hax-label', name: 'file:///gone/index.js' },
      { surface: 'foundation', id: 'ui-chat', name: '@deepseek-ai/dsh-client-ui-chat' },
    ],
  })
  const verdict = judgePort(wanted, composed, bootClean, {})
  assert.equal(verdict.ok, false)
  const foundation = verdict.surfaces.find((surface) => surface.name === 'foundation')
  const missing = foundation.missing.map((check) => check.item)
  assert.deepEqual(missing, ['ui-chat'])
  const app = verdict.surfaces.find((surface) => surface.name === 'app')
  assert.equal(app.ok, false)
  assert.match(app.missing[0].evidence, /dump line 4: name: '@deepseek-ai\/dsh-client-ui-shell'; row names .* not /)
  const hax = verdict.surfaces.find((surface) => surface.name === 'hax')
  assert.match(hax.missing[0].evidence, /row is disabled/)
})

test('upgrade loop: a service is MISSING when the startup log says its plugin failed or waits, and passes on a clean boot', () => {
  const diagnostics = parseStartupDiagnostics(failureLog)
  assert.deepEqual(diagnostics.failed.map((entry) => entry.id), ['webserver'])
  assert.deepEqual(diagnostics.blocked.map((entry) => entry.plugin), ['hj-shell', 'hj-data'])
  assert.deepEqual(diagnostics.blocked[1].services, ['webServer', 'agentPresets'])
  assert.equal(diagnostics.plugins.find((entry) => entry.id === 'include:hj-shell').state, 'pending')
  assert.deepEqual(diagnostics.missingServices[0], { consumer: 'include:hj-shell', service: 'webServer' })

  const composed = parseComposedConfig(`- id: session
  name: '@deepseek-ai/dsh-session-store'
- id: hj-shell
  name: 'file:///srv/haxjobs/harness/dsh/haxjobs/hj-shell/index.js'
- id: hj-data
  name: 'file:///srv/haxjobs/harness/dsh/haxjobs/hj-data/index.js'
`)
  const wanted = surfaces({
    services: [
      { surface: 'foundation', plugin: 'session', service: 'sessions' },
      { surface: 'app', plugin: 'hj-shell', service: 'webServer' },
      { surface: 'app', plugin: 'hj-data', service: 'agentPresets' },
    ],
  })
  const failedBoot = {
    ok: false,
    clean: false,
    url: null,
    diagnosticsPath: `/home/example/.dsh/logs/${failedLog}`,
    diagnostics,
    error: 'dsh: startup failed',
  }
  const failed = judgePort(wanted, composed, failedBoot, {})
  assert.equal(failed.ok, false)
  const app = failed.surfaces.find((surface) => surface.name === 'app')
  assert.equal(app.services.length, 2)
  assert.ok(app.services.every((check) => check.ok === false))
  assert.ok(app.services.some((check) => new RegExp(failedLog).test(check.evidence) && /waits for webServer/.test(check.evidence)))
  const foundation = failed.surfaces.find((surface) => surface.name === 'foundation')
  assert.ok(foundation.services.every((check) => check.ok === true))

  const clean = judgePort(wanted, composed, bootClean, {})
  assert.equal(clean.ok, true)
  assert.match(clean.surfaces.find((surface) => surface.name === 'app').services[0].evidence, /clean boot/)
})

test('upgrade loop: a slot is found in the client sources that declare it, and reported from that source', () => {
  const sources = [
    { source: 'node_modules/@deepseek-ai/dsh-client-ui-layout/src/client/index.ts',
      text: `interface SlotMap {\n  'main': { kind: 'keyed'; scope: 'root' }\n}` },
    { source: 'harness/dsh/haxjobs/hj-shell/client.js',
      text: `children: { "haxjobs.app": { kind: "single", scope: "session" } },` },
  ]
  const hits = findSlotDeclarations(['main', 'haxjobs.app', 'gone.app'], sources)
  assert.deepEqual(hits.main, [{ source: sources[0].source, needle: `'main': { kind:` }])
  assert.deepEqual(hits['haxjobs.app'], [{ source: sources[1].source, needle: `"haxjobs.app": { kind:` }])
  assert.deepEqual(hits['gone.app'], [])

  const wanted = surfaces({
    slots: [
      { surface: 'app', slot: 'main' },
      { surface: 'app', slot: 'haxjobs.app' },
      { surface: 'app', slot: 'gone.app' },
    ],
  })
  const composed = parseComposedConfig('- id: app\n  name: app\n')
  const verdict = judgePort(wanted, composed, bootClean, {
    main: [{ ...hits.main[0], where: 'installed' }],
    'haxjobs.app': [{ ...hits['haxjobs.app'][0], where: 'local' }],
  })
  const app = verdict.surfaces.find((surface) => surface.name === 'app')
  assert.equal(app.ok, false)
  assert.deepEqual(app.missing.map((check) => check.item), ['gone.app'])
  assert.match(app.slots[0].evidence, /installed client package source node_modules\/@deepseek-ai\/dsh-client-ui-layout/)
  assert.match(app.slots[1].evidence, /app client source harness\/dsh\/haxjobs\/hj-shell\/client.js/)
})

test('upgrade loop: the surfaces registry is required', () => {
  assert.throws(() => readSurfaces('/nonexistent/haxjobs/surfaces.json'), /is missing; the lead writes it/)
})

test('upgrade loop: a line diff counts added and removed lines both ways', () => {
  assert.deepEqual(lineDiff('a\nb\nc', 'a\nb\nc'), { added: 0, removed: 0, changed: 0, exact: true })
  assert.deepEqual(lineDiff('a\nb\nc', 'a\nB\nc'), { added: 1, removed: 1, changed: 2, exact: true })
  assert.deepEqual(lineDiff('a\nb', 'a\nb\nc'), { added: 1, removed: 0, changed: 1, exact: true })
  assert.deepEqual(lineDiff('a\nb\nc', 'a\nb'), { added: 0, removed: 1, changed: 1, exact: true })
})

test('upgrade loop: a fork tree diff names each side and adds up the changed lines', () => {
  const ours = [
    { path: 'index.ts', text: 'a\nb\nc' },
    { path: 'ours.ts', text: 'export {}\n' },
  ]
  const installed = [
    { path: 'index.ts', text: 'a\nb' },
    { path: 'upstream.ts', text: 'export {}\n' },
  ]
  const diff = diffTrees(ours, installed)
  assert.deepEqual(diff.filesOnlyOurs, ['ours.ts'])
  assert.deepEqual(diff.filesOnlyUpstream, ['upstream.ts'])
  assert.deepEqual(diff.filesChanged, [{ path: 'index.ts', added: 1, removed: 0 }])
  assert.deepEqual([diff.differingLines, diff.addedFileLines, diff.removedFileLines, diff.changedLines], [1, 1, 1, 3])
})

test('upgrade loop: a fork is over budget or missing its side, and the version check is the kernel', () => {
  const tree = {
    root: 'harness/dsh/fork',
    files: [{ path: 'index.ts', text: 'a\nb\nc\nd' }],
  }
  const installedTree = { version: '0.2.3-alpha.4', files: [{ path: 'index.ts', text: 'a\nb' }] }
  const fork = { path: 'harness/dsh/fork', package: '@deepseek-ai/dsh-tools', budgetLines: 2, why: 'fixture' }
  const within = judgeFork(fork, tree, installedTree)
  assert.equal(within.ok, true)
  assert.deepEqual([within.changedLines, within.budgetLines, within.installedVersion], [2, 2, '0.2.3-alpha.4'])
  const over = judgeFork({ ...fork, budgetLines: 1 }, tree, installedTree)
  assert.equal(over.ok, false)
  assert.equal(over.overBudget, true)
  const absent = judgeFork(fork, null, installedTree)
  assert.equal(absent.ok, false)
  assert.match(absent.error, /is not in this checkout/)

  const registry = surfaces({ forks: [fork] })
  const same = judgeForks(registry, {
    proven: { dsh: '0.2.3-alpha.4', app: '2.0.25-next' },
    installed: { dsh: '0.2.3-alpha.4', app: '2.0.25-next' },
    trees: { [fork.path]: { ours: tree, installed: installedTree, installedVersion: '0.2.3-alpha.4' } },
  })
  assert.equal(same.ok, true)
  assert.match(same.note, /within budget/)
  const moved = judgeForks(registry, {
    proven: { dsh: '0.2.3-alpha.4', app: '2.0.25-next' },
    installed: { dsh: '0.2.4-alpha.1', app: '2.0.26-next' },
    trees: { [fork.path]: { ours: tree, installed: installedTree, installedVersion: '0.2.4-alpha.1' } },
  })
  assert.equal(moved.ok, false)
  assert.equal(moved.versionMoved, true)
  assert.match(moved.note, /0\.2\.3-alpha\.4 -> 0\.2\.4-alpha\.1/)
  const noForks = judgeForks(surfaces(), {
    proven: { dsh: '0.2.3-alpha.4' },
    installed: { dsh: '0.2.3-alpha.4' },
  })
  assert.equal(noForks.ok, true)
  assert.deepEqual(noForks.forks, [])
})

test('upgrade loop: a local fork folder is read from its src tree, or the folder itself when it has none', () => {
  const dir = mkdtempSync(join(tmpdir(), 'fork-sync-'))
  try {
    mkdirSync(join(dir, 'src', 'views'), { recursive: true })
    writeFileSync(join(dir, 'src', 'index.ts'), 'export {}\n')
    writeFileSync(join(dir, 'src', 'views', 'a.tsx'), 'export {}\n')
    writeFileSync(join(dir, 'src', 'notes.bin'), 'ignored\n')
    const read = readLocalSource(dir)
    assert.deepEqual(read.files.map((file) => file.path).sort(), ['index.ts', 'views/a.tsx'])
    assert.match(read.root, /src$/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

/** The scripts' JSON object, whichever line it starts on after the human output. */
function jsonOf(stdout) {
  const text = String(stdout ?? '')
  const at = text.indexOf('\n{')
  const raw = at >= 0 ? text.slice(at + 1) : text
  return JSON.parse(raw)
}

const DSH_APP = process.env.DSH_APP || '/opt/DSH NEXT'
const hasDsh = existsSync(join(DSH_APP, 'dsh-desktop-next'))
const devProfileFile = join(homedir(), '.dsh', 'profiles', 'HaxjobsDev', 'package.json')
let hasDevProfile = false
try { hasDevProfile = String(JSON.parse(readFileSync(devProfileFile, 'utf8'))?.dependencies?.['@haxjobs/dsh-haxjobs'] ?? '').includes(REPO) } catch { hasDevProfile = false }

test('upgrade loop: the installed client package source reader reads a real package tree through Electron', { skip: !hasDsh }, () => {
  const read = readInstalledSource('@deepseek-ai/dsh-session-store')
  assert.equal(read.version, PROVEN.dsh)
  assert.ok(read.files.length > 0)
  assert.ok(read.files.some((file) => file.path === 'index.ts'))
})

test('upgrade loop: port-verdict --json says every surface of this install is in place', { skip: !hasDsh || !hasDevProfile }, () => {
  const report = spawnSync(process.execPath, [join(REPO, 'harness/dsh/bin/port-verdict.mjs'), '--json'], {
    cwd: REPO,
    encoding: 'utf8',
    timeout: 180000,
  })
  assert.equal(report.status, 0, `${report.stdout}\n${report.stderr}`)
  const verdict = jsonOf(report.stdout)
  assert.equal(verdict.ok, true, verdict.note)
  assert.equal(verdict.boot.ok, true)
  assert.equal(verdict.boot.clean, true)
  assert.deepEqual(verdict.surfaces.map((surface) => surface.name), ['app', 'hax', 'foundation'])
  assert.ok(verdict.surfaces.every((surface) => surface.evidence.length > 0))
  assert.ok(verdict.surfaces.every((surface) => surface.ok))
})

test('upgrade loop: fork-sync --json reports both forks within budget and the installed DSH is the proven one', { skip: !hasDsh }, () => {
  const report = spawnSync(process.execPath, [join(REPO, 'harness/dsh/bin/fork-sync.mjs'), '--json'], {
    cwd: REPO,
    encoding: 'utf8',
    timeout: 180000,
  })
  assert.equal(report.status, 0, `${report.stdout}\n${report.stderr}`)
  const verdict = jsonOf(report.stdout)
  assert.equal(verdict.ok, true, verdict.note)
  assert.equal(verdict.versionMoved, false)
  assert.equal(verdict.installed.dsh, PROVEN.dsh)
  assert.equal(verdict.forks.length, 2)
  const expected = [
    ['harness/dsh/hj-conversation', '@deepseek-ai/dsh-client-ui-conversation'],
    ['harness/dsh/hj-sidebar', '@deepseek-ai/dsh-client-ui-sidebar'],
  ]
  for (const [path, pkg] of expected) {
    const fork = verdict.forks.find((item) => item.path === path)
    assert.ok(fork, path)
    assert.equal(fork.package, pkg)
    assert.equal(fork.ok, true)
    assert.ok(fork.changedLines > 0 && fork.changedLines <= fork.budgetLines,
      `${path} changed lines ${fork.changedLines} / ${fork.budgetLines}`)
  }
})

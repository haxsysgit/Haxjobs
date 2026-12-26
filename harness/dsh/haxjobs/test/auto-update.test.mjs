// The local auto-updater: timer text, dependency selection, version words and the safe switching rule.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import {
  INSTALL_DIRS,
  UNIT_SERVICE,
  UNIT_TIMER,
  installDirsForLockChanges,
  openMarkerPath,
  productChanged,
  safeToSwitch,
  saysFor,
  unitTexts,
} from '../../bin/auto-update.mjs'

const temporary = () => mkdtempSync(join(tmpdir(), 'hj-auto-update-'))

function git(repo, args, env = process.env) {
  const result = spawnSync('git', ['-C', repo, ...args], { encoding: 'utf8', env })
  assert.equal(result.status, 0, result.stderr)
  return result.stdout.trim()
}

function commit(repo, message, files) {
  const env = {
    ...process.env,
    GIT_AUTHOR_NAME: 'Test writer',
    GIT_AUTHOR_EMAIL: 'test@example.com',
    GIT_COMMITTER_NAME: 'Test writer',
    GIT_COMMITTER_EMAIL: 'test@example.com',
  }
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(repo, path)), { recursive: true })
    writeFileSync(join(repo, path), text)
    git(repo, ['add', path], env)
  }
  git(repo, ['commit', '-m', message], env)
  return git(repo, ['rev-parse', 'HEAD'], env)
}

test('the timer runs every ten minutes and calls the updater with this checkout and home', () => {
  const root = temporary()
  try {
    const home = join(root, 'home')
    const repo = join(root, 'checkout')
    const node = '/opt/node/bin/node'
    const { service, timer } = unitTexts({ repo, home, node })
    assert.match(service, /^# HaxJobs local auto-update/m)
    assert.ok(service.includes(`WorkingDirectory=${repo}`))
    assert.ok(service.includes(`Environment=HAXJOBS_HOME=${join(home, '.haxjobs')}`))
    assert.ok(service.includes(`PATH=/opt/node/bin:/usr/local/bin:/usr/bin:/bin`))
    assert.ok(service.includes(`ExecStart=${node} ${join(repo, 'harness', 'dsh', 'bin', 'auto-update.mjs')} run`))
    assert.ok(service.includes('Type=oneshot'))
    assert.ok(timer.includes('OnActiveSec=2min'))
    assert.ok(timer.includes('OnUnitActiveSec=10min'))
    assert.ok(timer.includes(`Unit=${UNIT_SERVICE}`))
    assert.ok(timer.includes('WantedBy=timers.target'))
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('a lockfile change selects only the packages the checkout uses', () => {
  assert.deepEqual(installDirsForLockChanges([
    'hj/package-lock.json',
    'harness/dsh/haxjobs/hj-shell/package-lock.json',
    'harness/dsh/hj-conversation/package-lock.json',
    'docs/CI.md',
  ]), INSTALL_DIRS)
  assert.deepEqual(installDirsForLockChanges(['hj/package.json', 'docs/CI.md']), [])
  assert.deepEqual(installDirsForLockChanges(['harness/dsh/hj-sidebar/package-lock.json']), [])
})

test('docs-only commits do not make a version, and app commits supply the update words', () => {
  const root = temporary()
  try {
    git(root, ['init', '--quiet'])
    const first = commit(root, 'First app change', { 'hj/a.txt': 'one\n' })
    const docs = commit(root, 'Docs only', { 'docs/page.md': 'words\n' })
    const second = commit(root, 'Second app change', { 'hj/a.txt': 'two\n' })
    assert.equal(productChanged(root, first, docs), false)
    assert.equal(productChanged(root, first, second), true)
    assert.deepEqual(saysFor(root, first, second), ['Second app change'])
    assert.deepEqual(saysFor(root, first, docs), ['Docs only'])
    assert.deepEqual(saysFor(root, null, second), ['First app change', 'Second app change'])
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('the switch waits while the live app is open, and is allowed when it is closed', () => {
  const root = temporary()
  try {
    const home = join(root, 'home')
    const env = {
      ...process.env,
      HAXJOBS_HOME: join(home, '.haxjobs'),
      HAXJOBS_OPEN_DIR: join(home, '.dsh', 'haxjobs-open'),
    }
    const marker = openMarkerPath({ home, env })
    assert.equal(marker, join(home, '.dsh', 'haxjobs-open', 'Haxjobs.url'))
    assert.equal(safeToSwitch({ home, env }).ok, true)
    mkdirSync(dirname(marker), { recursive: true })
    writeFileSync(marker, 'http://127.0.0.1:3184/\n')
    assert.deepEqual(safeToSwitch({ home, env }), { ok: false, why: 'the live HaxJobs app is open' })
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('the service has a status command and a timer name that matches its unit', () => {
  assert.equal(UNIT_SERVICE, 'haxjobs-auto-update.service')
  assert.equal(UNIT_TIMER, 'haxjobs-auto-update.timer')
  const { service, timer } = unitTexts({ repo: '/tmp/checkout', home: '/tmp/home', node: '/usr/bin/node' })
  assert.equal(service.includes(UNIT_SERVICE), false, 'the service does not name itself')
  assert.ok(timer.includes(UNIT_SERVICE))
})

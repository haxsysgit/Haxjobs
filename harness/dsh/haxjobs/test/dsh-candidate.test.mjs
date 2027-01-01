// Plan 055 slice 5: a ready trial becomes an isolated candidate; a broken trial is refused; only HaxjobsDev may select it.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promote, selectedCandidate, use } from '../../bin/dsh-candidate.mjs'
import { candidateInfo, candidateReport } from '../../bin/release.mjs'
import { dshForProfile } from '../../bin/serve.mjs'
import { harnessWords } from '../hj-shell/app/v3/settings.js'

function git(repo, args, env = process.env) {
  const result = spawnSync('git', ['-C', repo, ...args], { encoding: 'utf8', env })
  assert.equal(result.status, 0, result.stderr)
  return result.stdout.trim()
}

function trialApp(runtime, version) {
  const app = join(runtime, 'dsh-trials', version, 'app')
  mkdirSync(join(app, 'resources', 'app.asar', 'node_modules', '@deepseek-ai', 'dsh'), { recursive: true })
  writeFileSync(join(app, 'resources', 'app.asar', 'package.json'), JSON.stringify({ name: 'dsh-from-npm', version: 'npm' }) + '\n')
  writeFileSync(join(app, 'resources', 'app.asar', 'node_modules', '@deepseek-ai', 'dsh', 'package.json'), JSON.stringify({ name: '@deepseek-ai/dsh', version }) + '\n')
  writeFileSync(join(app, 'dsh-desktop-next'), `#!/bin/sh\nunset ELECTRON_RUN_AS_NODE\nexec "${process.execPath}" "$@"\n`)
  chmodSync(join(app, 'dsh-desktop-next'), 0o755)
  return app
}

test('a ready trial becomes a candidate; a broken trial is refused; only HaxjobsDev selects it', async () => {
  const root = mkdtempSync(join(tmpdir(), 'hj-dsh-candidate-'))
  const runtime = join(root, 'runtime')
  const env = { ...process.env, HAXJOBS_RUNTIME: runtime, HAXJOBS_HOME: join(root, 'home') }
  const repo = join(root, 'repo')
  mkdirSync(repo, { recursive: true })
  git(repo, ['init', '--quiet', '--initial-branch=main'])
  git(repo, ['config', 'user.name', 'Test writer'])
  git(repo, ['config', 'user.email', 'test@example.test'])
  writeFileSync(join(repo, 'README.md'), 'A trial commit.\n')
  git(repo, ['add', 'README.md'])
  git(repo, ['commit', '-m', 'Plan 055: a trial commit'])
  const commit = git(repo, ['rev-parse', '--short=8', 'HEAD'])
  const report = join(root, 'report.md')
  writeFileSync(report, '# DSH update report: 0.3.0-rc.5\n')

  trialApp(runtime, '0.3.0-rc.5')
  trialApp(runtime, '0.3.0-rc.6')
  const recordFile = join(root, 'dsh-releases.json')
  writeFileSync(recordFile, JSON.stringify({
    schema: 'haxjobs.dsh-releases/1',
    releases: [
      { version: '0.3.0-rc.5', verdict: 'ready', tried_at: '2027-01-01', against: '0.3.0-rc.3', commit, broke: [], tests: 1538, page: 'looked at', instructions: 0, forks: { 'hj-conversation': 0, 'hj-sidebar': 0 } },
      { version: '0.3.0-rc.6', verdict: 'broke', tried_at: '2027-01-01', against: '0.3.0-rc.3', commit, broke: ['tests: one check broke'], tests: 1537, page: 'looked at', instructions: 0, forks: {} },
    ],
  }, null, 2) + '\n')

  try {
    const result = promote('0.3.0-rc.5', { repo, env, home: root, recordFile, report, guides: ['https://example.test/upgrade-rc5'], now: new Date('2027-01-01T17:00:00Z') })
    assert.equal(result.already, false)
    assert.equal(result.entry.version, '0.3.0-rc.5')
    assert.equal(result.entry.dsh, '0.3.0-rc.5')
    assert.equal(result.entry.app, 'npm')
    assert.match(result.entry.folder.replace(/\\/g, '/'), /\/dsh\/0\.3\.0-rc\.5_npm$/)
    assert.equal(existsSync(join(result.entry.folder, 'dsh-desktop-next')), true)
    assert.equal(existsSync(join(result.entry.folder, 'haxjobs-copy.json')), true)
    assert.equal(result.entry.report, report)
    assert.deepEqual(result.entry.upgrade_guides, ['https://example.test/upgrade-rc5'])
    assert.equal(result.entry.changed_commits.length, 1)
    assert.match(result.entry.changed_commits[0], /^[0-9a-f]+ Plan 055: a trial commit$/)
    assert.equal(result.entry.trial.verdict, 'ready')
    assert.equal(result.entry.trial.tests, 1538)
    assert.equal(result.state.current, null, 'promoting does not select it for development')
    assert.equal(candidateReport('0.3.0-rc.5', { env, home: root }).text, readFileSync(report, 'utf8'))
    const before = candidateInfo({ env, home: root })
    assert.equal(before.selected, null)
    assert.deepEqual(before.candidates, [{ version: '0.3.0-rc.5', report }])

    assert.throws(() => promote('0.3.0-rc.6', { repo, env, home: root, recordFile }), /not ready.*cannot become a candidate/)
    assert.throws(() => promote('0.4.0-rc.9', { repo, env, home: root, recordFile }), /has no trial record/)
    assert.equal(existsSync(join(runtime, 'dsh', '0.3.0-rc.6_npm')), false, 'a broken trial is never copied')

    use('0.3.0-rc.5', { env, home: root })
    const selected = selectedCandidate({ env, home: root })
    assert.equal(selected.version, '0.3.0-rc.5')
    assert.equal(candidateInfo({ env, home: root }).selected, '0.3.0-rc.5')
    assert.match(harnessWords({ version: '0.3.0-rc.3', tried: [{ version: '0.3.0-rc.5', ready: true }], candidate: candidateInfo({ env, home: root }) }), /DSH 0\.3\.0-rc\.5 is a candidate for development and is selected for HaxjobsDev/)
    assert.equal(dshForProfile('HaxjobsDev', { env, home: root, app: () => ({ folder: '/proven', from: 'copy' }) }).from, 'candidate')
    const live = dshForProfile('Haxjobs', { env, home: root, app: () => ({ folder: '/proven', from: 'copy' }) })
    assert.deepEqual(live, { folder: '/proven', from: 'copy' }, 'the live profile ignores the selected candidate')

    use('none', { env, home: root })
    assert.equal(selectedCandidate({ env, home: root }), null)
    assert.equal(dshForProfile('HaxjobsDev', { env, home: root, app: () => ({ folder: '/proven', from: 'copy' }) }).folder, '/proven')

    use('0.3.0-rc.5', { env, home: root })
    spawnSync('chmod', ['-R', 'u+w', selected.folder])
    rmSync(join(selected.folder, 'dsh-desktop-next'))
    assert.throws(() => selectedCandidate({ env, home: root }), /missing/)
    assert.throws(() => use('0.3.0-rc.5', { env, home: root }), /missing/)
  } finally {
    spawnSync('chmod', ['-R', 'u+w', root])
    rmSync(root, { recursive: true, force: true })
  }
})

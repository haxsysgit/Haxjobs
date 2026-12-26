// The source-linked profile installer and doctor: write a profile from the checkout with no hard-coded paths.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
const INSTALL = join(REPO, 'scripts', 'install-profile.mjs')
const DOCTOR = join(REPO, 'scripts', 'doctor.mjs')

test('044: install-profile writes a relocatable profile and doctor accepts it', () => {
  const home = mkdtempSync(join(tmpdir(), 'hj-install-'))
  try {
    const out = execFileSync(process.execPath, [INSTALL, '--home', home, '--profile', 'HaxJobsTest', '--no-install'], { cwd: REPO, encoding: 'utf8' })
    assert.match(out, /wrote package\.json and profile patch/)
    const dir = join(home, 'profiles', 'HaxJobsTest')
    const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))
    for (const name of ['@local/dsh-hax', '@local/dsh-haxjobs', '@local/dsh-haxjobs-web', '@local/dsh-hj-conversation', '@local/dsh-hj-sidebar', '@local/dsh-hj-policy']) {
      assert.match(pkg.dependencies[name], /^link:\//, name)
      assert.ok(existsSync(pkg.dependencies[name].slice('link:'.length)), `link target exists for ${name}`)
    }
    assert.deepEqual(pkg.dsh.profile.bundles, ['@deepseek-ai/dsh-base', '@local/dsh-haxjobs-web', '@local/dsh-hax', '@local/dsh-haxjobs'])
    const hardcoded = ['', 'opt', 'haxjobs'].join('/')
    assert.equal(readFileSync(join(dir, 'package.json'), 'utf8').includes(hardcoded), false)
    assert.ok(existsSync(join(dir, 'cordis.patch.yml')))
    const doctor = execFileSync(process.execPath, [DOCTOR, '--home', home, '--profile', 'HaxJobsTest'], { cwd: REPO, encoding: 'utf8' })
    assert.match(doctor, /ok\s+profile HaxJobsTest at /)
    assert.match(doctor, /bundle patches carry no absolute checkout paths/)
    assert.match(doctor, /doctor: ok/)
  } finally {
    rmSync(home, { recursive: true, force: true })
  }
})

test('044: install-profile defaults to HaxJobs own DSH home and the Haxjobs profile', () => {
  const home = mkdtempSync(join(tmpdir(), 'hj-install-default-'))
  try {
    const out = execFileSync(process.execPath, [INSTALL, '--no-install'], { cwd: REPO, env: { ...process.env, HAXJOBS_DSH_HOME: home }, encoding: 'utf8' })
    assert.match(out, /profile Haxjobs\n/)
    assert.ok(existsSync(join(home, 'profiles', 'Haxjobs', 'package.json')))
  } finally {
    rmSync(home, { recursive: true, force: true })
  }
})

test('044: install-profile refuses to replace a different existing profile without --force', () => {
  const home = mkdtempSync(join(tmpdir(), 'hj-install-'))
  try {
    execFileSync(process.execPath, [INSTALL, '--home', home, '--profile', 'HaxJobsTest', '--no-install'], { cwd: REPO })
    const dir = join(home, 'profiles', 'HaxJobsTest')
    const changed = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))
    changed.name = 'different-profile'
    execFileSync(process.execPath, ['-e', `require('node:fs').writeFileSync(${JSON.stringify(join(dir, 'package.json'))}, ${JSON.stringify(JSON.stringify(changed))})`])
    assert.throws(() => execFileSync(process.execPath, [INSTALL, '--home', home, '--profile', 'HaxJobsTest', '--no-install'], { cwd: REPO, stdio: 'pipe' }), /already has a different profile/)
    execFileSync(process.execPath, [INSTALL, '--home', home, '--profile', 'HaxJobsTest', '--no-install', '--force'], { cwd: REPO, stdio: 'pipe' })
    assert.equal(JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')).name, 'dsh-profile-HaxJobsTest')
  } finally {
    rmSync(home, { recursive: true, force: true })
  }
})

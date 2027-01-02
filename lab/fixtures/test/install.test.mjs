// The source-linked profile installer and doctor: write a profile from the checkout with no hard-coded paths.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import { linkProfile, linksNeeded, PACKAGES } from '../../../harness/dsh/bin/profile-links.mjs'

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
const INSTALL = join(REPO, 'scripts', 'install-profile.mjs')
const DOCTOR = join(REPO, 'scripts', 'doctor.mjs')

test('044: install-profile writes a relocatable profile and doctor accepts it', () => {
  const home = mkdtempSync(join(tmpdir(), 'hj-install-'))
  const appHome = join(home, 'app-home')
  try {
    const out = execFileSync(process.execPath, [INSTALL, '--home', home, '--profile', 'HaxJobsTest', '--no-install', '--app-home', appHome], { cwd: REPO, encoding: 'utf8' })
    assert.match(out, /wrote package\.json and profile patch/)
    assert.ok(existsSync(join(appHome, '.agents', 'skills', 'assess', 'SKILL.md')), 'install-profile installs the shipped skills when given an app home')
    assert.ok(existsSync(join(appHome, '.agents', 'shipped-skills.json')))
    assert.equal(existsSync(join(appHome, '.agents', 'skills', 'haxjobs-build')), false, 'a developer skill is not installed')
    const dir = join(home, 'profiles', 'HaxJobsTest')
    const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))
    for (const name of ['@haxsys/dsh-hax', '@haxsys/dsh-haxjobs', '@haxsys/dsh-haxjobs-web', '@haxsys/dsh-hj-conversation', '@haxsys/dsh-hj-sidebar', '@haxsys/dsh-hj-policy']) {
      assert.match(pkg.dependencies[name], /^link:\//, name)
      assert.ok(existsSync(pkg.dependencies[name].slice('link:'.length)), `link target exists for ${name}`)
    }
    assert.deepEqual(pkg.dsh.profile.bundles, ['@deepseek-ai/dsh-base', '@haxsys/dsh-haxjobs-web', '@haxsys/dsh-hax', '@haxsys/dsh-haxjobs'])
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

test('044: profile-links moves old @local and @haxjobs names to @haxsys and rewrites saved links', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'hj-profile-links-'))
  try {
    const code = join(tmp, 'code')
    for (const at of Object.values(PACKAGES)) mkdirSync(join(code, at), { recursive: true })
    const profile = join(tmp, 'profile')
    mkdirSync(profile, { recursive: true })
    const oldDeps = Object.fromEntries(Object.keys(PACKAGES).map((name, i) => [name.replace('@haxsys/', i % 2 ? '@local/' : '@haxjobs/'), `link:/old/${name.split('/').pop()}`]))
    writeFileSync(join(profile, 'package.json'), JSON.stringify({
      name: 'dsh-profile-LinksTest',
      private: true,
      dependencies: oldDeps,
      dsh: { profile: { bundles: ['@deepseek-ai/dsh-base', '@local/dsh-haxjobs-web', '@haxjobs/dsh-hax', '@local/dsh-haxjobs'] } },
    }, null, 2) + '\n')
    const saved = [
      '- id: ui-conversation',
      '  name: file:///old/profile/node_modules/@local/dsh-hj-conversation/lib/index.js',
      '- id: ui-sidebar',
      '  name: file:///old/profile/node_modules/@haxjobs/dsh-hj-sidebar/lib/index.js',
      '',
    ].join('\n')
    writeFileSync(join(profile, 'cordis.patch.yml'), saved)

    assert.ok(linksNeeded({ profile, code }).length > 0)
    linkProfile({ profile, code })
    const pkg = JSON.parse(readFileSync(join(profile, 'package.json'), 'utf8'))
    assert.deepEqual(Object.keys(pkg.dependencies).sort(), Object.keys(PACKAGES).sort())
    for (const name of Object.keys(PACKAGES)) assert.match(pkg.dependencies[name], /^link:\//)
    assert.deepEqual(pkg.dsh.profile.bundles, ['@deepseek-ai/dsh-base', '@haxsys/dsh-haxjobs-web', '@haxsys/dsh-hax', '@haxsys/dsh-haxjobs'])
    for (const name of Object.keys(PACKAGES)) assert.ok(existsSync(join(profile, 'node_modules', ...name.split('/'))), name)
    const patch = readFileSync(join(profile, 'cordis.patch.yml'), 'utf8')
    assert.match(patch, /node_modules\/@haxsys\/dsh-hj-conversation\/lib\/index\.js/)
    assert.match(patch, /node_modules\/@haxsys\/dsh-hj-sidebar\/lib\/index\.js/)
    assert.doesNotMatch(patch, /@local\//)
    assert.doesNotMatch(patch, /@haxjobs\//)
    assert.deepEqual(linksNeeded({ profile, code }), [])
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
})

// Plan 044: the public packages are complete, and their tarballs install into a temporary DSH home without source links.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { PACKAGES, REPO, packAll } from '../../../scripts/pack-packages.mjs'

const byName = (name) => PACKAGES.find((pkg) => pkg.name === name)
const manifest = (pkg) => JSON.parse(readFileSync(join(REPO, pkg.folder, 'package.json'), 'utf8'))

const requiredFiles = {
  '@haxjobs/dsh-haxjobs': [
    'LICENSE',
    'cordis.patch.yml',
    'hj-guard/index.js',
    'hj-tasks/index.js',
    'hj-turn/index.js',
    'hj-data/index.js',
    'hj-shell/index.js',
    'hj-shell/client.js',
    'hj-shell/app/fonts/public-sans-normal-400-latin.woff2',
    'hj-sites/index.js',
    'hj-context/index.js',
    'hj-roles/index.js',
    'brand/hax-mascot.svg',
    'profile/cordis.patch.yml',
  ],
  '@haxjobs/dsh-hax': ['LICENSE', 'cordis.patch.yml', 'hax-activity/index.js', 'hax-label/index.js', 'hax-label/client.js', 'locale/en.json', 'icon.svg'],
  '@haxjobs/dsh-haxjobs-web': ['LICENSE', 'cordis.patch.yml'],
  '@haxjobs/dsh-hj-conversation': ['LICENSE', 'lib/index.js', 'lib/client.js', 'locale/en.json'],
  '@haxjobs/dsh-hj-sidebar': ['LICENSE', 'lib/index.js', 'lib/client.js'],
  '@haxjobs/dsh-hj-policy': ['LICENSE', 'index.js', 'haxjobs-permissions.mjs', 'other-person.mjs', 'policy.json'],
}

test('044: every published package carries its runtime files and publication metadata', () => {
  for (const pkg of PACKAGES) {
    const json = manifest(pkg)
    assert.equal(json.name, pkg.name)
    assert.notEqual(json.private, true, `${pkg.name} is still private`)
    assert.equal(json.license, 'MIT')
    assert.equal(json.repository?.url, 'git+https://github.com/haxsysgit/Haxjobs.git')
    assert.equal(json.repository?.directory, pkg.folder)
    assert.equal(json.engines?.dsh, '^0.3.0-rc.3')
    assert.ok(json.engines?.node, `${pkg.name} names its Node version`)
    assert.equal(json.publishConfig?.access, 'public')
    assert.ok(Array.isArray(json.files) && json.files.length, `${pkg.name} lists its files`)
    if (pkg.name === '@haxjobs/dsh-hj-policy') assert.equal(json.main, 'index.js')
    else assert.ok(json.dsh?.bundle || json.dsh?.client, `${pkg.name} declares its DSH role`)
  }
  for (const [name, files] of Object.entries(requiredFiles)) {
    const json = manifest(byName(name))
    const listed = json.files.join('\n')
    for (const file of files) {
      assert.ok(existsSync(join(REPO, byName(name).folder, file)), `${name} has ${file}`)
      if (file !== 'LICENSE') assert.ok(listed.includes(file.split('/')[0]), `${name} ships ${file}`)
    }
  }
  assert.deepEqual(manifest(byName('@haxjobs/dsh-haxjobs')).dependencies, { '@haxjobs/dsh-hj-policy': '0.1.0' })
  assert.deepEqual(manifest(byName('@haxjobs/dsh-haxjobs-web')).dependencies, {
    '@haxjobs/dsh-hj-conversation': '0.1.0',
    '@haxjobs/dsh-hj-sidebar': '0.1.0',
  })
})

test('044: packed tarballs install into a temporary DSH home without source links', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'hj-pack-smoke-'))
  try {
    const packed = packAll({ out: join(tmp, 'tarballs') })
    for (const pkg of PACKAGES) assert.ok(packed.packages.some((item) => item.name === pkg.name))
    for (const item of packed.packages) {
      assert.ok(existsSync(item.tarball), `${item.name} tarball exists`)
      for (const file of requiredFiles[item.name]) {
        assert.ok(item.files.includes(file), `${item.name} tarball contains ${file}`)
      }
    }

    const home = join(tmp, 'dsh-home')
    const profile = join(home, 'profiles', 'HaxjobsPackTest')
    mkdirSync(profile, { recursive: true })
    const dependencies = Object.fromEntries(packed.packages.map((item) => [item.name, `file:${item.tarball}`]))
    writeFileSync(join(profile, 'package.json'), JSON.stringify({
      name: 'dsh-profile-HaxjobsPackTest',
      private: true,
      dependencies,
      dsh: {
        profile: {
          bundles: ['@deepseek-ai/dsh-base', '@haxjobs/dsh-haxjobs-web', '@haxjobs/dsh-hax', '@haxjobs/dsh-haxjobs'],
        },
      },
    }, null, 2) + '\n')
    copyFileSync(join(REPO, 'harness', 'dsh', 'haxjobs', 'profile', 'cordis.patch.yml'), join(profile, 'cordis.patch.yml'))

    const install = spawnSync('npm', ['install', '--ignore-scripts', '--no-audit', '--no-fund', '--no-package-lock'], {
      cwd: profile,
      env: { ...process.env, npm_config_update_notifier: 'false' },
      encoding: 'utf8',
    })
    assert.equal(install.status, 0, (install.stderr || install.stdout || '').trim().slice(0, 600))

    for (const pkg of PACKAGES) {
      const at = join(profile, 'node_modules', ...pkg.name.split('/'))
      const stat = lstatSync(at)
      assert.equal(stat.isSymbolicLink(), false, `${pkg.name} is installed, not linked`)
      assert.equal(stat.isDirectory(), true)
      assert.equal(JSON.parse(readFileSync(join(at, 'package.json'), 'utf8')).name, pkg.name)
      for (const file of requiredFiles[pkg.name]) assert.ok(existsSync(join(at, file)), `${pkg.name} installed ${file}`)
    }
    assert.ok(existsSync(join(profile, 'node_modules', '@haxjobs', 'dsh-hj-policy', 'index.js')))
    assert.ok(existsSync(join(profile, 'node_modules', '@haxjobs', 'dsh-hj-conversation', 'lib', 'client.js')))

    const hardcoded = []
    const walk = (dir) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = join(dir, entry.name)
        if (entry.isDirectory()) { walk(full); continue }
        if (!entry.isFile() || statSync(full).size > 1024 * 1024) continue
        if (/\.(png|jpg|woff2|glb|tgz)$/.test(entry.name)) continue
        if (readFileSync(full, 'utf8').includes('/home/haxsys')) hardcoded.push(full)
      }
    }
    walk(join(profile, 'node_modules', '@haxjobs'))
    assert.deepEqual(hardcoded, [], 'the packed packages carry no hard-coded home path')
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
})

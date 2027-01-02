// Plan 044: the public packages are complete, and their tarballs install into a temporary DSH home without source links.
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { PACKAGES, REPO, packAll } from '../../../scripts/pack-packages.mjs'
import { dshApp } from '../../../harness/dsh/bin/dsh-app.mjs'
import { resetDev } from '../../../hj/lib/dev-env.mjs'
import { DEV_SKILLS } from '../../../hj/lib/skill-install.mjs'

const byName = (name) => PACKAGES.find((pkg) => pkg.name === name)
const manifest = (pkg) => JSON.parse(readFileSync(join(REPO, pkg.folder, 'package.json'), 'utf8'))

const requiredFiles = {
  '@haxsys/skills': ['LICENSE', 'assess/SKILL.md', 'pack/SKILL.md', 'haxjobs-artifacts/SKILL.md'],
  '@haxsys/hj': [
    'LICENSE',
    'bin/hj.mjs',
    'bin/hj-mcp.mjs',
    'lib/requirements.mjs',
    'lib/connections.mjs',
    'lib/browser-pipe.mjs',
    'data/abilities.json',
    'data/sites/registry.json',
    'model/lib/objects.mjs',
  ],
  '@haxsys/hax-browser': [
    'LICENSE',
    'bin/hax-browser-mcp.mjs',
    'lib/pipe-backend.mjs',
    'lib/control.mjs',
    'host/register.mjs',
    'extension/manifest.json',
  ],
  '@haxsys/dsh-runtime': [
    'LICENSE',
    'surfaces.json',
    'creator-authority.json',
    'bin/chat-store.mjs',
    'bin/release.mjs',
    'bin/standalone-update.mjs',
    'bin/dsh-candidate.mjs',
    'bin/dsh-app.mjs',
    'bin/dsh-home.mjs',
    'bin/serve.mjs',
    'bin/profile-links.mjs',
  ],
  '@haxsys/dsh-haxjobs': [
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
  '@haxsys/dsh-hax': ['LICENSE', 'cordis.patch.yml', 'hax-activity/index.js', 'hax-label/index.js', 'hax-label/client.js', 'locale/en.json', 'icon.svg'],
  '@haxsys/dsh-haxjobs-web': ['LICENSE', 'cordis.patch.yml'],
  '@haxsys/dsh-hj-conversation': ['LICENSE', 'lib/index.js', 'lib/client.js', 'locale/en.json'],
  '@haxsys/dsh-hj-sidebar': ['LICENSE', 'lib/index.js', 'lib/client.js'],
  '@haxsys/dsh-hj-policy': ['LICENSE', 'index.js', 'haxjobs-permissions.mjs', 'other-person.mjs', 'policy.json'],
}

test('044: every published package carries its runtime files and publication metadata', () => {
  const versions = new Set(PACKAGES.map((pkg) => manifest(pkg).version))
  assert.equal(versions.size, 1, 'all packages share one version')
  const v = [...versions][0]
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
    if (pkg.name === '@haxsys/dsh-hj-policy') assert.equal(json.main, 'index.js')
    else if (!['@haxsys/skills', '@haxsys/hj', '@haxsys/hax-browser', '@haxsys/dsh-runtime'].includes(pkg.name)) {
      assert.ok(json.dsh?.bundle || json.dsh?.client, `${pkg.name} declares its DSH role`)
    }
  }
  for (const [name, files] of Object.entries(requiredFiles)) {
    const json = manifest(byName(name))
    const listed = json.files.join('\n')
    for (const file of files) {
      assert.ok(existsSync(join(REPO, byName(name).folder, file)), `${name} has ${file}`)
      if (file === 'LICENSE') continue
      if (name === '@haxsys/skills') assert.ok(listed.includes('*'), `${name} ships its skill folders`)
      else assert.ok(listed.includes(file.split('/')[0]), `${name} ships ${file}`)
    }
  }
  assert.equal(manifest(byName('@haxsys/skills')).repository.directory, 'skills')
  for (const dev of DEV_SKILLS) assert.equal(existsSync(join(REPO, 'skills', dev)), false, `skills/${dev} is a developer skill and must not be shipped`)
  assert.deepEqual(manifest(byName('@haxsys/dsh-haxjobs')).dependencies, {
    '@haxsys/dsh-hax': v,
    '@haxsys/dsh-hj-policy': v,
    '@haxsys/dsh-runtime': v,
    '@haxsys/hax-browser': v,
    '@haxsys/hj': v,
    '@haxsys/skills': v,
  })
  assert.deepEqual(manifest(byName('@haxsys/dsh-haxjobs-web')).dependencies, {
    '@haxsys/dsh-hj-conversation': v,
    '@haxsys/dsh-hj-sidebar': v,
  })
  assert.deepEqual(manifest(byName('@haxsys/dsh-hj-policy')).dependencies, {
    '@haxsys/dsh-runtime': v,
    '@haxsys/hj': v,
  })
  assert.deepEqual(manifest(byName('@haxsys/hax-browser')).dependencies, { '@haxsys/hj': v })
  assert.deepEqual(manifest(byName('@haxsys/dsh-hax')).dependencies, {
    '@haxsys/hax-browser': v,
    '@haxsys/hj': v,
    '@haxsys/skills': v,
  })
})

test('044: packed tarballs install into a temporary DSH home without source links', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'hj-pack-smoke-'))
  try {
    const packed = packAll({ out: join(tmp, 'tarballs') })
    for (const pkg of PACKAGES) assert.ok(packed.packages.some((item) => item.name === pkg.name))
    for (const item of packed.packages) {
      assert.ok(existsSync(item.tarball), `${item.name} tarball exists`)
      assert.equal(item.files.some((file) => /(^|\/)node_modules\//.test(file)), false, `${item.name} carries no nested node_modules`)
      for (const file of requiredFiles[item.name]) {
        assert.ok(item.files.includes(file), `${item.name} tarball contains ${file}`)
      }
      if (item.name === '@haxsys/skills') {
        for (const dev of DEV_SKILLS) assert.equal(item.files.some((file) => file === `${dev}/SKILL.md` || file.startsWith(`${dev}/`)), false, `${item.name} tarball must not carry developer skill ${dev}`)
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
          bundles: ['@deepseek-ai/dsh-base', '@haxsys/dsh-haxjobs-web', '@haxsys/dsh-hax', '@haxsys/dsh-haxjobs'],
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
    assert.ok(existsSync(join(profile, 'node_modules', '@haxsys', 'dsh-hj-policy', 'index.js')))
    assert.ok(existsSync(join(profile, 'node_modules', '@haxsys', 'dsh-hj-conversation', 'lib', 'client.js')))

    const hardcoded = []
    const walk = (dir) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = join(dir, entry.name)
        if (entry.isDirectory()) { walk(full); continue }
        if (!entry.isFile() || statSync(full).size > 1024 * 1024) continue
        if (/\.(png|jpg|woff2|glb|tgz)$/.test(entry.name)) continue
        if (readFileSync(full, 'utf8').includes(['/home', 'haxsys'].join('/'))) hardcoded.push(full)
      }
    }
    walk(join(profile, 'node_modules', '@haxsys'))
    assert.deepEqual(hardcoded, [], 'the packed packages carry no hard-coded home path')
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
})

const freePort = () => new Promise((done, fail) => {
  const server = createServer()
  server.once('error', fail)
  server.listen(0, '127.0.0.1', () => {
    const { port } = server.address()
    server.close(() => done(port))
  })
})

let bootApp = null
try { bootApp = dshApp().folder } catch { bootApp = null }

test('044: a packed tarball install boots HaxJobs with every part working', { skip: bootApp === null ? 'no DeepSeek Harness app on this machine' : false }, async () => {
  const tmp = mkdtempSync(join(tmpdir(), 'hj-pack-boot-'))
  let child = null
  try {
    const packed = packAll({ out: join(tmp, 'tarballs') })
    const home = join(tmp, 'dsh-home')
    const profile = join(home, 'profiles', 'HaxjobsPackTest')
    mkdirSync(profile, { recursive: true })
    const dependencies = Object.fromEntries(packed.packages.map((item) => [item.name, `file:${item.tarball}`]))
    writeFileSync(join(profile, 'package.json'), JSON.stringify({
      name: 'dsh-profile-HaxjobsPackTest',
      private: true,
      dependencies,
      dsh: { profile: { bundles: ['@deepseek-ai/dsh-base', '@haxsys/dsh-haxjobs-web', '@haxsys/dsh-hax', '@haxsys/dsh-haxjobs'] } },
    }, null, 2) + '\n')
    copyFileSync(join(REPO, 'harness', 'dsh', 'haxjobs', 'profile', 'cordis.patch.yml'), join(profile, 'cordis.patch.yml'))
    const install = spawnSync('npm', ['install', '--ignore-scripts', '--no-audit', '--no-fund', '--no-package-lock'], {
      cwd: profile,
      env: { ...process.env, npm_config_update_notifier: 'false' },
      encoding: 'utf8',
    })
    assert.equal(install.status, 0, (install.stderr || install.stdout || '').trim().slice(0, 600))

    const appHome = join(tmp, 'app-home')
    resetDev({ home: appHome, test: true })
    const electron = join(bootApp, 'dsh-desktop-next')
    const bin = join(bootApp, 'resources/app.asar/node_modules/@deepseek-ai/dsh/lib/bin.js')
    const port = await freePort()
    const env = {
      ...process.env,
      ELECTRON_RUN_AS_NODE: '1',
      DSH_HOME: home,
      HAXJOBS_HOME: appHome,
      HAXJOBS_WORKSPACE: join(appHome, 'people', 'dev-example'),
      HJ_WORKSPACE: join(appHome, 'people', 'dev-example'),
      HJ_CODE: join(profile, 'node_modules', '@haxsys'),
      HAXJOBS_SESSIONS: join(tmp, 'chats'),
      HAXJOBS_PROFILE: 'HaxjobsPackTest',
      HAXJOBS_PROFILE_DIR: profile,
    }
    child = spawn(electron, [bin, '--profile', 'HaxjobsPackTest', '--host', '127.0.0.1', '--port', String(port), '--no-open'], { env, stdio: ['ignore', 'pipe', 'pipe'] })
    let output = ''
    child.stdout.on('data', (chunk) => { output += chunk })
    child.stderr.on('data', (chunk) => { output += chunk })
    const result = await new Promise((done) => {
      let settled = false
      const finish = (value) => { if (!settled) { settled = true; done(value) } }
      const timer = setTimeout(() => finish({ timeout: true }), 30000)
      const check = () => {
        if (output.includes('hj-guard: every part is working') && /dsh web: (http:\/\/\S+)/.test(output)) {
          clearTimeout(timer)
          finish({ url: /dsh web: (http:\/\/\S+)/.exec(output)[1] })
        }
      }
      child.stdout.on('data', check)
      child.stderr.on('data', check)
      child.once('exit', () => { clearTimeout(timer); finish({ exit: true }) })
      check()
    })
    assert.equal(result.timeout, undefined, `boot timed out:\n${output.slice(-2000)}`)
    assert.equal(result.exit, undefined, `boot exited early:\n${output.slice(-2000)}`)
    assert.match(output, /hj-guard: ready/)
    assert.doesNotMatch(output, /did not activate|failed to import/)
    const first = await fetch(result.url, { redirect: 'manual' }).catch((error) => ({ error }))
    assert.equal(first.error, undefined, `the booted app did not answer: ${first.error?.message}`)
    assert.equal(first.status, 303, 'the sign-in link redirects to the app')
    const cookie = first.headers.get('set-cookie')?.split(';')[0]
    assert.match(cookie ?? '', /^dsh-auth-/)
    const page = await fetch(new URL('./', result.url).href, { headers: { cookie } }).catch((error) => ({ error }))
    assert.equal(page.error, undefined, `the booted app did not answer: ${page.error?.message}`)
    assert.equal(page.status, 200)
    assert.match(await page.text(), /HaxJobs/i)
  } finally {
    if (child && child.exitCode === null) {
      child.kill('SIGTERM')
      await new Promise((done) => { const timer = setTimeout(() => { try { child.kill('SIGKILL') } catch {} done() }, 4000); child.once('exit', () => { clearTimeout(timer); done() }) })
    }
    rmSync(tmp, { recursive: true, force: true })
  }
})

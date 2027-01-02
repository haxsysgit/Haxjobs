#!/usr/bin/env node
// scripts/prove-release.mjs: check a published GitHub release and prove a signed update and rollback on a temporary home.
//
//   node scripts/prove-release.mjs --version 0.2.1 [--from-appimage <path> | --from-version <version>]
//        [--base-url https://github.com/haxsysgit/Haxjobs/releases/download/v0.2.1] [--allow-local]
//        [--home-source ~/.haxjobs-dev] [--out dist/release-proof-0.2.1.json] [--work <dir>] [--keep]
//
// It downloads the release files, verifies SHA256SUMS with SHA256SUMS.sig and the update feed with its .sig, checks
// the archive hash, installs the previous AppImage in a temporary home with a copy of a synthetic home, updates through
// the signed feed, starts the new version, rolls back, starts the old version and checks status. Nothing touches the
// live app or the real search. It needs xvfb-run, the synthetic development home (or --home-source) and a prior AppImage.
import { createHash } from 'node:crypto'
import { spawn, spawnSync } from 'node:child_process'
import { createReadStream, existsSync, mkdirSync, mkdtempSync, readFileSync, readlinkSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const DEFAULT_REPO = 'haxsysgit/Haxjobs'
const VERSION = /^\d+\.\d+\.\d+(?:-[a-z0-9.-]+)?$/i
const args = process.argv.slice(2)
const flag = (name, fallback = null) => { const at = args.indexOf(name); return at >= 0 && args[at + 1] && !args[at + 1].startsWith('--') ? args[at + 1] : fallback }
const has = (name) => args.includes(name)
const fail = (message) => { console.error(`prove-release: ${message}`); process.exit(1) }
const sha256 = (file) => createHash('sha256').update(readFileSync(file)).digest('hex')
const sleep = (ms) => new Promise((done) => setTimeout(done, ms))

function verifyUpdater(kind, extra) {
  const r = spawnSync(process.execPath, [join(REPO, 'scripts', 'update-feed.mjs'), kind, ...extra], { encoding: 'utf8' })
  if (r.status !== 0) fail(`signature check failed: ${(r.stderr || r.stdout || 'no reason').trim().slice(0, 400)}`)
}

async function download(url, to) {
  let response
  try { response = await fetch(url, { redirect: 'follow' }) } catch (error) { fail(`could not download ${url}: ${error.message}`) }
  if (!response.ok) fail(`download failed (${response.status}) for ${url}`)
  mkdirSync(dirname(to), { recursive: true })
  writeFileSync(to, Buffer.from(await response.arrayBuffer()))
  return to
}

async function verifyRelease({ version, baseUrl, assets, publicKey }) {
  const sumsPath = join(assets, 'SHA256SUMS')
  const sumsSigPath = join(assets, 'SHA256SUMS.sig')
  await download(`${baseUrl}/SHA256SUMS`, sumsPath)
  await download(`${baseUrl}/SHA256SUMS.sig`, sumsSigPath)
  verifyUpdater('verify-file', ['--file', sumsPath, '--signature', sumsSigPath, '--public-key', publicKey])
  const listed = new Map()
  for (const line of readFileSync(sumsPath, 'utf8').split('\n').filter(Boolean)) {
    const match = /^([a-f0-9]{64})\s+\*?(.+)$/.exec(line.trim())
    if (!match) fail(`SHA256SUMS has a line that is not a hash and file name: ${line.slice(0, 120)}`)
    listed.set(match[2].trim(), match[1])
  }
  const expected = {
    'haxjobs-update-feed.json': join(assets, 'haxjobs-update-feed.json'),
    'haxjobs-update-feed.json.sig': join(assets, 'haxjobs-update-feed.json.sig'),
    [`haxjobs-linux-x64-${version}.tar.gz`]: join(assets, `haxjobs-linux-x64-${version}.tar.gz`),
    [`HaxJobs-${version}-x86_64.AppImage`]: join(assets, `HaxJobs-${version}-x86_64.AppImage`),
  }
  for (const [name, path] of Object.entries(expected)) {
    if (!listed.has(name)) fail(`SHA256SUMS does not list ${name}`)
    await download(`${baseUrl}/${name}`, path)
    if (sha256(path) !== listed.get(name)) fail(`SHA256SUMS hash mismatch for ${name}`)
  }
  for (const name of listed.keys()) {
    if (name === 'SHA256SUMS' || name === 'SHA256SUMS.sig' || name in expected) continue
    if (!/\.zip$/.test(name)) continue
    const path = join(assets, name)
    await download(`${baseUrl}/${name}`, path)
    if (sha256(path) !== listed.get(name)) fail(`SHA256SUMS hash mismatch for ${name}`)
  }
  verifyUpdater('verify', ['--feed', expected['haxjobs-update-feed.json'], '--signature', expected['haxjobs-update-feed.json.sig'], '--public-key', publicKey])
  const feed = JSON.parse(readFileSync(expected['haxjobs-update-feed.json'], 'utf8'))
  if (feed.version !== version) fail(`the feed says ${feed.version}, not ${version}`)
  const archive = expected[`haxjobs-linux-x64-${version}.tar.gz`]
  if (feed.artifacts?.['linux-x64']?.sha256 !== sha256(archive)) fail('the feed archive hash does not match the downloaded archive')
  if (feed.artifacts['linux-x64'].size !== statSync(archive).size) fail('the feed archive size does not match the downloaded archive')
  return { feed, archive, appImage: expected[`HaxJobs-${version}-x86_64.AppImage`] }
}

function copySyntheticHome(work, source) {
  const appHome = join(work, 'home', '.haxjobs')
  mkdirSync(appHome, { recursive: true })
  const r = spawnSync('rsync', ['-a', '--exclude', 'secrets', '--exclude', '.credentials*', `${resolve(source)}/`, `${appHome}/`], { encoding: 'utf8' })
  if (r.status !== 0) fail(`could not copy the synthetic home from ${source}: ${(r.stderr || r.stdout || '').trim().slice(0, 300)}`)
  if (!existsSync(join(appHome, 'people')) || !existsSync(join(appHome, 'haxjobs.json'))) fail(`${source} is not an app home with haxjobs.json and people/`)
  return appHome
}

function until(test, ms, label) {
  return new Promise((done, fail) => {
    const start = Date.now()
    const timer = setInterval(() => {
      const value = test()
      if (value) { clearInterval(timer); done(value) }
      else if (Date.now() - start > ms) { clearInterval(timer); fail(new Error(`timed out: ${label}`)) }
    }, 150)
  })
}

async function launchApp({ data, home, env, executable = null, autoquitMs = 10000, timeoutMs = 90000 }) {
  const marker = join(home, '.dsh', 'haxjobs-open', 'Haxjobs.url')
  rmSync(marker, { force: true })
  const child = spawn('xvfb-run', ['-a', 'env', `HOME=${home}`, `XDG_DATA_HOME=${env.XDG_DATA_HOME}`, `XDG_CONFIG_HOME=${env.XDG_CONFIG_HOME}`, `HAXJOBS_AUTOQUIT_MS=${autoquitMs}`, `APPIMAGE_EXTRACT_AND_RUN=1`, executable ?? join(data, 'current', 'haxjobs'), '--no-sandbox', '--disable-gpu'], { env: { ...env, APPIMAGE_EXTRACT_AND_RUN: '1' }, cwd: '/tmp' })
  let log = ''
  child.stdout.on('data', (chunk) => { log += chunk })
  child.stderr.on('data', (chunk) => { log += chunk })
  let url = null
  try {
    url = await until(() => existsSync(marker) ? readFileSync(marker, 'utf8').trim() : null, timeoutMs, 'the open marker')
    if (!/^http:\/\/127\.0\.0\.1:\d+\//.test(url)) throw new Error(`unexpected marker URL: ${url}`)
    const code = await new Promise((done, fail) => {
      const timer = setTimeout(() => { try { child.kill('SIGKILL') } catch { /* gone */ } fail(new Error('app did not close after autoquit')) }, timeoutMs)
      child.once('exit', (value) => { clearTimeout(timer); done(value) })
    })
    await sleep(700)
    if (code !== 0) throw new Error(`app exited ${code}: ${log.slice(-800)}`)
    if (existsSync(marker)) throw new Error(`open marker was not removed on quit`)
    return { url, log }
  } catch (error) {
    if (!url) { try { child.kill('SIGKILL') } catch { /* gone */ } }
    throw error
  }
}

function runLauncher(data, args, env) {
  return spawnSync(join(data, 'current', 'haxjobs'), args, { env, encoding: 'utf8', timeout: 180000 })
}

function readState(data) {
  const current = readlinkSync(join(data, 'current')).replace(/^versions\//, '')
  const versionFile = readFileSync(join(data, 'current', 'VERSION'), 'utf8').trim()
  const helper = readFileSync(join(data, 'helper-version'), 'utf8').trim()
  const host = readFileSync(join(data, 'browser', 'host.sh'), 'utf8')
  return { current, versionFile, helper, helperPointsAt: new RegExp(`versions/${current.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/electron/electron`).test(host) }
}

async function main() {
  const version = flag('--version')
  if (!version || !VERSION.test(version)) fail('use --version <version>, for example 0.2.1')
  const publicKey = explainPublicKey()
  if (!existsSync(publicKey)) fail(`the public key does not exist: ${publicKey}`)
  const baseUrl = flag('--base-url', `https://github.com/${DEFAULT_REPO}/releases/download/v${version}`).replace(/\/$/, '')
  const local = has('--allow-local') || /^http:\/\/(?:127\.0\.0\.1|localhost):/.test(baseUrl)
  const work = flag('--work') ? resolve(flag('--work')) : mkdtempSync(join(tmpdir(), 'haxjobs-release-proof-'))
  const keep = has('--keep')
  const out = flag('--out') ? resolve(flag('--out')) : null
  const assets = join(work, 'assets')
  mkdirSync(assets, { recursive: true })
  if (spawnSync('which', ['xvfb-run'], { stdio: 'ignore' }).status !== 0) fail('xvfb-run is needed to start the app in a temporary display')
  try {
    const release = await verifyRelease({ version, baseUrl, assets, publicKey })
    const fromVersion = flag('--from-version')
    let fromAppImage = flag('--from-appimage')
    if (fromAppImage) {
      fromAppImage = resolve(fromAppImage)
      if (!existsSync(fromAppImage)) fail(`the previous AppImage does not exist: ${fromAppImage}`)
    } else if (fromVersion) {
      if (!VERSION.test(fromVersion)) fail('--from-version must be a version such as 0.2.0')
      fromAppImage = join(assets, `HaxJobs-${fromVersion}-x86_64.AppImage`)
      await download(`https://github.com/${DEFAULT_REPO}/releases/download/v${fromVersion}/HaxJobs-${fromVersion}-x86_64.AppImage`, fromAppImage)
    } else {
      fail('pass --from-appimage <path> or --from-version <version> for the version to install before updating')
    }
    const homeSource = flag('--home-source', join(homedir(), '.haxjobs-dev'))
    if (!existsSync(homeSource)) fail(`no synthetic app home at ${homeSource}; pass --home-source <dir> (made-up data only)`)
    const home = join(work, 'home')
    const dataRoot = join(work, 'data')
    const config = join(work, 'config')
    mkdirSync(home, { recursive: true })
    mkdirSync(dataRoot, { recursive: true })
    mkdirSync(config, { recursive: true })
    copySyntheticHome(work, homeSource)
    const env = { ...process.env, HOME: home, XDG_DATA_HOME: dataRoot, XDG_CONFIG_HOME: config, HAXJOBS_UPDATE_FEED: `${baseUrl}/haxjobs-update-feed.json` }
    const data = join(dataRoot, 'haxjobs', 'standalone')
    const result = { schema: 'haxjobs.release-proof/1', version, baseUrl, startedAt: new Date().toISOString(), fromAppImage, steps: {} }

    const first = await launchApp({ data, home, env, executable: fromAppImage, autoquitMs: 9000 })
    result.steps.install = readState(data)
    const installedVersion = result.steps.install.current
    if (fromVersion && installedVersion !== fromVersion) fail(`installed version is ${installedVersion}, not ${fromVersion}`)
    if (existsSync(join(data, 'versions', version))) fail(`version ${version} is already installed before the update`)

    const check = runLauncher(data, ['--check-updates', ...(local ? ['--allow-local'] : []), '--json'], env)
    if (check.status !== 0) fail(`check failed: ${(check.stderr || check.stdout || '').trim().slice(0, 400)}`)
    result.steps.check = JSON.parse(check.stdout)
    if (result.steps.check.current !== installedVersion || result.steps.check.latest !== version || result.steps.check.update !== true) fail(`check did not see ${version}: ${check.stdout}`)

    const applied = runLauncher(data, ['--update', ...(local ? ['--allow-local'] : []), '--json'], env)
    if (applied.status !== 0) fail(`update failed: ${(applied.stderr || applied.stdout || '').trim().slice(0, 500)}`)
    result.steps.update = JSON.parse(applied.stdout)
    if (result.steps.update.status !== 'updated' || result.steps.update.to !== version) fail(`update did not move to ${version}: ${applied.stdout}`)
    result.steps.afterUpdate = readState(data)
    if (result.steps.afterUpdate.current !== version || result.steps.afterUpdate.versionFile !== version) fail('current version files do not match after update')

    await launchApp({ data, home, env, autoquitMs: 8000 })
    result.steps.newLaunch = readState(data)
    if (result.steps.newLaunch.helper !== version || !result.steps.newLaunch.helperPointsAt) fail(`helper did not refresh to ${version}`)

    const rolled = runLauncher(data, ['--rollback', '--json'], env)
    if (rolled.status !== 0) fail(`rollback failed: ${(rolled.stderr || rolled.stdout || '').trim().slice(0, 500)}`)
    result.steps.rollback = JSON.parse(rolled.stdout)
    if (result.steps.rollback.status !== 'rolled-back' || result.steps.rollback.to !== installedVersion) fail(`rollback did not return to ${installedVersion}: ${rolled.stdout}`)

    await launchApp({ data, home, env, autoquitMs: 8000 })
    result.steps.oldLaunch = readState(data)
    if (result.steps.oldLaunch.helper !== installedVersion || !result.steps.oldLaunch.helperPointsAt) fail(`helper did not refresh back to ${installedVersion}`)

    const status = runLauncher(data, ['--update-status', '--json'], env)
    if (status.status !== 0) fail(`status failed: ${(status.stderr || status.stdout || '').trim().slice(0, 300)}`)
    result.steps.status = JSON.parse(status.stdout)
    if (result.steps.status.current !== installedVersion || result.steps.status.previous !== version) fail('status does not show the expected current and previous versions')
    result.passed = true
    result.checkedAt = new Date().toISOString()
    if (out) { mkdirSync(dirname(out), { recursive: true }); writeFileSync(out, `${JSON.stringify(result, null, 2)}\n`) }
    if (has('--json')) console.log(JSON.stringify(result, null, 2))
    else {
      console.log(`Release ${version}: signed feed and SHA256SUMS verified.`)
      console.log(`Installed ${installedVersion}; updated to ${version}; helper refreshed; rolled back to ${installedVersion}; helper refreshed; status matched.`)
      if (out) console.log(`Proof written to ${out}.`)
    }
  } finally {
    if (!keep) {
      try { rmSync(work, { recursive: true, force: true }) } catch { /* locked app copies may be left in temp */ }
    } else console.log(`Work folder kept: ${work}`)
  }
}

function explainPublicKey() { return join(REPO, 'harness', 'dsh', 'update-public.pub') }

main().catch((error) => fail(error?.message ?? String(error)))

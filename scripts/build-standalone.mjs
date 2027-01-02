#!/usr/bin/env node
// scripts/build-standalone.mjs: build the Linux standalone app (Plan 044).
//
//   node scripts/build-standalone.mjs --version <version> [--out dist/standalone] [--skip-appimage]
//        [--electron-zip <zip>] [--appimagetool <path>] [--dsh <version>]
//
// It makes:
//   - a portable bundle (Electron 44.11.5, the pinned DSH kernel from npm, the profile packages from this checkout,
//     the HaxJobs shell, browser extension and update public key);
//   - haxjobs-linux-x64-<version>.tar.gz, the update archive the signed updater unpacks;
//   - HaxJobs-<version>-x86_64.AppImage, the self-installing first-install file (unless --skip-appimage);
//   - update-public.pub copy check: the bundled key must match harness/dsh/update-public.pub.
//
// Inputs are cached under ~/.cache/haxjobs/standalone-build when not supplied. Use --out for the result and
// --work to keep the temporary build folder for inspection.
import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { packAll } from './pack-packages.mjs'

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const ELECTRON_VERSION = '44.11.5'
const CACHE = join(homedir(), '.cache', 'haxjobs', 'standalone-build')
const args = process.argv.slice(2)
const flag = (name, fallback = null) => { const at = args.indexOf(name); return at >= 0 && args[at + 1] && !args[at + 1].startsWith('--') ? args[at + 1] : fallback }
const has = (name) => args.includes(name)
const fail = (message) => { console.error(`build-standalone: ${message}`); process.exit(1) }
const run = (command, commandArgs, options = {}) => {
  const r = spawnSync(command, commandArgs, { cwd: REPO, encoding: 'utf8', stdio: options.quiet ? ['ignore', 'pipe', 'pipe'] : 'inherit', ...options })
  if (r.error) fail(`${command} could not start: ${r.error.message}`)
  if (r.status !== 0) fail(`${command} failed with exit ${r.status}${r.stderr ? `: ${String(r.stderr).trim().slice(0, 600)}` : ''}`)
  return r
}
const sha256 = (file) => createHash('sha256').update(readFileSync(file)).digest('hex')
const versionOf = (name) => {
  const p = JSON.parse(readFileSync(join(REPO, 'harness', 'dsh', 'haxjobs', 'package.json'), 'utf8')).version
  return name ?? p
}

function cacheFile(name, url) {
  mkdirSync(CACHE, { recursive: true })
  const file = join(CACHE, name)
  if (!existsSync(file)) {
    console.log(`Downloading ${name}...`)
    const curl = spawnSync('curl', ['-fL', '--retry', '2', '-o', `${file}.part`, url], { encoding: 'utf8' })
    if (curl.status !== 0) fail(`could not download ${url}: ${String(curl.stderr ?? '').trim().slice(0, 300)}`)
    const rename = spawnSync('mv', [`${file}.part`, file])
    if (rename.status !== 0) fail(`could not keep ${file}`)
  }
  return file
}

function electronZip(given) {
  if (given) {
    if (!existsSync(given)) fail(`the Electron zip does not exist: ${given}`)
    return resolve(given)
  }
  if (process.env.ELECTRON_ZIP) {
    if (!existsSync(process.env.ELECTRON_ZIP)) fail(`ELECTRON_ZIP does not exist: ${process.env.ELECTRON_ZIP}`)
    return resolve(process.env.ELECTRON_ZIP)
  }
  const roots = [join(homedir(), '.cache', 'electron'), CACHE]
  for (const root of roots) {
    if (!existsSync(root)) continue
    for (const name of readdirSync(root)) {
      const candidate = join(root, name, name === 'electron' ? '' : '')
      if (existsSync(join(candidate, `electron-v${ELECTRON_VERSION}-linux-x64.zip`))) return join(candidate, `electron-v${ELECTRON_VERSION}-linux-x64.zip`)
      const flat = join(root, name)
      if (name.endsWith('.zip') && name.includes(ELECTRON_VERSION)) return flat
    }
  }
  return cacheFile(`electron-v${ELECTRON_VERSION}-linux-x64.zip`, `https://github.com/electron/electron/releases/download/v${ELECTRON_VERSION}/electron-v${ELECTRON_VERSION}-linux-x64.zip`)
}

function appimagetool(given) {
  if (given) {
    if (!existsSync(given)) fail(`appimagetool does not exist: ${given}`)
    return resolve(given)
  }
  const env = process.env.APPIMAGETOOL
  if (env) {
    if (!existsSync(env)) fail(`APPIMAGETOOL does not exist: ${env}`)
    return resolve(env)
  }
  const cached = join(CACHE, 'appimagetool-x86_64.AppImage')
  const file = existsSync(cached) ? cached : cacheFile('appimagetool-x86_64.AppImage', 'https://github.com/AppImage/appimagetool/releases/download/continuous/appimagetool-x86_64.AppImage')
  chmodSync(file, 0o755)
  return file
}

function fetchKernel(work, dshVersion) {
  const kernel = join(work, 'kernel')
  const asar = join(kernel, 'resources', 'app.asar')
  mkdirSync(asar, { recursive: true })
  writeFileSync(join(asar, 'package.json'), '{"name":"dsh-from-npm","version":"npm","type":"module"}\n')
  mkdirSync(join(asar, 'lib'), { recursive: true })
  writeFileSync(join(asar, 'lib', 'desktop-cli.js'), "import { runCli } from '../node_modules/@deepseek-ai/dsh/lib/bin.js'\nawait runCli()\n")
  console.log(`Fetching DSH ${dshVersion} kernel packages...`)
  run('npm', ['install', '--ignore-scripts', '--no-audit', '--no-fund', '--save-exact', '--prefer-offline', `@deepseek-ai/dsh@${dshVersion}`, `@deepseek-ai/dsh-base@${dshVersion}`, `@deepseek-ai/dsh-web-app@${dshVersion}`], { cwd: asar, quiet: true })
  const bin = join(asar, 'node_modules', '@deepseek-ai', 'dsh', 'lib', 'bin.js')
  if (!existsSync(bin)) fail(`the DSH ${dshVersion} kernel did not install its bin.js`)
  return kernel
}

function buildProfile(work) {
  const pack = packAll({ out: join(work, 'tarballs') })
  const profile = join(work, 'profile')
  mkdirSync(profile, { recursive: true })
  const dependencies = Object.fromEntries(pack.packages.map((p) => [p.name, `file:${p.tarball}`]))
  const manifest = {
    name: 'dsh-profile-HaxjobsSolo',
    private: true,
    dependencies,
    dsh: {
      profile: { bundles: ['@deepseek-ai/dsh-base', '@haxsys/dsh-haxjobs-web', '@haxsys/dsh-hax', '@haxsys/dsh-haxjobs'] },
      desktopNextScheduleBundle: 2,
      desktopNextPlugins: 1,
      desktopNextOnboarding: { version: 1, outcome: 'completed' },
    },
  }
  writeFileSync(join(profile, 'package.json'), `${JSON.stringify(manifest, null, 2)}\n`)
  const patch = join(REPO, 'harness', 'dsh', 'haxjobs', 'profile', 'cordis.patch.yml')
  if (existsSync(patch)) cpSync(patch, join(profile, 'cordis.patch.yml'))
  console.log('Installing the profile packages...')
  run('npm', ['install', '--ignore-scripts', '--no-audit', '--no-fund', '--omit=dev', '--prefer-offline'], { cwd: profile, quiet: true })
  const installed = join(profile, 'node_modules', '@haxsys')
  for (const name of ['hj', 'dsh-runtime', 'dsh-hax', 'dsh-haxjobs', 'dsh-haxjobs-web', 'hax-browser', 'skills', 'dsh-hj-conversation', 'dsh-hj-sidebar', 'dsh-hj-policy']) {
    if (!existsSync(join(installed, name, 'package.json'))) fail(`the profile is missing @haxsys/${name}`)
  }
  return profile
}

function buildBundle(work, { version, dshVersion, zip, profile, kernel }) {
  const bundle = join(work, 'bundle')
  mkdirSync(join(bundle, 'resources'), { recursive: true })
  cpSync(join(REPO, 'standalone', 'app'), join(bundle, 'resources', 'app'), { recursive: true })
  cpSync(join(REPO, 'standalone', 'haxjobs'), join(bundle, 'haxjobs'))
  cpSync(join(REPO, 'standalone', 'install.sh'), join(bundle, 'install.sh'))
  chmodSync(join(bundle, 'haxjobs'), 0o755)
  chmodSync(join(bundle, 'install.sh'), 0o755)
  writeFileSync(join(bundle, 'VERSION'), `${version}\n`)
  cpSync(kernel, join(bundle, 'resources', 'dsh-kernel', 'app'), { recursive: true })
  cpSync(profile, join(bundle, 'resources', 'profile'), { recursive: true })
  cpSync(join(REPO, 'harness', 'browser', 'extension'), join(bundle, 'resources', 'extension'), { recursive: true })
  mkdirSync(join(bundle, 'resources', 'update'), { recursive: true })
  cpSync(join(REPO, 'harness', 'dsh', 'bin', 'standalone-update.mjs'), join(bundle, 'resources', 'update', 'standalone-update.mjs'))
  const shippedKey = join(REPO, 'harness', 'dsh', 'update-public.pub')
  if (!existsSync(shippedKey)) fail('harness/dsh/update-public.pub is missing; run scripts/update-feed.mjs setup first')
  cpSync(shippedKey, join(bundle, 'resources', 'update-public.pub'))
  if (sha256(shippedKey) !== sha256(join(bundle, 'resources', 'update-public.pub'))) fail('the update public key did not copy correctly')
  mkdirSync(join(bundle, 'electron'), { recursive: true })
  run('unzip', ['-q', '-o', zip, '-d', join(bundle, 'electron')], { quiet: true })
  chmodSync(join(bundle, 'electron', 'electron'), 0o755)
  // Main scripts are executable; the launcher and updater are what the package needs.
  const exe = join(bundle, 'electron', 'electron')
  if (!existsSync(exe)) fail('the Electron zip did not contain the electron binary')
  const kernelBin = join(bundle, 'resources', 'dsh-kernel', 'app', 'resources', 'app.asar', 'node_modules', '@deepseek-ai', 'dsh', 'lib', 'bin.js')
  if (!existsSync(kernelBin)) fail(`the DSH ${dshVersion} kernel binary is missing from the bundle`)
  return bundle
}

function makeAppImage(work, bundle, { version, out, tool }) {
  const appDir = join(work, 'AppDir')
  rmSync(appDir, { recursive: true, force: true })
  mkdirSync(join(appDir, 'usr', 'lib'), { recursive: true })
  cpSync(join(REPO, 'standalone', 'appimage', 'AppRun'), join(appDir, 'AppRun'))
  chmodSync(join(appDir, 'AppRun'), 0o755)
  cpSync(join(REPO, 'standalone', 'appimage', 'haxjobs.desktop'), join(appDir, 'haxjobs.desktop'))
  cpSync(join(REPO, 'standalone', 'appimage', 'haxjobs.png'), join(appDir, 'haxjobs.png'))
  cpSync(bundle, join(appDir, 'usr', 'lib', 'haxjobs'), { recursive: true })
  const file = join(out, `HaxJobs-${version}-x86_64.AppImage`)
  rmSync(file, { force: true })
  console.log('Building the AppImage...')
  const env = { ...process.env, ARCH: 'x86_64', APPIMAGE_EXTRACT_AND_RUN: '1' }
  const r = spawnSync(tool, ['--no-appstream', appDir, file], { cwd: work, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 32 << 20 })
  if (r.error || r.status !== 0 || !existsSync(file)) {
    fail(`appimagetool failed${r.error ? `: ${r.error.message}` : ''}: ${String(r.stderr || r.stdout || '').trim().slice(-1200)}`)
  }
  chmodSync(file, 0o755)
  return file
}

function main() {
  const version = versionOf(flag('--version'))
  if (!/^\d+\.\d+\.\d+(?:-[a-z0-9.-]+)?$/i.test(version)) fail('--version must be a version such as 0.2.1 or 0.2.1-rc.1')
  const out = resolve(flag('--out', join(REPO, 'dist', 'standalone')))
  const work = flag('--work') ? resolve(flag('--work')) : mkdtempSync(join(tmpdir(), 'haxjobs-standalone-'))
  const keep = has('--keep-work')
  mkdirSync(out, { recursive: true })
  if (!keep) mkdirSync(work, { recursive: true })
  const dshVersion = flag('--dsh', JSON.parse(readFileSync(join(REPO, 'harness', 'dsh', 'proven-dsh.json'), 'utf8')).dsh)
  try {
    const zip = electronZip(flag('--electron-zip'))
    const kernelApp = fetchKernel(work, dshVersion)
    const profile = buildProfile(work)
    const bundle = buildBundle(work, { version, dshVersion, zip, profile, kernel: kernelApp })
    rmSync(join(out, 'bundle'), { recursive: true, force: true })
    cpSync(bundle, join(out, 'bundle'), { recursive: true })
    const archive = join(out, `haxjobs-linux-x64-${version}.tar.gz`)
    console.log('Building the update archive...')
    run('tar', ['-czf', archive, '-C', bundle, '.'])
    let appImage = null
    if (!has('--skip-appimage')) appImage = makeAppImage(work, bundle, { version, out, tool: appimagetool(flag('--appimagetool')) })
    const info = {
      schema: 'haxjobs.standalone-build/1', version, dsh: dshVersion, electron: ELECTRON_VERSION,
      built_at: new Date().toISOString(), archive: { name: `haxjobs-linux-x64-${version}.tar.gz`, bytes: statSync(archive).size, sha256: sha256(archive) },
      appimage: appImage ? { name: `HaxJobs-${version}-x86_64.AppImage`, bytes: statSync(appImage).size, sha256: sha256(appImage) } : null,
      public_key: { fingerprint: createHash('sha256').update(Buffer.from(readFileSync(join(REPO, 'harness', 'dsh', 'update-public.pub'), 'utf8').replace(/-----[^-]+-----|\s/g, ''), 'base64')).digest('hex').slice(0, 16) },
    }
    writeFileSync(join(out, `build-${version}.json`), `${JSON.stringify(info, null, 2)}\n`)
    console.log(`Built HaxJobs ${version}:`)
    console.log(`  update archive: ${archive} (${info.archive.bytes} bytes, sha256 ${info.archive.sha256})`)
    if (appImage) console.log(`  AppImage: ${appImage} (${info.appimage.bytes} bytes, sha256 ${info.appimage.sha256})`)
    console.log(`  bundle: ${join(out, 'bundle')}`)
    console.log(`  public key fingerprint: ${info.public_key.fingerprint}`)
  } finally {
    if (!keep) rmSync(work, { recursive: true, force: true })
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { main() } catch (error) { fail(error?.message ?? String(error)) }
}

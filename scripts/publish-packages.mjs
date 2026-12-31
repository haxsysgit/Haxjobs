#!/usr/bin/env node
// Publish the HaxJobs packages under the owner's npm username scope.
//
//   node scripts/publish-packages.mjs [--dry-run]             # default: checks, packs and runs npm publish --dry-run
//   node scripts/publish-packages.mjs --publish --yes [--otp 123456]
//   node scripts/publish-packages.mjs --publish --yes --trusted --version 0.1.1   # GitHub Actions OIDC
//
// Nothing is published without --publish and --yes. A brand-new package's first publish has to be staged first
// (`npm stage publish` in the package folder, then approve it under Staged Packages on npmjs.com). After that,
// direct publishes and GitHub trusted publishing work.
import { spawnSync } from 'node:child_process'
import { readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { PACKAGES, REPO, packAll } from './pack-packages.mjs'

const args = process.argv.slice(2)
const publish = args.includes('--publish')
const yes = args.includes('--yes')
const trusted = args.includes('--trusted')
const otpAt = args.indexOf('--otp')
const otp = otpAt >= 0 ? args[otpAt + 1] ?? null : null
const versionAt = args.indexOf('--version')
const expectedVersion = versionAt >= 0 ? args[versionAt + 1] ?? null : null
const npm = process.env.NPM || 'npm'
const SCOPE = '@haxsys/'
const OWNER = 'haxsys'

function fail(message) {
  console.error(`publish: ${message}`)
  process.exit(1)
}

function runNpm(npmArgs, options = {}) {
  return spawnSync(npm, npmArgs, {
    cwd: options.cwd ?? REPO,
    env: { ...process.env, npm_config_update_notifier: 'false' },
    encoding: 'utf8',
    stdio: options.inherit ? 'inherit' : 'pipe',
    timeout: options.timeout ?? 180000,
  })
}

const manifestOf = (pkg) => JSON.parse(readFileSync(join(REPO, pkg.folder, 'package.json'), 'utf8'))

// Check every package before touching npm.
if (versionAt >= 0 && !/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(expectedVersion ?? '')) fail('--version needs a version such as 0.1.1')
for (const pkg of PACKAGES) {
  const json = manifestOf(pkg)
  if (json.name !== pkg.name) fail(`${pkg.folder}/package.json names ${json.name}, expected ${pkg.name}`)
  if (!json.name.startsWith(SCOPE)) fail(`${json.name} is not under ${SCOPE}`)
  if (json.private === true) fail(`${json.name} is still private`)
  if (json.publishConfig?.access !== 'public') fail(`${json.name} does not say publishConfig.access = public`)
  if (!json.version) fail(`${json.name} has no version`)
  if (expectedVersion && json.version !== expectedVersion) fail(`${json.name} is ${json.version}, expected ${expectedVersion}`)
  for (const [dep, range] of Object.entries(json.dependencies ?? {})) {
    if (dep.startsWith(SCOPE) && range !== json.version) fail(`${json.name} depends on ${dep} at ${range}, expected ${json.version}`)
  }
}

if (publish && !yes) fail('--publish needs --yes as well. Nothing was published.')
if (otpAt >= 0 && !/^\d{6}$/.test(otp ?? '')) fail('--otp needs the six-digit code from your authenticator')
if (trusted && otp) fail('--trusted uses GitHub OIDC and cannot be combined with --otp')
if (trusted && process.env.GITHUB_ACTIONS !== 'true') fail('--trusted only runs inside GitHub Actions with id-token: write')

if (publish && !trusted) {
  const who = runNpm(['whoami'])
  const user = (who.stdout ?? '').trim()
  if (who.status !== 0 || user !== OWNER) {
    fail(`npm must be logged in as ${OWNER} (npm whoami said ${user || 'nothing'}). Run npm login first. Nothing was published.`)
  }
}

// Pack all packages first so the published files are the same ones the packaging test proves.
let packed = null
try {
  packed = packAll()
  for (const item of packed.packages) {
    if (!item.name.startsWith(SCOPE)) fail(`${item.name} packed outside ${SCOPE}`)
  }
  console.log(`publish: ${packed.packages.length} tarballs made and checked`)
} catch (error) {
  fail(`packing failed: ${error.message}`)
} finally {
  if (packed?.out) rmSync(packed.out, { recursive: true, force: true })
}

const alreadyPublished = (name, version) => {
  const view = runNpm(['view', `${name}@${version}`, 'version', '--json'])
  return view.status === 0 && String(view.stdout ?? '').trim().replaceAll('"', '') === version
}

let done = 0
for (const pkg of PACKAGES) {
  const version = manifestOf(pkg).version
  if (publish && alreadyPublished(pkg.name, version)) {
    console.log(`skip  ${pkg.name}@${version} (already on npm)`)
    continue
  }
  const npmArgs = ['publish', '--access', 'public', '--ignore-scripts']
  if (otp) npmArgs.push('--otp', otp)
  if (!publish) {
    npmArgs.push('--dry-run')
    const dry = runNpm(npmArgs, { cwd: join(REPO, pkg.folder) })
    if (dry.status !== 0) {
      fail(`${pkg.name} dry run failed:\n${(dry.stderr || dry.stdout || '').trim().slice(-1200)}`)
    }
    console.log(`dry   ${pkg.name}@${version} public`)
    done += 1
    continue
  }
  console.log(`\npublish ${pkg.name}@${version}`)
  const sent = runNpm(npmArgs, { cwd: join(REPO, pkg.folder), inherit: true })
  if (sent.status !== 0) {
    fail(`${pkg.name} did not publish. Fix the cause and run the same command again; packages already on npm are skipped.\n${done} package(s) were published before this failure.\nIf npm said E_STAGE_REQUIRED, this is a brand-new package: run npm stage publish --access public --ignore-scripts in its folder, then approve it on npmjs.com under Staged Packages.`)
  }
  done += 1
}

if (!publish) {
  console.log(`\npublish: dry run passed for ${done} package(s). Nothing was published.`)
  console.log('next: npm login as haxsys, then node scripts/publish-packages.mjs --publish --yes')
} else {
  console.log(`\npublish: finished. ${done} package(s) were published. Check with: npm view @haxsys/haxjobs version`)
}

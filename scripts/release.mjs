#!/usr/bin/env node
// scripts/release.mjs: one deterministic release pass for the standalone app (Plan 044).
//
//   node scripts/release.mjs <version> [--dry-run] [--skip-publish] [--skip-proof]
//        [--from-appimage <path>] [--from-version <version>] [--proof-out dist/release-proof-<version>.json]
//
// It does the same steps each time, without a person deciding them again:
//   1. check a clean main aligned with origin/main, the version and the signing secret;
//   2. bump the ten packages, internal pins, lockfiles and extension version; commit on release/v<version>;
//      open a PR, wait for its checks, rebase-merge it and wait for main CI;
//   3. start the publish workflow, wait for success and wait for all ten npm versions to appear;
//   4. make and push the v<version> tag, wait for the release workflow and check the release assets;
//   5. run scripts/prove-release.mjs against the published release: signed feed and SHA256SUMS, install the
//      previous AppImage in a temporary home, update, refresh helpers, roll back and check status.
//
// The previous AppImage comes from the previous GitHub release when it has one; for the first standalone release it is
// built locally from the checkout, deterministically. Nothing here touches the live app.
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PACKAGES } from './pack-packages.mjs'

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const DEFAULT_REPO = 'haxsysgit/Haxjobs'
const VERSION = /^\d+\.\d+\.\d+(?:-[a-z0-9.-]+)?$/i
const SECRET = 'HAXJOBS_UPDATE_SIGNING_KEY'
const args = process.argv.slice(2)
const flag = (name, fallback = null) => { const at = args.indexOf(name); return at >= 0 && args[at + 1] && !args[at + 1].startsWith('--') ? args[at + 1] : fallback }
const has = (name) => args.includes(name)
const version = args.find((arg) => !arg.startsWith('--'))
const dryRun = has('--dry-run')
const skipPublish = has('--skip-publish')
const skipProof = has('--skip-proof')
const fail = (message) => { console.error(`release: ${message}`); process.exit(1) }
const say = (message) => console.log(`release: ${message}`)
const sleep = (ms) => new Promise((done) => setTimeout(done, ms))

function run(command, commandArgs, { cwd = REPO, quiet = false, timeout = 120000, check = true } = {}) {
  const r = spawnSync(command, commandArgs, { cwd, encoding: 'utf8', timeout, stdio: quiet ? ['ignore', 'pipe', 'pipe'] : 'inherit' })
  if (r.error) fail(`${command} could not start: ${r.error.message}`)
  if (check && r.status !== 0) fail(`${command} ${commandArgs.slice(0, 3).join(' ')} failed: ${String(r.stderr || r.stdout || '').trim().slice(0, 600)}`)
  return r
}
const capture = (command, commandArgs, options = {}) => run(command, commandArgs, { ...options, quiet: true }).stdout.trim()
const ghJson = (commandArgs, options = {}) => JSON.parse(capture('gh', commandArgs, options))

function compareVersions(a, b) {
  const parse = (v) => { const [base, pre] = String(v).split('-', 2); return { base: base.split('.').map(Number), pre: pre ?? null } }
  const x = parse(a), y = parse(b)
  for (let i = 0; i < 3; i += 1) if (x.base[i] !== y.base[i]) return x.base[i] - y.base[i]
  if (x.pre === y.pre) return 0
  if (x.pre === null) return 1
  if (y.pre === null) return -1
  return x.pre < y.pre ? -1 : 1
}

async function waitFor(label, test, { every = 5000, timeout = 30 * 60 * 1000 } = {}) {
  const start = Date.now()
  let last = null
  while (Date.now() - start < timeout) {
    try { last = await test(); if (last?.done) return last.value } catch (error) { last = { error: error.message } }
    await sleep(every)
  }
  fail(`timed out waiting for ${label}${last?.error ? `: ${last.error}` : ''}`)
}

function preflight() {
  if (!version || !VERSION.test(version)) fail('use: node scripts/release.mjs <version>, for example 0.2.1')
  const current = JSON.parse(readFileSync(join(REPO, 'harness', 'dsh', 'haxjobs', 'package.json'), 'utf8')).version
  if (compareVersions(version, current) <= 0) fail(`version ${version} must be newer than the current package version ${current}`)
  if (!dryRun) {
    if (capture('git', ['status', '--porcelain'])) fail('the working tree is not clean; commit, stash or remove local changes first')
    if (capture('git', ['branch', '--show-current']) !== 'main') fail('switch to main first')
    capture('git', ['fetch', 'origin'])
    if (capture('git', ['rev-parse', 'HEAD']) !== capture('git', ['rev-parse', 'origin/main'])) fail('local main is not aligned with origin/main')
  }
  if (run('gh', ['auth', 'status'], { quiet: true, check: false }).status !== 0) fail('gh is not signed in')
  const secrets = capture('gh', ['secret', 'list', '-R', DEFAULT_REPO])
  if (!secrets.split('\n').some((line) => line.startsWith(`${SECRET}\t`) || line.startsWith(`${SECRET} `))) fail(`the GitHub secret ${SECRET} is not set`)
  if (!existsSync(join(REPO, 'harness', 'dsh', 'update-public.pub'))) fail('harness/dsh/update-public.pub is missing')
  if (!skipProof && spawnSync('which', ['xvfb-run'], { stdio: 'ignore' }).status !== 0) fail('xvfb-run is needed for the proof')
  return { current }
}

async function waitPr(pr) {
  return waitFor(`PR #${pr} checks`, async () => {
    const view = ghJson(['pr', 'view', String(pr), '-R', DEFAULT_REPO, '--json', 'state,mergeable,statusCheckRollup'])
    if (view.state === 'MERGED') return { done: true, value: view }
    const checks = view.statusCheckRollup ?? []
    const bad = checks.find((c) => ['FAILURE', 'ERROR', 'CANCELLED', 'TIMED_OUT'].includes(c.conclusion))
    if (bad) fail(`PR #${pr} check ${bad.name} is ${bad.conclusion}`)
    if (checks.length && checks.every((c) => c.status === 'COMPLETED' && c.conclusion === 'SUCCESS')) return { done: true, value: { ...view, checksReady: true } }
    return { done: false, error: `${checks.filter((c) => c.status !== 'COMPLETED').map((c) => c.name).join(', ') || 'waiting'}` }
  }, { every: 10000 })
}

async function waitMainCi(commit) {
  return waitFor(`main CI for ${commit.slice(0, 8)}`, async () => {
    const runs = ghJson(['run', 'list', '-R', DEFAULT_REPO, '--branch', 'main', '--commit', commit, '--limit', '5', '--json', 'databaseId,status,conclusion,workflowName'])
    const run = runs.find((r) => r.workflowName === 'ci')
    if (!run) return { done: false, error: 'no ci run yet' }
    if (run.status === 'completed') {
      if (run.conclusion !== 'success') fail(`main CI ${run.databaseId} concluded ${run.conclusion}`)
      return { done: true, value: run }
    }
    return { done: false, error: run.status }
  }, { every: 10000 })
}

async function waitPublish(triggeredAt) {
  return waitFor('the publish workflow', async () => {
    const runs = ghJson(['run', 'list', '-R', DEFAULT_REPO, '--workflow', 'publish.yml', '--limit', '10', '--json', 'databaseId,status,conclusion,createdAt'])
    const run = runs.find((r) => r.createdAt >= triggeredAt)
    if (!run) return { done: false, error: 'workflow not queued yet' }
    if (run.status === 'completed') {
      if (run.conclusion !== 'success') fail(`publish workflow ${run.databaseId} concluded ${run.conclusion}`)
      return { done: true, value: run }
    }
    return { done: false, error: run.status }
  }, { every: 10000 })
}

async function waitRelease(tag) {
  return waitFor(`the release workflow for ${tag}`, async () => {
    const runs = ghJson(['run', 'list', '-R', DEFAULT_REPO, '--workflow', 'release.yml', '--limit', '10', '--json', 'databaseId,status,conclusion,headBranch,displayTitle'])
    const run = runs.find((r) => r.headBranch === tag)
    if (!run) return { done: false, error: 'release workflow not queued yet' }
    if (run.status === 'completed') {
      if (run.conclusion !== 'success') fail(`release workflow ${run.databaseId} concluded ${run.conclusion}`)
      return { done: true, value: run }
    }
    return { done: false, error: run.status }
  }, { every: 15000 })
}

async function waitNpm(wanted) {
  return waitFor('all ten npm packages at the new version', async () => {
    const missing = []
    for (const pkg of PACKAGES) {
      const r = spawnSync('npm', ['view', pkg.name, 'version'], { encoding: 'utf8', timeout: 30000 })
      if (r.status !== 0 || r.stdout.trim() !== wanted) missing.push(pkg.name)
    }
    return missing.length ? { done: false, error: `waiting for ${missing.length} package(s)` } : { done: true, value: true }
  }, { every: 15000, timeout: 10 * 60 * 1000 })
}

async function main() {
  const { current } = preflight()
  const tag = `v${version}`
  const branch = `release/${tag}`
  const extVersion = version.split('-')[0]
  const proofOut = resolve(flag('--proof-out', join(REPO, 'dist', `release-proof-${version}.json`)))
  if (dryRun) {
    say(`dry run: would bump ${current} -> ${version} (extension ${JSON.parse(readFileSync(join(REPO, 'harness', 'browser', 'extension', 'manifest.json'), 'utf8')).version} -> ${extVersion})`)
    say(`dry run: would commit on ${branch}, open and merge a PR, publish packages, push tag ${tag}, wait for the release and run the proof`)
    return
  }
  const fromVersion = flag('--from-version', current)
  if (capture('git', ['tag', '--list', tag])) fail(`tag ${tag} already exists`)

  say(`1/5 set version ${version} on a release branch and open a PR`)
  run('node', ['scripts/bump-version.mjs', version])
  const extensionFile = join(REPO, 'harness', 'browser', 'extension', 'manifest.json')
  const extension = JSON.parse(readFileSync(extensionFile, 'utf8'))
  extension.version = extVersion
  writeFileSync(extensionFile, `${JSON.stringify(extension, null, 2)}\n`)
  run('git', ['switch', '-c', branch])
  run('git', ['add', '-A'])
  run('git', ['commit', '-m', `Plan 044: set version ${version}`, '-m', `Release ${version}: standalone AppImage, signed update feed and extension.\n\nProof: full public tests run in CI on this PR.\nOpen: no tag yet; tag ${tag} is pushed after the PR merges.`])
  run('git', ['push', '-u', 'origin', branch])
  const prUrl = capture('gh', ['pr', 'create', '--repo', DEFAULT_REPO, '--base', 'main', '--head', branch, '--title', `Set version ${version}`, '--body', `Release ${version}: bump the ten packages, pins, lockfiles and extension version.\n\nProof: this PR runs the full public tests and release checks.\nOpen: tag ${tag} follows after merge.`])
  const prNumber = Number(/\/pull\/(\d+)/.exec(prUrl)?.[1])
  if (!prNumber) fail(`could not read the PR number from ${prUrl}`)
  const pr = await waitPr(prNumber)
  if (pr.state !== 'MERGED') run('gh', ['pr', 'merge', String(prNumber), '--repo', DEFAULT_REPO, '--rebase'])
  const merged = ghJson(['pr', 'view', String(prNumber), '-R', DEFAULT_REPO, '--json', 'state,mergeCommit'])
  if (merged.state !== 'MERGED') fail(`PR #${prNumber} did not merge`)
  run('git', ['fetch', 'origin'])
  run('git', ['reset', '--hard', 'origin/main'])
  run('git', ['branch', '-D', branch], { check: false })
  await waitMainCi(merged.mergeCommit.oid)
  say(`PR #${prNumber} merged as ${merged.mergeCommit.oid.slice(0, 8)}; main CI passed`)

  say(`2/5 publish the ten npm packages at ${version}`)
  if (skipPublish) say('skipped by --skip-publish')
  else {
    const startedAt = new Date(Date.now() - 2000).toISOString()
    run('gh', ['workflow', 'run', 'publish.yml', '--repo', DEFAULT_REPO, '--ref', 'main', '-f', `version=${version}`])
    await waitPublish(startedAt)
    await waitNpm(version)
    say(`all ten packages show ${version}`)
  }

  say(`3/5 tag ${tag} and wait for the release workflow`)
  run('git', ['tag', '-a', tag, '-m', `HaxJobs ${tag}`])
  run('git', ['push', 'origin', tag])
  const releaseRun = await waitRelease(tag)
  const release = ghJson(['release', 'view', tag, '-R', DEFAULT_REPO, '--json', 'assets,name,tagName'])
  const names = new Set((release.assets ?? []).map((asset) => asset.name))
  const required = [
    `HaxJobs-${version}-x86_64.AppImage`, `haxjobs-linux-x64-${version}.tar.gz`,
    'haxjobs-update-feed.json', 'haxjobs-update-feed.json.sig', 'SHA256SUMS', 'SHA256SUMS.sig',
    `haxjobs-extension-${extVersion}.zip`,
  ]
  const missing = required.filter((name) => !names.has(name))
  if (missing.length) fail(`release ${tag} is missing assets: ${missing.join(', ')}`)
  say(`release workflow ${releaseRun.databaseId} passed; assets attached`)

  say(`4/5 prove the published release`)
  if (skipProof) say('proof skipped by --skip-proof')
  else {
    const proofArgs = ['scripts/prove-release.mjs', '--version', version, '--out', proofOut]
    const priorAssets = ghJson(['release', 'view', `v${fromVersion}`, '-R', DEFAULT_REPO, '--json', 'assets']).assets?.map((a) => a.name) ?? []
    if (flag('--from-appimage')) {
      run('node', [...proofArgs, '--from-appimage', resolve(flag('--from-appimage'))], { timeout: 20 * 60 * 1000 })
    } else if (priorAssets.includes(`HaxJobs-${fromVersion}-x86_64.AppImage`)) {
      run('node', [...proofArgs, '--from-version', fromVersion], { timeout: 20 * 60 * 1000 })
    } else {
      if (fromVersion !== current) fail(`release v${fromVersion} has no AppImage; pass --from-appimage`)
      say(`v${fromVersion} has no standalone AppImage; building ${fromVersion} locally for the install half of the proof`)
      const priorOut = mkdtempSync(join(tmpdir(), 'haxjobs-prior-'))
      try {
        run('node', ['scripts/build-standalone.mjs', '--version', fromVersion, '--out', priorOut], { timeout: 15 * 60 * 1000 })
        run('node', [...proofArgs, '--from-appimage', join(priorOut, `HaxJobs-${fromVersion}-x86_64.AppImage`)], { timeout: 20 * 60 * 1000 })
      } finally { rmSync(priorOut, { recursive: true, force: true }) }
    }
    say(`proof passed and written to ${proofOut}`)
  }
  say(`release ${tag} is complete`)
}

main().catch((error) => fail(error?.message ?? String(error)))

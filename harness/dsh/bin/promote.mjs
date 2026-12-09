#!/usr/bin/env node
// promote.mjs: moves finished work from the dev worktree to the live checkout (Plan 020, owner 2026-12-08: "yes set it
// up"). HaxJobs Dev runs the dev worktree ($HAXJOBS_ROOT-dev, branch dev) on the sandbox copy; Haxjobs runs the
// live checkout ($HAXJOBS_ROOT, branch campaign) on the real search. Code reaches the live app only here.
//
//   node harness/dsh/bin/promote.mjs --check     what would be promoted, and whether it may be (changes nothing)
//   node harness/dsh/bin/promote.mjs             promote: tests in dev, merge dev into campaign, machine files, PERSON.md
//   node harness/dsh/bin/promote.mjs --sync      bring live's commits (campaign) into dev before building on
//
// Run from the dev worktree. A promotion needs: dev committed (one commit per slice, titled as AGENTS.md says), every
// suite passing in dev, and live's own changes not touching the files dev changed. It merges with a "Repo: promote"
// title, copies the machine-path files git skips (skip-worktree) with their paths turned back to live, rewrites
// PERSON.md, and says to restart the `haxjobs` launch entry. It never restarts anything and never pushes.
import { execFileSync, spawnSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { check as upstreamCheck, formatCheck as formatUpstream } from './upstream.mjs'

const DEV = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
const git = (args, cwd) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
const LIVE = dirname(git(['rev-parse', '--path-format=absolute', '--git-common-dir'], DEV))
const DEV_BRANCH = 'dev'
const LIVE_BRANCH = 'campaign'

/** The suites a promotion must pass, run in the dev worktree. */
export const SUITES = [
  ['node', ['--test', 'hj/test/*.test.mjs']],
  ['node', ['--test', 'harness/dsh/haxjobs/test/*.test.mjs']],
  ['node', ['--test', 'harness/dsh/hax/test/*.test.mjs']],
  ['node', ['campaign/bin/lint.mjs', '--test']],
]

/** The plugin contract tests are not run by a promotion (they spend a model call); --check names them when plugin rows changed. */
export const CONTRACT_TESTS = ['harness/dsh/haxjobs/contract/*.contract.mjs']
export function contractTestsChanged(files) {
  return (files ?? []).some((f) => f.startsWith('harness/dsh/haxjobs/') || f.startsWith('harness/dsh/hax/'))
}

/** Turns the dev worktree's absolute paths into live's, and back. */
export const toLive = (text, dev = DEV, live = LIVE) => text.replace(new RegExp(`${dev.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=[/'"\\s]|$)`, 'gm'), live)

function skipped(root) {
  return git(['ls-files', '-v'], root).split('\n').filter((l) => l.startsWith('S ')).map((l) => l.slice(2))
}

function plan() {
  if (resolve(DEV) === resolve(LIVE)) throw new Error('promote: run it from the dev worktree, not the live checkout')
  const branch = git(['rev-parse', '--abbrev-ref', 'HEAD'], DEV)
  if (branch !== DEV_BRANCH) throw new Error(`promote: the dev worktree is on ${branch}, not ${DEV_BRANCH}`)
  const dirty = git(['status', '--porcelain'], DEV)
  const commits = git(['log', '--format=%h %s', `${LIVE_BRANCH}..${DEV_BRANCH}`], DEV).split('\n').filter(Boolean)
  const files = git(['diff', '--name-only', `${LIVE_BRANCH}...${DEV_BRANCH}`], DEV).split('\n').filter(Boolean)
  const liveDirty = git(['status', '--porcelain'], LIVE).split('\n').filter(Boolean).map((l) => l.slice(3))
  const clash = files.filter((f) => liveDirty.includes(f))
  const machine = skipped(DEV).filter((f) => readFileSync(join(DEV, f), 'utf8') !== toLive(readFileSync(join(LIVE, f), 'utf8'), LIVE, DEV))
  return { dev: DEV, live: LIVE, dirty: dirty ? dirty.split('\n') : [], commits, files, clash, machine }
}

function runSuites() {
  for (const [cmd, args] of SUITES) {
    const r = spawnSync(cmd === 'node' ? process.execPath : cmd, args, { cwd: DEV, encoding: 'utf8', shell: false })
    const out = `${r.stdout}${r.stderr}`
    const fail = out.match(/^ℹ fail (\d+)/m)
    if (r.status !== 0 || (fail && fail[1] !== '0')) return { ok: false, suite: `${cmd} ${args.join(' ')}`, tail: out.trim().split('\n').slice(-8).join('\n') }
  }
  return { ok: true }
}

function main() {
  const arg = process.argv[2] ?? ''
  if (arg === '--sync') {
    git(['merge', '--no-edit', '-m', `Repo: bring ${LIVE_BRANCH} into ${DEV_BRANCH}`, LIVE_BRANCH], DEV)
    console.log(`dev now has ${LIVE_BRANCH}'s commits (${git(['rev-parse', '--short', 'HEAD'], DEV)})`)
    return
  }
  const p = plan()
  const blockers = []
  if (p.dirty.length) blockers.push(`dev has uncommitted changes (commit the slice first): ${p.dirty.slice(0, 5).join('; ')}`)
  if (!p.commits.length && !p.machine.length) blockers.push('nothing to promote: dev has no commits campaign lacks')
  if (p.clash.length) blockers.push(`live has its own uncommitted changes to files dev changed: ${p.clash.join(', ')}`)
  if (arg === '--check') {
    const contract = contractTestsChanged(p.files) ? { changed: true, not_run: CONTRACT_TESTS } : { changed: false, not_run: [] }
    if (contract.not_run.length) console.error(`contract tests not run (they spend a model call): ${contract.not_run.join(', ')}`)
    const upstream = upstreamCheck()
    if (upstream.changed) console.error(formatUpstream(upstream))
    console.log(JSON.stringify({ ...p, blockers, contract, upstream }, null, 2))
    process.exitCode = blockers.length ? 1 : 0
    return
  }
  if (blockers.length) throw new Error(`promote: not promoted.\n- ${blockers.join('\n- ')}`)
  const suites = runSuites()
  if (!suites.ok) throw new Error(`promote: a suite fails in dev, so nothing was promoted: ${suites.suite}\n${suites.tail}`)
  const head = git(['log', '-1', '--format=%s', DEV_BRANCH], DEV)
  if (p.commits.length) git(['merge', '--no-ff', '-m', `Repo: promote dev to live (${head})`, DEV_BRANCH], LIVE)
  for (const f of p.machine) writeFileSync(join(LIVE, f), toLive(readFileSync(join(DEV, f), 'utf8')))
  const person = spawnSync(process.execPath, ['hj/bin/hj.mjs', 'instructions', '--write'], { cwd: LIVE, encoding: 'utf8' })
  console.log([
    `Promoted ${p.commits.length} commit(s) to ${LIVE_BRANCH}: ${p.commits.join(' | ') || 'none'}`,
    p.machine.length ? `Machine files copied to live: ${p.machine.join(', ')}` : 'No machine files changed.',
    (person.stdout || person.stderr).trim(),
    'Now restart the haxjobs launch entry, and write the promotion in the work log.',
  ].join('\n'))
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { main() } catch (error) { console.error(error.message); process.exit(1) }
}

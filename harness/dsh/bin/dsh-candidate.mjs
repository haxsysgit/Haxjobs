#!/usr/bin/env node
// dsh-candidate.mjs: promotes a ready DSH trial into an isolated candidate copy for HaxjobsDev (Plan 055 slice 5).
//
//   node harness/dsh/bin/dsh-candidate.mjs list                         candidates and the one selected for development
//   node harness/dsh/bin/dsh-candidate.mjs promote <version>             take a ready trial into its own candidate copy
//         [--report <path>] [--guide <url>]... [--json]
//   node harness/dsh/bin/dsh-candidate.mjs use <version>|none            select the candidate HaxjobsDev starts on
//   node harness/dsh/bin/dsh-candidate.mjs status [--json]
//
// A trial record is read from harness/dsh/dsh-releases.json. Only a trial with verdict "ready" can become a candidate.
// The candidate copy lives apart from the proven copy: the live Haxjobs profile always uses proven-dsh.json and the
// HaxjobsDev profile uses the selected candidate when one is set. Nothing here changes what the live app runs on.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { checkCopy, runtimeHome, takeCopy } from './dsh-app.mjs'
import { versions } from './release.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(HERE, '..', '..', '..')
const VERSION = /^\d+\.\d+\.\d+(?:-[a-z0-9.-]+)?$/i
export const SCHEMA = 'haxjobs.dsh-candidates/1'
export const TRIAL_RECORD = join(REPO, 'harness', 'dsh', 'dsh-releases.json')
const trialFolder = (version, { env, home }) => join(runtimeHome({ env, home }), 'dsh-trials', version)
function readTrialRecord(file = TRIAL_RECORD) {
  try { return JSON.parse(readFileSync(file, 'utf8')) } catch { return { releases: [] } }
}

export const candidatesFile = ({ env = process.env, home = homedir() } = {}) => join(runtimeHome({ env, home }), 'dsh-candidates', 'candidates.json')

export function readCandidates({ env = process.env, home = homedir(), file = candidatesFile({ env, home }) } = {}) {
  try {
    const state = JSON.parse(readFileSync(file, 'utf8'))
    if (state?.schema === SCHEMA && Array.isArray(state.candidates)) return state
  } catch { /* no record yet */ }
  return { schema: SCHEMA, current: null, candidates: [] }
}

function writeCandidates(state, { env = process.env, home = homedir(), file = candidatesFile({ env, home }) } = {}) {
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, `${JSON.stringify(state, null, 2)}\n`)
  return state
}

/** The candidate HaxjobsDev should start on, or null. A selected damaged copy is refused, not silently skipped. */
export function selectedCandidate({ env = process.env, home = homedir(), file = candidatesFile({ env, home }) } = {}) {
  const state = readCandidates({ env, home, file })
  if (!state.current) return null
  const candidate = state.candidates.find((c) => c.version === state.current)
  if (!candidate) throw new Error(`the selected DSH candidate ${state.current} is not in ${file}`)
  if (!existsSync(join(candidate.folder, 'dsh-desktop-next'))) throw new Error(`the selected DSH candidate ${state.current} is missing from ${candidate.folder}; promote it again or use "none"`)
  const { problems } = checkCopy(candidate.folder)
  if (problems.length) throw new Error(`the selected DSH candidate ${state.current} is damaged: ${problems.slice(0, 2).join('; ')}; promote it again or use "none"`)
  return candidate
}

function trialOf(version, recordFile) {
  return readTrialRecord(recordFile).releases.find((r) => r.version === version) ?? null
}

function changedCommits(repo, trial, env, home) {
  const latest = versions({ env, home }).at(-1) ?? null
  const args = latest && latest.commit !== trial.commit
    ? ['log', '--reverse', '--format=%h %s', `${latest.commit}..${trial.commit}`]
    : ['log', '-n', '1', '--format=%h %s', trial.commit]
  const result = spawnSync('git', ['-C', repo, ...args], { encoding: 'utf8', env })
  if (result.status !== 0) return []
  return result.stdout.trim().split('\n').map((line) => line.trim()).filter(Boolean)
}

/** Takes a ready trial into its own copy and records it as a candidate. It never changes proven-dsh.json or current. */
export function promote(version, {
  repo = REPO, env = process.env, home = homedir(), recordFile = TRIAL_RECORD, candidates,
  report = null, guides = [], now = new Date(),
} = {}) {
  if (!VERSION.test(String(version))) throw new Error(`dsh-candidate: "${version}" is not a DSH version`)
  const trial = trialOf(version, recordFile)
  if (!trial) throw new Error(`dsh-candidate: DSH ${version} has no trial record; run dsh-try first`)
  if (trial.verdict !== 'ready') {
    const broke = Array.isArray(trial.broke) ? trial.broke : []
    throw new Error(`dsh-candidate: DSH ${version} is not ready (${broke.length || 1} broke)${broke.length ? `: ${broke.slice(0, 2).join('; ')}` : ''}; it cannot become a candidate`)
  }
  const app = join(trialFolder(version, { env, home }), 'app')
  if (!existsSync(join(app, 'dsh-desktop-next'))) throw new Error(`dsh-candidate: the trial copy of DSH ${version} is missing at ${app}; run dsh-try again`)
  const reportPath = report ? resolve(report) : null
  if (reportPath && !existsSync(reportPath)) throw new Error(`dsh-candidate: the review page does not exist: ${reportPath}`)
  const guideList = (Array.isArray(guides) ? guides : String(guides).split(',')).map((url) => String(url).trim()).filter(Boolean)
  const copied = takeCopy({ from: app, env, home })
  const file = candidates ?? candidatesFile({ env, home })
  const state = readCandidates({ env, home, file })
  const entry = {
    version,
    dsh: copied.versions.dsh,
    app: copied.versions.app,
    folder: copied.folder,
    promoted_at: now.toISOString(),
    trial: {
      verdict: trial.verdict, tried_at: trial.tried_at, against: trial.against, commit: trial.commit,
      tests: trial.tests, page: trial.page, instructions: trial.instructions, forks: trial.forks, broke: trial.broke ?? [],
    },
    changed_commits: changedCommits(repo, trial, env, home),
    upgrade_guides: guideList,
    report: reportPath,
  }
  const next = { ...state, candidates: [...state.candidates.filter((c) => c.version !== version), entry].sort((a, b) => a.version.localeCompare(b.version, undefined, { numeric: true })) }
  writeCandidates(next, { env, home, file })
  return { entry, already: copied.already, state: next }
}

/** Selects the candidate for HaxjobsDev, or none. The live profile ignores this selection. */
export function use(version, { env = process.env, home = homedir(), candidates } = {}) {
  const file = candidates ?? candidatesFile({ env, home })
  const state = readCandidates({ env, home, file })
  if (!version || version === 'none') {
    writeCandidates({ ...state, current: null }, { env, home, file })
    return null
  }
  const candidate = state.candidates.find((c) => c.version === version)
  if (!candidate) throw new Error(`dsh-candidate: no candidate ${version} is recorded`)
  if (!existsSync(join(candidate.folder, 'dsh-desktop-next'))) throw new Error(`dsh-candidate: candidate ${version} is missing from ${candidate.folder}`)
  const { problems } = checkCopy(candidate.folder)
  if (problems.length) throw new Error(`dsh-candidate: candidate ${version} is damaged: ${problems.slice(0, 2).join('; ')}`)
  writeCandidates({ ...state, current: version }, { env, home, file })
  return candidate
}

function checkState({ env = process.env, home = homedir(), candidates } = {}) {
  const file = candidates ?? candidatesFile({ env, home })
  const state = readCandidates({ env, home, file })
  const current = state.current ? state.candidates.find((c) => c.version === state.current) ?? null : null
  const valid = current ? checkCopy(current.folder).problems.length === 0 : null
  return { ...state, currentEntry: current, valid }
}

function main([command = 'status', ...rest]) {
  const json = rest.includes('--json')
  const flag = (name, fallback = null) => { const at = rest.indexOf(name); return at >= 0 && rest[at + 1] && !rest[at + 1].startsWith('--') ? rest[at + 1] : fallback }
  const flags = (name) => rest.flatMap((arg, i) => (arg === name && rest[i + 1] ? [rest[i + 1]] : []))
  if (command === 'list') {
    const state = checkState()
    if (json) return console.log(JSON.stringify(state, null, 2))
    if (!state.candidates.length) return console.log('No DSH candidates yet. Promote a ready trial with: node harness/dsh/bin/dsh-candidate.mjs promote <version>')
    for (const c of state.candidates) console.log(`${c.version === state.current ? '*' : ' '} ${c.version}  trial ${c.trial.tried_at}  ${c.trial.tests} tests  ${c.folder}`)
    return
  }
  if (command === 'status') {
    const state = checkState()
    if (json) return console.log(JSON.stringify(state, null, 2))
    return console.log(`current candidate: ${state.current ?? 'none'}; candidates: ${state.candidates.map((c) => c.version).join(', ') || 'none'}${state.current && state.valid === false ? '; selected copy is damaged' : ''}`)
  }
  if (command === 'promote') {
    const version = rest.find((arg) => !arg.startsWith('--') && VERSION.test(arg))
    if (!version) throw new Error('dsh-candidate: use promote <version> [--report <path>] [--guide <url>]...')
    const result = promote(version, {
      report: flag('--report'),
      guides: [...flags('--guide'), ...(flag('--guides') ? flag('--guides').split(',') : [])],
    })
    if (json) return console.log(JSON.stringify({ candidate: result.entry, already: result.already }, null, 2))
    console.log(`${result.already ? 'Already copied' : 'Promoted'} DSH ${result.entry.version} as a candidate in ${result.entry.folder}.`)
    console.log(`Development can select it with: node harness/dsh/bin/dsh-candidate.mjs use ${result.entry.version}`)
    console.log('The live app stays on its proven DSH.')
    return
  }
  if (command === 'use') {
    const version = rest.find((arg) => !arg.startsWith('--')) ?? ''
    if (!version) throw new Error('dsh-candidate: use <version> or use none')
    const chosen = use(version)
    if (json) return console.log(JSON.stringify({ current: chosen?.version ?? null }))
    console.log(chosen ? `HaxjobsDev will run DSH ${chosen.version} from ${chosen.folder} when it next starts. The live app is unchanged.` : 'HaxjobsDev will run the proven DSH again when it next starts. The live app is unchanged.')
    return
  }
  throw new Error('dsh-candidate: use list, promote, use or status')
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { main(process.argv.slice(2)) } catch (error) { console.error(error.message); process.exit(1) }
}

#!/usr/bin/env node
// serve.mjs: runs a HaxJobs profile's web server and keeps its current sign-in link, so `haxjobs-open` can open the
// app in its own window in one click (owner, 2026-12-08: "why thursday?"). DSH prints a new token on every start and
// has no option to fix it, so the link is read from DSH's own "dsh web: <url>" line.
//
//   node harness/dsh/bin/serve.mjs <dsh arguments...>     (the launch entries `haxjobs` and `haxjobs-dev` use this)
//
// The link is written to ~/.dsh/haxjobs-open/<profile>.url, readable by the owner only, and removed when the server
// stops. It is never printed anywhere else or logged by HaxJobs. Everything DSH prints is passed through unchanged.
//
// Plan 041 P0-4: the agent workspace is the open person's folder under <HOME>/people/<id>, never the app home itself.
// If haxjobs.json is missing or invalid, or the open person has no valid hax.person.json, the server starts in an empty
// <HOME>/setup folder and logs why; secrets and other people's folders stay outside it. Session creation accepts only
// a valid person workspace or that setup workspace, and rejects symlinks or secret paths in either.
import { spawn } from 'node:child_process'
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { isAbsolute, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readSettings } from '../../../hj/lib/home.mjs'
import { loadPerson } from '../../../hj/lib/person.mjs'

const APP = process.env.DSH_APP || '/opt/DSH NEXT'
export const DIR = join(homedir(), '.dsh', 'haxjobs-open')

const REPO = join(import.meta.dirname, '..', '..', '..')

// Plan 021: the app works in one person's folder under HAXJOBS_HOME, not in the code checkout. The profile decides the
// home (~/.haxjobs for Haxjobs, ~/.haxjobs-dev for HaxjobsDev) unless HAXJOBS_HOME is already set; the open person in
// haxjobs.json is the workspace, and an empty setup folder under the home when no valid person is open. The rows read
// these variables.
const HOME_FOR = { Haxjobs: '.haxjobs', HaxjobsDev: '.haxjobs-dev' }
const PERSON_ID = /^[a-z0-9][a-z0-9-]*$/
// A setup workspace is the one non-person workspace a first-run session may use. Nothing secret may live in it.
const SETUP_FORBIDDEN = new Set(['secrets', '.env', '.secrets.env', 'secrets.env', 'gmail-client.json', 'credentials.json'])
const setupForbidden = (name) => SETUP_FORBIDDEN.has(name) || name.startsWith('.env.') || /^gmail-token-/.test(name)

/** The profile named by `--profile`; it must be a plain name because it names the link file. */
export function parseProfile(args) {
  const at = args.indexOf('--profile')
  return at >= 0 ? args[at + 1] ?? null : null
}

/** Whether `dir` is a person workspace: <home>/people/<id> with a valid hax.person.json, not a symlink escape. */
export function isPersonWorkspace(dir, home) {
  try {
    const root = resolve(home)
    const people = join(root, 'people')
    const target = resolve(dir)
    const rel = relative(people, target)
    if (!rel || rel.startsWith('..') || isAbsolute(rel) || rel.includes(sep)) return false
    if (!PERSON_ID.test(rel)) return false
    if (!existsSync(join(target, 'hax.person.json'))) return false
    const realHome = realpathSync(root)
    const realPeople = realpathSync(people)
    if (realPeople !== join(realHome, 'people')) return false
    const realTarget = realpathSync(target)
    if (realTarget !== join(realPeople, rel)) return false
    return loadPerson(target).person.id === rel
  } catch {
    return false
  }
}

/** Why `dir` is not a safe setup workspace, or null when it is the plain, secret-free <home>/setup directory. */
function setupProblem(dir, home) {
  const root = resolve(home)
  const setup = resolve(dir)
  if (setup !== join(root, 'setup')) return `setup workspace must be ${join(root, 'setup')}, not ${setup}`
  let st
  try { st = lstatSync(setup) } catch { return `setup workspace ${setup} is missing` }
  if (st.isSymbolicLink() || !st.isDirectory()) return `setup workspace ${setup} is not a plain directory`
  let realRoot
  let realSetup
  try {
    realRoot = realpathSync(root)
    realSetup = realpathSync(setup)
  } catch (error) { return `setup workspace ${setup} cannot be resolved: ${error.message}` }
  if (realSetup !== join(realRoot, 'setup')) return `setup workspace ${setup} escapes the app home`
  const walk = (folder) => {
    for (const ent of readdirSync(folder, { withFileTypes: true })) {
      const abs = join(folder, ent.name)
      if (ent.isSymbolicLink()) return `setup workspace holds a symlink (${abs}); refusing to use it`
      if (setupForbidden(ent.name)) return `setup workspace holds a secret path (${abs}); refusing to use it`
      if (ent.isDirectory()) {
        const bad = walk(abs)
        if (bad) return bad
      }
    }
    return null
  }
  return walk(setup)
}

/** Whether `dir` is the designated setup workspace: a plain directory under the home with no secrets or symlinks. */
export function isSetupWorkspace(dir, home) {
  return setupProblem(dir, home) === null
}

/** Refuses any workspace that is not a person workspace or the safe setup workspace; returns the reason or null. */
export function sessionWorkspaceRefusal(workspace, home) {
  if (isPersonWorkspace(workspace, home)) return null
  // Setup is the first-run workspace: allowed only while no valid open person resolves.
  if (isSetupWorkspace(workspace, home) && !resolveWorkspace(home, { mkdir: false }).valid) return null
  const root = resolve(home)
  return `sessions need a workspace under ${join(root, 'people')}/<id> with hax.person.json, or the empty setup workspace ${join(root, 'setup')}, not ${workspace}`
}

/**
 * Resolves the workspace for this home: the open person folder, or an empty <home>/setup folder when there is no valid
 * open person. Never returns the app home itself. Returns { workspace, valid, setup, reason }.
 */
export function resolveWorkspace(home, { mkdir = true } = {}) {
  const root = resolve(home)
  const setup = join(root, 'setup')
  const fallback = (reason) => {
    if (mkdir) {
      let st = null
      try { st = lstatSync(setup) } catch { st = null }
      if (st && (st.isSymbolicLink() || !st.isDirectory())) {
        throw new Error(`serve: ${setup} is not a plain directory, so it cannot be the setup workspace`)
      }
      mkdirSync(setup, { recursive: true, mode: 0o700 })
      const bad = setupProblem(setup, root)
      if (bad) throw new Error(`serve: ${bad}`)
    }
    return { workspace: setup, valid: false, setup: true, reason }
  }
  let settings
  try {
    settings = readSettings(root)
  } catch (error) {
    return fallback(`haxjobs.json cannot be used: ${error.message}`)
  }
  if (!settings) return fallback('no haxjobs.json in the app home yet')
  const id = settings.open
  if (typeof id !== 'string' || !id) return fallback('haxjobs.json names no open person')
  // Defense in depth: the folder name must be a plain id, never a path.
  if (!PERSON_ID.test(id)) return fallback(`the open person id "${id}" is not a valid people/<id> folder name`)
  const candidate = join(root, 'people', id)
  if (!isPersonWorkspace(candidate, root)) return fallback(`the open person "${id}" has no valid people/${id}/hax.person.json`)
  return { workspace: candidate, valid: true, setup: false, reason: null }
}

/** The environment DSH and its rows run with. Exported so tests can prove HOME is never the workspace. */
export function workspaceEnv({ profile, env = process.env, home = homedir(), mkdir = true } = {}) {
  const out = { ...env, ELECTRON_RUN_AS_NODE: '1' }
  if (!out.HAXJOBS_HOME || !out.HAXJOBS_HOME.trim()) out.HAXJOBS_HOME = join(home, HOME_FOR[profile] ?? '.haxjobs')
  const HOME = resolve(out.HAXJOBS_HOME)
  const resolved = resolveWorkspace(HOME, { mkdir })
  out.HAXJOBS_HOME = HOME
  out.HAXJOBS_WORKSPACE = resolved.workspace
  out.HJ_WORKSPACE = resolved.workspace
  out.HJ_CODE = REPO
  return { env: out, home: HOME, ...resolved }
}

async function run() {
  const args = process.argv.slice(2)
  const profile = parseProfile(args)
  if (!profile || !/^[A-Za-z0-9_-]+$/.test(profile)) {
    console.error('serve: pass --profile <name>')
    process.exit(2)
  }
  const file = join(DIR, `${profile}.url`)
  let ws
  try {
    ws = workspaceEnv({ profile, env: process.env, home: homedir() })
  } catch (error) {
    console.error(`serve: ${error.message}`)
    process.exit(1)
  }
  const { env, home: HOME, workspace, valid, reason } = ws
  if (valid) {
    const refusal = sessionWorkspaceRefusal(workspace, HOME)
    if (refusal) throw new Error(`serve: workspace check failed: ${refusal}`)
    console.error(`serve: ${profile} works in ${workspace} (code ${REPO})`)
  } else {
    console.error(`serve: ${profile}: ${reason}; using empty setup workspace ${workspace} (never the app home; no secrets are inside it)`)
  }

  // Plan 020: Hax reads the person's pack from PERSON.md every turn; bring it up to date with its sources before the
  // server starts, so a rule changed in the pack is in the next session. Plan 021: AGENTS.md too, because DSH reads the
  // instruction chain from the person folder itself (its .git marks the project root). A failure is said, not fatal.
  try {
    const { instructions, agentRules } = await import(join(REPO, 'hj', 'lib', 'instructions.mjs'))
    if (existsSync(join(workspace, 'hax.person.json'))) {
      const r = instructions(workspace, { write: true })
      if (r.written) console.error(`serve: ${r.path} rewritten from the person's pack (${r.bytes} bytes)`)
      const a = agentRules(workspace, { write: true })
      if (a.written) console.error(`serve: ${a.path} rewritten from the code's rules (${a.bytes} bytes)`)
    }
    // Plan 035: the repo's campaign copy is archived read-only; do not rewrite files inside it. Fresh `hj` installs
    // without a campaign in the checkout still refresh their own pack.
    if (existsSync(join(REPO, 'hax.person.json')) && !existsSync(join(REPO, 'campaign', 'ARCHIVED.json'))) {
      const repo = instructions(REPO, { write: true })
      if (repo.written) console.error(`serve: ${repo.path} rewritten from the person's pack (${repo.bytes} bytes)`)
    }
  } catch (error) {
    console.error(`serve: instruction files not refreshed: ${error.message}`)
  }

  const child = spawn(join(APP, 'dsh-desktop-next'), [join(APP, 'resources/app.asar/node_modules/@deepseek-ai/dsh/lib/bin.js'), ...args], {
    env,
    stdio: ['inherit', 'pipe', 'pipe'],
  })

  let carry = ''
  // The link this run wrote; a later failed start must not remove a live server's link.
  let URL_THIS_RUN = ''
  function watch(chunk, out) {
    out.write(chunk)
    carry = (carry + chunk.toString('utf8')).slice(-4096)
    const m = carry.match(/dsh web: (http:\/\/[^\s]+\?token=[A-Za-z0-9_-]+)/)
    if (m) {
      mkdirSync(DIR, { recursive: true, mode: 0o700 })
      writeFileSync(file, `${m[1]}\n`, { mode: 0o600 })
      URL_THIS_RUN = m[1]
      carry = ''
    }
  }
  child.stdout.on('data', (c) => watch(c, process.stdout))
  child.stderr.on('data', (c) => watch(c, process.stderr))

  const stop = (sig) => () => child.kill(sig)
  process.on('SIGINT', stop('SIGINT'))
  process.on('SIGTERM', stop('SIGTERM'))
  // Plan 031: a start that failed (the port was taken, say) must not delete the link of the server still running.
  // The file is this run's to remove only while it still holds the link this run wrote.

  child.on('exit', (code, signal) => {
    let current = ''
    try { current = readFileSync(file, 'utf8').trim() } catch { current = '' }
    if (URL_THIS_RUN && current === URL_THIS_RUN) rmSync(file, { force: true })
    process.exit(code ?? (signal ? 1 : 0))
  })
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await run()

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
import { readSettings } from '@haxsys/hj/lib/home.mjs'
import { loadPerson } from '@haxsys/hj/lib/person.mjs'
import { bringChats, chatStoreFor } from './chat-store.mjs'
import { checkCopy, dshApp, runtimeHome } from './dsh-app.mjs'
import { selectedCandidate } from './dsh-candidate.mjs'
import { ownDshHome } from './dsh-home.mjs'
import { linkProfile, linksNeeded, profileInUse } from './profile-links.mjs'
import { linkWorkspacePackages } from './package-links.mjs'
import { installShippedSkills, migratePersonSkills } from '@haxsys/hj/lib/skill-install.mjs'
import { MANIFEST as VERSION_FILE, useVersion, versionOf } from './release.mjs'

export const DIR = join(homedir(), '.dsh', 'haxjobs-open')

const REPO = join(import.meta.dirname, '..', '..', '..')

// Plan 021: the app works in one person's folder under HAXJOBS_HOME, not in the code checkout. The profile decides the
// home (~/.haxjobs for Haxjobs, ~/.haxjobs-dev for HaxjobsDev) unless HAXJOBS_HOME is already set; the open person in
// haxjobs.json is the workspace, and an empty setup folder under the home when no valid person is open. The rows read
// these variables.
const HOME_FOR = { Haxjobs: '.haxjobs', HaxjobsDev: '.haxjobs-dev' }

/** Which DSH a profile starts on: HaxjobsDev may use a selected candidate; the live Haxjobs profile never does. */
export function dshForProfile(profile, { env = process.env, home = homedir(), app = dshApp } = {}) {
  if (profile === 'HaxjobsDev') {
    const candidate = selectedCandidate({ env, home })
    if (candidate) return { folder: candidate.folder, from: 'candidate', version: candidate.version }
  }
  return app()
}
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

/**
 * Installs the shipped Hax skills into the app home, where Hax loads them, then moves old person-folder skills there
 * too (with a backup under the app home). A failure is said, not fatal: the app still opens, with the person's own
 * skills and a clear line about what is missing.
 */
export function prepareAppHome({ home, repo = REPO, now = new Date(), log = console.error } = {}) {
  try {
    const local = join(repo, 'skills')
    const source = existsSync(local) ? local : null
    const r = installShippedSkills({ home, ...(source ? { source } : {}), now })
    if (r.changed) log(`serve: shipped skills installed in ${r.dir} (${r.installed.length} new, ${r.updated.length} updated, ${r.removed.length} removed)`)
    if (r.kept.length) log(`serve: left ${r.kept.length} existing skill folder(s) alone: ${r.kept.join(', ')}`)
    if (r.manifest_error) log(`serve: ${r.manifest_error}; existing skill folders were left alone`)
    let migration = null
    try {
      migration = migratePersonSkills({ home, ...(source ? { source } : {}), now })
      const saved = migration.backedUp.filter((x) => !x.reused).length
      const commits = migration.git.filter((x) => x.committed).length
      if (migration.changed) {
        log(`serve: old person skills migrated (${saved} backed up, ${migration.copied.length} guide(s) copied, ${migration.removed.length} old copies removed${commits ? `, ${commits} commit(s)` : ''})`)
      }
      for (const g of migration.git.filter((x) => x.error)) log(`serve: old person skills in ${g.person} were not committed: ${g.error}`)
      if (migration.conflicts.length || migration.left.length) {
        log(`serve: old person skills need a look: ${migration.conflicts.length} conflict(s), ${migration.left.length} folder(s) left in place`)
      }
    } catch (error) {
      log(`serve: old person skills were not migrated: ${error.message}`)
    }
    return { ...r, migration }
  } catch (error) {
    log(`serve: shipped skills not installed: ${error.message}`)
    return null
  }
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
  // The open person's own chats, and nobody else's (chat-store.mjs). Always worked out here, never taken from outside.
  out.HAXJOBS_SESSIONS = chatStoreFor(HOME, resolved.workspace)
  // Plan 054 slice 5: HaxJobs has its own DSH home, with its profiles and the DSH data they need. A test or a trial
  // names a DSH home of its own in HAXJOBS_DSH_HOME. DSH_HOME from the surrounding process is the desktop app's, never
  // HaxJobs', so it is overwritten here.
  out.DSH_HOME = ownDshHome({ env: out, home })
  out.HAXJOBS_PROFILE_DIR = join(out.DSH_HOME, 'profiles', profile)
  return { env: out, home: HOME, ...resolved }
}

/**
 * What hj-guard has said about this start (Plan 054): `ready` once it is in place, `done` once it has looked at every part, and `broken`,
 * the core and safety parts that are not working. `failed` is why the guard itself did not load, as DSH prints it.
 */
export function guardSays(text) {
  const broken = [...text.matchAll(/^hj-guard: (core|safety) part ([\w-]+) is (\w+): (.*)$/gm)].map(([, kind, id, state, why]) => ({ kind, id, state, why }))
  return {
    failed: /^\s*hj-guard \((?:file:|\.|\/)[^\n]*?\): (\S.*)$/m.exec(text)?.[1] ?? null,
    ready: /^hj-guard: ready$/m.test(text),
    done: /^hj-guard: (?:every part is working|\d+ parts are not working)$/m.test(text),
    broken,
  }
}

/**
 * Whether to open HaxJobs: 'wait', 'open', or `{ stop: reason }`. It opens with a part missing, because hj-guard limits Hax while a
 * safety part is down. It does not open without the guard, since nothing would hold Hax then. A version that was just chosen
 * (`trial`) has to bring up every core and safety part, or the one before it comes back.
 */
export function startVerdict({ says, link, trial = false, waited = 0 }) {
  if (says.failed) return { stop: `hj-guard, which holds Hax back when something is wrong, did not load: ${says.failed}` }
  if (!link) return 'wait'
  if (!says.ready) return waited > 20_000 ? { stop: 'hj-guard, which holds Hax back when something is wrong, is not in place' } : 'wait'
  if (!trial) return 'open'
  if (!says.done) return waited > 40_000 ? { stop: 'its parts did not finish starting' } : 'wait'
  return says.broken.length ? { stop: says.broken.map((p) => `${p.id} is ${p.state} (${p.why})`).join('; ') } : 'open'
}

/**
 * Becomes the starter of the version in use now, in the same process, so whatever started HaxJobs keeps hold of it. Where a process
 * cannot be replaced, the new starter runs under this one.
 */
function startAgain(args, extra) {
  const next = join(runtimeHome(), 'app', 'current', 'harness', 'dsh', 'bin', 'serve.mjs')
  const env = { ...process.env, HAXJOBS_CAME_FROM: '', HAXJOBS_DID_NOT_START: '', ...extra }
  if (process.execve) process.execve(process.execPath, [process.execPath, next, ...args], env)
  const child = spawn(process.execPath, [next, ...args], { env, stdio: 'inherit' })
  for (const sig of ['SIGINT', 'SIGTERM']) { process.removeAllListeners(sig); process.on(sig, () => child.kill(sig)) }
  child.on('exit', (code) => process.exit(code ?? 1))
}

/** The number to go back to when a version that was just chosen does not start, or null. */
export function fallBackTo({ version, cameFrom, opened }) {
  const n = Number(cameFrom)
  return version && !opened && Number.isInteger(n) && n > 0 && n !== version.number ? n : null
}

async function run() {
  const args = process.argv.slice(2)
  // Plan 054 slice 3: the numbered version this file is part of, or null in a working folder.
  const VERSION = versionOf(REPO)
  let opened = false
  /** Ends this start. A version that was just chosen and did not start gives way to the one before it. */
  function leave(code) {
    const back = fallBackTo({ version: VERSION, cameFrom: process.env.HAXJOBS_CAME_FROM, opened })
    if (!back) process.exit(code)
    try {
      useVersion(back, { how: 'back', knowing: true, appHome: process.env.HAXJOBS_HOME || join(homedir(), HOME_FOR[parseProfile(args)] ?? '.haxjobs') })
      console.error(`serve: version ${VERSION.number} did not start, so HaxJobs is going back to version ${back}`)
      startAgain(args, { HAXJOBS_REOPEN: '1', HAXJOBS_DID_NOT_START: String(VERSION.number) })
    } catch (error) {
      console.error(`serve: version ${VERSION.number} did not start, and HaxJobs could not go back to version ${back}: ${error.message}`)
      process.exit(code || 1)
    }
  }
  const profile = parseProfile(args)
  if (!profile || !/^[A-Za-z0-9_-]+$/.test(profile)) {
    console.error('serve: pass --profile <name>')
    process.exit(2)
  }
  const file = join(DIR, `${profile}.url`)
  // A working folder or version copy needs its package links before DSH loads the bundles from it.
  try {
    if (existsSync(join(REPO, 'harness', 'dsh', 'haxjobs', 'package.json'))) linkWorkspacePackages({ root: REPO })
  } catch (error) {
    console.error(`serve: package links not made: ${error.message}`)
  }
  if (VERSION) {
    const { problems } = checkCopy(REPO, { name: VERSION_FILE })
    if (problems.length) {
      console.error(`serve: version ${VERSION.number} of HaxJobs is damaged: ${problems.slice(0, 3).join('; ')}`)
      return leave(1)
    }
    console.error(`serve: ${profile} is version ${VERSION.number}, made from ${VERSION.commit.slice(0, 8)}`)
  }
  // Plan 054: HaxJobs' own copy of the proven DSH, so an update of the desktop app cannot change what the person uses.
  let APP
  try {
    const dsh = dshForProfile(profile)
    APP = dsh.folder
    console.error(`serve: ${profile} runs on DSH${dsh.from === 'candidate' ? ` candidate ${dsh.version}` : ''} in ${APP}${dsh.from === 'installed' ? ' (the desktop app itself; make its own copy with: node harness/dsh/bin/dsh-app.mjs take)' : ''}`)
  } catch (error) {
    console.error(`serve: ${error.message}`)
    return leave(1)
  }
  let ws
  try {
    ws = workspaceEnv({ profile, env: process.env, home: homedir() })
  } catch (error) {
    console.error(`serve: ${error.message}`)
    return leave(1)
  }
  const { env, home: HOME, workspace, valid, reason } = ws
  // Forks read the DSH beside the running binary; a candidate starts through a Node shim, so name its folder too.
  env.DSH_APP = APP
  console.error(`serve: ${profile} uses DSH home ${env.DSH_HOME}`)
  // For Settings: which version this is, and whom to tell when the person chooses another. Never taken from outside.
  env.HAXJOBS_PROFILE = profile
  delete env.HAXJOBS_CAME_FROM
  delete env.HAXJOBS_REOPEN
  if (VERSION) Object.assign(env, { HAXJOBS_VERSION: String(VERSION.number), HAXJOBS_STARTER: String(process.pid) })
  else { delete env.HAXJOBS_VERSION; delete env.HAXJOBS_STARTER; delete env.HAXJOBS_DID_NOT_START }
  if (valid) {
    const refusal = sessionWorkspaceRefusal(workspace, HOME)
    if (refusal) throw new Error(`serve: workspace check failed: ${refusal}`)
    console.error(`serve: ${profile} works in ${workspace} (code ${REPO})`)
  } else {
    console.error(`serve: ${profile}: ${reason}; using empty setup workspace ${workspace} (never the app home; no secrets are inside it)`)
  }

  // The shipped Hax skills live in the app home, where Hax loads them. A failure is said, not fatal.
  prepareAppHome({ home: HOME })

  // Plan 054: the profile loads the folder this file is in, so a start from another folder runs that folder's code and no other's.
  try {
    const at = join(env.DSH_HOME || join(homedir(), '.dsh'), 'profiles', profile)
    const own = ownDshHome({ env, home: homedir() })
    if (resolve(env.DSH_HOME) === resolve(own) && !existsSync(join(at, 'package.json')) && existsSync(join(homedir(), '.dsh', 'profiles', profile, 'package.json'))) {
      throw new Error(`the ${profile} profile is still in ${join(homedir(), '.dsh', 'profiles')}. Move the HaxJobs profiles first: node harness/dsh/bin/dsh-home.mjs take`)
    }
    if (existsSync(join(at, 'package.json')) && linksNeeded({ profile: at, code: REPO }).length) {
      if (await profileInUse(file)) throw new Error(`${profile} is already running from another folder. Stop it first, then start it from ${REPO}`)
      linkProfile({ profile: at, code: REPO })
      console.error(`serve: ${profile} now loads the code in ${REPO}`)
    }
  } catch (error) {
    console.error(`serve: ${error.message}`)
    return leave(1)
  }

  // Plan 020: Hax reads the person's pack from PERSON.md every turn; bring it up to date with its sources before the
  // server starts, so a rule changed in the pack is in the next session. Plan 021: AGENTS.md too, because DSH reads the
  // instruction chain from the person folder itself (its .git marks the project root). A failure is said, not fatal.
  try {
    const { instructions, agentRules } = await import('@haxsys/hj/lib/instructions.mjs')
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

  // Chats made before each person had their own store. A failure is said, not fatal: the old copies are untouched and
  // the next start tries again.
  try {
    const shared = join(env.DSH_HOME || join(homedir(), '.dsh'), 'sessions')
    const { copied } = bringChats({ workspace, store: env.HAXJOBS_SESSIONS, shared })
    if (copied) console.error(`serve: ${copied} earlier chats copied into ${env.HAXJOBS_SESSIONS}`)
  } catch (error) {
    console.error(`serve: earlier chats not all copied into ${env.HAXJOBS_SESSIONS}, will try again next start: ${error.message}`)
  }

  const child = spawn(join(APP, 'dsh-desktop-next'), [join(APP, 'resources/app.asar/node_modules/@deepseek-ai/dsh/lib/bin.js'), ...args], {
    env,
    stdio: ['inherit', 'pipe', 'pipe'],
  })

  let carry = ''
  let printed = ''
  let link = null
  let linkAt = 0
  // The link this run wrote; a later failed start must not remove a live server's link.
  let URL_THIS_RUN = ''
  let stopped = false
  const trial = fallBackTo({ version: VERSION, cameFrom: process.env.HAXJOBS_CAME_FROM, opened: false }) !== null
  function decide() {
    if (stopped || opened) return
    const verdict = startVerdict({ says: guardSays(printed), link, trial, waited: link ? Date.now() - linkAt : 0 })
    if (verdict === 'wait') return
    clearInterval(waiting)
    if (verdict.stop) {
      stopped = true
      console.error(`serve: HaxJobs has stopped: ${verdict.stop}`)
      child.kill('SIGTERM')
      return
    }
    mkdirSync(DIR, { recursive: true, mode: 0o700 })
    writeFileSync(file, `${link}\n`, { mode: 0o600 })
    URL_THIS_RUN = link
    opened = true
    printed = ''
    if (process.env.HAXJOBS_REOPEN === '1' && profile in HOME_FOR) spawn('bash', [join(REPO, 'harness', 'dsh', 'bin', 'haxjobs-open'), profile === 'HaxjobsDev' ? 'dev' : 'live'], { detached: true, stdio: 'ignore' }).on('error', () => {}).unref()
  }
  const waiting = setInterval(decide, 250)
  function watch(chunk, out) {
    out.write(chunk)
    if (stopped || opened) return
    // Whole lines only: the guard's lines are kept for the verdict, and the rest is let go.
    const lines = (carry + chunk.toString('utf8')).split('\n')
    carry = lines.pop().slice(-4096)
    for (const line of lines) {
      if (/^\s*hj-guard\b/.test(line)) printed += `${line}\n`
      const m = line.match(/dsh web: (http:\/\/[^\s]+\?token=[A-Za-z0-9_-]+)/)
      if (m) { link = m[1]; linkAt = Date.now() }
    }
    decide()
  }
  child.stdout.on('data', (c) => watch(c, process.stdout))
  child.stderr.on('data', (c) => watch(c, process.stderr))

  // Settings changed the version in use: stop this app and start that one in its place.
  let changing = false
  if (VERSION) {
    process.on('SIGUSR2', () => {
      if (changing) return
      changing = true
      console.error('serve: another version was chosen; starting it')
      child.kill('SIGTERM')
      setTimeout(() => child.kill('SIGKILL'), 10_000).unref()
    })
  }
  let told = false
  const stop = (sig) => () => { told = true; child.kill(sig) }
  process.on('SIGINT', stop('SIGINT'))
  process.on('SIGTERM', stop('SIGTERM'))
  // Plan 031: a start that failed (the port was taken, say) must not delete the link of the server still running.
  // The file is this run's to remove only while it still holds the link this run wrote.

  child.on('exit', (code, signal) => {
    clearInterval(waiting)
    let current = ''
    try { current = readFileSync(file, 'utf8').trim() } catch { current = '' }
    if (URL_THIS_RUN && current === URL_THIS_RUN) rmSync(file, { force: true })
    if (changing && !told) return startAgain(args, { HAXJOBS_REOPEN: '1', HAXJOBS_CAME_FROM: String(VERSION.number) })
    const end = stopped ? 1 : code ?? (signal ? 1 : 0)
    if (told) process.exit(end)
    leave(end)
  })
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) await run()

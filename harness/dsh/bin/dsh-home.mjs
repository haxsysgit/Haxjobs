#!/usr/bin/env node
// dsh-home.mjs: HaxJobs' own DSH home (Plan 054 slice 5).
//
//   node harness/dsh/bin/dsh-home.mjs status     what the shared home and our home hold
//   node harness/dsh/bin/dsh-home.mjs take       copy the profiles and the DSH data HaxJobs needs from ~/.dsh
//
// The new home is ~/.local/share/haxjobs/dsh-home (HAXJOBS_RUNTIME changes the first part). The old ~/.dsh is left
// exactly as it is. `take` copies the HaxJobs profiles, the model key and account sign-in, the attachments, the chats
// of HaxJobs' workspaces, and the workspace, schedule and chat-summary records. It does not copy the desktop app's
// own state, other profiles, the HaxJobs sandbox or the HaxJobs plugin files that already sit outside this home.
//
// The copy is whole or absent: it is made under a temporary name and renamed once complete. A test or trial can name
// another home in HAXJOBS_DSH_HOME. DSH_HOME is what serve.mjs gives the DSH process; it is not read here, because
// the DSH desktop app's own DSH_HOME must never pull HaxJobs back to the shared ~/.dsh.
import { chmodSync, copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { dshFolderName } from './chat-store.mjs'
import { runtimeHome } from './dsh-app.mjs'

export const HOME_NAME = 'dsh-home'
export const MANIFEST = 'haxjobs-dsh-home.json'
/** The permanent app profiles. live-copy.mjs makes a temporary HaxjobsCopy profile only for a named rehearsal. */
export const PROFILES = ['Haxjobs', 'HaxjobsDev']
const STORAGE_FILES = ['workspace.json', 'schedule.json']
const STORAGE_DIRS = ['session_projcache']

/** The shared DSH home the desktop app uses. */
export const sharedDshHome = ({ home = homedir() } = {}) => join(home, '.dsh')

/** HaxJobs' own DSH home, regardless of any DSH_HOME in the environment. */
export function ownDshHome({ env = process.env, home = homedir() } = {}) {
  const explicit = typeof env.HAXJOBS_DSH_HOME === 'string' ? env.HAXJOBS_DSH_HOME.trim() : ''
  return explicit ? resolve(explicit) : join(runtimeHome({ env, home }), HOME_NAME)
}

/** The DSH home to read and write. A test or trial names one in HAXJOBS_DSH_HOME; otherwise it is the live one. */
export const haxjobsDshHome = ownDshHome

/** The workspaces HaxJobs uses in its two app homes. */
export function haxjobsWorkspaces({ home = homedir(), appHomes = [join(home, '.haxjobs'), join(home, '.haxjobs-dev')] } = {}) {
  const out = []
  for (const appHome of appHomes) {
    let settings = null
    try { settings = JSON.parse(readFileSync(join(appHome, 'haxjobs.json'), 'utf8')) } catch { settings = null }
    const people = Array.isArray(settings?.people) ? settings.people : []
    for (const person of people) {
      if (typeof person?.id === 'string' && /^[a-z0-9][a-z0-9-]*$/.test(person.id)) out.push(join(appHome, 'people', person.id))
    }
    out.push(join(appHome, 'setup'))
  }
  return [...new Set(out.map((path) => resolve(path)))]
}

/** The file mode of a source entry. */
const modeOf = (path) => statSync(path).mode & 0o777

function copyPrivateFile(from, to) {
  if (!existsSync(from)) return false
  mkdirSync(dirname(to), { recursive: true, mode: 0o700 })
  copyFileSync(from, to)
  chmodSync(to, modeOf(from))
  return true
}

function copyTree(from, to) {
  if (!existsSync(from)) return false
  mkdirSync(dirname(to), { recursive: true, mode: 0o700 })
  cpSync(from, to, { recursive: true, preserveTimestamps: true, verbatimSymlinks: true })
  return true
}

/** Copies the parts of a profile DSH needs, and points saved plugin paths at the new profile folder. */
function copyProfile({ from, to, final, name }) {
  const source = join(from, 'profiles', name)
  const target = join(to, 'profiles', name)
  const finalTarget = join(final, 'profiles', name)
  if (!existsSync(join(source, 'package.json'))) return false
  copyPrivateFile(join(source, 'package.json'), join(target, 'package.json'))
  copyPrivateFile(join(source, 'cordis.patch.yml'), join(target, 'cordis.patch.yml'))
  copyTree(join(source, 'node_modules'), join(target, 'node_modules'))
  for (const file of ['package.json', 'cordis.patch.yml']) {
    const path = join(target, file)
    if (!existsSync(path)) continue
    const before = readFileSync(path, 'utf8')
    const after = before.replaceAll(source, finalTarget)
    if (after !== before) writeFileSync(path, after, { mode: modeOf(path) })
  }
  return true
}

/** Copies the chats DSH stored for HaxJobs' own person workspaces, and no other profile's. */
function copySessions({ from, to, home, appHomes }) {
  const source = join(from, 'sessions')
  const copied = []
  if (!existsSync(source)) return copied
  for (const workspace of haxjobsWorkspaces({ home, appHomes })) {
    const name = dshFolderName(workspace)
    if (!existsSync(join(source, name))) continue
    copyTree(join(source, name), join(to, 'sessions', name))
    copied.push(name)
  }
  return copied
}

function copyStorages({ from, to }) {
  const copied = []
  for (const file of STORAGE_FILES) {
    if (copyPrivateFile(join(from, 'storages', file), join(to, 'storages', file))) copied.push(file)
  }
  for (const name of STORAGE_DIRS) {
    if (copyTree(join(from, 'storages', name), join(to, 'storages', name))) copied.push(name)
  }
  return copied
}

/** A quick look at what is there, without changing anything. */
export function statusOfDshHome({ home = homedir(), from = sharedDshHome({ home }), to = ownDshHome({ home }) } = {}) {
  const manifest = (() => { try { return JSON.parse(readFileSync(join(to, MANIFEST), 'utf8')) } catch { return null } })()
  const profiles = (root) => {
    try { return readdirSync(join(root, 'profiles'), { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort() } catch { return [] }
  }
  return {
    from,
    to,
    old: existsSync(from),
    made: existsSync(join(to, MANIFEST)),
    manifest,
    old_profiles: profiles(from),
    new_profiles: profiles(to),
  }
}

/**
 * Copies the DSH state HaxJobs needs from its shared home into its own. Refuses if the destination already exists,
 * so a later start never overwrites what the app has written since. Returns the manifest that was written.
 */
export function takeDshHome({
  home = homedir(), from = sharedDshHome({ home }), to = ownDshHome({ home }), appHomes, now = new Date(),
} = {}) {
  if (resolve(from) === resolve(to)) throw new Error(`dsh-home: the old home and the new home are the same folder (${to})`)
  if (!existsSync(from)) throw new Error(`dsh-home: there is no DSH home at ${from}`)
  if (existsSync(to)) throw new Error(`dsh-home: ${to} already exists, so it is left alone`)
  const part = `${to}.part-${process.pid}`
  rmSync(part, { recursive: true, force: true })
  mkdirSync(part, { recursive: true, mode: 0o700 })
  try {
    const profiles = PROFILES.filter((name) => copyProfile({ from, to: part, final: to, name }))
    if (!profiles.length) throw new Error(`dsh-home: there is no HaxJobs profile in ${from}`)
    const credentials = copyPrivateFile(join(from, '.credentials.yaml'), join(part, '.credentials.yaml'))
    const env = copyPrivateFile(join(from, '.env'), join(part, '.env'))
    const attachments = copyTree(join(from, 'attachments'), join(part, 'attachments'))
    const sessions = copySessions({ from, to: part, home, appHomes })
    const storages = copyStorages({ from, to: part })
    const manifest = {
      schema: 'haxjobs.dsh-home/1',
      from,
      to,
      copied_at: now.toISOString(),
      profiles,
      credentials,
      env,
      attachments,
      sessions,
      storages,
    }
    writeFileSync(join(part, MANIFEST), `${JSON.stringify(manifest, null, 2)}\n`, { mode: 0o600 })
    renameSync(part, to)
    return manifest
  } catch (error) {
    rmSync(part, { recursive: true, force: true })
    throw error
  }
}

function printStatus({ home = homedir(), env = process.env, log = console.log } = {}) {
  const s = statusOfDshHome({ home, to: haxjobsDshHome({ env, home }) })
  log(`Shared DSH home: ${s.from}`)
  log(`HaxJobs' DSH home: ${s.to}`)
  log(`Old profiles: ${s.old_profiles.join(', ') || 'none'}`)
  log(`New profiles: ${s.new_profiles.join(', ') || 'none'}`)
  if (s.made) log(`Copied ${s.manifest?.copied_at ?? 'at an unknown time'}; the old home was left as it was.`)
  else log('Not copied yet.')
}

const isMain = process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) {
  const command = process.argv[2] ?? 'status'
  try {
    if (command === 'status') printStatus()
    else if (command === 'take') {
      const result = takeDshHome()
      console.log(`Copied the HaxJobs DSH profiles and state to ${result.to}.`)
      console.log(`Profiles: ${result.profiles.join(', ')}; chats: ${result.sessions.length} workspace folders; old home left at ${result.from}.`)
    } else {
      console.error('dsh-home: use status or take')
      process.exitCode = 1
    }
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}

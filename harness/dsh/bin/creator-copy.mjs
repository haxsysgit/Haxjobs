#!/usr/bin/env node
// creator-copy.mjs: a numbered copy of Hax in its own folder and its own process (Plan 053b slice 5).
//
//   node harness/dsh/bin/creator-copy.mjs make [--number N] [--code <folder>]
//   node harness/dsh/bin/creator-copy.mjs start [--number N]
//   node harness/dsh/bin/creator-copy.mjs remove [--number N]
//
// A copy lives under <runtime>/creator/<number>, never under app/<number>. It holds the app's code, a private copy of
// the open person's folder and chats under its own home, the live app home's created guides, and its own DSH home,
// profile and port. It strips mail, secrets, credentials, approvals, permissions, sending settings, watching, old
// person-folder skill copies and other people. Its profile loads the real HaxJobs and Hax bundles, started through
// serve.mjs like live-copy.mjs, with both browser rows and site_fill switched off, watchSchedule off, a read-only
// sandbox and no shell. The copy's tool gate refuses mail, browser, sending and every write; writeInCopy in
// creator-scope.mjs is the guarded write path for allowed changes.
//
// runInProfile in contract/run.mjs cannot start the full HaxJobs app: it builds a headless @haxsys/dsh-hax profile with
// @deepseek-ai/dsh-headless, writes the HaxJobs DSH home, and runs one brief through DSH's coding-agent headless mode.
// That is not the HaxJobs window, preset or bundle. This module therefore starts the real full app through serve.mjs.
import { spawn } from 'node:child_process'
import { chmodSync, copyFileSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, readlinkSync, realpathSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { shouldSnapshotCopy } from '../../../hj/lib/data/snapshot.mjs'
import { initRepo } from '../../../hj/lib/git.mjs'
import { openPerson, readSettings } from '../../../hj/lib/home.mjs'
import { loadPerson } from '../../../hj/lib/person.mjs'
import { createdSkillDirs } from '../../../hj/lib/skill-install.mjs'
import { rolloverNotesFile } from '../haxjobs/hj-data/rollover.mjs'
import { dshFolderName } from './chat-store.mjs'
import { runtimeHome } from './dsh-app.mjs'
import { moveChat } from './live-copy.mjs'
import { linkProfile } from './profile-links.mjs'
import { linkWorkspacePackages } from './package-links.mjs'
import { currentNumber } from './release.mjs'
import {
  COPY_MARKER, COPY_SCHEMA, NEVER_CLASS_IDS, SCOPE_SCHEMA, CreatorRefusal, classifyCopyRelative,
  readCopyMarker, rulesFor,
} from './creator-scope.mjs'

export { COPY_MARKER, COPY_SCHEMA }
export const HERE = dirname(fileURLToPath(import.meta.url))
export const CODE = resolve(HERE, '..', '..', '..')
export const LIVE_PROFILE = 'Haxjobs'
export const PROFILE_PREFIX = 'HaxjobsCreator'
export const PORT_BASE = 3300
export const RESERVED_PORTS = Object.freeze([3181, 3182, 3184, 3186])
export const CODE_PARTS = Object.freeze(['harness', 'hj', 'campaign/bin', 'skills'])
export const CODE_PACKAGES = Object.freeze(['hj/node_modules'])

const posix = (p) => String(p).split(sep).join('/')
const inside = (parent, child) => {
  const rel = relative(resolve(parent), resolve(child))
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel))
}
const stamp = (date) => (date instanceof Date ? date : new Date(date)).toISOString()
const profileFor = (number) => `${PROFILE_PREFIX}${number}`

/**
 * The paths that are stripped from the private person copy. Mail, secrets and env files never go in from snapshot
 * rules; old person-folder skill copies are left out too, because created guides now live in the app home.
 */
const STRIP_AT = Object.freeze([
  'campaign/mail', 'campaign/secrets', 'secrets', 'campaign/watch',
  'campaign/actions/approvals.jsonl', 'campaign/actions/signin-rules.json', 'campaign/actions/credential-prompts.jsonl',
  'campaign/permissions.json', 'campaign/settings.json', 'campaign/network/network.json',
  '.agents/skills', '.claude/skills',
])
const NEVER_NAMES = new Set(['.env', '.secrets.env', 'secrets.env', 'credentials.json', 'gmail-client.json', 'redact.local.txt'])
const NEVER_PREFIX = [/^\.env\./, /^gmail-token-/, /^credentials\./]
const NEVER_SUFFIX = /\.(?:pem|key|p12|pfx)$/i
export const STRIPPED = Object.freeze([...STRIP_AT, 'credential files', 'other people', 'browser rows', 'watch schedule'])

/** Whether a person-relative path is left out of the private copy. */
export function shouldStripCopy(rel) {
  const path = posix(rel).replace(/^\.?\//, '')
  if (!path) return true
  if (!shouldSnapshotCopy(path)) return true
  const parts = path.split('/').filter(Boolean)
  if (parts.some((part) => NEVER_NAMES.has(part) || NEVER_PREFIX.some((re) => re.test(part)) || NEVER_SUFFIX.test(part))) return true
  return STRIP_AT.some((at) => path === at || path.startsWith(`${at}/`))
}

/** Writes a copy of the app's code into `to`, without a version manifest so it counts as working code. */
export function copyCode({ from, to }) {
  const src = resolve(from)
  const dest = resolve(to)
  if (!existsSync(join(src, 'harness', 'dsh', 'bin', 'serve.mjs'))) throw new Error(`creator-copy: there is no HaxJobs code in ${src}`)
  mkdirSync(dest, { recursive: true, mode: 0o700 })
  for (const part of CODE_PARTS) {
    const at = join(src, part)
    if (!existsSync(at)) continue
    copyTreeWritable(at, join(dest, part), {
      filter: (source) => {
        const rel = posix(relative(src, source))
        return !/(^|\/)(?:\.git|node_modules)(\/|$)/.test(rel)
      },
    })
  }
  for (const pkg of CODE_PACKAGES) {
    const at = join(src, pkg)
    if (!existsSync(at)) continue
    let real = at
    try { real = realpathSync(at) } catch { /* copy what is there */ }
    copyTreeWritable(real, join(dest, pkg))
  }
  linkWorkspacePackages({ root: dest })
  unlockTree(dest)
  return dest
}

/** Gives the owner back write access to a copied tree, without following symlinks. */
export function unlockTree(dir) {
  const walk = (path) => {
    let st
    try { st = lstatSync(path) } catch { return }
    if (st.isSymbolicLink()) return
    if (st.isDirectory()) {
      try { chmodSync(path, (st.mode & 0o777) | 0o700) } catch { /* best effort */ }
      for (const ent of readdirSync(path)) walk(join(path, ent))
    } else if (st.isFile()) {
      try { chmodSync(path, (st.mode & 0o777) | 0o200) } catch { /* best effort */ }
    }
  }
  walk(dir)
}

/**
 * Copies a tree while making every folder writable as it is made, so a read-only source (a numbered version is
 * locked) arrives as a working code copy. Symlinks are copied as links; nothing is followed out of the source.
 */
export function copyTreeWritable(from, to, { filter = null } = {}) {
  const st = lstatSync(from)
  if (filter && !filter(from)) return
  if (st.isSymbolicLink()) {
    mkdirSync(dirname(to), { recursive: true, mode: 0o700 })
    symlinkSync(readlinkSync(from), to)
    return
  }
  if (st.isDirectory()) {
    mkdirSync(to, { recursive: true, mode: 0o700 })
    chmodSync(to, 0o700)
    for (const name of readdirSync(from)) copyTreeWritable(join(from, name), join(to, name), { filter })
    try { chmodSync(to, (st.mode & 0o777) | 0o700) } catch { /* best effort */ }
    return
  }
  if (st.isFile()) {
    mkdirSync(dirname(to), { recursive: true, mode: 0o700 })
    copyFileSync(from, to)
    chmodSync(to, (st.mode & 0o777) | 0o200)
  }
}

/** Locks the never code files read-only in the copy, as a second wall behind the write path. Candidate files stay writable. */
export function lockNeverCode({ copyDir, rules = rulesFor(), marker = null }) {
  const full = resolve(copyDir)
  const m = marker ?? readCopyMarker(full)
  const code = join(full, 'code')
  if (!existsSync(code)) return { locked: 0 }
  let locked = 0
  const walk = (at) => {
    for (const ent of readdirSync(at, { withFileTypes: true })) {
      const path = join(at, ent.name)
      if (ent.isDirectory()) { walk(path); continue }
      if (!ent.isFile()) continue
      const rel = posix(relative(full, path))
      const where = classifyCopyRelative(rel, { copyDir: full, marker: m, rules })
      if (where.kind === 'never') {
        try { chmodSync(path, statSync(path).mode & ~0o222) } catch { /* best effort */ }
        locked += 1
      } else if (where.writable) {
        try { chmodSync(path, statSync(path).mode | 0o200) } catch { /* best effort */ }
      }
    }
  }
  walk(code)
  return { locked }
}

function copyPerson({ from, to }) {
  copyTreeWritable(from, to, {
    filter: (source) => {
      const rel = posix(relative(from, source))
      if (!rel) return true
      if (shouldStripCopy(rel)) return false
      const st = lstatSync(source)
      if (st.isSymbolicLink()) throw new CreatorRefusal(`creator-copy: the person folder holds a symlink (${rel}), so it is not copied`, { code: 'escape', target: source })
      return true
    },
  })
  try { chmodSync(to, 0o700) } catch { /* best effort */ }
  // Make sure nothing stripped slipped through a filter edge.
  for (const at of ['campaign/mail', 'campaign/secrets', 'secrets', 'campaign/watch', 'campaign/actions/approvals.jsonl', 'campaign/actions/signin-rules.json', 'campaign/actions/credential-prompts.jsonl', 'campaign/permissions.json', 'campaign/settings.json', 'campaign/network/network.json']) {
    rmSync(join(to, at), { recursive: true, force: true })
  }
  rmSync(join(to, 'snapshot.json'), { force: true })
}

/** Copies the live app home's created guides into the copy's home; shipped skills are installed by the copy's own code. */
function copyCreatedGuides({ from, to }) {
  const sourceRoot = join(from, '.agents', 'skills')
  let st = null
  try { st = lstatSync(sourceRoot) } catch { st = null }
  if (!st || st.isSymbolicLink() || !st.isDirectory()) return 0
  const guides = createdSkillDirs(from)
  if (!guides.length) return 0
  const targetRoot = join(to, '.agents', 'skills')
  mkdirSync(targetRoot, { recursive: true, mode: 0o700 })
  for (const guide of guides) {
    const dest = join(targetRoot, guide.name)
    copyTreeWritable(guide.dir, dest, {
      filter: (source) => {
        if (lstatSync(source).isSymbolicLink()) {
          throw new CreatorRefusal(`creator-copy: the app-home guide holds a symlink (${posix(relative(from, source))}), so it is not copied`, { code: 'escape', target: source })
        }
        return true
      },
    })
  }
  return guides.length
}

function copyChats({ from, to, live, copy }) {
  const store = join(to, dshFolderName(copy))
  mkdirSync(store, { recursive: true, mode: 0o700 })
  const chats = join(from, dshFolderName(live))
  let n = 0
  if (existsSync(chats)) {
    for (const chat of readdirSync(chats, { withFileTypes: true })) {
      if (!chat.isDirectory()) continue
      copyTreeWritable(join(chats, chat.name), join(store, chat.name), { filter: (p) => !p.endsWith('session.lock') })
      for (const name of readdirSync(join(store, chat.name), { recursive: true })) {
        const file = join(store, chat.name, name)
        if (/\.jsonl(\.zstd)?$/.test(name) && statSync(file).isFile()) moveChat(file, live, copy)
      }
      n += 1
    }
  }
  // The note chat-store.mjs looks for: nothing is to be fetched from DSH's shared store.
  writeFileSync(join(to, '.brought.json'), `${JSON.stringify({ from: chats, copied: n, at: new Date().toISOString() })}\n`, { mode: 0o600 })
  return n
}

/** Makes the copy's own profile in its own DSH home, from the live profile's settings, and links it to the copy's code. */
export function writeCopyProfile({ copyDir, profile, liveProfile = null, now = new Date() }) {
  const part = resolve(copyDir)
  const target = join(part, 'dsh-home', 'profiles', profile)
  const code = join(part, 'code')
  mkdirSync(target, { recursive: true, mode: 0o700 })
  let pkg = null
  let patch = null
  let cordis = null
  for (const source of [liveProfile, join(CODE, 'harness', 'dsh', 'haxjobs', 'profile')]) {
    if (!source) continue
    if (!pkg && existsSync(join(source, 'package.json'))) pkg = JSON.parse(readFileSync(join(source, 'package.json'), 'utf8'))
    if (!patch && existsSync(join(source, 'cordis.patch.yml'))) patch = readFileSync(join(source, 'cordis.patch.yml'), 'utf8')
    if (!cordis && existsSync(join(source, 'cordis.yml'))) cordis = readFileSync(join(source, 'cordis.yml'), 'utf8')
  }
  const bundles = pkg?.dsh?.profile?.bundles?.includes('@haxsys/dsh-haxjobs') && pkg?.dsh?.profile?.bundles?.includes('@haxsys/dsh-hax')
    ? pkg.dsh.profile.bundles
    : ['@deepseek-ai/dsh-base', '@haxsys/dsh-haxjobs-web', '@haxsys/dsh-hax', '@haxsys/dsh-haxjobs']
  const made = {
    ...(pkg ?? {}),
    name: `dsh-profile-${profile}`,
    private: true,
    dependencies: {},
    dsh: { ...(pkg?.dsh ?? {}), profile: { ...(pkg?.dsh?.profile ?? {}), bundles } },
  }
  writeFileSync(join(target, 'package.json'), `${JSON.stringify(made, null, 2)}\n`, { mode: 0o600 })
  const text = (patch ?? '[]\n').replaceAll(liveProfile ?? '\u0000', target)
  writeFileSync(join(target, 'cordis.patch.yml'), text, { mode: 0o600 })
  if (cordis !== null) writeFileSync(join(target, 'cordis.yml'), cordis, { mode: 0o600 })
  // The links point at the copy's own code, never the version or checkout it came from.
  linkProfile({ profile: target, code })
  return { profile: target, bundles }
}

/** The copy's own DSH patch: no browser, no site_fill, no watch, a read-only sandbox, no shell, and the copy gate. */
export function copyPatch({ number }) {
  const guard = pathToFileURL(join(HERE, 'creator-guard.mjs')).href
  const label = pathToFileURL(join(HERE, 'copy-label.mjs')).href
  return `# Written by creator-copy.mjs for copy ${number}. The copy has no browser, no mail, no sending and no watch.
- id: mcp-browser
  name: '@deepseek-ai/dsh-mcp-client'
  disabled: true
- id: mcp-browser-owner
  name: '@deepseek-ai/dsh-mcp-client'
  disabled: true
- id: hj-sites
  disabled: true
- id: permission
  name: '@deepseek-ai/dsh-permission-presets'
  config:
    presets:
      campaign:
        name: HaxJobs copy
        description: A private copy for Hax to change and test. It can read and talk; it cannot change files or leave the computer.
        sandbox: read-only
        approval: ask
      read-only:
        name: Read only
        description: Hax can read and talk, and cannot change any file.
        sandbox: read-only
        approval: ask
      danger-full-access:
        name: Full access
        description: Not used by a creator copy.
        sandbox: read-only
        approval: ask
    defaultPreset: read-only
- id: hax-label
  config:
    label: ${JSON.stringify(`Copy ${number}`)}
- id: hj-data
  config:
    root: !!js "process.env.HAXJOBS_WORKSPACE"
    code: !!js "process.env.HJ_CODE"
    workspace: !!js "process.env.HAXJOBS_WORKSPACE"
    agentPreset: hax
    permissionPreset: read-only
    title: Today
    watchSchedule: false
- id: hj-shell
  config:
    callKey: null
    appName: HaxJobs
    workspace: !!js "process.env.HAXJOBS_WORKSPACE"
- insert:
    - id: copy-label
      name: ${JSON.stringify(label)}
      config:
        says: ${JSON.stringify(`Private copy ${number}, for Hax to change and test. Nothing here changes your search`)}
    - id: creator-guard
      name: ${JSON.stringify(guard)}
      config:
        workspace: !!js "process.env.HAXJOBS_WORKSPACE"
`
}

/** The code folder the runtime's version in use points to, or null. */
export function versionInUse({ runtime, env = process.env, home = homedir() } = {}) {
  const rt = resolve(runtime)
  let number = null
  try { number = currentNumber({ env: { ...env, HAXJOBS_RUNTIME: rt }, home }) } catch { number = null }
  if (number) {
    const at = join(rt, 'app', String(number))
    if (existsSync(join(at, 'harness', 'dsh', 'bin', 'serve.mjs'))) return { code: at, how: 'version', number }
  }
  const link = join(rt, 'app', 'current')
  try {
    const target = resolve(join(rt, 'app'), readlinkSync(link))
    if (existsSync(join(target, 'harness', 'dsh', 'bin', 'serve.mjs'))) return { code: target, how: 'version', number: Number(basename(target)) || null }
  } catch { /* no current version */ }
  return null
}

function validatePort(port, { runtime = null, except = null } = {}) {
  const n = Number(port)
  if (!Number.isInteger(n) || n < 1024 || n > 65535) throw new Error(`creator-copy: ${port} is not a usable port`)
  if (RESERVED_PORTS.includes(n)) throw new Error(`creator-copy: port ${n} belongs to the app itself or the rehearsal copy`)
  if (runtime) {
    const root = join(resolve(runtime), 'creator')
    let names = []
    try { names = readdirSync(root, { withFileTypes: true }).filter((e) => /^[1-9]\d*$/.test(e.name)).map((e) => e.name) } catch { names = [] }
    for (const name of names) {
      if (except !== null && Number(name) === Number(except)) continue
      try {
        const m = JSON.parse(readFileSync(join(root, name, COPY_MARKER), 'utf8'))
        if (Number(m.port) === n) throw new Error(`creator-copy: port ${n} already belongs to copy ${name}`)
      } catch (error) { if (/already belongs/.test(error.message)) throw error }
    }
  }
  return n
}

function otherCopyNumbers(runtime) {
  try {
    return readdirSync(join(resolve(runtime), 'creator'), { withFileTypes: true })
      .filter((e) => /^[1-9]\d*$/.test(e.name) && (e.isDirectory() || e.isSymbolicLink()))
      .map((e) => Number(e.name))
  } catch { return [] }
}

/**
 * Makes a numbered copy: code from the version in use or the working tree, the open person's folder and chats in a
 * private home, its own DSH home, profile and port. Refuses to overwrite an existing copy and never writes under app/.
 */
export function makeCreatorCopy({ home = homedir(), env = process.env, runtime = null, appHome = null, liveDshHome = null, code = null, number = null, port = null, now = new Date() } = {}) {
  const rt = runtime ? resolve(runtime) : runtimeHome({ env, home })
  const liveHome = appHome ? resolve(appHome) : (env.HAXJOBS_HOME?.trim() ? resolve(env.HAXJOBS_HOME) : join(home, '.haxjobs'))
  const dshHome = liveDshHome ? resolve(liveDshHome) : (env.HAXJOBS_DSH_HOME?.trim() ? resolve(env.HAXJOBS_DSH_HOME) : join(rt, 'dsh-home'))
  if (!existsSync(join(liveHome, 'haxjobs.json'))) throw new Error(`creator-copy: nobody is set up in ${liveHome}`)
  const open = openPerson(liveHome)
  if (!open || !existsSync(join(open.dir, 'hax.person.json'))) throw new Error(`creator-copy: nobody is set up in ${liveHome}`)
  const loaded = loadPerson(open.dir)
  if (loaded.person.id !== open.id) throw new Error(`creator-copy: the open person ${open.id} does not match ${join(open.dir, 'hax.person.json')}`)
  const settings = readSettings(liveHome)
  if (!settings) throw new Error(`creator-copy: ${liveHome} has no settings`)

  const from = code ? { code: resolve(code), how: 'chosen', number: null } : (versionInUse({ runtime: rt, env, home }) ?? { code: CODE, how: 'working-tree', number: null })
  if (!existsSync(join(from.code, 'harness', 'dsh', 'bin', 'serve.mjs'))) throw new Error(`creator-copy: there is no HaxJobs code in ${from.code}`)

  const creatorRoot = join(rt, 'creator')
  const existing = otherCopyNumbers(rt)
  const n = number === null || number === undefined ? Math.max(0, ...existing) + 1 : Number(number)
  if (!Number.isInteger(n) || n <= 0) throw new Error(`creator-copy: copy number must be a whole number above 0, got ${JSON.stringify(number)}`)
  const dir = join(creatorRoot, String(n))
  if (existsSync(dir) || lstatExists(dir)) throw new Error(`creator-copy: copy ${n} already exists at ${dir}; refusing to overwrite it`)
  if (inside(join(rt, 'app'), dir)) throw new Error(`creator-copy: copies never go under app/ (${dir})`)
  const portNumber = validatePort(port === null || port === undefined ? PORT_BASE + n : port, { runtime: rt, except: n })
  const profile = profileFor(n)
  const part = join(creatorRoot, `.making-${n}-${process.pid}-${Date.now()}`)
  mkdirSync(creatorRoot, { recursive: true, mode: 0o700 })
  rmSync(part, { recursive: true, force: true })
  mkdirSync(part, { recursive: true, mode: 0o700 })
  chmodSync(part, 0o700)
  try {
    const codeDir = copyCode({ from: from.code, to: join(part, 'code') })
    const copyHome = join(part, 'home')
    // Paths written into the copy (chats, rollover notes, profile) name the copy's final folder, not the part it is
    // built in, so they still point at the right place after the part is moved into place.
    const finalPerson = join(dir, 'home', 'people', open.id)
    mkdirSync(join(copyHome, 'people'), { recursive: true, mode: 0o700 })
    const person = join(copyHome, 'people', open.id)
    copyPerson({ from: open.dir, to: person })
    copyCreatedGuides({ from: liveHome, to: copyHome })
    const sessions = join(copyHome, 'sessions', open.id)
    const chats = copyChats({ from: join(liveHome, 'sessions', open.id), to: sessions, live: open.dir, copy: finalPerson })
    mkdirSync(join(copyHome, 'sessions'), { recursive: true, mode: 0o700 })
    const only = settings.people.filter((p) => p.id === open.id)
    writeFileSync(join(copyHome, 'haxjobs.json'), `${JSON.stringify({ ...settings, people: only, open: open.id }, null, 2)}\n`, { mode: 0o600 })
    initRepo(person, { subject: 'A private copy for Hax to change and test', home: copyHome })
    // Bring Hax's rollover note for this workspace into the copy's own home, so the copy knows its current chat.
    const notesFrom = rolloverNotesFile(open.dir, home)
    if (existsSync(notesFrom)) {
      const notesTo = rolloverNotesFile(finalPerson, join(part, 'os-home'))
      mkdirSync(dirname(notesTo), { recursive: true, mode: 0o700 })
      writeFileSync(notesTo, readFileSync(notesFrom, 'utf8').replaceAll(open.dir, finalPerson), { mode: 0o600 })
    }
    mkdirSync(join(part, 'os-home'), { recursive: true, mode: 0o700 })
    const marker = {
      schema: COPY_SCHEMA,
      scope: SCOPE_SCHEMA,
      number: n,
      person: open.id,
      code: 'code',
      home: 'home',
      dsh_home: 'dsh-home',
      os_home: 'os-home',
      profile,
      port: portNumber,
      channels: { browser: false, mail: false, sending: false, watching: false },
      code_from: { how: from.how, source: from.code },
      created_at: stamp(now),
      stripped: STRIPPED,
      never_classes: NEVER_CLASS_IDS,
    }
    writeFileSync(join(part, COPY_MARKER), `${JSON.stringify(marker, null, 2)}\n`, { mode: 0o600 })
    if (existsSync(dir) || lstatExists(dir)) throw new Error(`creator-copy: copy ${n} appeared at ${dir} while it was being made; refusing to overwrite it`)
    renameSync(part, dir)
    try {
      // The profile is made after the move, so its links and dependency paths name the copy's final folder.
      const liveProfile = join(dshHome, 'profiles', LIVE_PROFILE)
      writeCopyProfile({ copyDir: dir, profile, liveProfile: existsSync(join(liveProfile, 'package.json')) ? liveProfile : null })
      writeFileSync(join(dir, 'copy.patch.yml'), copyPatch({ number: n }), { mode: 0o644 })
      lockNeverCode({ copyDir: dir, rules: rulesFor(), marker })
      try { chmodSync(join(dir, 'copy.patch.yml'), 0o444) } catch { /* best effort */ }
    } catch (error) {
      try { unlockTree(dir) } catch { /* best effort */ }
      rmSync(dir, { recursive: true, force: true })
      throw error
    }
    return {
      dir, number: n, person: open.id, profile, port: portNumber, code: join(dir, 'code'),
      home: join(dir, 'home'), dshHome: join(dir, 'dsh-home'), osHome: join(dir, 'os-home'),
      codeFrom: from, chats, dirs: { code: 'code', home: 'home', dshHome: 'dsh-home' },
    }
  } catch (error) {
    try { unlockTree(part) } catch { /* best effort */ }
    rmSync(part, { recursive: true, force: true })
    throw error
  }
}

function lstatExists(path) {
  try { lstatSync(path); return true } catch { return false }
}

/** The plan to start a copy through serve.mjs: its own code, profile, home, DSH home and port. Writes only inside the copy. */
export function startPlan({ copyDir = null, number = null, home = homedir(), env = process.env, runtime = null } = {}) {
  const rt = runtime ? resolve(runtime) : runtimeHome({ env, home })
  const dir = copyDir ? resolve(copyDir) : join(rt, 'creator', String(number ?? 1))
  if (!existsSync(dir)) throw new Error(`creator-copy: there is no copy at ${dir}`)
  const marker = readCopyMarker(dir)
  if (marker.number !== Number(basename(dir))) throw new Error(`creator-copy: ${dir} says it is copy ${marker.number}, which does not match its folder`)
  const port = validatePort(marker.port, { runtime: rt, except: marker.number })
  const codeDir = join(dir, 'code')
  if (!existsSync(join(codeDir, 'harness', 'dsh', 'bin', 'serve.mjs'))) throw new Error(`creator-copy: copy ${marker.number} has no code in ${codeDir}`)
  const profile = marker.profile
  const profileDir = join(dir, 'dsh-home', 'profiles', profile)
  if (!existsSync(join(profileDir, 'package.json'))) throw new Error(`creator-copy: copy ${marker.number} has no profile ${profile}`)
  const osHome = join(dir, 'os-home')
  for (const at of [join(dir, 'home'), join(dir, 'dsh-home'), join(osHome, '.config'), join(osHome, '.cache'), join(osHome, '.local', 'share'), join(osHome, '.local', 'state')]) mkdirSync(at, { recursive: true, mode: 0o700 })
  const patch = join(dir, 'copy.patch.yml')
  try { chmodSync(patch, 0o644) } catch { /* best effort */ }
  writeFileSync(patch, copyPatch({ number: marker.number }), { mode: 0o644 })
  const clean = Object.fromEntries(Object.entries(env).filter(([k]) => !/^(HJ_|HAXJOBS_(?!RUNTIME)|DSH_)/.test(k)))
  const workspace = join(dir, 'home', 'people', marker.person)
  const outEnv = {
    ...clean,
    HOME: osHome,
    XDG_CONFIG_HOME: join(osHome, '.config'),
    XDG_CACHE_HOME: join(osHome, '.cache'),
    XDG_DATA_HOME: join(osHome, '.local', 'share'),
    XDG_STATE_HOME: join(osHome, '.local', 'state'),
    HAXJOBS_RUNTIME: rt,
    HAXJOBS_HOME: join(dir, 'home'),
    HAXJOBS_DSH_HOME: join(dir, 'dsh-home'),
    DSH_HOME: join(dir, 'dsh-home'),
    HAXJOBS_CREATOR_COPY: dir,
    HJ_CODE: codeDir,
    HJ_NO_SHELL: '1',
    HAXJOBS_SESSIONS: join(dir, 'home', 'sessions', marker.person),
    HAXJOBS_WORKSPACE: workspace,
    HJ_WORKSPACE: workspace,
  }
  return {
    args: [join(codeDir, 'harness', 'dsh', 'bin', 'serve.mjs'), '--profile', profile, '--patch', patch, '--no-open', '--host', '127.0.0.1', '--port', String(port)],
    env: outEnv,
    cwd: codeDir,
    copyDir: dir,
    codeDir,
    profile,
    port,
    person: marker.person,
    home: join(dir, 'home'),
    dshHome: join(dir, 'dsh-home'),
    osHome,
    workspace,
    patch,
    marker,
  }
}

/** Starts a copy in its own process. It writes only its own running note inside the copy. */
export function startCopy({ copyDir = null, number = null, home = homedir(), env = process.env, runtime = null, detached = false, stdio = 'inherit' } = {}) {
  const plan = startPlan({ copyDir, number, home, env, runtime })
  const child = spawn(process.execPath, plan.args, { cwd: plan.cwd, env: plan.env, stdio, detached })
  const running = join(plan.copyDir, 'running.json')
  try { writeFileSync(running, `${JSON.stringify({ pid: child.pid, port: plan.port, started_at: new Date().toISOString() }, null, 2)}\n`, { mode: 0o600 }) } catch { /* the copy still starts */ }
  const clear = () => {
    try {
      const now = JSON.parse(readFileSync(running, 'utf8'))
      if (now.pid === child.pid) rmSync(running, { force: true })
    } catch { /* already gone */ }
  }
  child.on('exit', clear)
  child.on('error', clear)
  return { child, plan, running }
}

function pidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false
  try { process.kill(pid, 0); return true } catch { return false }
}

/** Deletes one copy, and only a folder this command made. Refuses while its process is still running. */
export function removeCopy({ copyDir = null, number = null, home = homedir(), env = process.env, runtime = null } = {}) {
  const rt = runtime ? resolve(runtime) : runtimeHome({ env, home })
  const creatorRoot = join(rt, 'creator')
  const dir = copyDir ? resolve(copyDir) : join(creatorRoot, String(number))
  if (!inside(creatorRoot, dir) || resolve(dir) === resolve(creatorRoot)) throw new Error(`creator-copy: ${dir} is not a copy folder under ${creatorRoot}`)
  if (!existsSync(dir)) return false
  const st = lstatSync(dir)
  if (st.isSymbolicLink() || !st.isDirectory()) throw new Error(`creator-copy: ${dir} is not a plain copy folder, so it is left alone`)
  const marker = readCopyMarker(dir)
  if (marker.number !== Number(basename(dir))) throw new Error(`creator-copy: ${dir} says it is copy ${marker.number}, which does not match its folder`)
  const running = join(dir, 'running.json')
  if (existsSync(running)) {
    let pid = null
    try { pid = JSON.parse(readFileSync(running, 'utf8')).pid } catch { pid = null }
    if (pidAlive(pid)) throw new Error(`creator-copy: copy ${marker.number} is still running (pid ${pid}); stop it before removing it`)
  }
  unlockTree(dir)
  rmSync(dir, { recursive: true, force: true })
  return true
}

/** Lists the copies under a runtime, oldest number first. */
export function listCopies({ runtime = null, env = process.env, home = homedir() } = {}) {
  const rt = runtime ? resolve(runtime) : runtimeHome({ env, home })
  return otherCopyNumbers(rt).sort((a, b) => a - b).flatMap((n) => {
    try {
      const m = readCopyMarker(join(rt, 'creator', String(n)))
      return [{ number: m.number, dir: join(rt, 'creator', String(n)), person: m.person, profile: m.profile, port: m.port }]
    } catch { return [] }
  })
}

async function main([command = 'list', ...rest]) {
  const flag = (name) => { const i = rest.indexOf(name); return i < 0 ? undefined : rest[i + 1] }
  if (command === 'make') {
    const r = makeCreatorCopy({ number: flag('--number'), code: flag('--code'), port: flag('--port') })
    return console.log(`Copy ${r.number} is in ${r.dir} on port ${r.port}, with the ${r.person} folder and ${r.chats} chats. Start it with: node harness/dsh/bin/creator-copy.mjs start --number ${r.number}`)
  }
  if (command === 'list') {
    const all = listCopies()
    if (!all.length) return console.log('There is no creator copy yet.')
    for (const c of all) console.log(`${c.number}  port ${c.port}  ${c.person}  ${c.profile}  ${c.dir}`)
    return
  }
  if (command === 'remove') {
    const number = flag('--number')
    if (!number) throw new Error('creator-copy: say which copy: --number <n>')
    return console.log(removeCopy({ number }) ? `Copy ${number} is deleted.` : `There is no copy ${number}.`)
  }
  if (command !== 'start') throw new Error('creator-copy: use make, start, list or remove')
  const number = flag('--number')
  const { child, plan } = startCopy({ number: number ? Number(number) : undefined, stdio: 'inherit' })
  for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => child.kill(sig))
  child.on('exit', (code, signal) => process.exit(code ?? (signal ? 1 : 0)))
}

if (process.argv[1] && existsSync(process.argv[1]) && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { await main(process.argv.slice(2)) } catch (error) { console.error(error.message); process.exit(1) }
}

#!/usr/bin/env node
// dsh-app.mjs: which DSH HaxJobs runs on (Plan 054 slice 1). HaxJobs keeps its own copy of the DSH version it was proven on, so an
// update of the DSH desktop app cannot change the app the person uses.
//
//   node harness/dsh/bin/dsh-app.mjs           what is used now, and whether the desktop app has moved on
//   node harness/dsh/bin/dsh-app.mjs take      copy the DSH on this computer into HaxJobs' own folder
//   node harness/dsh/bin/dsh-app.mjs check     read every file of the copy again and compare
//   node harness/dsh/bin/dsh-app.mjs path      print the folder and nothing else
//
// The copies are in ~/.local/share/haxjobs/dsh/<dsh version>_<desktop version> (HAXJOBS_RUNTIME changes the first part). A copy is
// locked against edits and carries a list of its files. It holds no person's data. Nothing under /opt is changed and nothing
// is downloaded. Run it with plain Node: Electron's own file functions see app.asar as a folder and would not copy it whole.
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  chmodSync, constants, copyFileSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, readlinkSync,
  renameSync, rmSync, statfsSync, symlinkSync, writeFileSync, realpathSync,
} from 'node:fs'
import { homedir } from 'node:os'
import { dirname, isAbsolute, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
export const INSTALLED = '/opt/DSH NEXT'
export const PROVEN_FILE = resolve(HERE, '..', 'proven-dsh.json')
export const MANIFEST = 'haxjobs-copy.json'
const PROGRAM = 'dsh-desktop-next'
const MEND = 'node harness/dsh/bin/dsh-app.mjs take'

const readProven = () => JSON.parse(readFileSync(PROVEN_FILE, 'utf8'))
const label = (v) => `DSH ${v?.dsh ?? 'unknown'} (${v?.app === 'npm' ? 'from npm' : `desktop app ${v?.app ?? 'unknown'}`})`
const same = (a, b) => a?.dsh === b?.dsh && a?.app === b?.app

/** The versions inside a DSH folder, read through its own program because the code is packed in app.asar. */
export function readVersions(folder, { run = spawnSync } = {}) {
  const script = `const fs = require('fs'); const at = ${JSON.stringify(join(folder, 'resources', 'app.asar'))}
const v = (p) => JSON.parse(fs.readFileSync(at + '/' + p, 'utf8')).version
console.log(JSON.stringify({ app: v('package.json'), dsh: v('node_modules/@deepseek-ai/dsh/package.json') }))`
  const r = run(join(folder, PROGRAM), ['-e', script], { env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, encoding: 'utf8' })
  if (r.error || r.status !== 0) throw new Error(`the DSH in ${folder} does not say its version: ${(r.error?.message ?? r.stderr ?? '').trim().slice(0, 300)}`)
  return JSON.parse(r.stdout.trim().split('\n').pop())
}

export function runtimeHome({ env = process.env, home = homedir() } = {}) {
  return env.HAXJOBS_RUNTIME?.trim() ? resolve(env.HAXJOBS_RUNTIME) : join(home, '.local', 'share', 'haxjobs')
}

export function copyPath(versions, opts = {}) {
  const name = `${versions?.dsh}_${versions?.app}`
  // `npm` in place of a desktop version: DSH's own packages, with no desktop app round them (dsh-try.mjs).
  if (!/^[0-9][\w.-]*_(?:[0-9][\w.-]*|npm)$/.test(name)) throw new Error(`dsh-app: "${name}" is not a DSH version`)
  return join(runtimeHome(opts), 'dsh', name)
}

/** Every file and link under `root`, by its path inside it. */
export function walk(root, at = '', manifest = MANIFEST) {
  const out = []
  for (const ent of readdirSync(join(root, at), { withFileTypes: true })) {
    const path = at ? `${at}/${ent.name}` : ent.name
    if (path === manifest) continue
    if (ent.isDirectory()) out.push(...walk(root, path, manifest))
    else out.push(path)
  }
  return out
}

/** Takes write permission away from everything under `dir`, or gives the owner it back. */
export function setLock(dir, locked) {
  const mode = (path) => { const m = lstatSync(path).mode & 0o777; return locked ? m & ~0o222 : m | 0o200 }
  if (!locked) chmodSync(dir, mode(dir) | 0o700)
  for (const ent of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, ent.name)
    if (ent.isDirectory()) setLock(path, locked)
    else if (ent.isFile()) chmodSync(path, mode(path))
  }
  if (locked) chmodSync(dir, mode(dir))
}

export const digest = (path) => createHash('sha256').update(readFileSync(path)).digest('hex')

/** What is wrong with a copy. The quick look, on every start, compares names and sizes; `full` reads every file. */
export function checkCopy(folder, { full = false, name = MANIFEST } = {}) {
  let manifest
  try { manifest = JSON.parse(readFileSync(join(folder, name), 'utf8')) } catch { return { manifest: null, problems: [`${name} is missing or cannot be read`] } }
  const problems = []
  const files = manifest.files ?? {}
  for (const [path, was] of Object.entries(files)) {
    const at = join(folder, path)
    let st
    try { st = lstatSync(at) } catch { problems.push(`${path} is missing`); continue }
    if (was.link !== undefined) { if (!st.isSymbolicLink() || readlinkSync(at) !== was.link) problems.push(`${path} points somewhere else`) }
    else if (!st.isFile() || st.size !== was.size) problems.push(`${path} is not the size it was`)
    else if (full && digest(at) !== was.sha256) problems.push(`${path} has changed`)
  }
  for (const path of walk(folder, '', name)) if (!Object.hasOwn(files, path)) problems.push(`${path} was added`)
  return { manifest, problems }
}

/** Copies the DSH in `from` into HaxJobs' own folder. The copy appears under its name only once it is whole. */
export function takeCopy({ from = INSTALLED, readVersions: read = readVersions, onFile = null, ...opts } = {}) {
  if (!existsSync(join(from, PROGRAM))) throw new Error(`dsh-app: there is no DSH in ${from}`)
  const versions = read(from)
  const folder = copyPath(versions, opts)
  let damaged = false
  if (existsSync(folder)) {
    if (!checkCopy(folder, { full: true }).problems.length) return { folder, versions, already: true, aside: null }
    damaged = true
  }
  const paths = walk(from)
  const bytes = paths.reduce((sum, p) => sum + lstatSync(join(from, p)).size, 0)
  const part = `${folder}.part-${process.pid}`
  mkdirSync(part, { recursive: true })
  try {
    const disk = statfsSync(part)
    const free = disk.bavail * disk.bsize
    if (free < bytes * 1.1) throw new Error(`dsh-app: the copy needs ${Math.ceil(bytes / 1e9)} GB and there is ${Math.floor(free / 1e9)} GB free`)
    const files = {}
    paths.forEach((path, n) => {
      onFile?.(n, path)
      const src = join(from, path)
      const to = join(part, path)
      mkdirSync(dirname(to), { recursive: true })
      const st = lstatSync(src)
      if (st.isSymbolicLink()) {
        const link = readlinkSync(src)
        const inside = relative(from, resolve(dirname(src), link))
        if (isAbsolute(link) || inside.startsWith('..')) throw new Error(`dsh-app: ${path} points outside DSH's folder, so a copy would still depend on it`)
        symlinkSync(link, to)
        files[path] = { link }
        return
      }
      if (!st.isFile()) throw new Error(`dsh-app: ${path} is not an ordinary file`)
      const sha256 = digest(src)
      copyFileSync(src, to, constants.COPYFILE_FICLONE)
      if (digest(to) !== sha256) throw new Error(`dsh-app: ${path} did not copy whole`)
      files[path] = { size: st.size, sha256 }
    })
    if (!same(read(part), versions)) throw new Error('dsh-app: DSH was updated while it was being copied; run it again')
    writeFileSync(join(part, MANIFEST), JSON.stringify({ schema: 'haxjobs.dsh-copy/1', ...versions, from, taken_at: new Date().toISOString(), files }, null, 1) + '\n')
    let aside = null
    if (damaged) {
      // Kept, because a running app may still be using it.
      aside = `${folder}.damaged-${Date.now()}`
      setLock(folder, false)
      renameSync(folder, aside)
    }
    renameSync(part, folder)
    setLock(folder, true)
    return { folder, versions, already: false, aside }
  } catch (error) {
    setLock(part, false)
    rmSync(part, { recursive: true, force: true })
    throw error
  }
}

/** The DSH folder the app starts. It refuses, in words the person can act on, rather than run on something unproven. */
export function dshApp({ env = process.env, home = homedir(), proven = readProven(), installed = INSTALLED, readVersions: read = readVersions } = {}) {
  if (env.DSH_APP?.trim()) {
    const folder = resolve(env.DSH_APP)
    if (!existsSync(join(folder, PROGRAM))) throw new Error(`DSH_APP names ${folder}, and there is no DSH in it`)
    return { folder, from: 'chosen' }
  }
  const folder = copyPath(proven, { env, home })
  if (existsSync(folder)) {
    const { problems } = checkCopy(folder)
    if (!problems.length) return { folder, from: 'copy' }
    const more = problems.length > 3 ? `, and ${problems.length - 3} more` : ''
    throw new Error(`HaxJobs' own copy of DSH is damaged: ${problems.slice(0, 3).join('; ')}${more}. Make it again with: ${MEND}`)
  }
  if (!existsSync(join(installed, PROGRAM))) throw new Error(`there is no DSH on this computer: no copy in ${folder}, and none in ${installed}`)
  const have = read(installed)
  if (same(have, proven)) return { folder: installed, from: 'installed' }
  throw new Error(`the DSH desktop app is now ${label(have)}. HaxJobs was proven on ${label(proven)}, and has no copy of that. It has not started, because the new one is not proven`)
}

/** The same folder for the tools that build against DSH or judge it. They must be able to look at an unproven one, so nothing is refused. */
export function dshFolder({ env = process.env, home = homedir(), proven = readProven(), installed = INSTALLED } = {}) {
  if (env.DSH_APP?.trim()) return resolve(env.DSH_APP)
  const folder = copyPath(proven, { env, home })
  return existsSync(folder) ? folder : installed
}

export function formatStatus(opts = {}) {
  const { proven = readProven(), installed = INSTALLED, readVersions: read = readVersions } = opts
  const app = dshApp(opts)
  const lines = [{
    copy: `HaxJobs runs on its own copy of ${label(proven)}, in ${app.folder}.`,
    installed: `HaxJobs runs on the DSH desktop app itself, ${label(proven)}. An update of that app would stop it. Make its own copy with: ${MEND}`,
    chosen: `HaxJobs runs on the DSH named in DSH_APP, ${app.folder}.`,
  }[app.from]]
  if (app.from === 'copy' && existsSync(join(installed, PROGRAM))) {
    const have = read(installed)
    if (!same(have, proven)) lines.push(`The DSH desktop app is on ${have.dsh} (${have.app}). HaxJobs stays on ${proven.dsh} until the new one is proven.`)
  }
  return lines.join('\n')
}

function main([command = 'status']) {
  if (command === 'status') return console.log(formatStatus())
  if (command === 'path') return console.log(dshApp().folder)
  if (command === 'check') {
    const folder = copyPath(readProven())
    if (!existsSync(folder)) throw new Error(`there is no copy yet. Make it with: ${MEND}`)
    const { manifest, problems } = checkCopy(folder, { full: true })
    if (problems.length) throw new Error(`${problems.join('\n')}\nMake it again with: ${MEND}`)
    return console.log(`All ${Object.keys(manifest.files).length} files are as they were copied.`)
  }
  if (command === 'take') {
    const r = takeCopy()
    if (r.already) return console.log(`There is already a whole copy of ${label(r.versions)} in ${r.folder}.`)
    console.log(`Copied ${label(r.versions)} to ${r.folder}.`)
    if (r.aside) console.log(`The damaged copy was put aside in ${r.aside}.`)
    if (!same(r.versions, readProven())) console.log(`HaxJobs does not use it yet: it is proven on ${label(readProven())}.`)
    return
  }
  throw new Error('dsh-app: use status, take, check or path')
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { main(process.argv.slice(2)) } catch (error) { console.error(error.message); process.exit(1) }
}

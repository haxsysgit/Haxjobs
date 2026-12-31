// profile-links.mjs: ties a HaxJobs profile to the code folder it is started from (Plan 054 slice 2).
//
// DSH finds HaxJobs' packages through links in the profile's node_modules. The bundles name their own plugins by a path beside the
// patch file, and DSH reads "beside" from the link, not from the real folder, so the neighbours a bundle names (the forks and
// the safety policy) need a link as well. serve.mjs calls this on every start: the code that runs is the folder it was
// started from, whichever that is, and the profile's package.json says the same, so a later install cannot bring an old folder back.
import { existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { connect } from 'node:net'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'

/** The packages a HaxJobs profile links, and where each is in the code. */
export const PACKAGES = {
  '@haxsys/skills': '.agents',
  '@haxsys/hj': 'hj',
  '@haxsys/hax-browser': 'harness/browser',
  '@haxsys/dsh-runtime': 'harness/dsh',
  '@haxsys/dsh-hax': 'harness/dsh/hax',
  '@haxsys/dsh-haxjobs': 'harness/dsh/haxjobs',
  '@haxsys/dsh-haxjobs-web': 'harness/dsh/haxjobs-web',
  '@haxsys/dsh-hj-conversation': 'harness/dsh/hj-conversation',
  '@haxsys/dsh-hj-sidebar': 'harness/dsh/hj-sidebar',
  '@haxsys/dsh-hj-policy': 'harness/dsh/hj-policy',
}

/** The names a profile used before the packages moved to the @haxsys username scope. */
const LEGACY = Object.fromEntries(Object.keys(PACKAGES).flatMap((name) => {
  const base = name.replace('@haxsys/', '')
  return [[`@local/${base}`, name], [`@haxjobs/${base}`, name]]
}))

const real = (path) => { try { return realpathSync(path) } catch { return null } }
const stat = (path) => { try { return lstatSync(path) } catch { return null } }
const manifest = (profile) => JSON.parse(readFileSync(join(profile, 'package.json'), 'utf8'))

/**
 * The person's own saved settings, with our plugins under the names they have now. DSH saves a setting beside the plugin's full
 * name and drops it, with only a line in the log, when the name changes. A name used to hold the code's folder; now it is the
 * link in the profile, the same wherever the code is.
 */
const SETTINGS = 'cordis.patch.yml'
function settings(profile) {
  let before
  try { before = readFileSync(join(profile, SETTINGS), 'utf8') } catch { return null }
  const names = Object.fromEntries(Object.entries(PACKAGES).map(([name, at]) => [at, pathToFileURL(join(profile, 'node_modules', name)).href]))
  const packages = Object.fromEntries(Object.keys(PACKAGES).map((name) => [name, pathToFileURL(join(profile, 'node_modules', name)).href]))
  const after = before
    .replace(/^(\s+name: ["']?)file:\/\/\S*?\/(harness\/dsh\/[\w-]+)(?=\/)/gm, (all, lead, at) => (names[at] ? lead + names[at] : all))
    .replace(/^(\s+name: ["']?)file:\/\/\S*?\/node_modules\/(@(?:local|haxjobs)\/[\w-]+)(?=\/)/gm, (all, lead, name) => {
      const current = LEGACY[name] ?? name
      return packages[current] ? lead + packages[current] : all
    })
  return after === before ? null : after
}

/** The package manifest with our dependencies and bundle rows under the current names. */
function currentManifest(profile, code) {
  const pkg = manifest(profile)
  const deps = { ...(pkg.dependencies ?? {}) }
  let changed = false
  for (const oldName of Object.keys(LEGACY)) {
    if (Object.hasOwn(deps, oldName)) { delete deps[oldName]; changed = true }
  }
  const links = Object.fromEntries(Object.entries(PACKAGES).map(([name, at]) => [name, `link:${join(code, at)}`]))
  for (const [name, link] of Object.entries(links)) {
    if (deps[name] !== link) { deps[name] = link; changed = true }
  }
  const bundles = pkg.dsh?.profile?.bundles
  if (Array.isArray(bundles)) {
    const next = bundles.map((name) => LEGACY[name] ?? name)
    if (next.some((name, i) => name !== bundles[i])) {
      pkg.dsh = { ...pkg.dsh, profile: { ...pkg.dsh.profile, bundles: next } }
      changed = true
    }
  }
  if (changed) pkg.dependencies = deps
  return { pkg, changed }
}

/** The packages whose link, or whose line in package.json, is not the one in `code`. */
export function linksNeeded({ profile, code }) {
  const current = currentManifest(profile, code)
  const deps = current.pkg.dependencies ?? {}
  const links = Object.entries(PACKAGES)
    .filter(([name, at]) => real(join(profile, 'node_modules', name)) !== real(join(code, at)) || deps[name] !== `link:${join(code, at)}`)
    .map(([name]) => name)
  const changed = [...links]
  if (current.changed) changed.push('package.json')
  if (settings(profile) !== null) changed.push(SETTINGS)
  return changed
}

/** Writes a whole file or none of it, readable by the owner only, as DSH writes them. */
function replace(file, text) {
  writeFileSync(`${file}.next`, text, { mode: 0o600 })
  renameSync(`${file}.next`, file)
}

/** Links the profile to `code`. Everything is looked at before anything is changed. */
export function linkProfile({ profile, code }) {
  const missing = Object.values(PACKAGES).filter((at) => !existsSync(join(code, at)))
  if (missing.length) throw new Error(`the code in ${code} is not whole: ${missing.join(', ')} is missing`)
  const all = linksNeeded({ profile, code })
  const needed = all.filter((name) => name !== SETTINGS && name !== 'package.json')
  for (const name of needed) {
    const at = join(profile, 'node_modules', name)
    if (stat(at) && !stat(at).isSymbolicLink()) throw new Error(`${at} is a real folder where a link to HaxJobs' code belongs. Move it away first`)
  }
  const saved = settings(profile)
  if (saved !== null) replace(join(profile, SETTINGS), saved)
  if (!needed.length) return all
  for (const name of needed) {
    const at = join(profile, 'node_modules', name)
    const next = `${at}.next-${process.pid}`
    mkdirSync(dirname(at), { recursive: true })
    rmSync(next, { force: true })
    symlinkSync(join(code, PACKAGES[name]), next, 'junction')
    renameSync(next, at)
  }
  const { pkg, changed } = currentManifest(profile, code)
  if (!changed) return all
  replace(join(profile, 'package.json'), JSON.stringify(pkg, null, 2) + '\n')
  return all
}

/** Whether the server whose sign-in link is in `urlFile` still answers. A link left by a crash does not count. */
export async function profileInUse(urlFile) {
  let port
  try { port = Number(new URL(readFileSync(urlFile, 'utf8').trim()).port) } catch { return false }
  if (!port) return false
  return new Promise((done) => {
    const socket = connect({ port, host: '127.0.0.1' })
    const end = (answer) => { socket.destroy(); done(answer) }
    socket.setTimeout(1000, () => end(false))
    socket.once('connect', () => end(true))
    socket.once('error', () => end(false))
  })
}

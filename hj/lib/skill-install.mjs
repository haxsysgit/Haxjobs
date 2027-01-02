// Shipped Hax skills: one source in the product's skills/ folder at package @haxsys/skills, installed into the app
// home at <home>/.agents/skills where Hax loads them (owner, 2 January 2027). Build and design skills are developer
// skills: they live in the repository's .agents/skills and are never shipped or installed for Hax.
//
// The app home folder belongs to the person: the installer only replaces skills it installed before (named in the
// manifest) and removes shipped skills that are no longer shipped. A folder made by someone else is never overwritten,
// even when it has the same name as a shipped skill.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { CODE_ROOT } from './code.mjs'

/** Developer skills that live in the repository's .agents/skills and must never be shipped or installed for Hax. */
export const DEV_SKILLS = Object.freeze([
  'dsh-client-plugin',
  'frontend-design',
  'gsap-core',
  'gsap-frameworks',
  'gsap-performance',
  'gsap-plugins',
  'gsap-react',
  'gsap-scrolltrigger',
  'gsap-timeline',
  'gsap-utils',
  'haxjobs-build',
  'haxjobs-ui',
  'taste-copywriting',
  'taste-skill',
  'web-design-guidelines',
])

export const SHIPPED_SCHEMA = 'haxjobs.shipped-skills/1'
export const SKILLS_PACKAGE = '@haxsys/skills'
const require = createRequire(import.meta.url)

/** Where installed shipped skills live for an app home. */
export const installedSkillsDir = (home) => join(resolve(home), '.agents', 'skills')
/** The manifest of installed shipped skill names, beside the skills folder. */
export const shippedManifestFile = (home) => join(resolve(home), '.agents', 'shipped-skills.json')

const isSource = (dir) => {
  if (!existsSync(dir) || !statSync(dir).isDirectory()) return false
  return readdirSync(dir).some((name) => existsSync(join(dir, name, 'SKILL.md')))
}

/**
 * The shipped skills folder the running code carries: the checkout's skills/ folder, or the @haxsys/skills package
 * when the code runs from an installed package (for example the standalone app).
 */
export function shippedSkillsSource({ code = CODE_ROOT } = {}) {
  const local = join(code, 'skills')
  if (isSource(local)) return local
  try {
    const found = dirname(require.resolve(`${SKILLS_PACKAGE}/package.json`))
    if (isSource(found)) return found
  } catch { /* not installed as a package beside this code */ }
  throw new Error(`skills: no shipped skills folder found (looked for ${local} and the ${SKILLS_PACKAGE} package)`)
}

/** The shipped skill folders in a source folder, sorted by name. Refuses a developer skill in the shipped set. */
export function shippedSkillDirs(source) {
  const root = resolve(source)
  if (!existsSync(root) || !statSync(root).isDirectory()) throw new Error(`skills: the shipped skills folder ${root} is missing`)
  const out = []
  for (const name of readdirSync(root).sort()) {
    const dir = join(root, name)
    if (!statSync(dir).isDirectory() || !existsSync(join(dir, 'SKILL.md'))) continue
    if (DEV_SKILLS.includes(name)) throw new Error(`skills: "${name}" is a build or design skill and must not be in the shipped skills`)
    out.push({ name, dir })
  }
  if (!out.length) throw new Error(`skills: the shipped skills folder ${root} holds no skills`)
  return out
}

/** Read the manifest of shipped skill names from an app home; empty when missing or not trustworthy. */
export function readShippedManifest(home) {
  const file = shippedManifestFile(home)
  if (!existsSync(file)) return { file, skills: [], version: null, error: null }
  try {
    const raw = JSON.parse(readFileSync(file, 'utf8'))
    if (!raw || raw.schema !== SHIPPED_SCHEMA || !Array.isArray(raw.skills) || raw.skills.some((s) => typeof s !== 'string' || !s)) {
      return { file, skills: [], version: null, error: 'the shipped skills manifest is not in the expected shape' }
    }
    return { file, skills: [...new Set(raw.skills)].sort(), version: typeof raw.version === 'string' ? raw.version : null, error: null }
  } catch (error) {
    return { file, skills: [], version: null, error: `the shipped skills manifest cannot be read: ${error.message}` }
  }
}

const packageVersion = (source) => {
  try { return JSON.parse(readFileSync(join(source, 'package.json'), 'utf8')).version ?? null } catch { return null }
}

const treeOf = (dir) => {
  const out = []
  const walk = (at) => {
    for (const name of readdirSync(at).sort()) {
      const path = join(at, name)
      const st = statSync(path)
      if (st.isDirectory()) walk(path)
      else out.push(relative(dir, path).split(sep).join('/'))
    }
  }
  walk(dir)
  return out
}

const sameTree = (a, b) => {
  if (!existsSync(a) || !existsSync(b) || !statSync(a).isDirectory() || !statSync(b).isDirectory()) return false
  const left = treeOf(a)
  const right = treeOf(b)
  if (left.length !== right.length) return false
  return left.every((rel, i) => right[i] === rel && readFileSync(join(a, rel)).equals(readFileSync(join(b, rel))))
}

function writeManifest(file, manifest) {
  const text = JSON.stringify(manifest, null, 2) + '\n'
  if (existsSync(file)) {
    try {
      const before = JSON.parse(readFileSync(file, 'utf8'))
      if (before.schema === manifest.schema && before.version === manifest.version
        && JSON.stringify(before.skills) === JSON.stringify(manifest.skills)) return false
    } catch { /* rewrite a broken manifest */ }
  }
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(`${file}.next`, text)
  renameSync(`${file}.next`, file)
  return true
}

/**
 * Install the shipped skills into an app home. Leaves folders the installer does not own alone, updates shipped skills
 * installed before, and removes shipped skills that are no longer shipped. Safe to run on every start.
 */
export function installShippedSkills({ home, source, code = CODE_ROOT, now = new Date() } = {}) {
  if (!home || !String(home).trim()) throw new Error('skills: an app home folder is needed to install the shipped skills')
  const target = installedSkillsDir(home)
  const sourceDir = resolve(source ?? shippedSkillsSource({ code }))
  const shipped = shippedSkillDirs(sourceDir)
  const previous = readShippedManifest(home)
  const prev = new Set(previous.skills)
  mkdirSync(target, { recursive: true })
  const installed = []
  const updated = []
  const unchanged = []
  const kept = []
  const removed = []
  const owned = new Set()
  for (const { name, dir } of shipped) {
    const at = join(target, name)
    if (existsSync(at)) {
      if (!prev.has(name)) { kept.push(name); continue }
      if (sameTree(dir, at)) { unchanged.push(name); owned.add(name); continue }
      rmSync(at, { recursive: true, force: true })
      cpSync(dir, at, { recursive: true })
      updated.push(name)
      owned.add(name)
      continue
    }
    cpSync(dir, at, { recursive: true })
    installed.push(name)
    owned.add(name)
  }
  for (const name of prev) {
    if (shipped.some((s) => s.name === name)) continue
    const at = join(target, name)
    if (!existsSync(at)) continue
    rmSync(at, { recursive: true, force: true })
    removed.push(name)
  }
  const manifest = {
    schema: SHIPPED_SCHEMA,
    version: packageVersion(sourceDir),
    updated_at: new Date(now).toISOString(),
    skills: [...owned].sort(),
  }
  const file = shippedManifestFile(home)
  const manifestWritten = writeManifest(file, manifest)
  return {
    home: resolve(home),
    dir: target,
    source: sourceDir,
    manifest: file,
    manifest_written: manifestWritten,
    manifest_error: previous.error,
    installed: installed.sort(),
    updated: updated.sort(),
    unchanged: unchanged.sort(),
    kept: kept.sort(),
    removed: removed.sort(),
    skills: manifest.skills,
    changed: installed.length + updated.length + removed.length > 0,
  }
}

/** The file for one shipped skill, from the app home when it is installed there, else from the shipped source. */
export function shippedSkillFile(name, { home = null, code = CODE_ROOT } = {}) {
  const candidates = []
  if (home) candidates.push(join(resolve(home), '.agents', 'skills', name, 'SKILL.md'))
  try {
    const source = shippedSkillsSource({ code })
    candidates.push(join(source, name, 'SKILL.md'))
  } catch { /* no shipped source beside this code */ }
  return candidates.find((file) => existsSync(file)) ?? null
}

/** Skill folders in an app home that the installer did not put there: guides Hax or the person created. */
export function createdSkillDirs(home) {
  const target = installedSkillsDir(home)
  if (!existsSync(target)) return []
  const shipped = new Set(readShippedManifest(home).skills)
  return readdirSync(target).sort().filter((name) => {
    try { return statSync(join(target, name)).isDirectory() && existsSync(join(target, name, 'SKILL.md')) && !shipped.has(name) } catch { return false }
  }).map((name) => ({ name, dir: join(target, name) }))
}

/** Whether a skill name belongs to the shipped set (from the app home manifest, or the shipped source when none is installed). */
export function isShippedSkillName(name, { home = null, source = null, code = CODE_ROOT } = {}) {
  const wanted = String(name ?? '')
  if (!wanted) return false
  const sourceDir = source ? resolve(source) : null
  if (home) {
    const manifest = readShippedManifest(home)
    if (manifest.skills.length) return manifest.skills.includes(wanted)
  }
  try {
    return shippedSkillDirs(sourceDir ?? shippedSkillsSource({ code })).some((s) => s.name === wanted)
  } catch { return false }
}

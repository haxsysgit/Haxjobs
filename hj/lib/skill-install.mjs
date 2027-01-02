// Shipped Hax skills: one source in the product's skills/ folder at package @haxsys/skills, installed into the app
// home at <home>/.agents/skills where Hax loads them (owner, 2 January 2027). Build and design skills are developer
// skills: they live in the repository's .agents/skills and are never shipped or installed for Hax.
//
// The app home folder belongs to the person: the installer only replaces skills it installed before (named in the
// manifest) and removes shipped skills that are no longer shipped. A folder made by someone else is never overwritten,
// even when it has the same name as a shipped skill.
import {
  chmodSync, cpSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, readlinkSync, renameSync, rmSync, rmdirSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { CODE_ROOT } from './code.mjs'
import { commitPaths, isPersonRepo, message, trackedPaths } from './git.mjs'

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

/** Retired Hax skill names: old person-folder copies are skipped and removed after backup like developer skills. */
export const RETIRED_SKILLS = Object.freeze(['onboard'])

/** Where installed shipped skills live for an app home. */
export const installedSkillsDir = (home) => join(resolve(home), '.agents', 'skills')
/** The manifest of installed shipped skill names, beside the skills folder. */
export const shippedManifestFile = (home) => join(resolve(home), '.agents', 'shipped-skills.json')
/** Where old person-folder skills are saved before they are migrated or removed. */
export const personSkillBackupsDir = (home) => join(resolve(home), 'backups', 'old-person-skills')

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

const isPlainDir = (path) => {
  try { return lstatSync(path).isDirectory() } catch { return false }
}

/** Strip group and other permissions from a backup tree: only the owner can read the saved notes. */
function ownerOnly(dir) {
  const walk = (path) => {
    let st
    try { st = lstatSync(path) } catch { return }
    if (st.isSymbolicLink()) return
    if (st.isDirectory()) {
      chmodSync(path, 0o700)
      for (const name of readdirSync(path)) walk(join(path, name))
    } else if (st.isFile()) {
      chmodSync(path, (st.mode & 0o700) | 0o600)
    }
  }
  walk(dir)
}

/** Make each folder from the home down to target, refusing to follow a symlink out of the home. */
function ensurePlainDirUnder(base, target) {
  const root = resolve(base)
  const want = resolve(target)
  const rel = relative(root, want)
  if (rel.startsWith('..') || isAbsolute(rel)) throw new Error(`skills: ${want} is not inside ${root}`)
  let cur = root
  for (const part of rel.split(sep).filter(Boolean)) {
    cur = join(cur, part)
    let st = null
    try { st = lstatSync(cur) } catch { st = null }
    if (!st) { mkdirSync(cur, { mode: 0o700 }); chmodSync(cur, 0o700) }
    else if (st.isSymbolicLink() || !st.isDirectory()) throw new Error(`skills: ${cur} is not a plain folder, so the backup cannot be saved there`)
  }
}

const backupStamp = (now) => new Date(now).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z')

function nextBackupRun(backupRoot, now) {
  const base = backupStamp(now)
  let candidate = join(backupRoot, base)
  let n = 2
  while (existsSync(candidate)) candidate = join(backupRoot, `${base}-${n++}`)
  return candidate
}

function existingBackupFor(backupRoot, person, rootDir, skill, oldDir) {
  let runs = []
  try { runs = readdirSync(backupRoot).sort().reverse() } catch { return null }
  for (const run of runs) {
    const runDir = join(backupRoot, run)
    if (!isPlainDir(runDir)) continue
    const personDir = join(runDir, person)
    if (!isPlainDir(personDir)) continue
    const sourceDir = join(personDir, rootDir)
    if (!isPlainDir(sourceDir)) continue
    const skillsDir = join(sourceDir, 'skills')
    if (!isPlainDir(skillsDir)) continue
    const candidate = join(skillsDir, skill)
    if (!isPlainDir(candidate)) continue
    try { if (sameFolderTree(candidate, oldDir)) return candidate } catch { /* compare again next run */ }
  }
  return null
}

/** Compare two folders by names, types and bytes without following a symlink out of either folder. */
function sameFolderTree(a, b) {
  const read = (dir) => {
    const out = []
    const walk = (at) => {
      for (const name of readdirSync(at).sort()) {
        const path = join(at, name)
        const rel = relative(dir, path).split(sep).join('/')
        const st = lstatSync(path)
        if (st.isSymbolicLink()) out.push(`link\0${rel}\0${readlinkSync(path)}`)
        else if (st.isDirectory()) { out.push(`dir\0${rel}`); walk(path) }
        else if (st.isFile()) out.push(`file\0${rel}\0${readFileSync(path).toString('base64')}`)
        else out.push(`other\0${rel}\0${st.mode}`)
      }
    }
    walk(dir)
    return out
  }
  const left = read(a)
  const right = read(b)
  return left.length === right.length && left.every((line, i) => line === right[i])
}

/**
 * Move old person-folder skills into the app home. Copies under a person's .agents/skills and .claude/skills are backed
 * up first in <home>/backups/old-person-skills/<timestamp>/<person>/<root>/skills/<skill>, readable by the owner only.
 * Shipped, developer and retired copies are skipped and removed; a custom guide is copied to the app home when that name
 * is free, skipped when the app home already has the same SKILL.md, and left in place as a conflict when the app home
 * has different content. Folders without a SKILL.md are left alone and reported. Where a person folder has its own
 * history, only the removed skill paths are committed, so unrelated work stays as it was. Safe to run on every start;
 * a second run changes nothing.
 */
export function migratePersonSkills({ home, dryRun = false, now = new Date(), source = null, code = CODE_ROOT, shipped = null } = {}) {
  if (!home || !String(home).trim()) throw new Error('skills: an app home folder is needed to migrate old person skills')
  const root = resolve(home)
  const at = new Date(now)
  if (Number.isNaN(at.getTime())) throw new Error('skills: migration needs a valid date and time')
  const report = {
    home: root,
    dry_run: Boolean(dryRun),
    now: at.toISOString(),
    backup_dir: null,
    backedUp: [],
    copied: [],
    skipped: [],
    conflicts: [],
    left: [],
    removed: [],
    cleaned: [],
    git: [],
    changed: false,
  }

  let shippedNames
  if (shipped) shippedNames = new Set(typeof shipped === 'string' ? [shipped] : shipped)
  else {
    shippedNames = new Set(readShippedManifest(root).skills)
    try {
      for (const s of shippedSkillDirs(resolve(source ?? shippedSkillsSource({ code })))) shippedNames.add(s.name)
    } catch (error) {
      if (!shippedNames.size) throw new Error(`skills: old person skills were left alone because the shipped skills could not be read: ${error.message}`)
    }
    if (!shippedNames.size) throw new Error('skills: old person skills were left alone because no shipped skills list was found')
  }

  const peopleDir = join(root, 'people')
  if (!isPlainDir(peopleDir)) return report
  const backupRoot = personSkillBackupsDir(root)
  const target = installedSkillsDir(root)
  for (const path of [join(root, 'backups'), backupRoot, join(root, '.agents'), target]) {
    let st = null
    try { st = lstatSync(path) } catch { st = null }
    if (st && (st.isSymbolicLink() || !st.isDirectory())) throw new Error(`skills: ${path} is not a plain folder, so old person skills were left alone`)
  }

  const ROOTS = [{ key: 'agents', dir: '.agents' }, { key: 'claude', dir: '.claude' }]
  // Find every old person skills folder first; plain files and symlinks are reported and left where they are.
  const scanned = []
  for (const person of readdirSync(peopleDir).sort()) {
    const personPath = join(peopleDir, person)
    if (!isPlainDir(personPath)) continue
    const groups = []
    for (const rootDef of ROOTS) {
      const folder = join(personPath, rootDef.dir)
      let folderStat = null
      try { folderStat = lstatSync(folder) } catch { folderStat = null }
      if (!folderStat) continue
      if (folderStat.isSymbolicLink() || !folderStat.isDirectory()) {
        report.left.push({ person, source: rootDef.key, skill: rootDef.dir, path: folder, reason: 'not-a-plain-folder' })
        continue
      }
      const skillsDir = join(folder, 'skills')
      let sst = null
      try { sst = lstatSync(skillsDir) } catch { sst = null }
      if (!sst) {
        // An empty .agents or .claude folder with no skills is tidied up below.
        groups.push({ root: rootDef, folder, skillsDir: null, entries: [] })
        continue
      }
      if (sst.isSymbolicLink() || !sst.isDirectory()) {
        report.left.push({ person, source: rootDef.key, skill: `${rootDef.dir}/skills`, path: skillsDir, reason: 'not-a-plain-folder' })
        continue
      }
      const entries = []
      for (const name of readdirSync(skillsDir).sort()) {
        const dir = join(skillsDir, name)
        let est = null
        try { est = lstatSync(dir) } catch { est = null }
        if (!est || est.isSymbolicLink() || !est.isDirectory()) {
          report.left.push({ person, source: rootDef.key, skill: name, path: dir, reason: est ? 'not-a-folder' : 'unreadable' })
          continue
        }
        entries.push({ person, source: rootDef.key, rootDir: rootDef.dir, skill: name, dir })
      }
      groups.push({ root: rootDef, folder, skillsDir, entries })
    }
    if (groups.length) scanned.push({ person, personPath, groups })
  }

  // Back up every old folder before anything is copied or removed. An identical backup from an earlier run is reused,
  // so a folder left in place (a conflict or a broken note) does not make a new backup on every start.
  let runDir = null
  const failedBackup = new Set()
  const backupByEntry = new Map()
  for (const { groups } of scanned) {
    for (const { entries } of groups) {
      for (const entry of entries) {
        const existing = existingBackupFor(backupRoot, entry.person, entry.rootDir, entry.skill, entry.dir)
        if (existing) {
          report.backedUp.push({ person: entry.person, source: entry.source, skill: entry.skill, path: existing, reused: true })
          backupByEntry.set(entry.dir, existing)
          continue
        }
        if (!runDir) runDir = nextBackupRun(backupRoot, at)
        const dest = join(runDir, entry.person, entry.rootDir, 'skills', entry.skill)
        backupByEntry.set(entry.dir, dest)
        if (dryRun) {
          report.backedUp.push({ person: entry.person, source: entry.source, skill: entry.skill, path: dest, reused: false })
          report.backup_dir = runDir
          continue
        }
        try {
          ensurePlainDirUnder(root, dirname(dest))
          cpSync(entry.dir, dest, { recursive: true, verbatimSymlinks: true })
          try { ownerOnly(dest) } catch (error) {
            try { rmSync(dest, { recursive: true, force: true }) } catch { /* nothing usable stays */ }
            throw error
          }
          report.backedUp.push({ person: entry.person, source: entry.source, skill: entry.skill, path: dest, reused: false })
          report.backup_dir = runDir
        } catch (error) {
          try { rmSync(dest, { recursive: true, force: true }) } catch { /* nothing partial stays */ }
          failedBackup.add(entry.dir)
          report.left.push({ person: entry.person, source: entry.source, skill: entry.skill, path: entry.dir, reason: 'backup-failed', error: error.message })
        }
      }
    }
  }

  const removedPaths = new Set()
  const virtualApp = new Map()
  for (const { person, personPath, groups } of scanned) {
    const localCopied = []
    const localSkipped = []
    const localConflicts = []
    const localLeft = []
    const localRemoved = []
    const copiedToByEntry = new Map()
    const removeEntry = (entry, reason) => {
      if (dryRun) { localRemoved.push({ entry, reason }); return }
      try {
        rmSync(entry.dir, { recursive: true, force: true })
        localRemoved.push({ entry, reason })
      } catch (error) {
        localLeft.push({ person: entry.person, source: entry.source, skill: entry.skill, path: entry.dir, reason: 'remove-failed', error: error.message })
      }
    }
    for (const { entries } of groups) {
      for (const entry of entries) {
        if (failedBackup.has(entry.dir)) continue
        const skillFile = join(entry.dir, 'SKILL.md')
        let fileStat = null
        try { fileStat = lstatSync(skillFile) } catch { fileStat = null }
        if (!fileStat || fileStat.isSymbolicLink() || !fileStat.isFile()) {
          localLeft.push({ person: entry.person, source: entry.source, skill: entry.skill, path: entry.dir, reason: 'no-skill-md' })
          continue
        }
        let oldText
        try { oldText = readFileSync(skillFile) } catch (error) {
          localLeft.push({ person: entry.person, source: entry.source, skill: entry.skill, path: entry.dir, reason: 'unreadable-skill-md', error: error.message })
          continue
        }
        if (shippedNames.has(entry.skill)) {
          localSkipped.push({ person: entry.person, source: entry.source, skill: entry.skill, reason: 'shipped' })
          removeEntry(entry, 'shipped')
          continue
        }
        if (DEV_SKILLS.includes(entry.skill)) {
          localSkipped.push({ person: entry.person, source: entry.source, skill: entry.skill, reason: 'developer' })
          removeEntry(entry, 'developer')
          continue
        }
        if (RETIRED_SKILLS.includes(entry.skill)) {
          localSkipped.push({ person: entry.person, source: entry.source, skill: entry.skill, reason: 'retired' })
          removeEntry(entry, 'retired')
          continue
        }
        const existingPath = join(target, entry.skill)
        let existingStat = null
        try { existingStat = lstatSync(existingPath) } catch { existingStat = null }
        if (!existingStat) {
          if (dryRun) {
            if (virtualApp.has(entry.skill)) {
              if (virtualApp.get(entry.skill).equals(oldText)) {
                localSkipped.push({ person: entry.person, source: entry.source, skill: entry.skill, reason: 'identical' })
                removeEntry(entry, 'identical')
              } else {
                localConflicts.push({ person: entry.person, source: entry.source, skill: entry.skill, from: entry.dir, existing: existingPath, reason: 'different-content' })
                localLeft.push({ person: entry.person, source: entry.source, skill: entry.skill, path: entry.dir, reason: 'conflict' })
              }
              continue
            }
            virtualApp.set(entry.skill, oldText)
            localCopied.push({ person: entry.person, source: entry.source, skill: entry.skill, from: entry.dir, to: existingPath })
            copiedToByEntry.set(entry.dir, existingPath)
            removeEntry(entry, 'copied')
            continue
          }
          try {
            ensurePlainDirUnder(root, target)
            cpSync(entry.dir, existingPath, { recursive: true, verbatimSymlinks: true })
            localCopied.push({ person: entry.person, source: entry.source, skill: entry.skill, from: entry.dir, to: existingPath })
            copiedToByEntry.set(entry.dir, existingPath)
            removeEntry(entry, 'copied')
          } catch (error) {
            try { rmSync(existingPath, { recursive: true, force: true }) } catch { /* nothing partial stays */ }
            localLeft.push({ person: entry.person, source: entry.source, skill: entry.skill, path: entry.dir, reason: 'copy-failed', error: error.message })
          }
          continue
        }
        if (existingStat.isSymbolicLink() || !existingStat.isDirectory()) {
          localConflicts.push({ person: entry.person, source: entry.source, skill: entry.skill, from: entry.dir, existing: existingPath, reason: 'existing-not-a-folder' })
          localLeft.push({ person: entry.person, source: entry.source, skill: entry.skill, path: entry.dir, reason: 'conflict' })
          continue
        }
        const appSkillFile = join(existingPath, 'SKILL.md')
        let appStat = null
        try { appStat = lstatSync(appSkillFile) } catch { appStat = null }
        let identical = false
        if (appStat && !appStat.isSymbolicLink() && appStat.isFile()) {
          try { identical = readFileSync(appSkillFile).equals(oldText) } catch { identical = false }
        }
        if (identical) {
          localSkipped.push({ person: entry.person, source: entry.source, skill: entry.skill, reason: 'identical' })
          removeEntry(entry, 'identical')
        } else {
          localConflicts.push({ person: entry.person, source: entry.source, skill: entry.skill, from: entry.dir, existing: existingPath, reason: 'different-content' })
          localLeft.push({ person: entry.person, source: entry.source, skill: entry.skill, path: entry.dir, reason: 'conflict' })
        }
      }
    }

    const rels = localRemoved.map(({ entry }) => relative(personPath, entry.dir).split(sep).join('/'))
    if (dryRun) {
      if (localRemoved.length && isPersonRepo(personPath, root)) {
        const tracked = trackedPaths(personPath, rels, root)
        const subject = message('skills moved', 'old copies to the app home')
        report.git.push({ person, planned: true, committed: false, subject, paths: tracked, tracked, requested: rels, reason: tracked.length ? null : 'nothing tracked', error: null })
      }
      for (const { entry, reason } of localRemoved) {
        report.removed.push({ person: entry.person, source: entry.source, skill: entry.skill, reason })
        removedPaths.add(entry.dir)
      }
    } else if (localRemoved.length) {
      const result = isPersonRepo(personPath, root) ? commitPaths(personPath, rels, 'skills moved', 'old copies to the app home', root) : null
      if (result && result.error) {
        const restoredDirs = new Set()
        const rollbackErrors = []
        for (const { entry } of localRemoved) {
          const backup = backupByEntry.get(entry.dir)
          try {
            if (!backup || !isPlainDir(backup)) throw new Error('its backup copy is missing')
            ensurePlainDirUnder(personPath, dirname(entry.dir))
            cpSync(backup, entry.dir, { recursive: true, verbatimSymlinks: true })
            restoredDirs.add(entry.dir)
          } catch (error) {
            rollbackErrors.push(`${entry.source}/${entry.skill}: ${error.message}`)
          }
        }
        for (const [entryDir, copiedTo] of copiedToByEntry) {
          if (!restoredDirs.has(entryDir)) continue
          try { rmSync(copiedTo, { recursive: true, force: true }) } catch (error) { rollbackErrors.push(`copy: ${error.message}`) }
        }
        for (const { entry } of localRemoved) {
          const restored = restoredDirs.has(entry.dir)
          if (restored) {
            const ci = localCopied.findIndex((x) => x.from === entry.dir)
            if (ci >= 0) localCopied.splice(ci, 1)
            const si = localSkipped.findIndex((x) => x.source === entry.source && x.skill === entry.skill)
            if (si >= 0) localSkipped.splice(si, 1)
          } else {
            removedPaths.add(entry.dir)
          }
          localLeft.push({ person: entry.person, source: entry.source, skill: entry.skill, path: entry.dir, reason: 'git-commit-failed', error: restored ? result.error : 'its backup copy could not be restored' })
        }
        const entry = { person, planned: false, ...result, requested: rels, restored: restoredDirs.size }
        if (rollbackErrors.length) entry.rollback_error = rollbackErrors.join('; ')
        report.git.push(entry)
      } else {
        if (result) report.git.push({ person, planned: false, ...result, requested: rels })
        for (const { entry, reason } of localRemoved) {
          report.removed.push({ person: entry.person, source: entry.source, skill: entry.skill, reason })
          removedPaths.add(entry.dir)
        }
      }
    }

    report.copied.push(...localCopied)
    report.skipped.push(...localSkipped)
    report.conflicts.push(...localConflicts)
    report.left.push(...localLeft)

    const cleanEmpty = (dir) => {
      if (!isPlainDir(dir)) return false
      let names
      try { names = readdirSync(dir) } catch { return false }
      if (!names.every((name) => removedPaths.has(join(dir, name)))) return false
      const rel = relative(root, dir).split(sep).join('/')
      if (dryRun) { report.cleaned.push({ person, path: rel }); removedPaths.add(dir); return true }
      try {
        rmdirSync(dir)
        report.cleaned.push({ person, path: rel })
        removedPaths.add(dir)
        return true
      } catch { return false }
    }
    for (const { folder, skillsDir } of groups) {
      if (skillsDir && isPlainDir(skillsDir)) cleanEmpty(skillsDir)
      if (isPlainDir(folder)) cleanEmpty(folder)
    }
  }

  report.changed = !dryRun && (report.backedUp.some((x) => !x.reused) || report.copied.length + report.removed.length + report.cleaned.length > 0)
  return report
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

// Finds the campaign folder: HJ_ROOT, or the nearest folder upwards from the current
// directory that holds hax.person.json, or the person the app has open under HAXJOBS_HOME
// (Plan 021). The manifest names the person and every path the tools use (Plan 007 slice 3);
// no person's file name appears in this file.
import { existsSync, readFileSync } from 'node:fs'
import { basename, dirname, join, relative, resolve, sep } from 'node:path'
import { MANIFEST, loadPerson } from './person.mjs'
import { homeDir, openPerson, secretsDir } from './home.mjs'

export function findRoot(start = process.cwd()) {
  if (process.env.HJ_ROOT) return resolve(process.env.HJ_ROOT)
  let dir = resolve(start)
  for (;;) {
    if (existsSync(join(dir, MANIFEST))) return dir
    const up = dirname(dir)
    if (up === dir) break
    dir = up
  }
  // Plan 021: a shell started outside the person folder (from the app, cwd is usually inside
  // it) still finds the person the app has open. Without HAXJOBS_HOME there is no app folder
  // to consult, so the error names both ways in.
  const env = process.env.HAXJOBS_HOME
  if (env && env.trim()) {
    const home = resolve(env)
    const open = openPerson(home)
    if (open && existsSync(join(open.dir, MANIFEST))) return open.dir
    throw new Error(`hj: no ${MANIFEST} was found in this folder or above; HAXJOBS_HOME is ${home}` +
      (open ? `, and its open person ${open.id} has no ${MANIFEST} at ${open.dir}` : ', and no person is open there'))
  }
  throw new Error(`hj: no ${MANIFEST} was found in this folder or above; set HJ_ROOT to the folder that holds it, or HAXJOBS_HOME to the app's home folder`)
}

/**
 * The app home that holds this person folder, when the folder is <home>/people/<id> with a haxjobs.json beside it.
 * HAXJOBS_HOME still wins (the app sets it); this keeps a direct `hj mail ...` from a person folder on the right
 * secrets folder in dev (`~/.haxjobs-dev`) and live (`~/.haxjobs`) without setting the variable.
 */
export function homeFor(root, env = process.env.HAXJOBS_HOME) {
  if (env && env.trim()) return homeDir()
  const parent = dirname(resolve(root))
  if (basename(parent) === 'people') {
    const home = dirname(parent)
    if (existsSync(join(home, 'haxjobs.json'))) return home
  }
  return homeDir()
}

/** The manifest's paths, named as the tools use them, with the person and campaign blocks. */
export function paths(root) {
  const manifest = loadPerson(root)
  return {
    root: manifest.root,
    file: manifest.file,
    person: manifest.person,
    campaign: manifest.campaign,
    model: manifest.paths.applicant_model,
    modelSources: manifest.paths.model_sources,
    bank: manifest.paths.answer_bank,
    targeting: manifest.paths.targeting,
    decisions: manifest.paths.decisions,
    personRules: manifest.paths.person_rules,
    ownerActions: manifest.paths.owner_actions,
    policy: manifest.paths.policy,
    cvDir: manifest.paths.cv_dir,
    cvStyle: manifest.paths.cv_style,
    applications: manifest.paths.applications,
    timeline: manifest.paths.timeline,
    watchInbox: manifest.paths.watch_inbox,
    mail: manifest.paths.mail,
    sites: manifest.paths.sites,
    // Plan 021: secrets live in the app's home folder, never inside a person folder, so a
    // person folder can be backed up or shared. The old in-folder path is gone on purpose.
    secrets: secretsDir(manifest.person.id, homeFor(root)),
    network: manifest.paths.network,
    profiles: manifest.paths.profiles,
  }
}

/** A path as a reader sees it: forward slashes, relative to the campaign folder. */
export const display = (root, p) => relative(resolve(root), resolve(p)).split(sep).join('/')

export function modelRevision(root) {
  const rev = JSON.parse(readFileSync(paths(root).model, 'utf8')).revision
  if (!Number.isInteger(rev)) throw new Error('hj: the applicant model has no whole-number revision')
  return rev
}

// Plan 035: an archived campaign root is read-only. The fork kept in the code checkout carries campaign/ARCHIVED.json
// with the canonical person folder; writes through hj, locks and the CLI refuse it, while reads and tests still work.
export const ARCHIVE_MARKER = 'campaign/ARCHIVED.json'

/** The archive marker of a root, or null. */
export function archiveInfo(root) {
  const file = join(resolve(root), ARCHIVE_MARKER)
  if (!existsSync(file)) return null
  try { return JSON.parse(readFileSync(file, 'utf8')) } catch { return { schema: 'hax.archive/1', canonical: null } }
}

/** Throw when this root is an archived fork. `action` names what was refused. */
export function assertWritableRoot(root, action = 'write') {
  const info = archiveInfo(root)
  if (!info) return
  const where = info.canonical ? ` at ${info.canonical}` : ' in the live person folder'
  throw new Error(`hj: this campaign is archived read-only (Plan 035)${info.archived_on ? `, archived ${info.archived_on}` : ''}; ${action} was refused. The canonical campaign is${where}; run campaign work there.`)
}

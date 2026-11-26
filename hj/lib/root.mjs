// Finds the campaign folder: HJ_ROOT, or the nearest folder upwards from the current
// directory that holds hax.person.json. The manifest names the person and every path the
// tools use (Plan 007 slice 3); no person's file name appears in this file.
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { MANIFEST, loadPerson } from './person.mjs'

export function findRoot(start = process.cwd()) {
  if (process.env.HJ_ROOT) return resolve(process.env.HJ_ROOT)
  let dir = resolve(start)
  for (;;) {
    if (existsSync(join(dir, MANIFEST))) return dir
    const up = dirname(dir)
    if (up === dir) throw new Error(`hj: no ${MANIFEST} was found in this folder or above; set HJ_ROOT to the folder that holds it`)
    dir = up
  }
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
    secrets: manifest.paths.secrets,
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

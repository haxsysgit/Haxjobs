// The person manifest, hax.person.json (Plan 007 slice 3).
//
// One file at the campaign root names the person and every path the tools use, so no person's
// name lives in engine code and a second person needs no code change. The example below is
// the made-up person the tests use (hj/test/fixtures/person-ada), not the live campaign:
//
//   { "schema": "hax.person/1",
//     "person": { "id": "ada", "full_name": "Ada Example", "file_stem": "Ada_Example" },
//     "campaign": { "id": "t1" },
//     "paths": { "applicant_model": "Ada_Example_Applicant_Model.json", ... } }
//
// Paths are relative to the folder holding the manifest, and must stay inside it: the tools
// run on throwaway copies of the campaign, so a path that leaves the folder would read or
// write the real one. The linter is deliberately absent: campaign/bin/lint.mjs is engine code
// at a fixed place, so a manifest cannot point a pack at a linter that always says yes.
import { existsSync, readFileSync } from 'node:fs'
import { isAbsolute, join, relative, resolve, sep } from 'node:path'

export const MANIFEST = 'hax.person.json'
export const SCHEMA = 'hax.person/1'

/** Every path the tools ask for, in the order the manifest lists them. */
export const PATH_KEYS = [
  'applicant_model', 'model_sources', 'answer_bank', 'targeting', 'decisions', 'person_rules',
  'owner_actions', 'policy', 'cv_dir', 'cv_style', 'applications', 'timeline', 'watch_inbox',
]

// Paths a pack may leave out; the default is used then (Plan 011: the mail store; Plan 012: the site records and
// the owner's work files; Plan 013.5: the employment profiles). Secrets are not one of them: since Plan 021 they live
// in the app's home folder, outside every person folder, and `hj/lib/root.mjs` resolves them there.
export const OPTIONAL_PATHS = { mail: 'campaign/mail', sites: 'campaign/sites', network: 'campaign/network', profiles: 'campaign/profiles.json' }

const isText = (v) => typeof v === 'string' && v.trim() !== ''
const bad = (msg) => { throw new Error(`hj: ${MANIFEST} ${msg}`) }

/**
 * Reads and checks the manifest at `root`, and resolves its paths.
 * Returns { root, file, schema, person, campaign, paths }, every path absolute.
 * Throws, naming the missing or bad key, if the manifest cannot be trusted.
 */
export function loadPerson(root = process.cwd()) {
  const dir = resolve(root)
  const file = join(dir, MANIFEST)
  if (!existsSync(file)) {
    throw new Error(`hj: no ${MANIFEST} in ${dir}; it names the person and every file the tools use (Plan 007)`)
  }
  let raw
  try {
    raw = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))
  } catch (err) {
    throw new Error(`hj: ${MANIFEST} is not valid JSON (${err.message})`)
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) bad('must hold a JSON object')
  if (raw.schema !== SCHEMA) bad(`schema must be "${SCHEMA}", got ${JSON.stringify(raw.schema)}`)

  for (const [block, keys] of [['person', ['id', 'full_name', 'file_stem']], ['campaign', ['id']]]) {
    if (!raw[block] || typeof raw[block] !== 'object' || Array.isArray(raw[block])) bad(`has no "${block}" object`)
    for (const key of keys) {
      if (!isText(raw[block][key])) bad(`${block}.${key} must be a non-empty string, got ${JSON.stringify(raw[block][key])}`)
    }
  }
  // Plan 035: a campaign that was forked or imported keeps its old id in the timeline it inherited. Aliases are the
  // only other campaign ids validation accepts; new lines always carry the canonical id.
  const aliases = raw.campaign.aliases ?? []
  if (!Array.isArray(aliases)) bad('campaign.aliases must be a list of campaign ids')
  for (const a of aliases) {
    if (!isText(a)) bad(`campaign.aliases holds a value that is not campaign id text: ${JSON.stringify(a)}`)
    if (a === raw.campaign.id) bad(`campaign.aliases repeats the canonical campaign id ${JSON.stringify(a)}`)
  }
  if (new Set(aliases).size !== aliases.length) bad('campaign.aliases repeats an id')

  if (!raw.paths || typeof raw.paths !== 'object' || Array.isArray(raw.paths)) bad('has no "paths" object')
  // Plan 011: the ledger became the timeline (owner, 2026-11-15). The old key was read until the plan closed
  // (2026-11-16); now a pack that still names it is refused with the fix.
  if (raw.paths.timeline === undefined && raw.paths.ledger !== undefined) throw new Error('hax.person.json: paths.ledger was renamed paths.timeline (Plan 011); rename the key')
  const paths = {}
  for (const key of [...PATH_KEYS, ...Object.keys(OPTIONAL_PATHS)]) {
    const value = raw.paths[key] ?? OPTIONAL_PATHS[key]
    if (value === undefined) bad(`is missing paths.${key}`)
    if (!isText(value)) bad(`paths.${key} must be a non-empty string, got ${JSON.stringify(value)}`)
    if (isAbsolute(value)) bad(`paths.${key} must be relative to the folder holding it, got ${JSON.stringify(value)}`)
    const target = resolve(dir, value)
    const rel = relative(dir, target)
    if (rel === '' || rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel)) {
      bad(`paths.${key} leaves the folder holding it: ${JSON.stringify(value)}`)
    }
    paths[key] = target
  }

  return {
    root: dir,
    file,
    schema: SCHEMA,
    person: { id: raw.person.id, full_name: raw.person.full_name, file_stem: raw.person.file_stem },
    campaign: { id: raw.campaign.id, ...(aliases.length ? { aliases } : {}) },
    paths,
  }
}

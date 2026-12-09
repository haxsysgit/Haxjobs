// Plan 028 slice 1: the model's management checks. The person's model is sound when every object has one canonical
// name and key, the registry is in step with the objects, the build is the same twice, and the built file is what the
// objects build. These are the tools Hax uses whenever model work needs them, not only inside modelling.
//
//   modelStatus(root)             counts, revision, names, legacy ids, built match
//   modelCheck(root, opts)        every problem, and the legacy ids still to rename
//   modelNames(root, opts)        the registry the objects imply, written or shown
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { build } from '../model/build.mjs'
import { loadObjects } from '../model/lib/objects.mjs'
import { buildNames, checkNames, loadNames, mergeAliases, namesPath } from '../model/lib/names.mjs'
import { blockStates } from './modelaudit.mjs'
import { leaseShow } from './modellease.mjs'
import { display, paths } from './root.mjs'
import { commitAll } from './git.mjs'

const read = (f) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n')

function counts(model) {
  const by = {}
  for (const id of Object.keys(model?.objects ?? {})) { const t = id.split('/')[0]; by[t] = (by[t] ?? 0) + 1 }
  return by
}

function literalProblems(b) {
  if (!b.problems) return []
  return b.problems.map((p) => `the build refuses it: ${p}`)
}

/** The model's state: revision, objects by type, the registry, the legacy ids, and whether the built file matches. */
export function modelStatus(root) {
  const p = paths(root)
  const b = build({ root })
  if (b.problems?.length) {
    return { ok: false, problems: literalProblems(b), revision: null, objects: 0, by_type: {}, names: 0, legacy: 0, built_matches: false, changes: 0 }
  }
  const list = loadObjects(p.modelSources)
  let names = null
  let nameProblems = []
  let legacy = 0
  try {
    names = loadNames(p.modelSources)
    if (names) {
      const c = checkNames(names, list)
      nameProblems = c.problems
      legacy = c.warnings.length
    } else nameProblems = ['model/names.json is missing; run hj model names --write']
  } catch (err) {
    nameProblems = [err.message]
  }
  const built = existsSync(p.model) ? read(p.model) : null
  let blocks = null
  try {
    const bs = blockStates(b.model, list, root)
    blocks = { rich: bs.filter((x) => x.state === 'rich').length, thin: bs.filter((x) => x.state === 'thin').length, empty: bs.filter((x) => x.state === 'empty').length }
  } catch { blocks = null }
  return {
    ok: b.problems.length === 0 && nameProblems.length === 0,
    revision: b.model.revision,
    objects: Object.keys(b.model.objects).length,
    by_type: counts(b.model),
    names: names ? Object.keys(names.names).length : 0,
    legacy,
    built_matches: built === b.text,
    changes: b.model.changes.length,
    names_file: display(root, namesPath(p.modelSources)),
    blocks,
    lease: leaseShow(root),
    problems: nameProblems,
  }
}

/**
 * Every problem with the model's management: the registry, duplicate names, aliases, ids that do not follow their
 * keys, the built file and determinism. `strict` also refuses the legacy ids that slice 2 renames. Returns
 * { ok, problems, warnings, status }.
 */
export function modelCheck(root, { strict = false } = {}) {
  const p = paths(root)
  const problems = []
  const warnings = []
  const first = build({ root })
  if (first.problems?.length) return { ok: false, problems: literalProblems(first), warnings, status: modelStatus(root) }
  const second = build({ root })
  if (first.text !== second.text) problems.push('two builds from the same objects differ; the build is not deterministic')

  const built = existsSync(p.model) ? read(p.model) : null
  if (built === null) problems.push(`${display(root, p.model)} is missing; run hj model build`)
  else if (built !== first.text) problems.push(`${display(root, p.model)} differs from the objects; run hj model build`)

  const list = loadObjects(p.modelSources)
  let names = null
  try { names = loadNames(p.modelSources) } catch (err) { problems.push(err.message) }
  if (!names) problems.push(`model/names.json is missing; run hj model names --write`)
  else {
    const c = checkNames(names, list)
    problems.push(...c.problems)
    warnings.push(...c.warnings)
  }
  if (strict) { problems.push(...warnings.splice(0)); }
  return { ok: problems.length === 0, problems, warnings, status: modelStatus(root) }
}

/**
 * The registry the objects imply. `write` puts it in model/names.json and commits the person folder; aliases already
 * in the file are kept (a person may add one); a change of a key or canonical name is reported, never hidden.
 */
export function modelNames(root, { write = false, dryRun = false } = {}) {
  const p = paths(root)
  const b = build({ root })
  if (b.problems?.length) throw new Error(`model: ${b.problems.length} problem(s):\n- ${b.problems.join('\n- ')}`)
  const list = loadObjects(p.modelSources)
  const expected = buildNames(list)
  let before = null
  try { before = loadNames(p.modelSources) } catch (err) { throw new Error(err.message) }
  // Keep an alias a person added to the registry; the objects are the source of the key and canonical name.
  mergeAliases(expected, before)
  const changed = JSON.stringify(before?.names ?? {}) !== JSON.stringify(expected.names)
  const file = display(root, namesPath(p.modelSources))
  if (write && !dryRun) {
    writeFileSync(namesPath(p.modelSources), `${JSON.stringify(expected, null, 2)}\n`)
    commitAll(root, 'model names', 'names.json')
  }
  return { ok: true, file, changed, written: Boolean(write) && !dryRun, dry_run: dryRun, names: expected }
}

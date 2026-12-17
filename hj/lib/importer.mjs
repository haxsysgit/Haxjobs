// Plan 022 slice 2: `hj import campaign`, the owner's old repo layout into a person folder.
//
// The source is a checkout with `hax.person.json` and the pre-Plan-021 layout; the target is a person folder made by
// `hj init`. For every path key in the source manifest the file or folder is copied to the target manifest's path for
// the same key, plus the campaign data no key names. Secrets are never copied, the live home is refused, and a second
// import needs --replace (the person's onboarding and history stay).
import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, join, relative, resolve, sep } from 'node:path'
import { NEVER_AT, NEVER_NAMED } from '../../harness/dsh/haxjobs/sandbox.mjs'
import { CODE_ROOT } from './code.mjs'
import { commitAll } from './git.mjs'
import { homeDir } from './home.mjs'
import { archiveInfo } from './root.mjs'

export const MARKER = 'campaign/imported.json'
const LIVE_HOME = join(homedir(), '.haxjobs')
// The campaign data the old layout kept but no path key names. Surfaces keeps its files except the two keys cover.
const EXTRA = ['campaign/network', 'campaign/sites', 'campaign/watch', 'campaign/positioning', 'campaign/surfaces', 'campaign/profiles.json']
const MAPPED_IN_SURFACES = new Set(['campaign/surfaces/DECISIONS.md', 'campaign/surfaces/policy.json'])

const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'))

function fail(message) {
  throw new Error(`import: ${message}`)
}

/** The path with every existing part resolved, so a symlink into the live home is seen for what it is. */
function realPath(dir) {
  let head = resolve(String(dir))
  const tail = []
  while (!existsSync(head)) {
    tail.unshift(basename(head))
    head = dirname(head)
  }
  try {
    return join(realpathSync(head), ...tail)
  } catch {
    return resolve(String(dir))
  }
}

/** Refuses the live home before anything is read or written. */
export function assertImportTarget(to) {
  if (!to) fail('needs a target person folder (--to <person folder>)')
  const target = realPath(to)
  const live = realPath(LIVE_HOME)
  if (target === live || target.startsWith(`${live}${sep}`)) fail(`writing into the live home is not allowed (live home: ${live})`)
  // Plan 035: an archived campaign fork is read-only; importing into it would start a third fork.
  const archived = archiveInfo(target)
  if (archived) fail(`the target campaign is archived read-only (Plan 035); the canonical campaign is at ${archived.canonical ?? 'the live person folder'}; import there only after an owner decision`)
  return target
}

/** A manifest with the paths this import reads and writes. */
function manifestOf(dir, what) {
  const file = join(dir, 'hax.person.json')
  if (!existsSync(file)) fail(`${what} has no hax.person.json: ${dir}`)
  let m
  try {
    m = readJson(file)
  } catch (err) {
    fail(`${what}'s hax.person.json cannot be read: ${err.message}`)
  }
  if (!m?.paths || typeof m.paths !== 'object') fail(`${what}'s hax.person.json names no paths`)
  return m
}

/** The sandbox's own never-copy rules, against a path relative to the source root. */
export function importable(rel) {
  const path = rel.split(sep).join('/')
  if (path.split('/').some((part) => NEVER_NAMED.has(part))) return false
  return !NEVER_AT.some((n) => path === n || path.startsWith(`${n}/`))
}

/** Every copy this import would make: [{ key, from, to, rel }], and what it skips. */
function planCopies(from, to, fromManifest, toManifest) {
  const copied = []
  const skipped = []
  const add = (key, srcRel, destRel) => {
    if (!srcRel || !destRel) {
      skipped.push(key)
      return
    }
    const src = join(from, srcRel)
    const dest = join(to, destRel)
    if (!importable(srcRel)) {
      skipped.push(key)
      return
    }
    if (!existsSync(src)) {
      skipped.push(`${key} (missing)`)
      return
    }
    if (destRel === 'campaign/surfaces' || srcRel === 'campaign/surfaces') {
      // The two key-covered files are copied by their own keys; everything else in surfaces comes along.
      copied.push({ key, from: src, to: dest, rel: srcRel, skip: [...MAPPED_IN_SURFACES] })
      return
    }
    copied.push({ key, from: src, to: dest, rel: srcRel })
  }
  for (const key of Object.keys(fromManifest.paths)) add(key, fromManifest.paths[key], toManifest.paths[key])
  for (const rel of EXTRA) add(rel, rel, rel)
  return { copied, skipped }
}

function copyOne(entry, to) {
  mkdirSync(dirname(entry.to), { recursive: true })
  if (entry.rel === 'campaign/surfaces') {
    cpSync(entry.from, entry.to, {
      recursive: true,
      filter: (src) => {
        const rel = relative(entry.from, src).split(sep).join('/')
        const abs = rel ? `${entry.rel}/${rel}` : entry.rel
        return rel === '' || (!MAPPED_IN_SURFACES.has(abs) && importable(abs))
      },
    })
    return
  }
  cpSync(entry.from, entry.to, {
    recursive: true,
    filter: (src) => {
      const rel = relative(entry.from, src).split(sep).join('/')
      return rel === '' || importable(join(entry.rel, rel))
    },
  })
}

/**
 * Copies an old-layout campaign into a person folder.
 *   { copied: string[], skipped: string[], built: boolean, commit: string|null, dry_run?: true }
 */
export function importCampaign({ from, to, replace = false, dryRun = false } = {}) {
  if (!from) fail('needs a source folder (--from <old checkout>)')
  const target = assertImportTarget(to)
  const source = resolve(String(from))
  if (!existsSync(source)) fail(`the source folder is not there: ${source}`)
  if (realPath(source) === target) fail('the source and the target are the same folder')
  const fromManifest = manifestOf(source, 'the source')
  const toManifest = manifestOf(target, 'the target')
  if (existsSync(join(target, MARKER)) && !replace) {
    fail(`${target} already holds an import; pass --replace to import again (its onboarding and history are kept)`)
  }
  const plan = planCopies(source, target, fromManifest, toManifest)
  const copied = plan.copied.map((e) => e.key)
  if (dryRun) return { copied, skipped: plan.skipped, built: false, commit: null, dry_run: true }
  for (const entry of plan.copied) copyOne(entry, target)

  writeFileSync(join(target, MARKER), `${JSON.stringify({
    schema: 'hax.import/1',
    from: source,
    at: new Date().toISOString(),
    replaces: replace ? 'a previous import' : null,
  }, null, 2)}\n`)

  // The model the old layout kept at the root and under model/ must build with this code before anything is committed.
  // A build that differs (the old code filled fields this one fills differently) is rebuilt from the copied objects.
  let built = false
  let rebuilt = false
  if (existsSync(join(target, 'model', 'model.json'))) {
    // Plan 028: an old model is brought to the current schema before it is built; the migration writes the names.
    const migrate = spawnSync(process.execPath, [join(CODE_ROOT, 'hj', 'bin', 'hj.mjs'), 'model', 'migrate'], {
      cwd: target,
      env: { ...process.env },
      encoding: 'utf8',
    })
    if (migrate.status !== 0) fail(`the model migration failed (status ${migrate.status}${migrate.error ? `: ${migrate.error.message}` : ''}):\n${(migrate.stdout + migrate.stderr).trim()}`)
    const runBuild = (flag) => spawnSync(process.execPath, [join(CODE_ROOT, 'hj', 'bin', 'hj.mjs'), 'model', 'build', ...flag], {
      cwd: target,
      env: { ...process.env },
      encoding: 'utf8',
    })
    let run = runBuild(['--check'])
    if (run.status !== 0) {
      run = runBuild(['--force'])
      if (run.status !== 0) fail(`the model build failed (status ${run.status}${run.error ? `: ${run.error.message}` : ''}):\n${(run.stdout + run.stderr).trim()}`)
      rebuilt = true
    }
    built = true
  }
  // The folder's home is two levels up when it is <home>/people/<id>; the commit's person-repo check needs it.
  const home = basename(dirname(target)) === 'people' ? dirname(dirname(target)) : homeDir()
  const commit = commitAll(target, 'import', `campaign from ${basename(source)}`, home)
  return { copied, skipped: plan.skipped, built, rebuilt, commit: commit ?? null }
}

/** The lines `hj import` prints. */
export function asImportText(r) {
  if (r.dry_run) return `dry run: would copy ${r.copied.length} paths into the person folder; nothing written`
  return [
    `imported ${r.copied.length} paths${r.skipped.length ? `, skipped ${r.skipped.join(', ')}` : ''}`,
    r.built ? (r.rebuilt ? 'the model was rebuilt from the copied objects' : 'the model builds') : 'no model to build',
    r.commit ? `committed: ${r.commit}` : 'nothing to commit',
  ].join('\n')
}

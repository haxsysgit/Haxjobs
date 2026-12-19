// Plan 022 slice 1: the two fixtures every later layer is tested on, made from nothing.
//
//   node lab/fixtures/make.mjs new-person --home <dir>     Sam Okafor, at onboarding state reading with one CV
//   node lab/fixtures/make.mjs owner --home <dir>          (slice 2) a copy of the owner's campaign as a person folder
//
// A fixture home must never be the live home (~/.haxjobs). The maker refuses it before writing anything.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { dirname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { commitAll } from '../../hj/lib/git.mjs'
import { initPerson } from '../../hj/lib/init.mjs'
import { importCampaign } from '../../hj/lib/importer.mjs'

const FIXTURES = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(FIXTURES, '..', '..')
const HJ = join(ROOT, 'hj', 'bin', 'hj.mjs')
const LIVE_HOME = join(homedir(), '.haxjobs')

/** The same rule for every fixture: never the live home, and never inside it. */
export function assertFixtureHome(home) {
  const target = resolve(String(home ?? ''))
  const live = resolve(LIVE_HOME)
  if (!home) throw new Error('fixture: a home folder is needed')
  if (target === live || target.startsWith(`${live}${sep}`)) {
    throw new Error(`fixture: making one in the live home is not allowed (live home: ${live})`)
  }
  return target
}

/** Runs one hj command from inside the person folder, so the nearest manifest is the fixture's, never the repo's. */
export function runHj(args, home, { cwd, input } = {}) {
  if (!cwd) throw new Error('fixture: runHj needs the person folder as its cwd')
  return execFileSync(process.execPath, [HJ, ...args], {
    cwd,
    env: { ...process.env, HAXJOBS_HOME: home },
    encoding: 'utf8',
    input,
    stdio: ['pipe', 'pipe', 'pipe'],
  })
}

/** A fictional person made from the CV, at onboarding state reading with one document and its history. */
export function makeNewPerson({ home } = {}) {
  const target = assertFixtureHome(home)
  const made = initPerson('Sam Okafor', { home: target, id: 'sam-okafor' })
  const cv = join(FIXTURES, 'new-person', 'cv.md')
  runHj(['document', 'add', cv, '--what', 'The CV, written for the fixture'], target, { cwd: made.dir })
  runHj(['document', 'text', 'cv.md'], target, { cwd: made.dir })
  // The CLI does not commit like the MCP tools do; the fixture keeps the history the folder would have.
  commitAll(made.dir, 'document_add', 'cv.md', target)
  return { home: target, person: made.id, folder: made.dir }
}

/** The owner's campaign as a fixture person: a copy made at run time, never committed. */
export function makeOwner({ home, from = process.env.HAXJOBS_CAMPAIGN_SOURCE } = {}) {
  if (!from) throw new Error('fixture: makeOwner needs a campaign folder; pass { from } or set HAXJOBS_CAMPAIGN_SOURCE')
  const target = assertFixtureHome(home)
  const made = initPerson('Sam Okafor', { home: target, id: 'sam-campaign' })
  const imported = importCampaign({ from, to: made.dir })
  return { home: target, person: made.id, folder: made.dir, imported }
}

function main(argv) {
  const [what, ...rest] = argv
  const homeAt = rest.indexOf('--home')
  const home = homeAt >= 0 ? rest[homeAt + 1] : null
  if (homeAt < 0 || !home) {
    console.error('usage: node lab/fixtures/make.mjs new-person|owner --home <dir> [--from <old checkout>]')
    process.exit(2)
  }
  const fromAt = rest.indexOf('--from')
  const from = fromAt >= 0 ? rest[fromAt + 1] : undefined
  if (what === 'new-person') {
    const made = makeNewPerson({ home })
    console.log(made.folder)
    return
  }
  if (what === 'owner') {
    const made = makeOwner({ home, ...(from ? { from } : {}) })
    console.log(made.folder)
    return
  }
  console.error(`unknown fixture "${what ?? ''}"; today: new-person, owner`)
  process.exit(2)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2))

// snapshot.mjs: put the Haxjobs profile's own settings into the repo (Plan 017a S2), so every change Creator mode
// makes to the app's profile is a git diff.
//
//   node harness/dsh/haxjobs/snapshot.mjs
//
// It reads `cordis.patch.yml` and `package.json` from the Haxjobs profile folder and writes both into
// `harness/dsh/haxjobs/profile/`. The secret check is the HaxJobs bundle's own (`../hax/snapshot.mjs`), so a value
// that would stop a HaxJobs snapshot stops this one too. A folder not named exactly `Haxjobs` is refused before any
// file is read, so the HaxJobs profile the owner builds from can never be copied here.
//
// Which profile: `--profile <dir>`, then HAXJOBS_PROFILE_DIR, then the HaxJobs DSH home's `profiles/Haxjobs`. Unlike the
// HaxJobs snapshot it ignores DSH_PROFILE_DIR: the workbench that runs this
// script is booted in HaxJobs, so the booted profile is the wrong one.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { scan, FILES } from '@haxjobs/dsh-hax/snapshot.mjs'
import { haxjobsDshHome } from '@haxjobs/dsh-runtime/bin/dsh-home.mjs'

export { scan, FILES }
export const PROFILE = 'Haxjobs'

const here = dirname(fileURLToPath(import.meta.url))
const DEFAULT_OUT = join(here, 'profile')
const REPO = resolve(here, '..', '..', '..')

export function snapshot({ profileDir, outDir = DEFAULT_OUT } = {}) {
  const findings = []
  const contents = new Map()
  for (const name of FILES) {
    const source = join(profileDir, name)
    if (!existsSync(source)) {
      findings.push({ file: source, line: 0, why: 'this settings file is missing from the profile' })
      continue
    }
    let text = readFileSync(source, 'utf8')
    // The links are written as a placeholder: the folder the code is in belongs to one computer, not to the code.
    if (name === 'package.json') text = text.replaceAll(REPO, '{{HAXJOBS_ROOT}}')
    contents.set(name, text)
    findings.push(...scan(text, source))
  }
  // Nothing is written until both files are known to be clean.
  if (findings.length > 0) return { ok: false, written: [], findings }
  mkdirSync(outDir, { recursive: true })
  const written = []
  for (const name of FILES) {
    const target = join(outDir, name)
    writeFileSync(target, contents.get(name))
    written.push(target)
  }
  return { ok: true, written, findings: [] }
}

export function resolveProfileDir({ argv = [], env = process.env, home = homedir() } = {}) {
  const flag = argv.indexOf('--profile')
  if (flag !== -1 && argv[flag + 1]) return resolve(argv[flag + 1])
  if (env.HAXJOBS_PROFILE_DIR) return resolve(env.HAXJOBS_PROFILE_DIR)
  return join(haxjobsDshHome({ env, home }), 'profiles', PROFILE)
}

const outDirFrom = (argv) => {
  const flag = argv.indexOf('--out')
  return flag !== -1 && argv[flag + 1] ? resolve(argv[flag + 1]) : DEFAULT_OUT
}

export function main(argv = process.argv.slice(2), { env = process.env, log = console.log, error = console.error } = {}) {
  const profileDir = resolveProfileDir({ argv, env })
  // Exact name: "haxjobs" or "HaxjobsX" are not Haxjobs.
  if (basename(profileDir) !== PROFILE) {
    error(`snapshot: ${profileDir} is not the ${PROFILE} profile folder; nothing written.`)
    return 2
  }
  const result = snapshot({ profileDir, outDir: outDirFrom(argv) })
  if (!result.ok) {
    for (const finding of result.findings) error(`snapshot: ${finding.file}:${finding.line}: ${finding.why}`)
    error('snapshot: nothing written.')
    return 1
  }
  log(`snapshot: read ${profileDir}`)
  for (const file of result.written) log(`wrote ${file}`)
  return 0
}

const isMain = process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) process.exitCode = main()

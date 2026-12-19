// snapshot.mjs: put the HaxJobs profile's own settings into the bundle (HaxJobs Plan 007,
// slice 2), so every change made in the app is a git diff Claude and the owner can read.
//
//   node harness/dsh/hax/snapshot.mjs
//
// It reads `cordis.patch.yml` and `package.json` from the HaxJobs profile folder and writes both
// into `harness/dsh/hax/profile/`. If either file holds anything that looks like a key,
// token, password, secret or phone number it writes nothing at all, names the file and the
// line, and exits with code 1.
//
// Which profile: `--profile <dir>`, then HAX_PROFILE_DIR, then the booted DSH_PROFILE_DIR,
// then `$DSH_HOME/profiles/HaxJobs` (or `~/.dsh/profiles/HaxJobs`). A folder whose name is not
// `HaxJobs` is refused before any file is read, so `desktop` and `web` can never be copied.
// The profile was called `Hax` until the owner renamed it on 2026-11-04.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const FILES = ['cordis.patch.yml', 'package.json']
export const PROFILE = 'HaxJobs'

const here = dirname(fileURLToPath(import.meta.url))
const DEFAULT_OUT = join(here, 'profile')
// Local package links in a snapshotted profile are written as a placeholder so the public repository
// carries no machine-specific checkout path.
const REPO = resolve(here, '..', '..', '..')

// One finding per line at most: the first check that matches is the one reported.
const LINE_CHECKS = [
  { why: 'a key that starts with sk-', re: /\bsk-[A-Za-z0-9_-]{8,}/ },
  { why: 'a GitHub token', re: /\b(?:gh[pousr]_[A-Za-z0-9]{10,}|github_pat_[A-Za-z0-9_]{10,})/ },
  { why: 'a Slack token', re: /\bxox[baprs]-[A-Za-z0-9-]{8,}/ },
  { why: 'an AWS access key id', re: /\bAKIA[0-9A-Z]{12,}\b/ },
  { why: 'a JSON web token', re: /\beyJ[\w-]{6,}\.[\w-]{6,}\.[\w-]{6,}/ },
  { why: 'a private key block', re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/i },
  {
    why: 'a labelled password, secret or token',
    re: /\b(?:password|passwd|secret|api[_-]?key|apikey|token|credentials?|private[_-]?key|auth[_-]?token)\b["']?\s*[:=]\s*["']?\S/i,
  },
  { why: 'a value with 32 or more letters and digits in a row', re: /\b[A-Za-z0-9_+=]{32,}\b/ },
]

const PHONE_LIKE = /\+?\d[\d ()-]{8,}\d/g
const digits = (text) => (text.match(/\d/g) || []).length

// A phone-like number needs at least nine digits, so dates such as 2026-11-04 stay readable.
export function phoneIn(line) {
  for (const match of line.matchAll(PHONE_LIKE)) if (digits(match[0]) >= 9) return match[0]
  return null
}

export function scan(text, file = '<text>') {
  const findings = []
  const rows = String(text ?? '').split(/\r?\n/)
  for (let index = 0; index < rows.length; index += 1) {
    const line = rows[index]
    const hit = LINE_CHECKS.find((check) => check.re.test(line))
    if (hit) findings.push({ file, line: index + 1, why: hit.why })
    else if (phoneIn(line)) findings.push({ file, line: index + 1, why: 'a phone-like number' })
  }
  return findings
}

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
    if (name === 'package.json') text = text.replaceAll(REPO, '{{HAXJOBS_ROOT}}')
    contents.set(name, text)
    findings.push(...scan(text, source))
  }
  // Nothing is written until both files are known to be clean, so a failure never leaves
  // half a profile in the bundle.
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
  if (env.HAX_PROFILE_DIR) return resolve(env.HAX_PROFILE_DIR)
  if (env.DSH_PROFILE_DIR) return resolve(env.DSH_PROFILE_DIR)
  return resolve(env.DSH_HOME || join(home, '.dsh'), 'profiles', PROFILE)
}

const outDirFrom = (argv) => {
  const flag = argv.indexOf('--out')
  return flag !== -1 && argv[flag + 1] ? resolve(argv[flag + 1]) : DEFAULT_OUT
}

export function main(argv = process.argv.slice(2), { env = process.env, log = console.log, error = console.error } = {}) {
  const profileDir = resolveProfileDir({ argv, env })
  if (basename(profileDir).toLowerCase() !== PROFILE.toLowerCase()) {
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

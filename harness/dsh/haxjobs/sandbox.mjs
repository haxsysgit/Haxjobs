// sandbox.mjs: the copy of the campaign Hax works in from HaxJobs (Plan 017b S2).
//
//   node harness/dsh/haxjobs/sandbox.mjs make              # first time
//   node harness/dsh/haxjobs/sandbox.mjs status            # when it was made, and what Hax changed in it
//   node harness/dsh/haxjobs/sandbox.mjs refresh           # a fresh copy; refused while the copy has changes
//   node harness/dsh/haxjobs/sandbox.mjs refresh --discard # a fresh copy, dropping those changes
//
// Root 017's data rule: the app reads the real campaign and writes only to a throwaway copy. HaxJobs' bundle points
// Hax's tools here (`mcp-hj` and `hax-activity`, cordis.patch.yml) and switches its browser rows off, so a task run
// from HaxJobs changes this copy and nothing else, and cannot send or submit.
//
// The copy is the repo without `.git`, `node_modules`, `logs`, the whole mail store, secrets folders/files and `.env`
// files, then `git init` with a baseline commit, so `git -C ~/.dsh/haxjobs-sandbox/ws status` shows exactly what Hax
// changed. `AGENTS.local.md` in the copy (read by the Hax preset as its local instruction file) tells Hax where it is.
// `SANDBOX.json` beside the copy says when it was made and from which commit. The only target is
// `~/.dsh/haxjobs-sandbox/ws`; any other is refused.
//
// Dev and live (Plan 020): the copy is the live checkout's campaign with the dev worktree's code laid over it. Data
// comes from `dataRoot` (the repo's main worktree, the live checkout, where the real search is); the code paths in
// CODE come from `root` (the checkout this file is in, the dev worktree when Dev runs). So Hax in Dev runs the code
// being built, on today's copy of the real search. hj's packages are linked from the code checkout, read-only.
//
// `lab/dsh-test/make-workspace.sh` (hj try) is not used: it still copies `campaign/ledger.jsonl`, renamed on
// 2026-11-15, and leaves out most of the campaign.
import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

export const SANDBOX_DIR = join(homedir(), '.dsh', 'haxjobs-sandbox')
export const WS = join(SANDBOX_DIR, 'ws')
const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')

// Left out by name anywhere in the tree: tooling and secret env files (Plan 041 P0-9).
export const NEVER_NAMED = new Set(['.git', 'node_modules', '.env', '.secrets.env', 'secrets.env'])
/** Whether one path segment is a never-copied name: an env file or a secret file. */
export function neverNamed(part) {
  return NEVER_NAMED.has(part) || String(part).startsWith('.env.')
}
// Left out by path from the repo root (a folder takes everything under it).
export const NEVER_AT = [
  'logs',
  'campaign/mail',
  'campaign/secrets',
  'secrets',
  '.claude/settings.local.json',
  '.claude/hooks/redact.local.txt',
  'AGENTS.local.md',
]

/** The code laid over the data copy, from the code checkout (Plan 020). Everything else is the live campaign. */
export const CODE = ['hj', 'harness', 'campaign/bin', '.agents', 'AGENTS.md']

/** The repo's main worktree (the live checkout), or root itself when it is not a worktree. */
export function liveRoot(root = REPO) {
  try {
    const common = execFileSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
    return dirname(common)
  } catch { return root }
}

/** Whether a repo-relative path goes into the copy. */
export function shouldCopy(rel) {
  const parts = String(rel).split(/[\\/]/).filter(Boolean)
  if (parts.some(neverNamed)) return false
  const path = parts.join('/')
  return !NEVER_AT.some((n) => path === n || path.startsWith(`${n}/`))
}

/** Copies src into dest (dest must not exist), keeping only what shouldCopy allows. */
export function copyTree(src, dest) {
  cpSync(src, dest, {
    recursive: true,
    dereference: false,
    filter: (from) => {
      const rel = relative(src, from)
      return rel === '' || shouldCopy(rel.split(sep).join('/'))
    },
  })
}

export function assertTarget(ws) {
  if (resolve(ws) !== WS) throw new Error(`sandbox: the only target is ${WS}, not ${ws}`)
}

/** The local instruction file the Hax preset reads in the copy. */
export function localNote({ ws, madeAt, commit }) {
  return `# You are in HaxJobs' sandbox

This folder is a copy of the campaign at ${ws}, made ${madeAt} from commit ${commit}. Everything you change stays in
this copy. The real campaign is not read or written from this session, and nothing is sent, submitted or published:
there is no browser here, and a send or a submit is out of scope for any task run from HaxJobs.

Work as you would on the real campaign, with its rules (AGENTS.md and the person's pack). Before you start a task,
list its steps with todo_write, and keep the list current as you work: HaxJobs shows that list to the owner as the
task's steps, and the tool calls between two updates as what you did under the step in progress. When the owner
changes the steps not yet run, he sends you the new list; rewrite your list to match before you carry on.
`
}

function git(args, cwd) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
}

/** Makes the copy. Options: root (the repo), ws (the target), now, check (the target check; tests replace it). */
export function make({ root = REPO, dataRoot = root, ws = WS, now = new Date(), check = assertTarget } = {}) {
  check(ws)
  if (existsSync(ws)) throw new Error(`sandbox: ${ws} exists; use refresh`)
  let commit = 'unknown'
  try { commit = git(['rev-parse', '--short', 'HEAD'], root) } catch {}
  const madeAt = now.toISOString().replace(/\.\d+Z$/, 'Z')
  mkdirSync(dirname(ws), { recursive: true })
  copyTree(dataRoot, ws)
  if (resolve(dataRoot) !== resolve(root)) {
    for (const c of CODE) {
      rmSync(join(ws, c), { recursive: true, force: true })
      if (existsSync(join(root, c))) copyTree(join(root, c), join(ws, c))
    }
    // PERSON.md is generated: rebuild it with the code laid over, from the pack copied with the data (Plan 020).
    const lib = join(ws, 'hj', 'lib', 'instructions.mjs')
    if (existsSync(lib)) execFileSync(process.execPath, ['--input-type=module', '-e', `import { instructions } from ${JSON.stringify(lib)}; instructions(${JSON.stringify(ws)}, { write: true })`])
  }
  if (existsSync(join(root, 'hj', 'node_modules')) && !existsSync(join(ws, 'hj', 'node_modules'))) symlinkSync(join(root, 'hj', 'node_modules'), join(ws, 'hj', 'node_modules'), 'dir')
  writeFileSync(join(ws, 'AGENTS.local.md'), localNote({ ws, madeAt, commit }))
  git(['init', '-q'], ws)
  git(['add', '-A'], ws)
  git(['-c', 'user.name=HaxJobs sandbox', '-c', 'user.email=sandbox@invalid', '-c', 'commit.gpgsign=false', 'commit', '-q', '-m', `baseline: the campaign at ${commit}, ${madeAt}`], ws)
  const meta = { made_at: madeAt, source_commit: commit, source_root: root, data_root: dataRoot, ws }
  writeFileSync(join(dirname(ws), 'SANDBOX.json'), `${JSON.stringify(meta, null, 2)}\n`)
  return meta
}

/** When the copy was made, and the files Hax changed in it since (git status --short). */
export function status({ ws = WS, check = assertTarget } = {}) {
  check(ws)
  if (!existsSync(ws)) return { exists: false, ws, changed: [] }
  let meta = {}
  try { meta = JSON.parse(readFileSync(join(dirname(ws), 'SANDBOX.json'), 'utf8')) } catch {}
  const out = git(['status', '--short', '--untracked-files=all'], ws)
  const changed = out ? out.split('\n').map((l) => l.trim().replace(/\s+/, ' ')) : []
  return { exists: true, ws, ...meta, changed }
}

/** A fresh copy. Refused while the copy has changes, unless discard is set. */
export function refresh({ root = REPO, dataRoot = root, ws = WS, now = new Date(), check = assertTarget, discard = false } = {}) {
  check(ws)
  // With discard, a copy left half-made (no .git after a refresh that stopped) is replaced, not read.
  const st = discard ? { exists: false, changed: [] } : status({ ws, check })
  if (st.exists && st.changed.length && !discard) {
    throw new Error(`sandbox: the copy has ${st.changed.length} changes (see status); refresh --discard drops them`)
  }
  rmSync(ws, { recursive: true, force: true })
  return make({ root, dataRoot, ws, now, check })
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [cmd, ...rest] = process.argv.slice(2)
  try {
    const dataRoot = liveRoot()
    if (cmd === 'make') console.log(JSON.stringify(make({ dataRoot }), null, 2))
    else if (cmd === 'refresh') console.log(JSON.stringify(refresh({ dataRoot, discard: rest.includes('--discard') }), null, 2))
    else if (cmd === 'status' || !cmd) console.log(JSON.stringify(status(), null, 2))
    else throw new Error(`sandbox: unknown command "${cmd}" (make, status, refresh [--discard])`)
  } catch (error) {
    console.error(error.message)
    process.exit(1)
  }
}

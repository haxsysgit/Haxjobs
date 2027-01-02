// A person folder's own history (Plan 021): local only, never pushed, so every write has an undo.
//
// Only folders under the app's home are committed to. The campaign repo is a git repository
// too, and a tool must never commit into it: its history is the owner's, one commit per slice.
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { homeDir, isUnderHome } from './home.mjs'
import { MANIFEST } from './person.mjs'

const GIT = 'git'

// Plan 041 P0-9: secrets, mail and env files must never be committed into a person's own history. Files may still live
// on disk (for the tools that read them); the commit path stages them with `add -A`, then unstages any matching path.
const SENSITIVE = [
  /^campaign\/mail(?:\/|$)/,
  /^campaign\/secrets(?:\/|$)/,
  /^secrets(?:\/|$)/,
  /(?:^|\/)\.secrets\.env$/,
  /(?:^|\/)secrets\.env$/,
  /(?:^|\/)\.env(?:\.|$)/,
]
const sensitive = (path) => SENSITIVE.some((rx) => rx.test(String(path)))

/** Runs git in `dir`; returns { ok, out, err }. Never throws for a missing git. */
function git(dir, args) {
  const r = spawnSync(GIT, ['-C', dir, ...args], { encoding: 'utf8' })
  return { ok: r.status === 0, out: (r.stdout ?? '').trim(), err: (r.stderr ?? '').trim(), status: r.status }
}

/** Whether a folder is a person folder with its own history (set up by `hj init`). */
export function isPersonRepo(root, home = homeDir()) {
  if (!isUnderHome(root, home)) return false
  if (!existsSync(join(root, MANIFEST)) || !existsSync(join(root, '.git'))) return false
  return git(root, ['rev-parse', '--is-inside-work-tree']).out === 'true'
}

/** The working tree's state, as `git status --porcelain` prints it. */
export function status(root, home = homeDir()) {
  if (!isPersonRepo(root, home)) return null
  return git(root, ['status', '--porcelain']).out
}

/** The commit message for one write: the tool, then what it did, on one line with no house-style breaks. */
export function message(tool, what = '') {
  const text = String(what).replace(/[\r\n]+/g, ' ').replace(/—/g, ',').replace(/\s+/g, ' ').trim()
  const cut = text.length > 100 ? `${text.slice(0, 97)}...` : text
  return `hj: ${tool}${cut ? ` ${cut}` : ''}`
}

/** Commits everything that changed, when anything did. Returns the commit's subject or null. */
export function commitAll(root, tool, what = '', home = homeDir()) {
  if (process.env.HJ_NO_HISTORY === '1') return null
  if (!isPersonRepo(root, home)) return null
  const before = git(root, ['status', '--porcelain'])
  if (!before.ok || !before.out) return null
  const add = git(root, ['add', '-A'])
  if (!add.ok) return null
  // Unstage any sensitive paths: `add -A` would otherwise stage new or already-tracked mail records and env files.
  const staged = git(root, ['diff', '--cached', '--name-only', '-z'])
  const bad = staged.out.split('\0').filter((p) => p && sensitive(p))
  if (bad.length) git(root, ['reset', '-q', '--', ...bad])
  const subject = message(tool, what)
  const commit = git(root, ['commit', '-q', '-m', subject])
  if (!commit.ok) return null
  return subject
}

/** Commits only when the tree changed since `before` (a status string from `status()`). */
export function commitSince(root, before, tool, what = '', home = homeDir()) {
  if (process.env.HJ_NO_HISTORY === '1') return null
  if (!isPersonRepo(root, home)) return null
  if (before === null || before === undefined) return null
  if (status(root, home) === before) return null
  return commitAll(root, tool, what, home)
}

/** Which of the named relative paths hold tracked files in the person's repo; read-only. */
export function trackedPaths(root, paths, home = homeDir()) {
  const rel = [...new Set((paths ?? []).map(String).filter(Boolean))]
  if (!rel.length || !isPersonRepo(root, home)) return []
  const listed = git(root, ['--literal-pathspecs', 'ls-files', '--', ...rel])
  if (!listed.ok) return []
  const files = listed.out.split('\n').filter(Boolean)
  return rel.filter((path) => files.some((file) => file === path || file.startsWith(`${path}/`)))
}

/**
 * Commits only the named paths, including ones already removed from the working tree, and leaves every other change
 * in the person folder untouched. Returns { committed, subject, paths, tracked, reason, error }. `paths` and `tracked`
 * are the tracked paths it considered; `reason` says why nothing was committed when it was not.
 */
export function commitPaths(root, paths, tool, what = '', home = homeDir()) {
  const rel = [...new Set((paths ?? []).map(String).filter(Boolean))]
  const subject = message(tool, what)
  const out = { committed: false, subject, paths: [], tracked: [], reason: null, error: null }
  if (!rel.length) { out.reason = 'no paths'; return out }
  if (process.env.HJ_NO_HISTORY === '1') { out.reason = 'history off'; return out }
  if (!isPersonRepo(root, home)) { out.reason = 'not a person repo'; return out }
  if (rel.some((path) => sensitive(path))) { out.reason = 'sensitive path refused'; return out }
  const tracked = trackedPaths(root, rel, home)
  out.tracked = tracked
  out.paths = tracked
  if (!tracked.length) { out.reason = 'nothing tracked'; return out }
  const add = git(root, ['--literal-pathspecs', 'add', '-A', '--', ...tracked])
  if (!add.ok) { out.error = `git add failed: ${add.err || 'unknown error'}`; return out }
  const staged = git(root, ['--literal-pathspecs', 'diff', '--cached', '--quiet', '--', ...tracked])
  if (staged.status === 0) { out.reason = 'nothing staged'; return out }
  const commit = git(root, ['--literal-pathspecs', 'commit', '-q', '-m', subject, '--', ...tracked])
  if (!commit.ok) {
    git(root, ['--literal-pathspecs', 'reset', '-q', '--', ...tracked])
    out.error = `git commit failed: ${commit.err || 'unknown error'}`
    return out
  }
  out.committed = true
  return out
}

/** Makes a folder a repository with its own identity and one first commit. Refuses outside the app's home. */
export function initRepo(root, { subject = 'hj: init', home = homeDir() } = {}) {
  if (!isUnderHome(root, home)) throw new Error(`git: ${root} is not under the app's home folder, so it keeps no history of its own`)
  const init = git(root, ['init', '-q'])
  if (!init.ok) throw new Error(`git: could not make ${root} a repository: ${init.err || 'git init failed'}`)
  git(root, ['config', 'user.name', 'HaxJobs'])
  git(root, ['config', 'user.email', 'haxjobs@localhost'])
  git(root, ['add', '-A'])
  const commit = git(root, ['commit', '-q', '-m', subject])
  if (!commit.ok && !git(root, ['rev-parse', '--verify', 'HEAD']).ok) {
    throw new Error(`git: could not make the first commit in ${root}: ${commit.err || 'git commit failed'}`)
  }
  return subject
}

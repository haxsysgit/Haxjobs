// Plan 035: snapshot and restore a campaign folder. A snapshot is a full copy of the person folder (without tmp/) plus a
// snapshot.json manifest with file hashes and a tree digest. Restore only writes into a new or empty folder, so it can
// never silently overwrite a live campaign.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, join, relative, resolve, sep } from 'node:path'
import crypto from 'node:crypto'
import { paths, archiveInfo } from '../root.mjs'
import { leaseAcquire, leaseRelease } from './lease.mjs'

export const SNAPSHOT_SCHEMA = 'hax.snapshot/1'
const toPosix = (p) => p.split(sep).join('/')
const sha = (text) => crypto.createHash('sha256').update(text).digest('hex')

// Plan 041 P0-9: mail, secrets and env files never go into a snapshot (the same classes the sandbox leaves out).
const NEVER_NAMES = new Set(['.env', '.secrets.env', 'secrets.env'])
const NEVER_AT = ['campaign/mail', 'campaign/secrets', 'secrets']
const neverNamed = (part) => NEVER_NAMES.has(part) || part.startsWith('.env.')

/** Whether a person-relative path is left out of a data snapshot. Exported for the guard tests. */
export function shouldSnapshotCopy(rel) {
  const path = toPosix(String(rel)).replace(/^\.?\//, '')
  if (!path) return true
  const parts = path.split('/').filter(Boolean)
  if (parts.some(neverNamed)) return false
  // A snapshot is data, not a repo copy: .git can hold old tracked mail records and history; the person folder's
  // working files (minus mail/secrets) are the backup, and .git stays out of any copy that leaves the machine.
  if (parts.includes('.git')) return false
  if (parts.includes('node_modules')) return false
  if (path === 'tmp' || path.startsWith('tmp/')) return false
  if (path === 'state/data.lease.json' || path.startsWith('state/data.lease.json.')) return false
  return !NEVER_AT.some((n) => path === n || path.startsWith(`${n}/`))
}

function walk(dir, base = dir, out = []) {
  for (const ent of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (ent.name === 'tmp' || ent.name === 'node_modules') continue
    const abs = join(dir, ent.name)
    if (ent.isDirectory()) walk(abs, base, out)
    else if (ent.isFile()) out.push(toPosix(relative(base, abs)))
  }
  return out
}
const treeDigest = (dir, files) => sha(files.map((f) => `${f}\0${sha(readFileSync(join(dir, f)))}`).join('\n'))

export function snapshotCampaign(root, { to = null, now = new Date(), label = null } = {}) {
  const p = paths(root)
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z')
  const home = process.env.HAXJOBS_HOME && process.env.HAXJOBS_HOME.trim() ? process.env.HAXJOBS_HOME : join(homedir(), '.haxjobs')
  const target = to ? resolve(to) : join(home, 'backups', `${p.person.id}-${stamp}${label ? `-${label}` : ''}`)
  if (existsSync(target) && readdirSync(target).length) throw new Error(`snapshot: ${target} already exists and is not empty`)
  // Hold the data lease while copying so no writer can change the campaign mid-snapshot. An archived fork is read-only
  // already, so it needs no lease (and its guard would refuse one).
  const leased = !archiveInfo(root)
  const holder = 'data-snapshot'
  if (leased) leaseAcquire(root, { holder, model: 'hj', ttlMinutes: 5, reason: 'snapshot', now })
  try {
  mkdirSync(target, { recursive: true })
  cpSync(root, target, { recursive: true, filter: (src) => {
    const rel = toPosix(relative(root, src))
    if (!rel) return true
    return shouldSnapshotCopy(rel)
  } })
  const files = walk(target)
  const key = {
    timeline: existsSync(join(target, 'campaign/timeline.jsonl')) ? sha(readFileSync(join(target, 'campaign/timeline.jsonl'))) : null,
    model: existsSync(join(target, 'model/build.json')) ? sha(readFileSync(join(target, 'model/build.json'))) : null,
    bank: existsSync(join(target, 'bank.json')) ? sha(readFileSync(join(target, 'bank.json'))) : null,
    rules: existsSync(join(target, 'campaign/person-rules.md')) ? sha(readFileSync(join(target, 'campaign/person-rules.md'))) : null,
  }
  const manifest = {
    schema: SNAPSHOT_SCHEMA, at: now.toISOString().replace(/\.\d{3}Z$/, 'Z'), source: root, person: p.person.id, campaign: p.campaign.id,
    from: basename(root), files: files.length, key, tree_digest: treeDigest(target, files),
  }
  writeFileSync(join(target, 'snapshot.json'), JSON.stringify(manifest, null, 2) + '\n')
  return { ok: true, dir: target, ...manifest }
  } finally {
    if (leased) { try { leaseRelease(root, { holder }) } catch { /* never mask the snapshot error */ } }
  }
}

export function verifySnapshot(dir) {
  const file = join(dir, 'snapshot.json')
  if (!existsSync(file)) throw new Error(`snapshot: ${dir} has no snapshot.json`)
  const m = JSON.parse(readFileSync(file, 'utf8'))
  if (m.schema !== SNAPSHOT_SCHEMA) throw new Error(`snapshot: unknown schema ${JSON.stringify(m.schema)}`)
  const files = walk(dir).filter((f) => f !== 'snapshot.json')
  const digest = treeDigest(dir, files)
  return { ok: digest === m.tree_digest, manifest: m, files: files.length, digest, expected: m.tree_digest }
}

const LOOKS_APP_OR_CAMPAIGN = (dest) => {
  if (dest.split(sep).pop() === 'people') return true
  if (['hax.person.json', 'haxjobs.json', 'people', 'campaign', '.haxjobs', '.haxjobs-dev'].some((name) => existsSync(join(dest, name)))) return true
  try {
    if (existsSync(dest) && readdirSync(dest, { withFileTypes: true }).some((e) => e.isDirectory() && (existsSync(join(dest, e.name, 'hax.person.json')) || existsSync(join(dest, e.name, 'campaign', 'timeline.jsonl'))))) return true
  } catch { /* unreadable target: the non-empty check still refuses */ }
  return false
}

export function restoreSnapshot(from, to, { now = new Date() } = {}) {
  if (!from || !to) throw new Error('data restore needs --from <snapshot folder> and --to <empty folder>')
  const src = resolve(from); const dest = resolve(to)
  if (src === dest) throw new Error('data restore: source and target are the same folder')
  const check = verifySnapshot(src)
  if (!check.ok) throw new Error(`data restore: snapshot ${src} failed its tree digest; refusing to restore`)
  // Restore only ever writes a new empty folder. It never replaces a campaign, an app home, a people folder or any
  // other non-empty directory, so a wrong --to can never wipe live data.
  if (LOOKS_APP_OR_CAMPAIGN(dest)) throw new Error(`data restore: ${dest} looks like a campaign, app home or people folder; refusing to restore over it (restore into a new empty folder and swap deliberately)`)
  if (existsSync(dest) && readdirSync(dest).length) throw new Error(`data restore: ${dest} is not empty; refusing to overwrite (restore into a new empty folder)`)
  mkdirSync(dest, { recursive: true })
  cpSync(src, dest, { recursive: true, filter: (s) => toPosix(relative(src, s)) !== 'snapshot.json' })
  const files = walk(dest)
  const digest = treeDigest(dest, files)
  if (digest !== check.expected) throw new Error('data restore: restored files do not match the snapshot tree digest')
  return { ok: true, from: src, to: dest, at: now.toISOString().replace(/\.\d{3}Z$/, 'Z'), files: files.length, tree_digest: digest, key: check.manifest.key }
}

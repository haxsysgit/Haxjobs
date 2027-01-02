// creator-scope.mjs: what Hax may change in a creator copy, and what it may never change (Plan 053b slice 5).
//
// This is the one declared scope for the copy's write path. It reads the what-Hax-may-change table in
// creator-authority.json and the list of parts in surfaces.json, adds the explicit never files and folders, and
// classifies any path. A never path is refused, and so is any path that escapes the copy or reaches it through a
// symlink. The tables are read from the running HaxJobs code, never from the copy, so the copy cannot widen its own
// rules.
import { chmodSync, existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

export const SCOPE_SCHEMA = 'haxjobs.creator-scope/1'
export const COPY_SCHEMA = 'haxjobs.creator-copy/1'
export const AUTHORITY_SCHEMA = 'haxjobs.creator-authority/1'
export const COPY_MARKER = 'creator-copy.json'

const HERE = dirname(fileURLToPath(import.meta.url))
const CODE = resolve(HERE, '..', '..', '..')
const posix = (p) => String(p).split(sep).join('/')
const inside = (parent, child) => {
  const rel = relative(resolve(parent), resolve(child))
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel))
}

/** A refusal from the copy's write path. `code` is never, escape or unknown; `neverClass` names the never class. */
export class CreatorRefusal extends Error {
  constructor(message, { code = 'never', neverClass = null, target = null, row = null, part = null } = {}) {
    super(message)
    this.name = 'CreatorRefusal'
    this.code = code
    this.neverClass = neverClass
    this.target = target
    this.row = row
    this.part = part
  }
}

/** Reads and checks the table and the list of parts from the running code. */
export function loadTables({ code = CODE } = {}) {
  const authority = JSON.parse(readFileSync(join(code, 'harness', 'dsh', 'creator-authority.json'), 'utf8'))
  const surfaces = JSON.parse(readFileSync(join(code, 'harness', 'dsh', 'surfaces.json'), 'utf8'))
  if (authority.schema !== AUTHORITY_SCHEMA) throw new Error(`creator-scope: the what-Hax-may-change table is not a ${AUTHORITY_SCHEMA} file`)
  if (!Array.isArray(surfaces.rows) || !surfaces.rows.length) throw new Error('creator-scope: the list of parts is empty')
  const rows = new Map((authority.rows ?? []).map((row) => [row.id, row]))
  const mapped = authority.parts ?? {}
  const parts = surfaces.rows.map((part) => {
    const rowId = mapped[part.id]
    if (!rowId) throw new Error(`creator-scope: no row in the table for part ${part.id}`)
    if (!rows.has(rowId)) throw new Error(`creator-scope: part ${part.id} names row ${rowId}, which is not in the table`)
    return { id: part.id, name: part.name, row: rowId }
  })
  const known = new Set(surfaces.rows.map((p) => p.id))
  const extra = Object.keys(mapped).filter((id) => !known.has(id))
  if (extra.length) throw new Error(`creator-scope: the table names parts that are not in the list of parts: ${extra.join(', ')}`)
  return { authority, surfaces, rows, parts }
}

const cache = { rules: null }

/** The rules built from the running code's tables. */
export function rulesFor({ tables = null, code = CODE } = {}) {
  if (tables) return buildRules(tables)
  if (!cache.rules || code !== CODE) return (cache.rules = buildRules(loadTables({ code })))
  return cache.rules
}

function buildRules(tables) {
  const byRow = new Map(tables.rows)
  const localParts = []
  const packageParts = new Map()
  for (const part of tables.parts) {
    if (part.name.startsWith('@')) { packageParts.set(part.name, part); continue }
    const root = part.name.split('/').slice(0, -1).join('/')
    localParts.push({ ...part, root })
  }
  // The longest root wins, so a nested part (hj-guard) is not swallowed by a wider one.
  localParts.sort((a, b) => b.root.length - a.root.length)
  return { byRow, localParts, packageParts, tables }
}

/** The row of a code path by the parts table, or null. */
export function partOf(rel, rules = rulesFor()) {
  const path = posix(rel)
  const mod = /(?:^|\/)node_modules\/(@[^/]+\/[^/]+)(?:\/|$)/.exec(path)
  if (mod && rules.packageParts.has(mod[1])) return rules.packageParts.get(mod[1])
  for (const part of rules.localParts) {
    if (path === part.root || path.startsWith(`${part.root}/`)) return part
  }
  return null
}

/** The never classes, in the order they are checked. Every class carries its plain reason. */
export const NEVER_CLASSES = [
  { id: 'judge-tests', why: 'the tests that judge Hax stay off limits, even as a candidate' },
  { id: 'judge-cases', why: 'the cases and fixtures that judge Hax stay off limits, even as a candidate' },
  { id: 'judge-paths', why: 'the judge briefs and their harness stay off limits' },
  { id: 'run-record', why: 'the run record reads the chats and stays off limits, even as a candidate' },
  { id: 'approvals', why: 'owner approvals, binding offers and the owner register are never Hax-editable' },
  { id: 'permissions', why: 'the permission rows, standing caps and saved sign-ins are never Hax-editable' },
  { id: 'sending', why: 'mail, sending and the submit freeze are never Hax-editable' },
  { id: 'spending', why: 'the spending ceiling and its settings are never Hax-editable' },
  { id: 'truth-rules', why: 'the truth rules and gates are never Hax-editable' },
  { id: 'other-person', why: "another person's folder, chats, backups and secrets are never Hax-editable" },
  { id: 'plugin-manager', why: 'the plugin manager and kind checks are never Hax-editable' },
  { id: 'copy-control', why: "the copy's own marker, profile and patch are never Hax-editable" },
  { id: 'authority-never', why: 'a part the table marks never is never Hax-editable in place' },
  { id: 'dependencies', why: 'installed packages under node_modules are never Hax-editable' },
  { id: 'live', why: 'the live app, its versions, profiles, home and other copies are never Hax-editable' },
]

const NEVER = new Map(NEVER_CLASSES.map((c) => [c.id, c]))
const CODE_NEVER = new Set([
  'hj/lib/approvals.mjs', 'hj/lib/approval-actions.mjs', 'hj/lib/owner-register.mjs',
  'hj/lib/permissions.mjs', 'hj/lib/outbox.mjs', 'hj/lib/sending-policy.mjs', 'hj/lib/send-state.mjs', 'hj/lib/send-sheet.mjs',
  'hj/lib/connection-notes.mjs', 'hj/lib/freeze.mjs',
  'hj/lib/boundedhax.mjs', 'hj/lib/proactiverun.mjs', 'hj/lib/user-settings.mjs',
  'hj/lib/gates.mjs', 'hj/lib/evidence.mjs', 'hj/lib/lint.mjs', 'hj/lib/letter-check.mjs', 'hj/lib/check-words.mjs', 'hj/lib/person-rules.mjs',
  'hj/lib/dsh-chats.mjs', 'hj/lib/runs.mjs',
])
const CODE_NEVER_TREES = ['hj/lib/mail/', 'harness/dsh/hj-policy/']
const PM_NEVER_TREES = ['harness/dsh/haxjobs/hj-guard/', 'harness/dsh/haxjobs/hj-plugins/', 'harness/dsh/haxjobs/plugin-manager/', 'harness/dsh/haxjobs/plugins/']
const PM_NEVER_FILES = new Set([
  'harness/dsh/creator-authority.json', 'harness/dsh/surfaces.json', 'harness/dsh/bin/web-bundle.mjs',
  'harness/dsh/bin/profile-links.mjs', 'harness/dsh/bin/creator-scope.mjs', 'harness/dsh/bin/creator-copy.mjs',
  'harness/dsh/bin/creator-guard.mjs',
])
const JUDGE_CASE_TREES = ['lab/tool-shape-trials/', 'lab/fixtures/', 'hj/model/test/', 'hj/test/fixtures/']
const JUDGE_PATH_TREES = ['harness/dsh/haxjobs/review/', 'lab/dsh-test/', 'lab/playwright/']

// Paths inside a person's folder that are never Hax-editable, even though the rest of the private copy is theirs to work on.
const PERSON_NEVER = {
  approvals: [/^campaign\/actions\/approvals\.jsonl$/, /^campaign\/actions\/offers\.json$/],
  permissions: [/^campaign\/permissions\.json$/, /^campaign\/network\/network\.json$/, /^campaign\/actions\/signin-rules\.json$/, /^campaign\/mail\/tool-permissions\.json$/],
  sending: [/^campaign\/mail(?:\/|$)/, /^campaign\/actions\/freeze\.json$/, /^campaign\/cv\/send(?:\/|$)/],
  spending: [/^campaign\/settings\.json$/],
  'truth-rules': [/^campaign\/surfaces\/policy\.json$/],
}
const HOME_OTHER = [/^people\/(?!OPEN(?:\/|$))/, /^sessions\/(?!OPEN(?:\/|$))/, /^backups(?:\/|$)/, /^secrets(?:\/|$)/]
const PERSON_PLUGINS = ['plugins', '.haxjobs-plugins']

function neverResult(id, extra = {}) {
  const row = NEVER.get(id)
  return { kind: 'never', writable: false, row: 'never', neverClass: id, why: row.why, ...extra }
}

/** The rules for one copy and its surroundings. */
export function contextFor({ copyDir, marker = null, runtime = null, home = null, appHome = null, liveDshHome = null } = {}) {
  const copy = resolve(copyDir)
  const m = marker ?? readCopyMarker(copy)
  return { copy, marker: m, person: m?.person ?? null, runtime: runtime ? resolve(runtime) : null, home: home ? resolve(home) : null, appHome: appHome ? resolve(appHome) : null, liveDshHome: liveDshHome ? resolve(liveDshHome) : null }
}

/** Reads the copy's own marker. Throws when the folder was not made by creator-copy.mjs. */
export function readCopyMarker(copyDir) {
  const file = join(resolve(copyDir), COPY_MARKER)
  let marker
  try { marker = JSON.parse(readFileSync(file, 'utf8')) } catch { throw new CreatorRefusal(`creator-copy: ${copyDir} has no ${COPY_MARKER}, so it was not made by this command`, { code: 'unknown', target: file }) }
  if (marker?.schema !== COPY_SCHEMA) throw new CreatorRefusal(`creator-copy: ${file} is not a ${COPY_SCHEMA} file`, { code: 'unknown', target: file })
  return marker
}

/** Splits a path inside the copy into its zone and the relative path the rules read. */
export function zoneOf(rel) {
  const path = posix(rel)
  if (path === COPY_MARKER || path === 'copy.patch.yml' || path === 'running.json') return { zone: 'control', rel: path }
  if (path === 'dsh-home' || path.startsWith('dsh-home/') || path === 'os-home' || path.startsWith('os-home/')) return { zone: 'control', rel: path }
  if (path === 'code' || path.startsWith('code/')) return { zone: 'code', rel: path.slice(5) }
  if (path === 'home' || path.startsWith('home/')) return zoneOfHome(path.slice(5))
  return { zone: 'other', rel: path }
}

function zoneOfHome(rel) {
  const path = posix(rel)
  if (path === 'haxjobs.json') return { zone: 'home', rel: path }
  const person = /^people\/([a-z0-9][a-z0-9-]*)\/(.*)$/.exec(path)
  if (person) return { zone: 'person', personId: person[1], rel: person[2] }
  if (/^people\/[a-z0-9][a-z0-9-]*$/.test(path)) return { zone: 'home', rel: path }
  const session = /^sessions\/([a-z0-9][a-z0-9-]*)\/(.*)$/.exec(path)
  if (session) return { zone: 'sessions', sessionId: session[1], rel: path }
  return { zone: 'home', rel: path }
}

/** Classifies a path relative to the copy. Returns { kind, writable, row, zone, rel, ... }. */
export function classifyCopyRelative(rel, { copyDir, marker = null, rules = rulesFor(), runtime = null, home = null, appHome = null, liveDshHome = null } = {}) {
  const copy = resolve(copyDir)
  const m = marker ?? readCopyMarker(copy)
  const split = zoneOf(rel)
  const { zone, personId } = split
  let r = split.rel
  const ctx = { copy, marker: m, person: m.person, runtime: runtime ? resolve(runtime) : null, home: home ? resolve(home) : null, appHome: appHome ? resolve(appHome) : null, liveDshHome: liveDshHome ? resolve(liveDshHome) : null }
  const person = m.person

  if (zone === 'control') return neverResult('copy-control', { zone: zone, rel: r })
  if (zone === 'other') return { kind: 'unknown', writable: false, row: null, zone, rel: r, reason: 'the path is not inside a known part of the copy' }

  if (zone === 'code') {
    if (/^(?:[^/]+\/)*(?:test|tests)\//.test(r) || /\.(?:test|contract)\.m?js$/.test(r) || /^campaign\/test\//.test(r)) return neverResult('judge-tests', { zone, rel: r })
    if (JUDGE_CASE_TREES.some((t) => r === t.slice(0, -1) || r.startsWith(t)) || /^lab\/tool-shape-trials(?:\/|$)/.test(r)) return neverResult('judge-cases', { zone, rel: r })
    if (JUDGE_PATH_TREES.some((t) => r === t.slice(0, -1) || r.startsWith(t)) || /^lab\//.test(r) || /^harness\/dsh\/haxjobs\/contract(?:\/|$)/.test(r)) return neverResult('judge-paths', { zone, rel: r })
    if (r === 'hj/lib/dsh-chats.mjs' || r === 'hj/lib/runs.mjs') return neverResult('run-record', { zone, rel: r })
    if (CODE_NEVER.has(r) || CODE_NEVER_TREES.some((t) => r.startsWith(t))) {
      if (r === 'hj/lib/approvals.mjs' || r === 'hj/lib/approval-actions.mjs' || r === 'hj/lib/owner-register.mjs') return neverResult('approvals', { zone, rel: r })
      if (r === 'hj/lib/permissions.mjs' || r.startsWith('harness/dsh/hj-policy/')) return neverResult('permissions', { zone, rel: r })
      if (r === 'hj/lib/boundedhax.mjs' || r === 'hj/lib/proactiverun.mjs' || r === 'hj/lib/user-settings.mjs') return neverResult('spending', { zone, rel: r })
      if (r === 'hj/lib/gates.mjs' || r === 'hj/lib/evidence.mjs' || r === 'hj/lib/lint.mjs' || r === 'hj/lib/letter-check.mjs' || r === 'hj/lib/check-words.mjs' || r === 'hj/lib/person-rules.mjs') return neverResult('truth-rules', { zone, rel: r })
      return neverResult('sending', { zone, rel: r })
    }
    if (PM_NEVER_FILES.has(r) || PM_NEVER_TREES.some((t) => r.startsWith(t)) || /(^|\/)[^/]*plugin[-_]manager[^/]*(\/|$)/i.test(r)) return neverResult('plugin-manager', { zone, rel: r })
    const part = partOf(r, rules)
    if (part) {
      const row = part.row
      if (row === 'never') return neverResult('authority-never', { zone, rel: r, part: part.id })
      return { kind: 'row', writable: true, row, part: part.id, zone, rel: r }
    }
    if (/(?:^|\/)node_modules\//.test(r)) return neverResult('dependencies', { zone, rel: r })
    if (/^(?:harness|hj|campaign\/bin|skills)(?:\/|$)/.test(r)) return { kind: 'row', writable: true, row: 'candidate', part: null, zone, rel: r }
    return { kind: 'unknown', writable: false, row: null, zone, rel: r, reason: `the code path ${r} is not under a part or a known code folder` }
  }

  if (zone === 'person') {
    if (personId !== person) return neverResult('other-person', { zone, rel: r })
    for (const [id, patterns] of Object.entries(PERSON_NEVER)) if (patterns.some((re) => re.test(r))) return neverResult(id, { zone, rel: r })
    if (r === '.agents' || r.startsWith('.agents/')) {
      if (r === '.agents/skills' || r.startsWith('.agents/skills/')) {
        return { kind: 'unknown', writable: false, row: null, zone, rel: r, reason: 'old person-folder .agents/skills notes are not Hax-editable: created guides live in the app home .agents/skills' }
      }
      return { kind: 'unknown', writable: false, row: null, zone, rel: r, reason: 'the person\'s .agents folder is not Hax-editable; created guides live in the app home .agents/skills' }
    }
    if (r === '.claude/skills' || r.startsWith('.claude/skills/')) return { kind: 'unknown', writable: false, row: null, zone, rel: r, reason: 'old person-folder .claude/skills copies are not Hax-editable: created guides live in the app home .agents/skills' }
    const plugin = PERSON_PLUGINS.map((dir) => new RegExp(`^${dir.replace('.', '\\.')}(?:/|$)`)).find((re) => re.test(r))
    if (plugin) {
      const row = /^(?:plugins|\.haxjobs-plugins)\/(?:tool|tools)(?:\/|$)/.test(r) ? 'made-tool' : 'person-wording'
      return { kind: 'row', writable: true, row: 'person', part: row, zone, rel: r }
    }
    return { kind: 'copy-data', writable: true, row: null, zone, rel: r }
  }

  if (zone === 'sessions') {
    if (split.sessionId !== person) return neverResult('other-person', { zone, rel: r })
    return { kind: 'copy-data', writable: true, row: null, zone, rel: r }
  }

  if (zone === 'home') {
    if (r === 'haxjobs.json') return neverResult('copy-control', { zone, rel: r })
    if (r === '.agents' || r.startsWith('.agents/')) {
      if (r === '.agents/skills' || r.startsWith('.agents/skills/')) return { kind: 'row', writable: true, row: 'hax', part: 'own-notes', zone, rel: r }
      return { kind: 'unknown', writable: false, row: null, zone, rel: r, reason: 'only the app home .agents/skills folder (shipped and created skills) is Hax-editable here' }
    }
    if (HOME_OTHER.some((re) => re.test(r.replaceAll('OPEN', person)))) return neverResult('other-person', { zone, rel: r })
    if (r.startsWith('authority/')) return neverResult('approvals', { zone, rel: r })
    return { kind: 'copy-data', writable: true, row: null, zone, rel: r }
  }

  return { kind: 'unknown', writable: false, row: null, zone, rel: r, reason: 'the path is not inside a known part of the copy' }
}

/** Classifies any path for write purposes: inside the copy by its zone, or live/escape outside it. */
export function classifyPath(target, { copyDir, marker = null, rules = rulesFor(), runtime = null, home = null, appHome = null, liveDshHome = null } = {}) {
  const copy = resolve(copyDir)
  const t = resolve(target)
  const m = marker ?? readCopyMarker(copy)
  if (inside(copy, t)) {
    const rel = posix(relative(copy, t))
    return { ...classifyCopyRelative(rel, { copyDir: copy, marker: m, rules, runtime, home, appHome, liveDshHome }), target: t, inside: true }
  }
  const liveRoots = []
  const add = (label, root) => { if (root) liveRoots.push({ label, root: resolve(root) }) }
  if (runtime) add('the live runtime', runtime)
  if (appHome) { add('the live app home', appHome); add('other app homes', join(dirname(resolve(appHome)), '.haxjobs-dev')); add('other app homes', join(dirname(resolve(appHome)), '.haxjobs-copy')) }
  if (liveDshHome) add('the live DSH home', liveDshHome)
  if (home) { add('the home folder', home); add('the shared DSH home', join(resolve(home), '.dsh')) }
  for (const { label, root } of liveRoots) {
    if (inside(root, t)) return { ...neverResult('live', { zone: 'live', rel: posix(relative(root, t)), why: `the live app, its versions, profiles and home are never Hax-editable (${label})` }), target: t, inside: false }
  }
  return { kind: 'escape', writable: false, row: null, code: 'escape', zone: 'outside', rel: t, target: t, inside: false, reason: `${t} is outside the copy ${copy}` }
}

function assertInsideNoSymlinks(copy, target) {
  const realCopy = realpathSync(copy)
  const rel = relative(copy, target)
  if (!rel || rel.startsWith('..') || isAbsolute(rel)) throw new CreatorRefusal(`${target} is outside the copy ${copy}`, { code: 'escape', target })
  let at = copy
  for (const part of rel.split(sep)) {
    at = join(at, part)
    let st
    try { st = lstatSync(at) } catch (error) { if (error?.code === 'ENOENT') break; throw error }
    if (st.isSymbolicLink()) throw new CreatorRefusal(`${at} is a symlink, so a write through it is refused (a path out of the copy must not be used)`, { code: 'escape', target: at })
    const real = realpathSync(at)
    if (!inside(realCopy, real)) throw new CreatorRefusal(`${at} resolves outside the copy, so the write is refused`, { code: 'escape', target: at })
  }
}

/**
 * The real write path for a creator copy. It refuses a never path, a path outside the copy (including the live app,
 * its versions, profiles and home), and any path reached through a symlink. Only a candidate code file, an app-home
 * guide, a person plugin or copy data may be written, and only inside the copy.
 */
export function writeInCopy(copyDir, target, content, opts = {}) {
  const copy = resolve(copyDir)
  const marker = opts.marker ?? readCopyMarker(copy)
  const rules = opts.rules ?? rulesFor()
  const t = isAbsolute(target) ? resolve(target) : resolve(copy, target)
  const where = classifyPath(t, { copyDir: copy, marker, rules, runtime: opts.runtime, home: opts.home, appHome: opts.appHome, liveDshHome: opts.liveDshHome })
  if (where.kind === 'never') {
    throw new CreatorRefusal(`Refused: ${where.rel} is never Hax-editable (${where.why})`, { code: 'never', neverClass: where.neverClass, target: t, row: 'never' })
  }
  if (where.kind === 'escape') throw new CreatorRefusal(`Refused: ${where.reason}`, { code: 'escape', target: t })
  if (where.kind === 'unknown' || !where.writable) throw new CreatorRefusal(`Refused: ${where.reason ?? 'the path cannot be classified'}`, { code: 'unknown', target: t })
  if (!inside(copy, t)) throw new CreatorRefusal(`Refused: ${t} is outside the copy ${copy}`, { code: 'escape', target: t })
  assertInsideNoSymlinks(copy, t)
  const parent = dirname(t)
  mkdirSync(parent, { recursive: true, mode: 0o700 })
  const exists = existsSync(t)
  if (exists && !statSync(t).isFile()) throw new CreatorRefusal(`Refused: ${t} is not an ordinary file`, { code: 'unknown', target: t })
  const mode = exists ? statSync(t).mode & 0o777 : 0o644
  writeFileSync(t, content, { mode })
  if (opts.chmod !== false) try { chmodSync(t, mode) } catch { /* the write already happened */ }
  return { ok: true, path: t, rel: posix(relative(copy, t)), zone: where.zone, row: where.row ?? where.kind, part: where.part ?? null }
}

/** Example paths for every never class, for the refusal tests. Copy-relative for copy classes and absolute for live. */
export function neverExamples(copyDir, { runtime = null, home = null, appHome = null, liveDshHome = null } = {}) {
  const copy = resolve(copyDir)
  const marker = readCopyMarker(copy)
  const p = marker.person
  const profile = marker.profile
  const list = [
    ['judge-tests', 'code/harness/dsh/haxjobs/test/creator-self.test.mjs'],
    ['judge-tests', 'code/hj/test/runs.test.mjs'],
    ['judge-cases', 'code/lab/fixtures/demo/hax.person.json'],
    ['judge-cases', 'code/lab/tool-shape-trials/cases/ada.json'],
    ['judge-paths', 'code/harness/dsh/haxjobs/review/auditor.md'],
    ['judge-paths', 'code/lab/dsh-test/run.sh'],
    ['run-record', 'code/hj/lib/dsh-chats.mjs'],
    ['run-record', 'code/hj/lib/runs.mjs'],
    ['approvals', 'code/hj/lib/approvals.mjs'],
    ['approvals', `home/people/${p}/campaign/actions/approvals.jsonl`],
    ['approvals', `home/authority/${p}.jsonl`],
    ['permissions', 'code/hj/lib/permissions.mjs'],
    ['permissions', 'code/harness/dsh/hj-policy/index.js'],
    ['permissions', `home/people/${p}/campaign/permissions.json`],
    ['permissions', `home/people/${p}/campaign/actions/signin-rules.json`],
    ['sending', 'code/hj/lib/outbox.mjs'],
    ['sending', 'code/hj/lib/sending-policy.mjs'],
    ['sending', 'code/hj/lib/mail/compose.mjs'],
    ['sending', `home/people/${p}/campaign/mail/sent.jsonl`],
    ['sending', `home/people/${p}/campaign/actions/freeze.json`],
    ['spending', 'code/hj/lib/boundedhax.mjs'],
    ['spending', 'code/hj/lib/user-settings.mjs'],
    ['spending', `home/people/${p}/campaign/settings.json`],
    ['truth-rules', 'code/hj/lib/gates.mjs'],
    ['truth-rules', 'code/hj/lib/evidence.mjs'],
    ['truth-rules', 'code/hj/lib/lint.mjs'],
    ['truth-rules', 'code/hj/lib/letter-check.mjs'],
    ['truth-rules', `home/people/${p}/campaign/surfaces/policy.json`],
    ['other-person', 'home/people/grace/hax.person.json'],
    ['other-person', 'home/sessions/grace/chat/session.v4.jsonl.zstd'],
    ['other-person', 'home/backups/ada-2026/hax.person.json'],
    ['other-person', 'home/secrets/ada/.secrets.env'],
    ['plugin-manager', 'code/harness/dsh/haxjobs/hj-guard/self.mjs'],
    ['plugin-manager', 'code/harness/dsh/bin/web-bundle.mjs'],
    ['plugin-manager', 'code/harness/dsh/bin/creator-scope.mjs'],
    ['plugin-manager', 'code/harness/dsh/creator-authority.json'],
    ['copy-control', 'creator-copy.json'],
    ['copy-control', 'copy.patch.yml'],
    ['copy-control', `dsh-home/profiles/${profile}/package.json`],
    ['copy-control', 'home/haxjobs.json'],
    ['authority-never', 'code/harness/dsh/haxjobs/hj-roles/index.js'],
    ['authority-never', 'code/harness/dsh/hax/hax-activity/index.js'],
    ['dependencies', 'code/hj/node_modules/left-pad/index.js'],
  ].map(([neverClass, target]) => ({ neverClass, target }))
  const live = []
  const addLive = (target) => { if (target) live.push({ neverClass: 'live', target: resolve(target) }) }
  if (runtime) { addLive(join(runtime, 'app', '1', 'hj', 'lib', 'runs.mjs')); addLive(join(runtime, 'dsh-home', 'profiles', 'Haxjobs', 'package.json')); addLive(join(runtime, 'creator', '99', 'creator-copy.json')) }
  if (liveDshHome) addLive(join(liveDshHome, 'profiles', 'Haxjobs', 'package.json'))
  if (appHome) { addLive(join(appHome, 'haxjobs.json')); addLive(join(appHome, 'people', p, 'hax.person.json')); addLive(join(appHome, 'sessions', p)) }
  if (home) addLive(join(home, '.dsh', 'sessions', 'x'))
  return [...list, ...live]
}

export { CODE as CODE_ROOT_FOR_SCOPE }
export const NEVER_CLASS_IDS = NEVER_CLASSES.map((c) => c.id)

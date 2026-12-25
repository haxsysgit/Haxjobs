// Plan 033 S5 / Plan 041 S0 P1-7: what Hax may do. One schema (hax.permissions/1), eight plain rows with Always /
// Ask first / Never; "Send an application" is locked to "Only when I name it". The rows are data in
// campaign/permissions.json; each one maps to the levers in the safety policy (harness/dsh/hj-policy/policy.json),
// which stays unmounted until public release.
//
// This module is the one writer and reader. Reads fail closed: a missing file gives the documented defaults, a valid
// file gives its saved values, a legacy haxjobs.permissions/1 file is mapped conservatively and clearly marked, and
// anything corrupt, unreadable or foreign reads as a closed state where every unlocked row is "never" and submit is
// still "named". An invalid file never becomes more permissive than the defaults.
import { lstatSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { paths } from './root.mjs'
import { withLock } from './lock.mjs'
import { recordOwner, noLooserThanOwner } from './owner-register.mjs'

export const PERMISSIONS_FILE = 'campaign/permissions.json'
export const STANDING_FILE = 'campaign/network/network.json'
export const PERMISSIONS_SCHEMA = 'hax.permissions/1'
export const LEGACY_PERMISSIONS_SCHEMA = 'haxjobs.permissions/1'
export const LEVERS = Object.freeze({ always: 'Always', ask: 'Ask first', never: 'Never', named: 'Only when I name it' })
export const PERMISSION_VALUES = Object.freeze(['always', 'ask', 'never'])

// The rows the person sees, their defaults, and the safety-policy levers each one stands for. A locked row never moves.
export const PERMISSION_ROWS = Object.freeze([
  Object.freeze({ id: 'find', label: 'Find and check jobs', say: 'Search boards and agencies, check jobs against you and put aside what does not fit.', value: 'always', policy: ['network.web_tools', 'files.read_tools', 'browser.account_pages'] }),
  Object.freeze({ id: 'prepare', label: 'Prepare CVs and forms', say: 'Write CVs and statements, and fill forms from what you have learned.', value: 'always', policy: ['browser.click_tools', 'browser.keys', 'files.read_tools'] }),
  Object.freeze({ id: 'submit', label: 'Send an application', say: 'Only applications you name, one at a time. This rule never moves.', value: 'named', locked: true, policy: ['browser.supervised_submit', 'browser.never_send_when'] }),
  Object.freeze({ id: 'declarations', label: 'Sign declarations', say: 'Always ask for the exact wording. Declarations are never a standing permission.', value: 'ask', locked: true, lockedLabel: 'Always ask', policy: ['browser.declarations'] }),
  Object.freeze({ id: 'signin', label: 'Sign in to sites', say: 'Always ask before using a saved sign-in. Hax never sees the password.', value: 'ask', locked: true, lockedLabel: 'Always ask', policy: ['browser.signin'] }),
  Object.freeze({ id: 'messages', label: 'Message employers and agencies', say: 'Email or reply to recruiters, and follow up after applying.', value: 'ask', policy: ['browser.send_labels', 'browser.never_send_when'] }),
  Object.freeze({ id: 'notes', label: 'Send connection notes', say: 'Short notes to people who could help you in, inside your network caps.', value: 'ask', policy: ['browser.send_labels', 'browser.account_pages'] }),
  Object.freeze({ id: 'browser', label: 'Use my browser and sign in', say: 'Fill and read pages through your own Chrome, with you watching.', value: 'ask', policy: ['browser.owner_browser', 'browser.account_pages'] }),
  Object.freeze({ id: 'away', label: 'Keep working while I am away', say: 'Finding, checking and preparing carry on; anything that leaves still asks.', value: 'always', policy: ['browser.scripts', 'network.web_tools', 'files.read_tools'] }),
  Object.freeze({ id: 'docs', label: 'Edit my documents', say: 'Make tailored copies and edit papers in your folder.', value: 'always', policy: ['files.read_tools', 'files.secret_paths'] }),
])

/** The documented defaults for a folder with no permissions file: the rows in PERMISSION_ROWS, submit locked named. */
export const PERMISSION_DEFAULTS = Object.freeze(Object.fromEntries(PERMISSION_ROWS.map((r) => [r.id, r.value])))
/** The closed state an invalid or foreign file reads: every unlocked row Never, submit still locked named. */
export const PERMISSION_CLOSED = Object.freeze(Object.fromEntries(PERMISSION_ROWS.map((r) => [r.id, r.locked ? 'named' : 'never'])))

// Plan 016 wrote the same path with haxjobs.permissions/1 and five ways. It is read only to migrate safely; nothing
// writes it any more.
const LEGACY_WAYS = Object.freeze(['apply', 'message', 'chase', 'smaller_boards', 'calendar'])
const LEGACY_MODES = Object.freeze(['ask_first', 'tell_me_after'])
const LEGACY_FIELDS = Object.freeze(['schema', 'about', 'set_at', 'mode', 'ways', 'note'])
const UNIFIED_FIELDS = Object.freeze(['schema', 'updated_on', 'values'])

const fileOf = (root) => join(paths(root).root, PERMISSIONS_FILE)
const atOf = (now) => (now instanceof Date ? now : new Date(now)).toISOString().replace(/\.\d{3}Z$/, 'Z')
const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)

const lockedLabelOf = (r) => r.lockedLabel || (r.value === 'named' ? LEVERS.named : r.value === 'ask' ? 'Always ask' : LEVERS[r.value] || r.value)
const lockedMessageOf = (r) => `"${r.label}" is locked to ${r.value === 'named' ? '"named"' : `"${lockedLabelOf(r)}"`} and never moves`
const RANK = Object.freeze({ never: 0, ask: 1, always: 2 })
// The file may only tighten what the owner chose in the app (or the documented default), never loosen it.
const heldToOwner = (root, values) => Object.fromEntries(Object.entries(values).map(([id, value]) => [id, PERMISSION_ROWS.some((r) => r.id === id && !r.locked)
  ? noLooserThanOwner(root, 'permission', id, value, PERMISSION_DEFAULTS[id], (v) => RANK[v] ?? NaN)
  : value]))
const buildRows = (values) => PERMISSION_ROWS.map((r) => {
  const value = r.locked ? r.value : (PERMISSION_VALUES.includes(values[r.id]) ? values[r.id] : 'never')
  return { ...r, policy: [...r.policy], value, locked: r.locked === true, options: r.locked ? [{ key: r.value, label: lockedLabelOf(r) }] : PERMISSION_VALUES.map((key) => ({ key, label: LEVERS[key] })) }
})


/**
 * The live network caps for connection notes. Reads campaign/network/network.json without writing;
 * a missing or invalid file closes the standing allowance instead of inventing limits.
 */
export function readStandingRules(root) {
  const file = join(paths(root).root, STANDING_FILE)
  try {
    const doc = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))
    if (!isPlainObject(doc) || doc.schema !== 'hax.network/1') throw new Error('network caps must be a hax.network/1 document')
    const caps = doc.caps
    if (!isPlainObject(caps) || !isPlainObject(caps.invitations) || !isPlainObject(caps.messages)) throw new Error('network caps need invitations and messages limits')
    const day = caps.invitations.day, week = caps.invitations.week, messages = caps.messages.day
    if (![day, week, messages].every((n) => Number.isFinite(n) && n >= 0)) throw new Error('network caps must be non-negative numbers')
    return { available: true, closed: false, source: STANDING_FILE, caps: { invitations: { day, week }, messages: { day: messages } } }
  } catch (error) {
    return { available: false, closed: true, source: STANDING_FILE, error: error?.code === 'ENOENT' ? `${STANDING_FILE} was not found` : String(error?.message ?? error) }
  }
}

/** Reads campaign/permissions.json without trusting it: missing, invalid, legacy or a unified document. */
function loadDoc(root) {
  const file = fileOf(root)
  let text
  try { text = readFileSync(file, 'utf8') } catch (err) {
    if (err?.code === 'ENOENT') {
      // A dangling symlink is an unreadable file, not an absent one: fail closed rather than defaulting.
      try { lstatSync(file) } catch (entryErr) { if (entryErr?.code === 'ENOENT') return { kind: 'missing' } }
      return { kind: 'invalid', error: `${PERMISSIONS_FILE} cannot be read (${err?.message ?? err})` }
    }
    return { kind: 'invalid', error: `${PERMISSIONS_FILE} cannot be read (${err?.message ?? err})` }
  }
  try { return { kind: 'doc', doc: JSON.parse(text.replace(/^\uFEFF/, '')) } } catch (err) { return { kind: 'invalid', error: `${PERMISSIONS_FILE} is not valid JSON (${err?.message ?? err})` } }
}

/** Strict validation of a hax.permissions/1 document. Partial rows take the documented defaults; anything else is invalid. */
function validateUnified(doc) {
  if (!isPlainObject(doc)) return { error: `${PERMISSIONS_FILE} must hold a JSON object` }
  const extra = Object.keys(doc).filter((k) => !UNIFIED_FIELDS.includes(k))
  if (extra.length) return { error: `${PERMISSIONS_FILE} has unknown field(s) ${extra.map((k) => JSON.stringify(k)).join(', ')}` }
  if (doc.schema !== PERMISSIONS_SCHEMA) return { error: `${PERMISSIONS_FILE} has schema ${JSON.stringify(doc.schema)}; expected "${PERMISSIONS_SCHEMA}"` }
  if (doc.updated_on !== undefined && typeof doc.updated_on !== 'string') return { error: `${PERMISSIONS_FILE} updated_on must be a date string` }
  if (!isPlainObject(doc.values)) return { error: `${PERMISSIONS_FILE} values must be an object` }
  const values = { ...PERMISSION_DEFAULTS }
  for (const [id, value] of Object.entries(doc.values)) {
    const row = PERMISSION_ROWS.find((r) => r.id === id)
    if (!row) return { error: `${PERMISSIONS_FILE} values.${id} is not one of the permissions` }
    if (row.locked) {
      if (value !== row.value) return { error: `${PERMISSIONS_FILE} values.${id} is locked to ${JSON.stringify(lockedLabelOf(row))}; it never moves` }
      values[id] = row.value
    } else {
      if (!PERMISSION_VALUES.includes(value)) return { error: `${PERMISSIONS_FILE} values.${id} must be always, ask or never` }
      values[id] = value
    }
  }
  return { values }
}

/** Strict validation of the old haxjobs.permissions/1 document; unknown ways, values or fields are corrupt. */
function validateLegacy(doc) {
  if (!isPlainObject(doc)) return { error: `${PERMISSIONS_FILE} must hold a JSON object` }
  const extra = Object.keys(doc).filter((k) => !LEGACY_FIELDS.includes(k))
  if (extra.length) return { error: `${PERMISSIONS_FILE} has unknown field(s) ${extra.map((k) => JSON.stringify(k)).join(', ')}` }
  if (doc.schema !== LEGACY_PERMISSIONS_SCHEMA) return { error: `${PERMISSIONS_FILE} has schema ${JSON.stringify(doc.schema)}; expected "${PERMISSIONS_SCHEMA}"` }
  if (doc.mode !== undefined && !LEGACY_MODES.includes(doc.mode)) return { error: `${PERMISSIONS_FILE} mode must be one of ${LEGACY_MODES.join(', ')}` }
  if (!isPlainObject(doc.ways)) return { error: `${PERMISSIONS_FILE} ways must be an object` }
  const explicit = Object.keys(doc.ways)
  const ways = {}
  for (const [id, value] of Object.entries(doc.ways)) {
    if (!LEGACY_WAYS.includes(id)) return { error: `${PERMISSIONS_FILE} ways.${id} is not one of the old permission ways` }
    if (!LEGACY_MODES.includes(value)) return { error: `${PERMISSIONS_FILE} ways.${id} must be ask_first or tell_me_after` }
    ways[id] = value
  }
  const fallback = doc.mode ?? 'ask_first'
  for (const id of LEGACY_WAYS) if (ways[id] === undefined) ways[id] = fallback
  return { ways, explicit }
}

/**
 * Maps an old haxjobs.permissions/1 file onto the unified rows without letting it override the locked submit row.
 * message and chase both stand for the unified messages row; a disagreement resolves to ask (the safer choice).
 * apply and smaller_boards are superseded by the locked submit row, and calendar has no unified row: both are
 * reported in notices so an old choice is never dropped silently.
 */
function migrateLegacy(doc) {
  const checked = validateLegacy(doc)
  if (checked.error) return { error: checked.error }
  const { ways, explicit } = checked
  const values = { ...PERMISSION_DEFAULTS, submit: 'named' }
  const notices = []
  const mode = (id) => (ways[id] === 'tell_me_after' ? 'always' : 'ask')
  const message = explicit.includes('message') ? mode('message') : null
  const chase = explicit.includes('chase') ? mode('chase') : null
  if (message !== null && chase !== null) {
    if (message !== chase) {
      values.messages = 'ask'
      notices.push(`Old message and chase disagreed (${ways.message} and ${ways.chase}); messages reads ask, the safer choice.`)
    } else {
      values.messages = message
    }
  } else if (message !== null) {
    values.messages = message
  } else if (chase !== null) {
    values.messages = chase
  }
  if (explicit.includes('apply') || explicit.includes('smaller_boards')) {
    notices.push('Old apply and smaller_boards settings are superseded by the locked Send an application row (Only when I name it).')
  }
  if ((explicit.includes('apply') && ways.apply === 'tell_me_after') || (explicit.includes('smaller_boards') && ways.smaller_boards === 'tell_me_after')) {
    notices.push('An old "tell me after" for applying cannot move the locked Send an application row; it stays Only when I name it.')
  }
  if (explicit.includes('calendar')) notices.push(`The old calendar setting (${ways.calendar}) has no matching row in ${PERMISSIONS_SCHEMA} and was not carried over.`)
  return {
    values,
    migrated: {
      from: LEGACY_PERMISSIONS_SCHEMA,
      ways: { ...ways },
      mapped: { messages: values.messages, submit: 'named' },
      superseded: ['apply', 'smaller_boards'],
      unmapped: explicit.includes('calendar') ? ['calendar'] : [],
      notices,
    },
  }
}

/**
 * The eight rows with their saved values, and the policy levers each stands for. Locked rows always read named.
 *
 * States: `defaults` (no file, documented defaults apply), `saved` (valid hax.permissions/1), `migrated` (valid legacy
 * haxjobs.permissions/1 mapped onto the unified rows), `invalid` (corrupt, foreign or unreadable: `valid: false`,
 * `closed: true`, `invalid: true`, unlocked rows read never and submit still reads named).
 */
export function readPermissions(root, { now = new Date() } = {}) {
  const loaded = loadDoc(root)
  let values
  let meta
  if (loaded.kind === 'missing') {
    values = { ...PERMISSION_DEFAULTS }
    meta = { state: 'defaults', source: 'defaults', valid: true, closed: false }
  } else if (loaded.kind === 'invalid') {
    values = { ...PERMISSION_CLOSED }
    meta = { state: 'invalid', source: 'invalid', valid: false, closed: true, invalid: true, error: loaded.error }
  } else {
    const doc = loaded.doc
    if (!isPlainObject(doc)) {
      values = { ...PERMISSION_CLOSED }
      meta = { state: 'invalid', source: 'invalid', valid: false, closed: true, invalid: true, error: `${PERMISSIONS_FILE} must hold a JSON object` }
    } else if (doc.schema === PERMISSIONS_SCHEMA) {
      const checked = validateUnified(doc)
      if (checked.error) {
        values = { ...PERMISSION_CLOSED }
        meta = { state: 'invalid', source: 'invalid', valid: false, closed: true, invalid: true, error: checked.error }
      } else {
        values = checked.values
        meta = { state: 'saved', source: 'file', valid: true, closed: false }
      }
    } else if (doc.schema === LEGACY_PERMISSIONS_SCHEMA) {
      const migrated = migrateLegacy(doc)
      if (migrated.error) {
        values = { ...PERMISSION_CLOSED }
        meta = { state: 'invalid', source: 'invalid', valid: false, closed: true, invalid: true, error: migrated.error }
      } else {
        values = migrated.values
        meta = { state: 'migrated', source: 'legacy', valid: true, closed: false, legacy: true, migrated: migrated.migrated }
      }
    } else {
      values = { ...PERMISSION_CLOSED }
      meta = { state: 'invalid', source: 'invalid', valid: false, closed: true, invalid: true, error: doc.schema === undefined ? `${PERMISSIONS_FILE} has no schema; expected "${PERMISSIONS_SCHEMA}"` : `${PERMISSIONS_FILE} has schema ${JSON.stringify(doc.schema)}; expected "${PERMISSIONS_SCHEMA}"` }
    }
  }
  const rows = buildRows(heldToOwner(root, values))
  return {
    at: atOf(now),
    schema: PERMISSIONS_SCHEMA,
    ...meta,
    rows,
    values: Object.fromEntries(rows.map((r) => [r.id, r.value])),
    standing: readStandingRules(root),
  }
}

/** Validates an explicit values object passed to writePermissions; omitted rows take the documented defaults. */
function validateWriteValues(values) {
  if (!isPlainObject(values)) throw new Error('permissions_write: values must be an object')
  const resolved = { ...PERMISSION_DEFAULTS }
  for (const [id, value] of Object.entries(values)) {
    const row = PERMISSION_ROWS.find((r) => r.id === id)
    if (!row) throw new Error(`permissions_write: "${id}" is not one of the permissions`)
    if (row.locked) {
      if (value !== row.value) throw new Error(`permissions_write: ${lockedMessageOf(row)}`)
      resolved[id] = row.value
    } else {
      if (!PERMISSION_VALUES.includes(value)) throw new Error('permissions_write: value must be always, ask or never')
      resolved[id] = value
    }
  }
  return resolved
}

/** Writes a full unified document atomically under the file lock. */
function writeDoc(root, values, now) {
  const file = fileOf(root)
  mkdirSync(dirname(file), { recursive: true })
  const out = {
    schema: PERMISSIONS_SCHEMA,
    updated_on: (now instanceof Date ? now : new Date(now)).toISOString().slice(0, 10),
    values: Object.fromEntries(PERMISSION_ROWS.map((r) => [r.id, r.locked ? r.value : values[r.id]])),
  }
  withLock(file, () => {
    const temp = `${file}.${process.pid}.tmp`
    writeFileSync(temp, JSON.stringify(out, null, 2) + '\n')
    renameSync(temp, file)
  })
  return out
}

/**
 * The one full writer. With no values it persists the current effective rows (documented defaults when no file exists,
 * saved rows when valid, migrated rows when legacy), so a migration keeps every choice and never moves submit. It
 * refuses to overwrite an invalid or foreign file. Returns the written document's metadata.
 */
export function writePermissions(root, { now = new Date(), dryRun = false, values = null } = {}) {
  let resolved
  let migrated = null
  if (values !== null && values !== undefined) {
    resolved = validateWriteValues(values)
  } else {
    const current = readPermissions(root, { now })
    if (current.closed) throw new Error(`permissions_write: ${PERMISSIONS_FILE} cannot be trusted (${current.error}); refusing to overwrite it`)
    resolved = { ...current.values }
    migrated = current.migrated ?? null
  }
  for (const row of PERMISSION_ROWS) if (row.locked) resolved[row.id] = row.value
  if (!dryRun) writeDoc(root, resolved, now)
  return {
    file: PERMISSIONS_FILE,
    schema: PERMISSIONS_SCHEMA,
    values: Object.fromEntries(PERMISSION_ROWS.map((r) => [r.id, r.locked ? r.value : resolved[r.id]])),
    ...(migrated ? { migrated } : {}),
    ...(dryRun ? { dry_run: true } : {}),
  }
}

/**
 * Migrates campaign/permissions.json to hax.permissions/1, keeping the safe mapped choices. Refuses an invalid or
 * foreign file rather than overwriting it. A legacy file's notices are returned for the caller to show.
 */
export function migratePermissions(root, { now = new Date(), dryRun = false } = {}) {
  const before = readPermissions(root, { now })
  if (before.closed) throw new Error(`permissions_migrate: ${PERMISSIONS_FILE} cannot be trusted (${before.error}); refusing to overwrite it`)
  const out = writePermissions(root, { now, dryRun })
  return {
    ...out,
    from: before.source,
    was_legacy: before.state === 'migrated',
    notices: before.migrated?.notices ?? [],
  }
}

/** How loose a value is: Never, then Ask first, then Always. */
export const permissionRank = (value) => RANK[value] ?? NaN

/**
 * Set one row: always, ask or never. The locked send row, unknown rows and bad values are refused. `by: 'hax'` never
 * counts as the owner's choice, so it can only tighten a row.
 */
export function setPermission(root, { id, value, now = new Date(), by = 'owner', dryRun = false } = {}) {
  const row = PERMISSION_ROWS.find((r) => r.id === id)
  if (!row) throw new Error(`permission_set: "${id ?? ''}" is not one of the permissions`)
  if (row.locked) throw new Error(`permission_set: ${row.id === 'submit' ? '"Send an application" is locked to Only when I name it; it never moves' : lockedMessageOf(row)}`)
  if (!PERMISSION_VALUES.includes(value)) throw new Error('permission_set: value must be always, ask or never')
  const current = readPermissions(root, { now })
  if (current.closed) throw new Error(`permission_set: ${PERMISSIONS_FILE} cannot be trusted (${current.error}); fix or remove it before changing a permission`)
  if (by !== 'owner' && !(permissionRank(value) <= permissionRank(current.values[id]))) throw new Error(`permission_set: only the person can loosen "${row.label}"`)
  const values = { ...current.values, [id]: value }
  for (const locked of PERMISSION_ROWS) if (locked.locked) values[locked.id] = locked.value
  if (!dryRun) {
    // The owner's choice is recorded first: where it cannot be, nothing is written.
    if (by === 'owner') recordOwner(root, 'permission', id, value, { now })
    writeDoc(root, values, now)
  }
  const said = value === 'always' ? `Saved: Hax can do this on its own (${row.label}).` : value === 'ask' ? `Saved: Hax will ask you first (${row.label}).` : `Saved: Hax will not do this (${row.label}).`
  return { said, id, label: row.label, value, file: PERMISSIONS_FILE, policy: [...row.policy], ...(current.state === 'migrated' ? { migrated: true } : {}), ...(dryRun ? { dry_run: true } : {}) }
}

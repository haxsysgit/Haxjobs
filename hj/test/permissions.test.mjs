// Plan 033 S5 / Plan 041 S0 P1-7: the You Permissions rows and their mapping to the safety policy
// (harness/dsh/hj-policy/policy.json). One schema (hax.permissions/1), one reader/writer, strict validation and
// fail-closed reads; the send row is locked to "Only when I name it" and every other row moves between Always, Ask
// first and Never.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { writePerson } from './helpers.mjs'
import { PERMISSION_ROWS, LEVERS, readPermissions, readStandingRules, setPermission, writePermissions, migratePermissions, PERMISSIONS_FILE, PERMISSIONS_SCHEMA, LEGACY_PERMISSIONS_SCHEMA } from '../lib/permissions.mjs'
import { runOp, planOp } from '../lib/ops.mjs'

const NOW = new Date('2026-12-15T11:30:00Z')
const W = { by: 'owner', model: 'haxjobs-app', now: NOW }
const DEFAULTS = { find: 'always', prepare: 'always', submit: 'named', declarations: 'ask', signin: 'ask', messages: 'ask', notes: 'ask', browser: 'ask', away: 'always', docs: 'always' }
const CLOSED = { find: 'never', prepare: 'never', submit: 'named', declarations: 'ask', signin: 'ask', messages: 'never', notes: 'never', browser: 'never', away: 'never', docs: 'never' }
const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })

function root() {
  const dir = mkdtempSync(join(tmpdir(), 'hj-perms-'))
  made.push(dir)
  writePerson(dir)
  return dir
}

function writeDoc(dir, doc) {
  writeFileSync(join(dir, 'campaign', 'permissions.json'), typeof doc === 'string' ? doc : JSON.stringify(doc))
}

function writeLegacy(dir, ways, extra = {}) {
  writeDoc(dir, { schema: LEGACY_PERMISSIONS_SCHEMA, mode: 'ask_first', ways, ...extra })
}

test('041 S3: ten rows, send locked to Only when I name it, declarations and sign-in always ask, everything else Always / Ask first / Never', () => {
  assert.equal(PERMISSION_ROWS.length, 10)
  assert.deepEqual(PERMISSION_ROWS.map((r) => r.id), ['find', 'prepare', 'submit', 'declarations', 'signin', 'messages', 'notes', 'browser', 'away', 'docs'])
  const notes = PERMISSION_ROWS.find((r) => r.id === 'notes')
  assert.equal(notes.value, 'ask', 'connection notes are a per-person choice, not an inherited standing exception')
  assert.ok(!/linkedin/i.test(notes.label), 'the row is not tied to one person\'s network example')
  const submit = PERMISSION_ROWS.find((r) => r.id === 'submit')
  assert.equal(submit.locked, true)
  assert.equal(submit.value, 'named')
  assert.deepEqual(Object.keys(LEVERS), ['always', 'ask', 'never', 'named'])
  const r = root()
  const read = readPermissions(r, { now: NOW })
  assert.equal(read.rows.length, 10)
  assert.deepEqual(read.values, DEFAULTS)
  const s = read.rows.find((x) => x.id === 'submit')
  assert.equal(s.value, 'named')
  assert.equal(s.locked, true)
  assert.deepEqual(s.options, [{ key: 'named', label: 'Only when I name it' }])
  assert.deepEqual(read.rows.find((x) => x.id === 'messages').options.map((o) => o.label), ['Always', 'Ask first', 'Never'])
})

test('033 S5: a permission moves and stays saved; the locked send row, unknown rows and bad values are refused', () => {
  const r = root()
  const plan = planOp(r, 'permission_set', { id: 'messages', value: 'always' }, { now: NOW })
  assert.equal(plan.id, 'messages')
  assert.match(plan.says, /Message employers and agencies/)
  const out = runOp(r, 'permission_set', { id: 'messages', value: 'always' }, W)
  assert.equal(out.wrote, true)
  assert.equal(out.value, 'always')
  assert.equal(out.file, PERMISSIONS_FILE)
  assert.equal(readPermissions(r, { now: NOW }).values.messages, 'always')
  assert.match(readFileSync(join(r, PERMISSIONS_FILE), 'utf8'), /hax\.permissions\/1/)
  runOp(r, 'permission_set', { id: 'messages', value: 'never' }, W)
  assert.equal(readPermissions(r, { now: NOW }).values.messages, 'never')
  // The send rule never moves, in the op, in plan, in parse or in the module.
  assert.throws(() => planOp(r, 'permission_set', { id: 'submit', value: 'always' }, { now: NOW }), /locked to Only when I name it/)
  assert.throws(() => runOp(r, 'permission_set', { id: 'submit', value: 'always' }, W), /locked to Only when I name it/)
  assert.throws(() => setPermission(r, { id: 'submit', value: 'always', now: NOW }), /locked to Only when I name it/)
  for (const id of ['declarations', 'signin']) {
    assert.throws(() => runOp(r, 'permission_set', { id, value: 'always' }, W), /locked to "Always ask"/)
    assert.throws(() => setPermission(r, { id, value: 'always', now: NOW }), /locked to "Always ask"/)
  }
  assert.throws(() => runOp(r, 'permission_set', { id: 'nope', value: 'always' }, W), /not one of the permissions/)
  assert.throws(() => runOp(r, 'permission_set', { id: 'docs', value: 'named' }, W), /value must be always, ask or never/)
  // A dry run writes nothing; an absent file still reads the defaults.
  const r2 = root()
  const dry = runOp(r2, 'permission_set', { id: 'browser', value: 'never' }, { ...W, dryRun: true })
  assert.equal(dry.dry_run, true)
  assert.equal(existsSync(join(r2, PERMISSIONS_FILE)), false)
  assert.equal(readPermissions(r2, { now: NOW }).values.browser, 'ask')
  // P1-7: corrupt or invalid saved data now fails closed instead of falling back to defaults.
  writeFileSync(join(r2, PERMISSIONS_FILE), 'not json')
  const badJson = readPermissions(r2, { now: NOW })
  assert.equal(badJson.valid, false)
  assert.equal(badJson.closed, true)
  assert.equal(badJson.state, 'invalid')
  assert.match(badJson.error, /not valid JSON/)
  assert.deepEqual(badJson.values, CLOSED, 'invalid JSON closes every unlocked row and keeps submit named')
  writeFileSync(join(r2, PERMISSIONS_FILE), JSON.stringify({ schema: 'hax.permissions/1', values: { browser: 'sometimes', submit: 'always' } }))
  const invalid = readPermissions(r2, { now: NOW })
  assert.equal(invalid.valid, false)
  assert.equal(invalid.closed, true)
  assert.equal(invalid.values.browser, 'never')
  assert.equal(invalid.values.submit, 'named', 'the send row reads named even if a file says otherwise')
})

test('P1-7: missing file uses the documented defaults, valid and open, and reading writes nothing', () => {
  const r = root()
  const read = readPermissions(r, { now: NOW })
  assert.equal(read.schema, PERMISSIONS_SCHEMA)
  assert.equal(read.state, 'defaults')
  assert.equal(read.source, 'defaults')
  assert.equal(read.valid, true)
  assert.equal(read.closed, false)
  assert.deepEqual(read.values, DEFAULTS)
  assert.equal(existsSync(join(r, PERMISSIONS_FILE)), false)
})

test('P1-7: unified write/read round-trip places hax.permissions/1 and every row', () => {
  const r = root()
  const written = writePermissions(r, { now: NOW, values: { messages: 'always', notes: 'never', browser: 'always' } })
  assert.equal(written.file, PERMISSIONS_FILE)
  assert.equal(written.schema, PERMISSIONS_SCHEMA)
  assert.equal(written.values.submit, 'named')
  const file = JSON.parse(readFileSync(join(r, PERMISSIONS_FILE), 'utf8'))
  assert.deepEqual(Object.keys(file), ['schema', 'updated_on', 'values'])
  assert.equal(file.schema, PERMISSIONS_SCHEMA)
  assert.equal(file.updated_on, '2026-12-15')
  assert.deepEqual(file.values, { ...DEFAULTS, messages: 'always', notes: 'never', browser: 'always', submit: 'named' })
  const read = readPermissions(r, { now: NOW })
  assert.equal(read.state, 'saved')
  assert.equal(read.source, 'file')
  assert.equal(read.valid, true)
  assert.equal(read.closed, false)
  assert.equal(read.values.messages, 'always')
  assert.equal(read.values.notes, 'never')
  assert.equal(read.values.browser, 'always')
  assert.equal(read.values.submit, 'named')
  assert.equal(read.rows.length, 10)
  assert.equal(read.rows.find((x) => x.id === 'submit').value, 'named')
  assert.equal(read.rows.find((x) => x.id === 'declarations').value, 'ask')
  assert.equal(read.rows.find((x) => x.id === 'signin').value, 'ask')
  // setPermission reads the saved rows and writes the same unified snapshot back with one changed row.
  setPermission(r, { id: 'docs', value: 'ask', now: NOW })
  const after = readPermissions(r, { now: NOW })
  assert.equal(after.values.messages, 'always')
  assert.equal(after.values.docs, 'ask')
  assert.equal(after.values.submit, 'named')
  const again = JSON.parse(readFileSync(join(r, PERMISSIONS_FILE), 'utf8'))
  assert.equal(again.schema, PERMISSIONS_SCHEMA)
  assert.deepEqual(after.values, again.values)
  // An explicit write with the locked row moved is refused, not written.
  assert.throws(() => writePermissions(r, { now: NOW, values: { submit: 'always' } }), /locked to "named"/)
  assert.equal(readPermissions(r, { now: NOW }).values.submit, 'named')
})

test('P1-7: a legacy haxjobs.permissions/1 file migrates safely without losing choices or moving submit', () => {
  const r = root()
  writeLegacy(r, { apply: 'tell_me_after', message: 'tell_me_after', chase: 'tell_me_after', smaller_boards: 'tell_me_after', calendar: 'ask_first' }, {
    about: 'What Hax may do without asking.', set_at: '2026-12-11T10:00:00Z', note: 'At ask_first, Hax asks before it applies.',
  })
  const read = readPermissions(r, { now: NOW })
  assert.equal(read.schema, PERMISSIONS_SCHEMA)
  assert.equal(read.state, 'migrated')
  assert.equal(read.source, 'legacy')
  assert.equal(read.valid, true)
  assert.equal(read.closed, false)
  assert.equal(read.legacy, true)
  assert.equal(read.values.messages, 'always', 'message and chase tell_me_after are carried into messages')
  assert.equal(read.values.submit, 'named', 'old apply/smaller_boards cannot move the locked submit row')
  assert.equal(read.values.notes, 'ask', 'rows with no old equivalent keep the documented defaults')
  assert.equal(read.migrated.from, LEGACY_PERMISSIONS_SCHEMA)
  assert.equal(read.migrated.ways.apply, 'tell_me_after')
  assert.deepEqual(read.migrated.mapped, { messages: 'always', submit: 'named' })
  assert.deepEqual(read.migrated.superseded, ['apply', 'smaller_boards'])
  assert.deepEqual(read.migrated.unmapped, ['calendar'])
  assert.ok(read.migrated.notices.some((n) => /apply and smaller_boards/.test(n)))
  assert.ok(read.migrated.notices.some((n) => /calendar/.test(n)))
  // Writing through the one writer upgrades to hax.permissions/1 and keeps the migrated choice.
  const migrated = migratePermissions(r, { now: NOW })
  assert.equal(migrated.was_legacy, true)
  assert.equal(migrated.schema, PERMISSIONS_SCHEMA)
  assert.equal(migrated.values.messages, 'always')
  assert.equal(migrated.values.submit, 'named')
  assert.ok(migrated.notices.length > 0, 'the migration surfaces its notices')
  const file = JSON.parse(readFileSync(join(r, PERMISSIONS_FILE), 'utf8'))
  assert.equal(file.schema, PERMISSIONS_SCHEMA)
  assert.equal(file.values.messages, 'always')
  assert.equal(file.values.submit, 'named')
  assert.equal(readPermissions(r, { now: NOW }).state, 'saved')
  // The onboard-era file (all ways ask_first) reads as messages ask and never moves submit.
  const r2 = root()
  writeLegacy(r2, { apply: 'ask_first', message: 'ask_first', chase: 'ask_first', smaller_boards: 'ask_first', calendar: 'ask_first' })
  const old = readPermissions(r2, { now: NOW })
  assert.equal(old.state, 'migrated')
  assert.equal(old.closed, false)
  assert.equal(old.values.messages, 'ask')
  assert.equal(old.values.submit, 'named')
  assert.equal(readPermissions(r2, { now: NOW }).values.browser, 'ask')
  // Disagreeing message/chase settings resolve to the safer ask and say so.
  const r3 = root()
  writeLegacy(r3, { apply: 'ask_first', message: 'tell_me_after', chase: 'ask_first', smaller_boards: 'ask_first', calendar: 'ask_first' })
  const mixed = readPermissions(r3, { now: NOW })
  assert.equal(mixed.values.messages, 'ask')
  assert.ok(mixed.migrated.notices.some((n) => /disagreed/.test(n)))
  // setPermission migrates a legacy file rather than clobbering the preserved choice.
  setPermission(r3, { id: 'browser', value: 'never', now: NOW })
  const upgraded = JSON.parse(readFileSync(join(r3, PERMISSIONS_FILE), 'utf8'))
  assert.equal(upgraded.schema, PERMISSIONS_SCHEMA)
  assert.equal(upgraded.values.browser, 'never')
  assert.equal(upgraded.values.submit, 'named')
  // A partial legacy file (only one way named) keeps that explicit choice.
  const r4 = root()
  writeLegacy(r4, { message: 'tell_me_after' })
  const partialOld = readPermissions(r4, { now: NOW })
  assert.equal(partialOld.state, 'migrated')
  assert.equal(partialOld.values.messages, 'always')
  assert.equal(partialOld.values.submit, 'named')
})

test('P1-7: invalid JSON, foreign schema, bad rows and corrupt legacy data fail closed', () => {
  const r = root()
  const checkClosed = (label) => {
    const read = readPermissions(r, { now: NOW })
    assert.equal(read.valid, false, `${label}: valid is false`)
    assert.equal(read.closed, true, `${label}: closed is true`)
    assert.equal(read.invalid, true, `${label}: marked invalid`)
    assert.equal(read.state, 'invalid', `${label}: state is invalid`)
    assert.equal(read.schema, PERMISSIONS_SCHEMA)
    assert.deepEqual(read.values, CLOSED, `${label}: every unlocked row never, submit named`)
    assert.equal(read.values.submit, 'named')
    assert.equal(read.values.messages, 'never')
    assert.equal(read.values.notes, 'never')
    assert.equal(read.values.browser, 'never')
    assert.ok(read.error && typeof read.error === 'string')
  }
  writeFileSync(join(r, PERMISSIONS_FILE), 'not json')
  checkClosed('invalid JSON')
  writeFileSync(join(r, PERMISSIONS_FILE), JSON.stringify({ schema: 'hax.someone-else/1', values: { find: 'always', prepare: 'always', submit: 'named', messages: 'always', notes: 'ask', browser: 'always', away: 'always', docs: 'always' } }))
  checkClosed('foreign schema')
  assert.match(readPermissions(r, { now: NOW }).error, /schema|expected/)
  for (const [label, doc] of [
    ['no schema', { values: { messages: 'always' } }],
    ['not an object', []],
    ['null', null],
    ['invalid value', { schema: PERMISSIONS_SCHEMA, values: { browser: 'sometimes', notes: 'ask', messages: 'always' } }],
    ['unknown row', { schema: PERMISSIONS_SCHEMA, values: { unknown: 'always' } }],
    ['submit moved', { schema: PERMISSIONS_SCHEMA, values: { messages: 'always', submit: 'always' } }],
    ['values not an object', { schema: PERMISSIONS_SCHEMA, values: null }],
    ['unknown field', { schema: PERMISSIONS_SCHEMA, values: { messages: 'always' }, extra: true }],
    ['legacy bad way', { schema: LEGACY_PERMISSIONS_SCHEMA, ways: { message: 'sometimes' } }],
    ['legacy unknown way', { schema: LEGACY_PERMISSIONS_SCHEMA, ways: { calendar: 'ask_first', unknown: 'ask_first' } }],
    ['legacy missing ways', { schema: LEGACY_PERMISSIONS_SCHEMA, mode: 'ask_first' }],
  ]) {
    writeDoc(r, doc)
    checkClosed(label)
  }
  // Readers must not silently accept a corrupt file: writers refuse rather than overwriting it.
  writeFileSync(join(r, PERMISSIONS_FILE), 'not json')
  assert.throws(() => setPermission(r, { id: 'messages', value: 'always', now: NOW }), /cannot be trusted/)
  assert.throws(() => writePermissions(r, { now: NOW }), /cannot be trusted/)
  assert.throws(() => migratePermissions(r, { now: NOW }), /cannot be trusted/)
  assert.equal(readFileSync(join(r, PERMISSIONS_FILE), 'utf8'), 'not json', 'the corrupt file is left for a person to fix')
  // A valid partial file is still accepted and takes documented defaults for absent rows.
  writeDoc(r, { schema: PERMISSIONS_SCHEMA, updated_on: '2026-12-15', values: { messages: 'never' } })
  const partial = readPermissions(r, { now: NOW })
  assert.equal(partial.valid, true)
  assert.equal(partial.closed, false)
  assert.equal(partial.values.messages, 'never')
  assert.equal(partial.values.submit, 'named')
  assert.equal(partial.values.find, 'always')
})

test('033 S5 policy test: every permission row maps to real levers in hj-policy, and the send rule is locked', () => {
  const policy = JSON.parse(readFileSync(join(import.meta.dirname, '..', '..', 'harness', 'dsh', 'hj-policy', 'policy.json'), 'utf8'))
  const has = (path) => {
    const parts = String(path).split('.')
    let at = policy
    for (const p of parts) { if (!at || typeof at !== 'object' || !(p in at)) return false; at = at[p] }
    return at !== undefined && at !== null
  }
  for (const row of PERMISSION_ROWS) {
    assert.ok(Array.isArray(row.policy) && row.policy.length > 0, `${row.id} maps to policy levers`)
    for (const lever of row.policy) assert.ok(has(lever), `${row.id}: ${lever} is a real lever in hj-policy/policy.json`)
  }
  // The send row stands for the supervised-submit and never-send-when levers, and it is locked to named.
  const submit = PERMISSION_ROWS.find((r) => r.id === 'submit')
  assert.deepEqual(submit.policy, ['browser.supervised_submit', 'browser.never_send_when'])
  assert.equal(submit.locked, true)
  assert.equal(submit.value, 'named')
  assert.ok(has('browser.supervised_submit.allowed'))
  assert.ok(/prefer not|do not/i.test(String(policy.browser.never_send_when)))
  // The policy file is data; the mapping never changes it, and the policy stays unmounted (no profile row mounts it).
  assert.equal(policy.purpose.length > 0, true)
  const before = readFileSync(join(import.meta.dirname, '..', '..', 'harness', 'dsh', 'hj-policy', 'policy.json'), 'utf8')
  const r = root()
  runOp(r, 'permission_set', { id: 'docs', value: 'ask' }, W)
  assert.equal(readFileSync(join(import.meta.dirname, '..', '..', 'harness', 'dsh', 'hj-policy', 'policy.json'), 'utf8'), before, 'changing a permission never edits the safety policy')
})


test('041 S3: standing rule caps come from campaign/network/network.json and fail closed', () => {
  const r = root()
  assert.equal(readStandingRules(r).available, false, 'no network file closes the standing rule')
  assert.equal(readStandingRules(r).closed, true)
  mkdirSync(join(r, 'campaign', 'network'), { recursive: true })
  writeFileSync(join(r, 'campaign', 'network', 'network.json'), JSON.stringify({ schema: 'hax.network/1', caps: { invitations: { day: 10, week: 50 }, messages: { day: 15 } } }))
  const live = readStandingRules(r)
  assert.equal(live.available, true)
  assert.equal(live.closed, false)
  assert.deepEqual(live.caps, { invitations: { day: 10, week: 50 }, messages: { day: 15 } })
  assert.equal(live.source, 'campaign/network/network.json')
  // readPermissions carries the same live caps for Settings; the row still uses the documented default.
  const read = readPermissions(r, { now: NOW })
  assert.deepEqual(read.standing.caps, live.caps)
  assert.equal(read.values.notes, 'ask')
  writeFileSync(join(r, 'campaign', 'network', 'network.json'), '{broken')
  assert.equal(readStandingRules(r).available, false)
  assert.equal(readStandingRules(r).closed, true)
  assert.equal(readPermissions(r, { now: NOW }).standing.available, false)
})

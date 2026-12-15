// Plan 033 S5: the You Permissions rows and their mapping to the safety policy (harness/dsh/hj-policy/policy.json).
// The send row is locked to "Only when I name it"; every other row moves between Always, Ask first and Never.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, readFileSync, rmSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { writePerson } from './helpers.mjs'
import { PERMISSION_ROWS, LEVERS, readPermissions, setPermission, PERMISSIONS_FILE } from '../lib/permissions.mjs'
import { runOp, planOp } from '../lib/ops.mjs'

const NOW = new Date('2026-12-15T11:30:00Z')
const W = { by: 'owner', model: 'haxjobs-app', now: NOW }
const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })

function root() {
  const dir = mkdtempSync(join(tmpdir(), 'hj-perms-'))
  made.push(dir)
  writePerson(dir)
  return dir
}

test('033 S5: eight rows, the send row locked to Only when I name it, everything else Always / Ask first / Never', () => {
  assert.equal(PERMISSION_ROWS.length, 8)
  assert.deepEqual(PERMISSION_ROWS.map((r) => r.id), ['find', 'prepare', 'submit', 'messages', 'notes', 'browser', 'away', 'docs'])
  const submit = PERMISSION_ROWS.find((r) => r.id === 'submit')
  assert.equal(submit.locked, true)
  assert.equal(submit.value, 'named')
  assert.deepEqual(Object.keys(LEVERS), ['always', 'ask', 'never', 'named'])
  const r = root()
  const read = readPermissions(r, { now: NOW })
  assert.equal(read.rows.length, 8)
  assert.deepEqual(read.values, { find: 'always', prepare: 'always', submit: 'named', messages: 'ask', notes: 'always', browser: 'ask', away: 'always', docs: 'always' })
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
  assert.throws(() => runOp(r, 'permission_set', { id: 'nope', value: 'always' }, W), /not one of the permissions/)
  assert.throws(() => runOp(r, 'permission_set', { id: 'docs', value: 'named' }, W), /value must be always, ask or never/)
  // A dry run writes nothing; an absent file still reads the defaults.
  const r2 = root()
  const dry = runOp(r2, 'permission_set', { id: 'browser', value: 'never' }, { ...W, dryRun: true })
  assert.equal(dry.dry_run, true)
  assert.equal(existsSync(join(r2, PERMISSIONS_FILE)), false)
  assert.equal(readPermissions(r2, { now: NOW }).values.browser, 'ask')
  // A malformed saved file falls back to the defaults rather than inventing values.
  writeFileSync(join(r2, PERMISSIONS_FILE), 'not json')
  assert.equal(readPermissions(r2, { now: NOW }).values.browser, 'ask')
  writeFileSync(join(r2, PERMISSIONS_FILE), JSON.stringify({ schema: 'hax.permissions/1', values: { browser: 'sometimes', submit: 'always' } }))
  const fallback = readPermissions(r2, { now: NOW })
  assert.equal(fallback.values.browser, 'ask')
  assert.equal(fallback.values.submit, 'named', 'the send row reads named even if a file says otherwise')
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

// Plan 041 S0: host-enforced submit freeze (owner, 19 December 2026: live Apply-for-me and submits frozen until the
// owner approval boundary and submit preflight are green).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { writePerson } from './helpers.mjs'
import { readFreeze, submitFrozen, FREEZE_FILE, FREEZE_SCHEMA } from '../lib/freeze.mjs'
import { planOp } from '../lib/ops.mjs'

const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })
const NOW = new Date('2026-12-19T10:00:00Z')
const APP = '2026-12-19-acme-analyst'

function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'hj-freeze-'))
  made.push(root)
  writePerson(root)
  writeFileSync(join(root, 'campaign', 'timeline.jsonl'), JSON.stringify({
    ts: '2026-12-19T09:00:00Z', event: 'role/scored', app_id: APP, campaign_id: 'c1', model_revision: 18,
    by: 'agent', model: 'test', company: 'Acme', role: 'Analyst', url: 'https://example.test/acme',
    first_seen_at: '2026-12-19', verdict: 'APPLY', score: 80,
  }) + '\n')
  mkdirSync(join(root, 'campaign', 'applications', APP), { recursive: true })
  return root
}
const setFreeze = (root, doc) => {
  mkdirSync(join(root, 'campaign', 'actions'), { recursive: true })
  writeFileSync(join(root, ...FREEZE_FILE.split('/')), typeof doc === 'string' ? doc : JSON.stringify(doc))
}

test('041 S0: no freeze file means submits are allowed; a valid freeze blocks job_apply', () => {
  const root = fixture()
  assert.equal(readFreeze(root).frozen, false)
  assert.equal(submitFrozen(root), null)
  setFreeze(root, { schema: FREEZE_SCHEMA, submit: true, since: '2026-12-19', reason: 'Plan 041 boundary work' })
  assert.equal(readFreeze(root).frozen, true)
  assert.match(submitFrozen(root).error, /frozen/i)
  assert.throws(() => planOp(root, 'job_apply', { app_id: APP }, { now: NOW }), /Application submits are frozen/)
})

test('041 S0: the freeze fails closed on an unreadable, foreign-schema or non-boolean file', () => {
  const root = fixture()
  for (const bad of ['{not json', { schema: 'other/1', submit: true }, { schema: FREEZE_SCHEMA, submit: 'yes' }]) {
    setFreeze(root, bad)
    assert.equal(readFreeze(root).frozen, true, `should fail closed for ${JSON.stringify(bad)}`)
    assert.match(submitFrozen(root).error, /frozen/i)
  }
  setFreeze(root, { schema: FREEZE_SCHEMA, submit: false })
  assert.equal(readFreeze(root).frozen, false)
  assert.equal(submitFrozen(root), null)
})

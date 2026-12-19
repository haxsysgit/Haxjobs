// Plan 037: researched strategy library, append-only research notes, and job search paths (the new "way in").
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { writePerson } from './helpers.mjs'
import {
  readStrategies, proposeStrategy, updateStrategy, activateStrategy, retireStrategy, selectStrategy,
  addResearch, readResearch, createPath, readPath, readPaths, updatePathStep, setPathOutcome, validateStrategy, STRATEGY_FILE,
} from '../lib/strategies.mjs'

const NOW = new Date('2026-12-17T18:30:00Z')
const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })
function root() { const r = mkdtempSync(join(tmpdir(), 'hj-strategy-')); made.push(r); writePerson(r); return r }
function sample(over = {}) {
  return {
    id: 'test-cleaning', title: 'Cleaning via agencies', track: 'income-hands-on',
    scope: { profiles: ['cleaning'], keywords: ['cleaner', 'cleaning operative'], role_families: ['cleaning'] },
    thesis: 'Cleaning roles are filled through agencies and employer portals, not hiring-manager searches.',
    channels: [{ id: 'agency', label: 'Agencies', description: 'Register and call branches', effort: 'medium' }, { id: 'portal', label: 'Employer portal' }],
    steps: [
      { id: 'eligibility', label: 'Check right to work, DBS and shifts', actor: 'agent', tool: 'posting_facts' },
      { id: 'apply', label: 'Apply through the portal or agency', actor: 'agent', tool: 'site_fill', approval: 'owner names the role' },
      { id: 'owner-form', label: 'Owner signs in if the portal asks', actor: 'owner' },
    ],
    people_policy: 'optional',
    artefacts: ['hands-on CV'], eligibility: ['right to work', 'DBS where required'],
    evidence: [{ title: 'DBS cleaners', url: 'https://example.test/cleaning-jobs', publisher: 'Test board', date: '2026-12-17', claim: 'Agencies advertise cleaning roles in London.', confidence: 'medium' }],
    follow_up: 'Follow up once after 3-5 days', outcome_measures: ['applications', 'interviews'], reviewed_at: '2026-12-17', review_by: '2026-12-31',
    ...over,
  }
}

test('strategy library: propose, validate, activate, select, version and retire', () => {
  const r = root()
  assert.equal(existsSync(join(r, STRATEGY_FILE)), false)
  const bad = proposeStrategy.bind(null, r)
  assert.throws(() => bad(sample({ evidence: [] })), /at least one evidence source/)
  assert.throws(() => bad(sample({ evidence: [{ title: 'x', url: 'not-a-url', claim: 'y' }] })), /http\(s\) URL/)
  assert.throws(() => bad(sample({ steps: [{ id: 'a', label: 'x', actor: 'robot' }] })), /actor must be one of/)
  assert.throws(() => bad(sample({ people_policy: 'maybe' })), /people_policy must be one of/)
  assert.equal(readStrategies(r).strategies.length, 0, 'refused proposals write nothing')

  const p = proposeStrategy(r, sample(), { now: NOW })
  assert.equal(p.strategy.status, 'draft')
  assert.equal(p.strategy.version, 1)
  assert.equal(selectStrategy(r, { track: 'income-hands-on', profile: 'cleaning', role: 'Cleaning Operative' }), null, 'draft strategies are not selected')
  const active = activateStrategy(r, 'test-cleaning', { by: 'agent', model: 'test', now: NOW })
  assert.equal(active.strategy.status, 'active')
  assert.equal(selectStrategy(r, { track: 'income-hands-on', profile: 'cleaning', role: 'Cleaning Operative VA136' }).id, 'test-cleaning')
  assert.equal(selectStrategy(r, { track: 'ai-software', profile: 'software', role: 'Software Engineer' }), null)

  const up = updateStrategy(r, 'test-cleaning', { thesis: 'Updated thesis after research.' }, { now: NOW, why: 'new evidence' })
  assert.equal(up.strategy.version, 2)
  assert.equal(up.strategy.history.length, 1)
  assert.equal(up.strategy.status, 'active', 'an update keeps the status unless told otherwise')
  assert.equal(up.strategy.history[0].snapshot.thesis, sample().thesis)
  assert.ok(validateStrategy(up.strategy).length === 0)

  const retired = retireStrategy(r, 'test-cleaning', { why: 'superseded', now: NOW })
  assert.equal(retired.strategy.status, 'retired')
  assert.equal(selectStrategy(r, { track: 'income-hands-on' }), null)
  assert.throws(() => activateStrategy(r, 'test-cleaning', { now: NOW }), /retired/)
})

test('research notes: append-only with sources and validation', () => {
  const r = root()
  const rec = addResearch(r, { track: 'income-hands-on', question: 'How do cleaning roles get filled in London?', findings: 'Agencies and portals dominate; people search is not the norm.', sources: [{ title: 'DBS cleaners', url: 'https://example.test/clean', publisher: 'Board', date: '2026-12-17' }], confidence: 'medium', strategy_ids: ['test-cleaning'] }, { now: NOW })
  assert.equal(rec.note.track, 'income-hands-on')
  assert.equal(readResearch(r).notes.length, 1)
  assert.throws(() => addResearch(r, { track: 'x', question: 'q', findings: 'f', sources: [] }, { now: NOW }), /at least one source/)
  assert.throws(() => addResearch(r, { track: 'x', question: 'q', findings: 'f', sources: [{ title: 't', url: 'ftp://x' }] }, { now: NOW }), /http\(s\) URL/)
  assert.equal(readResearch(r).notes.length, 1, 'refused notes write nothing')
  addResearch(r, { track: 'ai-software', question: 'q2', findings: 'f2', sources: [{ title: 't', url: 'https://example.test/2' }] }, { now: NOW })
  assert.equal(readResearch(r).notes.length, 2)
})

test('job search paths: create from an active strategy, step updates and blockers, outcome, idempotent', () => {
  const r = root()
  proposeStrategy(r, sample(), { now: NOW })
  assert.throws(() => createPath(r, '2026-12-16-anabas-cleaning-operative-va136', { strategy: 'test-cleaning', now: NOW }), /activate it before creating paths/)
  activateStrategy(r, 'test-cleaning', { now: NOW })
  const app = '2026-12-16-anabas-cleaning-operative-va136'
  const made1 = createPath(r, app, { strategy: 'test-cleaning', track: 'income-hands-on', now: NOW })
  assert.equal(made1.path.schema, 'hax.path/1')
  assert.equal(made1.path.owner_agent, 'hax-track-income-hands-on')
  assert.deepEqual(made1.path.steps.map((s) => s.id), ['eligibility', 'apply', 'owner-form'])
  assert.equal(made1.path.steps[1].approval, 'owner names the role')
  assert.equal(made1.path.next_action, 'Check right to work, DBS and shifts')
  const again = createPath(r, app, { strategy: 'test-cleaning', now: NOW })
  assert.equal(again.existed, true)

  updatePathStep(r, app, 'eligibility', { status: 'done', note: 'right to work and DBS checked', by: 'agent', model: 'test', now: NOW })
  assert.equal(readPath(r, app).steps[0].status, 'done')
  assert.ok(readPath(r, app).steps[0].done_at)
  updatePathStep(r, app, 'apply', { status: 'waiting_owner', note: 'Ready to submit; awaiting owner naming', now: NOW })
  assert.equal(readPath(r, app).blockers.length, 1)
  assert.equal(readPath(r, app).blockers[0].step, 'apply')
  updatePathStep(r, app, 'apply', { status: 'done', note: 'submitted via Eploy', now: NOW })
  assert.equal(readPath(r, app).blockers.length, 0)
  assert.equal(readPath(r, app).next_action, 'Owner signs in if the portal asks')
  assert.throws(() => updatePathStep(r, app, 'nope', { status: 'done' }), /no step nope/)

  const out = setPathOutcome(r, app, { outcome: 'submitted', note: 'Awaiting acknowledgement', now: NOW })
  assert.equal(out.path.outcome.status, 'submitted')
  assert.equal(readPaths(r).paths.length, 1)
  setPathOutcome(r, app, { outcome: 'rejected', note: 'No reply after interview', now: NOW })
  assert.equal(readPath(r, app).state, 'closed')
  assert.throws(() => createPath(r, 'not-an-app-id', { strategy: 'test-cleaning' }), /not an app_id/)
})

// Plan 036: a submission can never outrun its score or its pack, and legacy holes must stay listed.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { writePerson } from './helpers.mjs'
import { append, readTimeline } from '../lib/timeline.mjs'
import { rebuildCanonicalState } from '../lib/data/state.mjs'
import { auditCampaign } from '../lib/data/audit.mjs'
import { CODE_ROOT } from '../lib/code.mjs'

const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })
const NOW = new Date('2026-12-17T12:00:00Z')
const ts = '2026-12-17T17:00:00Z'
const A = '2026-12-17-acme-analyst'
const B = '2026-12-17-beta-cleaner'
const C = '2026-12-17-gamma-support'
const base = (app) => ({ ts, app_id: app, campaign_id: 'c1', model_revision: 18, by: 'agent', model: 'deepseek-flash' })
const scored = (app) => ({ ...base(app), event: 'role/scored', company: 'Acme', role: 'Analyst', url: `https://acme.example/${app}`, first_seen_at: '2026-12-17', profile: 'analysis', found_via: 'owner', verdict: 'APPLY', score: 70 })
const staged = (app) => ({ ...base(app), event: 'application/staged', company: 'Acme', role: 'Analyst', url: `https://acme.example/${app}`, profile: 'analysis', cv_variant: 'analysis', claim_states_used: ['user_reported'], pack_sha: 'pack-hash' })
const submitted = (app) => ({ ...base(app), event: 'application/submitted', submitted_at: '2026-12-17', treatment: 'T1', source: 'acme.example', first_seen_at: '2026-12-17' })
const opts = { campaignId: 'c1', packFrom: null, assessFrom: null, profiles: ['analysis'] }

function blank() {
  const root = mkdtempSync(join(tmpdir(), 'hj-subguard-')); made.push(root)
  writePerson(root, { revision: 18 })
  return root
}
function withModel(root) {
  mkdirSync(join(root, 'model', 'source'), { recursive: true })
  mkdirSync(join(root, 'model', 'person'), { recursive: true })
  writeFileSync(join(root, 'model', 'model.json'), JSON.stringify({ model_id: 'ada-example', person: 'Ada Example', revision: 1, as_of: '2027-01-02', schema: 'hax.model.sources/3' }, null, 2) + '\n')
  writeFileSync(join(root, 'model', 'CHANGES.jsonl'), JSON.stringify({ revision: 1, date: '2027-01-01', action: 'added', paths: ['person/identity', 'source/owner-2027-01-01'], source: 'source/owner-2027-01-01', why: 'Ada first gave her details.' }) + '\n')
  cpSync(join(CODE_ROOT, 'hj/model/test/fixtures/ada/source/owner-2027-01-01.json'), join(root, 'model/source/owner-2027-01-01.json'))
  cpSync(join(CODE_ROOT, 'hj/model/test/fixtures/ada/person/identity.json'), join(root, 'model/person/identity.json'))
  writeFileSync(join(root, 'campaign', 'person-rules.md'), '# Test Person: the person\'s pack\n\n## Right to work\n\nFull right to work in the UK.\n\n## Standing owner decisions\n\n1. **Pay is delegated** (owner, 2026-12-01). No pay floor.\n\n## Voice\n\n- Short and plain.\n')
  writeFileSync(join(root, 'Test_Person_Answer_Bank.json'), JSON.stringify({ bank_id: 'test', revision: 3, as_of: '2026-12-16', model_file: 'Test_Person_Applicant_Model.json', model_revision: 1, purpose: 'Answers', how_to_use: ['One'], entries: [{ id: 'question/name', category: 'identity', wordings: ['Name'], answer_from: ['person/identity.full_name'], autonomy: 'agent_fills' }] }, null, 2) + '\n')
  const env = { ...process.env, HJ_ROOT: root, HAXJOBS_HOME: '/nonexistent-hj-subguard', HJ_NO_HISTORY: '1' }
  for (const args of [['model', 'build', '--force'], ['model', 'names', '--write']]) {
    const r = spawnSync(process.execPath, [join(CODE_ROOT, 'hj', 'bin', 'hj.mjs'), ...args], { cwd: root, env, encoding: 'utf8' })
    assert.equal(r.status, 0, r.stdout + r.stderr)
  }
  return root
}
function appDir(root, id) { return join(root, 'campaign', 'applications', id) }

test('append refuses staged/submitted before a role/scored line, and staged without a pack folder', () => {
  const root = blank()
  const tl = join(root, 'campaign', 'timeline.jsonl')
  assert.throws(() => append(tl, staged(A), opts), /no role\/scored line exists/)
  assert.equal(readTimeline(tl).events.length, 0, 'nothing written')
  append(tl, scored(A), opts)
  assert.throws(() => append(tl, staged(A), opts), /no application folder with a pack/)
  assert.equal(readTimeline(tl).events.length, 1, 'still only the score')
  const dir = appDir(root, A); mkdirSync(dir, { recursive: true }); writeFileSync(join(dir, 'posting.md'), '# Posting\n')
  append(tl, staged(A), opts)
  assert.equal(readTimeline(tl).events.at(-1).event, 'application/staged')
})

test('append refuses submitted without pack evidence, and accepts it once the pack is there', () => {
  const root = blank()
  const tl = join(root, 'campaign', 'timeline.jsonl')
  append(tl, scored(A), opts)
  const dir = appDir(root, A); mkdirSync(dir, { recursive: true }); writeFileSync(join(dir, 'posting.md'), '# Posting\n')
  append(tl, staged(A), opts)
  assert.throws(() => append(tl, submitted(A), opts), /lacks pack evidence/)
  writeFileSync(join(dir, 'SEND.md'), '# Send\n'); writeFileSync(join(dir, 'cv.md'), '# CV\n')
  append(tl, submitted(A), opts)
  assert.equal(readTimeline(tl).events.at(-1).event, 'application/submitted')
  // A second role with a score but no folder cannot be submitted either.
  append(tl, scored(B), opts)
  assert.throws(() => append(tl, submitted(B), opts), /no application folder with a pack/)
})

test('audit: new missing-score or missing-folder submissions are errors; listed legacy ones are warnings', async () => {
  const root = withModel(blank())
  const tl = join(root, 'campaign', 'timeline.jsonl')
  // X: scored + submitted, but no folder. Y: staged + submitted with a folder, but no score. Directly written because
  // the append guard would refuse both, exactly as historical records were written before the guard.
  const ev = (o) => JSON.stringify(o) + '\n'
  // Old dates let the records stand as historical lines under the cutover rules; the guard is not involved because
  // these lines are written directly, the way the pre-Plan-036 records were.
  const old = (o) => ({ campaign_id: 'c1', model_revision: 18, by: 'agent', model: 'deepseek-flash', ...o })
  writeFileSync(tl, [
    old({ ts: '2026-11-04T10:00:00Z', event: 'role/scored', app_id: A, company: 'Acme', role: 'Analyst', url: 'https://acme.example/a', first_seen_at: '2026-11-04', verdict: 'APPLY', score: 70, found_via: 'owner' }),
    old({ ts: '2026-11-04T10:05:00Z', event: 'application/submitted', app_id: A, submitted_at: '2026-11-04', treatment: 'T1', source: 'acme.example', first_seen_at: '2026-11-04' }),
    old({ ts: '2026-11-04T10:01:00Z', event: 'application/staged', app_id: B, company: 'Beta', role: 'Cleaner', url: 'https://beta.example/b', track: 'analysis', cv_variant: 'analysis', claim_states_used: ['user_reported'] }),
    old({ ts: '2026-11-04T10:05:00Z', event: 'application/submitted', app_id: B, submitted_at: '2026-11-04', treatment: 'T1', source: 'beta.example', first_seen_at: '2026-11-04' }),
  ].map(ev).join(''))
  mkdirSync(appDir(root, B), { recursive: true })
  writeFileSync(join(appDir(root, B), 'posting.md'), '# Posting\n'); writeFileSync(join(appDir(root, B), 'SEND.md'), '# Send\n')
  await rebuildCanonicalState(root, { at: NOW, modelAudit: false })
  const bad = await auditCampaign(root, { at: NOW, includeModelAudit: false })
  assert.equal(bad.ok, false)
  assert.ok(bad.errors.some((e) => e.code === 'submitted-without-dir' && e.detail?.sample?.includes(A)), JSON.stringify(bad.errors))
  assert.ok(bad.errors.some((e) => e.code === 'submission-without-score' && e.detail?.sample?.includes(B)), JSON.stringify(bad.errors))
  // Listing both as legacy exceptions turns the errors into warnings and keeps the audit ok.
  writeFileSync(join(root, 'campaign', 'data-exceptions.json'), JSON.stringify({
    schema: 'hax.data-exceptions/1', recorded_at: '2026-12-17T12:00:00Z', exceptions: [
      { id: A, kind: 'submission-without-folder', reason: 'legacy test submission without a pack' },
      { id: B, kind: 'submission-without-score', reason: 'legacy test submission without a score' },
    ],
  }) + '\n')
  const ok = await auditCampaign(root, { at: NOW, includeModelAudit: false })
  assert.equal(ok.ok, true, JSON.stringify(ok.errors))
  assert.ok(ok.warnings.some((w) => w.code === 'submitted-without-dir' && w.message.includes('legacy exception')))
  assert.ok(ok.warnings.some((w) => w.code === 'submission-without-score' && w.message.includes('legacy exception')))
  assert.equal(ok.checks.applications.legacy_exceptions.used, 2)
  // An exception that matches nothing is called out, not silently ignored.
  writeFileSync(join(root, 'campaign', 'data-exceptions.json'), JSON.stringify({
    schema: 'hax.data-exceptions/1', recorded_at: '2026-12-17T12:00:00Z', exceptions: [
      { id: A, kind: 'submission-without-folder', reason: 'legacy' },
      { id: B, kind: 'submission-without-score', reason: 'legacy' },
      { id: C, kind: 'submission-without-folder', reason: 'not present' },
    ],
  }) + '\n')
  const unused = await auditCampaign(root, { at: NOW, includeModelAudit: false })
  assert.equal(unused.ok, true)
  assert.ok(unused.warnings.some((w) => w.code === 'unused-exception'))
})

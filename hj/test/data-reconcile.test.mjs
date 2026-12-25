// Plan 035: reconciliation of two campaign forks into one canonical person folder.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { planReconcile, reconcileCampaign, asReconcileText } from '../lib/data/reconcile.mjs'
import { readTimeline, check } from '../lib/timeline.mjs'
import { loadPerson } from '../lib/person.mjs'
import { spawnSync } from 'node:child_process'
import { CODE_ROOT } from '../lib/code.mjs'

const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })

const APP = (n) => `2026-12-0${n}-acme-role-${n}`
const ev = (app, ts, event, extra = {}, campaign = 'c1') => ({ ts, event, app_id: app, campaign_id: campaign, model_revision: 1, by: 'agent', model: 'deepseek-flash', ...(event === 'role/scored' ? { found_via: 'owner' } : {}), ...extra })
const line = (e) => JSON.stringify(e) + '\n'
const writeJson = (file, data) => { mkdirSync(join(file, '..'), { recursive: true }); writeFileSync(file, JSON.stringify(data, null, 2) + '\n') }

function makeModel(root, revision, objects = {}, changes = []) {
  mkdirSync(join(root, 'model'), { recursive: true })
  writeJson(join(root, 'model', 'model.json'), { model_id: 'test-applicant-model', person: 'Test Person', revision, as_of: '2026-12-15', schema: 'hax.model.sources/3' })
  writeFileSync(join(root, 'model', 'CHANGES.jsonl'), changes.map((c) => JSON.stringify(c)).join('\n') + (changes.length ? '\n' : ''))
  for (const [id, obj] of Object.entries(objects)) {
    const [type] = id.split('/')
    mkdirSync(join(root, 'model', type), { recursive: true })
    writeJson(join(root, 'model', `${id}.json`), obj)
  }
}

function sourcePack() {
  const root = mkdtempSync(join(tmpdir(), 'hj-reconcile-from-')); made.push(root)
  writeJson(join(root, 'hax.person.json'), {
    schema: 'hax.person/1', person: { id: 'test', full_name: 'Test Person', file_stem: 'Test_Person' }, campaign: { id: 'c1' },
    paths: { applicant_model: 'Old_Model.json', model_sources: 'model', answer_bank: 'Old_Bank.json', targeting: 'campaign/targeting.md', decisions: 'campaign/surfaces/DECISIONS.md', person_rules: 'campaign/person-rules.md', owner_actions: 'campaign/owner-actions.md', policy: 'campaign/surfaces/policy.json', cv_dir: 'campaign/cv', cv_style: 'campaign/cv/cv-style.html', applications: 'campaign/applications', timeline: 'campaign/timeline.jsonl', watch_inbox: 'campaign/watch/inbox' },
  })
  const shared = [ev(APP(1), '2026-12-01T10:00:00Z', 'role/scored', { company: 'Acme', role: 'Role 1', url: 'https://acme.example/1', first_seen_at: '2026-12-01', verdict: 'MAYBE', score: 50, profile: 'default' })]
  const sourceOnly = [
    ev(APP(2), '2026-12-02T10:00:00Z', 'role/scored', { company: 'Acme', role: 'Role 2', url: 'https://acme.example/2', first_seen_at: '2026-12-02', verdict: 'APPLY', score: 70, profile: 'default' }),
    ev(APP(2), '2026-12-02T11:00:00Z', 'application/staged', { company: 'Acme', role: 'Role 2', url: 'https://acme.example/2', cv_variant: 'default', claim_states_used: ['user_reported'], profile: 'default' }),
  ]
  mkdirSync(join(root, 'campaign'), { recursive: true })
  writeFileSync(join(root, 'campaign', 'timeline.jsonl'), [...shared, ...sourceOnly].map(line).join(''))
  makeModel(root, 2, {}, [{ revision: 2, date: '2026-12-15', source: 'source/owner-2026-12-15-fix', action: 'corrected', paths: ['person/name'], why: 'merged fix' }])
  writeFileSync(join(root, 'model', 'CHANGES.jsonl'), [
    { revision: 1, date: '2026-12-01', source: 'source/owner-2026-12-01', action: 'added', paths: ['person/name'], why: 'first' },
    { revision: 2, date: '2026-12-15', source: 'source/owner-2026-12-15-fix', action: 'corrected', paths: ['person/name'], why: 'merged fix' },
  ].map((c) => JSON.stringify(c)).join('\n') + '\n')
  writeJson(join(root, 'Old_Model.json'), { schema: 'hax.model/3', revision: 2, objects: {} })
  writeJson(join(root, 'Old_Bank.json'), { bank_id: 'test-answer-bank', revision: 4, as_of: '2026-12-02', entries: [{ id: 'question/name', wordings: ['Name'], autonomy: 'agent_fills', answer_from: ['person/name'] }], autonomy_levels: { agent_fills: 'fill' }, change_log: [{ revision: 4, date: '2026-12-02', summary: 'x' }] })
  writeFileSync(join(root, 'campaign', 'person-rules.md'), '# Test\n\n## Right to work\n\nFull right to work.\n\n## Voice\n\n- Short.\n')
  writeJson(join(root, 'campaign', 'surfaces', 'DECISIONS.md'), { text: '# Decisions\n' })
  writeJson(join(root, 'campaign', 'surfaces', 'policy.json'), {})
  mkdirSync(join(root, 'campaign', 'applications', APP(2)), { recursive: true })
  writeFileSync(join(root, 'campaign', 'applications', APP(2), 'posting.md'), '# Posting\n')
  writeFileSync(join(root, 'campaign', 'applications', APP(2), 'fit.md'), '# Fit\n')
  return root
}

function targetPack() {
  const root = mkdtempSync(join(tmpdir(), 'hj-reconcile-to-')); made.push(root)
  writeJson(join(root, 'hax.person.json'), {
    schema: 'hax.person/1', person: { id: 'test', full_name: 'Test Person', file_stem: 'Test_Person' }, campaign: { id: 'arinze-1' },
    paths: { applicant_model: 'model/build.json', model_sources: 'model', answer_bank: 'bank.json', targeting: 'campaign/targeting.md', decisions: 'campaign/decisions.md', person_rules: 'rules.md', owner_actions: 'campaign/owner-actions.md', policy: 'campaign/surfaces/policy.json', cv_dir: 'campaign/cv', cv_style: 'campaign/cv/cv-style.html', applications: 'campaign/applications', timeline: 'campaign/timeline.jsonl', watch_inbox: 'campaign/watch/inbox' },
  })
  const shared = [ev(APP(1), '2026-12-01T10:00:00Z', 'role/scored', { company: 'Acme', role: 'Role 1', url: 'https://acme.example/1', first_seen_at: '2026-12-01', verdict: 'MAYBE', score: 50, profile: 'default' }, 'arinze-1')]
  const targetOnly = [ev(APP(3), '2026-12-03T10:00:00Z', 'role/scored', { company: 'Beta', role: 'Role 3', url: 'https://beta.example/3', first_seen_at: '2026-12-03', verdict: 'SKIP', score: 20, profile: 'default' }, 'arinze-1')]
  mkdirSync(join(root, 'campaign'), { recursive: true })
  writeFileSync(join(root, 'campaign', 'timeline.jsonl'), [...shared, ...targetOnly].map(line).join(''))
  makeModel(root, 1, {}, [{ revision: 1, date: '2026-12-01', source: 'source/owner-2026-12-01', action: 'added', paths: ['person/name'], why: 'first' }])
  build(root)
  writeFileSync(join(root, 'rules.md'), '# Stub\n\n## Voice\n\nNot set yet.\n')
  writeFileSync(join(root, 'campaign', 'decisions.md'), '# Stub\n')
  writeJson(join(root, 'bank.json'), { bank_id: 'test-answer-bank', revision: 0, as_of: '2026-12-01', model_file: 'model/build.json', model_revision: 0, purpose: 'Answers', how_to_use: ['One'], entries: [] })
  writeJson(join(root, 'campaign', 'surfaces', 'DECISIONS.md'), { text: '# Decisions\n' })
  writeJson(join(root, 'campaign', 'surfaces', 'policy.json'), {})
  writeFileSync(join(root, 'campaign', 'owner-actions.md'), '# Live owner actions\n')
  mkdirSync(join(root, 'campaign', 'applications'), { recursive: true })
  return root
}

function build(root) {
  const r = spawnSync(process.execPath, [join(CODE_ROOT, 'hj', 'bin', 'hj.mjs'), 'model', 'build', '--force'], { cwd: root, env: { ...process.env, HJ_ROOT: root, HAXJOBS_HOME: '/nonexistent-plan035-home' }, encoding: 'utf8' })
  assert.equal(r.status, 0, r.stdout + r.stderr)
}

test('reconcile: dry run writes nothing; apply merges timeline, model, bank, rules and apps; a second apply refuses', () => {
  const from = sourcePack(); const to = targetPack()
  const beforeTimeline = readFileSync(join(to, 'campaign', 'timeline.jsonl'), 'utf8')
  const dry = reconcileCampaign({ from, to, apply: false, now: new Date('2026-12-17T12:00:00Z') })
  assert.equal(dry.dry_run, true)
  assert.equal(dry.plan.timeline.missing.length, 2)
  assert.equal(readFileSync(join(to, 'campaign', 'timeline.jsonl'), 'utf8'), beforeTimeline, 'dry run leaves the target untouched')
  assert.equal(existsSync(join(to, 'campaign', 'migrations', '035-reconciliation.json')), false)
  assert.match(dry.text, /dry run: nothing written/)
  assert.match(dry.text, /append 2 source-only events/)

  const out = reconcileCampaign({ from, to, apply: true, now: new Date('2026-12-17T12:00:00Z') })
  assert.equal(out.dry_run, false)
  const events = readTimeline(join(to, 'campaign', 'timeline.jsonl')).events
  assert.equal(events.length, 4)
  assert.equal(events[2].app_id, APP(2))
  assert.equal(events[2].campaign_id, 'arinze-1', 'appended events use the canonical id')
  assert.equal(events[3].event, 'application/staged')
  const manifest = loadPerson(to)
  assert.deepEqual(manifest.campaign.aliases, ['c1'])
  assert.equal(manifest.paths.person_rules, join(to, 'campaign', 'person-rules.md'))
  assert.equal(manifest.paths.decisions, join(to, 'campaign', 'surfaces', 'DECISIONS.md'))
  assert.equal(check(join(to, 'campaign', 'timeline.jsonl'), 'arinze-1', { aliases: ['c1'] }).errors.length, 0)
  const model = JSON.parse(readFileSync(join(to, 'model', 'build.json'), 'utf8'))
  assert.equal(model.revision, 2)
  const bank = JSON.parse(readFileSync(join(to, 'bank.json'), 'utf8'))
  assert.equal(bank.entries.length, 1)
  assert.equal(bank.revision, 5)
  assert.equal(bank.model_revision, 2)
  assert.equal(bank.model_file, 'model/build.json')
  assert.equal(readFileSync(join(to, 'rules.md'), 'utf8').includes('Stub'), true, 'stub is left for cleanup, manifest points at the real rules')
  assert.equal(readFileSync(join(to, 'campaign', 'applications', APP(2), 'fit.md'), 'utf8'), '# Fit\n')
  assert.equal(readFileSync(join(to, 'campaign', 'owner-actions.md'), 'utf8'), '# Live owner actions\n', 'target-owned files are kept')
  const ledger = JSON.parse(readFileSync(join(to, 'campaign', 'migrations', '035-reconciliation.json'), 'utf8'))
  assert.equal(ledger.timeline.appended.length, 2)
  assert.equal(ledger.model.merged_revision, 2)
  assert.equal(ledger.bank.entries, 1)
  assert.match(asReconcileText(out.plan, false, out.result), /ledger: campaign\/migrations/)
  assert.throws(() => reconcileCampaign({ from, to, apply: true }), /already exists/)
})

test('reconcile: a missing target or conflicting application content refuses before writing', () => {
  assert.throws(() => planReconcile({ from: '', to: '' }), /needs a source checkout/)
  const from = sourcePack(); const to = targetPack()
  mkdirSync(join(to, 'campaign', 'applications', APP(2)), { recursive: true })
  writeFileSync(join(to, 'campaign', 'applications', APP(2), 'fit.md'), '# Different fit\n')
  const plan = planReconcile({ from, to })
  assert.equal(plan.problems.length, 1)
  assert.match(plan.problems[0], /application file conflicts/)
  assert.throws(() => reconcileCampaign({ from, to, apply: true }), /plan has problems/)
  assert.equal(existsSync(join(to, 'campaign', 'migrations', '035-reconciliation.json')), false)
})

test('manifest aliases validate: bad alias lists are refused and validate/check accept the old id', async () => {
  const { validate } = await import('../lib/timeline.mjs')
  const e = ev(APP(1), '2026-12-01T10:00:00Z', 'role/scored', { company: 'Acme', role: 'R', url: 'https://acme.example/1', first_seen_at: '2026-12-01', verdict: 'MAYBE', score: 40, profile: 'default' })
  assert.deepEqual(validate(e, 'arinze-1'), ['campaign_id must be "arinze-1"'])
  assert.deepEqual(validate(e, 'arinze-1', { aliases: ['c1'] }), [])
  const root = mkdtempSync(join(tmpdir(), 'hj-alias-')); made.push(root)
  writeJson(join(root, 'hax.person.json'), { schema: 'hax.person/1', person: { id: 'test', full_name: 'Test Person', file_stem: 'Test_Person' }, campaign: { id: 'arinze-1', aliases: ['c1'] }, paths: { applicant_model: 'm.json', model_sources: 'model', answer_bank: 'b.json', targeting: 't.md', decisions: 'd.md', person_rules: 'r.md', owner_actions: 'o.md', policy: 'p.json', cv_dir: 'cv', cv_style: 'cv/s.html', applications: 'a', timeline: 't.jsonl', watch_inbox: 'w' } })
  assert.deepEqual(loadPerson(root).campaign.aliases, ['c1'])
  writeJson(join(root, 'hax.person.json'), { ...JSON.parse(readFileSync(join(root, 'hax.person.json'), 'utf8')), campaign: { id: 'arinze-1', aliases: ['arinze-1'] } })
  assert.throws(() => loadPerson(root), /aliases repeats the canonical/)
  writeJson(join(root, 'hax.person.json'), { ...JSON.parse(readFileSync(join(root, 'hax.person.json'), 'utf8')), campaign: { id: 'arinze-1', aliases: 'c1' } })
  assert.throws(() => loadPerson(root), /aliases must be a list/)
})

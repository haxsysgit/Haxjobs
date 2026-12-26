// Plan 035: canonical campaign state, schema validation, audit, data lease and snapshot/restore.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { writePerson } from './helpers.mjs'
import { buildCanonicalState, rebuildCanonicalState, readCanonicalState, stateFile } from '../lib/data/state.mjs'
import { auditCampaign } from '../lib/data/audit.mjs'
import { validateState, schemaDocument, STATE_SCHEMA, stateChecksum, stateDigest } from '../lib/data/schema.mjs'
import { leaseAcquire, leaseRelease, leaseShow, leaseExpired } from '../lib/data/lease.mjs'
import { snapshotCampaign, verifySnapshot, restoreSnapshot, shouldSnapshotCopy } from '../lib/data/snapshot.mjs'
import { jobFamilies, joinedEvents, readTimeline, roleStates, roleStatus } from '../lib/timeline.mjs'
import { spawnSync } from 'node:child_process'
import { CODE_ROOT } from '../lib/code.mjs'

const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })
const NOW = new Date('2026-12-17T12:00:00Z')
const A = '2026-12-12-acme-ai-engineer'
const B = '2026-11-20-beta-cleaner'
const C = '2026-12-01-gamma-data-analyst'
const ev = (o) => JSON.stringify(o) + '\n'
const scored = (app, ts, verdict, extra = {}) => ({ ts, event: 'role/scored', app_id: app, campaign_id: 'c1', model_revision: 1, by: 'agent', model: 'deepseek-flash', company: 'Acme', role: 'AI Engineer', url: `https://acme.example/${app}`, first_seen_at: ts.slice(0, 10), verdict, score: 60, profile: 'default', found_via: 'owner', class: 'career', parts: { E: 30, S: 10, P: 10, Q: 5, K: 5 }, weights_version: 'w1', assess_sha: 'a'.repeat(64), ...extra })

function pack() {
  const root = mkdtempSync(join(tmpdir(), 'hj-data-')); made.push(root)
  writePerson(root, { revision: 1, fullName: 'Ada Example' })
  const manifest = JSON.parse(readFileSync(join(root, 'hax.person.json'), 'utf8'))
  mkdirSync(join(root, 'model', 'source'), { recursive: true })
  mkdirSync(join(root, 'model', 'person'), { recursive: true })
  writeFileSync(join(root, 'model', 'model.json'), JSON.stringify({ model_id: 'ada-example', person: 'Ada Example', revision: 1, as_of: '2027-01-02', schema: 'hax.model.sources/3' }, null, 2) + '\n')
  writeFileSync(join(root, 'model', 'CHANGES.jsonl'), JSON.stringify({ revision: 1, date: '2027-01-01', action: 'added', paths: ['person/identity', 'source/owner-2027-01-01'], source: 'source/owner-2027-01-01', why: 'Ada first gave her details.' }) + '\n')
  cpSync(join(CODE_ROOT, 'hj/model/test/fixtures/ada/source/owner-2027-01-01.json'), join(root, 'model/source/owner-2027-01-01.json'))
  cpSync(join(CODE_ROOT, 'hj/model/test/fixtures/ada/person/identity.json'), join(root, 'model/person/identity.json'))
  mkdirSync(join(root, 'campaign'), { recursive: true })
  writeFileSync(join(root, 'campaign', 'timeline.jsonl'), [
    scored(A, '2026-12-12T10:00:00Z', 'APPLY'), scored(C, '2026-12-01T10:00:00Z', 'SKIP'),
    scored(B, '2026-11-20T10:00:00Z', 'APPLY', { company: 'Beta', role: 'Cleaner', url: 'https://beta.example/b' }),
    { ts: '2026-11-21T10:00:00Z', event: 'application/submitted', app_id: B, campaign_id: 'c1', model_revision: 1, by: 'owner', model: 'owner', submitted_at: '2026-11-21', treatment: 'T1', source: 'eploy', first_seen_at: '2026-11-20' },
    { ts: '2026-11-22T10:00:00Z', event: 'response/received', app_id: B, campaign_id: 'c1', model_revision: 1, by: 'agent', model: 'deepseek-flash', kind: 'offer', received_at: '2026-11-22' },
  ].map(ev).join(''))
  mkdirSync(join(root, 'campaign', 'applications', B), { recursive: true })
  writeFileSync(join(root, 'campaign', 'applications', B, 'SEND.md'), '# Send\n')
  writeFileSync(join(root, 'campaign', 'applications', B, 'posting.md'), '# Posting\n')
  mkdirSync(join(root, 'campaign', 'watch', 'inbox'), { recursive: true })
  writeFileSync(join(root, 'campaign', 'watch', 'inbox', '2026-12-16.json'), JSON.stringify({ day: '2026-12-16', run: '2026-12-16T08:00:00Z', at: '2026-12-16T08:00:00Z', read: { boards: 1, sites: 0, notices: 0 }, roles: [{ company: 'Delta', role: 'Support Engineer', url: 'https://delta.example/job', place: 'London', source: 'feed:greenhouse' }], dropped: [] }) + '\n')
  writeFileSync(join(root, 'campaign', 'person-rules.md'), '# Test Person: the person\'s pack\n\n## Right to work\n\nFull right to work in the UK.\n\n## Nameable entities\n\nGitHub and PyPI projects.\n\n## Standing owner decisions\n\n1. **Pay is delegated** (owner, 2026-12-01). No pay floor.\n\n## Voice\n\n- Short and plain.\n')
  writeFileSync(join(root, 'Test_Person_Answer_Bank.json'), JSON.stringify({ bank_id: 'test', revision: 3, as_of: '2026-12-16', model_file: manifest.paths.applicant_model, model_revision: 1, purpose: 'Answers', how_to_use: ['One'], entries: [{ id: 'question/name', category: 'identity', wordings: ['Name'], answer_from: ['person/identity.full_name'], autonomy: 'agent_fills' }] }, null, 2) + '\n')
  const env = { ...process.env, HJ_ROOT: root, HAXJOBS_HOME: '/nonexistent-hj-data-test', HJ_NO_HISTORY: '1' }
  for (const args of [['model', 'build', '--force'], ['model', 'names', '--write']]) {
    const r = spawnSync(process.execPath, [join(CODE_ROOT, 'hj', 'bin', 'hj.mjs'), ...args], { cwd: root, env, encoding: 'utf8' })
    assert.equal(r.status, 0, r.stdout + r.stderr)
  }
  return root
}

test('canonical state: roles, counts, network, mail, rules and bank come from one build; digest is stable', async () => {
  const root = pack()
  const s1 = await buildCanonicalState(root, { at: NOW, modelAudit: false })
  assert.equal(s1.schema, STATE_SCHEMA)
  assert.deepEqual(validateState(s1), [])
  assert.equal(s1.entities.roles.length, 4, 'APP A, APP B, APP C and the watch role')
  assert.equal(s1.projections.brief.roles.total, 4)
  assert.equal(s1.projections.brief.roles.worth, 1)
  assert.equal(s1.projections.brief.roles.back, 1, 'an offer is heard back, not closed')
  assert.equal(s1.projections.brief.roles.skipped, 1)
  assert.equal(s1.projections.brief.roles.new, 1)
  assert.equal(s1.entities.roles.find((r) => r.tab === 'new').source, 'watch', 'a watch-inbox role is sourced from watch, not the timeline')
  assert.equal(s1.projections.brief.roles.to_send, 1)
  assert.equal(s1.projections.foryou.pipeline.decide, 2)
  assert.equal(s1.projections.foryou.pipeline.back, 1)
  assert.equal(s1.projections.mail.to_decide, 0)
  assert.equal(s1.entities.rules.standing, 1)
  assert.equal(s1.entities.rules.right_to_work, 1)
  assert.equal(s1.entities.rules.voice, 1)
  assert.equal(s1.entities.rules.nameable, 1)
  assert.equal(s1.entities.bank.entries, 1)
  assert.equal(s1.entities.bank.revision, 3)
  assert.equal(s1.entities.model.revision, 1)
  const apps = Object.fromEntries(s1.entities.applications.map((a) => [a.app_id, a]))
  assert.equal(apps[B].dir_exists, true)
  assert.equal(apps[B].submitted, true)
  assert.equal(apps[B].papers.includes('SEND.md'), true)
  const s2 = await buildCanonicalState(root, { at: NOW, modelAudit: false })
  assert.equal(s1.checksum, s2.checksum)
  assert.equal(s1.digest, s2.digest)
  assert.equal(s1.digest, stateDigest(s1))
  assert.equal(s1.checksum, stateChecksum(s1))
  const doc = schemaDocument()
  assert.equal(doc['x-event-vocabulary'].length > 10, true)
  assert.equal(JSON.stringify(doc).includes(STATE_SCHEMA), true)
})

test('rebuild writes state; --check is deterministic; audit passes clean and catches tampering', async () => {
  const root = pack()
  const r = await rebuildCanonicalState(root, { at: NOW, modelAudit: false, holder: 'test-rebuild' })
  assert.equal(r.ok, true)
  assert.equal(existsSync(stateFile(root)), true)
  const chk = await rebuildCanonicalState(root, { check: true, modelAudit: false })
  assert.equal(chk.ok, true)
  assert.equal(chk.stored_checksum, chk.built_checksum)
  const a = await auditCampaign(root, { at: NOW, includeModelAudit: false })
  assert.equal(a.ok, true, JSON.stringify(a.errors))
  assert.equal(a.checks.reads.brief_roles_match, true)
  assert.equal(a.checks.reads.jobs_tabs_match, true)
  assert.equal(a.checks.reads.network_match, true)
  assert.equal(a.checks.reads.rules_match, true)
  // Tamper with the stored state: the checksum check catches it and the audit fails.
  const file = stateFile(root)
  const st = JSON.parse(readFileSync(file, 'utf8'))
  st.entities.mail.to_decide = 99
  writeFileSync(file, JSON.stringify(st, null, 2) + '\n')
  assert.equal((await rebuildCanonicalState(root, { check: true, modelAudit: false })).ok, false)
  const bad = await auditCampaign(root, { at: NOW, includeModelAudit: false })
  assert.equal(bad.ok, false)
  assert.ok(bad.errors.some((e) => e.code === 'state-stale' || e.code === 'state-invalid'))
  // Rebuild repairs it.
  await rebuildCanonicalState(root, { at: NOW, modelAudit: false, holder: 'test-rebuild' })
  assert.equal((await auditCampaign(root, { at: NOW, includeModelAudit: false })).ok, true)
  // A model link that names a missing field is an error, not just a missing object.
  const linkFile = join(root, 'campaign', 'model-links.json')
  writeFileSync(linkFile, JSON.stringify({ links: [{ paths: ['person/availability.no_such_field'] }] }) + '\n')
  const badLink = await auditCampaign(root, { at: NOW, includeModelAudit: false })
  assert.ok(badLink.errors.some((e) => e.code === 'model-links'), JSON.stringify(badLink.errors))
  rmSync(linkFile, { force: true })
  assert.equal((await auditCampaign(root, { at: NOW, includeModelAudit: false })).ok, true)
})

test('validation: the answer bank may lag the model revision but never lead it', async () => {
  const root = pack()
  const s = await buildCanonicalState(root, { at: NOW, modelAudit: false })
  const lag = structuredClone(s); lag.entities.bank.model_revision = s.entities.model.revision - 1
  assert.equal(validateState(lag).some((x) => /bank model_revision/.test(x)), false, 'an older bank revision is allowed; audit warns on it')
  const ahead = structuredClone(s); ahead.entities.bank.model_revision = s.entities.model.revision + 1
  assert.ok(validateState(ahead).some((x) => /bank model_revision.*newer than model/.test(x)), 'a bank ahead of the model is refused')
})

test('validation catches broken projections and checksum', async () => {
  const root = pack()
  const s = await buildCanonicalState(root, { at: NOW, modelAudit: false })
  const m1 = structuredClone(s); m1.entities.mail.to_decide = 5
  assert.ok(validateState(m1).some((p) => p.includes('to_decide')))
  const m2 = structuredClone(s); m2.projections.brief.roles.back = 9
  assert.ok(validateState(m2).some((p) => p.includes('back')))
  const m3 = structuredClone(s); m3.projections.jobs.tabs[0].count = 99
  assert.ok(validateState(m3).some((p) => p.includes('jobs tab')))
  const m4 = structuredClone(s); m4.checksum = '0'.repeat(64)
  assert.ok(validateState(m4).some((p) => p.includes('checksum')))
})

test('data lease: one writer, release and expiry', () => {
  const root = pack()
  const now = NOW
  const l = leaseAcquire(root, { holder: 'claude', model: 'claude', ttlMinutes: 30, now })
  assert.equal(l.holder, 'claude')
  assert.throws(() => leaseAcquire(root, { holder: 'hax', model: 'hax', ttlMinutes: 5, now }), /leased by claude/)
  assert.equal(leaseShow(root).holder, 'claude')
  assert.equal(leaseExpired(leaseShow(root), now), false)
  assert.throws(() => leaseRelease(root, { holder: 'hax' }), /cannot release/)
  leaseRelease(root, { holder: 'claude' })
  assert.equal(leaseShow(root), null)
  leaseAcquire(root, { holder: 'claude', ttlMinutes: 1, now })
  const later = new Date(now.getTime() + 2 * 60_000)
  assert.equal(leaseExpired(leaseShow(root), later), true)
  assert.equal(leaseAcquire(root, { holder: 'hax', ttlMinutes: 5, now: later }).holder, 'hax')
})

test('snapshot: refuses while another writer holds the data lease, and releases its own lease', () => {
  const root = pack()
  const out = mkdtempSync(join(tmpdir(), 'hj-snap-lease-')); made.push(out)
  leaseAcquire(root, { holder: 'claude', model: 'claude', ttlMinutes: 5, now: NOW })
  assert.throws(() => snapshotCampaign(root, { to: join(out, 'blocked'), now: NOW }), /leased by claude/)
  leaseRelease(root, { holder: 'claude' })
  const snap = snapshotCampaign(root, { to: join(out, 'ok'), now: NOW })
  assert.equal(snap.ok, true)
  assert.equal(leaseShow(root), null, 'snapshot released its lease')
})

test('role states: an offer after a rejection is heard back, not closed; contacts are not roles', () => {
  const app = '2026-11-20-beta-cleaner'
  const base = [
    { ts: '2026-11-20T10:00:00Z', event: 'role/scored', app_id: app, campaign_id: 'c1', by: 'agent', model: 'm', company: 'Beta', role: 'Cleaner', url: 'https://beta.example/1', first_seen_at: '2026-11-20', verdict: 'APPLY', score: 70 },
    { ts: '2026-11-21T10:00:00Z', event: 'application/submitted', app_id: app, campaign_id: 'c1', by: 'owner', model: 'owner', submitted_at: '2026-11-21', treatment: 'T1', source: 'eploy', first_seen_at: '2026-11-20' },
    { ts: '2026-11-22T10:00:00Z', event: 'response/received', app_id: app, campaign_id: 'c1', by: 'agent', model: 'm', kind: 'rejection', received_at: '2026-11-22' },
  ]
  const NOW2 = new Date('2026-12-17T12:00:00Z')
  assert.equal(roleStates(base, NOW2)[0].state, 'closed')
  const offerAfter = [...base, { ts: '2026-11-23T10:00:00Z', event: 'outcome/recorded', app_id: app, campaign_id: 'c1', by: 'owner', model: 'owner', outcome: 'offer', reason: 'trial shift' }]
  assert.equal(roleStates(offerAfter, NOW2)[0].state, 'replied', 'a later offer overrides an earlier rejection')
  const rejectAfter = [...offerAfter, { ts: '2026-11-24T10:00:00Z', event: 'response/received', app_id: app, campaign_id: 'c1', by: 'agent', model: 'm', kind: 'rejection', received_at: '2026-11-24' }]
  assert.equal(roleStates(rejectAfter, NOW2)[0].state, 'closed', 'a later rejection closes it again')
  // A known contact's own hold line is not a role.
  const contact = '2026-11-23-elexon-roxanne-fitzpatrick'
  const withContact = [...base, { ts: '2026-11-23T09:00:00Z', event: 'hold/set', app_id: contact, campaign_id: 'c1', by: 'owner', model: 'owner', reason: 'not now' }]
  assert.equal(roleStates(withContact, NOW2).length, 2, 'without the contact set the pure function sees two ids')
  const rows = roleStates(withContact, NOW2, { contactIds: new Set([contact]) })
  assert.deepEqual(rows.map((r) => r.app_id), [app])
  assert.equal(roleStatus(withContact, { contactIds: new Set([contact]) }, NOW2).counts.held, 0)
  assert.equal(roleStatus(withContact, {}, NOW2).counts.held, 1)
})

test('one hiring, one job: roleStates joined folds a continues chain onto the newest application and keeps its history', () => {
  const OLD = '2026-11-23-acme-evening-cleaner-va1'
  const NEW = '2026-11-26-acme-cleaner-va2'
  const base = { campaign_id: 'c1', by: 'agent', model: 'm' }
  const events = [
    { ...base, ts: '2026-11-23T10:00:00Z', event: 'role/scored', app_id: OLD, company: 'Acme', role: 'Evening Cleaner VA1', url: 'https://acme.example/va1', first_seen_at: '2026-11-23', verdict: 'APPLY', score: 60 },
    { ...base, ts: '2026-11-23T11:00:00Z', event: 'application/submitted', app_id: OLD, submitted_at: '2026-11-23', treatment: 'T1', source: 'peoplehr', first_seen_at: '2026-11-23' },
    { ...base, ts: '2026-12-22T15:50:00Z', event: 'response/received', app_id: OLD, kind: 'offer', received_at: '2026-12-22' },
    { ...base, ts: '2026-11-26T10:00:00Z', event: 'role/scored', app_id: NEW, company: 'Acme', role: 'Cleaner VA2', url: 'https://acme.example/va2', first_seen_at: '2026-11-26', verdict: 'APPLY', score: 70 },
    { ...base, ts: '2026-12-23T22:06:00Z', event: 'role/linked', app_id: NEW, links_to: OLD, relation: 'continues', reason: 'The employer moved the hiring to a new system' },
    { ...base, ts: '2026-12-24T01:08:00Z', event: 'application/submitted', app_id: NEW, submitted_at: '2026-12-24', treatment: 'T1', source: 'eploy', first_seen_at: '2026-11-26' },
    { ...base, ts: '2026-12-24T08:01:00Z', event: 'response/received', app_id: NEW, kind: 'acknowledged', received_at: '2026-12-24' },
  ]
  const families = jobFamilies(events)
  assert.equal(families.headOf.get(OLD), NEW)
  assert.deepEqual(families.membersOf.get(NEW), [OLD, NEW])
  assert.deepEqual([...families.carried], [OLD])
  const folded = joinedEvents(events)
  assert.ok(folded.some((e) => e.app_id === NEW && e.carried_from === OLD), 'an earlier line keeps the id it came from')
  assert.ok(!folded.some((e) => e.app_id === OLD), 'no line stays on the carried application')

  const NOW2 = new Date('2026-12-26T12:00:00Z')
  const raw = roleStates(events, NOW2)
  assert.equal(raw.length, 2)
  assert.equal(raw.find((r) => r.app_id === OLD).state, 'replied')
  assert.equal(raw.find((r) => r.app_id === NEW).state, 'waiting')
  const rows = roleStates(events, NOW2, { joined: true })
  assert.equal(rows.length, 1, 'one application for one hiring')
  const row = rows[0]
  assert.equal(row.app_id, NEW, 'the newest application carries the job')
  assert.equal(row.company, 'Acme')
  assert.equal(row.role, 'Cleaner VA2')
  assert.equal(row.state, 'replied', 'the offer on the earlier application is the current state')
  assert.equal(row.reply.kind, 'offer')
  assert.equal(row.sent_at, '2026-12-24', 'the newest submission is the one the role is waiting on')
})

test('snapshot and restore: verified tree, refuses non-empty target, catches tampering', () => {
  const root = pack()
  const out = mkdtempSync(join(tmpdir(), 'hj-snap-out-')); made.push(out)
  const snap = snapshotCampaign(root, { to: join(out, 'snap'), now: NOW })
  assert.equal(snap.ok, true)
  assert.equal(verifySnapshot(snap.dir).ok, true)
  assert.equal(snap.key.timeline, snap.key.timeline)
  const restored = restoreSnapshot(snap.dir, join(out, 'restore'), { now: NOW })
  assert.equal(restored.ok, true)
  assert.equal(verifySnapshot(snap.dir).ok, true)
  const before = readFileSync(join(root, 'campaign', 'timeline.jsonl'), 'utf8')
  const after = readFileSync(join(out, 'restore', 'campaign', 'timeline.jsonl'), 'utf8')
  assert.equal(after, before)
  // A campaign folder (or any app-like folder) is refused with its own message; a plain non-empty folder is refused too.
  assert.throws(() => restoreSnapshot(snap.dir, join(out, 'restore')), /looks like a campaign, app home or people folder/)
  const plain = join(out, 'plain'); mkdirSync(plain, { recursive: true }); writeFileSync(join(plain, 'note.txt'), 'keep\n')
  assert.throws(() => restoreSnapshot(snap.dir, plain), /not empty/)
  // Plan 035: restore never writes over an app home, people folder or campaign folder.
  for (const name of ['home', 'people', 'campaign']) {
    const bad = join(out, name); mkdirSync(bad, { recursive: true })
    if (name === 'home') writeFileSync(join(bad, 'haxjobs.json'), '{}\n')
    if (name === 'people') mkdirSync(join(bad, 'arinze'), { recursive: true })
    if (name === 'campaign') writeFileSync(join(bad, 'hax.person.json'), '{}\n')
    assert.throws(() => restoreSnapshot(snap.dir, bad), /looks like a campaign, app home or people folder/, name)
  }
  // Tamper with the snapshot: verify and restore refuse.
  appendFileSync(join(snap.dir, 'campaign', 'timeline.jsonl'), 'x\n')
  assert.equal(verifySnapshot(snap.dir).ok, false)
  assert.throws(() => restoreSnapshot(snap.dir, join(out, 'restore2')), /tree digest/)
})

test('P0-9: a snapshot excludes the whole mail store, secrets and env files, and keeps CVs and documents', () => {
  const root = pack()
  for (const rel of ['campaign/mail/accounts.json', 'campaign/mail/.secrets.env', 'campaign/mail/secrets.env',
    'campaign/mail/apply/2026-11/message.json', 'campaign/mail/attachments/msg/assessment.pdf',
    'campaign/secrets/key.env', 'secrets/id.txt', '.env', '.env.local', '.git/config', '.git/objects/ab/cdef']) {
    mkdirSync(join(root, dirname(rel)), { recursive: true })
    writeFileSync(join(root, rel), 'x\n')
  }
  mkdirSync(join(root, 'campaign', 'cv'), { recursive: true })
  writeFileSync(join(root, 'campaign', 'cv', 'base.md'), '# CV\n')
  mkdirSync(join(root, 'documents'), { recursive: true })
  writeFileSync(join(root, 'documents', 'cv.pdf'), 'pdf\n')
  const out = mkdtempSync(join(tmpdir(), 'hj-snap-mail-')); made.push(out)
  const snap = snapshotCampaign(root, { to: join(out, 'snap'), now: NOW })
  assert.equal(snap.ok, true)
  assert.equal(existsSync(join(snap.dir, 'campaign', 'mail')), false, 'no mail records or attachments')
  assert.equal(existsSync(join(snap.dir, 'campaign', 'secrets')), false)
  assert.equal(existsSync(join(snap.dir, 'secrets')), false)
  assert.equal(existsSync(join(snap.dir, '.env')), false)
  assert.equal(existsSync(join(snap.dir, '.env.local')), false)
  assert.equal(existsSync(join(snap.dir, '.git')), false, 'no git objects or old tracked mail in a snapshot')
  assert.ok(existsSync(join(snap.dir, 'campaign', 'cv', 'base.md')), 'CVs stay in the snapshot')
  assert.ok(existsSync(join(snap.dir, 'documents', 'cv.pdf')), 'documents stay in the snapshot')
  assert.equal(verifySnapshot(snap.dir).ok, true)
  for (const rel of ['campaign/mail', 'campaign/mail/apply/2026-11/message.json', 'campaign/mail/attachments/msg/assessment.pdf',
    'campaign/mail/.secrets.env', 'campaign/secrets/key.env', 'secrets/id.txt', '.env', '.env.local', '.git/config', '.git/objects/ab/cdef']) {
    assert.equal(shouldSnapshotCopy(rel), false, rel)
  }
  for (const rel of ['campaign/timeline.jsonl', 'campaign/cv/base.md', 'documents/cv.pdf', 'model/build.json']) assert.equal(shouldSnapshotCopy(rel), true, rel)
})

test('mail to_decide is the union of the three needs, so an overlapping suspicious reply counts once', async () => {
  const root = pack()
  const s = await buildCanonicalState(root, { at: NOW, modelAudit: false })
  const withCounts = (toDecide) => {
    const x = structuredClone(s)
    Object.assign(x.entities.mail, { unsorted: 88, unmatched_replies: 43, suspicious: 1, to_decide: toDecide })
    Object.assign(x.projections.mail, { unsorted: 88, unmatched_replies: 43, suspicious: 1, to_decide: toDecide })
    x.projections.brief.mail.to_decide = toDecide
    return x
  }
  const overlap = withCounts(131)
  assert.equal(validateState(overlap).some((p) => /to_decide/.test(p)), false, '88 + 43 + 1 = 132 with one suspicious unmatched reply overlapping gives 131')
  const disjoint = withCounts(132)
  assert.equal(validateState(disjoint).some((p) => /to_decide/.test(p)), false, 'a disjoint union of 132 is valid')
  assert.ok(validateState(withCounts(133)).some((p) => /to_decide/.test(p)), 'more than the sum is refused')
  assert.ok(validateState(withCounts(10)).some((p) => /to_decide/.test(p)), 'less than the largest need is refused')
})

test('Plan 045: data audit checks job ledger hygiene and the job claim store', async () => {
  const root = pack()
  await rebuildCanonicalState(root, { at: NOW, modelAudit: false, holder: 'test-rebuild' })
  mkdirSync(join(root, 'campaign', 'jobs', 'claims'), { recursive: true })
  writeFileSync(join(root, 'campaign', 'jobs', `${A}.json`), JSON.stringify({ schema: 'hax.job/1', app_id: A, state: 'routed', agent: 'hax', write_scopes: ['campaign/applications/someone-else/'], depends_on: [A], rev: 0 }))
  writeFileSync(join(root, 'campaign', 'jobs', 'claims', `${A}.json`), JSON.stringify({ schema: 'foreign/1', app_id: 'wrong', holder: '', expires_at: 'not-a-date' }))
  const bad = await auditCampaign(root, { at: NOW, includeModelAudit: false })
  assert.equal(bad.ok, false)
  const text = JSON.stringify(bad.errors)
  assert.match(text, /job ledger problem/)
  assert.match(text, /write scope/)
  assert.match(text, /depends_on has a duplicate or self reference/)
  assert.match(text, /rev must be a whole number/)
  assert.match(text, /job claim problem/)
  assert.match(text, /foreign claim schema/)
})

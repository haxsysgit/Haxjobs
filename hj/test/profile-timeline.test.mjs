// Plan 013.5 A4: the timeline and its readers speak profiles. New role/scored and application/staged lines carry a
// profile; old lines are read through their track, or their role title when the track is missing or splits. Written
// before the code.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { writePerson, TEST_MODEL } from './helpers.mjs'
import { findRoot } from '../lib/root.mjs'
import { validate, check, PROFILE_FROM, status, readTimeline } from '../lib/timeline.mjs'
import { loadProfiles, profileOf, withProfiles } from '../lib/profile.mjs'
import { nextSteps } from '../lib/next.mjs'
import { report } from '../lib/report.mjs'

const REAL = findRoot(join(import.meta.dirname, '..', '..'))
const HJ = join(import.meta.dirname, '..', 'bin', 'hj.mjs')
const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })

const obj = (id, title) => ({ id, values: { title }, meta: { default: { source: 'source/x', status: 'user_reported', usage: 'usable' } }, history: [] })

function campaign(lines = []) {
  const root = mkdtempSync(join(tmpdir(), 'hj-a4-'))
  made.push(root)
  writePerson(root)
  writeFileSync(join(root, TEST_MODEL), JSON.stringify({ schema: 'hax.model/3', revision: 18, themes: [], objects: { 'experience/dev': obj('experience/dev', 'Developer'), 'experience/clean': obj('experience/clean', 'Cleaner') }, changes: [] }))
  mkdirSync(join(root, 'campaign', 'cv'), { recursive: true })
  writeFileSync(join(root, 'campaign', 'cv', 'a.md'), '# CV\n')
  writeFileSync(join(root, 'campaign', 'profiles.json'), JSON.stringify({
    schema: 'hax.profiles/1',
    gates: { hands_on: { min_hours_per_week: 20, min_hourly_rate_gbp: 14, zero_hour_contract: 'refuse', licence: 'name_missing', why: 'person rules 16' } },
    profiles: [
      { id: 'builder', name: 'Building', kind: 'office', covers: ['Developer', 'AI Engineer'], lead_with: ['experience/dev'], cv: ['a.md'], from_tracks: ['t_dev'] },
      { id: 'cleaning', name: 'Cleaning', kind: 'hands_on', covers: ['Cleaner'], lead_with: ['experience/clean'], cv: ['a.md'], from_tracks: ['t_hands'] },
      { id: 'kitchen', name: 'Kitchen', kind: 'hands_on', covers: ['Kitchen Porter'], lead_with: ['experience/clean'], cv: ['a.md'], from_tracks: ['t_hands'] },
    ],
  }))
  writeFileSync(join(root, 'campaign', 'timeline.jsonl'), lines.map((l) => JSON.stringify(l)).join('\n') + (lines.length ? '\n' : ''))
  return root
}

const base = (event, app_id, ts, extra) => ({ ts, event, app_id, campaign_id: 'c1', model_revision: 18, by: 'agent', model: 'claude-opus-5-5', ...extra })
const scored = (app, ts, extra = {}) => base('role/scored', app, ts, { company: 'Acme', role: 'Developer', url: 'https://x.test/1', first_seen_at: ts.slice(0, 10), verdict: 'APPLY', score: 80, ...extra })
const AFTER = '2026-11-27T09:00:00Z'
const BEFORE = '2026-11-20T09:00:00Z'

test('A4: from the cut-over, role/scored and application/staged need a profile; before it, they stand as written', () => {
  assert.ok(PROFILE_FROM > BEFORE && PROFILE_FROM < AFTER)
  assert.match(validate(scored('2026-11-27-acme-dev', AFTER), 'c1').join('; '), /profile is required for role\/scored/)
  assert.deepEqual(validate(scored('2026-11-27-acme-dev', AFTER, { profile: 'builder' }), 'c1'), [])
  assert.deepEqual(validate(scored('2026-11-20-acme-dev', BEFORE), 'c1'), [], 'an old line without a profile is fine')
  const staged = (ts, extra) => base('application/staged', '2026-11-27-acme-dev', ts, { company: 'Acme', role: 'Developer', url: 'https://x.test/1', cv_variant: 't_ai-base', claim_states_used: ['user_reported'], ...extra })
  assert.deepEqual(validate(staged(AFTER, { profile: 'builder' }), 'c1'), [], 'a new staged line needs no track')
  assert.match(validate(staged(AFTER, {}), 'c1').join('; '), /profile is required for application\/staged/)
  assert.match(validate(staged(BEFORE, {}), 'c1').join('; '), /track is required/, 'an old staged line still needs its track')
})

test('A4: a profile the person does not have is refused, naming the ones they do', () => {
  const errs = validate(scored('2026-11-27-acme-dev', AFTER, { profile: 'nursing' }), 'c1', { profiles: ['builder', 'cleaning'] })
  assert.match(errs.join('; '), /profile "nursing" is not one of builder, cleaning/)
})

test("A4: the campaign's own timeline still checks clean", () => {
  const r = check(join(REAL, 'campaign', 'timeline.jsonl'), 'c1')
  assert.deepEqual(r.errors, [])
})

test('A4: a line reads as its profile: its own, then its track, then its role title', () => {
  const p = loadProfiles(campaign())
  assert.deepEqual(profileOf(p, { profile: 'kitchen', track: 't_dev', role: 'Developer' }), { profile: 'kitchen', kind: 'hands_on', from: 'line' })
  assert.deepEqual(profileOf(p, { track: 't_dev', role: 'Anything' }), { profile: 'builder', kind: 'office', from: 'track' })
  assert.deepEqual(profileOf(p, { track: 't_hands', role: 'Kitchen Porter' }), { profile: 'kitchen', kind: 'hands_on', from: 'title' })
  assert.deepEqual(profileOf(p, { track: 't_hands', role: 'Night shift' }), { profile: null, kind: 'hands_on', from: 'track' }, 'the kind is known even when the profile is not')
  assert.deepEqual(profileOf(p, { role: 'Cleaner' }), { profile: 'cleaning', kind: 'hands_on', from: 'title' })
  assert.deepEqual(profileOf(p, { role: 'Office Services Operator' }), { profile: null, kind: null, from: null })
})

test('A4: hj next gives the hiring-manager step to office roles only, whatever the line says about tracks', () => {
  const sent = (app, ts, role, extra = {}) => [scored(app, ts, { role, ...extra }), base('application/submitted', app, ts, { submitted_at: ts.slice(0, 10), treatment: 'T1', source: 'ashby', first_seen_at: ts.slice(0, 10) })]
  const root = campaign([
    ...sent('2026-11-20-acme-developer', BEFORE, 'Developer', { track: 't_dev' }),
    ...sent('2026-11-20-acme-cleaner', BEFORE, 'Cleaner', { track: 't_hands' }),
    ...sent('2026-11-20-acme-ai-engineer', BEFORE, 'AI Engineer'),
    ...sent('2026-11-27-acme-kitchen', AFTER, 'Kitchen Porter', { profile: 'kitchen' }),
  ])
  const steps = nextSteps(root, { now: new Date('2026-11-28T09:00:00Z') }).steps
  const hm = (app) => /no hiring manager linked/.test(steps.find((s) => s.app_id === app)?.step ?? '')
  assert.equal(hm('2026-11-20-acme-developer'), true)
  assert.equal(hm('2026-11-20-acme-ai-engineer'), true, 'a line with no track is routed by its title')
  assert.equal(hm('2026-11-20-acme-cleaner'), false)
  assert.equal(hm('2026-11-27-acme-kitchen'), false)
})

test('A4: status rows and the report are read by kind and by profile, so hands-on never mixes into office', () => {
  const root = campaign()
  const p = loadProfiles(root)
  const events = [
    scored('2026-11-20-acme-developer', BEFORE, { track: 't_dev' }),
    scored('2026-11-20-acme-cleaner', BEFORE, { role: 'Cleaner', track: 't_hands' }),
    base('application/submitted', '2026-11-20-acme-developer', BEFORE, { submitted_at: '2026-11-20', treatment: 'T1', source: 'ashby', first_seen_at: '2026-11-20' }),
    base('application/submitted', '2026-11-20-acme-cleaner', BEFORE, { submitted_at: '2026-11-20', treatment: 'T1', source: 'eploy', first_seen_at: '2026-11-20' }),
    base('response/received', '2026-11-20-acme-cleaner', BEFORE, { kind: 'interview', received_at: '2026-11-21' }),
  ]
  const r = report(events, { profileOf: (row) => profileOf(p, row) })
  const kind = Object.fromEntries(r.groups.kind.map((g) => [g.value, g]))
  assert.equal(kind.office.sent, 1)
  assert.equal(kind.office.positive, 0)
  assert.equal(kind.hands_on.sent, 1)
  assert.equal(kind.hands_on.positive, 1)
  assert.deepEqual(r.groups.profile.map((g) => g.value).sort(), ['builder', 'cleaning'])
  const s = withProfiles(p, status([scored('2026-11-27-acme-dev', '2026-11-27T09:00:00Z', { profile: 'builder' })], new Date('2026-11-27T10:00:00Z')).open)
  assert.equal(s[0].profile, 'builder')
  assert.equal(s[0].kind, 'office')
})

test('A4: hj timeline add refuses an unknown profile, and status shows the kind', () => {
  const root = campaign()
  const env = { ...process.env, HJ_ROOT: root }
  // The line used to be backdated with --field ts to skip the assess cutover, which is now refused. An owner override
  // is a valid post-cutover line without an assess chain and still exercises the profile gate.
  const add = (profile) => execFileSync('node', [HJ, 'timeline', 'add', 'role/scored', '--app', '2026-11-26-acme-cleaner', '--by', 'owner', '--model', 'owner',
    '--field', 'company=Acme', '--field', 'role=Cleaner', '--field', 'url=https://x.test/2', '--field', 'first_seen_at=2026-11-26', '--field', 'verdict=APPLY', '--field', 'score=70', '--field', `profile=${profile}`, '--field', 'found_via=feed:ashby',
    '--field', 'assess_sha=test', '--field', 'owner_words=owner asked', '--fields', '{"override":true}'], { env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
  assert.throws(() => add('nursing'), /not one of builder, cleaning, kitchen/)
  assert.match(add('cleaning'), /added role\/scored/)
  const out = execFileSync('node', [HJ, 'timeline', 'status', '--state', 'to_send'], { env, encoding: 'utf8' })
  assert.match(out, /2026-11-26-acme-cleaner .*\[cleaning\]/)
  assert.equal(readTimeline(join(root, 'campaign', 'timeline.jsonl')).events.length, 1)
})

// Plan 032 S3: the morning read and build, stored message stability, live settled needs, dry runs, CLI and errors.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { writePerson } from './helpers.mjs'
import { buildMorning, readMorning, asMorningText, parseMorningAt, isMorningId, SETTLED_WITHOUT_TIME } from '../lib/morning.mjs'

const HJ = join(import.meta.dirname, '..', 'bin', 'hj.mjs')
const AT = '2026-12-14T08:00:00Z'
const NOW = new Date(AT)
const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })

const TOP_KEYS = ['id', 'at', 'when', 'text', 'urgent_at_build', 'came_in', 'did', 'needs', 'standing', 'summary'].sort()
const CAME_IN_KEYS = ['found', 'worth_it', 'put_aside', 'replies'].sort()
const REPLY_KEYS = ['app_id', 'company', 'kind', 'kind_label', 'text'].sort()
const DID_KEYS = ['text', 'go'].sort()
const STANDING_KEYS = ['waiting', 'replied', 'to_send'].sort()
const OPEN_NEED_KEYS = ['id', 'title', 'state', 'job_state'].sort()
const SETTLED_NEED_KEYS = ['id', 'title', 'state', 'settled_by', 'settled_when', 'job_state'].sort()
const bareNeed = (n) => { const { job_state, ...rest } = n; return rest }

function tempRoot() {
  const root = mkdtempSync(join(tmpdir(), 'hj-morning-'))
  made.push(root)
  writePerson(root)
  return root
}

function tempHome() {
  const home = mkdtempSync(join(tmpdir(), 'hj-morning-home-'))
  made.push(home)
  mkdirSync(join(home, '.haxjobs'), { recursive: true })
  return home
}

const line = (e) => JSON.stringify({ campaign_id: 'c1', model_revision: 18, by: 'agent', model: 'test', ...e }) + '\n'
function writeTimeline(root, events) {
  writeFileSync(join(root, 'campaign', 'timeline.jsonl'), events.map(line).join(''))
}
function writeOwnerActions(root, lines) {
  writeFileSync(join(root, 'campaign', 'owner-actions.md'), lines.join('\n') + '\n')
}
function writeAgencyCalls(root, calls) {
  mkdirSync(join(root, 'campaign', 'network'), { recursive: true })
  writeFileSync(join(root, 'campaign', 'network', 'agencies.json'), JSON.stringify({
    schema: 'hax.agencies/1',
    reminders: { on: true },
    branches: [{
      id: 'exampleco28-lewisham', agency: 'Exampleco28', branch: 'Lewisham', desks: ['cleaning'],
      phone: '020 8852 7494', email: null, checked_at: '2026-12-01', checked_url: null,
      registration: { status: 'registered', account: null, step: null, documents_asked: [] },
      calls, put_forward: [],
    }],
  }, null, 2))
}

function storedFields(r) {
  return {
    id: r.id, at: r.at, when: r.when, text: r.text, urgent_at_build: r.urgent_at_build,
    came_in: r.came_in, did: r.did, standing: r.standing, summary: r.summary,
    needIds: r.needs.map((n) => n.id), needTitles: r.needs.map((n) => n.title),
  }
}

function assertShape(r) {
  assert.deepEqual(Object.keys(r).sort(), TOP_KEYS)
  assert.equal(typeof r.id, 'string')
  assert.match(r.id, /^\d{4}-\d{2}-\d{2}$/)
  assert.equal(typeof r.at, 'string')
  assert.match(r.at, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/)
  assert.equal(typeof r.when, 'string')
  assert.match(r.when, /^\d{2}:\d{2}$/)
  assert.equal(typeof r.text, 'string')
  assert.equal(typeof r.urgent_at_build, 'number')
  assert.deepEqual(Object.keys(r.came_in).sort(), CAME_IN_KEYS)
  for (const k of ['found', 'worth_it', 'put_aside']) assert.equal(typeof r.came_in[k], 'number')
  assert.ok(Array.isArray(r.came_in.replies))
  for (const rep of r.came_in.replies) {
    assert.deepEqual(Object.keys(rep).sort(), REPLY_KEYS)
    for (const k of REPLY_KEYS) assert.equal(typeof rep[k], 'string')
  }
  assert.ok(Array.isArray(r.did))
  for (const d of r.did) {
    assert.deepEqual(Object.keys(d).sort(), DID_KEYS)
    assert.equal(typeof d.text, 'string')
    assert.ok(d.go === null || typeof d.go === 'object')
  }
  assert.ok(Array.isArray(r.needs))
  for (const n of r.needs) {
    assert.ok(['open', 'settled'].includes(n.state))
    if (n.state === 'open') assert.deepEqual(Object.keys(n).sort(), OPEN_NEED_KEYS)
    else {
      assert.deepEqual(Object.keys(n).sort(), SETTLED_NEED_KEYS)
      assert.ok(['you', 'hax'].includes(n.settled_by))
      assert.equal(typeof n.settled_when, 'string')
    }
    assert.equal(typeof n.id, 'string')
    assert.equal(typeof n.title, 'string')
  }
  assert.deepEqual(Object.keys(r.standing).sort(), STANDING_KEYS)
  for (const k of STANDING_KEYS) assert.equal(typeof r.standing[k], 'number')
  assert.equal(typeof r.summary, 'string')
}

test('032 S3: an empty folder builds and reads the exact morning shape with zero counts', () => {
  const root = tempRoot()
  const built = buildMorning(root, { at: AT })
  assert.deepEqual(built, { id: '2026-12-14', at: AT, when: '08:00', file: 'campaign/mornings/2026-12-14.json', dry_run: false, wrote: true })
  assert.ok(existsSync(join(root, 'campaign', 'mornings', '2026-12-14.json')))
  const r = readMorning(root, { id: '2026-12-14', now: NOW })
  assertShape(r)
  assert.equal(r.id, '2026-12-14')
  assert.equal(r.at, AT)
  assert.equal(r.when, '08:00')
  assert.equal(r.text, 'Morning, Test. Nothing is urgent today.')
  assert.deepEqual(r.came_in, { found: 0, worth_it: 0, put_aside: 0, replies: [] })
  assert.deepEqual(r.did, [])
  assert.deepEqual(r.needs, [])
  assert.deepEqual(r.standing, { waiting: 0, replied: 0, to_send: 0 })
  assert.equal(r.summary, 'Nothing urgent today')
  assert.match(asMorningText(r), /2026-12-14 08:00/)
  assert.match(asMorningText(r), /Morning, Test\./)
})

test('032 S3: build is deterministic for a given --at, and dry runs write nothing', () => {
  const root = tempRoot()
  const file = join(root, 'campaign', 'mornings', '2026-12-14.json')
  writeOwnerActions(root, ['- [ ] 2026-12-14 18:00 | 2026-12-08-acme-analyst | Right-to-work check. Send the share code from the app. | https://x.test | source: email'])
  const dry = buildMorning(root, { at: AT, dryRun: true })
  assert.equal(dry.dry_run, true)
  assert.equal(dry.wrote, false)
  assert.equal(dry.id, '2026-12-14')
  assert.equal(existsSync(file), false, 'dry run writes nothing')

  const first = buildMorning(root, { at: AT })
  const bytes = readFileSync(file, 'utf8')
  const second = buildMorning(root, { at: AT })
  assert.deepEqual(second, first)
  assert.equal(readFileSync(file, 'utf8'), bytes, 'the same --at and data give byte-identical output')

  // A different --at on the same day builds that hour and its day id, still deterministic.
  const later = buildMorning(root, { at: '2026-12-14T09:30:00Z', now: new Date('2030-01-01T00:00:00Z') })
  assert.equal(later.id, '2026-12-14')
  assert.equal(later.when, '09:30')
  const r = readMorning(root, { id: '2026-12-14', now: NOW })
  assert.equal(r.at, '2026-12-14T09:30:00Z')
  assert.equal(r.when, '09:30')
})

test('032 S3: came_in and did come from the last 24 hours of the timeline, with company lookup and wording', () => {
  const root = tempRoot()
  writeTimeline(root, [
    // Outside the 24 hours before 08:00 on 14 December (cutoff 08:00 on 13 December): left out.
    { ts: '2026-12-13T07:00:00Z', event: 'role/scored', app_id: '2026-12-13-old-analyst', company: 'Old Co', role: 'Analyst', url: 'https://x.test/old', first_seen_at: '2026-12-13', verdict: 'SKIP', score: 40 },
    { ts: '2026-12-13T09:00:00Z', event: 'role/scored', app_id: '2026-12-12-acme-analyst', company: 'Acme Ltd', role: 'Analyst', url: 'https://x.test/acme', first_seen_at: '2026-12-12', verdict: 'APPLY', score: 80 },
    { ts: '2026-12-13T09:02:00Z', event: 'role/scored', app_id: '2026-12-12-beta-analyst', company: 'Beta Ltd', role: 'Analyst', url: 'https://x.test/beta', first_seen_at: '2026-12-12', verdict: 'SKIP', score: 30 },
    { ts: '2026-12-13T09:03:00Z', event: 'role/scored', app_id: '2026-12-12-delta-analyst', company: 'Delta Ltd', role: 'Analyst', url: 'https://x.test/delta', first_seen_at: '2026-12-12', verdict: 'MAYBE', score: 60 },
    { ts: '2026-12-13T09:04:00Z', event: 'role/scored', app_id: '2026-12-12-gamma-analyst', company: 'Gamma Ltd', role: 'Analyst', url: 'https://x.test/gamma', first_seen_at: '2026-12-12', verdict: 'SKIP', score: 25 },
    { ts: '2026-12-13T10:00:00Z', event: 'application/staged', app_id: '2026-12-12-acme-analyst', company: 'Acme Ltd', role: 'Analyst', url: 'https://x.test/acme', cv_variant: 'analysis', claim_states_used: ['user_reported'] },
    { ts: '2026-12-13T10:05:00Z', event: 'application/staged', app_id: '2026-12-12-beta-analyst', company: 'Beta Ltd', role: 'Analyst', url: 'https://x.test/beta', cv_variant: 'analysis', claim_states_used: ['user_reported'] },
    { ts: '2026-12-13T11:00:00Z', event: 'application/submitted', app_id: '2026-12-12-acme-analyst', submitted_at: '2026-12-13', treatment: 'T1', source: 'x.test', first_seen_at: '2026-12-12' },
    { ts: '2026-12-13T12:00:00Z', event: 'response/received', app_id: '2026-12-12-acme-analyst', kind: 'interview', received_at: '2026-12-13', deadline: '2026-12-16' },
    { ts: '2026-12-13T13:00:00Z', event: 'response/received', app_id: '2026-12-12-gamma-analyst', kind: 'rejection', received_at: '2026-12-13' },
  ])
  buildMorning(root, { at: AT })
  const r = readMorning(root, { id: '2026-12-14', now: NOW })
  assertShape(r)
  assert.equal(r.came_in.found, 4)
  assert.equal(r.came_in.worth_it, 1)
  assert.equal(r.came_in.put_aside, 2)
  assert.equal(r.came_in.replies.length, 2)
  const interview = r.came_in.replies.find((x) => x.app_id === '2026-12-12-acme-analyst')
  assert.ok(interview)
  assert.equal(interview.company, 'Acme Ltd')
  assert.equal(interview.kind, 'interview')
  assert.equal(interview.kind_label, 'Interview')
  assert.equal(interview.text, 'Acme Ltd asked you to an interview on Wednesday')
  const rejection = r.came_in.replies.find((x) => x.app_id === '2026-12-12-gamma-analyst')
  assert.ok(rejection)
  assert.equal(rejection.kind, 'rejection')
  assert.equal(rejection.kind_label, 'Rejection')
  assert.equal(rejection.text, 'Gamma Ltd said no this time')

  assert.equal(r.did.length, 2)
  assert.deepEqual(r.did[0], { text: 'Packed Acme Ltd and Beta Ltd', go: { place: 'jobs', tab: 'ready' } })
  assert.deepEqual(r.did[1], { text: 'Sent Acme Ltd', go: { place: 'jobs', tab: 'sent' } })
})

test('032 S3: urgent wording is right for 0/1/many, put-away needs stay out, and summary names the urgent titles', () => {
  const root = tempRoot()
  writeOwnerActions(root, [
    '- [ ] 2026-12-14 18:00 | 2026-12-08-alpha-analyst | Right-to-work check. Send the share code from the app. | | source: email',
    '- [ ] 2026-12-20 12:00 | 2026-12-09-later-analyst | Read the handbook. | | source: note',
    '- [ ] 2026-12-14 19:00 | 2026-12-08-away-analyst | Put this one away. | | source: note',
  ])
  writeFileSync(join(root, 'campaign', 'foryou.jsonl'), JSON.stringify({ ts: '2026-12-14T07:00:00Z', event: 'item/put_away', id: 'action:2026-12-08-away-analyst', by: 'owner' }) + '\n')
  let built = buildMorning(root, { at: AT })
  assert.equal(built.id, '2026-12-14')
  let r = readMorning(root, { id: '2026-12-14', now: NOW })
  assertShape(r)
  assert.equal(r.urgent_at_build, 1)
  assert.equal(r.text, "Morning, Test. One thing is urgent today; it's at the top of Needs you.")
  assert.equal(r.summary, '1 urgent: Right-to-work check')
  assert.deepEqual(r.needs.map((n) => n.id), ['action:2026-12-08-alpha-analyst', 'action:2026-12-09-later-analyst'])
  assert.ok(r.needs.every((n) => n.state === 'open'))

  // Two more urgent owner actions: three urgent things, one wording and one summary.
  writeOwnerActions(root, [
    '- [ ] 2026-12-14 18:00 | 2026-12-08-alpha-analyst | Right-to-work check. Send the share code from the app. | | source: email',
    '- [ ] 2026-12-14 19:00 | 2026-12-08-beta-analyst | Send the DBS code. | | source: email',
    '- [ ] 2026-12-14 20:00 | 2026-12-08-gamma-analyst | Reply to the recruiter. | | source: email',
    '- [ ] 2026-12-20 12:00 | 2026-12-09-later-analyst | Read the handbook. | | source: note',
  ])
  buildMorning(root, { at: AT })
  r = readMorning(root, { id: '2026-12-14', now: NOW })
  assert.equal(r.urgent_at_build, 3)
  assert.equal(r.text, "Morning, Test. Three things are urgent today; they're at the top of Needs you.")
  assert.equal(r.summary, '3 urgent: Right-to-work check, Send the DBS code, Reply to the recruiter')
})

test('032 S3: stored fields stay identical; a need settled by a timeline line shows settled with who and when', () => {
  const root = tempRoot()
  const role = '2026-12-10-acme-analyst'
  const needRole = `today:${role}`
  writeOwnerActions(root, ['- [ ] 2026-12-14 18:00 | 2026-12-08-acme-analyst | Right-to-work check. Send the share code from the app. | | source: email'])
  writeTimeline(root, [
    { ts: '2026-12-12T09:00:00Z', event: 'role/scored', app_id: role, company: 'Acme Ltd', role: 'Analyst', url: 'https://x.test/acme', first_seen_at: '2026-12-12', verdict: 'APPLY', score: 80 },
    { ts: '2026-12-12T12:00:00Z', event: 'application/submitted', app_id: role, submitted_at: '2026-12-12', treatment: 'T1', source: 'x.test', first_seen_at: '2026-12-12' },
    { ts: '2026-12-13T09:00:00Z', event: 'response/received', app_id: role, kind: 'interview', received_at: '2026-12-13' },
  ])
  buildMorning(root, { at: AT })
  const first = readMorning(root, { id: '2026-12-14', now: NOW })
  assertShape(first)
  const action = first.needs.find((n) => n.id === 'action:2026-12-08-acme-analyst')
  const interview = first.needs.find((n) => n.id === needRole)
  assert.ok(action && action.state === 'open')
  assert.ok(interview && interview.state === 'open')
  const fieldsBefore = storedFields(first)

  // Tick the owner action and add a timeline line after the build: the role need closes, but the action need is
  // settled by the owner's tick even though a later timeline line also names its role.
  writeOwnerActions(root, ['- [x] 2026-12-14 18:00 | 2026-12-08-acme-analyst | Right-to-work check. Send the share code from the app. | | source: email'])
  writeTimeline(root, [
    { ts: '2026-12-12T09:00:00Z', event: 'role/scored', app_id: role, company: 'Acme Ltd', role: 'Analyst', url: 'https://x.test/acme', first_seen_at: '2026-12-12', verdict: 'APPLY', score: 80 },
    { ts: '2026-12-12T12:00:00Z', event: 'application/submitted', app_id: role, submitted_at: '2026-12-12', treatment: 'T1', source: 'x.test', first_seen_at: '2026-12-12' },
    { ts: '2026-12-13T09:00:00Z', event: 'response/received', app_id: role, kind: 'interview', received_at: '2026-12-13' },
    { ts: '2026-12-14T09:40:00Z', event: 'outcome/recorded', app_id: role, outcome: 'rejection', reason: 'Not selected' },
    { ts: '2026-12-14T09:41:00Z', event: 'application/submitted', app_id: '2026-12-08-acme-analyst', submitted_at: '2026-12-14', treatment: 'T1', source: 'x.test', first_seen_at: '2026-12-08' },
  ])
  const second = readMorning(root, { id: '2026-12-14', now: new Date('2026-12-14T10:00:00Z') })
  assertShape(second)
  assert.deepEqual(storedFields(second), fieldsBefore, 'the stored message part did not change')
  const settledAction = second.needs.find((n) => n.id === 'action:2026-12-08-acme-analyst')
  assert.deepEqual(bareNeed(settledAction), {
    id: 'action:2026-12-08-acme-analyst', title: 'Right-to-work check', state: 'settled', settled_by: 'you', settled_when: SETTLED_WITHOUT_TIME,
  })
  const settledRole = second.needs.find((n) => n.id === needRole)
  assert.deepEqual(bareNeed(settledRole), {
    id: needRole, title: interview.title, state: 'settled', settled_by: 'hax', settled_when: '09:40',
  })
  // Reading again gives the same result.
  assert.deepEqual(readMorning(root, { id: '2026-12-14', now: new Date('2026-12-14T12:00:00Z') }), second)
})

test('032 S3: owner-actions ticked line and a foryou line settle needs, and a later day shows its day', () => {
  const root = tempRoot()
  const id = 'action:2026-12-08-acme-analyst'
  writeOwnerActions(root, ['- [ ] 2026-12-14 18:00 | 2026-12-08-acme-analyst | Right-to-work check. Send the share code from the app. | | source: email'])
  buildMorning(root, { at: AT })
  writeOwnerActions(root, ['- [x] 2026-12-14 18:00 | 2026-12-08-acme-analyst | Right-to-work check. Send the share code from the app. | | source: email'])
  // No timeline or foryou time: the ticked owner action is the evidence, and the fallback word is stable.
  let r = readMorning(root, { id: '2026-12-14', now: new Date('2026-12-14T10:00:00Z') })
  assert.deepEqual(r.needs, [{ id, title: 'Right-to-work check', state: 'settled', settled_by: 'you', settled_when: SETTLED_WITHOUT_TIME, job_state: null }])

  // A foryou settlement line gives a time and caller (owner -> you).
  const root2 = tempRoot()
  writeOwnerActions(root2, ['- [ ] 2026-12-14 18:00 | 2026-12-08-acme-analyst | Right-to-work check. Send the share code from the app. | | source: email'])
  buildMorning(root2, { at: AT })
  // The action line left without a tick: there is no ticked match to take priority, so the foryou line is evidence.
  writeOwnerActions(root2, [])
  writeFileSync(join(root2, 'campaign', 'foryou.jsonl'), JSON.stringify({ ts: '2026-12-14T09:30:00Z', event: 'item/answered', id, by: 'owner' }) + '\n')
  r = readMorning(root2, { id: '2026-12-14', now: new Date('2026-12-14T10:00:00Z') })
  assert.deepEqual(r.needs.map(bareNeed), [{ id, title: 'Right-to-work check', state: 'settled', settled_by: 'you', settled_when: '09:30' }])

  // With no ticked match, a settling timeline line is the evidence, and a settlement on the next day is worded with
  // its day.
  const root3 = tempRoot()
  writeOwnerActions(root3, ['- [ ] 2026-12-14 18:00 | 2026-12-08-acme-analyst | Right-to-work check. Send the share code from the app. | | source: email'])
  buildMorning(root3, { at: AT })
  writeOwnerActions(root3, [])
  writeTimeline(root3, [{ ts: '2026-12-15T09:40:00Z', event: 'application/submitted', app_id: '2026-12-08-acme-analyst', submitted_at: '2026-12-15', treatment: 'T1', source: 'x.test', first_seen_at: '2026-12-08' }])
  r = readMorning(root3, { id: '2026-12-14', now: new Date('2026-12-15T10:00:00Z') })
  assert.equal(r.needs[0].state, 'settled')
  assert.equal(r.needs[0].settled_by, 'hax')
  assert.equal(r.needs[0].settled_when, '15 Dec 09:40')
})

test('032 S3: non-settling timeline lines are not settlement evidence for a role need', () => {
  const root = tempRoot()
  const role = '2026-12-10-acme-analyst'
  const needRole = `today:${role}`
  const base = [
    { ts: '2026-12-12T09:00:00Z', event: 'role/scored', app_id: role, company: 'Acme Ltd', role: 'Analyst', url: 'https://x.test/acme', first_seen_at: '2026-12-12', verdict: 'APPLY', score: 80 },
    { ts: '2026-12-12T12:00:00Z', event: 'application/submitted', app_id: role, submitted_at: '2026-12-12', treatment: 'T1', source: 'x.test', first_seen_at: '2026-12-12' },
    { ts: '2026-12-13T09:00:00Z', event: 'response/received', app_id: role, kind: 'interview', received_at: '2026-12-13' },
  ]
  writeTimeline(root, base)
  buildMorning(root, { at: AT })
  let r = readMorning(root, { id: '2026-12-14', now: NOW })
  const need = r.needs.find((n) => n.id === needRole)
  assert.ok(need && need.state === 'open')

  // The response is voided after the build, so the role need disappears; only non-settling lines follow it.
  writeTimeline(root, [
    ...base,
    { ts: '2026-12-14T09:00:00Z', event: 'timeline/corrected', app_id: role, corrects_ts: '2026-12-13T09:00:00Z', corrects_event: 'response/received', reason: 'Logged on the wrong role', void: true },
    { ts: '2026-12-14T09:05:00Z', event: 'strategy/observed', app_id: role, observation: 'The advert changed its closing date' },
    { ts: '2026-12-14T09:06:00Z', event: 'role/traced', app_id: role, url: 'https://x.test/acme', status: 'open', checked_at: '2026-12-14T09:06:00Z' },
    { ts: '2026-12-14T09:07:00Z', event: 'role/scored', app_id: role, company: 'Acme Ltd', role: 'Analyst', url: 'https://x.test/acme', first_seen_at: '2026-12-12', verdict: 'APPLY', score: 80 },
  ])
  r = readMorning(root, { id: '2026-12-14', now: new Date('2026-12-14T10:00:00Z') })
  const settled = r.needs.find((n) => n.id === needRole)
  assert.deepEqual(bareNeed(settled), {
    id: needRole, title: need.title, state: 'settled', settled_by: 'you', settled_when: SETTLED_WITHOUT_TIME,
  })
})

test('032 S3: an agency need uses only a call dated or timed after the build', () => {
  // A call before the morning's day: ignored, stable fallback word.
  const root = tempRoot()
  writeAgencyCalls(root, [])
  buildMorning(root, { at: AT })
  let r = readMorning(root, { id: '2026-12-14', now: new Date('2026-12-14T10:00:00Z') })
  const need = r.needs.find((n) => n.id === 'agency:exampleco28-lewisham')
  assert.ok(need && need.state === 'open')
  writeAgencyCalls(root, [{ date: '2026-12-13', answered_by: null, said: 'Called before the morning', next_step: null }])
  r = readMorning(root, { id: '2026-12-14', now: new Date('2026-12-14T10:00:00Z') })
  assert.deepEqual(bareNeed(r.needs.find((n) => n.id === 'agency:exampleco28-lewisham')), {
    id: 'agency:exampleco28-lewisham', title: need.title, state: 'settled', settled_by: 'you', settled_when: SETTLED_WITHOUT_TIME,
  })

  // A date-only call on the build's day uses the day boundary (end of that UTC day) as the time, worded by its day.
  const root2 = tempRoot()
  writeAgencyCalls(root2, [])
  buildMorning(root2, { at: AT })
  writeAgencyCalls(root2, [{ date: '2026-12-14', answered_by: null, said: 'Called today', next_step: null }])
  r = readMorning(root2, { id: '2026-12-14', now: new Date('2026-12-14T10:00:00Z') })
  assert.deepEqual(bareNeed(r.needs.find((n) => n.id === 'agency:exampleco28-lewisham')), {
    id: 'agency:exampleco28-lewisham', title: need.title, state: 'settled', settled_by: 'you', settled_when: '14 Dec',
  })

  // A timed call after the build gives its time.
  const root3 = tempRoot()
  writeAgencyCalls(root3, [])
  buildMorning(root3, { at: AT })
  writeAgencyCalls(root3, [{ date: '2026-12-14', ts: '2026-12-14T09:30:00Z', answered_by: null, said: 'Called later', next_step: null }])
  r = readMorning(root3, { id: '2026-12-14', now: new Date('2026-12-14T10:00:00Z') })
  assert.deepEqual(bareNeed(r.needs.find((n) => n.id === 'agency:exampleco28-lewisham')), {
    id: 'agency:exampleco28-lewisham', title: need.title, state: 'settled', settled_by: 'you', settled_when: '09:30',
  })
})

test('032 S3: lib id default, bad ids, missing files and bad --at are clear errors', () => {
  const root = tempRoot()
  assert.equal(isMorningId('2026-12-14'), true)
  for (const bad of ['2026-13-01', '2026-02-30', 'today', '2026-12-14.json', '../x', '']) assert.equal(isMorningId(bad), false, bad)
  assert.throws(() => readMorning(root, { id: 'bad', now: NOW }), /not a day/)
  assert.throws(() => readMorning(root, { id: '2026-12-14', now: NOW }), /no morning for 2026-12-14/)
  assert.throws(() => buildMorning(root, { at: 'not-a-date' }), /ISO time/)
  assert.throws(() => buildMorning(root, { at: '2026-02-30T08:00:00Z' }), /not a real date/)
  assert.throws(() => buildMorning(root, { at: '2026-12-14T25:00:00Z' }), /not a real time/)
  assert.throws(() => buildMorning(root, { at: '' }), /ISO time/)
  assert.equal(parseMorningAt('2026-12-14').toISOString(), '2026-12-14T00:00:00.000Z')
  assert.equal(parseMorningAt('2026-12-14T09:00:00+01:00').toISOString(), '2026-12-14T08:00:00.000Z')

  buildMorning(root, { at: AT })
  // Default id is the UTC day of the read's now.
  const r = readMorning(root, { now: new Date('2026-12-14T23:00:00Z') })
  assert.equal(r.id, '2026-12-14')
  assert.throws(() => readMorning(root, { now: new Date('2026-12-15T00:01:00Z') }), /no morning for 2026-12-15/)
})

test('032 S3: CLI morning build/read, dry runs with --dry-run and HJ_DRY_RUN=1, errors as JSON, help', () => {
  const root = tempRoot()
  const home = tempHome()
  writeOwnerActions(root, ['- [ ] 2026-12-14 18:00 | 2026-12-08-acme-analyst | Right-to-work check. Send the share code from the app. | | source: email'])
  const env = { ...process.env, HJ_ROOT: root, HAXJOBS_HOME: home }
  delete env.HJ_DRY_RUN
  delete env.FORCE_COLOR
  delete env.NO_COLOR
  const cli = (...args) => spawnSync(process.execPath, [HJ, ...args], { cwd: root, encoding: 'utf8', env })
  const file = join(root, 'campaign', 'mornings', '2026-12-14.json')

  const help = cli('morning', '--help')
  assert.equal(help.status, 0, help.stderr)
  assert.match(help.stdout, /^usage:/)
  assert.match(help.stdout, /hj morning/)

  const dryRunEnv = spawnSync(process.execPath, [HJ, 'morning', 'build', '--at', '2026-12-14T08:00:00Z', '--json'], {
    cwd: root, encoding: 'utf8', env: { ...env, HJ_DRY_RUN: '1' },
  })
  assert.equal(dryRunEnv.status, 0, dryRunEnv.stderr)
  const dryOut = JSON.parse(dryRunEnv.stdout)
  assert.deepEqual(dryOut, { id: '2026-12-14', at: '2026-12-14T08:00:00Z', when: '08:00', file: 'campaign/mornings/2026-12-14.json', dry_run: true, wrote: false })
  assert.equal(existsSync(file), false)

  const dryFlag = cli('morning', 'build', '--at', '2026-12-14T08:00:00Z', '--dry-run', '--json')
  assert.equal(dryFlag.status, 0, dryFlag.stderr)
  assert.equal(JSON.parse(dryFlag.stdout).dry_run, true)
  assert.equal(existsSync(file), false)

  const built = cli('morning', 'build', '--at', '2026-12-14T08:00:00Z', '--json')
  assert.equal(built.status, 0, built.stderr)
  const builtOut = JSON.parse(built.stdout)
  assert.equal(builtOut.wrote, true)
  assert.equal(builtOut.id, '2026-12-14')
  assert.equal(existsSync(file), true)

  const plainBuild = cli('morning', 'build', '--at', '2026-12-14T08:00:00Z')
  assert.equal(plainBuild.status, 0, plainBuild.stderr)
  assert.match(plainBuild.stdout, /2026-12-14/)

  const read = cli('morning', '--json', '--id', '2026-12-14')
  assert.equal(read.status, 0, read.stderr)
  const parsed = JSON.parse(read.stdout)
  assertShape(parsed)
  assert.equal(parsed.id, '2026-12-14')
  assert.equal(parsed.urgent_at_build, 1)
  const plainRead = cli('morning', '--id', '2026-12-14')
  assert.equal(plainRead.status, 0, plainRead.stderr)
  assert.match(plainRead.stdout, /Morning, Test\./)
  assert.match(plainRead.stdout, /Right-to-work check/)

  // A second read has identical stored fields.
  const readAgain = JSON.parse(cli('morning', '--json', '--id', '2026-12-14').stdout)
  assert.deepEqual(storedFields(readAgain), storedFields(parsed))

  // Settle it through the CLI view: tick the owner action, then read shows settled.
  writeOwnerActions(root, ['- [x] 2026-12-14 18:00 | 2026-12-08-acme-analyst | Right-to-work check. Send the share code from the app. | | source: email'])
  const settled = JSON.parse(cli('morning', '--json', '--id', '2026-12-14').stdout)
  assert.equal(settled.needs[0].state, 'settled')
  assert.equal(settled.needs[0].settled_by, 'you')
  assert.equal(settled.needs[0].settled_when, SETTLED_WITHOUT_TIME)
  assert.deepEqual(storedFields(settled), storedFields(parsed))

  // No --id defaults to today's UTC day.
  const today = new Date().toISOString().slice(0, 10)
  const todayBuild = cli('morning', 'build', '--at', `${today}T08:00:00Z`, '--json')
  assert.equal(todayBuild.status, 0, todayBuild.stderr)
  const todayRead = cli('morning', '--json')
  assert.equal(todayRead.status, 0, todayRead.stderr)
  assert.equal(JSON.parse(todayRead.stdout).id, today)

  const missing = cli('morning', '--json', '--id', '2099-01-01')
  assert.equal(missing.status, 1)
  assert.match(JSON.parse(missing.stdout).error, /no morning for 2099-01-01/)
  const badId = cli('morning', '--json', '--id', 'not-a-day')
  assert.equal(badId.status, 1)
  assert.match(JSON.parse(badId.stdout).error, /not a day/)
  const badAt = cli('morning', 'build', '--at', 'not-a-time', '--json')
  assert.equal(badAt.status, 1)
  assert.match(JSON.parse(badAt.stdout).error, /ISO time/)
  assert.equal(cli('morning', '--id', '2099-01-01').status, 1)
})

test('033 interface: the morning counts live timeline lines, not voided submissions or repeated scores', () => {
  const root = tempRoot()
  const a = '2026-12-14-acme-analyst'
  const b = '2026-12-14-beta-analyst'
  writeTimeline(root, [
    { ts: '2026-12-13T18:00:00Z', event: 'role/scored', app_id: a, company: 'Acme', role: 'Analyst', url: 'https://x.test/a', first_seen_at: '2026-12-14', verdict: 'MAYBE', score: 50 },
    { ts: '2026-12-13T18:30:00Z', event: 'role/scored', app_id: a, company: 'Acme', role: 'Analyst', url: 'https://x.test/a', first_seen_at: '2026-12-14', verdict: 'MAYBE', score: 50 },
    { ts: '2026-12-13T19:00:00Z', event: 'role/scored', app_id: b, company: 'Beta', role: 'Analyst', url: 'https://x.test/b', first_seen_at: '2026-12-14', verdict: 'SKIP', score: 10 },
    { ts: '2026-12-13T19:30:00Z', event: 'application/submitted', app_id: a, submitted_at: '2026-12-14', treatment: 'T1', source: 'x.test', first_seen_at: '2026-12-14' },
    { ts: '2026-12-13T19:30:05Z', event: 'timeline/corrected', app_id: a, corrects_ts: '2026-12-13T19:30:00Z', corrects_event: 'application/submitted', void: true, reason: 'undone' },
  ])
  buildMorning(root, { at: '2026-12-14T08:00:00Z' })
  const r = readMorning(root, { id: '2026-12-14', now: new Date('2026-12-14T08:00:00Z') })
  assert.equal(r.came_in.found, 2, 'two roles scored, not three lines')
  assert.equal(r.came_in.put_aside, 1)
  assert.deepEqual(r.did, [], 'a voided submission is not a job sent')
})

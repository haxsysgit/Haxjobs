// Plan 033 check-new-jobs: the watch look's check plan, cheap outs, the Ask first need and the state read.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { writePerson, writeAutomation } from './helpers.mjs'
import {
  checksPerLook, CHECKS_FILE, cheapOutOf, inboxKeys, planChecksForLook, pendingAsk,
  readChecks, readChecksSummary, startPendingChecks, activeCheckItems, markCheckRunning, finishCheck,
} from '../lib/checks.mjs'
import { foryou } from '../lib/foryou.mjs'
import { readJobs } from '../lib/jobs.mjs'
import { listOps, runOp, planOp } from '../lib/ops.mjs'
import { readTimeline } from '../lib/timeline.mjs'

const DAY = '2026-12-17'
const NOW = new Date('2026-12-17T08:05:00Z')
const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })

const PROFILES = {
  schema: 'hax.profiles/1',
  gates: { hands_on: { min_hours_per_week: 20, min_hourly_rate_gbp: 13.5, long_hours_min_hours_per_week: 35, long_hours_min_hourly_rate_gbp: 12.71, zero_hour_contract: 'refuse', licence: 'skip', why: 'person rules 16' } },
  profiles: [
    { id: 'analysis', name: 'Analysis and data', kind: 'office', covers: ['Data Analyst'], themes: [], lead_with: ['experience/x'], cv: ['a.md'] },
    { id: 'cleaning', name: 'Cleaning', kind: 'hands_on', covers: ['Cleaner'], themes: [], lead_with: ['experience/y'], cv: ['c.md'] },
  ],
}

function fixture({ find = null, profiles = null, tracks = [] } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'hj-checks-'))
  made.push(root)
  const manifest = writePerson(root)
  writeAutomation(root)
  mkdirSync(join(root, 'campaign', 'watch', 'inbox'), { recursive: true })
  mkdirSync(join(root, 'campaign', 'applications'), { recursive: true })
  if (find) {
    mkdirSync(join(root, 'campaign'), { recursive: true })
    writeFileSync(join(root, 'campaign', 'permissions.json'), JSON.stringify({ schema: 'hax.permissions/1', updated_on: DAY, values: { find } }))
  }
  if (profiles) {
    const obj = (title) => ({ id: `experience/${title}`, values: { title }, meta: { default: { source: 'source/x', status: 'user_reported', usage: 'usable' } }, history: [] })
    writeFileSync(join(root, manifest.paths.applicant_model), JSON.stringify({ schema: 'hax.model/3', revision: 18, themes: [], objects: { 'experience/x': obj('X'), 'experience/y': obj('Y') }, changes: [] }))
    mkdirSync(join(root, 'campaign', 'cv'), { recursive: true })
    writeFileSync(join(root, 'campaign', 'cv', 'a.md'), '# CV\n')
    writeFileSync(join(root, 'campaign', 'cv', 'c.md'), '# CV\n')
    writeFileSync(join(root, 'campaign', 'profiles.json'), JSON.stringify(profiles))
  }
  for (const t of tracks) {
    mkdirSync(join(root, 'model', 'track'), { recursive: true })
    writeFileSync(join(root, 'model', 'track', `${t.id}.json`), JSON.stringify({
      id: `track/${t.id}`, values: { name: t.name, aim: 'Next', branches: t.branches ?? [], state: 'active', agent: `hax-track-${t.id}`, order: 1 }, meta: {}, history: [],
    }))
  }
  return root
}

const role = (over = {}) => ({
  app_id: null, company: 'Acme', role: 'Data Analyst', url: 'https://jobs.example/acme-1', place: 'London',
  pay: null, hours: null, first_look: 'fits', note: '', source: 'ashby:acme', ...over,
})

function inbox(root, day, roles) {
  writeFileSync(join(root, 'campaign', 'watch', 'inbox', `${day}.json`), JSON.stringify({
    day, run: 'morning', at: `${day}T08:00:00Z`, read: { boards: 12, sites: 0, notices: 0 }, roles, dropped: [],
  }))
}

function addPermission(root, value) {
  writeFileSync(join(root, 'campaign', 'permissions.json'), JSON.stringify({ schema: 'hax.permissions/1', updated_on: DAY, values: { find: value } }))
}

test('033 check-new-jobs: code puts aside rule 29 platforms, posting gate fails and clear hands-on gate fails, not flags', () => {
  const root = fixture({ profiles: PROFILES })
  // Rule 29 AI-training platforms, by employer or by its own URL.
  assert.equal(cheapOutOf(root, { company: 'Outlier', role: 'AI Trainer' }).kind, 'rule29')
  assert.equal(cheapOutOf(root, { company: 'Example', role: 'Data Annotator', url: 'https://www.dataannotation.tech/jobs/1' }).kind, 'rule29')
  assert.equal(cheapOutOf(root, { company: 'Acme', role: 'AI Trainer' }), null, 'an employed operator role is not a platform')
  // Posting gate fail from the notice text or the title: clearly out.
  const gate = cheapOutOf(root, { company: 'Beta', role: 'Analyst', note: 'KNOCKOUT? Must have unrestricted right to work in the UK' }, { now: NOW })
  assert.equal(gate.kind, 'posting_gate')
  assert.equal(gate.gate, 'right_to_work')
  assert.match(gate.reason, /permanent or unrestricted right to work/)
  // A flag, not a fail, goes to the check.
  assert.equal(cheapOutOf(root, { company: 'Acme', role: 'Analyst', note: 'We ask about unrestricted right to work' }, { now: NOW }), null)
  // Hands-on gates where the inbox gives the hours and hourly pay.
  const underHours = cheapOutOf(root, { company: 'Exampleco26', role: 'Cleaner', hours: 15, pay: '£15.00 per hour' }, { now: NOW })
  assert.equal(underHours.kind, 'profile_gate')
  assert.match(underHours.reason, /15 hours a week/)
  const lowPay = cheapOutOf(root, { company: 'Exampleco26', role: 'Cleaner', hours: 30, pay: '£10.00 per hour' }, { now: NOW })
  assert.equal(lowPay.gate, 'rate')
  assert.equal(cheapOutOf(root, { company: 'Exampleco26', role: 'Cleaner', hours: 30, pay: '£15.00 per hour' }, { now: NOW }), null)
  assert.equal(cheapOutOf(root, { company: 'Acme', role: 'Data Analyst', hours: 5, pay: '£1.00 per hour' }, { now: NOW }), null, 'office roles have no hours or rate gate')
})

test('033 check-new-jobs: Always puts aside what code rules out and queues up to the per-look limit', () => {
  const root = fixture({ profiles: PROFILES, tracks: [{ id: 'data', name: 'Data and analysis', branches: ['Data analyst'] }] })
  const old = role({ company: 'Old Co', role: 'Old Analyst', url: 'https://jobs.example/old' })
  inbox(root, DAY, [old])
  const before = inboxKeys(root, { day: DAY })
  inbox(root, DAY, [
    old,
    role({ company: 'Outlier', role: 'AI Trainer', url: 'https://jobs.example/outlier' }),
    role({ company: 'Beta', role: 'Risk Analyst', url: 'https://jobs.example/beta', note: 'KNOCKOUT? Must have unrestricted right to work in the UK' }),
    role({ company: 'Exampleco26', role: 'Cleaner', url: 'https://jobs.example/example-co', hours: 15, pay: '£14.80 per hour' }),
    role({ company: 'Acme', role: 'Data Analyst', url: 'https://jobs.example/a' }),
    role({ company: 'Bravo', role: 'Data Analyst', url: 'https://jobs.example/b' }),
    role({ company: 'Charlie', role: 'Data Analyst', url: 'https://jobs.example/c' }),
    role({ company: 'Delta', role: 'Data Analyst', url: 'https://jobs.example/d' }),
  ])
  // The old find was in the inbox before this look: it is not this look's addition.
  const plan = planChecksForLook(root, { day: DAY, now: NOW, beforeKeys: before })
  assert.equal(plan.mode, 'always')
  assert.equal(plan.found, 7, 'the old find is not counted')
  assert.equal(plan.aside.length, 3)
  assert.equal(plan.queued.length, checksPerLook(root))
  assert.equal(plan.left, 1)
  assert.equal(plan.look.found, 7)
  const timeline = readTimeline(join(root, 'campaign', 'timeline.jsonl')).events.filter((e) => e.event === 'hold/set')
  assert.equal(timeline.length, 3)
  assert.match(timeline.find((e) => e.company === 'Outlier').reason, /AI-training gig platform/)
  assert.match(timeline.find((e) => e.company === 'Exampleco26').reason, /15 hours a week/)
  const jobsNew = readJobs(root, { tab: 'new', now: NOW }).rows
  assert.equal(jobsNew.length, 5, 'the old find stays; the three cheap outs left To decide; the four model checks stay')
  assert.ok(jobsNew.some((r) => r.company === 'Old Co'))
  const aside = readJobs(root, { tab: 'aside', now: NOW }).rows
  assert.equal(aside.length, 3)
  const queued = plan.look.items.filter((i) => i.state === 'queued')
  assert.deepEqual(queued.map((i) => i.company), ['Acme', 'Bravo', 'Charlie'])
  assert.equal(queued[0].track.id, 'data', 'the job track is matched for its track agent')
  assert.equal(queued[0].agent, 'hax-track-data')
  const left = plan.look.items.find((i) => i.state === 'left')
  assert.equal(left.company, 'Delta')
  const summary = readChecksSummary(root, { now: NOW })
  assert.equal(summary.active_count, 3)
  assert.equal(summary.active[queued[0].app_id].state, 'queued')
  assert.deepEqual([summary.today.found, summary.today.put_aside_cheap, summary.today.queued, summary.today.left], [7, 3, 3, 1])
  assert.equal(summary.pending_ask, null)
  assert.ok(existsSync(join(root, CHECKS_FILE)))
})

test('033 check-new-jobs: Ask first makes one For you need; Check them queues the finds and puts cheap outs aside', () => {
  const root = fixture({ find: 'ask', profiles: PROFILES })
  inbox(root, DAY, [
    role({ company: 'Outlier', role: 'AI Trainer', url: 'https://jobs.example/outlier' }),
    role({ company: 'Beta', role: 'Risk Analyst', url: 'https://jobs.example/beta', note: 'KNOCKOUT? Must have unrestricted right to work in the UK' }),
    role({ company: 'Acme', role: 'Data Analyst', url: 'https://jobs.example/a' }),
  ])
  const plan = planChecksForLook(root, { day: DAY, now: NOW })
  assert.equal(plan.mode, 'ask')
  assert.equal(plan.ask, 3)
  assert.equal(plan.queued.length, 0)
  assert.equal(plan.aside.length, 0)
  assert.equal(readTimeline(join(root, 'campaign', 'timeline.jsonl')).events.length, 0, 'Ask first changes nothing before the person says yes')
  assert.deepEqual(pendingAsk(root), { count: 3, ids: plan.look.items.map((i) => i.app_id) })
  const needs = foryou(root, { now: NOW }).needs
  const need = needs.find((n) => n.id === 'checks:pending')
  assert.ok(need)
  assert.equal(need.title, '3 new jobs to check')
  assert.equal(need.kind, 'yes')
  assert.equal(need.answers[0].label, 'Check them')
  assert.deepEqual(need.answers[0].op, { name: 'checks_start' })
  assert.equal(listOps().find((o) => o.name === 'checks_start').kind, 'instant')
  assert.match(planOp(root, 'checks_start', {}, { now: NOW }).says, /Check the new jobs/)

  const out = runOp(root, 'checks_start', {}, { by: 'owner', model: 'haxjobs-app', now: NOW })
  assert.equal(out.wrote, true)
  assert.equal(out.queued.length, 1)
  assert.equal(out.aside.length, 2)
  assert.match(out.said, /Checking 1 new job and putting 2 aside before a check/)
  assert.equal(readTimeline(join(root, 'campaign', 'timeline.jsonl')).events.filter((e) => e.event === 'hold/set').length, 2)
  assert.deepEqual(pendingAsk(root), { count: 0, ids: [] })
  assert.equal(foryou(root, { now: NOW }).needs.some((n) => n.id === 'checks:pending'), false, 'the need goes once the checks start')
  assert.equal(activeCheckItems(root).filter((e) => e.item.state === 'queued').length, 1)
  assert.throws(() => runOp(root, 'checks_start', {}, { by: 'owner', model: 'haxjobs-app', now: NOW }), /no new jobs waiting/)
})

test('033 check-new-jobs: Ask first aggregates finds from two looks into the same need; a setting change applies at the next look', () => {
  const root = fixture({ find: 'ask', profiles: PROFILES })
  inbox(root, DAY, [role({ company: 'Acme', role: 'Data Analyst', url: 'https://jobs.example/a' })])
  planChecksForLook(root, { day: DAY, now: NOW, beforeKeys: new Set() })
  const beforeSecond = inboxKeys(root, { day: DAY })
  inbox(root, DAY, [
    role({ company: 'Acme', role: 'Data Analyst', url: 'https://jobs.example/a' }),
    role({ company: 'Bravo', role: 'Data Analyst', url: 'https://jobs.example/b' }),
  ])
  planChecksForLook(root, { day: DAY, now: new Date('2026-12-17T20:05:00Z'), beforeKeys: beforeSecond })
  assert.equal(pendingAsk(root).count, 2)
  const need = foryou(root, { now: NOW }).needs.find((n) => n.id === 'checks:pending')
  assert.equal(need.title, '2 new jobs to check')
  assert.equal(foryou(root, { now: NOW }).needs.filter((n) => n.id === 'checks:pending').length, 1)
  // Switching to Always at the next look carries the waiting finds into that look and checks them.
  addPermission(root, 'always')
  const beforeThird = inboxKeys(root, { day: DAY })
  const plan = planChecksForLook(root, { day: DAY, now: new Date('2026-12-17T20:06:00Z'), beforeKeys: beforeThird })
  assert.equal(plan.mode, 'always')
  assert.equal(plan.carried, 2)
  assert.equal(plan.queued.length, 2)
  assert.equal(pendingAsk(root).count, 0)
  // Switching to Never at the next look clears a waiting ask and leaves the new finds unchecked.
  const root2 = fixture({ find: 'ask', profiles: PROFILES })
  inbox(root2, DAY, [role({ company: 'Acme', role: 'Data Analyst', url: 'https://jobs.example/a' })])
  planChecksForLook(root2, { day: DAY, now: NOW, beforeKeys: new Set() })
  addPermission(root2, 'never')
  const before = inboxKeys(root2, { day: DAY })
  inbox(root2, DAY, [
    role({ company: 'Acme', role: 'Data Analyst', url: 'https://jobs.example/a' }),
    role({ company: 'Bravo', role: 'Data Analyst', url: 'https://jobs.example/b' }),
  ])
  const plan2 = planChecksForLook(root2, { day: DAY, now: new Date('2026-12-17T20:07:00Z'), beforeKeys: before })
  assert.equal(plan2.mode, 'never')
  assert.equal(plan2.queued.length, 0)
  assert.equal(plan2.aside.length, 0)
  assert.equal(pendingAsk(root2).count, 0)
  assert.equal(foryou(root2, { now: NOW }).needs.some((n) => n.id === 'checks:pending'), false)
  assert.equal(readTimeline(join(root2, 'campaign', 'timeline.jsonl')).events.length, 0)
  assert.equal(plan2.look.items.find((i) => i.company === 'Bravo')?.state, 'left')
})

test('033 check-new-jobs: Never runs nothing, a dry run writes nothing, and running, finishing and failing are recorded', () => {
  const root = fixture({ find: 'never', profiles: PROFILES })
  inbox(root, DAY, [role({ company: 'Acme', role: 'Data Analyst', url: 'https://jobs.example/a' })])
  const plan = planChecksForLook(root, { day: DAY, now: NOW })
  assert.equal(plan.mode, 'never')
  assert.equal(plan.queued.length, 0)
  assert.equal(plan.found, 1)
  assert.equal(readTimeline(join(root, 'campaign', 'timeline.jsonl')).events.length, 0)
  assert.equal(pendingAsk(root).count, 0)
  assert.equal(foryou(root, { now: NOW }).needs.length, 0)

  const dryRoot = fixture({ profiles: PROFILES })
  inbox(dryRoot, DAY, [role({ company: 'Acme', role: 'Data Analyst', url: 'https://jobs.example/a' })])
  const dry = planChecksForLook(dryRoot, { day: DAY, now: NOW, dryRun: true })
  assert.equal(dry.queued.length, 1)
  assert.equal(existsSync(join(dryRoot, CHECKS_FILE)), false, 'a dry run writes no checks file')
  assert.equal(readTimeline(join(dryRoot, 'campaign', 'timeline.jsonl')).events.length, 0)

  const runRoot = fixture({ profiles: PROFILES })
  inbox(runRoot, DAY, [
    role({ company: 'Acme', role: 'Data Analyst', url: 'https://jobs.example/a' }),
    role({ company: 'Bravo', role: 'Data Analyst', url: 'https://jobs.example/b' }),
  ])
  const p = planChecksForLook(runRoot, { day: DAY, now: NOW })
  const [first, second] = p.look.items
  const running = markCheckRunning(runRoot, { lookId: p.look.id, appId: first.app_id, sessionId: 'haxjobs-1', now: NOW })
  assert.equal(running.state, 'running')
  const activeSummary = readChecksSummary(runRoot, { now: NOW }).active[first.app_id]
  assert.equal(activeSummary.state, 'running')
  assert.equal(activeSummary.sessionId, 'haxjobs-1')
  finishCheck(runRoot, { lookId: p.look.id, appId: first.app_id, verdict: 'APPLY', outcome: 'worth applying', now: NOW })
  finishCheck(runRoot, { lookId: p.look.id, appId: second.app_id, outcome: 'could not be checked', reason: 'the check stopped', now: NOW })
  const summary = readChecksSummary(runRoot, { now: NOW })
  assert.deepEqual([summary.today.checked, summary.today.worth_applying, summary.today.failed, summary.today.queued], [1, 1, 1, 0])
  assert.equal(summary.active_count, 0)
  assert.equal(summary.last.checked, 1)
})

test('033 check-new-jobs: a For you need stays put-away-able and the checks state is independent of updates', () => {
  const root = fixture({ find: 'ask', profiles: PROFILES })
  inbox(root, DAY, [role({ company: 'Acme', role: 'Data Analyst', url: 'https://jobs.example/a' })])
  planChecksForLook(root, { day: DAY, now: NOW })
  const need = foryou(root, { now: NOW }).needs.find((n) => n.id === 'checks:pending')
  assert.ok(need)
  runOp(root, 'need_put_away', { id: 'checks:pending' }, { by: 'owner', model: 'haxjobs-app', now: NOW })
  const after = foryou(root, { now: NOW })
  assert.equal(after.counts.needs, 0)
  assert.equal(after.needs.find((n) => n.id === 'checks:pending').put_away, true)
  assert.equal(pendingAsk(root).count, 1)
})

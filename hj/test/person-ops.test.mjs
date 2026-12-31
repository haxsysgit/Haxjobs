// Network's person actions: talked, replied, bin, bring back and ask Hax, by contact id, for people with or without a
// job. A person tied to a job moves that job's people work with them. Temporary folders only.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { writePerson } from './helpers.mjs'
import { readTimeline } from '../lib/timeline.mjs'
import { showWayIn } from '../lib/wayin.mjs'
import { addContact, showContacts } from '../lib/contact.mjs'
import { runOp, planOp } from '../lib/ops.mjs'
import { addStrategy, agreeStrategy } from '../lib/strategy.mjs'

const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })

const NOW = new Date('2026-12-15T10:00:00Z')
const W = { by: 'owner', model: 'haxjobs-app', now: NOW }
const line = (event, app_id, extra = {}) => JSON.stringify({ ts: '2026-11-20T10:00:00Z', event, app_id, campaign_id: 'c1', model_revision: 18, by: 'agent', model: 'deepseek-flash', ...extra })
const APP = '2026-11-20-acme-data-engineer'
const TRACK = { id: 'example-analysis', values: { name: 'Data and analysis', aim: 'Goal', branches: ['Data analyst', 'Data engineer'], state: 'active', agent: 'hax-track-example-analysis', order: 1 } }

function root() {
  const r = mkdtempSync(join(tmpdir(), 'hj-person-ops-'))
  made.push(r)
  const m = writePerson(r)
  writeFileSync(join(r, m.paths.timeline), [
    line('role/scored', APP, { company: 'Acme', role: 'Data Engineer', url: 'https://x.test/a', first_seen_at: '2026-11-20', verdict: 'APPLY', score: 70, class: 'career' }),
    line('application/submitted', APP, { submitted_at: '2026-11-20', treatment: 'T1', source: 'x.test', first_seen_at: '2026-11-20' }),
  ].join('\n') + '\n')
  mkdirSync(join(r, 'campaign', 'surfaces'), { recursive: true })
  writeFileSync(join(r, 'campaign', 'surfaces', 'policy.json'), JSON.stringify({ retired_emails: [], never_reintroduce: [] }))
  mkdirSync(join(r, 'model', 'track'), { recursive: true })
  writeFileSync(join(r, 'model', 'track', `${TRACK.id}.json`), JSON.stringify({ id: `track/${TRACK.id}`, values: TRACK.values, meta: {}, history: [] }))
  const plan = {
    id: 'people-plan', title: 'Meet the people behind the job', goal: 'Get a conversation with someone who hires', tracks: ['Data and analysis'],
    why: { kind: 'research', says: 'People hire people.', confidence: 'medium', sources: [{ title: 'Guide', url: 'https://example.test/people', date: '2026-12-01', claim: 'People hire people.' }] },
    fit: { relies_on: ['Has experience'], missing: [], not_when: [] },
    parts: [{ name: 'People', steps: [{ id: 'find-people', label: 'Find the people behind the job', actor: 'agent', ability: 'people', starts: { on: 'agreed' } }] }],
    signs: [{ id: 'talks', label: 'Conversations', rung: 'talk', proof: { by: 'person' } }],
    review: { on: '2027-01-15', change_if: [], stop_if: [] },
  }
  addStrategy(r, plan, { now: NOW, by: 'hax', model: 'deepseek-flash' })
  agreeStrategy(r, plan.id, { now: NOW, by: 'person', model: null, words: 'Yes.' })
  return r
}

const add = (r, extra) => addContact(r, { role: 'Recruiter', company: 'Acme', kind: 'in_house_recruiter', foundVia: 'my_connection', reason: 'recruits data roles', by: 'agent', model: 'deepseek-flash', now: NOW, ...extra })
const stageOf = (r, id) => showContacts(r).contacts.find((c) => c.id === id).stage

test('a person with no job: they replied, logged by the owner', () => {
  const r = root()
  const rec = add(r, { name: 'Rae Recruiter' })
  const out = runOp(r, 'person_replied', { contact_id: rec.id }, W)
  assert.match(out.said, /Rae Recruiter replied/)
  assert.equal(stageOf(r, rec.id), 'replied')
  const heard = readTimeline(join(r, 'campaign', 'timeline.jsonl')).events.filter((e) => e.contact_id === rec.id && e.event === 'response/received')
  assert.equal(heard.length, 1)
  assert.equal(heard[0].by, 'owner')
  assert.throws(() => runOp(r, 'person_talked', { contact_id: rec.id }, W), /already talking/)
})

test('a person tied to a job moves the job people work with them', () => {
  const r = root()
  const sam = add(r, { name: 'Sam Example', role: 'Engineering Manager', kind: 'hiring_manager', foundVia: 'company_people', apps: [APP] })
  runOp(r, 'person_talked', { contact_id: sam.id }, W)
  const way = showWayIn(r, APP, { now: NOW })
  assert.equal(way.people.find((p) => p.id === sam.id).stage, 'replied')
  assert.equal(way.talking, true)
})

test('bin and bring back a person, with undo named', () => {
  const r = root()
  const rec = add(r, { name: 'Rae Recruiter' })
  assert.equal(runOp(r, 'person_bin', { contact_id: rec.id }, W).undo, 'person_restore')
  assert.throws(() => runOp(r, 'person_bin', { contact_id: rec.id }, W), /already in the bin|in the bin/)
  const back = runOp(r, 'person_restore', { contact_id: rec.id }, W)
  assert.match(back.said, /Brought back Rae Recruiter/)
})

test('ask Hax about a person is a task with a brief that reads them first and sends nothing', () => {
  const r = root()
  const sam = add(r, { name: 'Sam Example', role: 'Engineering Manager', kind: 'hiring_manager', apps: [APP] })
  const plan = planOp(r, 'person_ask', { contact_id: sam.id }, { now: NOW })
  assert.match(plan.prompt, new RegExp(`hj contact show ${sam.id} --json`))
  assert.match(plan.prompt, new RegExp(`hj way show ${APP} --json`))
  assert.match(plan.prompt, /Do not send or message anything/)
  assert.throws(() => runOp(r, 'person_replied', {}, W), /contact_id is needed/)
  assert.throws(() => runOp(r, 'person_replied', { contact_id: 'nobody' }, W), /no contact nobody/)
})

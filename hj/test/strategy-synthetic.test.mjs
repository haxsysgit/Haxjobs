// Plan 058 slice 4: a made-up search with several plans, jobs, contacts and an owner request leaves no untracked job
// work, and the review, plan and job reads come from the same run record.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { writePerson } from './helpers.mjs'
import { addStrategy, agreeStrategy } from '../lib/strategy.mjs'
import { routeJob } from '../lib/jobteam.mjs'
import { runDueChores } from '../lib/wakeworker.mjs'
import { claimOwnerRun, claimRunForWake, finishActiveRun, readRun, readRuns, startOwnerRun } from '../lib/strategyrun.mjs'
import { activeRun } from '../lib/runcontext.mjs'
import { lookBack } from '../lib/strategyreview.mjs'
import { strategyResults, jobPlan } from '../lib/strategyrecord.mjs'
import { planView } from '../lib/planview.mjs'
import { readTimeline } from '../lib/timeline.mjs'
import { listRecords } from '../lib/mail/store.mjs'
import { showContacts } from '../lib/contact.mjs'
import { paths } from '../lib/root.mjs'

const SERVER = join(import.meta.dirname, '..', 'bin', 'hj-mcp.mjs')
const NOW = new Date(Date.now() - 60_000)
const AFTER = new Date(NOW.getTime() + 1000)
const ROLE_A = '2026-12-31-acme-data-engineer'
const ROLE_B = '2026-12-31-beta-data-analyst'
const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })

function readJson(file) { return JSON.parse(readFileSync(file, 'utf8')) }
function writeJson(file, value) { writeFileSync(file, JSON.stringify(value, null, 2) + '\n') }

function setup() {
  const dir = mkdtempSync(join(tmpdir(), 'hj-synthetic-'))
  made.push(dir)
  writePerson(dir)
  const manifest = readJson(join(dir, 'hax.person.json'))
  const model = readJson(join(dir, manifest.paths.applicant_model))
  model.objects = {
    'experience/one': { id: 'experience/one', values: { title: 'Test work' }, history: [] },
    'track/one': { id: 'track/one', values: { name: 'Test work' }, history: [] },
    'preference/location': { id: 'preference/location', values: { city: 'London' }, history: [] },
    'person/right-to-work': { id: 'person/right-to-work', values: { public_wording: 'I can work in the UK.' }, history: [] },
  }
  writeJson(join(dir, manifest.paths.applicant_model), model)
  manifest.paths.mail = 'campaign/mail'
  writeJson(join(dir, 'hax.person.json'), manifest)
  mkdirSync(join(dir, 'campaign', 'mail'), { recursive: true })
  writeJson(join(dir, 'campaign', 'mail', 'accounts.json'), [{ label: 'apply', user: 'applicant@example.test', provider: 'stub' }])
  mkdirSync(join(dir, 'campaign', 'cv'), { recursive: true })
  writeFileSync(join(dir, 'campaign', 'cv', 'base.md'), '# Base CV\n\nTest work.\n')
  mkdirSync(join(dir, 'model', 'track'), { recursive: true })
  writeJson(join(dir, 'model', 'track', 'example-analysis.json'), { id: 'track/example-analysis', values: { name: 'Data and analysis', aim: 'Goal', branches: ['Data analyst', 'Data engineer'], state: 'active', agent: 'hax-track-example-analysis', order: 1 }, meta: {}, history: [] })
  const sock = join(dir, 'browser.sock'), token = join(dir, 'browser.token')
  writeFileSync(sock, '')
  writeFileSync(token, 'test-token\n', { mode: 0o600 })
  chmodSync(token, 0o600)
  process.env.HJ_BROWSER_PIPE = sock
  process.env.HJ_BROWSER_TOKEN_FILE = token
  delete process.env.HAXJOBS_PROFILE
  const line = (app) => JSON.stringify({ ts: '2026-12-20T10:00:00Z', event: 'role/scored', app_id: app, campaign_id: 'c1', model_revision: 18, by: 'agent', model: 'deepseek-flash', company: app === ROLE_A ? 'Acme' : 'Beta', role: 'Data Engineer', url: `https://example.test/${app}`, first_seen_at: '2026-12-20', verdict: 'APPLY', score: 70, class: 'career', profile: 'analysis' })
  writeFileSync(join(dir, manifest.paths.timeline), [line(ROLE_A), line(ROLE_B)].join('\n') + '\n')
  return dir
}

function call(dir, name, args) {
  const input = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }) + '\n'
  const out = spawnSync(process.execPath, [SERVER], { input, encoding: 'utf8', cwd: dir, env: { ...process.env, HJ_ROOT: dir }, timeout: 60_000 })
  const line = (out.stdout ?? '').trim().split('\n').filter(Boolean).at(-1)
  if (!line) throw new Error(`no response for ${name}: ${out.stderr ?? ''}`)
  const msg = JSON.parse(line)
  const text = msg.result?.content?.[0]?.text ?? msg.error?.message ?? ''
  let json = null
  try { json = JSON.parse(text) } catch { /* an error is plain text */ }
  return { isError: Boolean(msg.result?.isError || msg.error), text, json }
}

function plan(id, title, ability, step, extra = {}) {
  return {
    id, title, goal: 'Find work', tracks: ['Data and analysis'],
    why: { kind: 'research', says: 'Roles are advertised.', confidence: 'medium', sources: [{ title: 'Guide', url: 'https://example.test/guide', date: '2026-12-01', claim: 'Roles are advertised.' }] },
    fit: { relies_on: ['Has experience'], missing: [], not_when: [] },
    parts: [{ name: 'Work', steps: [{ id: step, label: title, actor: 'agent', ability, starts: { on: 'agreed' }, ...extra }] }],
    signs: [{ id: 'talks', label: 'Conversations', rung: 'talk', proof: { by: 'person' } }],
    review: { on: '2027-01-15', change_if: [], stop_if: [] },
  }
}

test('058: a synthetic search has no untracked job work, and the review, plan and job reads use the run record', () => {
  const dir = setup()
  try {
    addStrategy(dir, plan('people-plan', 'Meet the people', 'people', 'find-people'), { now: NOW, by: 'hax', model: 'test-model' })
    addStrategy(dir, plan('mail-plan', 'Read replies', 'mail-read', 'read-replies', { done: { says: 'Replies read', proof: { by: 'mail' } } }), { now: NOW, by: 'hax', model: 'test-model' })
    addStrategy(dir, plan('research-plan', 'Research employers', 'research', 'look-up'), { now: NOW, by: 'hax', model: 'test-model' })
    for (const id of ['people-plan', 'mail-plan', 'research-plan']) agreeStrategy(dir, id, { now: AFTER, by: 'person', model: null, words: 'Yes.' })

    for (const role of [ROLE_A, ROLE_B]) {
      const route = routeJob(dir, role, { now: new Date(), by: 'agent', model: 'deepseek-flash' })
      assert.equal(route.track?.id, 'example-analysis')
      assert.deepEqual(route.job.strategies?.map((x) => x.id).sort(), ['mail-plan', 'people-plan', 'research-plan'])
    }

    const due = runDueChores(dir, { now: new Date() })
    assert.equal(due, 3)
    const open = readRuns(dir, { status: 'open' })
    assert.equal(open.length, 3)
    assert.deepEqual(open.map((r) => r.ability).sort(), ['mail-read', 'people', 'research'])

    for (const run of open) {
      assert.equal(claimRunForWake(dir, run.id, { now: new Date() }).ok, true)
      if (run.ability === 'people') {
        const out = call(dir, 'contact_add', { name: 'Sam Example', role: 'Hiring manager', company: 'Acme', kind: 'hiring_manager', found_via: 'public_source', reason: 'Found in a public post.', apps: [ROLE_A], by: 'agent', model: 'deepseek-flash' })
        assert.equal(out.isError, false, out.text)
        assert.equal(finishActiveRun(dir, { now: new Date() }).status, 'acted')
      } else if (run.ability === 'mail-read') {
        const out = call(dir, 'mail_live', { model: 'deepseek-flash' })
        assert.equal(out.isError, false, out.text)
        const record = listRecords(paths(dir).mail)[0]
        const proof = call(dir, 'strategy_prove', { id: 'mail-plan', name: 'read-replies', ref: record.message_id, model: 'deepseek-flash' })
        assert.equal(proof.isError, false, proof.text)
        assert.equal(readRun(dir, run.id).status, 'done')
      } else {
        const out = call(dir, 'timeline_add', { event: 'strategy/observed', app_id: ROLE_A, fields: { observation: 'Research kept for this role.' }, by: 'agent', model: 'deepseek-flash' })
        assert.equal(out.isError, false, out.text)
        assert.equal(finishActiveRun(dir, { now: new Date() }).status, 'acted')
      }
      assert.equal(activeRun(dir, { now: new Date() }), null)
    }

    // The person's own request for one named role.
    const owned = startOwnerRun(dir, { subject: { kind: 'job', id: ROLE_B, name: 'Beta' }, action: 'check_role', abilities: ['check-fit'], now: new Date() })
    assert.equal(owned.ok, true)
    assert.equal(claimOwnerRun(dir, owned.run.id, { sessionId: 'owner-session', now: new Date() }).ok, true)
    const ownLine = call(dir, 'timeline_add', { event: 'strategy/observed', app_id: ROLE_B, fields: { observation: 'The person asked Hax to check this role.' }, by: 'agent', model: 'deepseek-flash' })
    assert.equal(ownLine.isError, false, ownLine.text)
    assert.equal(finishActiveRun(dir, { now: new Date(), sessionId: 'owner-session' }).status, 'acted')

    // Every new timeline line belongs to a run (or to the person's own request); none is an unknown outside line.
    const lines = readTimeline(paths(dir).timeline).events.filter((e) => e.ts >= '2026-12-30')
    assert.ok(lines.length >= 3)
    for (const e of lines) {
      assert.ok(e.labels?.length, `${e.event} has labels`)
      assert.ok(e.labels.every((l) => l.run || l.owner_request), `${e.event} carries a run or owner request`)
      assert.ok(!e.labels.some((l) => l.outside === 'unknown'), `${e.event} is not untracked`)
    }
    const contact = showContacts(dir).contacts[0]
    assert.ok(contact?.run)
    const record = listRecords(paths(dir).mail)[0]
    assert.ok(record?.run)

    const runs = readRuns(dir)
    assert.equal(runs.length, 4)
    for (const r of runs) {
      assert.ok(r.requirements?.length, `${r.id} records its requirements`)
      assert.ok(r.outcome && r.outcome.kind, `${r.id} records its outcome`)
      if (r.source === 'owner') {
        assert.equal(r.owner_request.by, 'person')
        assert.equal(r.owner_request.role, ROLE_B)
      } else {
        assert.ok(['people-plan', 'mail-plan', 'research-plan'].includes(r.strategy))
        assert.ok(Number.isInteger(r.version))
        assert.ok(r.step && r.ability)
      }
      assert.ok(Array.isArray(r.actions) && r.actions.length === 1, `${r.id} records its one action`)
      assert.ok(r.cost.actions === 1)
    }

    const people = lookBack(dir, 'people-plan', { now: new Date() })
    assert.equal(people.runs.total, 1)
    assert.equal(people.owner_runs.total, 1)
    assert.equal(people.all_runs.total, 2)
    assert.equal(people.cost.run_actions, 1)
    assert.equal(people.cost.owner_run_actions, 1)
    const results = strategyResults(dir, { now: new Date() })
    assert.equal(results.find((r) => r.id === 'people-plan').runs.total, 1)
    assert.equal(results.find((r) => r.id === 'people-plan').owner_runs.total, 1)

    const view = planView(dir, { now: new Date() })
    assert.equal(view.own_requests.length, 1)
    assert.equal(view.own_requests[0].role, ROLE_B)
    assert.equal(view.own_request_counts.total, 1)

    const jp = jobPlan(dir, ROLE_B)
    assert.ok(jp)
    assert.equal(jp.owner_runs.total, 1, 'the job shows the person\'s own request')
    assert.equal(jp.runs.total, 0)
  } finally {
    delete process.env.HJ_BROWSER_PIPE
    delete process.env.HJ_BROWSER_TOKEN_FILE
  }
})

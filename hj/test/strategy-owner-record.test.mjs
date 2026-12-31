// Plan 058 slice 4: off-plan owner runs stay separate in the review, plan view and task usage; a blocked step shows
// its reason and run on the plan.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { writePerson } from './helpers.mjs'
import { addStrategy, agreeStrategy } from '../lib/strategy.mjs'
import { claimOwnerRun, finishActiveRun, noteToolAction, readRun, readRuns, startOwnerRun } from '../lib/strategyrun.mjs'
import { planView } from '../lib/planview.mjs'
import { lookBack } from '../lib/strategyreview.mjs'
import { strategyResults } from '../lib/strategyrecord.mjs'
import { readRecords } from '../lib/learning.mjs'
import { runDueChores } from '../lib/wakeworker.mjs'
import { enqueueDueChores } from '../lib/wakeworker.mjs'
import { readQueue } from '../lib/wakequeue.mjs'
import { addRecipe, readRecipeRuns } from '../lib/watchrecipes.mjs'
import { runStrategyLook } from '../lib/strategyclock.mjs'
import { attachTaskUsage } from '../../harness/dsh/haxjobs/hj-data/task-usage.mjs'

const NOW = new Date(Date.now() - 60_000)
const AFTER = new Date(NOW.getTime() + 1000)
const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })

function root() {
  const dir = mkdtempSync(join(tmpdir(), 'hj-owner-record-'))
  made.push(dir)
  writePerson(dir)
  return dir
}

function fillBasics(dir) {
  const manifest = JSON.parse(readFileSync(join(dir, 'hax.person.json'), 'utf8'))
  const model = JSON.parse(readFileSync(join(dir, manifest.paths.applicant_model), 'utf8'))
  model.objects = {
    'experience/one': { id: 'experience/one', values: { title: 'Test work' }, history: [] },
    'track/one': { id: 'track/one', values: { name: 'Test work' }, history: [] },
    'preference/location': { id: 'preference/location', values: { city: 'London' }, history: [] },
    'person/right-to-work': { id: 'person/right-to-work', values: { public_wording: 'I can work in the UK.' }, history: [] },
  }
  writeFileSync(join(dir, manifest.paths.applicant_model), JSON.stringify(model, null, 2) + '\n')
}

function planDraft({ id = 'research-plan', ability = 'research' } = {}) {
  return {
    id, title: 'A plan', goal: 'Find work', tracks: ['test'],
    why: { kind: 'research', says: 'Roles are advertised.', confidence: 'medium', sources: [{ title: 'Guide', url: 'https://example.test/guide', date: '2026-12-01', claim: 'Roles are advertised.' }] },
    fit: { relies_on: ['Has experience'], missing: [], not_when: [] },
    parts: [{ name: 'Work', steps: [{ id: 'look-up', label: 'Look up employers', actor: 'agent', ability, starts: { on: 'agreed' } }] }],
    signs: [{ id: 'interviews', label: 'Interviews', rung: 'interview', proof: { by: 'person' } }],
    review: { on: '2027-01-15', change_if: [], stop_if: [] },
  }
}

test('058: the person\'s own runs are separate in the review and plan view, and task usage adds model tokens to the run', () => {
  const dir = root()
  fillBasics(dir)
  addStrategy(dir, planDraft(), { now: NOW, by: 'hax', model: 'test-model' })
  agreeStrategy(dir, 'research-plan', { now: AFTER, by: 'person', model: null, words: 'Yes.' })
  const role = '2026-12-31-example-role'
  const started = startOwnerRun(dir, { subject: { kind: 'job', id: role, name: 'Example role' }, action: 'check_role', abilities: ['check-fit'], now: new Date() })
  assert.equal(started.ok, true)
  const claim = claimOwnerRun(dir, started.run.id, { sessionId: 'owner-session', now: new Date() })
  assert.equal(claim.ok, true)
  noteToolAction(dir, 'timeline_add', { runId: started.run.id, startedAt: Date.now(), evidence: { kind: 'timeline', event: 'strategy/observed', app_id: role }, summary: 'timeline_add' })

  // One Hax turn on that owner run: 120 model tokens land on the run and its task usage record.
  let handler = null
  const off = attachTaskUsage({ on: (_name, fn) => { handler = fn; return () => {} } }, { root: dir, started: new Map([['owner-session', { app_id: role, owner_run: started.run.id }]]), homeId: 'home-session' })
  handler({ id: 'owner-session' }, { type: 'assistant/message', data: { usage: { input_tokens: 100, output_tokens: 20 } } })
  handler({ id: 'owner-session' }, { type: 'turn/end', data: { reason: { kind: 'completed' } } })
  off()
  const usage = readRecords(dir).records.filter((r) => r.kind === 'run_usage')
  assert.ok(usage.some((u) => u.run_id === started.run.id), 'task usage carries the owner run id')

  const ended = finishActiveRun(dir, { now: new Date(), reason: 'completed', sessionId: 'owner-session' })
  assert.equal(ended.status, 'acted')
  assert.equal(ended.cost.model_tokens, 120)
  assert.equal(ended.actions.length, 1)

  const view = planView(dir, { now: new Date() })
  assert.equal(view.own_requests.length, 1)
  assert.equal(view.own_requests[0].role, role)
  assert.equal(view.own_requests[0].action, 'check_role')
  assert.equal(view.own_request_counts.total, 1)

  const review = lookBack(dir, 'research-plan', { now: new Date() })
  assert.equal(review.runs.total, 0, 'the plan itself has no runs')
  assert.equal(review.owner_runs.total, 1, 'the off-plan run is shown apart')
  assert.equal(review.owner_runs.actions, 1)
  assert.equal(review.cost.owner_run_actions, 1)
  assert.equal(review.all_runs.total, 1)
  assert.equal(review.all_runs.model_tokens, 120)
  const result = strategyResults(dir, { id: 'research-plan', now: new Date() })[0]
  assert.equal(result.owner_runs.total, 1)
  assert.equal(result.all_runs.total, 1)
})

test('058: a blocked step shows its reason and run on the plan view', () => {
  const dir = root()
  fillBasics(dir)
  const saved = { pipe: process.env.HJ_BROWSER_PIPE, token: process.env.HJ_BROWSER_TOKEN_FILE, profile: process.env.HAXJOBS_PROFILE }
  process.env.HJ_BROWSER_PIPE = join(dir, 'missing.sock')
  process.env.HJ_BROWSER_TOKEN_FILE = join(dir, 'missing.token')
  delete process.env.HAXJOBS_PROFILE
  try {
  const draft = planDraft({ id: 'people-plan', ability: 'people' })
  draft.parts[0].steps[0].id = 'find-people'
  addStrategy(dir, draft, { now: NOW, by: 'hax', model: 'test-model' })
  agreeStrategy(dir, 'people-plan', { now: AFTER, by: 'person', model: null, words: 'Yes.' })
  runDueChores(dir, { now: AFTER })
  const view = planView(dir, { now: new Date() })
  const step = view.strategies[0].parts[0].steps[0]
  assert.equal(step.blocked, true)
  assert.match(step.blocked_run.says, /Chrome|browser/i)
  assert.ok(step.blocked_run.id.startsWith('srun-'))
  assert.ok(view.strategies[0].runs.blocked >= 1)
  } finally {
    if (saved.pipe === undefined) delete process.env.HJ_BROWSER_PIPE; else process.env.HJ_BROWSER_PIPE = saved.pipe
    if (saved.token === undefined) delete process.env.HJ_BROWSER_TOKEN_FILE; else process.env.HJ_BROWSER_TOKEN_FILE = saved.token
    if (saved.profile === undefined) delete process.env.HAXJOBS_PROFILE; else process.env.HAXJOBS_PROFILE = saved.profile
  }
})

test('058: a due watch look gets a run before its wake', () => {
  const dir = root()
  fillBasics(dir)
  const now = new Date()
  const recipe = {
    id: 'boards', title: 'boards', purpose: 'Find roles.', sources: [{ id: 'boards-feed', type: 'json-feed', location: 'https://jobs.example.test/boards.json' }],
    searches: [{ id: 's', source: 'boards-feed', query: 'administrator', site: null }], filters: { include_keywords: [], exclude_keywords: [], places: [], rules: [] },
    limits: { max_results: 5, search_budget: 5 }, stop_rules: { max_empty_reads: null, stop_at_max_results: true },
    evidence: [{ why: 'Test.', url: 'https://example.org/n', date: '2026-12-20', source_id: 'boards-feed' }],
  }
  addRecipe(dir, { ...recipe, runs_for: 'strategy' }, { now, by: 'hax', model: 'deepseek-flash' })
  const draft = {
    id: 'look-plan', title: 'Look plan', goal: 'Find work', tracks: ['test'],
    why: { kind: 'research', says: 'Roles are advertised.', confidence: 'medium', sources: [{ title: 'Guide', url: 'https://example.test/guide', date: '2026-12-01', claim: 'Roles are advertised.' }] },
    fit: { relies_on: ['Has experience'], missing: [], not_when: [] },
    parts: [{ name: 'Work', steps: [{ id: 'look', label: 'Look for roles', actor: 'agent', ability: 'watch-boards', recipes: ['boards'], starts: { on: 'time', days: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'], at: '00:00' } }] }],
    signs: [{ id: 'talks', label: 'Talks', rung: 'talk', proof: { by: 'person' } }], review: { on: '2027-01-15', change_if: [], stop_if: [] },
  }
  addStrategy(dir, draft, { now: new Date(now.getTime() - 2 * 86400000), by: 'hax', model: 'test-model' })
  agreeStrategy(dir, 'look-plan', { now: new Date(now.getTime() - 86400000), by: 'person', model: null, words: 'Yes.' })
  enqueueDueChores(dir, { now })
  const wake = readQueue(dir).find((e) => e.kind === 'strategy_look')
  assert.ok(wake, 'a look wake is queued')
  assert.ok(wake.payload.run?.startsWith('srun-'))
  const run = readRun(dir, wake.payload.run)
  assert.equal(run.status, 'open')
  assert.equal(run.ability, 'watch-boards')
  assert.equal(run.step, 'look')
})

test('058: a direct Look now also runs inside a run and carries its id on the look', async () => {
  const dir = root()
  fillBasics(dir)
  const now = new Date()
  const recipe = {
    id: 'boards', title: 'boards', purpose: 'Find roles.', sources: [{ id: 'boards-feed', type: 'json-feed', location: 'https://jobs.example.test/boards.json' }],
    searches: [{ id: 's', source: 'boards-feed', query: 'operative', site: null }], filters: { include_keywords: [], exclude_keywords: [], places: [], rules: [] },
    limits: { max_results: 5, search_budget: 5 }, stop_rules: { max_empty_reads: null, stop_at_max_results: true },
    evidence: [{ why: 'Test.', url: 'https://example.org/n', date: '2026-12-20', source_id: 'boards-feed' }],
  }
  addRecipe(dir, { ...recipe, runs_for: 'strategy' }, { now, by: 'hax', model: 'deepseek-flash' })
  const draft = {
    id: 'look-plan', title: 'Look plan', goal: 'Find work', tracks: ['test'],
    why: { kind: 'research', says: 'Roles are advertised.', confidence: 'medium', sources: [{ title: 'Guide', url: 'https://example.test/guide', date: '2026-12-01', claim: 'Roles are advertised.' }] },
    fit: { relies_on: ['Has experience'], missing: [], not_when: [] },
    parts: [{ name: 'Work', steps: [{ id: 'look', label: 'Look for roles', actor: 'agent', ability: 'watch-boards', recipes: ['boards'], starts: { on: 'time', days: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'], at: '00:00' } }] }],
    signs: [{ id: 'talks', label: 'Talks', rung: 'talk', proof: { by: 'person' } }], review: { on: '2027-01-15', change_if: [], stop_if: [] },
  }
  addStrategy(dir, draft, { now: new Date(now.getTime() - 2 * 86400000), by: 'hax', model: 'test-model' })
  agreeStrategy(dir, 'look-plan', { now: new Date(now.getTime() - 86400000), by: 'person', model: null, words: 'Yes.' })
  const feed = JSON.stringify([{ title: 'Example Operative', employer: 'Synthetic Example', url: 'https://example.test/role/1', location: 'London', posted: '2026-12-31' }])
  const out = await runStrategyLook(dir, 'look-plan', 'look', { now, fetchText: async () => feed })
  assert.equal(out.ok, true)
  assert.equal(out.candidates, 1)
  const [run] = readRuns(dir, { strategy: 'look-plan' })
  assert.equal(run.ability, 'watch-boards')
  assert.equal(run.status, 'done')
  assert.ok(run.actions.some((a) => a.tool === 'watch_look'))
  assert.ok(run.evidence.some((e) => e.kind === 'look' && e.candidates === 1))
  const look = readRecipeRuns(dir).at(-1)
  assert.ok(look.labels.some((l) => l.run === run.id), 'the look run carries the run id')
})

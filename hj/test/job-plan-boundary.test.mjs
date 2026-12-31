// Plan 058 slice 3: an older researched strategy or job search path is never matched or started. A job follows agreed
// strategies only, and a job with no agreed plan says so.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { writePerson } from './helpers.mjs'
import { proposeStrategy, activateStrategy, readPath } from '../lib/strategies.mjs'
import { routeJob, trackJobBrief } from '../lib/jobteam.mjs'
import { strategiesFor } from '../lib/strategy.mjs'
import { readWayIns } from '../lib/wayin.mjs'

const NOW = new Date('2026-12-17T18:30:00Z')
const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })

function root() {
  const r = mkdtempSync(join(tmpdir(), 'hj-job-boundary-'))
  made.push(r)
  writePerson(r)
  return r
}

function oldPlan(r) {
  const draft = {
    id: 'old-data-route', title: 'Old researched data route', track: 'example-analysis',
    scope: { profiles: ['analysis'], keywords: ['data engineer', 'analyst'], role_families: ['data engineering'] },
    thesis: 'Data roles are filled through direct applications and recruiters.',
    channels: [{ id: 'portal', label: 'Employer portal' }],
    steps: [{ id: 'apply', label: 'Apply through the portal', actor: 'agent', tool: 'site_fill' }],
    people_policy: 'optional',
    artefacts: ['data CV'], eligibility: ['right to work'],
    evidence: [{ title: 'Data hiring', url: 'https://example.test/data-hiring', publisher: 'Test', date: '2026-12-17', claim: 'Data roles are advertised.', confidence: 'medium' }],
    follow_up: 'Follow up once after a week', outcome_measures: ['applications', 'interviews'], reviewed_at: '2026-12-17', review_by: '2027-01-15',
  }
  proposeStrategy(r, draft, { now: NOW })
  activateStrategy(r, draft.id, { by: 'agent', model: 'test', now: NOW })
}

function scoredJob(r, app) {
  const line = {
    ts: '2026-12-16T10:00:00Z', event: 'role/scored', app_id: app, campaign_id: 'c1', model_revision: 18, by: 'agent', model: 'deepseek-flash',
    company: 'Acme', role: 'Data Engineer', url: 'https://example.test/job', first_seen_at: '2026-12-16', verdict: 'APPLY', score: 70, profile: 'analysis',
  }
  writeFileSync(join(r, 'campaign', 'timeline.jsonl'), JSON.stringify(line) + '\n')
}

test('058: an older researched strategy and path are not matched to a job with no agreed plan', () => {
  const r = root()
  const app = '2026-12-16-acme-data-engineer'
  scoredJob(r, app)
  oldPlan(r)
  mkdirSync(join(r, 'model', 'track'), { recursive: true })
  writeFileSync(join(r, 'model', 'track', 'example-analysis.json'), JSON.stringify({
    id: 'track/example-analysis', values: { name: 'Data and analysis', aim: 'Goal', branches: ['Data analyst', 'Data engineer'], state: 'active', agent: 'hax-track-example-analysis', order: 1 }, meta: {}, history: [],
  }))
  const route = routeJob(r, app, { now: NOW, by: 'agent', model: 'deepseek-flash' })
  assert.equal(route.track?.id, 'example-analysis')
  assert.equal(route.strategy, null, 'the old researched strategy is not selected')
  assert.equal(route.path, null)
  assert.equal(route.job.strategy_id, null)
  assert.equal(route.job.strategy_version, null)
  assert.equal(route.job.path_id, undefined)
  assert.equal(route.path_created, false)
  assert.equal(existsSync(join(r, 'campaign', 'paths', `${app}.json`)), false)
  assert.equal(readPath(r, app), null)
  assert.deepEqual(strategiesFor(r, { url: 'https://example.test/job', track: { id: 'example-analysis', name: 'Data and analysis' } }), [])
  assert.deepEqual(readWayIns(r, { now: NOW }).ways, [])

  const brief = trackJobBrief(r, app, { phase: 'prepare', now: NOW, route })
  assert.match(brief, /No agreed plan covers this job/)
  assert.doesNotMatch(brief, /Your researched strategy/)
  assert.doesNotMatch(brief, /job search path exists/)
})

// Plan 014 S5 (first half): a role found outside the employer's own system is traced there before anything is built
// on it. Written before the code. No network: every page and API answer is made up.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { writePerson } from './helpers.mjs'
import { append, readTimeline, validate } from '../lib/timeline.mjs'
import { traceGate, tracePosting } from '../lib/trace.mjs'
import { traceSavedPosting } from '../lib/source.mjs'
import { nextSteps, asNextText } from '../lib/next.mjs'
import { pack } from '../lib/pack.mjs'
import { paths } from '../lib/root.mjs'

const C = 'c1'
const APP = '2026-11-27-example-job-21'
const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })

const ev = (event, app, ts, fields) => ({ ts, event, app_id: app, campaign_id: C, model_revision: 18, by: 'agent', model: 'deepseek-flash', ...fields })
const scored = (app = APP, ts = '2026-11-27T09:00:00Z', extra = {}) => ev('role/scored', app, ts, {
  company: 'Exampleco9', role: 'AI Product Engineer', url: 'https://news.ycombinator.com/item?id=1', first_seen_at: '2026-11-27',
  verdict: 'APPLY', score: 70, source_verdict: 'plausible', profile: 'llm-applications', ...extra,
})
const staged = (app = APP, ts = '2026-11-27T13:00:00Z') => ev('application/staged', app, ts, {
  company: 'Exampleco9', role: 'AI Product Engineer', url: 'https://jobs.lever.co/exampleco9/x', cv_variant: 'llm-applications',
  claim_states_used: ['user_reported'], profile: 'llm-applications',
})
const traced = (app = APP, ts = '2026-11-27T12:00:00Z', status = 'open', changes = null) => ev('role/traced', app, ts, {
  url: 'https://jobs.lever.co/exampleco9/x', status, checked_at: ts, ...(changes ? { changes } : {}),
})

function fakeFetch(routes) {
  const calls = []
  const f = async (url) => {
    calls.push(String(url))
    for (const [pat, body] of routes) if (String(url).includes(pat)) {
      return { ok: true, status: 200, json: async () => body, text: async () => (typeof body === 'string' ? body : JSON.stringify(body)) }
    }
    return { ok: false, status: 404, json: async () => ({}), text: async () => '' }
  }
  f.calls = calls
  return f
}

function campaign(lines = []) {
  const root = mkdtempSync(join(tmpdir(), 'hj-trace-'))
  made.push(root)
  const m = writePerson(root)
  const file = join(root, m.paths.timeline)
  for (const line of lines) append(file, line, { campaignId: C })
  return { root, file, m }
}

test('S5: the Exampleco9 case replayed: the employer lists only Senior and Staff, so the trace is changed and staging is refused', async () => {
  const c = campaign([scored()])
  const fetchImpl = fakeFetch([['https://api.lever.co/v0/postings/exampleco9', [
    { id: 's1', text: 'Senior AI Product Engineer', categories: { location: 'Remote' }, hostedUrl: 'https://jobs.lever.co/exampleco9/s1' },
    { id: 's2', text: 'Staff AI Product Engineer', categories: { location: 'Remote' }, hostedUrl: 'https://jobs.lever.co/exampleco9/s2' },
  ]]])
  const r = await traceSavedPosting(paths(c.root), APP, 'https://jobs.lever.co/exampleco9', { fetchImpl, write: true, now: new Date('2026-11-27T12:00:00Z') })
  assert.equal(r.status, 'changed')
  assert.match(r.changes, /Senior AI Product Engineer/)
  assert.equal(r.written, true)
  assert.throws(() => append(c.file, staged(), { campaignId: C }), /score the role again/)
  assert.equal(readTimeline(c.file).events.length, 2, 'the trace was written, the staging line was not')
})

test('S5: a plain title still open wins over a senior sibling on the same board', async () => {
  const c = campaign([scored()])
  const fetchImpl = fakeFetch([['https://api.lever.co/v0/postings/exampleco9', [
    { id: 'plain', text: 'AI Product Engineer', categories: { location: 'London' }, hostedUrl: 'https://jobs.lever.co/exampleco9/plain' },
    { id: 'senior', text: 'Senior AI Product Engineer', categories: { location: 'London' }, hostedUrl: 'https://jobs.lever.co/exampleco9/senior' },
  ]]])
  const r = await traceSavedPosting(paths(c.root), APP, 'https://jobs.lever.co/exampleco9', { fetchImpl, now: new Date('2026-11-27T12:00:00Z') })
  assert.equal(r.status, 'open')
  assert.equal(r.title, 'AI Product Engineer')
})

test('S5: an open trace written after the scoring lets staging through; one written before it does not', async () => {
  const c = campaign([scored()])
  const fetchImpl = fakeFetch([
    ['https://api.lever.co/v0/postings/exampleco9/x', { id: 'x', text: 'AI Product Engineer', categories: { location: 'London' }, descriptionPlain: 'Build agents. '.repeat(40) }],
    ['https://api.lever.co/v0/postings/exampleco9', [{ id: 'x', text: 'AI Product Engineer', categories: { location: 'London' }, hostedUrl: 'https://jobs.lever.co/exampleco9/x' }]],
  ])
  const r = await traceSavedPosting(paths(c.root), APP, 'https://jobs.lever.co/exampleco9/x', { fetchImpl, write: true, now: new Date('2026-11-27T12:00:00Z') })
  assert.equal(r.status, 'open')
  assert.equal(r.written, true)
  assert.equal(readTimeline(c.file).events.filter((e) => e.event === 'role/traced').length, 1)
  append(c.file, staged(APP, '2026-11-27T13:00:00Z'), { campaignId: C })
  assert.equal(readTimeline(c.file).events.at(-1).event, 'application/staged')

  const old = '2026-11-27-exampleco9-old-ai-product-engineer'
  const c2 = campaign([traced(old, '2026-11-27T08:00:00Z', 'open'), scored(old, '2026-11-27T09:00:00Z')])
  assert.throws(() => append(c2.file, staged(old), { campaignId: C }), /not been traced|source posting/)
  assert.equal(readTimeline(c2.file).events.filter((e) => e.event === 'application/staged').length, 0)
})

test('S5: a place that differs is changed', async () => {
  const c = campaign([scored(APP, '2026-11-27T09:00:00Z', { city: 'London' })])
  const fetchImpl = fakeFetch([
    ['https://api.lever.co/v0/postings/exampleco9/x', { id: 'x', text: 'AI Product Engineer', categories: { location: 'Manchester' }, descriptionPlain: 'Build agents. '.repeat(40) }],
    ['https://api.lever.co/v0/postings/exampleco9', [{ id: 'x', text: 'AI Product Engineer', categories: { location: 'Manchester' }, hostedUrl: 'https://jobs.lever.co/exampleco9/x' }]],
  ])
  const r = await traceSavedPosting(paths(c.root), APP, 'https://jobs.lever.co/exampleco9/x', { fetchImpl, now: new Date('2026-11-27T12:00:00Z') })
  assert.equal(r.status, 'changed')
  assert.match(r.changes, /Manchester/)
  assert.match(r.changes, /London/)
})

test('S5: a 404 is gone', async () => {
  const c = campaign([scored()])
  const r = await traceSavedPosting(paths(c.root), APP, 'https://careers.acme.example/jobs/1', { fetchImpl: fakeFetch([]), now: new Date('2026-11-27T12:00:00Z') })
  assert.equal(r.status, 'gone')
  assert.match(r.changes, /404|410|gone/i)
})

test('S5: a page saying it is closed is gone', async () => {
  const html = `<html><head><title>AI Product Engineer</title></head><body><h1>AI Product Engineer</h1>
    <p>This job is no longer accepting applications.</p><p>${'More detail. '.repeat(30)}</p></body></html>`
  const r = await tracePosting(scored(), 'https://careers.acme.example/jobs/2', { fetchImpl: fakeFetch([['https://careers.acme.example/jobs/2', html]]), now: new Date('2026-11-27T12:00:00Z') })
  assert.equal(r.status, 'gone')
  assert.match(r.changes, /no longer accepting applications/i)
})

test('S5: a verified role stages with no trace', () => {
  const c = campaign([scored(APP, '2026-11-27T09:00:00Z', { source_verdict: 'verified' })])
  append(c.file, staged(), { campaignId: C })
  assert.equal(readTimeline(c.file).events.filter((e) => e.event === 'application/staged').length, 1)
})

test('S5: traceGate reports stale after a day; next says "trace it" and "trace again before Submit"', () => {
  const A = '2026-11-27-a-plausible'
  const B = '2026-11-27-b-staged'
  const c = campaign([
    scored(A, '2026-11-27T09:00:00Z'),
    scored(B, '2026-11-27T09:00:00Z', { url: 'https://news.ycombinator.com/item?id=2' }),
    traced(B, '2026-11-27T10:00:00Z', 'open'),
    staged(B, '2026-11-27T11:00:00Z'),
  ])
  const { events } = readTimeline(c.file)
  assert.equal(traceGate(events, B, { now: new Date('2026-11-27T20:00:00Z') }).stale, false)
  const stale = traceGate(events, B, { now: new Date('2026-11-28T12:00:00Z') })
  assert.equal(stale.ok, true)
  assert.equal(stale.stale, true)
  const text = asNextText(nextSteps(c.root, { now: new Date('2026-11-28T12:00:00Z') }))
  assert.match(text, /trace it/)
  assert.match(text, /trace again before Submit/)
})

test('S5: hj pack refuses the same plausible role with the same command to run', async () => {
  const c = campaign([scored()])
  const dir = join(c.root, c.m.paths.applications, APP)
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'cv.md'), '# CV\n')
  const r = await pack(APP, { root: c.root, lint: () => ({ ok: true, report: '' }) })
  assert.equal(r.ok, false)
  assert.match(r.error, /source posting.*--traced-to/)
})

test('S5: role/traced needs changes when gone or changed, and a UTC checked_at', () => {
  const base = traced(APP, '2026-11-27T12:00:00Z', 'gone', 'the posting is gone')
  assert.deepEqual(validate(base, C), [])
  assert.match(validate({ ...base, changes: undefined }, C).join(), /changes is required/)
  assert.match(validate({ ...base, status: 'changed', changes: undefined }, C).join(), /changes is required/)
  assert.deepEqual(validate({ ...base, status: 'open', changes: undefined }, C), [])
  assert.match(validate({ ...base, checked_at: 'yesterday' }, C).join(), /checked_at/)
  assert.match(validate({ ...base, status: 'maybe' }, C).join(), /status must be one of/)
})

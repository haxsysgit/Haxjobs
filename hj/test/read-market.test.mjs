// Plan 025 slice 2: the campaign's own numbers for the market subagent. The read's market voice starts from
// evidence it cannot get from the web: what this person's search has seen, scored, applied for and heard back.
// Written before the code.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { appendFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import { readTimeline } from '../lib/timeline.mjs'
import { marketData, asMarketText } from '../lib/read.mjs'
import { makeOwner } from '../../lab/fixtures/make.mjs'
import { writePerson } from './helpers.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')

const PROFILES = {
  schema: 'hax.profiles/1',
  profiles: [
    { id: 'support', name: 'IT support', kind: 'office', covers: ['Support Analyst'], lead_with: ['person/right-to-work.public_wording'], cv: [] },
    { id: 'software', name: 'Software', kind: 'office', covers: ['Junior Developer'], lead_with: ['person/right-to-work.public_wording'], cv: [] },
  ],
}

const scored = (app, role, profile, verdict, url) => ({
  ts: '2026-12-01T09:00:00Z', event: 'role/scored', app_id: app, campaign_id: 'c1', model_revision: 7, by: 'agent', model: 'deepseek-flash',
  company: 'Acme', role, url, first_seen_at: '2026-12-01', verdict, score: 60, profile,
})
const submitted = (app) => ({
  ts: '2026-12-02T09:00:00Z', event: 'application/submitted', app_id: app, campaign_id: 'c1', model_revision: 7, by: 'agent', model: 'deepseek-flash',
  submitted_at: '2026-12-02', treatment: 'T1', source: 'traverse:acme', first_seen_at: '2026-12-01',
})
const replied = (app, kind) => ({
  ts: '2026-12-05T09:00:00Z', event: 'response/received', app_id: app, campaign_id: 'c1', model_revision: 7, by: 'agent', model: 'deepseek-flash',
  kind, received_at: '2026-12-05',
})

/** A small campaign with two profiles, five scored roles, three applications and two real replies. */
function campaign() {
  const root = mkdtempSync(join(tmpdir(), 'hj-read-market-'))
  const manifest = writePerson(root, { revision: 7 })
  writeFileSync(join(root, manifest.paths.applicant_model), JSON.stringify({
    schema: 'hax.model/3', revision: 7, themes: [], changes: [],
    objects: { 'person/right-to-work': { id: 'person/right-to-work', values: { public_wording: 'full right to work in the UK' }, meta: { default: { source: 'source/test', status: 'user_reported', usage: 'usable' } }, history: [] } },
  }))
  mkdirSync(join(root, 'campaign'), { recursive: true })
  writeFileSync(join(root, 'campaign', 'profiles.json'), JSON.stringify(PROFILES, null, 2))
  const lines = [
    scored('2026-12-01-acme-support', 'Support Analyst', 'support', 'APPLY', 'https://jobs.example.com/a'),
    scored('2026-12-01-acme-support-2', 'Support Analyst', 'support', 'APPLY', 'https://jobs.example.com/b'),
    scored('2026-12-01-acme-support-3', 'Support Analyst', 'support', 'MAYBE', 'https://jobs.example.com/c'),
    scored('2026-12-01-acme-software', 'Junior Developer', 'software', 'APPLY', 'https://jobs.example.com/d'),
    scored('2026-12-01-acme-software-2', 'Junior Developer', 'software', 'SKIP', 'https://jobs.example.com/e'),
    submitted('2026-12-01-acme-support'),
    submitted('2026-12-01-acme-support-2'),
    submitted('2026-12-01-acme-software'),
    replied('2026-12-01-acme-support', 'rejection'),
    replied('2026-12-01-acme-support-2', 'acknowledged'),
    replied('2026-12-01-acme-software', 'interview'),
  ]
  appendFileSync(join(root, 'campaign', 'timeline.jsonl'), `${lines.map((l) => JSON.stringify(l)).join('\n')}\n`)
  mkdirSync(join(root, 'campaign', 'watch', 'inbox'), { recursive: true })
  writeFileSync(join(root, 'campaign', 'watch', 'inbox', '2026-12-09.md'), [
    '- [ ] Support Analyst at Beta | https://jobs.example.com/new-1',
    '- [ ] Already scored | https://jobs.example.com/a',
    '',
  ].join('\n'))
  return root
}

test('025 market: the campaign\'s own numbers by profile and title, from the timeline and the inbox', () => {
  const root = campaign()
  try {
    const r = marketData(root)
    assert.equal(r.schema, 'haxjobs.read.market/1')
    assert.equal(r.totals.scored, 5)
    assert.equal(r.totals.applied, 3)
    assert.equal(r.totals.replies, 2)
    assert.equal(r.totals.positive, 1)
    assert.equal(r.totals.rejections, 1)
    assert.equal(r.totals.seen, 6, 'five scored URLs plus one inbox role not scored yet')
    assert.equal(r.totals.inbox_new, 1)
    assert.deepEqual(r.totals.verdicts, { APPLY: 3, MAYBE: 1, SKIP: 1 })

    const support = r.profiles.find((x) => x.profile === 'support')
    assert.deepEqual({ seen: support.scored, applied: support.applied, replies: support.replies, positive: support.positive, rejected: support.rejections },
      { seen: 3, applied: 2, replies: 1, positive: 0, rejected: 1 })
    const software = r.profiles.find((x) => x.profile === 'software')
    assert.deepEqual({ seen: software.scored, applied: software.applied, replies: software.replies, positive: software.positive },
      { seen: 2, applied: 1, replies: 1, positive: 1 })
    assert.equal(support.outcomes.sent, 2)
    assert.equal(support.outcomes.acknowledged, 1)
    assert.equal(support.outcomes.rejected, 1)

    const titles = new Map(r.titles.map((x) => [x.title, x]))
    assert.equal(titles.get('Support Analyst').scored, 3)
    assert.equal(titles.get('Support Analyst').applied, 2)
    assert.equal(titles.get('Junior Developer').replies, 1)
    assert.equal(titles.get('Junior Developer').positive, 1)

    const text = asMarketText(r)
    assert.match(text, /Support Analyst/)
    assert.match(text, /scored\s+3/)
    assert.match(text, /1 in the inbox/)

    const cli = join(ROOT, 'hj', 'bin', 'hj.mjs')
    const out = execFileSync(process.execPath, [cli, 'read', 'market-data'], { cwd: root, encoding: 'utf8' })
    assert.match(out, /scored 5/)
    const json = JSON.parse(execFileSync(process.execPath, [cli, 'read', 'market-data', '--json'], { cwd: root, encoding: 'utf8' }))
    assert.equal(json.totals.scored, 5)
    assert.equal(json.titles[0].title, 'Support Analyst')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('025 market: a person with no profiles file still gets titles and totals, and no profile rows', () => {
  const root = campaign()
  try {
    rmSync(join(root, 'campaign', 'profiles.json'))
    const r = marketData(root)
    assert.deepEqual(r.profiles, [])
    assert.equal(r.totals.scored, 5)
    assert.ok(r.titles.length >= 2)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('025 market: the owner fixture\'s real timeline gives the market voice real numbers', () => {
  const home = mkdtempSync(join(tmpdir(), 'hj-read-market-owner-'))
  try {
    const made = makeOwner({ home, from: ROOT })
    const r = marketData(made.folder)
    const { events } = readTimeline(join(made.folder, 'campaign', 'timeline.jsonl'))
    const scoredApps = new Set(events.filter((e) => e.event === 'role/scored').map((e) => e.app_id))
    const sentApps = new Set(events.filter((e) => e.event === 'application/submitted').map((e) => e.app_id))
    assert.equal(r.totals.scored, scoredApps.size)
    assert.equal(r.totals.applied, sentApps.size)
    assert.ok(r.totals.scored > 250, `scored ${r.totals.scored}`)
    assert.ok(r.totals.applied > 80, `applied ${r.totals.applied}`)
    assert.ok(r.totals.rejections > 10, `rejections ${r.totals.rejections}`)
    const ids = r.profiles.map((x) => x.profile)
    for (const id of ['ai-agents', 'support', 'cleaning']) assert.ok(ids.includes(id), `${id} has a row`)
    const ai = r.profiles.find((x) => x.profile === 'ai-agents')
    assert.ok(ai.scored > 20 && ai.applied > 10, `ai-agents: ${ai.scored} scored, ${ai.applied} applied`)
    assert.ok(r.titles.length > 10)
    assert.match(r.sources.timeline, /campaign\/timeline\.jsonl$/)
  } finally {
    rmSync(home, { recursive: true, force: true })
  }
})

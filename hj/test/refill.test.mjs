// Plan 008 slice 3: hj refill. It reads the fill record, checks the role and the page and
// prints the field list to type back, in order, stopping on the review page. It never types,
// never writes and never submits: a node command has no browser, so the plan is what the agent
// fills from. Written before the code.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { appendFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { planRefill, verifyPage } from '../lib/refill.mjs'
import { recordFill, readFill, fillPath, FILL_SCHEMA } from '../lib/fill.mjs'
import { writePerson } from './helpers.mjs'

const NOW = new Date('2026-11-08T22:40:00Z')
const APP = '2026-11-06-makers-software-engineer'
const SENT = '2026-11-02-elevenlabs-fullstack-backend'
const BARE = '2026-11-07-bare-role-engineer'
const URL = 'https://jobs.ashbyhq.com/makers/1234/application'

const line = (e) => JSON.stringify(e) + '\n'
const scored = (app, seen = '2026-11-06') => ({
  ts: '2026-11-06T09:00:00Z', event: 'role/scored', app_id: app, campaign_id: 'c1', model_revision: 22,
  by: 'agent', model: 'deepseek-flash', company: 'Makers', role: 'Software Engineer',
  url: 'https://jobs.ashbyhq.com/makers/1234', first_seen_at: seen, verdict: 'APPLY', score: 70,
})
const sent = (app) => ({
  ts: '2026-11-07T10:00:00Z', event: 'application/submitted', app_id: app, campaign_id: 'c1',
  model_revision: 22, by: 'owner', model: 'owner', submitted_at: '2026-11-07', treatment: 'T1',
  source: 'ashby', first_seen_at: '2026-11-02',
})

function campaign({ withRecord = true } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'hj-refill-'))
  writePerson(root, { revision: 22 })
  const apps = join(root, 'campaign', 'applications')
  for (const app of [APP, SENT, BARE]) mkdirSync(join(apps, app), { recursive: true })
  appendFileSync(join(root, 'campaign', 'timeline.jsonl'), [scored(APP), scored(SENT, '2026-11-02'), sent(SENT), scored(BARE)].map(line).join(''))
  if (withRecord) {
    recordFill(root, {
      appId: APP, url: URL, pageTitle: 'Software Engineer at Makers', site: 'ashby',
      skill: 'site-ashby-apply', skillVersion: '1', now: NOW,
      fields: ['Full name=Sam Okafor', 'Email=owner@example.test', 'Salary='],
    })
  }
  return root
}

test('refill plan: the recorded fields in order, the page to expect, and the blank ones named', () => {
  const root = campaign()
  try {
    const before = readFileSync(fillPath(root, APP), 'utf8')
    const p = planRefill(root, APP)
    assert.equal(p.app_id, APP)
    assert.equal(p.url, URL)
    assert.equal(p.page_title, 'Software Engineer at Makers')
    assert.equal(p.site, 'ashby')
    assert.equal(p.skill, 'site-ashby-apply')
    assert.equal(p.skill_version, '1')
    assert.equal(p.filled_at, '2026-11-08T22:40:00Z')
    assert.deepEqual(p.timeline_event, { event: 'role/scored', ts: '2026-11-06T09:00:00Z' })
    assert.deepEqual(p.fields.map((f) => f.label), ['Full name', 'Email', 'Salary'])
    assert.equal(p.fields[0].value, 'Sam Okafor')
    // A blank stays blank and is named; nothing is borrowed from anywhere.
    assert.equal(p.fields[2].value, '')
    assert.deepEqual(p.blanks, ['Salary'])
    assert.equal(p.count, 3)
    assert.equal(readFileSync(fillPath(root, APP), 'utf8'), before)
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('refill plan: refuses a role with no fill record, and says which command makes one', () => {
  const root = campaign({ withRecord: false })
  try {
    assert.equal(existsSync(fillPath(root, APP)), false)
    assert.throws(() => planRefill(root, APP), /no fill record/)
    assert.throws(() => planRefill(root, APP), /fill record/)
    assert.throws(() => planRefill(root), /app_id is required/)
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('refill plan: refuses a record with no URL, a record of another role, and a sent role', () => {
  const root = campaign()
  try {
    const good = JSON.parse(readFileSync(fillPath(root, APP), 'utf8'))
    const noUrl = { ...good, url: '' }
    writeFileSync(fillPath(root, APP), JSON.stringify(noUrl))
    assert.throws(() => planRefill(root, APP), /no url/)
    const wrongRole = { ...good, app_id: '2026-11-02-someone-else-engineer' }
    writeFileSync(fillPath(root, APP), JSON.stringify(wrongRole))
    assert.throws(() => planRefill(root, APP), /record is for/)
    writeFileSync(fillPath(root, APP), JSON.stringify(good))
    // A record made before the send stays on disk, and must not unlock a sent form.
    writeFileSync(fillPath(root, SENT), JSON.stringify({
      schema: FILL_SCHEMA, app_id: SENT, url: URL, page_title: null, site: null, skill: null,
      skill_version: null, filled_at: '2026-11-06T22:00:00Z',
      timeline_event: { event: 'role/scored', ts: '2026-11-06T09:00:00Z' }, fields: [{ label: 'Full name', value: 'A' }],
    }, null, 2) + '\n')
    assert.equal(readFill(root, SENT).app_id, SENT)
    assert.throws(() => planRefill(root, SENT), /already submitted on 2026-11-07/)
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('refill plan: a broken record is refused by name, not guessed at', () => {
  const root = campaign()
  try {
    writeFileSync(fillPath(root, APP), '{not json')
    assert.throws(() => planRefill(root, APP), /not valid JSON/)
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('page check: the same page passes with a trailing slash or query string, a different page does not', () => {
  const planUrlOnly = { url: URL, page_title: null }
  const plan = { url: URL, page_title: 'Software Engineer at Makers' }
  assert.equal(verifyPage(planUrlOnly, { url: 'https://jobs.ashbyhq.com/makers/1234/application/' }).ok, true)
  assert.equal(verifyPage(planUrlOnly, { url: 'https://jobs.ashbyhq.com/makers/1234/application?ref=1#top' }).ok, true)
  // A record with a title is not verified until the page's title is given: untested is not passed.
  assert.equal(verifyPage(plan, { url: URL }).ok, false)
  assert.equal(verifyPage(plan, { url: URL, title: '  software engineer at   makers ' }).ok, true)
  const wrong = verifyPage(plan, { url: 'https://jobs.ashbyhq.com/makers/9999/application' })
  assert.equal(wrong.ok, false)
  assert.equal(wrong.checks.find((c) => c.name === 'url').ok, false)
  const wrongTitle = verifyPage(plan, { url: URL, title: 'Operations Manager at Makers' })
  assert.equal(wrongTitle.ok, false)
  assert.equal(wrongTitle.checks.find((c) => c.name === 'title').ok, false)
  const noTitle = verifyPage({ url: URL, page_title: null }, { url: URL, title: 'anything' })
  assert.equal(noTitle.ok, true)
  assert.equal(noTitle.checks.some((c) => c.name === 'title'), false)
})

test('cli: hj refill prints the plan and writes nothing; --at checks the page you are on', () => {
  const root = campaign()
  const hj = join(import.meta.dirname, '..', 'bin', 'hj.mjs')
  const run = (args) => execFileSync(process.execPath, [hj, ...args], { cwd: root, env: { ...process.env, HJ_ROOT: '' }, encoding: 'utf8' })
  try {
    const before = readFileSync(fillPath(root, APP), 'utf8')
    const out = run(['refill', APP])
    assert.match(out, /Makers/)
    assert.match(out, /Full name/)
    assert.match(out, /nothing is typed, written or sent/i)
    assert.match(out, /Salary/)
    assert.match(out, /blank/i)
    assert.equal(readFileSync(fillPath(root, APP), 'utf8'), before)
    const ok = run(['refill', APP, '--at', URL + '?utm=1', '--title', 'Software Engineer at Makers'])
    assert.match(ok, /matches/)
    let wrong
    try { run(['refill', APP, '--at', 'https://jobs.ashbyhq.com/makers/9999/application']) } catch (e) { wrong = e }
    assert.equal(wrong?.status, 1)
    assert.match(wrong.stdout, /9999/)
    let missing
    try { run(['refill', BARE]) } catch (e) { missing = e }
    assert.equal(missing?.status, 1)
    assert.match(missing.stderr, /no fill record/)
  } finally { rmSync(root, { recursive: true, force: true }) }
})

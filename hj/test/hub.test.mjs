// Plan 033 stream B: the For you hub's data (hj hub --json). Timeline events and watch runs become dated hub items
// with who did them: owner events left out, mail named as Hax from your mail, a job's agent from its track, a
// corrected event uses its correction, an empty timeline gives no items, and only the last 14 days count.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { writePerson } from './helpers.mjs'
import { readHub, HUB_MAIL_ACTOR } from '../lib/hub.mjs'
import { writeWatchInbox } from '../lib/watchinbox.mjs'

const HJ = join(import.meta.dirname, '..', 'bin', 'hj.mjs')
const NOW = new Date('2026-12-16T12:00:00Z')
const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })

function rootWith(lines = [], tracks = []) {
  const root = mkdtempSync(join(tmpdir(), 'hj-hub-'))
  made.push(root)
  const m = writePerson(root)
  writeFileSync(join(root, m.paths.timeline), lines.map((l) => JSON.stringify(l)).join('\n') + (lines.length ? '\n' : ''))
  if (tracks.length) {
    mkdirSync(join(root, 'model', 'track'), { recursive: true })
    for (const t of tracks) writeFileSync(join(root, 'model', 'track', `${t.id}.json`), JSON.stringify({ id: `track/${t.id}`, values: t.values, meta: {}, history: [] }, null, 2))
  }
  return root
}

const ev = (ts, event, app_id, extra = {}) => ({
  ts, event, app_id, campaign_id: 'c1', model_revision: 18, by: 'agent', model: 'deepseek-flash', ...extra,
})
const scored = (app, ts, company, role, extra = {}) => ev(ts, 'role/scored', app, {
  company, role, url: `https://x.test/${app}`, first_seen_at: ts.slice(0, 10), verdict: 'APPLY', score: 70, ...extra,
})

test('033 hub: owner events are left out, mail events are Hax from your mail, and a job gets its track agent', () => {
  const app = '2026-12-14-acme-ai-engineer'
  const root = rootWith([
    scored(app, '2026-12-14T09:00:00Z', 'Acme', 'AI Engineer', { verdict: 'MAYBE' }),
    ev('2026-12-14T10:00:00Z', 'application/staged', app, {
      company: 'Acme', role: 'AI Engineer', url: 'https://x.test/a', cv_variant: 'ai', claim_states_used: ['user_reported'],
    }),
    ev('2026-12-14T11:00:00Z', 'response/received', app, {
      kind: 'rejection', received_at: '2026-12-14', source: 'mail', message_id: '<m1@x>', account: 'apply',
      from_domain: 'acme.test', decided_by: 'rule', confidence: 1,
    }),
    // The owner's own lines are not news to the owner.
    ev('2026-12-15T09:00:00Z', 'application/submitted', app, {
      company: 'Acme', role: 'AI Engineer', submitted_at: '2026-12-15', treatment: 'T1', source: 'ashby', first_seen_at: '2026-12-14',
      by: 'owner', model: 'owner',
    }),
    ev('2026-12-15T10:00:00Z', 'response/received', app, { kind: 'acknowledged', received_at: '2026-12-15', by: 'owner', model: 'owner' }),
  ], [{ id: 'ai-operations', values: { name: 'AI operations', aim: 'Next', branches: ['AI Engineer'], state: 'active', agent: 'hax-track-ai-operations', order: 1 } }])

  const read = readHub(root, { now: NOW })
  assert.equal(read.items.length, 3, 'owner events are left out')
  const byKind = Object.fromEntries(read.items.map((i) => [i.kind, i]))
  assert.equal(byKind.scored.actor, 'AI operations agent', 'the scored job is on the AI operations track')
  assert.equal(byKind.scored.words, 'MAYBE')
  assert.equal(byKind.scored.company, 'Acme')
  assert.equal(byKind.scored.role, 'AI Engineer')
  assert.equal(byKind.staged.actor, 'AI operations agent')
  assert.equal(byKind.rejection.actor, HUB_MAIL_ACTOR, 'an event from mail is Hax, from your mail')
  assert.equal(byKind.rejection.words, 'rejection')
  assert.ok(read.items.every((i) => i !== undefined && typeof i.at === 'string'))
})

test('033 hub: a job with no track, and a person event, are Hax; contact name comes from the contact book', () => {
  const root = rootWith([
    scored('2026-12-14-beta-analyst', '2026-12-14T09:00:00Z', 'Beta', 'Analyst'),
    ev('2026-12-14T10:00:00Z', 'contact/found', '2026-12-14-beta-priya-nair', {
      contact_id: '2026-12-14-beta-priya-nair', found_via: 'company_people', kind: 'hiring_manager', reason: 'leads the team',
    }),
  ], [])
  mkdirSync(join(root, 'campaign', 'network', 'people'), { recursive: true })
  writeFileSync(join(root, 'campaign', 'network', 'people', '2026-12-14-beta-priya-nair.json'), JSON.stringify({
    schema: 'hax.contact/1', id: '2026-12-14-beta-priya-nair', name: 'Priya Nair', role: 'Hiring Manager', company: 'Beta',
    kind: 'hiring_manager', stage: 'found', connected: false, apps: [], history: [], messages_without_reply: 0,
  }))
  const read = readHub(root, { now: NOW })
  const person = read.items.find((i) => i.kind === 'contact_found')
  const job = read.items.find((i) => i.kind === 'scored')
  assert.equal(job.actor, 'Hax')
  assert.equal(person.actor, 'Hax')
  assert.equal(person.name, 'Priya Nair')
  assert.equal(person.company, 'Beta')
  assert.equal(person.app_id, null, 'a contact line keeps the contact id, not a job id')
  assert.equal(person.contact_id, '2026-12-14-beta-priya-nair')
  assert.equal(person.words, 'hiring_manager')
})

test('033 hub: a corrected event uses its correction and leaves no stale event behind', () => {
  const app = '2026-12-14-gamma-data-analyst'
  const line = scored(app, '2026-12-14T09:00:00Z', 'Gamma', 'Data Analyst', { verdict: 'SKIP' })
  const root = rootWith([
    line,
    ev('2026-12-14T10:00:00Z', 'timeline/corrected', app, {
      corrects_ts: line.ts, corrects_event: 'role/scored', reason: 'the owner said apply', set: { verdict: 'APPLY', score: 80 },
    }),
  ])
  const read = readHub(root, { now: NOW })
  const scoredItems = read.items.filter((i) => i.kind === 'scored')
  assert.equal(scoredItems.length, 1)
  assert.equal(scoredItems[0].words, 'APPLY')
  assert.equal(read.items.some((i) => i.kind === 'timeline/corrected'), false)
})

test('033 hub: an empty timeline has no items, and only the last 14 days count', () => {
  const empty = rootWith([])
  assert.deepEqual(readHub(empty, { now: NOW }).items, [])

  const root = rootWith([
    scored('2026-11-30-old-analyst', '2026-11-30T12:00:00Z', 'Old', 'Analyst'),
    scored('2026-12-01-over-fifteen-analyst', '2026-12-01T12:00:00Z', 'Over', 'Analyst'),
    scored('2026-12-02-inside-analyst', '2026-12-02T13:00:00Z', 'Inside', 'Analyst'),
    scored('2026-12-15-recent-analyst', '2026-12-15T09:00:00Z', 'Recent', 'Analyst'),
    scored('2026-12-17-future-analyst', '2026-12-17T09:00:00Z', 'Future', 'Analyst'),
  ])
  const read = readHub(root, { now: NOW })
  assert.deepEqual(read.items.map((i) => i.company).sort(), ['Inside', 'Recent'], '15 days old and future events are left out')
  assert.equal(read.days, 14)
})

test('033 hub: the watch runs of the days are included with their words and Hax as the actor', () => {
  const root = rootWith([])
  writeWatchInbox(root, '2026-12-15', {
    run: 'morning', at: '2026-12-15T08:00:00Z', read: { boards: 192, sites: 0, notices: 0 },
    roles: [], dropped: [],
  })
  writeWatchInbox(root, '2026-12-14', {
    run: 'evening', at: '2026-12-14T20:00:00Z', read: { boards: 10 },
    roles: [{ company: 'Acme', role: 'Analyst', url: 'https://acme.test/1' }], dropped: [],
  })
  writeWatchInbox(root, '2026-11-20', {
    run: 'morning', at: '2026-11-20T08:00:00Z', read: { boards: 500 }, roles: [], dropped: [],
  })
  const read = readHub(root, { now: NOW })
  const watches = read.items.filter((i) => i.kind === 'watch')
  assert.equal(watches.length, 2, 'the run older than 14 days is left out')
  assert.equal(watches[0].words, 'looked at 192 boards, nothing new')
  assert.equal(watches[0].actor, 'Hax')
  assert.equal(watches[0].boards, 192)
  assert.equal(watches[0].found, 0)
  assert.equal(watches[1].words, 'looked at 10 boards, found 1 new role')
  assert.equal(watches[1].found, 1)
  assert.ok(watches[0].at > watches[1].at, 'newest first')
})

test('one hiring, one job: an event on an earlier posting opens the newest job and says it came from an earlier one', () => {
  const OLD = '2026-12-03-acme-cleaner-va1'
  const NEW = '2026-12-10-acme-cleaner-va2'
  const root = rootWith([
    scored(OLD, '2026-12-03T09:00:00Z', 'Acme', 'Cleaner VA1'),
    ev('2026-12-03T10:00:00Z', 'application/submitted', OLD, { submitted_at: '2026-12-03', treatment: 'T1', source: 'peoplehr', first_seen_at: '2026-12-03' }),
    ev('2026-12-12T10:00:00Z', 'response/received', OLD, { kind: 'offer', received_at: '2026-12-12' }),
    scored(NEW, '2026-12-10T09:00:00Z', 'Acme', 'Cleaner VA2'),
    ev('2026-12-13T10:00:00Z', 'role/linked', NEW, { links_to: OLD, relation: 'continues', reason: 'The employer moved the hiring to a new system' }),
  ])
  const { items } = readHub(root, { now: NOW })
  const offer = items.find((i) => i.kind === 'offer')
  assert.ok(offer)
  assert.equal(offer.app_id, NEW, 'the item opens the newest application')
  assert.equal(offer.earlier, true, 'the view can say it came from an earlier application')
  assert.equal(offer.role, 'Cleaner VA1', 'the words stay those of the posting the offer came on')
  const scoredNew = items.find((i) => i.kind === 'scored' && i.role === 'Cleaner VA2')
  assert.ok(scoredNew)
  assert.equal(scoredNew.earlier, false)
})

test('033 hub: hj hub --json prints the read and refuses a bad --now', () => {
  const root = rootWith([scored('2026-12-14-acme-analyst', '2026-12-14T09:00:00Z', 'Acme', 'Analyst')])
  const env = { ...process.env, HJ_ROOT: root }
  const out = spawnSync(process.execPath, [HJ, 'hub', '--json', '--now', NOW.toISOString()], { cwd: root, env, encoding: 'utf8' })
  assert.equal(out.status, 0, out.stderr)
  const parsed = JSON.parse(out.stdout)
  assert.equal(parsed.items.length, 1)
  assert.equal(parsed.items[0].company, 'Acme')
  const bad = spawnSync(process.execPath, [HJ, 'hub', '--json', '--now', 'tomorrow'], { cwd: root, env, encoding: 'utf8' })
  assert.equal(bad.status, 1)
  assert.match(JSON.parse(bad.stdout).error, /--now/)
})

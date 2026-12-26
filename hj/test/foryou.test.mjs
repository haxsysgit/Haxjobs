// Plan 033 Needs you: the one board contract, each source, the read, notes, activity, done, read/unread, ops, CLI, MCP.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawn, spawnSync } from 'node:child_process'
import { createInterface } from 'node:readline'
import { writePerson } from './helpers.mjs'
import {
  foryou, foryouTell, asForyouText, readForyouLines, isoDue,
  validateForyouItem, validateForyouGo, FORYOU_SOURCES, sourceOf,
} from '../lib/foryou.mjs'
import { postForyouNote } from '../lib/foryou-post.mjs'
import { appendWayUpdate } from '../lib/wayin-for-you.mjs'
import { listOps, runOp } from '../lib/ops.mjs'

const HJ = join(import.meta.dirname, '..', 'bin', 'hj.mjs')
const MCP = join(import.meta.dirname, '..', 'bin', 'hj-mcp.mjs')
const NOW = new Date('2026-12-14T08:00:00Z')
const W = { by: 'owner', model: 'haxjobs-app', now: NOW }
const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })

const NEED_KEYS = ['answers', 'app_id', 'ask', 'at', 'done', 'due', 'full', 'go', 'group', 'id', 'job_next', 'job_state', 'kind', 'kind_label', 'matter', 'meanwhile', 'more', 'needs_you', 'new', 'put_away', 'read', 'reply_hint', 'say', 'source', 'stale', 'title', 'urgent', 'urgent_why', 'wants', 'when', 'work'].sort()
const TELL_KEYS = ['id', 'source', 'needs_you', 'kind', 'kind_label', 'urgent', 'urgent_why', 'title', 'say', 'work', 'app_id', 'full', 'more', 'meanwhile', 'due', 'when', 'group', 'at', 'answers', 'reply_hint', 'go', 'done', 'new', 'read', 'put_away', 'by', 'text'].sort()
const COUNT_KEYS = ['needs', 'urgent', 'put_away', 'updates', 'updates_unread', 'unread', 'all', 'done'].sort()

function tempRoot() {
  const root = mkdtempSync(join(tmpdir(), 'hj-foryou-'))
  made.push(root)
  writePerson(root)
  return root
}

function tempHome() {
  const home = mkdtempSync(join(tmpdir(), 'hj-foryou-home-'))
  made.push(home)
  return home
}

function withHome(home, fn) {
  const before = process.env.HAXJOBS_HOME
  process.env.HAXJOBS_HOME = home
  try { return fn() } finally {
    if (before === undefined) delete process.env.HAXJOBS_HOME
    else process.env.HAXJOBS_HOME = before
  }
}

function assertShape(r) {
  assert.deepEqual(Object.keys(r).sort(), ['at', 'counts', 'headline', 'items', 'needs', 'sources', 'updates'])
  assert.equal(typeof r.at, 'string')
  assert.ok(Array.isArray(r.needs) && Array.isArray(r.updates) && Array.isArray(r.items))
  assert.deepEqual(Object.keys(r.counts).sort(), COUNT_KEYS)
  assert.ok(r.sources && typeof r.sources === 'object')
  for (const [id, row] of Object.entries(FORYOU_SOURCES)) {
    assert.equal(row.id, id)
    assert.ok(row.word && row.icon && ['jobs', 'replies', 'people', 'Hax', 'you'].includes(row.group), id)
  }
  for (const n of r.needs) {
    validateForyouItem(n)
    assert.deepEqual(Object.keys(n).sort().filter((k) => !['mail', 'finished', 'by', 'text', 'also', 'aside'].includes(k)), NEED_KEYS)
    assert.equal(n.needs_you, true)
    assert.ok(['yes', 'question', 'errand'].includes(n.kind))
    assert.equal(n.kind_label, { yes: 'Approve', question: 'Answer', errand: 'Your task' }[n.kind])
    assert.equal(typeof n.urgent, 'boolean')
    assert.ok(n.urgent_why === null || typeof n.urgent_why === 'string')
    assert.equal(typeof n.title, 'string')
    assert.equal(typeof n.say, 'string')
    assert.equal(typeof n.work, 'string')
    assert.ok(n.app_id === null || typeof n.app_id === 'string')
    assert.ok(n.due === null || typeof n.due === 'string')
    assert.ok(n.when === null || typeof n.when === 'string')
    assert.ok(['now', 'week', 'later'].includes(n.group))
    assert.ok(Array.isArray(n.answers))
    for (const a of n.answers) {
      assert.equal(typeof a.label, 'string')
      assert.ok(a.reply === null || typeof a.reply === 'string')
      assert.equal(typeof a.primary, 'boolean')
      if (a.op) assert.equal(typeof a.op.name, 'string')
    }
    assert.equal(typeof n.new, 'boolean')
    assert.equal(typeof n.read, 'boolean')
    assert.equal(n.new, !n.read)
    assert.equal(typeof n.put_away, 'boolean')
    assert.ok(sourceOf(n.source))
    assert.ok(n.id.startsWith(`${n.source}:`))
    assert.equal(n.done, 'answered')
  }
  for (const u of r.updates) {
    validateForyouItem(u)
    assert.deepEqual(Object.keys(u).sort(), TELL_KEYS)
    assert.equal(u.needs_you, false)
    assert.equal(u.kind, 'note')
    assert.equal(typeof u.id, 'string')
    assert.equal(typeof u.at, 'string')
    assert.match(u.when, /^\d\d:\d\d$/)
    assert.equal(u.by, 'hax')
    assert.equal(typeof u.say, 'string')
    assert.equal(typeof u.text, 'string')
    assert.equal(u.read, u.read === true)
    assert.equal(u.done, 'read')
  }
  for (const item of r.items) {
    validateForyouItem(item)
    assert.ok(sourceOf(item.source))
    assert.ok(item.id.startsWith(`${item.source}:`) || (item.source === 'hax' && item.id.startsWith('update:')))
    assert.equal(item.needs_you === true, item.kind !== 'note')
  }
}

test('033 contract: an item needs a source, a real go, a proper kind/done and an id prefixed by its source', () => {
  const valid = {
    id: 'watch:look-1', source: 'watch', needs_you: false, kind: 'note', title: 'The watch found 2 new jobs',
    say: 'It looked and found two.', answers: [], reply_hint: null, go: { place: 'jobs', tab: 'new' },
    done: 'read', at: '2026-12-14T08:00:00Z',
  }
  assert.equal(validateForyouItem(valid), valid)
  assert.throws(() => validateForyouItem({ ...valid, go: null }), /go/)
  assert.throws(() => validateForyouItem({ ...valid, go: undefined }), /go/)
  assert.throws(() => validateForyouItem({ ...valid, go: { place: 'nowhere' } }), /go\.place/)
  assert.throws(() => validateForyouItem({ ...valid, go: { place: 'job' } }), /app_id/)
  assert.throws(() => validateForyouItem({ ...valid, go: { place: 'link', url: 'javascript:alert(1)' } }), /http/)
  assert.throws(() => validateForyouItem({ ...valid, source: undefined }), /source/)
  assert.throws(() => validateForyouItem({ ...valid, source: 'nowhere' }), /source/)
  assert.throws(() => validateForyouItem({ ...valid, id: 'track:x' }), /prefixed/)
  assert.throws(() => validateForyouItem({ ...valid, kind: 'note', needs_you: true }), /note/)
  assert.throws(() => validateForyouItem({ ...valid, kind: 'maybe' }), /kind/)
  assert.throws(() => validateForyouItem({ ...valid, done: 'never' }), /done/)
  assert.throws(() => validateForyouItem({ ...valid, at: '' }), /at/)
  assert.throws(() => validateForyouItem({ ...valid, answers: [{ label: 'Go', primary: true }] }), /answer/)
  assert.equal(validateForyouGo({ place: 'link', url: 'https://mail.google.com/mail/u/0/#all/x' }).place, 'link')
  assert.equal(validateForyouGo({ place: 'people', person_id: '2026-12-01-acme-jane' }).place, 'people')
})

test('033 contract: postForyouNote refuses bad input and writes source-prefixed ids; Hax and way-in use their own sources', () => {
  const root = tempRoot()
  assert.throws(() => postForyouNote(root, { source: 'nowhere', text: 'Hello' }), /source/)
  assert.throws(() => postForyouNote(root, { text: '   ' }), /text/)
  assert.throws(() => postForyouNote(root, { text: 'x'.repeat(501) }), /500/)
  assert.throws(() => postForyouNote(root, { text: 'Hello', go: { place: 'nowhere' } }), /go\.place/)
  const dry = postForyouNote(root, { source: 'hax', text: 'A dry note', now: NOW, dryRun: true })
  assert.equal(dry.line.id, 'hax:2026-12-14T08:00:00Z:1')
  assert.equal(existsSync(join(root, 'campaign', 'foryou.jsonl')), false)

  const hax = foryouTell(root, { text: 'A note from Hax', now: NOW })
  assert.equal(hax.id, 'hax:2026-12-14T08:00:00Z:1')
  assert.equal(hax.source, 'hax')
  assert.deepEqual(hax.go, { place: 'search' })
  const way = appendWayUpdate(root, { text: 'Talking to Maya at Acme after their reply.', appId: '2026-12-08-acme-analyst', now: NOW })
  assert.equal(way.id, 'wayin:2026-12-14T08:00:00Z:1')
  assert.equal(way.source, 'wayin')
  assert.deepEqual(way.go, { place: 'job', app_id: '2026-12-08-acme-analyst' })
  const lines = readForyouLines(root)
  assert.equal(lines.length, 2)
  assert.equal(lines[0].source, 'hax')
  assert.equal(lines[1].source, 'wayin')
  const r = foryou(root, { now: NOW })
  assertShape(r)
  const byId = new Map(r.items.map((i) => [i.id, i]))
  assert.deepEqual(r.needs.filter((n) => n.aside).map((n) => [n.id, n.aside]), [])
  assert.equal(byId.get(hax.id).source, 'hax')
  assert.equal(byId.get(way.id).source, 'wayin')
  assert.equal(byId.get(way.id).read, false)
})

test('032 S2: an empty campaign has the exact Needs you read shape and zero counts', () => {
  const root = tempRoot()
  const r = foryou(root, { now: NOW })
  assertShape(r)
  assert.equal(r.at, '2026-12-14T08:00:00Z')
  assert.deepEqual(r.needs, [])
  assert.deepEqual(r.updates, [])
  assert.deepEqual(r.items, [])
  assert.deepEqual(r.counts, { needs: 0, urgent: 0, put_away: 0, updates: 0, updates_unread: 0, unread: 0, all: 0, done: 0 })
  assert.match(asForyouText(r), /Needs you, 2026-12-14T08:00:00Z/)
  assert.equal(existsSync(join(root, 'campaign', 'foryou.jsonl')), false, 'reading the board writes nothing')
})

test('032 S2: the read gathers owner actions, agency calls, profile checks and mail reconnects on the contract', () => {
  const root = tempRoot()
  const home = tempHome()
  writeFileSync(join(root, 'campaign', 'owner-actions.md'), [
    '- [ ] 2026-12-14 18:00 | 2026-12-08-acme-analyst | Right-to-work check. Send the share code from the app. | https://x.test | source: email',
    '- [ ] 2026-12-18 12:00 | 2026-12-09-beta-analyst | Post your proof of address. | | source: note',
    '- [ ] 2027-01-15 12:00 | 2026-12-09-gamma-analyst | Read the handbook. | | source: note',
    '',
  ].join('\n'))
  mkdirSync(join(root, 'campaign', 'network'), { recursive: true })
  writeFileSync(join(root, 'campaign', 'network', 'agencies.json'), JSON.stringify({
    schema: 'hax.agencies/1',
    reminders: { on: true },
    branches: [{
      id: 'exampleco28-lewisham', agency: 'Exampleco28', branch: 'Lewisham', desks: ['cleaning'],
      phone: '020 8852 7494', email: null, checked_at: '2026-12-01', checked_url: null,
      registration: { status: 'registered', account: null, step: null, documents_asked: [] },
      calls: [], put_forward: [],
    }],
  }, null, 2))
  mkdirSync(join(root, 'campaign', 'surfaces'), { recursive: true })
  writeFileSync(join(root, 'campaign', 'surfaces', 'live-check.json'), JSON.stringify({
    every_days: 30,
    surfaces: [
      { surface: 'linkedin', url: 'https://www.linkedin.com/in/x/', pack: 'applied' },
      { surface: 'reed', url: 'https://www.reed.co.uk/candidate-profile', pack: 'applied' },
    ],
  }))
  writeFileSync(join(root, 'campaign', 'surfaces', 'checks.jsonl'), JSON.stringify({ at: '2026-12-12T00:00:00Z', surface: 'reed', ok: true }) + '\n')
  mkdirSync(join(root, 'campaign', 'mail'), { recursive: true })
  writeFileSync(join(root, 'campaign', 'mail', 'accounts.json'), JSON.stringify([{ label: 'apply', user: 'ada@example.test', provider: 'gmail', mailboxes: ['INBOX'] }]))

  const r = withHome(home, () => foryou(root, { now: NOW }))
  assertShape(r)
  const byId = new Map(r.needs.map((n) => [n.id, n]))
  const roleId = 'action:2026-12-08-acme-analyst'
  const soon = byId.get(roleId)
  assert.ok(soon, 'the role owner action is a need')
  assert.equal(soon.source, 'action')
  assert.equal(soon.kind, 'errand')
  assert.equal(soon.kind_label, 'Your task')
  assert.equal(soon.app_id, '2026-12-08-acme-analyst')
  assert.deepEqual(soon.go, { place: 'job', app_id: '2026-12-08-acme-analyst' })
  assert.equal(soon.urgent, true)
  assert.match(soon.urgent_why, /^Due /)
  assert.equal(soon.group, 'now')
  assert.equal(soon.when, 'Today 18:00')
  assert.equal(soon.say, 'Send the share code from the app.')
  assert.equal(soon.title, 'Right-to-work check')
  assert.equal(soon.new, true)
  assert.equal(soon.read, false)
  assert.equal(soon.put_away, false)

  const week = r.needs.find((n) => n.id === 'action:2026-12-09-beta-analyst')
  assert.ok(week)
  assert.equal(week.urgent, false)
  assert.equal(week.group, 'week')
  assert.equal(week.app_id, '2026-12-09-beta-analyst')
  assert.deepEqual(week.go, { place: 'job', app_id: '2026-12-09-beta-analyst' })

  const later = r.needs.find((n) => n.id === 'action:2026-12-09-gamma-analyst')
  assert.equal(later.group, 'later')
  assert.equal(later.urgent, false)

  const agency = byId.get('agency:exampleco28-lewisham')
  assert.ok(agency)
  assert.equal(agency.source, 'agency')
  assert.equal(agency.kind, 'errand')
  assert.match(agency.say, /registered and no call recorded/)
  assert.match(agency.work, /Exampleco28/)
  assert.match(agency.work, /Lewisham/)
  assert.equal(agency.app_id, null)
  assert.deepEqual(agency.go, { place: 'people' })

  const surface = byId.get('surface:linkedin')
  assert.ok(surface)
  assert.equal(surface.source, 'surface')
  assert.equal(surface.kind, 'errand')
  assert.match(surface.work, /LinkedIn profile/)
  assert.match(surface.say, /LinkedIn profile/)
  assert.deepEqual(surface.go, { place: 'you' })
  assert.equal(byId.get('surface:reed'), undefined, 'a recent check is not due')

  const mail = byId.get('mail:apply')
  assert.ok(mail)
  assert.equal(mail.source, 'mail')
  assert.equal(mail.kind, 'errand')
  assert.equal(mail.say, 'Hax is signed out of your email, so it cannot read replies.')
  assert.deepEqual(mail.go, { place: 'you', tab: 'settings' })
  const reconnect = mail.answers.find((a) => a.label === 'Reconnect')
  assert.ok(reconnect)
  assert.equal(reconnect.primary, true)
  assert.deepEqual(reconnect.op, { name: 'mail_connect' })

  assert.equal(r.counts.needs, r.needs.filter((n) => !n.put_away).length)
  assert.equal(r.counts.urgent, r.needs.filter((n) => !n.put_away && n.urgent).length)
  assert.equal(r.counts.put_away, 0)
  assert.equal(r.needs[0].urgent, true, 'urgent needs sort first')
})

test('032 S2: an interview invitation and an offer not yet answered are urgent, even with no deadline', () => {
  const root = tempRoot()
  const tl = join(root, 'campaign', 'timeline.jsonl')
  const line = (e) => JSON.stringify({ campaign_id: 'c1', model_revision: 18, by: 'agent', model: 'test', ...e })
  const role = (app, company, roleName) => [
    { ts: '2026-12-10T09:00:00Z', event: 'role/scored', app_id: app, company, role: roleName, url: `https://x.test/${app}`, first_seen_at: '2026-12-10', verdict: 'APPLY', score: 80 },
    { ts: '2026-12-10T12:00:00Z', event: 'application/submitted', app_id: app, submitted_at: '2026-12-10', treatment: 'T1', source: 'x.test', first_seen_at: '2026-12-10' },
  ]
  const events = [
    ...role('2026-12-10-acme-analyst', 'Acme', 'Analyst'),
    ...role('2026-12-10-beta-analyst', 'Beta', 'Analyst'),
    { ts: '2026-12-12T09:00:00Z', event: 'response/received', app_id: '2026-12-10-acme-analyst', kind: 'interview', received_at: '2026-12-12' },
    { ts: '2026-12-12T10:00:00Z', event: 'response/received', app_id: '2026-12-10-beta-analyst', kind: 'offer', received_at: '2026-12-12' },
  ]
  writeFileSync(tl, events.map(line).join('\n') + '\n')
  const r = foryou(root, { now: NOW })
  assertShape(r)
  const interview = r.needs.find((n) => n.id === 'today:2026-12-10-acme-analyst')
  const offer = r.needs.find((n) => n.id === 'today:2026-12-10-beta-analyst')
  assert.ok(interview)
  assert.equal(interview.source, 'today')
  assert.equal(interview.urgent, true)
  assert.equal(interview.urgent_why, 'Interview invitation not answered')
  assert.equal(interview.group, 'now')
  assert.equal(interview.kind, 'errand')
  assert.deepEqual(interview.go, { place: 'job', app_id: '2026-12-10-acme-analyst' })
  assert.ok(offer)
  assert.equal(offer.urgent, true)
  assert.equal(offer.urgent_why, 'Offer not answered')
  assert.equal(offer.group, 'now')
  // All also carries the timeline's own activity, old history read on its first day.
  const replies = r.items.filter((i) => i.source === 'reply')
  assert.equal(replies.length, 2)
  assert.ok(replies.every((i) => i.read === true && i.needs_you === false && i.kind === 'note'))
  assert.ok(replies.some((i) => /Interview invitation from Acme/.test(i.title) && i.go.place === 'job'))
})

test('one hiring, one job: Needs you asks about the newest application and finds the offer made on the earlier one', () => {
  const root = tempRoot()
  const tl = join(root, 'campaign', 'timeline.jsonl')
  const line = (e) => JSON.stringify({ campaign_id: 'c1', model_revision: 18, by: 'agent', model: 'test', ...e })
  const OLD = '2026-11-23-acme-evening-cleaner-va1'
  const NEW = '2026-11-26-acme-cleaner-va2'
  const events = [
    { ts: '2026-11-23T10:00:00Z', event: 'role/scored', app_id: OLD, company: 'Acme', role: 'Evening Cleaner VA1', url: 'https://x.test/va1', first_seen_at: '2026-11-23', verdict: 'APPLY', score: 60 },
    { ts: '2026-11-23T11:00:00Z', event: 'application/submitted', app_id: OLD, submitted_at: '2026-11-23', treatment: 'T1', source: 'peoplehr', first_seen_at: '2026-11-23' },
    { ts: '2026-11-26T10:00:00Z', event: 'role/scored', app_id: NEW, company: 'Acme', role: 'Cleaner VA2', url: 'https://x.test/va2', first_seen_at: '2026-11-26', verdict: 'APPLY', score: 70 },
    { ts: '2026-12-23T22:06:00Z', event: 'role/linked', app_id: NEW, links_to: OLD, relation: 'continues', reason: 'The employer moved the hiring to a new system' },
    { ts: '2026-12-24T01:08:00Z', event: 'application/submitted', app_id: NEW, submitted_at: '2026-12-24', treatment: 'T1', source: 'eploy', first_seen_at: '2026-11-26' },
    { ts: '2026-12-22T15:50:00Z', event: 'response/received', app_id: OLD, kind: 'offer', received_at: '2026-12-22' },
    { ts: '2026-12-24T08:01:00Z', event: 'response/received', app_id: NEW, kind: 'acknowledged', received_at: '2026-12-24' },
  ]
  writeFileSync(tl, events.map(line).join('\n') + '\n')
  const at = new Date('2026-12-26T12:00:00Z')
  const r = foryou(root, { now: at })
  assertShape(r)
  const offer = r.needs.find((n) => n.title === 'An offer from Acme')
  assert.ok(offer, 'the offer recorded on the earlier application is still a live need')
  assert.equal(offer.app_id, NEW, 'the need opens the newest application')
  assert.equal(offer.id, `today:${NEW}`)
  assert.equal(offer.say, 'Cleaner VA2', 'the need names the current posting')
  assert.equal(offer.urgent, true)
  assert.equal(offer.urgent_why, 'Offer not answered')
  assert.equal(offer.job_state, 'tracking', 'the derived job state sees the offer too')
  assert.equal(offer.job_next, 'Offer received; decide with Hax')
  assert.ok(!r.needs.some((n) => n.app_id === OLD), 'the carried application is not a second need')
  const offerItem = r.items.find((i) => i.source === 'reply' && i.title === 'Offer from Acme')
  assert.ok(offerItem)
  assert.equal(offerItem.go.app_id, NEW, 'the activity opens the newest application')
  assert.equal(offerItem.say, 'For Evening Cleaner VA1.', 'the activity keeps the posting the email came on')
})

test('032 S2: two owner actions for the same role get two stable, distinct need ids', () => {
  const root = tempRoot()
  writeFileSync(join(root, 'campaign', 'owner-actions.md'), [
    '- [ ] 2026-12-14 18:00 | 2026-12-08-acme-analyst | Right-to-work check. Send the share code from the app.',
    '- [ ] 2026-12-15 12:00 | 2026-12-08-acme-analyst | Call the manager back. Ask about the start date.',
    '',
  ].join('\n'))
  const r = foryou(root, { now: NOW })
  assertShape(r)
  const ids = r.needs.map((n) => n.id)
  assert.equal(new Set(ids).size, ids.length, ids.join(', '))
  assert.equal(r.needs.length, 2)
  const again = foryou(root, { now: NOW }).needs.map((n) => n.id)
  assert.deepEqual(again, ids, 'ids are stable between reads')
  for (const id of ids) assert.match(id, /^action:2026-12-08-acme-analyst/)
})

test('032 S2: notes are read newest first; seen marks read; dismiss and clear keep them out of the list', () => {
  const root = tempRoot()
  const first = foryouTell(root, { text: 'First update', now: new Date('2026-12-14T07:31:00Z') })
  assert.equal(first.id, 'hax:2026-12-14T07:31:00Z:1')
  const second = foryouTell(root, {
    text: 'Second update', app_id: '2026-12-01-lgp-graduate-programme', place: 'jobs',
    now: new Date('2026-12-14T07:40:00Z'),
  })
  assert.equal(second.id, 'hax:2026-12-14T07:40:00Z:1')
  const third = foryouTell(root, { text: 'Third update', place: 'you', now: new Date('2026-12-14T07:40:00Z') })
  assert.equal(third.id, 'hax:2026-12-14T07:40:00Z:2')

  let r = foryou(root, { now: NOW })
  assertShape(r)
  assert.deepEqual(r.updates.map((u) => u.id), [
    'hax:2026-12-14T07:40:00Z:2',
    'hax:2026-12-14T07:40:00Z:1',
    'hax:2026-12-14T07:31:00Z:1',
  ])
  const lg = r.updates.find((u) => u.id === 'hax:2026-12-14T07:40:00Z:1')
  assert.equal(lg.at, '2026-12-14T07:40:00Z')
  assert.equal(lg.when, '07:40')
  assert.equal(lg.by, 'hax')
  assert.equal(lg.say, 'Second update')
  assert.equal(lg.title, 'Second update')
  assert.deepEqual(lg.go, { place: 'job', app_id: '2026-12-01-lgp-graduate-programme' })
  assert.equal(lg.read, false)
  assert.deepEqual(r.updates.find((u) => u.id === 'hax:2026-12-14T07:40:00Z:2').go, { place: 'you' })
  assert.equal(r.counts.updates, 3)
  assert.equal(r.counts.updates_unread, 3)
  assert.equal(r.counts.unread, 3)

  const seen = runOp(root, 'seen_foryou', { ids: ['hax:2026-12-14T07:40:00Z:1'] }, W)
  assert.deepEqual(seen.ids, ['hax:2026-12-14T07:40:00Z:1'])
  assert.equal(seen.file, 'campaign/foryou.jsonl')
  r = foryou(root, { now: NOW })
  assert.equal(r.updates.find((u) => u.id === 'hax:2026-12-14T07:40:00Z:1').read, true)
  assert.equal(r.counts.updates_unread, 2)

  const dismissed = runOp(root, 'dismiss_update', { id: first.id }, W)
  assert.equal(dismissed.id, first.id)
  assert.equal(dismissed.undo, undefined)
  r = foryou(root, { now: NOW })
  assert.deepEqual(r.updates.map((u) => u.id), ['hax:2026-12-14T07:40:00Z:2', 'hax:2026-12-14T07:40:00Z:1'])
  assert.equal(r.counts.updates, 2)

  const cleared = runOp(root, 'clear_updates', {}, { ...W, now: new Date('2026-12-14T07:45:00Z') })
  assert.equal(cleared.file, 'campaign/foryou.jsonl')
  const after = foryouTell(root, { text: 'After the clear', now: new Date('2026-12-14T07:50:00Z') })
  r = foryou(root, { now: NOW })
  assert.deepEqual(r.updates.map((u) => u.id), [after.id])
  assert.equal(r.counts.updates, 1)
  assert.equal(r.counts.updates_unread, 1)
})

test('032 S2: put away, bring back and seen work on needs; put away does not mark a need seen', () => {
  const root = tempRoot()
  writeFileSync(join(root, 'campaign', 'owner-actions.md'), '- [ ] 2026-12-20 12:00 | 2026-12-09-delta-analyst | Do the thing. | | source: note\n')
  const id = 'action:2026-12-09-delta-analyst'
  let r = foryou(root, { now: NOW })
  let need = r.needs.find((n) => n.id === id)
  assert.ok(need)
  assert.equal(need.new, true)
  assert.equal(need.read, false)
  assert.equal(need.put_away, false)
  assert.equal(r.counts.needs, 1)
  assert.equal(r.counts.put_away, 0)

  const away = runOp(root, 'put_away', { id }, W)
  assert.equal(away.id, id)
  assert.equal(away.undo, 'bring_back_item')
  assert.equal(away.file, 'campaign/foryou.jsonl')
  r = foryou(root, { now: NOW })
  need = r.needs.find((n) => n.id === id)
  assert.equal(need.put_away, true)
  assert.equal(need.new, true, 'put away does not mark it seen')
  assert.equal(r.counts.needs, 0)
  assert.equal(r.counts.put_away, 1)

  const back = runOp(root, 'bring_back_item', { id }, W)
  assert.equal(back.id, id)
  assert.equal(back.undo, 'put_away')
  r = foryou(root, { now: NOW })
  assert.equal(r.needs.find((n) => n.id === id).put_away, false)
  assert.equal(r.counts.needs, 1)

  const seen = runOp(root, 'seen_foryou', { ids: [id] }, W)
  assert.deepEqual(seen.ids, [id])
  r = foryou(root, { now: NOW })
  assert.equal(r.needs.find((n) => n.id === id).new, false)
  assert.equal(r.needs.find((n) => n.id === id).read, true)
  assert.equal(readForyouLines(root).filter((e) => e.event === 'item/seen').length, 1)
})

test('032 S2: the op list has all Needs you ops as instant operations with their needs and undo', () => {
  const ops = Object.fromEntries(listOps().map((o) => [o.name, o]))
  for (const [name, needs, undo] of [
    ['put_away', ['id'], 'bring_back_item'],
    ['bring_back_item', ['id'], 'put_away'],
    ['dismiss_update', ['id'], undefined],
    ['clear_updates', [], undefined],
    ['seen_foryou', ['ids'], undefined],
    ['need_done', ['id'], 'need_undone'],
    ['need_undone', ['id'], 'need_done'],
    ['needs_read_all', ['ids'], 'needs_unread_all'],
    ['needs_unread_all', ['ids'], 'needs_read_all'],
  ]) {
    assert.ok(ops[name], name)
    assert.equal(ops[name].kind, 'instant', name)
    assert.deepEqual(ops[name].needs, needs, name)
    assert.equal(ops[name].undo, undo, name)
    assert.ok(ops[name].does && ops[name].label, name)
  }
})

test('032 S2: dry runs write nothing, and bad ids or text are refused before any write', () => {
  const root = tempRoot()
  const file = join(root, 'campaign', 'foryou.jsonl')
  const dryAway = runOp(root, 'put_away', { id: 'action:x' }, { ...W, dryRun: true })
  assert.equal(dryAway.dry_run, true)
  assert.equal(dryAway.wrote, false)
  assert.equal(existsSync(file), false)
  const dryTell = foryouTell(root, { text: 'A rehearsal', dryRun: true, now: NOW })
  assert.equal(dryTell.dry_run, true)
  assert.equal(existsSync(file), false)

  for (const bad of ['', '   ', 'x'.repeat(241), 'bad\nid', 'a<b', 'a>b', 'a\u0000b']) {
    assert.throws(() => runOp(root, 'put_away', { id: bad }, W), /id/, JSON.stringify(bad))
    assert.throws(() => runOp(root, 'dismiss_update', { id: bad }, W), /id/)
  }
  assert.throws(() => runOp(root, 'seen_foryou', { ids: [] }, W), /ids/)
  assert.throws(() => runOp(root, 'seen_foryou', { ids: 'a,b' }, W), /ids/)
  assert.throws(() => runOp(root, 'seen_foryou', { ids: Array.from({ length: 201 }, (_, i) => `id-${i}`) }, W), /200/)
  assert.throws(() => runOp(root, 'seen_foryou', { ids: ['ok', 'bad\n'] }, W), /id/)
  assert.throws(() => runOp(root, 'needs_read_all', { ids: [] }, W), /ids/)
  assert.throws(() => foryouTell(root, { text: '   ' }), /text/)
  assert.throws(() => foryouTell(root, { text: 'x'.repeat(501) }), /500/)
  assert.throws(() => foryouTell(root, { text: 'ok', app_id: '../../etc' }), /app_id/)
  assert.throws(() => foryouTell(root, { text: 'ok', place: 'Not A Place' }), /place/)
  assert.equal(existsSync(file), false, 'a refusal writes nothing')

  foryouTell(root, { text: 'Real update', now: NOW })
  const before = readFileSync(file, 'utf8')
  runOp(root, 'clear_updates', {}, { ...W, dryRun: true })
  runOp(root, 'seen_foryou', { ids: ['hax:2026-12-14T08:00:00Z:1', 'x'] }, { ...W, dryRun: true })
  runOp(root, 'need_done', { id: 'track:data', title: 'Agreed to the Data track', dryRun: true }, { ...W, dryRun: true })
  foryouTell(root, { text: 'Dry update', now: new Date('2026-12-14T09:00:00Z'), dryRun: true })
  assert.equal(readFileSync(file, 'utf8'), before)
})

test('032 S2: tell trims and one-lines text, and records by hax with the place and app', () => {
  const root = tempRoot()
  const r = foryouTell(root, { text: '  A note\nabout   two lines  ', app_id: '2026-12-08-acme-analyst', now: NOW })
  assert.equal(r.text, 'A note about two lines')
  assert.equal(r.by, 'hax')
  assert.equal(r.source, 'hax')
  assert.equal(r.file, 'campaign/foryou.jsonl')
  assert.equal(r.id, 'hax:2026-12-14T08:00:00Z:1')
  const lines = readForyouLines(root)
  assert.equal(lines.length, 1)
  assert.deepEqual(lines[0], {
    ts: '2026-12-14T08:00:00Z', event: 'update/added', id: 'hax:2026-12-14T08:00:00Z:1', source: 'hax',
    by: 'hax', text: 'A note about two lines', app_id: '2026-12-08-acme-analyst', go: { place: 'job', app_id: '2026-12-08-acme-analyst' },
  })
  const read = foryou(root, { now: NOW })
  assert.deepEqual(read.updates[0].go, { place: 'job', app_id: '2026-12-08-acme-analyst' })
})

test('032 S2: tell makes campaign/ before taking the lock on a folder that has none', () => {
  const root = mkdtempSync(join(tmpdir(), 'hj-foryou-empty-'))
  made.push(root)
  assert.equal(existsSync(join(root, 'campaign')), false)
  const r = foryouTell(root, { text: 'First update', now: NOW })
  assert.equal(r.wrote, true)
  assert.equal(r.id, 'hax:2026-12-14T08:00:00Z:1')
  assert.ok(existsSync(join(root, 'campaign', 'foryou.jsonl')))
})

test('032 S2: a day-only due date means the end of that day, so it is not urgent a day early', () => {
  assert.equal(isoDue('2026-12-15'), '2026-12-15T23:59:00Z')
  assert.equal(isoDue('2026-12-15T09:00:00Z'), '2026-12-15T09:00:00Z')
  assert.equal(isoDue(''), null)
  assert.equal(isoDue('not a date'), null)
})

test('032 S2: CLI foryou --json, foryou tell, and the Needs you ops through hj op', () => {
  const root = tempRoot()
  const home = tempHome()
  writeFileSync(join(root, 'campaign', 'owner-actions.md'), '- [ ] 2026-12-20 12:00 | 2026-12-09-delta-analyst | Do the thing. | | source: note\n')
  const env = { ...process.env, HJ_ROOT: root, HAXJOBS_HOME: home }
  delete env.HJ_DRY_RUN
  const cli = (...args) => spawnSync(process.execPath, [HJ, ...args], { cwd: root, encoding: 'utf8', env })

  const read = cli('foryou', '--json')
  assert.equal(read.status, 0, read.stderr)
  const parsed = JSON.parse(read.stdout)
  assertShape(parsed)
  assert.ok(parsed.needs.some((n) => n.id === 'action:2026-12-09-delta-analyst'))

  const plain = cli('foryou')
  assert.equal(plain.status, 0, plain.stderr)
  assert.match(plain.stdout, /Needs you, /)
  assert.match(plain.stdout, /Do the thing/)

  const help = cli('foryou', '--help')
  assert.equal(help.status, 0)
  assert.match(help.stdout, /^usage:/)
  assert.match(help.stdout, /hj foryou/)

  const told = cli('foryou', 'tell', '--text', 'A line from Hax', '--app', '2026-12-08-acme-analyst', '--place', 'job', '--json')
  assert.equal(told.status, 0, told.stderr)
  const tellOut = JSON.parse(told.stdout)
  assert.equal(tellOut.file, 'campaign/foryou.jsonl')
  assert.match(tellOut.id, /^hax:\d{4}-\d{2}-\d{2}T\d\d:\d\d:\d\dZ:1$/)
  const dry = cli('foryou', 'tell', '--text', 'Not written', '--dry-run', '--json')
  assert.equal(dry.status, 0, dry.stderr)
  assert.equal(JSON.parse(dry.stdout).dry_run, true)
  const lineCount = () => readForyouLines(root).filter((e) => e.event === 'update/added').length
  assert.equal(lineCount(), 1)
  const badTell = cli('foryou', 'tell', '--text', '   ')
  assert.notEqual(badTell.status, 0)
  assert.match(badTell.stderr, /text/)

  const opList = JSON.parse(cli('op', 'list', '--json').stdout).ops.map((o) => o.name)
  for (const name of ['put_away', 'bring_back_item', 'dismiss_update', 'clear_updates', 'seen_foryou', 'need_done', 'need_undone', 'needs_read_all', 'needs_unread_all']) assert.ok(opList.includes(name), name)

  const away = JSON.parse(cli('op', 'run', 'put_away', '--id', 'action:2026-12-09-delta-analyst', '--by', 'owner', '--model', 'haxjobs-app', '--client', 'HaxJobs app', '--json').stdout)
  assert.equal(away.wrote, true)
  assert.equal(away.undo, 'bring_back_item')
  assert.equal(away.file, 'campaign/foryou.jsonl')
  const back = JSON.parse(cli('op', 'run', 'bring_back_item', '--id', 'action:2026-12-09-delta-analyst', '--by', 'owner', '--model', 'haxjobs-app', '--client', 'HaxJobs app', '--json').stdout)
  assert.equal(back.wrote, true)
  const seen = JSON.parse(cli('op', 'run', 'seen_foryou', '--ids', 'action:2026-12-09-delta-analyst,update:x', '--by', 'owner', '--model', 'haxjobs-app', '--client', 'HaxJobs app', '--json').stdout)
  assert.deepEqual(seen.ids, ['action:2026-12-09-delta-analyst', 'update:x'])
  assert.equal(readForyouLines(root).filter((e) => e.event === 'item/seen').length, 2)
  const seenJson = JSON.parse(cli('op', 'run', 'seen_foryou', '--ids-json', '["one","two"]', '--by', 'owner', '--model', 'haxjobs-app', '--client', 'HaxJobs app', '--json').stdout)
  assert.deepEqual(seenJson.ids, ['one', 'two'])
  const dismissed = JSON.parse(cli('op', 'run', 'dismiss_update', '--id', tellOut.id, '--by', 'owner', '--model', 'haxjobs-app', '--client', 'HaxJobs app', '--json').stdout)
  assert.equal(dismissed.id, tellOut.id)
  const cleared = JSON.parse(cli('op', 'run', 'clear_updates', '--by', 'owner', '--model', 'haxjobs-app', '--client', 'HaxJobs app', '--json').stdout)
  assert.equal(cleared.wrote, true)
  const done = JSON.parse(cli('op', 'run', 'need_done', '--id', 'track:data', '--title', 'Agreed to the Data track', '--source', 'track', '--go-json', '{"place":"team"}', '--by', 'owner', '--model', 'haxjobs-app', '--client', 'HaxJobs app', '--json').stdout)
  assert.equal(done.title, 'Agreed to the Data track')
  assert.equal(done.undo, 'need_undone')
})

test('032 S2: MCP foryou_tell adds a note through the source registry, honours dry_run, and refuses empty text', async () => {
  const root = tempRoot()
  const home = tempHome()
  const p = spawn(process.execPath, [MCP], { cwd: root, env: { ...process.env, HJ_ROOT: root, HAXJOBS_HOME: home }, stdio: ['pipe', 'pipe', 'pipe'] })
  const waiting = new Map()
  createInterface({ input: p.stdout }).on('line', (l) => {
    let m
    try { m = JSON.parse(l) } catch { return }
    const w = waiting.get(m.id)
    if (w) { waiting.delete(m.id); w(m) }
  })
  let next = 1
  const send = (method, params) => new Promise((res) => {
    const id = next++
    waiting.set(id, res)
    p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n')
  })
  try {
    await send('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '0' } })
    const tools = await send('tools/list', {})
    const tool = tools.result.tools.find((t) => t.name === 'foryou_tell')
    assert.ok(tool)
    assert.deepEqual(tool.inputSchema.required, ['text'])
    assert.ok(tool.inputSchema.properties.text && tool.inputSchema.properties.app_id && tool.inputSchema.properties.place && tool.inputSchema.properties.dry_run)
    const dry = await send('tools/call', { name: 'foryou_tell', arguments: { text: 'A dry run', dry_run: true } })
    assert.equal(dry.result.isError, false, dry.result.content[0].text)
    assert.equal(JSON.parse(dry.result.content[0].text).dry_run, true)
    assert.equal(existsSync(join(root, 'campaign', 'foryou.jsonl')), false)
    const ok = await send('tools/call', { name: 'foryou_tell', arguments: { text: 'Saw a new role', app_id: '2026-12-08-acme-analyst' } })
    assert.equal(ok.result.isError, false, ok.result.content[0].text)
    const out = JSON.parse(ok.result.content[0].text)
    assert.equal(out.file, 'campaign/foryou.jsonl')
    assert.equal(out.by, 'hax')
    assert.equal(out.source, 'hax')
    const lines = readForyouLines(root)
    assert.equal(lines.length, 1)
    assert.equal(lines[0].event, 'update/added')
    assert.equal(lines[0].source, 'hax')
    assert.equal(lines[0].text, 'Saw a new role')
    assert.equal(lines[0].app_id, '2026-12-08-acme-analyst')
    assert.deepEqual(lines[0].go, { place: 'job', app_id: '2026-12-08-acme-analyst' })
    const bad = await send('tools/call', { name: 'foryou_tell', arguments: { text: '   ' } })
    assert.equal(bad.result.isError, true)
    assert.match(bad.result.content[0].text, /text/)
  } finally {
    p.kill()
  }
})

test('033 S2: the v3 Needs you ops and their reverses keep every put away, read, dismiss and clear undoable', () => {
  const root = tempRoot()
  writeFileSync(join(root, 'campaign', 'owner-actions.md'), '- [ ] 2026-12-20 12:00 | 2026-12-09-delta-analyst | Do the thing. | | source: note\n')
  const needId = 'action:2026-12-09-delta-analyst'
  foryouTell(root, { text: 'First update', now: new Date('2026-12-14T07:30:00Z') })
  foryouTell(root, { text: 'Second update', now: new Date('2026-12-14T07:40:00Z') })
  const ops = Object.fromEntries(listOps().map((o) => [o.name, o]))
  for (const [name, needs, undo] of [
    ['need_put_away', ['id'], 'need_bring_back'],
    ['need_bring_back', ['id'], 'need_put_away'],
    ['update_read', ['id'], 'update_unread'],
    ['update_unread', ['id'], 'update_read'],
    ['update_dismiss', ['id'], 'update_restore'],
    ['update_restore', ['id'], 'update_dismiss'],
    ['updates_clear', [], 'updates_restore'],
    ['updates_restore', [], 'updates_clear'],
  ]) {
    assert.ok(ops[name], name)
    assert.equal(ops[name].kind, 'instant', name)
    assert.deepEqual(ops[name].needs, needs, name)
    assert.equal(ops[name].undo, undo, name)
  }
  let r = foryou(root, { now: NOW })
  assert.equal(r.counts.needs, 1)
  assert.equal(runOp(root, 'need_put_away', { id: needId }, W).undo, 'need_bring_back')
  r = foryou(root, { now: NOW })
  assert.equal(r.needs.find((n) => n.id === needId).put_away, true)
  assert.equal(r.counts.put_away, 1)
  assert.equal(runOp(root, 'need_bring_back', { id: needId }, W).undo, 'need_put_away')
  r = foryou(root, { now: NOW })
  assert.equal(r.needs.find((n) => n.id === needId).put_away, false)
  assert.equal(r.counts.needs, 1)

  const first = r.updates.find((u) => u.say === 'First update')
  const second = r.updates.find((u) => u.say === 'Second update')
  assert.equal(first.read, false)
  runOp(root, 'update_read', { id: first.id }, W)
  r = foryou(root, { now: NOW })
  assert.equal(r.updates.find((u) => u.id === first.id).read, true)
  assert.equal(r.counts.updates_unread, 1)
  runOp(root, 'update_unread', { id: first.id }, W)
  r = foryou(root, { now: NOW })
  assert.equal(r.updates.find((u) => u.id === first.id).read, false)
  assert.equal(r.counts.updates_unread, 2)

  runOp(root, 'update_dismiss', { id: second.id }, W)
  r = foryou(root, { now: NOW })
  assert.deepEqual(r.updates.map((u) => u.id), [first.id])
  assert.equal(r.counts.updates, 1)
  runOp(root, 'update_restore', { id: second.id }, W)
  r = foryou(root, { now: NOW })
  assert.deepEqual(r.updates.map((u) => u.id).sort(), [first.id, second.id].sort())

  const cleared = runOp(root, 'updates_clear', {}, { ...W, now: new Date('2026-12-14T07:45:00Z') })
  assert.equal(cleared.file, 'campaign/foryou.jsonl')
  r = foryou(root, { now: NOW })
  assert.equal(r.counts.updates, 0)
  runOp(root, 'updates_restore', {}, W)
  r = foryou(root, { now: NOW })
  assert.equal(r.counts.updates, 2, 'the clear is undone and both updates show again')

  assert.throws(() => runOp(root, 'update_read', { id: 'bad\nid' }, W), /id/)
  assert.throws(() => runOp(root, 'need_put_away', { id: '' }, W), /id/)
})

test('033 S5: a proposed track is a yes/no need in Needs you, with Agree and Not now carrying the track ops', () => {
  const root = tempRoot()
  writePerson(root)
  writeFileSync(join(root, 'campaign', 'tracks.json'), JSON.stringify({ schema: 'hax.tracks/1', proposals: [
    { id: 'ai-operations', name: 'AI operations', aim: 'Next', branches: ['AI operations', 'Agent operations'], why: 'Hax proposed it.', proposed_on: '2026-12-14', state: 'proposed' },
    { id: 'support', name: 'Technical support', aim: 'Paying the way', branches: ['IT support'], proposed_on: '2026-12-14', state: 'declined' },
  ] }, null, 2))
  let r = foryou(root, { now: NOW })
  const need = r.needs.find((n) => n.id === 'track:ai-operations')
  assert.ok(need, 'the proposed track is a need')
  assert.equal(need.source, 'track')
  assert.equal(need.kind, 'yes')
  assert.equal(need.kind_label, 'Approve')
  assert.equal(need.title, 'Agree to the AI operations track?')
  assert.match(need.say, /start only when you say yes/)
  assert.match(need.say, /AI operations, Agent operations/)
  assert.deepEqual(need.answers.map((a) => [a.label, a.op?.name, a.op?.id]), [['Agree', 'track_agree', 'ai-operations'], ['Not now', 'track_decline', 'ai-operations']])
  assert.deepEqual(need.go, { place: 'team' })
  assert.equal(need.at, '2026-12-14T00:00:00Z')
  assert.equal(r.needs.some((n) => n.id === 'track:support'), false, 'a declined proposal is not a need')
  runOp(root, 'track_decline', { id: 'ai-operations' }, W)
  assert.equal(foryou(root, { now: NOW }).needs.some((n) => n.id === 'track:ai-operations'), false)
  runOp(root, 'track_reopen', { id: 'ai-operations' }, W)
  assert.equal(foryou(root, { now: NOW }).needs.some((n) => n.id === 'track:ai-operations'), true)
  runOp(root, 'need_put_away', { id: 'track:ai-operations' }, W)
  assert.equal(foryou(root, { now: NOW }).needs.find((n) => n.id === 'track:ai-operations').put_away, true)
  runOp(root, 'need_bring_back', { id: 'track:ai-operations' }, W)
  assert.equal(foryou(root, { now: NOW }).needs.find((n) => n.id === 'track:ai-operations').put_away, false)
})

test('033 owner day: an owner action carries its whole text as full, and Tomorrow says which errand it means', () => {
  const root = mkdtempSync(join(tmpdir(), 'hj-foryou-full-'))
  made.push(root)
  writePerson(root)
  mkdirSync(join(root, 'campaign'), { recursive: true })
  writeFileSync(join(root, 'campaign', 'owner-actions.md'), '- [ ] 2026-12-29 18:00 | 2026-11-23-acme-cleaner | Acme asks you to do a Right to Work check in the app. It is the step before onboarding, so it may mean an offer; the mail names no role, and the only Acme interview you had is this one, so the role is a guess.\n')
  const need = foryou(root, { now: new Date('2026-12-16T09:00:00Z') }).needs.find((n) => /Right to Work/.test(n.title))
  assert.ok(need, 'the errand is a need')
  assert.match(need.full, /so the role is a guess\.$/)
  assert.doesNotMatch(need.full, /\.\.\.$/)
  const tomorrow = need.answers.find((a) => a.label === 'Tomorrow')
  assert.match(tomorrow.reply, /^I'll do it tomorrow: Acme asks you/)
})

test('033 owner day: a past interview to attend asks how it went, not overdue, and titles cut at a natural break', () => {
  const root = mkdtempSync(join(tmpdir(), 'hj-foryou-past-'))
  made.push(root)
  writePerson(root)
  mkdirSync(join(root, 'campaign'), { recursive: true })
  writeFileSync(join(root, 'campaign', 'owner-actions.md'), '- [ ] 2026-12-07 12:00 | 2026-11-23-acme-cleaner | Attend the Acme interview with Ada Lane, Account Manager, for Evening Cleaning Operative VA2895 (near Oxford Circus), Monday 7 Dec 12:00. Bring your passport.\n')
  const need = foryou(root, { now: new Date('2026-12-16T09:00:00Z') }).needs.find((n) => /Acme/.test(n.title))
  assert.equal(need.title, 'How did the Acme interview with Ada Lane, Account Manager go?')
  assert.equal(need.urgent, false)
  assert.equal(need.when, 'Was 7 Dec')
  assert.deepEqual(need.answers.map((a) => a.label), ['It went ahead', "It didn't happen"])
})

test('033 sources: watch looks, finished checks, pending checks, track and way-in needs all pass the contract', () => {
  const root = tempRoot()
  // The watch and checks state: one look found two jobs, one waits for the go-ahead, one finished with a verdict.
  mkdirSync(join(root, 'campaign', 'watch'), { recursive: true })
  writeFileSync(join(root, 'campaign', 'watch', 'checks.json'), JSON.stringify({
    schema: 'hax.watch-checks/1',
    looks: [{
      id: 'look-1', day: '2026-12-14', at: '2026-12-14T07:00:00Z', run: 'watch', mode: 'ask', limit: 3, found: 2,
      items: [
        { app_id: '2026-12-14-acme-analyst', company: 'Acme', role: 'Analyst', url: 'https://x.test/a', state: 'waiting_ask', decision: 'ask', found_on: '2026-12-14', agent: 'hax', note: '' },
        { app_id: '2026-12-14-beta-analyst', company: 'Beta', role: 'Analyst', url: 'https://x.test/b', state: 'checked', decision: 'check', verdict: 'APPLY', outcome: 'worth applying', reason: 'Fits the rules.', found_on: '2026-12-14', ended_at: '2026-12-14T07:30:00Z', agent: 'hax', note: '' },
      ],
    }],
  }, null, 2))
  // A track waiting for a yes.
  writeFileSync(join(root, 'campaign', 'tracks.json'), JSON.stringify({ schema: 'hax.tracks/1', proposals: [
    { id: 'data', name: 'Data', aim: 'Goal', branches: ['Data analyst'], why: 'Fits you.', proposed_on: '2026-12-13', state: 'proposed' },
  ] }))
  // A sent career job with an overdue way-in step the owner must take.
  const app = '2026-12-01-acme-data-engineer'
  writeFileSync(join(root, 'campaign', 'timeline.jsonl'), [
    { ts: '2026-12-01T10:00:00Z', event: 'role/scored', app_id: app, campaign_id: 'c1', model_revision: 1, by: 'agent', model: 'test', company: 'Acme', role: 'Data Engineer', url: `https://x.test/${app}`, first_seen_at: '2026-12-01', verdict: 'APPLY', score: 80, class: 'career' },
    { ts: '2026-12-01T11:00:00Z', event: 'application/submitted', app_id: app, campaign_id: 'c1', model_revision: 1, by: 'agent', model: 'test', submitted_at: '2026-12-01', treatment: 'T1', source: 'x.test', first_seen_at: '2026-12-01' },
  ].map((l) => JSON.stringify(l)).join('\n') + '\n')
  mkdirSync(join(root, 'campaign', 'network', 'way-in'), { recursive: true })
  writeFileSync(join(root, 'campaign', 'network', 'way-in', `${app}.json`), JSON.stringify({
    schema: 'hax.wayin/1', app_id: app, company: 'Acme', role: 'Data Engineer', state: 'open', opened_on: '2026-12-01',
    plan: { first_contact: null, channel: 'email', why: 'The manager takes email.', next: { action: 'Email the manager', due: '2026-12-10', actor: 'owner', owner: true } },
    people: [], history: [{ on: '2026-12-01', at: '2026-12-01T12:00:00Z', by: 'agent', what: 'opened' }],
  }, null, 2))
  const r = foryou(root, { now: NOW })
  assertShape(r)
  const byId = new Map(r.items.map((i) => [i.id, i]))
  assert.deepEqual(r.needs.filter((n) => n.aside).map((n) => [n.id, n.aside]), [])
  const pending = byId.get('checks:pending')
  assert.ok(pending)
  assert.equal(pending.source, 'checks')
  assert.equal(pending.needs_you, true)
  assert.equal(pending.title, '1 new job to check')
  assert.deepEqual(pending.go, { place: 'jobs', tab: 'new' })
  const look = byId.get('watch:look-1')
  assert.ok(look)
  assert.equal(look.source, 'watch')
  assert.equal(look.needs_you, false)
  assert.equal(look.title, 'The watch found 2 new jobs')
  assert.deepEqual(look.go, { place: 'jobs', tab: 'new' })
  assert.equal(look.read, true, 'old history is read on the first day')
  const checked = byId.get('checks:2026-12-14-beta-analyst')
  assert.ok(checked)
  assert.equal(checked.source, 'checks')
  assert.equal(checked.needs_you, false)
  assert.equal(checked.title, 'Checked Beta, Analyst: worth applying')
  assert.deepEqual(checked.go, { place: 'job', app_id: '2026-12-14-beta-analyst' })
  const track = byId.get('track:data')
  assert.equal(track.source, 'track')
  assert.equal(track.needs_you, true)
  assert.deepEqual(track.go, { place: 'team' })
  const way = [...r.items].find((i) => i.source === 'wayin')
  assert.ok(way, 'the overdue way-in step is a need')
  assert.equal(way.needs_you, true)
  assert.equal(way.title, 'Email the manager')
  assert.deepEqual(way.go, { place: 'job', app_id: app })
  for (const item of r.items) {
    validateForyouItem(item)
    assert.ok(item.id.startsWith(`${item.source}:`), item.id)
  }
})

test('033 all: recent timeline activity in words, leading to its job or person; old and noisy events left out', () => {
  const root = tempRoot()
  const job = '2026-12-10-acme-analyst'
  const job2 = '2026-12-11-beta-analyst'
  const person = '2026-12-01-acme-jane-doe'
  const ev = (e) => JSON.stringify({ campaign_id: 'c1', model_revision: 1, by: 'agent', model: 'test', ...e })
  writeFileSync(join(root, 'campaign', 'timeline.jsonl'), [
    ev({ ts: '2026-10-01T09:00:00Z', event: 'response/received', app_id: job, kind: 'rejection', received_at: '2026-10-01' }),
    ev({ ts: '2026-12-10T09:00:00Z', event: 'role/scored', app_id: job, company: 'Acme', role: 'Analyst', url: 'https://x.test/a', first_seen_at: '2026-12-10', verdict: 'APPLY', score: 80 }),
    ev({ ts: '2026-12-10T12:00:00Z', event: 'application/submitted', app_id: job, submitted_at: '2026-12-10', treatment: 'T1', source: 'x.test', first_seen_at: '2026-12-10' }),
    ev({ ts: '2026-12-11T09:00:00Z', event: 'role/scored', app_id: job2, company: 'Beta', role: 'Analyst', url: 'https://x.test/b', first_seen_at: '2026-12-11', verdict: 'APPLY', score: 70 }),
    ev({ ts: '2026-12-11T12:00:00Z', event: 'application/submitted', app_id: job2, submitted_at: '2026-12-11', treatment: 'T1', source: 'x.test', first_seen_at: '2026-12-11' }),
    ev({ ts: '2026-12-12T09:00:00Z', event: 'response/received', app_id: job, kind: 'interview', received_at: '2026-12-12' }),
    ev({ ts: '2026-12-12T09:05:00Z', event: 'interview/scheduled', app_id: job, stage: 'hiring_manager', date: '2026-12-18T14:00:00Z', interviewer_role: 'manager' }),
    ev({ ts: '2026-12-12T10:00:00Z', event: 'response/received', app_id: job2, kind: 'rejection', received_at: '2026-12-12' }),
    ev({ ts: '2026-12-12T11:00:00Z', event: 'outcome/recorded', app_id: job2, outcome: 'rejection', reason: 'Filled internally' }),
    ev({ ts: '2026-12-12T12:00:00Z', event: 'contact/connected', app_id: person, contact_id: person, connected_at: '2026-12-12' }),
    ev({ ts: '2026-12-13T09:00:00Z', event: 'referral/received', app_id: job, contact_id: person, company: 'Acme', role: 'Analyst', received_at: '2026-12-13' }),
    ev({ ts: '2026-12-13T10:00:00Z', event: 'lead/received', app_id: '2026-12-13-gamma-analyst', company: 'Gamma', role: 'Analyst', received_at: '2026-12-13' }),
    // Noisy bookkeeping and the person's own actions stay out.
    ev({ ts: '2026-12-13T11:00:00Z', event: 'hold/set', app_id: job, reason: 'not now' }),
    ev({ ts: '2026-12-13T12:00:00Z', event: 'outreach/sent', app_id: job, channel: 'linkedin', recipient_role: 'manager', referenced_project: 'none', message_id: 'm1' }),
    ev({ ts: '2026-12-13T13:00:00Z', event: 'role/saved', app_id: job, reason: 'later', kind: 'apply_later' }),
    ev({ ts: '2026-12-13T14:00:00Z', event: 'timeline/corrected', app_id: job, corrects_ts: '2026-12-12T09:00:00Z', corrects_event: 'response/received', reason: 'no change', set: { kind: 'interview' } }),
  ].join('\n') + '\n')
  const r = foryou(root, { now: NOW })
  assertShape(r)
  const activity = r.items.filter((i) => i.needs_you === false && i.source !== 'hax' && i.source !== 'wayin')
  for (const item of activity) assert.equal(item.read, true, 'history is read on the first day')
  const find = (re) => activity.find((i) => re.test(i.title))
  assert.ok(find(/^Applied to Acme, Analyst$/))
  assert.ok(find(/^Interview invitation from Acme$/))
  assert.ok(find(/^Interview scheduled with Acme$/))
  assert.ok(find(/^Rejection from Beta$/))
  assert.ok(find(/^Beta said no$/))
  assert.ok(find(/^Connected with /))
  assert.ok(find(/^Referral from /))
  assert.ok(find(/^A lead came in: Gamma, Analyst$/))
  assert.equal(activity.some((i) => /10-01|role\/scored|hold|later|saved/i.test(i.title)), false)
  assert.equal(activity.some((i) => i.id.includes('2026-10-01')), false, 'older than 30 days stays out')
  const connected = activity.find((i) => /^Connected with /.test(i.title))
  assert.deepEqual(connected.go, { place: 'people', person_id: person })
  const lead = activity.find((i) => /^A lead came in/.test(i.title))
  assert.deepEqual(lead.go, { place: 'job', app_id: '2026-12-13-gamma-analyst' })
  const reply = activity.find((i) => /^Interview invitation from Acme$/.test(i.title))
  assert.equal(reply.source, 'reply')
  assert.deepEqual(reply.go, { place: 'job', app_id: job })
  assert.equal(activity.filter((i) => i.source === 'reply').length, 3, 'interview invitation, rejection and scheduled interview')
})

test('033 notifications: timeline activity can be dismissed and cleared, and both have Undo', () => {
  const root = tempRoot()
  const job = '2026-12-10-acme-analyst'
  const ev = (e) => JSON.stringify({ campaign_id: 'c1', model_revision: 1, by: 'agent', model: 'test', ...e })
  writeFileSync(join(root, 'campaign', 'timeline.jsonl'), [
    ev({ ts: '2026-12-10T09:00:00Z', event: 'role/scored', app_id: job, company: 'Acme', role: 'Analyst', url: 'https://x.test/a', first_seen_at: '2026-12-10', verdict: 'APPLY', score: 80 }),
    ev({ ts: '2026-12-10T12:00:00Z', event: 'application/submitted', app_id: job, submitted_at: '2026-12-10', treatment: 'T1', source: 'x.test', first_seen_at: '2026-12-10' }),
  ].join('\n') + '\n')
  let r = foryou(root, { now: NOW })
  const item = r.items.find((i) => i.needs_you === false && /^Applied to Acme, Analyst$/.test(i.title))
  assert.ok(item, 'the activity item is a notification')
  const dismissed = runOp(root, 'update_dismiss', { id: item.id }, W)
  assert.equal(dismissed.undo, 'update_restore')
  r = foryou(root, { now: NOW })
  assert.equal(r.items.some((i) => i.id === item.id), false, 'dismissed activity leaves the feed')
  runOp(root, 'update_restore', { id: item.id }, W)
  r = foryou(root, { now: NOW })
  assert.ok(r.items.some((i) => i.id === item.id), 'restore brings it back')
  const cleared = runOp(root, 'updates_clear', {}, W)
  assert.equal(cleared.undo, 'updates_restore')
  r = foryou(root, { now: NOW })
  assert.equal(r.items.some((i) => i.id === item.id), false, 'clear hides activity up to now too')
  runOp(root, 'updates_restore', {}, W)
  r = foryou(root, { now: NOW })
  assert.ok(r.items.some((i) => i.id === item.id), 'undoing the clear brings it back')
})

test('033 done: a finished need stays on All as Done through need_done and comes back through need_undone', () => {
  const root = tempRoot()
  writeFileSync(join(root, 'campaign', 'tracks.json'), JSON.stringify({ schema: 'hax.tracks/1', proposals: [
    { id: 'data', name: 'Data', aim: 'Goal', branches: ['Data analyst'], why: 'Fits you.', proposed_on: '2026-12-14', state: 'proposed' },
  ] }))
  let r = foryou(root, { now: NOW })
  assert.ok(r.needs.some((n) => n.id === 'track:data'))
  const done = runOp(root, 'need_done', { id: 'track:data', title: 'Agreed to the Data track', source: 'track', go: { place: 'team' } }, W)
  assert.equal(done.undo, 'need_undone')
  assert.equal(done.title, 'Agreed to the Data track')
  r = foryou(root, { now: NOW })
  assert.equal(r.needs.some((n) => n.id === 'track:data'), false, 'a done need leaves Needs you')
  const item = r.items.find((i) => i.id === 'track:data')
  assert.ok(item)
  assert.equal(item.title, 'Done: Agreed to the Data track')
  assert.equal(item.finished, true)
  assert.equal(item.needs_you, false)
  assert.equal(item.source, 'track')
  assert.equal(item.read, true)
  assert.deepEqual(item.go, { place: 'team' })
  assert.equal(r.counts.done, 1)
  const undo = runOp(root, 'need_undone', { id: 'track:data' }, W)
  assert.equal(undo.undo, 'need_done')
  r = foryou(root, { now: NOW })
  assert.ok(r.needs.some((n) => n.id === 'track:data'), 'undo brings the need back')
  assert.equal(r.items.some((i) => i.id === 'track:data' && i.finished), false)
})

test('033 read and unread: a new need and note start unread, tapping marks read, mark all read and its undo work', () => {
  const root = tempRoot()
  writeFileSync(join(root, 'campaign', 'owner-actions.md'), '- [ ] 2026-12-20 12:00 | 2026-12-09-delta-analyst | Do the thing. | | source: note\n')
  foryouTell(root, { text: 'A new note', now: NOW })
  let r = foryou(root, { now: NOW })
  assertShape(r)
  const need = r.needs.find((n) => n.id === 'action:2026-12-09-delta-analyst')
  const note = r.updates.find((u) => u.text === 'A new note')
  assert.equal(need.read, false)
  assert.equal(note.read, false)
  assert.equal(r.counts.unread, 2)
  assert.equal(r.counts.updates_unread, 1)

  runOp(root, 'update_read', { id: need.id }, W)
  r = foryou(root, { now: NOW })
  assert.equal(r.needs.find((n) => n.id === need.id).read, true)
  assert.equal(r.needs.find((n) => n.id === need.id).new, false)
  assert.equal(r.counts.unread, 1)
  runOp(root, 'update_unread', { id: need.id }, W)
  r = foryou(root, { now: NOW })
  assert.equal(r.needs.find((n) => n.id === need.id).read, false)

  const ids = [need.id, note.id]
  const all = runOp(root, 'needs_read_all', { ids }, W)
  assert.equal(all.undo, 'needs_unread_all')
  r = foryou(root, { now: NOW })
  assert.equal(r.counts.unread, 0)
  assert.equal(r.counts.updates_unread, 0)
  assert.equal(r.items.every((i) => i.read === true), true)
  runOp(root, 'needs_unread_all', { ids }, W)
  r = foryou(root, { now: NOW })
  assert.equal(r.counts.unread, 2)
  assert.equal(r.counts.updates_unread, 1)

  // Old history after the board's first line can be unread; history from before it stays read.
  const root2 = tempRoot()
  const id2 = '2026-12-10-acme-analyst'
  writeFileSync(join(root2, 'campaign', 'timeline.jsonl'), [
    { ts: '2026-12-13T09:00:00Z', event: 'response/received', app_id: id2, campaign_id: 'c1', model_revision: 1, by: 'agent', model: 'test', kind: 'rejection', received_at: '2026-12-13' },
  ].map((l) => JSON.stringify(l)).join('\n') + '\n')
  foryouTell(root2, { text: 'Board started', now: new Date('2026-12-13T08:00:00Z') })
  const r2 = foryou(root2, { now: NOW })
  const old = r2.items.find((i) => i.id.startsWith('reply:'))
  assert.equal(old.read, false, 'an event after the board started is unread')
  runOp(root2, 'update_read', { id: old.id }, { ...W, now: NOW })
  assert.equal(foryou(root2, { now: NOW }).items.find((i) => i.id === old.id).read, true)
})

test('047 item 17: a role card shows the line Hax left about that role, else the stand-in', async () => {
  const { mkdtempSync, mkdirSync, writeFileSync } = await import('node:fs')
  const { tmpdir } = await import('node:os')
  const { join } = await import('node:path')
  const { haxLines } = await import('../lib/today.mjs')
  const root = mkdtempSync(join(tmpdir(), 'hj-haxline-'))
  mkdirSync(join(root, 'campaign'), { recursive: true })
  const now = new Date('2026-12-22T10:00:00Z')
  const line = (ts, text, app_id, by = 'hax') => JSON.stringify({ ts, event: 'update/added', id: `hax:${ts}:1`, source: 'hax', by, text, app_id })
  writeFileSync(join(root, 'campaign', 'foryou.jsonl'), [
    line('2026-12-20T09:00:00Z', 'Older line.', '2026-12-19-acme-analyst'),
    line('2026-12-21T09:00:00Z', 'Pay meets your floor; the shift pattern fits.', '2026-12-19-acme-analyst'),
    line('2026-12-01T09:00:00Z', 'Too old to show.', '2026-11-30-old-role'),
    line('2026-12-21T09:00:00Z', 'Not from Hax.', '2026-12-19-other-role', 'owner'),
  ].join('\n') + '\n')
  const said = haxLines(root, now)
  assert.equal(said.get('2026-12-19-acme-analyst'), 'Pay meets your floor; the shift pattern fits.')
  assert.equal(said.has('2026-11-30-old-role'), false)
  assert.equal(said.has('2026-12-19-other-role'), false)
})

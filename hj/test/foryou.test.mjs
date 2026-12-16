// Plan 032 S2: For you, the read and the five instant ops, Hax's update, the CLI and the MCP tool.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawn, spawnSync } from 'node:child_process'
import { createInterface } from 'node:readline'
import { writePerson } from './helpers.mjs'
import { foryou, foryouTell, asForyouText, readForyouLines, isoDue } from '../lib/foryou.mjs'
import { listOps, runOp } from '../lib/ops.mjs'

const HJ = join(import.meta.dirname, '..', 'bin', 'hj.mjs')
const MCP = join(import.meta.dirname, '..', 'bin', 'hj-mcp.mjs')
const NOW = new Date('2026-12-14T08:00:00Z')
const W = { by: 'owner', model: 'haxjobs-app', now: NOW }
const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })

const NEED_KEYS = ['id', 'kind', 'kind_label', 'urgent', 'urgent_why', 'title', 'work', 'app_id', 'say', 'full', 'more', 'meanwhile', 'due', 'when', 'group', 'answers', 'reply_hint', 'new', 'put_away', 'go'].sort()
const UPDATE_KEYS = ['id', 'at', 'when', 'by', 'text', 'go', 'read'].sort()
const COUNT_KEYS = ['needs', 'urgent', 'put_away', 'updates', 'updates_unread'].sort()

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
  assert.deepEqual(Object.keys(r).sort(), ['at', 'counts', 'needs', 'updates'])
  assert.equal(typeof r.at, 'string')
  assert.ok(Array.isArray(r.needs) && Array.isArray(r.updates))
  assert.deepEqual(Object.keys(r.counts).sort(), COUNT_KEYS)
  for (const n of r.needs) {
    assert.deepEqual(Object.keys(n).sort(), NEED_KEYS)
    assert.ok(['yes', 'question', 'errand'].includes(n.kind))
    assert.equal(n.kind_label, { yes: 'Approve', question: 'Answer', errand: 'Your task' }[n.kind])
    assert.equal(typeof n.urgent, 'boolean')
    assert.ok(n.urgent_why === null || typeof n.urgent_why === 'string')
    assert.equal(typeof n.title, 'string')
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
    assert.equal(typeof n.put_away, 'boolean')
    assert.ok(n.go === null || typeof n.go === 'object')
  }
  for (const u of r.updates) {
    assert.deepEqual(Object.keys(u).sort(), UPDATE_KEYS)
    assert.equal(typeof u.id, 'string')
    assert.equal(typeof u.at, 'string')
    assert.match(u.when, /^\d\d:\d\d$/)
    assert.equal(typeof u.by, 'string')
    assert.equal(typeof u.text, 'string')
    assert.ok(u.go === null || typeof u.go === 'object')
    assert.equal(typeof u.read, 'boolean')
  }
}

test('032 S2: an empty campaign has the exact For you shape and zero counts', () => {
  const root = tempRoot()
  const r = foryou(root, { now: NOW })
  assertShape(r)
  assert.equal(r.at, '2026-12-14T08:00:00Z')
  assert.deepEqual(r.needs, [])
  assert.deepEqual(r.updates, [])
  assert.deepEqual(r.counts, { needs: 0, urgent: 0, put_away: 0, updates: 0, updates_unread: 0 })
  assert.match(asForyouText(r), /For you, 2026-12-14T08:00:00Z/)
})

test('032 S2: the read gathers owner actions, agency calls, profile checks and mail reconnects in the contract shape', () => {
  const root = tempRoot()
  const home = tempHome()
  // A dated owner action for a role, one this week, and one far off.
  writeFileSync(join(root, 'campaign', 'owner-actions.md'), [
    '- [ ] 2026-12-14 18:00 | 2026-12-08-acme-analyst | Right-to-work check. Send the share code from the app. | https://x.test | source: email',
    '- [ ] 2026-12-18 12:00 | 2026-12-09-beta-analyst | Post your proof of address. | | source: note',
    '- [ ] 2027-01-15 12:00 | 2026-12-09-gamma-analyst | Read the handbook. | | source: note',
    '',
  ].join('\n'))
  // An agency branch registered with no call recorded: due this week.
  mkdirSync(join(root, 'campaign', 'network'), { recursive: true })
  writeFileSync(join(root, 'campaign', 'network', 'agencies.json'), JSON.stringify({
    schema: 'hax.agencies/1',
    branches: [{
      id: 'blue-arrow-lewisham', agency: 'Blue Arrow', branch: 'Lewisham', desks: ['cleaning'],
      phone: '020 8852 7494', email: null, checked_at: '2026-12-01', checked_url: null,
      registration: { status: 'registered', account: null, step: null, documents_asked: [] },
      calls: [], put_forward: [],
    }],
  }, null, 2))
  // Two public profiles: LinkedIn never checked (due), Reed checked two days ago (not due).
  mkdirSync(join(root, 'campaign', 'surfaces'), { recursive: true })
  writeFileSync(join(root, 'campaign', 'surfaces', 'live-check.json'), JSON.stringify({
    every_days: 30,
    surfaces: [
      { surface: 'linkedin', url: 'https://www.linkedin.com/in/x/', pack: 'applied' },
      { surface: 'reed', url: 'https://www.reed.co.uk/candidate-profile', pack: 'applied' },
    ],
  }))
  writeFileSync(join(root, 'campaign', 'surfaces', 'checks.jsonl'), JSON.stringify({ at: '2026-12-12T00:00:00Z', surface: 'reed', ok: true }) + '\n')
  // A Gmail account with no token in the temp home: it needs the person to sign in again.
  mkdirSync(join(root, 'campaign', 'mail'), { recursive: true })
  writeFileSync(join(root, 'campaign', 'mail', 'accounts.json'), JSON.stringify([{ label: 'apply', user: 'ada@example.test', provider: 'gmail', mailboxes: ['INBOX'] }]))

  const r = withHome(home, () => foryou(root, { now: NOW }))
  assertShape(r)
  const byId = new Map(r.needs.map((n) => [n.id, n]))
  const roleId = 'action:2026-12-08-acme-analyst'
  const soon = byId.get(roleId)
  assert.ok(soon, 'the role owner action is a need')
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

  const agency = byId.get('agency:blue-arrow-lewisham')
  assert.ok(agency)
  assert.equal(agency.kind, 'errand')
  assert.match(agency.say, /registered and no call recorded/)
  assert.match(agency.work, /Blue Arrow/)
  assert.match(agency.work, /Lewisham/)
  assert.equal(agency.app_id, null)

  const surface = byId.get('surface:linkedin')
  assert.ok(surface)
  assert.equal(surface.kind, 'errand')
  assert.match(surface.work, /LinkedIn profile/)
  assert.match(surface.say, /LinkedIn profile/)
  assert.equal(byId.get('surface:reed'), undefined, 'a recent check is not due')

  const mail = byId.get('mail:apply')
  assert.ok(mail)
  assert.equal(mail.kind, 'errand')
  assert.equal(mail.say, 'sign-in needed')
  const reconnect = mail.answers.find((a) => a.label === 'Reconnect')
  assert.ok(reconnect)
  assert.equal(reconnect.primary, true)
  assert.deepEqual(reconnect.op, { name: 'mail_connect' })

  assert.equal(r.counts.needs, r.needs.filter((n) => !n.put_away).length)
  assert.equal(r.counts.urgent, r.needs.filter((n) => !n.put_away && n.urgent).length)
  assert.equal(r.counts.put_away, 0)
  assert.equal(r.counts.updates, 0)
  assert.equal(r.counts.updates_unread, 0)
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
  const interview = r.needs.find((n) => n.id === '2026-12-10-acme-analyst')
  const offer = r.needs.find((n) => n.id === '2026-12-10-beta-analyst')
  assert.ok(interview)
  assert.equal(interview.urgent, true)
  assert.equal(interview.urgent_why, 'Interview invitation not answered')
  assert.equal(interview.group, 'now')
  assert.equal(interview.kind, 'errand')
  assert.deepEqual(interview.go, { place: 'job', app_id: '2026-12-10-acme-analyst' })
  assert.ok(offer)
  assert.equal(offer.urgent, true)
  assert.equal(offer.urgent_why, 'Offer not answered')
  assert.equal(offer.group, 'now')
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

test('032 S2: updates are read newest first; seen marks read; dismiss and clear keep them out of the list', () => {
  const root = tempRoot()
  const first = foryouTell(root, { text: 'First update', now: new Date('2026-12-14T07:31:00Z') })
  assert.equal(first.id, 'update:2026-12-14T07:31:00Z:1')
  const second = foryouTell(root, {
    text: 'Second update', app_id: '2026-12-01-lgp-graduate-programme', place: 'jobs',
    now: new Date('2026-12-14T07:40:00Z'),
  })
  assert.equal(second.id, 'update:2026-12-14T07:40:00Z:1')
  // A third update at the same moment gets its own id.
  const third = foryouTell(root, { text: 'Third update', place: 'you', now: new Date('2026-12-14T07:40:00Z') })
  assert.equal(third.id, 'update:2026-12-14T07:40:00Z:2')

  let r = foryou(root, { now: NOW })
  assertShape(r)
  assert.deepEqual(r.updates.map((u) => u.id), [
    'update:2026-12-14T07:40:00Z:2',
    'update:2026-12-14T07:40:00Z:1',
    'update:2026-12-14T07:31:00Z:1',
  ])
  const lg = r.updates.find((u) => u.id === 'update:2026-12-14T07:40:00Z:1')
  assert.equal(lg.at, '2026-12-14T07:40:00Z')
  assert.equal(lg.when, '07:40')
  assert.equal(lg.by, 'hax')
  assert.equal(lg.text, 'Second update')
  assert.deepEqual(lg.go, { place: 'jobs', app_id: '2026-12-01-lgp-graduate-programme' })
  assert.equal(lg.read, false)
  assert.deepEqual(r.updates.find((u) => u.id === 'update:2026-12-14T07:40:00Z:2').go, { place: 'you' })
  assert.deepEqual(r.counts, { needs: 0, urgent: 0, put_away: 0, updates: 3, updates_unread: 3 })

  // The person saw the second update: item/seen with its id marks it read.
  const seen = runOp(root, 'seen_foryou', { ids: ['update:2026-12-14T07:40:00Z:1'] }, W)
  assert.deepEqual(seen.ids, ['update:2026-12-14T07:40:00Z:1'])
  assert.equal(seen.file, 'campaign/foryou.jsonl')
  r = foryou(root, { now: NOW })
  assert.equal(r.updates.find((u) => u.id === 'update:2026-12-14T07:40:00Z:1').read, true)
  assert.equal(r.counts.updates_unread, 2)

  // Dismiss removes one update from the list.
  const dismissed = runOp(root, 'dismiss_update', { id: first.id }, W)
  assert.equal(dismissed.id, first.id)
  assert.equal(dismissed.undo, undefined)
  r = foryou(root, { now: NOW })
  assert.deepEqual(r.updates.map((u) => u.id), ['update:2026-12-14T07:40:00Z:2', 'update:2026-12-14T07:40:00Z:1'])
  assert.equal(r.counts.updates, 2)

  // Clear at 07:45 drops everything up to that time, but an update after it stays.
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
  assert.deepEqual(r.counts, { needs: 0, urgent: 0, put_away: 1, updates: 0, updates_unread: 0 })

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
  assert.equal(readForyouLines(root).filter((e) => e.event === 'item/seen').length, 1)
})

test('032 S2: the op list has all five For you ops as instant operations with their needs and undo', () => {
  const ops = Object.fromEntries(listOps().map((o) => [o.name, o]))
  for (const [name, needs, undo] of [
    ['put_away', ['id'], 'bring_back_item'],
    ['bring_back_item', ['id'], 'put_away'],
    ['dismiss_update', ['id'], undefined],
    ['clear_updates', [], undefined],
    ['seen_foryou', ['ids'], undefined],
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
  assert.throws(() => foryouTell(root, { text: '   ' }), /text/)
  assert.throws(() => foryouTell(root, { text: 'x'.repeat(501) }), /500/)
  assert.throws(() => foryouTell(root, { text: 'ok', app_id: '../../etc' }), /app_id/)
  assert.throws(() => foryouTell(root, { text: 'ok', place: 'Not A Place' }), /place/)
  assert.equal(existsSync(file), false, 'a refusal writes nothing')

  // A dry run with a file already there leaves it byte-identical.
  foryouTell(root, { text: 'Real update', now: NOW })
  const before = readFileSync(file, 'utf8')
  runOp(root, 'clear_updates', {}, { ...W, dryRun: true })
  runOp(root, 'seen_foryou', { ids: ['update:2026-12-14T08:00:00Z:1', 'x'] }, { ...W, dryRun: true })
  foryouTell(root, { text: 'Dry update', now: new Date('2026-12-14T09:00:00Z'), dryRun: true })
  assert.equal(readFileSync(file, 'utf8'), before)
})

test('032 S2: tell trims and one-lines text, and records by hax with the place and app', () => {
  const root = tempRoot()
  const r = foryouTell(root, { text: '  A note\nabout   two lines  ', app_id: '2026-12-08-acme-analyst', now: NOW })
  assert.equal(r.text, 'A note about two lines')
  assert.equal(r.by, 'hax')
  assert.equal(r.file, 'campaign/foryou.jsonl')
  assert.equal(r.id, 'update:2026-12-14T08:00:00Z:1')
  const lines = readForyouLines(root)
  assert.equal(lines.length, 1)
  assert.deepEqual(lines[0], {
    ts: '2026-12-14T08:00:00Z', event: 'update/added', id: 'update:2026-12-14T08:00:00Z:1',
    by: 'hax', text: 'A note about two lines', app_id: '2026-12-08-acme-analyst',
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
  assert.equal(r.id, 'update:2026-12-14T08:00:00Z:1')
  assert.ok(existsSync(join(root, 'campaign', 'foryou.jsonl')))
})

test('032 S2: a day-only due date means the end of that day, so it is not urgent a day early', () => {
  assert.equal(isoDue('2026-12-15'), '2026-12-15T23:59:00Z')
  assert.equal(isoDue('2026-12-15T09:00:00Z'), '2026-12-15T09:00:00Z')
  assert.equal(isoDue(''), null)
  assert.equal(isoDue('not a date'), null)
})

test('032 S2: CLI foryou --json, foryou tell, and the five ops through hj op', () => {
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
  assert.match(plain.stdout, /For you, /)
  assert.match(plain.stdout, /Do the thing/)

  const help = cli('foryou', '--help')
  assert.equal(help.status, 0)
  assert.match(help.stdout, /^usage:/)
  assert.match(help.stdout, /hj foryou/)

  const told = cli('foryou', 'tell', '--text', 'A line from Hax', '--app', '2026-12-08-acme-analyst', '--place', 'job', '--json')
  assert.equal(told.status, 0, told.stderr)
  const tellOut = JSON.parse(told.stdout)
  assert.equal(tellOut.file, 'campaign/foryou.jsonl')
  assert.match(tellOut.id, /^update:\d{4}-\d{2}-\d{2}T\d\d:\d\d:\d\dZ:1$/)
  const dry = cli('foryou', 'tell', '--text', 'Not written', '--dry-run', '--json')
  assert.equal(dry.status, 0, dry.stderr)
  assert.equal(JSON.parse(dry.stdout).dry_run, true)
  const lineCount = () => readForyouLines(root).filter((e) => e.event === 'update/added').length
  assert.equal(lineCount(), 1)
  const badTell = cli('foryou', 'tell', '--text', '   ')
  assert.notEqual(badTell.status, 0)
  assert.match(badTell.stderr, /text/)

  const opList = JSON.parse(cli('op', 'list', '--json').stdout).ops.map((o) => o.name)
  for (const name of ['put_away', 'bring_back_item', 'dismiss_update', 'clear_updates', 'seen_foryou']) assert.ok(opList.includes(name), name)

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
})

test('032 S2: MCP foryou_tell adds an update, honours dry_run, and refuses empty text', async () => {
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
    const lines = readForyouLines(root)
    assert.equal(lines.length, 1)
    assert.equal(lines[0].event, 'update/added')
    assert.equal(lines[0].text, 'Saw a new role')
    assert.equal(lines[0].app_id, '2026-12-08-acme-analyst')
    const bad = await send('tools/call', { name: 'foryou_tell', arguments: { text: '   ' } })
    assert.equal(bad.result.isError, true)
    assert.match(bad.result.content[0].text, /text/)
  } finally {
    p.kill()
  }
})

test('033 S2: the v3 For you ops and their reverses keep every put away, read, dismiss and clear undoable', () => {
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
  // Need: put away and bring back.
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

  // Updates: read, unread; dismiss, restore; clear, restore.
  const first = r.updates.find((u) => u.text === 'First update')
  const second = r.updates.find((u) => u.text === 'Second update')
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
  assert.deepEqual(r.updates.map((u) => u.id).sort(), [first.id, second.id].sort())

  // Bad ids are refused before any write.
  assert.throws(() => runOp(root, 'update_read', { id: 'bad\nid' }, W), /id/)
  assert.throws(() => runOp(root, 'need_put_away', { id: '' }, W), /id/)
})

test('033 S5: a proposed track is a yes/no need in For you, with Agree and Not now carrying the track ops', () => {
  const root = tempRoot()
  writePerson(root)
  writeFileSync(join(root, 'campaign', 'tracks.json'), JSON.stringify({ schema: 'hax.tracks/1', proposals: [
    { id: 'ai-operations', name: 'AI operations', aim: 'Next', branches: ['AI operations', 'Agent operations'], why: 'Hax proposed it.', proposed_on: '2026-12-14', state: 'proposed' },
    { id: 'support', name: 'Technical support', aim: 'Paying the way', branches: ['IT support'], proposed_on: '2026-12-14', state: 'declined' },
  ] }, null, 2))
  let r = foryou(root, { now: NOW })
  const need = r.needs.find((n) => n.id === 'track:ai-operations')
  assert.ok(need, 'the proposed track is a need')
  assert.deepEqual(Object.keys(need).sort(), NEED_KEYS)
  assert.equal(need.kind, 'yes')
  assert.equal(need.kind_label, 'Approve')
  assert.equal(need.title, 'Agree to the AI operations track?')
  assert.match(need.say, /start only when you say yes/)
  assert.match(need.say, /AI operations, Agent operations/)
  assert.deepEqual(need.answers.map((a) => [a.label, a.op?.name, a.op?.id]), [['Agree', 'track_agree', 'ai-operations'], ['Not now', 'track_decline', 'ai-operations']])
  assert.deepEqual(need.go, { place: 'team' })
  assert.equal(r.needs.some((n) => n.id === 'track:support'), false, 'a declined proposal is not a need')
  // Not now from the need: the need leaves For you; reopen brings it back.
  runOp(root, 'track_decline', { id: 'ai-operations' }, W)
  assert.equal(foryou(root, { now: NOW }).needs.some((n) => n.id === 'track:ai-operations'), false)
  runOp(root, 'track_reopen', { id: 'ai-operations' }, W)
  assert.equal(foryou(root, { now: NOW }).needs.some((n) => n.id === 'track:ai-operations'), true)
  // A need can be put away and brought back like any other need.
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

// Plan 032 S4: the watch inbox as JSON: merge, read, the exact shape, and the CLI.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { writePerson } from './helpers.mjs'
import {
  readWatchInbox, watchInboxForRead, writeWatchInbox, mergeWatchInbox, inboxDayList, isWatchDay, urlKey,
} from '../lib/watchinbox.mjs'
import { timelineIndex } from '../lib/feeds.mjs'

const HJ = join(import.meta.dirname, '..', 'bin', 'hj.mjs')
const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })

function tempRoot() {
  const root = mkdtempSync(join(tmpdir(), 'hj-watch-inbox-'))
  made.push(root)
  writePerson(root)
  return root
}

const ROLE_KEYS = ['app_id', 'company', 'first_look', 'hours', 'note', 'pay', 'place', 'role', 'source', 'url'].sort()
const RECORD_KEYS = ['at', 'day', 'dropped', 'read', 'roles', 'run'].sort()

test('032 S4: watch days are real calendar days, and the inbox folder is the manifest\'s watch_inbox path', () => {
  assert.equal(isWatchDay('2026-12-14'), true)
  assert.equal(isWatchDay('2026-02-29'), false)
  assert.equal(isWatchDay('2024-02-29'), true)
  assert.equal(isWatchDay('14/12/2026'), false)
  const root = tempRoot()
  assert.deepEqual(inboxDayList(root), [])
  assert.equal(readWatchInbox(root), null)
})

test('032 S4: a missing inbox is the empty contract shape, and a named day with no file is an error', () => {
  const root = tempRoot()
  const empty = watchInboxForRead(root, { now: new Date('2026-12-14T09:20:00Z') })
  assert.deepEqual(Object.keys(empty).sort(), RECORD_KEYS)
  assert.equal(empty.day, null)
  assert.equal(empty.at, '2026-12-14T09:20:00Z')
  assert.deepEqual(empty.read, { boards: 0, sites: 0, notices: 0 })
  assert.deepEqual(empty.roles, [])
  assert.deepEqual(empty.dropped, [])
  assert.throws(() => watchInboxForRead(root, { day: '2026-12-14' }), /no inbox for 2026-12-14/)
  assert.throws(() => watchInboxForRead(root, { day: 'yesterday' }), /--day must be a real day/)
})

test('032 S4: mergeWatchInbox sums read counts, de-duplicates roles by URL, sums dropped by reason, and keeps the latest run and time', () => {
  const root = tempRoot()
  const first = mergeWatchInbox(root, {
    day: '2026-12-14',
    run: 'morning',
    at: '2026-12-14T08:00:00Z',
    read: { boards: 194, sites: 0, notices: 0 },
    roles: [
      { app_id: null, company: 'example-site-6.test', role: 'Data Analyst, Operations Analytics', url: 'https://jobs.ashbyhq.com/example-site-6.test/1', place: 'London', pay: null, hours: null, first_look: 'fits', note: '', source: 'ashby:checkout' },
      { app_id: null, company: 'Elastic', role: 'Software Engineer II', url: 'https://jobs.elastic.co/jobs?gh_jid=1', place: 'United Kingdom', pay: null, hours: null, first_look: 'fits', note: '', source: 'greenhouse:elastic' },
    ],
    dropped: [{ reason: 'Under 35 hours a week', count: 5 }],
  })
  assert.deepEqual(Object.keys(first).sort(), RECORD_KEYS)
  assert.deepEqual(first.read, { boards: 194, sites: 0, notices: 0 })
  assert.equal(first.run, 'morning')
  const second = mergeWatchInbox(root, {
    day: '2026-12-14',
    run: 'traverse',
    at: '2026-12-14T08:05:00Z',
    read: { boards: 0, sites: 15, notices: 2 },
    roles: [
      // the same role again by URL, and a new one
      { app_id: null, company: 'example-site-6.test', role: 'Data Analyst, Operations Analytics', url: 'https://jobs.ashbyhq.com/example-site-6.test/1/', place: 'London', pay: null, hours: null, first_look: 'fits', note: '', source: 'ashby:checkout' },
      { app_id: null, company: 'Exampleco8', role: 'Cleaner', url: 'https://careers.example-site-3.test/jobs/1', place: 'London', pay: '£13.00 an hour', hours: '20 h/wk', first_look: 'fits', note: '', source: 'traverse:exampleco8' },
    ],
    dropped: [{ reason: 'Under 35 hours a week', count: 3 }, { reason: 'Outside your places', count: 4 }],
  })
  assert.equal(second.day, '2026-12-14')
  assert.equal(second.run, 'traverse')
  assert.equal(second.at, '2026-12-14T08:05:00Z')
  assert.deepEqual(second.read, { boards: 194, sites: 15, notices: 2 })
  assert.deepEqual(second.roles.map((r) => r.company), ['example-site-6.test', 'Elastic', 'Exampleco8'])
  assert.deepEqual(Object.keys(second.roles[0]).sort(), ROLE_KEYS)
  assert.deepEqual(second.dropped, [{ reason: 'Under 35 hours a week', count: 8 }, { reason: 'Outside your places', count: 4 }])
  // the stored file is the contract shape
  const stored = JSON.parse(readFileSync(join(root, 'campaign', 'watch', 'inbox', '2026-12-14.json'), 'utf8'))
  assert.deepEqual(stored, second)
  assert.deepEqual(readWatchInbox(root, { day: '2026-12-14' }), second)
})

test('032 S4: readWatchInbox with no day reads the latest day; a bad or missing old day is tolerated', () => {
  const root = tempRoot()
  mergeWatchInbox(root, { day: '2026-12-13', run: 'morning', at: '2026-12-13T08:00:00Z', read: { boards: 10 }, roles: [], dropped: [] })
  mergeWatchInbox(root, { day: '2026-12-14', run: 'evening', at: '2026-12-14T20:00:00Z', read: { boards: 12 }, roles: [], dropped: [] })
  assert.deepEqual(inboxDayList(root), ['2026-12-13', '2026-12-14'])
  assert.equal(readWatchInbox(root).day, '2026-12-14')
  assert.equal(readWatchInbox(root, { day: '2026-12-13' }).run, 'morning')
  assert.equal(readWatchInbox(root, { day: '2026-12-12' }), null)
  writeFileSync(join(root, 'campaign', 'watch', 'inbox', '2026-12-14.json'), 'not json')
  assert.equal(readWatchInbox(root, { day: '2026-12-14' }), null)
})

test('032 S4: writeWatchInbox normalises a partial record into the full shape', () => {
  const root = tempRoot()
  const out = writeWatchInbox(root, '2026-12-14', {
    run: 'notices', at: '2026-12-14T08:00:00Z', read: { notices: 3 },
    roles: [{ company: 'Acme', role: 'Analyst', url: 'https://acme.test/1', title: 'ignored', location: 'Leeds' }],
  })
  assert.equal(out.day, '2026-12-14')
  assert.deepEqual(out.read, { boards: 0, sites: 0, notices: 3 })
  assert.deepEqual(out.roles[0], {
    app_id: null, company: 'Acme', role: 'Analyst', url: 'https://acme.test/1', place: 'Leeds',
    pay: null, hours: null, first_look: null, note: '', source: null,
  })
  assert.deepEqual(out.dropped, [])
  assert.ok(existsSync(join(root, 'campaign', 'watch', 'inbox', '2026-12-14.json')))
})

test('032 S4: CLI hj watch inbox --json reads the latest day, a named day, and refuses a bad day', () => {
  const root = tempRoot()
  mergeWatchInbox(root, {
    day: '2026-12-14', run: 'morning', at: '2026-12-14T08:00:00Z', read: { boards: 194, sites: 15, notices: 3 },
    roles: [{ app_id: null, company: 'example-site-6.test', role: 'Data Analyst', url: 'https://jobs.ashbyhq.com/example-site-6.test/1', place: 'London', pay: null, hours: null, first_look: 'fits', note: '', source: 'ashby:checkout' }],
    dropped: [{ reason: 'Under 35 hours a week', count: 7 }],
  })
  const env = { ...process.env, HJ_ROOT: root, HAXJOBS_HOME: join(root, 'home') }
  delete env.HJ_DRY_RUN
  const cli = (...args) => spawnSync(process.execPath, [HJ, ...args], { cwd: root, encoding: 'utf8', env })

  const latest = cli('watch', 'inbox', '--json')
  assert.equal(latest.status, 0, latest.stderr)
  const latestOut = JSON.parse(latest.stdout)
  assert.equal(latestOut.day, '2026-12-14')
  assert.equal(latestOut.roles[0].company, 'example-site-6.test')
  const named = cli('watch', 'inbox', '--day', '2026-12-14', '--json')
  assert.equal(named.status, 0, named.stderr)
  assert.equal(JSON.parse(named.stdout).day, '2026-12-14')
  const plain = cli('watch', 'inbox')
  assert.equal(plain.status, 0, plain.stderr)
  assert.match(plain.stdout, /Watch inbox for 2026-12-14 \(morning\): 1 role/)
  const missing = cli('watch', 'inbox', '--day', '2026-12-13', '--json')
  assert.equal(missing.status, 1)
  assert.match(JSON.parse(missing.stdout).error, /no inbox for 2026-12-13/)
  const bad = cli('watch', 'inbox', '--day', '13 Dec', '--json')
  assert.equal(bad.status, 1)
  assert.match(JSON.parse(bad.stdout).error, /--day must be a real day/)
  const emptyRoot = tmpRoot()
  const empty = spawnSync(process.execPath, [HJ, 'watch', 'inbox', '--json'], { cwd: emptyRoot, encoding: 'utf8', env: { ...process.env, HJ_ROOT: emptyRoot } })
  assert.equal(empty.status, 0, empty.stderr)
  assert.equal(JSON.parse(empty.stdout).day, null)
})

function tmpRoot() {
  const root = mkdtempSync(join(tmpdir(), 'hj-watch-empty-'))
  made.push(root)
  writePerson(root)
  return root
}


test('042 watch fix: urlKey treats case, scheme, trailing slashes and tracking parameters as the same posting', () => {
  const id = 'c7d59014-b918-4c15-ae33-79f5c9f2cf9f'
  const lower = `https://jobs.ashbyhq.com/exampleco27/${id}`
  const upper = `https://jobs.ashbyhq.com/Exampleco27/${id}/`
  assert.equal(urlKey(lower), `jobs.ashbyhq.com/exampleco27/${id}`)
  assert.equal(urlKey(upper), urlKey(lower))
  assert.equal(urlKey(`HTTP://Jobs.Example.com/Role/?utm_source=x&b=2&a=1&fbclid=y#apply`), 'jobs.example.com/role?a=1&b=2')
  assert.equal(urlKey('  https://example.com/role/?ref=abc&gclid=1  '), 'example.com/role')
  assert.equal(urlKey(''), null)
  assert.equal(urlKey('  '), null)
  assert.equal(urlKey('mailto:Someone@Example.com/'), 'mailto:someone@example.com')
})

test('042 watch fix: mergeWatchInbox collapses the same role when only the URL case or a trailing slash differs', () => {
  const root = tempRoot()
  const id = 'c7d59014-b918-4c15-ae33-79f5c9f2cf9f'
  const role = (url) => ({ app_id: null, company: 'Exampleco27', role: 'Software Engineer', url, place: 'London', pay: null, hours: null, first_look: 'fits', note: '', source: 'ashby:exampleco27' })
  mergeWatchInbox(root, { day: '2026-12-21', run: 'morning', at: '2026-12-21T08:00:00Z', read: { boards: 1 }, roles: [role(`https://jobs.ashbyhq.com/exampleco27/${id}`)], dropped: [] })
  const merged = mergeWatchInbox(root, { day: '2026-12-21', run: 'evening', at: '2026-12-21T20:00:00Z', read: { boards: 1 }, roles: [role(`https://jobs.ashbyhq.com/Exampleco27/${id}/`)], dropped: [] })
  assert.equal(merged.roles.length, 1, 'the two URL spellings are one role')
  assert.equal(merged.roles[0].url, `https://jobs.ashbyhq.com/exampleco27/${id}`)
})


test('042 watch fix: timelineIndex matches the same posting in another case and keeps the Eploy vacancy key', () => {
  const id = 'c7d59014-b918-4c15-ae33-79f5c9f2cf9f'
  const text = [
    { ts: '2026-11-02T10:00:00Z', event: 'role/scored', app_id: '2026-11-02-exampleco27-software-engineer', url: `https://jobs.ashbyhq.com/exampleco27/${id}`, verdict: 'APPLY' },
    { ts: '2026-11-20T10:00:00Z', event: 'role/scored', app_id: '2026-11-20-example-co-cleaner', url: 'https://ocsservices.eploy.net/vacancies/12345/cleaner-london', verdict: 'MAYBE' },
  ].map((x) => JSON.stringify(x)).join('\n') + '\n'
  const idx = timelineIndex(text)
  assert.match(idx(`https://jobs.ashbyhq.com/Exampleco27/${id}/`), /^already in the timeline: 2026-11-02-exampleco27-software-engineer, role\/scored \(APPLY\)/)
  assert.match(idx('https://ocsservices.eploy.net/vacancies/12345/another-slug/?utm_source=x'), /^already in the timeline: 2026-11-20-example-co-cleaner, role\/scored \(MAYBE\)/)
  assert.equal(idx('https://ocsservices.eploy.net/vacancies/99999/other'), null)
})

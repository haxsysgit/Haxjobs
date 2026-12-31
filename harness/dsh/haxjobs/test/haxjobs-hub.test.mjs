// Plan 033 stream B: For you, the hub. The pure shaping (opening line templates, folding, the unread split and each
// row's destination) through the built client's shape in the VM loader, and the source floor for the hub page, the
// Ask Hax side question and the rail place.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import vm from 'node:vm'

const DIR = join(import.meta.dirname, '..', 'hj-shell')
const SRC = readFileSync(join(DIR, 'client.js'), 'utf8')
const plain = (v) => JSON.parse(JSON.stringify(v))

function loadClient() {
  let mod
  const window = { __ModuleLoader__: { load: (m) => { mod = m } } }
  const React = { __esModule: true, createElement: (...a) => a, Fragment: 'F', createContext: () => ({ Provider: 'P', Consumer: 'C' }), useContext: () => null,
    useState: (v) => [typeof v === 'function' ? v() : v, () => {}], useEffect: () => {}, useLayoutEffect: () => {}, useRef: (v) => ({ current: v }),
    useMemo: (f) => f(), useCallback: (f) => f, useReducer: (r, i) => [i, () => {}], useId: () => '', forwardRef: (f) => f, memo: (f) => f,
    Children: { toArray: (x) => Array.isArray(x) ? x : [] }, StrictMode: 'S', Suspense: 'S', cloneElement: (x) => x, isValidElement: () => true, Component: class {}, PureComponent: class {} }
  const jsx = { jsx: (...a) => a, jsxs: (...a) => a, Fragment: 'F' }
  vm.runInNewContext(SRC, { window, globalThis: window, setTimeout, clearTimeout, console })
  return mod.factory((name) => name === 'react/jsx-runtime' ? jsx : React)
}

const source = (f) => readFileSync(join(DIR, 'app', f), 'utf8')
const NOW = new Date('2026-12-16T12:00:00Z').getTime()
const MORNING = new Date('2026-12-16T07:30:00Z').getTime()
const YESTERDAY = new Date('2026-12-15T19:40:00Z').getTime()
const item = (over) => ({ at: '2026-12-16T09:00:00Z', kind: 'scored', actor: 'Hax', words: 'APPLY', ...over })

test('033 hub: the opening line says nothing new, one change, many changes and a failed read, and names links', () => {
  const { openingLine } = loadClient().shape
  const foryouNone = { needs: [], updates: [], counts: { needs: 0, urgent: 0, updates_unread: 0 } }
  const quiet = plain(openingLine({ hub: { items: [] }, loaded: true, foryou: foryouNone, watch: { next_run_when: '20:00' }, lastSeen: MORNING, now: NOW }))
  assert.equal(quiet.state, 'quiet')
  assert.equal(quiet.text, 'Nothing new since you looked this morning. The watch looks again at 20:00.')

  const one = plain(openingLine({
    hub: { items: [item({ app_id: '2026-12-14-acme-ai', company: 'Acme', role: 'AI Engineer', words: 'APPLY' })] },
    loaded: true, foryou: foryouNone, watch: { next_run_when: '20:00' }, lastSeen: YESTERDAY, now: NOW,
  }))
  assert.equal(one.state, 'changed')
  assert.match(one.text, /Acme, AI Engineer/)
  assert.match(one.text, /worth applying/)
  const jobLink = one.sentences.flat().find((s) => s.link && s.link.type === 'job')
  assert.equal(jobLink.link.appId, '2026-12-14-acme-ai', 'a job name is a link to the job')

  const many = plain(openingLine({
    hub: { items: [
      item({ at: '2026-12-16T11:00:00Z', kind: 'rejection', actor: 'Hax, from your mail', company: 'Exampleco15', role: 'Cleaner', words: 'rejection' }),
      item({ at: '2026-12-16T10:30:00Z', kind: 'rejection', actor: 'Hax, from your mail', company: 'Best Connection', role: 'Cleaner', words: 'rejection' }),
      item({ at: '2026-12-16T10:00:00Z', kind: 'rejection', actor: 'Hax, from your mail', company: 'Exampleco8', role: 'Cleaner', words: 'rejection' }),
      item({ app_id: '2026-12-14-acme-ai', at: '2026-12-16T09:00:00Z', company: 'Acme', role: 'AI Engineer', words: 'MAYBE' }),
      item({ app_id: '2026-12-14-example-co-cleaner', at: '2026-12-16T08:00:00Z', kind: 'staged', company: 'Exampleco26', role: 'Cleaner', words: 'staged' }),
    ] },
    loaded: true, foryou: { needs: [{ id: 'n1', title: 'Call Acme back' }], updates: [], counts: { needs: 1, urgent: 1, updates_unread: 0 } },
    watch: { next_run_when: '20:00' }, lastSeen: YESTERDAY, now: NOW,
  }))
  assert.equal(many.state, 'changed')
  assert.ok(many.sentences.length >= 2 && many.sentences.length <= 3, 'two or three short sentences')
  assert.match(many.text, /3 employers said no/)
  assert.match(many.text, /checked/)
  assert.match(many.text, /packed and waiting for your go-ahead/)
  assert.match(many.text, /One thing needs you/)
  const links = many.sentences.flat().map((s) => s.link).filter(Boolean)
  assert.ok(links.some((l) => l.type === 'jobs' && l.tab === 'back'), '3 employers said no opens Jobs on Heard back')
  assert.ok(links.some((l) => l.type === 'job' && l.appId === '2026-12-14-example-co-cleaner'))
  assert.ok(links.some((l) => l.type === 'needs'))

  const failed = plain(openingLine({ hub: null, loaded: true, errors: { hub: 'no' }, foryou: foryouNone, watch: { next_run_when: '20:00' }, now: NOW }))
  assert.equal(failed.state, 'failed')
  assert.match(failed.text, /^Could not read what changed since you looked\./)
  assert.match(failed.text, /The watch looks again at 20:00\./)
  const watchFailed = plain(openingLine({ hub: { items: [] }, loaded: true, errors: { watch: 'no' }, foryou: foryouNone, lastSeen: MORNING, now: NOW }))
  assert.match(watchFailed.text, /Could not read the watch\./)
})

test('033 hub: same-kind rows by the same actor within an hour fold into one row', () => {
  const { foldItems, rowView } = loadClient().shape
  const rows = plain(foldItems([
    item({ at: '2026-12-16T11:00:00Z', kind: 'rejection', actor: 'Hax, from your mail', company: 'Exampleco15', role: 'Cleaner', words: 'rejection' }),
    item({ at: '2026-12-16T10:40:00Z', kind: 'rejection', actor: 'Hax, from your mail', company: 'Best Connection', role: 'Cleaner', words: 'rejection' }),
    item({ at: '2026-12-16T10:20:00Z', kind: 'rejection', actor: 'Hax, from your mail', company: 'Exampleco8', role: 'Cleaner', words: 'rejection' }),
    item({ at: '2026-12-16T09:00:00Z', kind: 'rejection', actor: 'Hax', company: 'Other Co', role: 'Cleaner', words: 'rejection' }),
    item({ at: '2026-12-16T08:00:00Z', kind: 'rejection', actor: 'Hax, from your mail', company: 'Late Co', role: 'Cleaner', words: 'rejection' }),
  ]))
  assert.equal(rows.length, 3, 'same kind, same actor, within the hour folds; another actor or later does not')
  const folded = plain(rowView(rows[0]))
  assert.equal(folded.title, '3 employers said no')
  assert.equal(folded.detail, 'Exampleco15, Best Connection, Exampleco8')
  assert.equal(folded.actor, 'Hax, from your mail')
  assert.equal(rows[0].count, 3)
})

test('26 Dec: a line from an earlier application of the same hiring says so, and one from the current application does not', () => {
  const { foldItems, rowView } = loadClient().shape
  const earlier = plain(foldItems([item({ kind: 'rejection', actor: 'Hax, from your mail', company: 'Exampleco16', role: 'Evening Cleaner VA1', earlier: true, words: 'rejection' })]))
  assert.equal(plain(rowView(earlier[0])).detail, 'said no (earlier application)')
  const current = plain(foldItems([item({ kind: 'rejection', actor: 'Hax, from your mail', company: 'Exampleco16', role: 'Cleaner VA2', earlier: false, words: 'rejection' })]))
  assert.equal(plain(rowView(current[0])).detail, 'said no')
  const grouped = plain(foldItems([
    item({ at: '2026-12-16T11:00:00Z', kind: 'rejection', actor: 'Hax, from your mail', company: 'Exampleco16', role: 'Cleaner VA2', earlier: true, words: 'rejection' }),
    item({ at: '2026-12-16T10:40:00Z', kind: 'rejection', actor: 'Hax, from your mail', company: 'Exampleco8', role: 'Cleaner', earlier: false, words: 'rejection' }),
  ]))
  assert.equal(plain(rowView(grouped[0])).detail, 'Exampleco16, Exampleco8 (earlier applications included)')
})

test('033 hub: rows newer than the last visit are unread and sit above the quiet divider', () => {
  const { foldItems, splitByLastSeen, inboxBlocks, readSeen, writeSeen, seenKey, lastSeenLabel } = loadClient().shape
  const rows = plain(foldItems([
    item({ at: '2026-12-16T09:00:00Z', company: 'Acme', role: 'Analyst' }),
    item({ at: '2026-12-15T18:00:00Z', kind: 'watch', actor: 'Hax', words: 'looked at 192 boards, nothing new', boards: 192 }),
  ]))
  const { fresh, seen } = plain(splitByLastSeen(rows, YESTERDAY))
  assert.deepEqual(fresh.map((r) => r.kind), ['scored'])
  assert.deepEqual(seen.map((r) => r.kind), ['watch'])
  const inbox = plain(inboxBlocks(rows, { lastSeen: YESTERDAY, now: NOW, limit: 12 }))
  assert.deepEqual(inbox.blocks.map((b) => b.type), ['day', 'row', 'divider', 'day', 'row'])
  assert.equal(inbox.blocks[1].fresh, true)
  assert.equal(inbox.blocks[4].fresh, false)
  assert.equal(inbox.blocks[3].label, 'Yesterday')
  assert.equal(inbox.blocks[2].label, 'what you had already seen')
  const allFresh = plain(inboxBlocks(rows, { lastSeen: 0, now: NOW, limit: 12 }))
  assert.ok(allFresh.blocks.filter((b) => b.type === 'row').every((b) => b.fresh === true))
  assert.equal(allFresh.blocks.some((b) => b.type === 'divider'), false, 'no divider before any last visit')
  const cut = plain(inboxBlocks(rows, { lastSeen: YESTERDAY, now: NOW, limit: 1 }))
  assert.equal(cut.hasMore, true)
  assert.equal(cut.shown, 1)

  const store = new Map()
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) }
  assert.equal(readSeen('ada', storage), 0)
  writeSeen('ada', NOW, storage)
  assert.equal(store.get(seenKey('ada')), String(NOW))
  assert.equal(readSeen('ada', storage), NOW)
  assert.equal(readSeen('other', storage), 0)
  assert.equal(lastSeenLabel(YESTERDAY, NOW), 'Yesterday 19:40')
})

test('033 hub: each row opens its thing, and the standing lines come from reads or say Could not read', () => {
  const { foldItems, rowDestination, teamDestination, shapeStanding, askDetail } = loadClient().shape
  const rows = plain(foldItems([
    item({ at: '2026-12-16T09:00:00Z', app_id: '2026-12-14-acme-ai', company: 'Acme', role: 'AI Engineer' }),
    item({ at: '2026-12-16T08:00:00Z', kind: 'contact_found', actor: 'Hax', contact_id: '2026-12-14-acme-priya', app_id: null, name: 'Priya Nair', company: 'Acme', role: 'Hiring Manager', words: 'hiring_manager' }),
    item({ at: '2026-12-15T18:00:00Z', kind: 'watch', actor: 'Hax', words: 'looked at 192 boards, nothing new', boards: 192 }),
    item({ at: '2026-12-16T11:00:00Z', kind: 'rejection', actor: 'Hax', app_id: '2026-12-14-exampleco15-cleaner', company: 'Exampleco15', role: 'Cleaner', words: 'rejection' }),
  ]))
  const rowOf = (kind) => rows.find((r) => r.kind === kind)
  assert.deepEqual(plain(rowDestination(rowOf('scored'))), { type: 'job', appId: '2026-12-14-acme-ai' })
  assert.deepEqual(plain(rowDestination(rowOf('contact_found'))), { type: 'network' })
  assert.deepEqual(plain(rowDestination(rowOf('watch'))), { type: 'watch' })
  assert.deepEqual(plain(rowDestination(rowOf('rejection'))), { type: 'job', appId: '2026-12-14-exampleco15-cleaner' })
  const folder = plain(foldItems([
    item({ at: '2026-12-16T11:00:00Z', kind: 'rejection', actor: 'Hax', company: 'Exampleco15', role: 'Cleaner', words: 'rejection' }),
    item({ at: '2026-12-16T10:30:00Z', kind: 'rejection', actor: 'Hax', company: 'Exampleco8', role: 'Cleaner', words: 'rejection' }),
  ]))[0]
  assert.deepEqual(plain(rowDestination(folder)), { type: 'jobs', tab: 'back' })
  const runRow = plain(foldItems([item({ at: '2026-12-16T09:00:00Z', kind: 'run', actor: 'Hax', session_id: 's1' })]))[0]
  assert.deepEqual(plain(rowDestination(runRow)), { type: 'desk', sessionId: 's1' })
  assert.deepEqual(plain(teamDestination({ kind: 'hax', state: 'listening', work: [] }, { leadBusy: false, haxRuns: [] })), { type: 'hax' })
  assert.deepEqual(plain(teamDestination({ kind: 'hax', state: 'listening', work: [] }, { leadBusy: false, haxRuns: [{ id: 'r1' }] })), { type: 'desk', sessionId: 'r1' })
  assert.deepEqual(plain(teamDestination({ kind: 'track', state: 'quiet', work: [{ key: 'w' }], tagId: 'data' }, {})), { type: 'deskwork', trackId: 'data' })
  assert.deepEqual(plain(teamDestination({ kind: 'track', state: 'quiet', work: [], sessionId: 't1', tagId: 'data' }, {})), { type: 'desk', sessionId: 't1' })

  const ask = plain(askDetail(rowOf('scored'), null))
  assert.equal(ask.stay, true)
  assert.equal(ask.refs[0].ref, 'job:2026-12-14-acme-ai')
  assert.match(ask.quote, /Acme, AI Engineer/)

  const lines = plain(shapeStanding({
    jobs: { tabs: [{ id: 'new', count: 3 }, { id: 'worth', count: 1 }, { id: 'ready', count: 2 }, { id: 'sent', count: 5 }, { id: 'back', count: 4 }] },
    wayin: { ways: [{ state: 'open', talking: true, overdue: true }, { state: 'open' }] },
    events: { events: [] },
    mail: { accounts: [{ label: 'apply', connected: false, needs_reconnect: true }] },
    watch: { last_run: '2026-12-16T08:00:00Z', last_day: '2026-12-16', last_run_when: '08:00', last_found: 0, next_run_when: '20:00' },
    errors: {}, now: NOW,
  }))
  const byKey = Object.fromEntries(lines.map((l) => [l.key, l]))
  assert.equal(byKey.jobs.segments[0].text, '4 new to look at')
  assert.equal(byKey.jobs.segments[0].link.tab, 'decide')
  assert.equal(byKey.jobs.segments[2].link.tab, 'ready')
  assert.equal(byKey.jobs.segments[4].link.tab, 'sent')
  assert.equal(byKey.jobs.segments[6].link.tab, 'back')
  assert.equal(byKey.people.segments[0].text, '1 talking with you')
  assert.equal(byKey.people.segments[2].text, '1 follow-up overdue')
  assert.equal(byKey.events.segments[0].text, 'Nothing found for the next two weeks')
  assert.equal(byKey.mail.segments[0].text, 'Sign-in needed', 'no read time is invented when the account has none')
  assert.equal(byKey.events.segments[0].link.tab, 'events', 'Events opens Network on its Events tab')
  assert.equal(byKey.jobs.segments[6].text, '4 replies', 'the word matches the Jobs tab it opens')
  const signedOut = plain(shapeStanding({ mail: { accounts: [{ needs_reconnect: true, synced_at: '2026-12-15T13:31:20Z' }] }, now: NOW }))
  assert.match(signedOut.find((l) => l.key === 'mail').segments[0].text, /^Sign-in needed · Hax last read it 15 Dec$/)
  assert.match(byKey.watch.segments[0].text, /Last look 08:00/)
  assert.equal(byKey.watch.segments[0].link.type, 'watch')

  const failed = plain(shapeStanding({ errors: { jobs: 'no', wayin: 'no', events: 'no', mail: 'no', watch: 'no' }, now: NOW }))
  const texts = failed.map((l) => `${l.label}: ${l.segments.map((s) => s.text).join('')}`)
  assert.ok(texts.includes('Jobs: Could not read Jobs.'))
  assert.ok(texts.includes('People: Could not read People.'))
  assert.ok(texts.includes('Events: Could not read Events.'))
  assert.ok(texts.includes('Mail: Could not read Mail.'))
  assert.ok(texts.includes('The watch: Could not read the watch.'))
  assert.ok(failed.every((l) => l.error === true), 'a failed read never shows a zero')
})

test('033 hub: the page is the hub, Ask Hax stays on it, and every row opens its thing', () => {
  const hub = source('v3/Hub.jsx')
  const css = source('v3/hub.css')
  const ask = source('v3/AskHax.jsx')
  const entry = source('entry.jsx')
  const rail = source('v3/Rail.jsx')
  const icons = source('v3/icons.jsx')
  for (const needle of ['V3Frame title="For you"', 'place="hub"', 'orbitOf(data.teamDay', 'comingUp(', 'haxjobs:open-needs', 'haxjobs:open-notifications',
    'sessionRows(', 'leadSessionId(', 'tracksFrom(', 'openJob(', 'setJobTab(', 'openWatch(',
    'openDeskRun(', 'readSeen(', 'writeSeen(', 'visibilitychange', 'block.label',
    'searchLine(', 'marginDates(', 'What changed', 'searchNews(', 'decisions(', 'Around the next few days', 'refAttrs(', 'data.hub', '<Orbit ', 'pipeline(']) {
    assert.ok(hub.includes(needle), `Hub.jsx carries ${needle}`)
  }
  for (const gone of ['At a glance', 'The team at work', 'signalTiles(', 'hub-duo']) {
    assert.ok(!hub.includes(gone), `Hub.jsx no longer carries ${gone}`)
  }
  for (const needle of []) {
    assert.ok(hub.includes(needle), `Hub.jsx carries ${needle}`)
  }
  assert.match(source('v3/hub.js'), /what you had already seen/)
  assert.match(css, /font-family: var\(--font-display\)/)
  assert.match(css, /max-width: 760px/)
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(css), 'hub.css uses tokens, not literal colours')
  assert.ok(!hub.includes('\u2014') && !css.includes('\u2014'), 'no em dashes in the hub')
  assert.match(ask, /haxjobs:ask-hax/)
  assert.match(entry, /import \{ HubPage \} from '\.\/v3\/Hub\.jsx'/)
  assert.match(entry, /place\.id === 'hub' \? HubPage/)
  assert.match(entry, /select\('hj-hub'\)/)
  assert.match(entry, /rememberPlace\(HAX_KEY\)/)
  assert.match(rail, /rememberPlace\(place\.key\)/)
  assert.match(icons, /"hub":/)
})

test('033 hub: a first look speaks of the last day, and the opening stays at most three short sentences', () => {
  const { openingLine } = loadClient().shape
  const at = (h) => new Date(NOW - h * 3600e3).toISOString().replace(/\.\d{3}Z$/, 'Z')
  const items = [
    { at: at(1), kind: 'reply', words: 'reply', app_id: '2026-12-10-acme-analyst', company: 'Acme', role: 'Analyst', actor: 'Hax, from your mail' },
    { at: at(2), kind: 'staged', words: 'staged', app_id: '2026-12-15-example-co-cleaner', company: 'Example Co', role: 'Cleaner', actor: 'Hax' },
    { at: at(3), kind: 'rejection', words: 'rejection', app_id: '2026-12-01-b-porter', company: 'B', role: 'Porter', actor: 'Hax, from your mail' },
    { at: at(3), kind: 'rejection', words: 'rejection', app_id: '2026-12-01-c-porter', company: 'C', role: 'Porter', actor: 'Hax, from your mail' },
    { at: at(5), kind: 'scored', words: 'SKIP', app_id: '2026-12-15-d-dev', company: 'D', role: 'Dev', actor: 'Hax' },
    { at: at(6), kind: 'contact_found', words: 'recruiter', contact_id: 'p1', name: 'Pat', company: 'E', actor: 'Hax' },
    { at: at(40), kind: 'scored', words: 'APPLY', app_id: '2026-12-14-old-role', company: 'Old', role: 'Role', actor: 'Hax' },
  ]
  const first = plain(openingLine({ hub: { items }, lastSeen: 0, now: NOW }))
  assert.equal(first.state, 'changed')
  assert.match(first.text, /^In the last day, /)
  assert.ok(first.sentences.length <= 3, first.text)
  assert.doesNotMatch(first.text, / and .* and .* and /, 'no run-on list of ands')
  assert.doesNotMatch(first.text, /Old, Role/, 'a first look does not reach back past the last day')
  assert.match(first.text, /wrote back/, 'a reply leads the opening')
  const quiet = plain(openingLine({ hub: { items }, lastSeen: NOW - 1000, now: NOW, watch: { next_run_when: '20:00' } }))
  assert.equal(quiet.state, 'quiet')
  assert.match(quiet.text, /Nothing new since you looked/)
})

test('UI-2 dashboard: greeting, pipeline rings, mail donut, watch and signals are real shapes', () => {
  const { greetingLine, pipeline, mailCard, watchCard, signalTiles, trailVisual, shortDay } = loadClient().shape
  const morning = plain(greetingLine(new Date('2026-12-17T08:00:00Z'), 'Ada'))
  assert.equal(morning.greeting, 'Good morning, Ada')
  assert.equal(morning.day, 'Thursday 17 December')
  assert.equal(plain(greetingLine(new Date('2026-12-17T22:00:00Z'), 'Ada')).greeting, 'Good evening, Ada')
  assert.equal(plain(greetingLine(new Date('2026-12-17T14:00:00Z'), '')).greeting, 'Good afternoon')
  assert.equal(shortDay('2026-12-16T21:29:11Z'), '16 Dec')

  const pipe = plain(pipeline({ tabs: [
    { id: 'new', count: 23 }, { id: 'worth', count: 3 }, { id: 'ready', count: 0 }, { id: 'sent', count: 74 }, { id: 'back', count: 4 }, { id: 'later', count: 21 }, { id: 'aside', count: 301 },
  ] }))
  assert.deepEqual(pipe.tiles.map((t) => [t.id, t.value]), [['found', 23], ['answer', 3], ['sent', 74], ['replies', 4]])
  assert.equal(pipe.total, 104)
  assert.equal(pipe.later, 21)
  assert.equal(pipe.aside, 301)
  assert.ok(Math.abs(pipe.tiles[0].share - 23 / 104) < 1e-9)
  const asked = plain(pipeline({ tabs: [{ id: 'new', count: 33 }, { id: 'worth', count: 2 }, { id: 'ready', count: 3 }] }, [{ stage: 'packed' }, { stage: 'packed' }, { stage: 'checked' }, { stage: 'checked' }]))
  assert.deepEqual([asked.tiles[1].value, asked.tiles[1].sub], [4, '2 ready to send'], 'the number is the Jobs page\'s own, never the unchecked finds')

  const mail = plain(mailCard(
    { gmail_client_ready: true, accounts: [{ provider: 'gmail', connected: true, needs_reconnect: false, synced_at: '2026-12-16T21:29:11Z', records: 864 }] },
    { total: { read: 864, tied: 85, unsorted: 83 } },
  ))
  assert.equal(mail.connected, true)
  assert.equal(mail.status, 'Connected')
  assert.equal(mail.lastRead, '16 Dec 21:29')
  assert.deepEqual(mail.segments.map((s) => [s.key, s.value]), [['tied', 85], ['sort', 83], ['bulk', 696]])
  assert.equal(mail.segments.reduce((n, s) => n + s.value, 0), mail.read, 'the donut sums to the messages read')
  assert.equal(plain(mailCard({ gmail_client_ready: false, accounts: [] }, null)).status, 'Not set up')

  const watch = plain(watchCard({ last_day: '2026-12-16', last_run_when: '21:29', next_run_when: '20:00', last_found: 7, read: { boards: 284 }, configured: true }, new Date('2026-12-17T10:00:00Z')))
  assert.equal(watch.lastWhen, '16 Dec 21:29')
  assert.equal(watch.nextWhen, '20:00')
  assert.equal(watch.boards, 284)

  const signals = plain(signalTiles({
    jobs: { tabs: [{ id: 'new', count: 23 }, { id: 'worth', count: 3 }, { id: 'ready', count: 0 }, { id: 'sent', count: 74 }, { id: 'back', count: 4 }] },
    network: { overdue: 25, people: 36 }, events: { events: [] },
    mail: { gmail_client_ready: true, accounts: [{ provider: 'gmail', connected: true, needs_reconnect: false, synced_at: '2026-12-16T21:29:11Z', records: 864 }] },
    watch: { last_day: '2026-12-16', last_run_when: '21:29', next_run_when: '20:00', last_found: 7, read: { boards: 284 } },
    contacts: 36, now: new Date('2026-12-17T10:00:00Z'),
  }))
  assert.deepEqual(signals.map((s) => s.key), ['jobs', 'people', 'events', 'mail', 'watch'])
  assert.equal(signals[0].value, '3 want your answer')
  assert.equal(signals[1].value, '25 overdue')
  assert.equal(signals[2].value, 'None soon')
  assert.equal(signals[3].value, 'Connected')
  assert.equal(signals[4].value, 'Next 20:00')

  assert.equal(plain(trailVisual('reply')).icon, 'mail')
  assert.equal(plain(trailVisual('rejection')).tone, 'muted')
})

test('047 hub: the hero shows Hax\'s headline when it holds, else the top need in its own words, and the greeting follows the clock', () => {
  const { heroGreeting, heroContent, comingUp } = loadClient().shape
  const at = Date.parse('2026-12-21T15:00:00Z')
  assert.equal(heroGreeting(at, 'Ada', 0).greeting, 'Good afternoon, Ada')
  assert.equal(heroGreeting(at, 'Ada', at - 30 * 60000).greeting, 'Welcome back, Ada')
  assert.equal(heroGreeting(at, 'Ada', at - 3 * 3600000).greeting, 'Good afternoon, Ada')
  assert.equal(heroGreeting(Date.parse('2026-12-21T19:00:00Z'), 'Ada', 0).greeting, 'Good evening, Ada')
  const needs = [{ id: 'action:a', title: 'Brightline Studio closes tomorrow', say: 'It is packed and waiting for your go-ahead.', app_id: '2026-12-20-brightline' }, { id: 'action:b', title: 'Thank Priya' }]
  const hax = plain(heroContent({ foryou: { headline: { about: 'action:a', headline: 'Brightline closes tomorrow.', line: 'It is packed.', actions: [{ kind: 'need', label: 'Look at it', target: 'action:a' }] } }, needs }))
  assert.equal(hax.source, 'hax')
  assert.equal(hax.headline, 'Brightline closes tomorrow.')
  assert.equal(hax.more, 1)
  const fallback = plain(heroContent({ foryou: { headline: null }, needs }))
  assert.equal(fallback.source, 'app')
  assert.equal(fallback.headline, 'Brightline Studio closes tomorrow', 'the top need in its own words')
  assert.deepEqual(fallback.actions.map((a) => a.kind), ['need'])
  assert.equal(plain(heroContent({ foryou: null, needs: [] })).about, 'clear')
  assert.equal(plain(heroContent({ foryou: null, needs, approvals: 1 })).about, 'approvals', 'an approval leads when Hax has not written')
  const coming = plain(comingUp({ events: { events: [{ name: 'Careers fair', date: '2026-12-23' }, { name: 'Far away', date: '2027-02-01' }] }, needs: [{ id: 'n', title: 'Interview', due: '2026-12-22', app_id: '2026-12-01-x' }], now: at }))
  assert.deepEqual(coming.map((r) => r.title), ['Interview', 'Careers fair'])
  assert.equal(coming[0].day, 'Tue')
})

test('047 hub: the search shows its pace from the last two weeks of real events, this week against last', () => {
  const { weekMovement } = loadClient().shape
  const now = Date.parse('2026-12-21T15:00:00Z')
  const items = [
    { kind: 'watch', day: '2026-12-21', found: 15 },
    { kind: 'staged', day: '2026-12-20' },
    { kind: 'submitted', day: '2026-12-12' }, { kind: 'submitted', day: '2026-12-10' },
    { kind: 'reply', day: '2026-12-11' },
    { kind: 'submitted', day: '2026-11-30' },
  ]
  const m = plain(weekMovement(items, now))
  assert.equal(m.days.length, 14)
  assert.equal(m.days[13].today, true)
  assert.deepEqual(m.week, { found: 15, packed: 1, sent: 0, replies: 0 })
  assert.deepEqual(m.last, { found: 0, packed: 0, sent: 2, replies: 1 }, 'an event older than two weeks is left out')
  assert.equal(m.sentence, 'This week: 1 packed. Last week: 2 sent, 1 reply.')
  assert.deepEqual(m.byTile, { found: 15, answer: 1, sent: 0, replies: 0 })
  assert.equal(plain(weekMovement([], now)).sentence, 'No applications or replies in the last two weeks.')
})

test('047 S3: a Needs you card keeps its reminders behind More and says why it matters, not a repeated label', () => {
  const ny = readFileSync(join(DIR, 'app', 'v3', 'NeedsYou.jsx'), 'utf8')
  for (const word of ['Remind me tomorrow', 'Remind me next week', 'Put it away until I bring it back']) assert.ok(ny.includes(`'${word}'`), word)
  assert.doesNotMatch(ny, /Accept offer|Decline offer/, '047: no button that looks like it answers the employer')
  assert.doesNotMatch(ny, />Snooze</, 'no separate Snooze')
  assert.doesNotMatch(ny, /\['Urgent' : null, item\.source_word/, 'no Urgent · source · kind line on every card')
  assert.match(ny, /export function needWhy\(/)
  const brief = readFileSync(join(DIR, 'app', 'v3', 'brief.js'), 'utf8')
  assert.match(brief, /Reading your search…/, 'the hero never says nothing waits before it has looked')
})

test('047: a Needs you card shows at most two answers, Hax\'s own first, and the rest wait behind More', async () => {
  const { needActions, needWords } = await import('../hj-shell/app/v3/need-actions.js')
  const mail = { title: 'Answer the offer from Jane', say: 'Offer from Jane, 22 Dec.', app_id: 'a', mail: { kind: 'offer' }, answers: [
    { label: 'Done', reply: 'Done.', primary: false }, { label: 'Open the email', open: 'https://x', primary: false }, { label: 'Help me reply', reply: 'Help.', primary: true }] }
  const plain = needActions(mail)
  assert.deepEqual(plain.main.map((a) => a.label), ['Help me reply', 'Open the email'])
  assert.deepEqual(plain.more.map((a) => a.menu), ['I have dealt with this'])
  assert.equal(plain.offer, true)
  const framed = { ...mail, framed: { ask: 'Take the evening shift?', why: 'It clashes with Exampleco8 on Tuesdays.', options: [{ label: 'Ask for other days', reply: 'Ask.' }, { label: 'Stay with Exampleco8', reply: 'Stay.' }] } }
  assert.deepEqual(needWords(framed), { title: 'Take the evening shift?', say: 'It clashes with Exampleco8 on Tuesdays.' })
  assert.deepEqual(needActions(framed).main.map((a) => [a.label, a.primary]), [['Ask for other days', true], ['Stay with Exampleco8', false]])
  assert.equal(needActions(framed).more.length, 3, 'nothing is lost')
  assert.equal(needActions({ title: 'x', answers: [{ label: 'Later', op: { name: 'later' }, primary: false }] }).main.length, 1, 'a card is never left without an answer')
  assert.equal(needActions({ title: 'x', answers: [] }).offer, false)
})

test('047: Coming up has closing dates, says what is late, and late follow-ups are counted', () => {
  const { comingUp, followUps } = loadClient().shape
  const now = Date.parse('2026-12-21T15:00:00Z')
  const jobs = [
    { app_id: 'a', company: 'Brightline', role: 'Porter', closes: '2026-12-22T23:59:00Z' },
    { app_id: 'b', company: 'Harlow', role: 'Clerk', closes: '2026-12-19' },
    { app_id: 'c', company: 'Opal', role: 'Tutor', closes: '2027-02-01' }, { app_id: 'd', company: 'Fern', role: 'Baker', closes: null },
  ]
  const rows = plain(comingUp({ jobs, needs: [{ id: 'n', title: 'Send the form back', due: '2026-12-20' }, { id: 'old', title: 'Long gone', due: '2026-12-01' }], now }))
  assert.deepEqual(rows.map((r) => [r.title, r.day, r.detail]), [['Send the form back', 'Due yesterday', ''], ['Brightline, Porter', 'Closes tomorrow', '']])
  assert.deepEqual(rows[1].link, { type: 'job', appId: 'a' })
  const planned = plain(comingUp({ plan: { next: [
    { at: '2026-12-22T09:00:00Z', label: 'Send the form', who: 'you', strategy: 's1' },
    { at: '2026-12-22T10:00:00Z', label: 'Search for roles', who: 'hax', strategy: 's1' },
  ] }, now }))
  assert.deepEqual(planned.map((r) => [r.title, r.detail]), [['Send the form', '09:00, yours to do']], 'Hax internal steps stay out of the margin')
  const people = [{ id: '1', group: 'due', due: '2026-12-21' }, { id: '2', group: 'stale', due: '2026-12-01' }, { id: '3', group: 'stale', due: '2026-12-02' }, { id: '4', group: 'waiting', due: '2026-12-25' }]
  assert.deepEqual(plain(followUps(people)), { shown: [{ id: '1', group: 'due', due: '2026-12-21' }], late: 2 })
  assert.deepEqual(plain(followUps(people.slice(1))), { shown: [], late: 2 }, 'nothing due this week still says there are late ones')
})

test('059 brief: the opening is deterministic, the top decision uses only real fields, and the sections hold one fixed order', () => {
  const { briefOpening, briefDecision, briefDecisions, briefSections, searchLine, marginDates } = loadClient().shape
  assert.deepEqual(plain(briefOpening({})), { state: 'clear', headline: 'Nothing needs you right now.' })
  assert.deepEqual(plain(briefOpening({ planReady: true })), { state: 'clear', headline: 'Your first plan is ready.' })
  assert.equal(plain(briefOpening({ reading: true })).state, 'reading')
  assert.equal(plain(briefOpening({ failed: true })).state, 'failed')
  assert.doesNotMatch(plain(briefOpening({ failed: true })).headline, /Nothing needs you|0/)

  const need = {
    id: 'today:offer-1', kind: 'offer', title: 'An offer from Example Co', say: 'Evening Cleaner', app_id: '2026-12-20-example',
    job_next: 'Offer received; decide with Hax', urgent_why: 'Offer not answered', due: '2026-12-22',
  }
  const now = plain(briefDecision({ needs: [need] }))
  assert.equal(now.kind, 'need')
  assert.equal(now.id, 'today:offer-1')
  assert.equal(now.appId, '2026-12-20-example')
  assert.equal(now.title, 'An offer from Example Co')
  assert.equal(now.lead, 'Evening Cleaner')
  assert.deepEqual(now.facts.map((f) => f.label), ['Where it stands', 'Why now', 'Due'])
  assert.equal(now.facts[2].value, '22 Dec')
  assert.equal('pay' in now, false, 'no invented pay field')

  const bare = plain(briefDecision({ needs: [{ id: 'n', title: 'A question from Hax' }] }))
  assert.equal(bare.title, 'A question from Hax')
  assert.equal(bare.lead, '')
  assert.deepEqual(bare.facts, [], 'a bare need does not grow facts')
  assert.equal(bare.appId, null)

  const closes = plain(briefDecision({ needs: [{ id: 'closing', title: 'A role closing soon', say: 'Closes Sun 3 Jan.', due: '2027-01-03', app_id: '2026-12-20-closing' }] }))
  assert.equal(closes.title, 'One role closes 3 Jan')
  assert.equal(closes.lead, 'A role closing soon.')
  assert.deepEqual(closes.facts, [], 'the closing line is not repeated as a Due fact')
  const roleCloses = plain(briefDecision({ needs: [{ id: 'closing2', title: 'A role closing soon', say: 'The role closes Sun 3 Jan.', due: '2027-01-03', app_id: '2026-12-20-closing2' }] }))
  assert.deepEqual(roleCloses.facts, [], 'a close written mid-sentence still settles the Due fact')
  const withJob = plain(briefDecision({
    needs: [{ id: 'closing3', title: 'A role closing soon', say: 'Closes Sun 3 Jan.', due: '2027-01-03', app_id: '2026-12-20-closing3' }],
    jobs: [{ app_id: '2026-12-20-closing3', place: 'London', pay: '12 to 14 an hour', found: { when: '31 Dec', via_label: 'From you' } }],
  }))
  assert.deepEqual(withJob.facts, [
    { label: 'Where', value: 'London' },
    { label: 'Pay', value: '12 to 14 an hour' },
  ], 'real job facts fill the ledger when the need has fewer than three of its own; the found date stays out of the decision')

  assert.equal(plain(briefDecision({ needs: [{ id: 'x', title: 'Put away', put_away: true }], approvals: [] })), null)
  const approval = plain(briefDecision({ needs: [], approvals: [{ id: 'req-1' }] }))
  assert.equal(approval.kind, 'approval')
  assert.equal(approval.id, 'req-1')
  assert.equal(approval.title, 'One approval to read and decide')
  assert.equal(approval.lead, '')
  assert.equal('req-1', approval.id)
  const send = plain(briefDecision({ needs: [], approvals: [], sends: [{ request_id: 'send-1', state: 'sending', payload: { employer: 'Example Co' } }] }))
  assert.equal(send.kind, 'send')
  assert.equal(send.id, 'send-1')
  assert.equal(send.title, 'A send card for Example Co needs your attention')
  assert.equal(send.lead, '')
  assert.equal(plain(briefDecision({ needs: [], approvals: [], sends: [{ request_id: 'read-only', state: 'yes' }] })), null, 'a send card that needs nothing is not a decision')
  assert.equal(plain(briefDecision({ needs: [], approvals: [] })), null)

  const queue = plain(briefDecisions({
    needs: [{ id: 'n1', title: 'First need', say: 'Now.' }, { id: 'n2', title: 'Second need' }],
    approvals: [{ id: 'a1' }],
    sends: [{ request_id: 's1', state: 'sending', payload: { employer: 'Example Co' } }],
  }))
  assert.deepEqual(queue.map((s) => `${s.kind}:${s.id}`), ['need:n1', 'need:n2', 'approval:a1', 'send:s1'], 'every attention item is a billboard slide, in queue order')
  assert.deepEqual(plain(briefDecision({ needs: [{ id: 'n1', title: 'First need' }, { id: 'n2', title: 'Second need' }] })).id, 'n1', 'the top decision is still the first item')

  assert.deepEqual(plain(briefSections({})), [])
  assert.deepEqual(plain(briefSections({ liveRuns: 1 })), ['next'], 'live work renders when a run is live')
  assert.deepEqual(plain(briefSections({ hasActivity: true })), ['moved'], 'activity renders when there is something real')
  assert.deepEqual(plain(briefSections({ hasSearch: true })), ['search'], 'search renders when there is a real line')
  assert.deepEqual(plain(briefSections({ liveRuns: 1, hasActivity: true, hasSearch: true })), ['next', 'moved', 'search'], 'the order is fixed')
  assert.deepEqual(plain(briefSections({ hasSearch: true, hasActivity: true })), ['moved', 'search'], 'freshness never moves a section')

  assert.deepEqual(plain(searchLine({ tiles: [{ value: 2 }, { value: 3 }, { value: 0 }, { value: 0 }] })),
    { text: '2 new finds are waiting for a look.', link: { type: 'jobs', tab: 'new' } })
  assert.equal(plain(searchLine({ tiles: [{ value: 0 }, { value: 1 }] })).text, '1 role wants your answer.')
  assert.equal(plain(searchLine({ tiles: [{ value: 0 }, { value: 0 }, { value: 2 }, { value: 1 }] })).text, '2 sent, 1 reply.')
  assert.equal(plain(searchLine({ tiles: [{ value: 0 }, { value: 0 }, { value: 0 }, { value: 0 }], later: 3 })).text, '3 roles are kept for later.')
  assert.equal(plain(searchLine({ tiles: [], move: { sentence: 'No applications or replies in the last two weeks.' } })).text, 'No applications or replies in the last two weeks.')
  assert.equal(plain(searchLine({})), null)
  assert.deepEqual(plain(marginDates({
    coming: [{ key: 'closes:a', link: { type: 'job', appId: 'a' } }, { key: 'need:n1', link: { type: 'needs' } }, { key: 'event:e', link: { type: 'network' } }],
    current: { kind: 'need', id: 'n1', appId: 'a' },
  })).map((r) => r.key), ['event:e'], 'the current decision is not repeated in the margin')
  assert.deepEqual(plain(marginDates({ coming: [{ key: 'need:n2' }], current: { kind: 'need', id: 'n1' } })).map((r) => r.key), ['need:n2'])
})

test('059 For you: the brief uses real reads and real stops, not a local feed or a gate breakdown', () => {
  const hub = source('v3/Hub.jsx')
  const css = source('v3/hub.css')
  for (const needle of [
    'briefOpening(', 'briefDecisions(', 'briefSections(', 'Open Needs you', 'searchLine(', 'What changed',
    'marginDates(', 'Around the next few days', 'Still due', 'liveSessions', 'inboxBlocks(', 'block.label',
    'openNeeds(', 'runStop(', 'readSeen(', 'writeSeen(',
    'weekMovement(', 'searchNews(', 'foldItems(', 'trailVisual(', 'rowDestination(', 'rowView(',
    'freshAll', 'comingFailed', 'TypedDate',
  ]) assert.ok(hub.includes(needle), `Hub.jsx carries ${needle}`)
  for (const gone of ['addChange', 'gateReasons', 'did not get through', 'hub-stage', 'hub-pace', 'hub-brief-open', 'Hax is still here', 'Your first plan is ready', 'heroContent(', 'bb-pager', 'Ask Hax about this', 'What Hax has so far', 'more decision',
    'Your next useful step', 'What Hax is doing', 'The evidence, in words', 'Since you last looked', 'What changed, and why it matters', 'Your search, in words.', 'Nothing is sent, submitted or approved', 'one clear next step', 'Getting a lead ready means', 'Recruiter lead from',
    'hub-now', 'hub-people', 'hub-lead', 'loadLeads', 'leadRows', 'setActive', 'paused', 'queueKey', 'bb-cursor', 'mailCard', 'watchCard', 'showWatch', 'showMail', '7000',
    'hub-margin-team', 'hub-faces', 'hub-status', 'teamRoster', 'waysFrom', 'data.team?.agents', 'Hax is following your plan']) {
    assert.ok(!hub.includes(gone), `Hub.jsx no longer carries ${gone}`)
  }
  assert.ok(!hub.includes('Hax&apos;s brief') && !hub.includes("Hax's brief"), 'the separate Hax brief section is removed')
  assert.ok(!css.includes('.hub-brief-open'), 'the removed brief section has no CSS left')
  assert.ok(!css.includes('\u2014') && !hub.includes('\u2014'), 'no em dashes in the brief')
  assert.match(css, /font-family: var\(--font-display\)/)
  assert.match(css, /max-width: 760px/)
  assert.match(css, /\.hub-search-line/)
  assert.ok(!css.includes('.hub-now') && !css.includes('.hub-lead'), 'the removed Now and People CSS is gone')
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(css), 'the brief uses tokens, not literal colours')
  assert.ok(!hub.includes('Mara') && !hub.includes('Iris'), 'no prototype agents are carried into the product page')
})

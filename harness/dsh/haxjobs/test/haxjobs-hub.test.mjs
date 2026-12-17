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
      item({ at: '2026-12-16T11:00:00Z', kind: 'rejection', actor: 'Hax, from your mail', company: 'Sodexo', role: 'Cleaner', words: 'rejection' }),
      item({ at: '2026-12-16T10:30:00Z', kind: 'rejection', actor: 'Hax, from your mail', company: 'Best Connection', role: 'Cleaner', words: 'rejection' }),
      item({ at: '2026-12-16T10:00:00Z', kind: 'rejection', actor: 'Hax, from your mail', company: 'Mitie', role: 'Cleaner', words: 'rejection' }),
      item({ app_id: '2026-12-14-acme-ai', at: '2026-12-16T09:00:00Z', company: 'Acme', role: 'AI Engineer', words: 'MAYBE' }),
      item({ app_id: '2026-12-14-ocs-cleaner', at: '2026-12-16T08:00:00Z', kind: 'staged', company: 'OCS Group', role: 'Cleaner', words: 'staged' }),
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
  assert.ok(links.some((l) => l.type === 'job' && l.appId === '2026-12-14-ocs-cleaner'))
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
    item({ at: '2026-12-16T11:00:00Z', kind: 'rejection', actor: 'Hax, from your mail', company: 'Sodexo', role: 'Cleaner', words: 'rejection' }),
    item({ at: '2026-12-16T10:40:00Z', kind: 'rejection', actor: 'Hax, from your mail', company: 'Best Connection', role: 'Cleaner', words: 'rejection' }),
    item({ at: '2026-12-16T10:20:00Z', kind: 'rejection', actor: 'Hax, from your mail', company: 'Mitie', role: 'Cleaner', words: 'rejection' }),
    item({ at: '2026-12-16T09:00:00Z', kind: 'rejection', actor: 'Hax', company: 'Other Co', role: 'Cleaner', words: 'rejection' }),
    item({ at: '2026-12-16T08:00:00Z', kind: 'rejection', actor: 'Hax, from your mail', company: 'Late Co', role: 'Cleaner', words: 'rejection' }),
  ]))
  assert.equal(rows.length, 3, 'same kind, same actor, within the hour folds; another actor or later does not')
  const folded = plain(rowView(rows[0]))
  assert.equal(folded.title, '3 employers said no')
  assert.equal(folded.detail, 'Sodexo, Best Connection, Mitie')
  assert.equal(folded.actor, 'Hax, from your mail')
  assert.equal(rows[0].count, 3)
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
    item({ at: '2026-12-16T11:00:00Z', kind: 'rejection', actor: 'Hax', app_id: '2026-12-14-sodexo-cleaner', company: 'Sodexo', role: 'Cleaner', words: 'rejection' }),
  ]))
  const rowOf = (kind) => rows.find((r) => r.kind === kind)
  assert.deepEqual(plain(rowDestination(rowOf('scored'))), { type: 'job', appId: '2026-12-14-acme-ai' })
  assert.deepEqual(plain(rowDestination(rowOf('contact_found'))), { type: 'network' })
  assert.deepEqual(plain(rowDestination(rowOf('watch'))), { type: 'watch' })
  assert.deepEqual(plain(rowDestination(rowOf('rejection'))), { type: 'job', appId: '2026-12-14-sodexo-cleaner' })
  const folder = plain(foldItems([
    item({ at: '2026-12-16T11:00:00Z', kind: 'rejection', actor: 'Hax', company: 'Sodexo', role: 'Cleaner', words: 'rejection' }),
    item({ at: '2026-12-16T10:30:00Z', kind: 'rejection', actor: 'Hax', company: 'Mitie', role: 'Cleaner', words: 'rejection' }),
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
  for (const needle of ['V3Frame title="For you"', 'place="hub"', 'openingLine(', 'haxjobs:open-needs', 'haxjobs:open-notifications', 'haxjobs:ask-hax',
    'sessionRows(', 'leadSessionId(', 'teamRoster(', 'waysFrom(', 'tracksFrom(', 'openJob(', 'setJobTab(', 'openWatch(',
    'openDeskRun(', 'openDeskWork(', 'readSeen(', 'writeSeen(', 'visibilitychange', 'Show earlier', 'block.label',
    'Running now', 'Since you last looked', 'Where things stand', 'refAttrs(', 'askDetail(', 'data.hub', 'RadarArt', 'signalTiles(', 'pipeline(', 'mailCard(']) {
    assert.ok(hub.includes(needle), `Hub.jsx carries ${needle}`)
  }
  assert.match(source('v3/hub.js'), /what you had already seen/)
  assert.match(css, /font-family: var\(--font-display\)/)
  assert.match(css, /max-width: 760px/)
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(css), 'hub.css uses tokens, not literal colours')
  assert.ok(!hub.includes('\u2014') && !css.includes('\u2014'), 'no em dashes in the hub')
  assert.match(ask, /haxjobs:ask-hax/)
  assert.match(ask, /sheet\.stay === true/)
  assert.match(ask, /showUndo\(\{ text: 'Sent to Hax\.'/)
  assert.match(ask, /goPlace\('hj-hax'\)/)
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
    { at: at(2), kind: 'staged', words: 'staged', app_id: '2026-12-15-ocs-cleaner', company: 'OCS', role: 'Cleaner', actor: 'Hax' },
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

test('UI-2 dashboard: greeting, pipeline rings, mail donut, watch, signals and radar tokens are real shapes', () => {
  const { greetingLine, pipeline, mailCard, watchCard, signalTiles, radarTokens, trailVisual, shortDay } = loadClient().shape
  const morning = plain(greetingLine(new Date('2026-12-17T08:00:00Z'), 'Sam'))
  assert.equal(morning.greeting, 'Good morning, Sam')
  assert.equal(morning.day, 'Thursday 17 December')
  assert.equal(plain(greetingLine(new Date('2026-12-17T22:00:00Z'), 'Sam')).greeting, 'Good evening, Sam')
  assert.equal(plain(greetingLine(new Date('2026-12-17T14:00:00Z'), '')).greeting, 'Good afternoon')
  assert.equal(shortDay('2026-12-16T21:29:11Z'), '16 Dec')

  const pipe = plain(pipeline({ tabs: [
    { id: 'new', count: 23 }, { id: 'worth', count: 3 }, { id: 'ready', count: 0 }, { id: 'sent', count: 74 }, { id: 'back', count: 4 }, { id: 'later', count: 21 }, { id: 'aside', count: 301 },
  ] }))
  assert.deepEqual(pipe.tiles.map((t) => [t.id, t.value]), [['decide', 26], ['ready', 0], ['sent', 74], ['replies', 4]])
  assert.equal(pipe.total, 104)
  assert.equal(pipe.later, 21)
  assert.equal(pipe.aside, 301)
  assert.ok(Math.abs(pipe.tiles[0].share - 26 / 104) < 1e-9)
  assert.equal(pipe.tiles[1].share, 0, 'a zero count has an empty ring, no invented share')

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
  assert.equal(signals[0].value, '26 to decide')
  assert.equal(signals[1].value, '25 overdue')
  assert.equal(signals[2].value, 'None soon')
  assert.equal(signals[3].value, 'Connected')
  assert.equal(signals[4].value, 'Next 20:00')

  const tokens = plain(radarTokens({
    hubItems: [
      { at: '2026-12-16T21:40:00Z', kind: 'rejection', company: 'Healx', role: 'Software Engineer', app_id: '2026-11-05-healx' },
      { at: '2026-12-16T21:39:00Z', kind: 'scored', company: 'Healx', role: 'Other', app_id: '2026-11-05-healx-2' },
      { at: '2026-12-16T21:38:00Z', kind: 'reply', company: 'OCS Group', role: 'Cleaner', app_id: '2026-12-16-ocs' },
    ],
    foryou: { counts: { unread: 22 } }, notifUnread: 17,
    mail: { gmail_client_ready: true, accounts: [{ provider: 'gmail', connected: true, synced_at: '2026-12-16T21:29:11Z', records: 864 }] },
    activity: { total: { read: 864, tied: 85, unsorted: 83 } },
    watch: { last_found: 7 }, contacts: 36,
  }))
  assert.deepEqual(tokens.filter((t) => t.type === 'role').map((t) => t.initials), ['HE', 'OG'], 'distinct companies only')
  assert.equal(tokens.find((t) => t.id === 'notifications').count, 17, 'the notification unread count, not all unread')
  assert.equal(tokens.find((t) => t.id === 'people').count, 36)
  assert.equal(tokens.find((t) => t.id === 'mail').count, 85)
  assert.equal(plain(trailVisual('reply')).icon, 'mail')
  assert.equal(plain(trailVisual('rejection')).tone, 'muted')
})

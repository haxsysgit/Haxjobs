// Plan 012.5 slices 2 to 4: human mode in the tool server, against a fake LinkedIn page, with no Chrome. The
// clock and the waits are the test's own, so the pace is checked exactly and nothing sleeps. Proofs 1, 3 and 4.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { writePerson } from '../../../hj/test/helpers.mjs'
import { createBrowserServer } from '../lib/server.mjs'
import { createHuman, checkPace, highSites, checkOf, searchOf, DEFAULT_REGISTRY } from '../lib/human.mjs'
import { HUMAN_DOMAINS } from '../extension/core.js'
import { fakeBrowser } from './fake-page.mjs'

const REGISTRY = JSON.parse(readFileSync(DEFAULT_REGISTRY, 'utf8'))
const LI = 'https://www.linkedin.com/search/results/people/?keywords=ai%20recruiter'
const work = mkdtempSync(join(tmpdir(), 'hax-human-'))
test.after(() => rmSync(work, { recursive: true, force: true }))

test('056: the human command reads the saved time zone, not UK time', () => {
  const base = mkdtempSync(join(tmpdir(), 'hax-human-zone-'))
  try {
    const home = join(base, 'home')
    const person = join(home, 'people', 'sample')
    mkdirSync(join(person, 'campaign'), { recursive: true })
    writePerson(person)
    writeFileSync(join(person, 'campaign', 'settings.json'), JSON.stringify({
      schema: 'hax.settings/1',
      place: { time_zone: 'Pacific/Auckland', country: 'New Zealand', currency: 'NZD' },
    }, null, 2) + '\n')
    const bin = join(import.meta.dirname, '..', 'bin', 'human.mjs')
    const out = execFileSync(process.execPath, [bin, 'open-hours', 'linkedin', '--until', '23:59'], {
      cwd: person, env: { ...process.env, HOME: base, HAXJOBS_HOME: home }, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
    })
    assert.match(out, /Pacific\/Auckland/)
    assert.doesNotMatch(out, /\bUK\b/)
  } finally { rmSync(base, { recursive: true, force: true }) }
})

// A registry whose LinkedIn pace is the real one, with any field replaced.
const registryWith = (change = (p) => p) => ({ sites: REGISTRY.sites.map((s) => (s.platform === 'linkedin' ? { ...s, pace: change(structuredClone(s.pace)) } : s)) })

function linkedIn(url = LI) {
  const log = []
  const page = { pageId: 7, url, title: 'Search | LinkedIn', selected: true }
  const tree = () => ({ ref: 'root', role: 'RootWebArea', name: page.title, props: { url: page.url }, children: [
    { ref: 'jane', role: 'link', name: 'Jane Doe, Talent Partner', props: {}, children: [] },
    { ref: 'connect', role: 'button', name: 'Connect', props: {}, children: [] },
    { ref: 'send', role: 'button', name: 'Send', props: {}, children: [] },
    { ref: 'submitapp', role: 'button', name: 'Submit application', props: {}, children: [] },
    { ref: 'note', role: 'textbox', name: 'Add a note', props: { value: 'old text' }, children: [] },
    { ref: 'empty', role: 'textbox', name: 'Search', props: {}, children: [] },
    { ref: 'box', role: 'checkbox', name: 'Remember me', props: { checked: false }, children: [] },
  ] })
  const backend = {
    pages: async () => [{ ...page }],
    snapshot: async () => ({ url: page.url, title: page.title, root: tree() }),
    click: async (id, ref, o) => { log.push(['click', ref, o]); if (ref === 'jane') { page.url = 'https://www.linkedin.com/in/jane-doe/'; page.title = 'Jane Doe | LinkedIn' } },
    hover: async (id, ref, o) => { log.push(['hover', ref, o]) },
    typeText: async (id, text, submit, o) => { log.push(['type', text, submit, o]) },
    pressKey: async (id, k, o) => { log.push(['key', k, o]) },
    navigate: async (id, o) => { log.push(['nav', o]); if (o.url) page.url = o.url; return { url: page.url, title: page.title } },
    newPage: async (o) => { log.push(['new', o]); page.url = o.url; return { pageId: 7 } },
    fill: async (...a) => { log.push(['fill', ...a]) },
    evaluate: async () => ({ value: 1 }),
    consoleMessages: async () => [],
    upload: async () => {},
  }
  return { backend, log, page }
}

let dirNo = 0
function setup({ registry = REGISTRY, at = '2026-11-17T12:00:00Z', url, dir = join(work, `d${++dirNo}`) } = {}) {
  const clock = { t: Date.parse(at) }
  const waits = []
  const policy = registry === REGISTRY ? { browser: { sites: { linkedin: { owner_presses: ['^submit( application)?$'] } } } } : null
  const human = createHuman({ registry, dir, now: () => new Date(clock.t), sleep: async (ms) => { waits.push(ms); clock.t += ms }, random: () => 0.5, policy })
  const fake = linkedIn(url)
  const server = createBrowserServer({ backend: fake.backend, human })
  const call = async (name, args = {}) => {
    const r = await server.call(name, { pageId: 7, ...args })
    return { ...r, text: r.content.filter((c) => c.type === 'text').map((c) => c.text).join('\n') }
  }
  const uid = async (label) => (await call('take_snapshot')).text.match(new RegExp(`uid=(\\S+) \\S+ "${label}`))[1]
  const state = () => JSON.parse(readFileSync(join(dir, readdirSync(dir).find((f) => f.startsWith('human-'))), 'utf8'))
  return { ...fake, call, uid, clock, waits, dir, state, human }
}

test('S2: every high site in the registry has a sound pace block, and the extension knows the same domains', () => {
  assert.deepEqual(checkPace(REGISTRY), [])
  assert.deepEqual([...HUMAN_DOMAINS].sort(), highSites(REGISTRY).flatMap((s) => s.domains).sort())
  const broken = registryWith((p) => { delete p.caps.day.profiles; p.gap_ms = [5, 1]; return p })
  const problems = checkPace(broken)
  assert.ok(problems.some((m) => /caps\.day\.profiles/.test(m)), problems.join('; '))
  assert.ok(problems.some((m) => /gap_ms/.test(m)))
  assert.ok(checkPace({ sites: [{ platform: 'x', bot_sensitivity: 'high' }] })[0].includes('needs a pace block'))
})

test('S3: tools a person has no equivalent of are refused on a high site, with the reason, and logged', async () => {
  const s = setup()
  for (const [tool, args] of [['list_console_messages', {}], ['upload_file', { uid: 'x', filePaths: ['C:/x.pdf'] }]]) {
    const r = await s.call(tool, args)
    assert.equal(r.isError, true, tool)
    assert.match(r.text, new RegExp(`${tool} refused: .*human mode`))
  }
  assert.ok(s.state().events.filter((e) => e.kind === 'refused').length >= 2)
  // Plan 045: no script runs in human mode; source checks cannot stop aliasing or reflection.
  s.backend.evaluate = async (id, o) => { s.log.push(['eval', o]); return { value: 3 } }
  for (const fn of [
    '() => document.querySelectorAll("li").length',
    '() => document.querySelector("button").click()',
    '(el) => { el.value = "x" }',
    '() => fetch("/voyager/api")',
    '() => document.querySelector("form").requestSubmit()',
    '() => eval("1 + 1")',
    '() => { const d = document; return d.title }',
  ]) {
    const r = await s.call('evaluate_script', { function: fn })
    assert.equal(r.isError, true, fn)
    assert.match(r.text, /off in human mode/, fn)
  }
  assert.equal(s.log.filter((l) => l[0] === 'eval').length, 0, 'no script reached the page in human mode')
})

test('S3: on a low site nothing changes (a page script still runs, fill still pastes)', async () => {
  const backend = fakeBrowser()
  const human = createHuman({ registry: REGISTRY, dir: join(work, 'low') })
  const server = createBrowserServer({ backend, human })
  const r = await server.call('evaluate_script', { pageId: 101, function: '() => document.title' })
  assert.equal(r.isError, false, r.content[0].text)
})

test('S3: fill on a high site clicks the field, clears it with Ctrl+A and Backspace, and types key by key; it never pastes', async () => {
  const s = setup()
  const r = await s.call('fill', { uid: await s.uid('Add a note'), value: 'Hi Jane' })
  assert.equal(r.isError, false, r.text)
  assert.match(r.text, /key by key, in human mode/)
  assert.deepEqual(s.log.map((l) => l[0] === 'key' ? `key ${l[1]}` : l[0]), ['click', 'key Control+a', 'key Backspace', 'type'])
  const typed = s.log.find((l) => l[0] === 'type')
  assert.equal(typed[1], 'Hi Jane')
  assert.deepEqual(typed[3].human.typing.gap_ms, [40, 120], 'faster, still key by key (owner, 2026-11-17)')
  assert.ok(s.log.every((l) => l[0] !== 'fill'))
  // an empty field is not cleared first; a checkbox is clicked, not set by script
  await s.call('fill', { uid: await s.uid('Search'), value: 'ai recruiter' })
  await s.call('fill', { uid: await s.uid('Remember me'), value: 'true' })
  assert.deepEqual(s.log.slice(4).map((l) => l[0] === 'key' ? `key ${l[1]}` : l[0]), ['click', 'type', 'click'])
})

test('S3: a button the site lists as the owner\'s is refused; Connect and a profile link are clicked with human input', async () => {
  // The shared registry carries no owner-press choices now: high sites default to the owner pressing Send and Submit,
  // and a person's pack narrows that (the live pack lets the agent send LinkedIn notes but keeps Submit).
  assert.equal(REGISTRY.sites.find((x) => x.platform === 'linkedin').pace.owner_presses, undefined, 'no owner-press choice baked into the shared registry')
  const liDefault = highSites(REGISTRY).find((x) => x.platform === 'linkedin')
  assert.ok(liDefault.pace.owner_presses.some((r) => new RegExp(r, 'i').test('Send')), 'safe default: owner presses Send')
  assert.ok(liDefault.pace.owner_presses.some((r) => new RegExp(r, 'i').test('Submit application')), 'safe default: owner presses Submit')
  const liPerson = highSites(REGISTRY, { browser: { sites: { linkedin: { owner_presses: ['^submit( application)?$'] } } } }).find((x) => x.platform === 'linkedin')
  assert.ok(!liPerson.pace.owner_presses.some((r) => new RegExp(r, 'i').test('Send')), 'the person policy can make Send the agent\'s')
  const s = setup({ registry: registryWith((p) => ({ ...p, owner_presses: ['^send( now| invitation| without a note| message)?$'] })) })
  const send = await s.call('click', { uid: await s.uid('Send') })
  assert.equal(send.isError, true)
  assert.match(send.text, /owner's to press/)
  const c = await s.call('click', { uid: await s.uid('Connect') })
  assert.equal(c.isError, false, c.text)
  assert.ok(s.log[0][2].human, 'the click carries the human input settings')
  await s.call('click', { uid: await s.uid('Jane Doe') })
  await s.call('take_snapshot') // a page is counted as viewed when it is read (live run, 2026-11-17)
  const counts = s.state().counts.linkedin.day
  assert.equal(counts.profiles, 1)
  assert.equal(counts.page_views, 2, 'the search page and the profile')
  assert.equal(counts.searches, 1)
  assert.equal(counts.actions, 2)
})

test('S0 P0-8: human mode refuses Enter and submit keys through press_key and type_text, and guards Submit clicks', async () => {
  const s = setup()
  const before = s.log.length
  for (const key of ['Enter', 'Return', 'NumpadEnter', 'Shift+Enter', 'Control+Enter', 'Meta+Enter', 'enter']) {
    const r = await s.call('press_key', { key })
    assert.equal(r.isError, true, key)
    assert.match(r.text, /submit key|never presses Enter/)
  }
  for (const submitKey of ['Enter', 'Control+Enter', 'Tab']) {
    const r = await s.call('type_text', { text: 'hello', submitKey })
    assert.equal(r.isError, true, submitKey)
    assert.match(r.text, /does not press a key|submit key/)
  }
  assert.equal(s.log.length, before, 'no key or type reached the page')
  assert.ok(s.state().events.some((e) => e.kind === 'refused' && /submit key/.test(e.reason ?? '')))
  // A non-submit key still goes through key by key at the site's pace.
  const tab = await s.call('press_key', { key: 'Tab' })
  assert.equal(tab.isError, false, tab.text)
  assert.equal(s.log.at(-1)[0], 'key')
  assert.equal(s.log.at(-1)[1], 'Tab')
  // The same owner-press guard covers a click on the Submit control.
  const click = await s.call('click', { uid: await s.uid('Submit application') })
  assert.equal(click.isError, true)
  assert.match(click.text, /owner's to press/)
  assert.equal(s.log.filter((l) => l[0] === 'click').length, 0, 'the owner\'s button is never clicked')
})

test('Plan 045: human mode refuses every script, including cookie, reflected and title reads', async () => {
  const s = setup()
  for (const fn of [
    '() => document["cookie"]',
    '() => document?.[\'cookie\']',
    '() => window["localStorage"]',
    '() => document["coo" + "kie"]',
    '() => Reflect.get(document, "cookie")',
    '() => Object.getOwnPropertyDescriptor(document, "cookie")',
    '() => document.title',
  ]) {
    const r = await s.call('evaluate_script', { function: fn })
    assert.equal(r.isError, true, fn)
    assert.match(r.text, /off in human mode/, fn)
  }
  assert.equal(s.log.filter((l) => l[0] === 'eval').length, 0)
})

test('S0 P0-8: page-touching tools without their own handler are gated on high sites, not passed through', async () => {
  const backend = fakeBrowser()
  const dir = join(work, 'gating')
  const clock = { t: Date.parse('2026-11-17T12:00:00Z') }
  const human = createHuman({ registry: REGISTRY, dir, now: () => new Date(clock.t), sleep: async (ms) => { clock.t += ms }, random: () => 0.5 })
  const server = createBrowserServer({ backend, human })
  const call = async (name, args = {}) => {
    const r = await server.call(name, args)
    return { ...r, text: r.content.filter((c) => c.type === 'text').map((c) => c.text).join('\n') }
  }
  const opened = await call('new_page', { url: 'https://www.linkedin.com/search/results/people/?keywords=test' })
  assert.equal(opened.isError, false, opened.text)
  const pageId = Number(opened.text.match(/^(\d+): .*\[selected\]$/m)?.[1])
  // wait_for now runs through its human handler and reports the page check.
  const wait = await call('wait_for', { pageId, text: ['Name*'] })
  assert.equal(wait.isError, false, wait.text)
  // A screenshot is a read, but it still goes through the human page check and stops on a check page.
  backend.tabs.get(pageId).title = 'Security Verification | LinkedIn'
  const shot = await server.call('take_screenshot', { pageId })
  assert.equal(shot.isError, false)
  assert.match(shot.content.filter((c) => c.type === 'text').map((c) => c.text).join('\n'), /STOP: human mode stopped linkedin for today/)
  const state = JSON.parse(readFileSync(join(dir, readdirSync(dir).find((f) => f.startsWith('human-'))), 'utf8'))
  assert.ok(state.stops.linkedin, 'the check page stopped the site')
  // handle_dialog is routed through the gate, not the generic handler: after a stop it refuses.
  backend.tabs.get(pageId).dialog = 'Are you sure?'
  const dialog = await call('handle_dialog', { pageId, action: 'dismiss' })
  assert.equal(dialog.isError, true)
  assert.match(dialog.text, /stopped linkedin for today/)
})

test('S3: only listed URLs are opened directly; a search page is, and counts as a search', async () => {
  const s = setup()
  const company = await s.call('navigate_page', { url: 'https://www.linkedin.com/company/example-agency/people/' })
  assert.equal(company.isError, true)
  assert.match(company.text, /get there by clicking/)
  const search = await s.call('navigate_page', { url: 'https://www.linkedin.com/search/results/companies/?keywords=ai%20recruitment' })
  assert.equal(search.isError, false, search.text)
  assert.equal(s.state().counts.linkedin.day.searches, 1)
  // back is a person's move too
  assert.equal((await s.call('navigate_page', { type: 'back' })).isError, false)
})

test('S2: actions wait the gap and the reading time of the last snapshot', async () => {
  const s = setup()
  await s.call('click', { uid: await s.uid('Connect') })
  s.waits.length = 0
  const snap = await s.call('take_snapshot')
  const words = snap.text.split(/\s+/).length
  await s.call('click', { uid: await s.uid('Connect') })
  const waited = s.waits.reduce((a, b) => a + b, 0)
  assert.ok(waited >= 500, `waited ${waited} ms between actions`)
  assert.ok(waited >= Math.min(4000, (words / 100) * 600) - 1)
})

test('S2: the caps hold across a restart, read from disk', async () => {
  const dir = join(work, 'caps')
  const registry = registryWith((p) => { p.caps.day.page_views = 2; return p })
  const a = setup({ registry, dir })
  for (const q of ['one', 'two']) assert.equal((await a.call('navigate_page', { url: `https://www.linkedin.com/search/results/people/?keywords=${q}` })).isError, false)
  const b = setup({ registry, dir, at: new Date(a.clock.t + 60000).toISOString() }) // a new server and helper
  const third = await b.call('navigate_page', { url: 'https://www.linkedin.com/search/results/people/?keywords=three' })
  assert.equal(third.isError, true)
  assert.match(third.text, /daily cap for page views on linkedin is reached \(2\)/)
})

test('S2: outside the hours, and after half an hour of actions, the next action is refused with when it may go', async () => {
  const late = setup({ at: '2026-11-17T22:30:00Z' })
  const r = await late.call('click', { uid: await late.uid('Connect') })
  assert.match(r.text, /only between 8:00 and 22:00 UTC time; it is 22:30/)
  // the owner's one-off exception opens the night, and only until the time given
  late.human.openHours('all', '23:00', 'owner', 'live test')
  assert.equal((await late.call('click', { uid: await late.uid('Connect') })).isError, false)
  late.clock.t = Date.parse('2026-11-17T23:05:00Z')
  assert.match((await late.call('click', { uid: await late.uid('Connect') })).text, /only between 8:00 and 22:00/)
  const s = setup()
  for (let i = 0; i < 400 && !s.clock.done; i++) {
    const c = await s.call('hover', { uid: await s.uid('Connect') })
    if (c.isError) { assert.match(c.text, /a break: 30 minutes of actions on linkedin; the next action is allowed from 12:3\d UTC time/); s.clock.done = true }
    s.clock.t += 30000
  }
  assert.ok(s.clock.done, `a break was called: ${JSON.stringify(s.state()).slice(0, 400)} ${new Date(s.clock.t).toISOString()}`)
})

test('S4: a check page stops the site for the rest of the day; the owner clears it; the next day starts clean', async () => {
  const s = setup()
  s.page.url = 'https://www.linkedin.com/checkpoint/challenge/AgF'
  s.page.title = 'Security Verification | LinkedIn'
  const snap = await s.call('take_snapshot')
  assert.match(snap.text, /STOP: human mode stopped linkedin for today/)
  s.page.url = LI
  s.page.title = 'Search | LinkedIn' // the owner has dealt with the check
  const next = await s.call('click', { uid: '1_1' })
  assert.equal(next.isError, true)
  assert.match(next.text, /stopped linkedin for today .* The owner clears it/)
  assert.equal(s.state().stops.linkedin.url, 'https://www.linkedin.com/checkpoint/challenge/AgF')
  assert.ok(s.human.clear('linkedin', 'owner'))
  assert.equal((await s.call('click', { uid: await s.uid('Connect') })).isError, false)
  // a stop the owner has not cleared ends at midnight in the saved zone
  const t = setup({ dir: join(work, 'days') })
  t.page.title = 'Security Verification | LinkedIn'
  await t.call('take_snapshot')
  const tomorrow = setup({ dir: join(work, 'days'), at: '2026-11-18T09:00:00Z' })
  assert.equal((await tomorrow.call('click', { uid: await tomorrow.uid('Connect') })).isError, false)
})

test('S4: check pages are told from their address and words, not from a job advert that mentions a CAPTCHA', () => {
  assert.ok(checkOf({ url: 'https://www.linkedin.com/authwall?trk=x' }))
  assert.ok(checkOf({ url: 'https://uk.indeed.com/jobs', title: 'Just a moment...' }))
  assert.ok(checkOf({ url: 'https://www.linkedin.com/feed/', text: "Let's do a quick security check" }))
  assert.ok(checkOf({ url: 'https://www.linkedin.com/feed/', text: 'Let’s do a quick security check' }), 'a curly apostrophe too')
  assert.ok(checkOf({ url: 'https://www.linkedin.com/mynetwork/', text: "You've reached the weekly invitation limit" }))
  const advert = 'About the job\n' + 'We build products. '.repeat(120) + 'Experience with reCAPTCHA integration is a plus.'
  assert.equal(checkOf({ url: 'https://www.linkedin.com/jobs/view/1/', title: 'AI Engineer | LinkedIn', text: advert }), null)
})

test('S2: opening postings from one search counts one search, not one per posting (live Indeed run, 2026-11-17)', async () => {
  const a = searchOf('https://uk.indeed.com/jobs?q=AI+Engineer&l=London')
  assert.equal(searchOf('https://uk.indeed.com/jobs?q=AI+Engineer&l=London&vjk=d9860ad89bd1314f'), a)
  assert.notEqual(searchOf('https://uk.indeed.com/jobs?q=Python&l=London'), a)
  assert.equal(searchOf('https://www.linkedin.com/in/jane-doe/'), null)
  const s = setup({ url: 'https://uk.indeed.com/jobs?q=AI+Engineer&l=London' })
  await s.call('take_snapshot')
  for (const vjk of ['a1', 'b2', 'c3']) { s.page.url = `https://uk.indeed.com/jobs?q=AI+Engineer&l=London&vjk=${vjk}`; await s.call('take_snapshot') }
  const day = s.state().counts.indeed.day
  assert.equal(day.searches, 1)
  assert.equal(day.page_views, 4)
})

test('a change to the registry applies without a restart (2026-11-22: Send made the agent\'s while the server ran)', async () => {
  const { writeFileSync: write, utimesSync } = await import('node:fs')
  const file = join(work, 'live-registry.json')
  write(file, JSON.stringify(REGISTRY))
  const h = createHuman({ registryPath: file, dir: join(work, `live${++dirNo}`) })
  const li = () => h.siteOf('https://www.linkedin.com/feed/')
  const before = li().pace.owner_presses
  write(file, JSON.stringify(registryWith((p) => ({ ...p, owner_presses: ['^only this$'] }))))
  utimesSync(file, new Date(), new Date(Date.now() + 5000))
  assert.notDeepEqual(li().pace.owner_presses, before)
  assert.deepEqual(li().pace.owner_presses, ['^only this$'])
  assert.equal(h.sites.find((x) => x.platform === 'linkedin').pace.owner_presses[0], '^only this$')
})

test('caps given as a range draw a number for each day and each hour, kept on disk, so no day stops at the same count (owner, 2026-11-22)', async () => {
  const dir = join(work, 'ranges')
  const registry = registryWith((p) => { p.caps.day.searches = [14, 29]; p.caps.hour.searches = [3, 5]; p.caps.hour.actions = 120; return p })
  assert.deepEqual(checkPace(registry), [])
  let r = 0.99
  const human = createHuman({ registry, dir, now: () => new Date('2026-11-17T12:10:00Z'), random: () => r })
  const li = human.sites.find((s) => s.platform === 'linkedin')
  const first = human.capsNow(li)
  assert.equal(first.day.searches, 29)
  assert.equal(first.hour.searches, 5)
  assert.equal(first.hour.actions, li.pace.caps.hour.actions, 'a plain number stays as it is')
  r = 0 // a later draw would differ, but the day's and the hour's are kept
  const again = createHuman({ registry, dir, now: () => new Date('2026-11-17T12:50:00Z'), random: () => r })
  assert.equal(again.capsNow(li).day.searches, 29)
  assert.equal(again.capsNow(li).hour.searches, 5)
  const nextHour = createHuman({ registry, dir, now: () => new Date('2026-11-17T13:05:00Z'), random: () => r })
  assert.equal(nextHour.capsNow(li).hour.searches, 3, 'a new hour draws again')
  assert.equal(nextHour.capsNow(li).day.searches, 29)
  // the gate refuses at the drawn number
  for (let i = 0; i < 3; i++) nextHour.count(li, ['searches'], { acted: false })
  assert.throws(() => nextHour.gate(li, ['searches']), /hourly cap for searches on linkedin is reached \(3\)/)
})

test('a cap range must be [low, high] with low no more than high', () => {
  const problems = checkPace(registryWith((p) => { p.caps.day.searches = [30, 14]; return p }))
  assert.ok(problems.some((m) => /caps\.day\.searches/.test(m)), problems.join('; '))
})

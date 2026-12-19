// Plan 017a S3: hj-data, the host half that answers the page's reads by running four read-only hj commands.
// Written before the code. Floor 1: every write command is refused by name, and the four reads run with --json.
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { Readable } from 'node:stream'
import { test } from 'node:test'
import { READS, ROUTE, PAPERS, JOB_TABS, planRead, runRead, readRole, readStory, guard, makeResource, parseAnswer, makeAnswer, readDocuments, readCv, readCvPdf, readLibrary, makeCvRoute, makeCvLint, parseCvLint, CV_LINT_ROUTE, parseOp, opArgs, makeOp, runHj, OP_CALLER, makeCreator, ensureTrackPreset, trackPresetId, trackPersona, trackAgentBrief, registerTrackPresets, runWatchSweep, runMailForWatch, makeWatchRoute, startWatchScheduler, WATCH_ROUTE, agentOptionsFrom, parseDocument, makeDocument, DOCUMENT_ROUTE, makeCredential, CREDENTIAL_ROUTE, browserStatusFrom, BROWSER_ROUTE, MAIL_CONNECT_TIMEOUT_MS, opTimeoutMs, foryouStateFromLines, pendingQuestionNeeds, joinForyou, readForyou, activeQuestionOf, buildQuestionAnswers, FORYOU_OPS, questionOptions, serviceOf, MORNING_EVENT, HOME_ROUTE, validMorningId, morningIdFor, readMorning, morningFileExists, sessionHasMorning, sessionTurnIsOpen, homeCandidates, homeSessionOf, appendMorning, createMorningKeeper, attachMorningHost, makeHomeNote, scrubForUi } from '../hj-data/index.js'

const ROOT = resolve(import.meta.dirname, '..', '..', '..', '..')
import { writePerson } from '../../../../hj/test/helpers.mjs'

/** A throwaway app home with a valid person workspace under people/test (Plan 041 P0-4). */
function sessionWorkspace() {
  const home = mkdtempSync(join(tmpdir(), 'hj-session-ws-'))
  const dir = join(home, 'people', 'test')
  mkdirSync(dir, { recursive: true })
  writePerson(dir)
  const previous = process.env.HAXJOBS_HOME
  process.env.HAXJOBS_HOME = home
  return {
    home,
    dir,
    done() {
      if (previous === undefined) delete process.env.HAXJOBS_HOME
      else process.env.HAXJOBS_HOME = previous
      rmSync(home, { recursive: true, force: true })
    },
  }
}

test('exactly twenty-four reads (today 2026-12-01, onboarding Plan 021, profile Plan 029, profiles saves holds C2, modelling C4, needs Plan 016, mail Plan 011.5, foryou Plan 032 S2, morning Plan 032 S3, jobs watch_inbox Plan 032 S4, agencies events Network, wayin Plan 034, hub Plan 033 stream B, mail_permissions Gmail connector and mail_people mail_activity M3 places 16 Dec), each an hj command ending in --json', () => {
  assert.deepEqual(Object.keys(READS).sort(), ['agencies', 'brief', 'events', 'foryou', 'holds', 'hub', 'jobs', 'mail', 'mail_activity', 'mail_people', 'mail_permissions', 'modelling', 'morning', 'needs', 'next', 'onboarding', 'people', 'profile', 'profiles', 'saves', 'status', 'today', 'watch_inbox', 'wayin'])
  assert.deepEqual(planRead('brief'), ['brief', '--json'])
  assert.deepEqual(planRead('next'), ['next', '--json'])
  assert.deepEqual(planRead('status'), ['timeline', 'status', '--json'])
  assert.deepEqual(planRead('people'), ['contact', 'show', '--json'])
  assert.deepEqual(READS.agencies, ['agency', 'list', '--json'])
  assert.deepEqual(planRead('agencies'), ['agency', 'list', '--json'])
  assert.deepEqual(READS.events, ['events', 'list', '--json'])
  assert.deepEqual(planRead('events'), ['events', 'list', '--json'])
  assert.deepEqual(READS.wayin, ['way', 'show', '--json'])
  assert.deepEqual(planRead('wayin'), ['way', 'show', '--json'])
  assert.deepEqual(planRead('onboarding'), ['onboard', 'view', '--json'])
  assert.deepEqual(planRead('profile'), ['model', 'view', '--json'])
  assert.deepEqual(planRead('profiles'), ['profile', 'list', '--json'])
  assert.deepEqual(planRead('saves'), ['save', 'list', '--json'])
  assert.deepEqual(planRead('holds'), ['hold', 'list', '--json'])
  assert.deepEqual(planRead('needs'), ['onboard', 'needs', '--json'])
  assert.deepEqual(planRead('modelling'), ['modelling', 'show', '--json'])
  assert.deepEqual(planRead('mail'), ['mail', 'accounts', '--json'])
  assert.deepEqual(planRead('mail_permissions'), ['mail', 'permissions', '--json'])
  assert.deepEqual(planRead('mail_people'), ['mail', 'people', '--json'])
  assert.deepEqual(planRead('mail_activity'), ['mail', 'activity', '--json'])
  assert.deepEqual(planRead('foryou'), ['foryou', '--json'])
  assert.deepEqual(planRead('morning', { id: '2026-12-14' }), ['morning', '--json', '--id', '2026-12-14'])
  assert.equal(planRead('morning'), null)
  assert.equal(planRead('morning', { id: '2026-1-1' }), null)
  assert.deepEqual(READS.jobs, ['jobs', '--json'])
  assert.deepEqual(READS.watch_inbox, ['watch', 'inbox', '--json'])
  assert.deepEqual(READS.hub, ['hub', '--json'])
  assert.deepEqual(planRead('jobs'), ['jobs', '--json'])
  assert.deepEqual(planRead('watch_inbox'), ['watch', 'inbox', '--json'])
  assert.deepEqual(planRead('hub'), ['hub', '--json'])
})

test('every write command, and anything unknown, is refused by name', () => {
  for (const q of ['timeline add', 'timeline', 'mail apply', 'mail live', 'mail sync', 'contact stage', 'contact add', 'bank add',
    'bank set', 'bank seen', 'log', 'handoff', 'pack', 'fill record', 'site set', 'source check', 'tidy', 'try', 'brief --yes',
    'next; rm -rf /', '', undefined, '__proto__', 'constructor', 'toString']) {
    assert.equal(planRead(q), null, String(q))
  }
})

test('runRead runs node hj/bin/hj.mjs from the repo root with a timeout, and parses the JSON', async () => {
  const calls = []
  const exec = async (file, args, opts) => { calls.push({ file, args, opts }); return { stdout: '{"steps":[]}' } }
  const out = await runRead('next', { root: '/r', exec })
  assert.deepEqual(out, { steps: [] })
  assert.equal(calls.length, 1)
  assert.equal(calls[0].file, process.execPath)
  assert.deepEqual(calls[0].args, ['/r/hj/bin/hj.mjs', 'next', '--json'])
  assert.equal(calls[0].opts.cwd, '/r')
  assert.ok(calls[0].opts.timeout > 0 && calls[0].opts.timeout <= 60000)
  await assert.rejects(runRead('timeline add', { root: '/r', exec }), /not a read/)
  assert.equal(calls.length, 1, 'a refused read never runs')
})

test('guard: only this server, from the page itself', () => {
  const req = (headers) => new Request('http://placeholder/haxjobs/read?q=next', { headers })
  assert.equal(guard(req({ host: '127.0.0.1:3181' }), { port: 3181 }), null)
  assert.equal(guard(req({ host: 'localhost:3181', 'sec-fetch-site': 'same-origin', origin: 'http://localhost:3181' }), { port: 3181 }), null)
  assert.match(guard(req({ host: 'evil.example:3181' }), { port: 3181 }), /host/)
  assert.match(guard(req({ host: '127.0.0.1:9999' }), { port: 3181 }), /host/)
  assert.match(guard(req({ host: '127.0.0.1:3181', origin: 'http://evil.example' }), { port: 3181 }), /origin/)
  assert.match(guard(req({ host: '127.0.0.1:3181', 'sec-fetch-site': 'cross-site' }), { port: 3181 }), /cross-site/)
})

test('the resource answers JSON for a read, 400 for anything else, 403 for a stranger, and never caches', async () => {
  const resource = makeResource({ port: 3181, read: async (q) => ({ q }) })
  const get = (q, host = '127.0.0.1:3181') => resource(new Request(`http://placeholder${ROUTE}?q=${encodeURIComponent(q)}`, { headers: { host } }))
  const ok = await get('people')
  assert.equal(ok.status, 200)
  assert.equal(ok.headers.get('cache-control'), 'no-store')
  assert.equal(ok.headers.get('access-control-allow-origin'), null)
  assert.deepEqual(await ok.json(), { ok: true, q: 'people', data: { q: 'people' } })
  assert.equal((await get('timeline add')).status, 400)
  assert.equal((await get('next', 'evil.example:3181')).status, 403)
})

test('a failing read is a 500 with the reason, not a crash', async () => {
  const resource = makeResource({ port: 3181, read: async () => { throw new Error('hj exited 2') } })
  const res = await resource(new Request(`http://placeholder${ROUTE}?q=next`, { headers: { host: '127.0.0.1:3181' } }))
  assert.equal(res.status, 500)
  assert.match((await res.json()).error, /hj exited 2/)
})

test('scrubForUi drops private keys and scrubs emails and phone runs while keeping dates, links and names', () => {
  const out = scrubForUi({
    name: 'Rebecca Green', role: 'Talent Partner',
    phone: '020 8852 7494', email: 'rebecca@xelix.example', raw_email: 'raw@xelix.example',
    profile_url: 'https://www.linkedin.com/in/rebecca',
    nested: [{ account: 'MyAdecco (someone@example.com)', mobile: '07700 900123', keep: 'Call 020 7946 0958 or someone@example.com on 2026-11-30' }],
    calls: [{ answered_by: 'Jo 07700 900123', said: 'call back' }],
    linkedin_url: 'https://www.linkedin.com/in/someone',
    profileUrl: 'https://www.linkedin.com/in/someone-else',
    migrated_from: { professional_url: 'https://www.linkedin.com/company/acme/', next_action: 'Hold; same as c02' },
    link: 'https://www.eventbrite.co.uk/e/example-2026-tickets-1286011839029',
  })
  assert.equal(out.name, 'Rebecca Green')
  assert.equal(out.role, 'Talent Partner')
  assert.equal('phone' in out, false)
  assert.equal('email' in out, false)
  assert.equal('raw_email' in out, false)
  assert.equal('profile_url' in out, false)
  assert.equal('account' in out.nested[0], false)
  assert.equal('mobile' in out.nested[0], false)
  assert.equal('answered_by' in out.calls[0], false)
  assert.equal('linkedin_url' in out, false)
  assert.equal('profileUrl' in out, false)
  assert.equal('migrated_from' in out, false)
  assert.doesNotMatch(JSON.stringify(out), /@|020 7946|020 8852|07700/)
  assert.match(out.nested[0].keep, /2026-11-30/)
  assert.equal(out.link, 'https://www.eventbrite.co.uk/e/example-2026-tickets-1286011839029')
})

test('the resource answers q=people, q=agencies and q=events as saved: the UI is the person\'s own (2026-12-15)', async () => {
  const people = { contacts: [{
    id: '2026-11-22-xelix-rebecca-green', name: 'Rebecca Green', role: 'Talent Partner', company: 'Xelix',
    kind: 'in_house_recruiter', profile_url: 'https://www.linkedin.com/in/rebecca',
    phone: '020 8852 7494', phones: ['07700 900123'], email: 'rebecca@xelix.example', emails: ['two@xelix.example'],
    raw_email: 'raw@xelix.example', raw_emails: ['rawtwo@xelix.example'],
    found: { via: 'people_search', reason: 'Reach her on rebecca@xelix.example or 020 8852 7494; named in the posting', on: '2026-11-22' },
    connected: false, apps: [], stage: 'requested', messages_without_reply: 1,
    history: [{ stage: 'found', at: '2026-11-22T18:45:55Z' }, { stage: 'requested', at: '2026-11-23T10:00:00Z' }],
    next: { action: 'wait for the acceptance', due: '2026-12-08' },
  }] }
  const agencies = [{
    id: 'adecco-barking', agency: 'Adecco', branch: 'Barking', desks: ['cleaning', 'facilities'],
    phone: '020 8594 9225', email: 'barking@adecco.example', checked_at: '2026-11-30', checked_url: 'https://www.adecco.example/barking',
    registration: { status: 'started', account: 'MyAdecco (someone@example.com)', step: 'Step 3 of 6', documents_asked: ['passport'] },
    calls: [{ date: '2026-11-30', answered_by: 'Jo 07700 900123', said: 'Call 020 7946 0958 tomorrow', next_step: 'ring back' }],
    put_forward: ['2026-11-28-blue-arrow-dbs-kitchen-porter'],
  }]
  const events = { file: 'campaign/events/upcoming.md', exists: true, events: [{
    id: '2026-12-09-ai-good-company', date: '2026-12-09', date_text: 'Wed 9 Dec 2026', time: '10:00 to 12:00',
    name: 'AI + Good Company', venue: 'Founders and Coders offices, London',
    link: 'https://luma.com/anrn9b4a', listing: 'https://allai.events/event/ai--good-company-2',
    speakers: ['Jane Doe'], sponsors: ['Acme'], hiring: 'No hiring stated', hires: false,
    why: 'Write to jane@example.com or ring 07700 900123', details: 'Run by Codefully, found on 2026-11-27',
    cost: 'Free', found_via: 'the watch tower', found_on: '2026-11-27', slug: 'ai-good-company', folder: null, files: [],
  }] }
  const reads = { people, agencies, events }
  const resource = makeResource({ port: 3181, read: async (q) => reads[q] })
  const get = (q) => resource(new Request(`http://placeholder${ROUTE}?q=${encodeURIComponent(q)}`, { headers: { host: '127.0.0.1:3181' } }))

  const peopleRes = await get('people')
  assert.equal(peopleRes.status, 200)
  const pRaw = await peopleRes.text()
  assert.match(pRaw, /rebecca@xelix\.example/)
  assert.match(pRaw, /020 8852 7494/)
  const pOut = JSON.parse(pRaw).data.contacts[0]
  assert.equal(pOut.name, 'Rebecca Green')
  assert.equal(pOut.role, 'Talent Partner')
  assert.equal(pOut.company, 'Xelix')
  assert.equal(pOut.stage, 'requested')
  assert.equal(pOut.messages_without_reply, 1)
  assert.equal(pOut.next.due, '2026-12-08')
  assert.equal(pOut.history.length, 2)
  assert.match(pOut.found.reason, /named in the posting/)
  for (const key of ['phone', 'email', 'profile_url']) assert.equal(key in pOut, true, key)

  const agencyRes = await get('agencies')
  assert.equal(agencyRes.status, 200)
  const aRaw = await agencyRes.text()
  assert.match(aRaw, /020 8594 9225/)
  const aOut = JSON.parse(aRaw).data[0]
  assert.equal(aOut.agency, 'Adecco')
  assert.equal(aOut.branch, 'Barking')
  assert.deepEqual(aOut.desks, ['cleaning', 'facilities'])
  assert.equal(aOut.registration.status, 'started')
  assert.equal(aOut.registration.step, 'Step 3 of 6')
  assert.equal('account' in aOut.registration, true)
  assert.equal(aOut.calls.length, 1)
  assert.equal(aOut.calls[0].date, '2026-11-30')
  assert.deepEqual(aOut.put_forward, ['2026-11-28-blue-arrow-dbs-kitchen-porter'])
  for (const key of ['phone', 'email']) assert.equal(key in aOut, true, key)

  const eventsRes = await get('events')
  assert.equal(eventsRes.status, 200)
  const eRaw = await eventsRes.text()
  assert.match(eRaw, /jane@example\.com/)
  const eOut = JSON.parse(eRaw).data.events[0]
  assert.equal(eOut.name, 'AI + Good Company')
  assert.equal(eOut.date, '2026-12-09')
  assert.equal(eOut.link, 'https://luma.com/anrn9b4a')
  assert.equal(eOut.listing, 'https://allai.events/event/ai--good-company-2')
  assert.deepEqual(eOut.speakers, ['Jane Doe'])
  assert.deepEqual(eOut.sponsors, ['Acme'])
  assert.equal(eOut.hiring, 'No hiring stated')
  assert.equal(eOut.hires, false)
  assert.match(eOut.why, /Write to/)
  assert.match(eOut.details, /2026-11-27/)
  assert.equal(eOut.cost, 'Free')
  assert.equal(eOut.found_on, '2026-11-27')

  assert.equal((await get('timeline add')).status, 400)
})

test('live: hj next --json from the real campaign parses and leaves the timeline as it was', async () => {
  const timeline = join(ROOT, 'campaign', 'timeline.jsonl')
  const before = readFileSync(timeline, 'utf8')
  const out = await runRead('next', { root: ROOT })
  assert.ok(Array.isArray(out.steps))
  assert.equal(readFileSync(timeline, 'utf8'), before)
})

test('the bundle mounts hj-data by file path with the person folder and the code pinned, and injects webServer and agents', async () => {
  const mod = await import('../hj-data/index.js')
  assert.deepEqual(mod.inject, ['webServer', 'agents', 'agentPresets', 'permissionPresets', 'sessionTitle', 'workspaceRegistry', 'agentDefaultModel'])
  const patch = readFileSync(join(import.meta.dirname, '..', 'cordis.patch.yml'), 'utf8')
  assert.match(patch, /- id: hj-data\n\s+name: file:\/\/.*\/harness\/dsh\/haxjobs\/hj-data\/index\.js\n\s+config:\n(?:\s*#[^\n]*\n)*\s+root: !!js /)
  assert.match(patch, /- id: hj-data\n(?:[\s\S]*?)\n\s+code: \//)
})

// Plan 017g slice 2: one role's papers for the canvas, by a fixed list of names.
test('017g: readRole returns the papers that exist, in the fixed order, with words for names', async () => {
  const files = { 'fit.md': 'why', 'SEND.md': 'what', 'posting.md': 'advert', 'notes.txt': 'never' }
  const reads = []
  const readFile = async (p) => { reads.push(p); const f = p.split('/').at(-1); if (!(f in files)) { const e = new Error('ENOENT'); e.code = 'ENOENT'; throw e } return files[f] }
  const out = await readRole('2026-11-30-incident-founders-associate-product', { root: '/r', readFile })
  assert.equal(out.app_id, '2026-11-30-incident-founders-associate-product')
  assert.deepEqual(out.papers.map((p) => p.name), ['SEND.md', 'fit.md', 'posting.md'])
  assert.deepEqual(out.papers.map((p) => p.label), ['What goes out', 'Why it fits', 'The advert'])
  const papers = reads.filter((p) => p !== '/r/campaign/timeline.jsonl')
  assert.equal(reads.length - papers.length, 1, 'the timeline is read once, for the story')
  assert.ok(papers.every((p) => p.startsWith('/r/campaign/applications/2026-11-30-incident-founders-associate-product/')))
  const packFiles = ['assess/score.json', 'pack/cv-plan.json', 'draft/plan.json', 'draft/company.json', 'draft/read.json']
  assert.ok(papers.every((p) => PAPERS.some((x) => p.endsWith('/' + x.name)) || packFiles.some((x) => p.endsWith('/' + x))), 'only the fixed names are read')
})

// Plan 017j S5: a role object shows where the role stands, from its own timeline lines, corrections honoured.
test('017j: readStory keeps only this role, takes a correction, drops a voided line and names the role', async () => {
  const id = '2026-12-01-kroo-backend-engineer'
  const T = [
    { ts: '2026-12-01T09:00:00Z', event: 'role/scored', app_id: id, company: 'Kroo', role: 'Backend Engineer', url: 'https://x/y', verdict: 'APPLY', score: 7 },
    { ts: '2026-12-01T09:01:00Z', event: 'role/scored', app_id: '2026-12-01-kroo-backend-engineer-two', company: 'Other' },
    { ts: '2026-12-02T10:00:00Z', event: 'application/submitted', app_id: id, treatment: 'T1' },
    { ts: '2026-12-03T10:00:00Z', event: 'response/received', app_id: id, kind: 'acknowledged' },
    { ts: '2026-12-03T11:00:00Z', event: 'timeline/corrected', app_id: id, corrects_ts: '2026-12-03T10:00:00Z', corrects_event: 'response/received', set: { kind: 'interview' } },
    { ts: '2026-12-04T10:00:00Z', event: 'strategy/observed', app_id: id },
    { ts: '2026-12-04T11:00:00Z', event: 'timeline/corrected', app_id: id, corrects_ts: '2026-12-04T10:00:00Z', corrects_event: 'strategy/observed', void: true },
  ].map((e) => JSON.stringify(e)).join('\n') + '\nnot json\n'
  const out = await readStory(id, { root: '/r', readFile: async () => T })
  assert.equal(out.company, 'Kroo')
  assert.equal(out.role, 'Backend Engineer')
  assert.equal(out.url, 'https://x/y')
  assert.deepEqual(out.story.map((e) => e.event), ['role/scored', 'application/submitted', 'response/received'])
  assert.equal(out.story[2].kind, 'interview', 'the correction is taken')
  assert.equal(out.story[0].verdict, 'APPLY')
  assert.equal(out.story[0].company, undefined, 'only the story fields are kept')
  const none = await readStory(id, { root: '/r', readFile: async () => { const e = new Error('ENOENT'); e.code = 'ENOENT'; throw e } })
  assert.deepEqual(none, { company: null, role: null, url: null, story: [] })
})

test('017g: readRole refuses a bad id before reading anything, and cuts a paper at 200 kB', async () => {
  let reads = 0
  const readFile = async () => { reads++; return 'x'.repeat(300 * 1024) }
  for (const bad of ['../x', '2026-11-30-a/../../etc', '2026-11-30-Acme', '2026-1-1-x', 'x', '', undefined, '2026-11-30-a?b']) {
    await assert.rejects(readRole(bad, { root: '/r', readFile }), /not a role/, String(bad))
  }
  assert.equal(reads, 0)
  const out = await readRole('2026-11-30-a', { root: '/r', readFile })
  assert.ok(out.papers.every((p) => p.text.length === 200 * 1024 && p.cut === true))
})

test('017g: the resource answers q=role&app=<id>, and a bad or missing id is a 400', async () => {
  const resource = makeResource({ port: 3181, read: async (q) => ({ q }), role: async (id) => { if (!/^\d{4}-\d{2}-\d{2}-[a-z0-9-]+$/.test(id ?? '')) throw Object.assign(new Error('not a role'), { status: 400 }); return { app_id: id, papers: [] } } })
  const get = (qs) => resource(new Request(`http://placeholder${ROUTE}?${qs}`, { headers: { host: '127.0.0.1:3181' } }))
  const ok = await get('q=role&app=2026-11-30-a')
  assert.equal(ok.status, 200)
  assert.deepEqual((await ok.json()).data, { app_id: '2026-11-30-a', papers: [] })
  assert.equal((await get('q=role&app=..%2Fx')).status, 400)
  assert.equal((await get('q=role')).status, 400)
})

// ---- Plan 017i slice 3: the one write, a message to Hax ----

test('017i: parseAnswer trims the answer and refuses an empty, long or badly identified one', () => {
  assert.deepEqual(parseAnswer({ sessionId: 'chat-1', text: '  I did it.  ' }), { sessionId: 'chat-1', text: 'I did it.' })
  assert.throws(() => parseAnswer({ sessionId: 'chat-1', text: '   ' }), /empty/)
  assert.deepEqual(parseAnswer({ text: 'x' }), { sessionId: '', text: 'x' }, 'no session means start the chat')
  assert.throws(() => parseAnswer({ sessionId: 'not a session!', text: 'x' }), /sessionId/)
  assert.throws(() => parseAnswer({ sessionId: 'chat-1', text: 'x'.repeat(4001) }), /longer/)
})

test('017i: the answer route sends one user message to the live agent, and starts the chat when none is open', async () => {
  const calls = []
  const agents = { get: (id) => (id === 'open' ? { followup: (m) => calls.push(m) } : undefined) }
  const made = { sessionId: 'made-1', agent: { followup: (m) => calls.push(m) } }
  const handler = makeAnswer({ port: 3199, agents, create: async () => made })
  const call = async (body, method = 'POST') => {
    const req = Readable.from(method === 'POST' ? [Buffer.from(JSON.stringify(body))] : [])
    req.method = method
    req.headers = { host: '127.0.0.1:3199', origin: 'http://127.0.0.1:3199', 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' }
    let resolve
    const done = new Promise((r) => { resolve = r })
    const res = { statusCode: 0, headers: {}, setHeader(k, v) { this.headers[k] = v }, end(text) { this.body = text; resolve() } }
    await handler(req, res)
    await done
    return { status: res.statusCode, body: JSON.parse(res.body) }
  }
  const open = await call({ sessionId: 'open', text: 'I did it.' })
  assert.equal(open.status, 200)
  assert.equal(calls.length, 1)
  assert.equal(calls[0].role, 'user')
  assert.deepEqual(calls[0].content, [{ type: 'text', text: 'I did it.' }])
  assert.equal(calls[0].source.kind, 'user')
  const started = await call({ text: 'Start it.' })
  assert.equal(started.status, 200)
  assert.equal(started.body.sessionId, 'made-1')
  assert.equal(calls.length, 2)
  const get = await call(null, 'GET')
  assert.equal(get.status, 405)
})


// ---- 017i slice 7: the CVs and their real PDFs ----

test('017i: the CV list names the base CVs and says which have a PDF', async () => {
  const out = await readDocuments({ root: ROOT })
  const names = out.items.map((i) => i.name)
  assert.ok(names.includes('hands-on'))
  assert.equal(out.items.find((i) => i.name === 'hands-on').pdf, true)
  assert.equal(out.items.find((i) => i.name === 'software').pdf, false)
})

test('017i: one CV reads its markdown, points at its PDF, and the PDF is a real PDF', async () => {
  const cv = await readCv({ root: ROOT, name: 'hands-on' })
  assert.match(cv.markdown, /Sam/)
  assert.equal(cv.pdf, true)
  assert.equal(cv.pdfUrl, '/haxjobs/cv?name=hands-on')
  const pdf = await readCvPdf({ root: ROOT, name: 'hands-on' })
  assert.equal(pdf.body.subarray(0, 4).toString(), '%PDF')
  await assert.rejects(readCvPdf({ root: ROOT, name: 'software' }), /no PDF/)
  await assert.rejects(readCvPdf({ root: ROOT, name: '../hax.person' }), /not a CV name/)
})

test('017i: the CV route serves a PDF inline and refuses a name it does not have', async () => {
  const route = makeCvRoute({
    port: 3199,
    pdf: async (name) => {
      if (name !== 'hands-on') throw Object.assign(new Error('no PDF for this CV'), { status: 404 })
      return { body: Buffer.from('%PDF-1.4 test'), file: 'cv.pdf' }
    },
  })
  const req = (name) => new Request(`http://127.0.0.1:3199/haxjobs/cv?name=${encodeURIComponent(name)}`, {
    headers: { host: '127.0.0.1:3199', origin: 'http://127.0.0.1:3199', 'sec-fetch-site': 'same-origin' },
  })
  const ok = await route(req('hands-on'))
  assert.equal(ok.status, 200)
  assert.equal(ok.headers.get('content-type'), 'application/pdf')
  assert.match(ok.headers.get('content-disposition'), /inline/)
  const missing = await route(req('software'))
  assert.equal(missing.status, 404)
})

// ---- 017k: operations, which live in hj ----

test('017k: an op body names an operation and a role, or a session to stop; anything else is refused', () => {
  assert.deepEqual(parseOp({ op: 'later', app_id: '2026-12-05-acme-analyst', by_date: '2026-12-10' }), { op: 'later', app_id: '2026-12-05-acme-analyst', by_date: '2026-12-10' })
  assert.deepEqual(parseOp({ stop: 'haxjobs-1' }), { stop: 'haxjobs-1' })
  // Network: a person op names a contact and no role, and the hj call carries --contact-id without --app.
  assert.deepEqual(parseOp({ op: 'person_replied', contact_id: '2026-11-23-acme-ann-example' }), { op: 'person_replied', contact_id: '2026-11-23-acme-ann-example' })
  assert.throws(() => parseOp({ op: 'person_bin' }), /contact_id/)
  assert.deepEqual(opArgs('run', { op: 'person_bin', contact_id: 'c1' }).slice(0, 6), ['op', 'run', 'person_bin', '--contact-id', 'c1', '--json'])
  assert.throws(() => parseOp({ op: 'later; rm -rf', app_id: '2026-12-05-acme-analyst' }), /operation name/)
  assert.throws(() => parseOp({ op: 'later', app_id: '../x' }), /role id/)
  assert.throws(() => parseOp({ op: 'later', app_id: '2026-12-05-acme-analyst', by_date: 'Friday' }), /YYYY-MM-DD/)
  assert.throws(() => parseOp({ stop: 'not a session!' }), /session/)
})

test('017k: plan reads, run writes as the owner through the app, and the arguments are a list, never a shell line', () => {
  assert.deepEqual(opArgs('plan', { op: 'later', app_id: 'a' }), ['op', 'plan', 'later', '--app', 'a', '--json'])
  const run = opArgs('run', { op: 'later', app_id: 'a', by_date: '2026-12-10' })
  assert.deepEqual(run.slice(0, 6), ['op', 'run', 'later', '--app', 'a', '--json'])
  assert.equal(run[run.indexOf('--by') + 1], OP_CALLER.by)
  assert.equal(run[run.indexOf('--model') + 1], 'haxjobs-app')
  assert.equal(run[run.indexOf('--client') + 1], 'HaxJobs app')
  assert.equal(run[run.indexOf('--by-date') + 1], '2026-12-10')
})

test('017k: the op route runs an instant op through hj, starts Hax on a task op, and stops only what it started', async () => {
  const hjCalls = [], sent = [], cancelled = []
  const hj = async (args) => {
    hjCalls.push(args)
    if (args[2] === 'not_for_me') return args[1] === 'plan' ? { kind: 'instant' } : { said: 'Put Acme, Analyst aside', undo: 'bring_back', wrote: true }
    if (args[2] === 'prepare_interview') return { kind: 'task', title: 'Prep: Kroo, Analyst', prompt: 'Prepare Test for the interview', result: 'campaign/applications/x/interview.md' }
    throw Object.assign(new Error('hj op: "nope" is not an operation'), { status: 422 })
  }
  const titles = []
  const made = { sessionId: 'haxjobs-9', agent: { followup: (m) => sent.push(m), cancel: (c) => cancelled.push(c) } }
  const agents = { get: (id) => (id === 'haxjobs-9' ? made.agent : id === 'other' ? { cancel: () => cancelled.push('other') } : undefined) }
  const handler = makeOp({ port: 3199, hj, agents, create: async ({ title }) => { titles.push(title); return made } })
  const call = async (body) => {
    const req = Readable.from([Buffer.from(JSON.stringify(body))])
    req.method = 'POST'
    req.headers = { host: '127.0.0.1:3199', origin: 'http://127.0.0.1:3199', 'sec-fetch-site': 'same-origin' }
    let resolve
    const done = new Promise((r) => { resolve = r })
    const res = { statusCode: 0, headers: {}, setHeader(k, v) { this.headers[k] = v }, end(text) { this.body = text; resolve() } }
    await handler(req, res)
    await done
    return { status: res.statusCode, body: JSON.parse(res.body) }
  }
  const instant = await call({ op: 'not_for_me', app_id: '2026-12-05-acme-analyst' })
  assert.equal(instant.status, 200)
  assert.deepEqual(instant.body, { ok: true, kind: 'instant', op: 'not_for_me', app_id: '2026-12-05-acme-analyst', said: 'Put Acme, Analyst aside', undo: 'bring_back' })
  assert.deepEqual(hjCalls.map((a) => a[1]), ['plan', 'run'])
  assert.equal(sent.length, 0, 'an instant op calls no model')
  const task = await call({ op: 'prepare_interview', app_id: '2026-12-01-kroo-analyst' })
  assert.equal(task.body.kind, 'task')
  assert.equal(task.body.sessionId, 'haxjobs-9')
  assert.deepEqual(titles, ['Prep: Kroo, Analyst'])
  assert.equal(sent.length, 1)
  assert.deepEqual(sent[0].content, [{ type: 'text', text: 'Prepare Test for the interview' }])
  assert.equal(hjCalls.filter((a) => a[1] === 'run').length, 1, 'a task is never run through hj; Hax carries it out')
  const refused = await call({ op: 'nope', app_id: '2026-12-01-kroo-analyst' })
  assert.equal(refused.status, 422)
  assert.match(refused.body.error, /not an operation/)
  assert.equal((await call({ stop: 'other' })).status, 404, 'a chat the app did not start is not stopped from here')
  const stopped = await call({ stop: 'haxjobs-9' })
  assert.equal(stopped.status, 200)
  assert.deepEqual(cancelled, [{ kind: 'user' }])
})

test('017k: runHj carries hj\'s own refusal back in its words', async () => {
  const exec = async () => { throw Object.assign(new Error('Command failed'), { stderr: 'hj op: 2026-12-05-x is not in the timeline\n' }) }
  await assert.rejects(runHj(['op', 'plan', 'later'], { root: '/r', exec }), (e) => e.status === 422 && /not in the timeline/.test(e.message))
})

// ---- Plan 011.5: the Gmail connection, through the same read and op routes ----

test('011.5: the mail read and the mail ops are accepted, and mail_connect gets the long sign-in timeout', async () => {
  assert.deepEqual(planRead('mail'), ['mail', 'accounts', '--json'])
  assert.deepEqual(parseOp({ op: 'mail_connect' }), { op: 'mail_connect' })
  assert.deepEqual(parseOp({ op: 'mail_disconnect' }), { op: 'mail_disconnect' })
  assert.deepEqual(opArgs('plan', { op: 'mail_connect' }), ['op', 'plan', 'mail_connect', '--json'])
  const run = opArgs('run', { op: 'mail_connect' })
  assert.deepEqual(run.slice(0, 4), ['op', 'run', 'mail_connect', '--json'])
  assert.ok(!run.includes('--app'), 'a mail op names no role')
  assert.deepEqual(run.slice(-6), ['--by', 'owner', '--model', 'haxjobs-app', '--client', 'HaxJobs app'])
  assert.equal(MAIL_CONNECT_TIMEOUT_MS, 240000)
  assert.equal(opTimeoutMs('mail_connect'), 240000)
  assert.equal(opTimeoutMs('mail_disconnect'), 30000)
  assert.equal(opTimeoutMs('not_for_me'), 30000)
})

test('011.5: the op route gives mail_connect a longer timeout and leaves every other op at 30s', async () => {
  const seen = []
  const exec = async (file, args, opts) => {
    seen.push({ args, opts })
    if (args[2] === 'plan') return { stdout: JSON.stringify({ kind: 'instant', says: args[3] }) }
    return { stdout: JSON.stringify({ said: args[3] === 'mail_connect' ? 'Connected apply' : 'Put Acme, Analyst aside', wrote: true }) }
  }
  const handler = makeOp({ port: 3199, hj: (args, opts) => runHj(args, { root: '/r', code: '/code', exec, ...opts }) })
  const call = async (body) => {
    const req = Readable.from([Buffer.from(JSON.stringify(body))])
    req.method = 'POST'
    req.headers = { host: '127.0.0.1:3199', origin: 'http://127.0.0.1:3199', 'sec-fetch-site': 'same-origin' }
    let resolve
    const done = new Promise((r) => { resolve = r })
    const res = { statusCode: 0, headers: {}, setHeader(k, v) { this.headers[k] = v }, end(text) { this.body = text; resolve() } }
    await handler(req, res)
    await done
    return { status: res.statusCode, body: JSON.parse(res.body) }
  }
  const connected = await call({ op: 'mail_connect' })
  assert.equal(connected.status, 200)
  assert.deepEqual(connected.body, { ok: true, kind: 'instant', op: 'mail_connect', said: 'Connected apply', undo: null })
  assert.deepEqual(seen.map((x) => x.args.slice(1, 4)), [['op', 'plan', 'mail_connect'], ['op', 'run', 'mail_connect']])
  assert.ok(seen.every((x) => x.opts.timeout === 240000), 'the sign-in wait gets 240s')
  seen.length = 0
  const aside = await call({ op: 'not_for_me', app_id: '2026-12-05-acme-analyst' })
  assert.equal(aside.status, 200)
  assert.ok(!seen.some((x) => x.args.includes('mail_connect')))
  assert.ok(seen.every((x) => x.opts.timeout === 30000), 'every other op keeps 30s')
  seen.length = 0
  const off = await call({ op: 'mail_disconnect' })
  assert.equal(off.status, 200)
  assert.ok(seen.every((x) => x.opts.timeout === 30000))
})

test('011.5: the op route runs mail_connect through the same instant path with no app_id, and reports a failure calmly', async () => {
  const calls = []
  const hj = async (args) => {
    calls.push(args)
    if (args[1] === 'plan') return { kind: 'instant', says: 'Connect your email' }
    throw Object.assign(new Error('hj op: mail connect: no Google client config'), { status: 422 })
  }
  const handler = makeOp({ port: 3199, hj })
  const call = async (body) => {
    const req = Readable.from([Buffer.from(JSON.stringify(body))])
    req.method = 'POST'
    req.headers = { host: '127.0.0.1:3199', origin: 'http://127.0.0.1:3199', 'sec-fetch-site': 'same-origin' }
    let resolve
    const done = new Promise((r) => { resolve = r })
    const res = { statusCode: 0, headers: {}, setHeader(k, v) { this.headers[k] = v }, end(text) { this.body = text; resolve() } }
    await handler(req, res)
    await done
    return { status: res.statusCode, body: JSON.parse(res.body) }
  }
  const out = await call({ op: 'mail_connect' })
  assert.equal(out.status, 422)
  assert.equal(out.body.ok, false)
  assert.match(out.body.error, /no Google client config/)
  assert.deepEqual(calls.map((a) => a[1]), ['plan', 'run'])
  assert.deepEqual(calls[0], ['op', 'plan', 'mail_connect', '--json'])
  assert.ok(!calls.some((a) => a.includes('--app')))
})

test('011.5: the mail read answers from a fresh person folder, with the client flag and no accounts', async () => {
  const { initPerson } = await import(join(import.meta.dirname, '..', '..', '..', '..', 'hj', 'lib', 'init.mjs'))
  const home = mkdtempSync(join(tmpdir(), 'hj-read-mail-'))
  try {
    const person = initPerson('Ada Example', { home })
    const out = await runRead('mail', { root: person.dir, code: ROOT })
    assert.equal(out.gmail_client_ready, false)
    assert.equal(out.client_ready, false)
    assert.deepEqual(out.accounts, [])
  } finally {
    rmSync(home, { recursive: true, force: true })
  }
})

test('017k: a chat the app starts gets the model DSH gives its own chats, the title it asks for, and the app\'s permission', async () => {
  let selection = { provider: 'deepseek-api-key', model: 'deepseek-flash' }
  const opts = agentOptionsFrom({ currentSelection: () => selection })
  assert.equal(opts.model, 'deepseek-flash')
  selection = { provider: 'deepseek-api-key', model: 'other' }
  assert.equal(opts.model, 'other', 'read live, as the session controller does')
  assert.equal(agentOptionsFrom(undefined), null)
  const seen = {}
  const session = { id: 's' }
  const ws = sessionWorkspace()
  const ctx = {
    agents: { create: async (o) => { seen.create = o; return { agent: { session } } } },
    agentPresets: { resolve: async () => ({ id: 'hax' }), acquireScope: async () => ({ [Symbol.dispose]: () => { seen.disposed = true } }), mount: async () => {} },
    workspaceRegistry: { create: async (p) => ({ path: p, attachSession: async (id) => { seen.attached = id } }) },
    permissionPresets: { set: (s, p) => { seen.permission = p } },
    sessionTitle: { rename: (s, t) => { seen.title = t } },
    agentDefaultModel: { currentSelection: () => ({ provider: 'deepseek-api-key', model: 'deepseek-flash' }) },
  }
  try {
    const create = makeCreator(ctx, { workspace: ws.dir, permissionPreset: 'campaign', title: 'Today' })
    const made = await create({ title: 'Prep: Kroo, Analyst' })
    assert.match(made.sessionId, /^haxjobs-/)
    assert.equal(seen.create.agentOptions.provider, 'deepseek-api-key')
    assert.equal(seen.create.agentOptions.model, 'deepseek-flash')
    assert.equal(seen.create.meta.cwd, ws.dir)
    assert.equal(seen.title, 'Prep: Kroo, Analyst')
    assert.equal(seen.permission, 'campaign')
    assert.equal(seen.attached, made.sessionId)
    assert.ok(seen.disposed)
    await create()
    assert.equal(seen.title, 'Today', 'an answer with no title starts the home chat')
  } finally { ws.done() }
})


test('021: onboarding is one read, and it answers from a fresh person folder', async () => {
  const { initPerson } = await import(join(import.meta.dirname, '..', '..', '..', '..', 'hj', 'lib', 'init.mjs'))
  const root = ROOT
  const home = mkdtempSync(join(tmpdir(), 'hj-read-onboarding-'))
  try {
    const r = initPerson('Ada Example', { home })
    const out = await runRead('onboarding', { root: r.dir, code: root })
    assert.equal(out.state, 'material')
    assert.equal(out.of_about, 6)
    assert.deepEqual(out.stepper.map((x) => x.id), ['material', 'reading', 'questions', 'direction', 'first_score', 'done'])
    assert.deepEqual(out.questions, [])
    assert.deepEqual(out.documents, [])
    assert.equal(out.model.revision, 0)
    assert.deepEqual(out.profiles, [])
  } finally {
    rmSync(home, { recursive: true, force: true })
  }
})


// ---- Plan 021: the first-session document upload ----

test('021: an uploaded document is checked before anything is written', () => {
  const ok = parseDocument({ name: 'cv.pdf', base64: Buffer.from('hello').toString('base64'), what: '  The CV  ' })
  assert.equal(ok.name, 'cv.pdf')
  assert.equal(ok.bytes, 5)
  assert.equal(ok.what, 'The CV')
  assert.throws(() => parseDocument({ name: '../cv.pdf', base64: 'aGk=' }), /folder|control/)
  assert.throws(() => parseDocument({ name: 'cv.pdf', base64: '' }), /base64/)
  assert.throws(() => parseDocument({ name: 'cv.pdf', base64: 'not base64!' }), /not base64/)
  assert.throws(() => parseDocument({ name: '', base64: 'aGk=' }), /name/)
})

test('021: POST /haxjobs/document adds the file through hj document add, then reads it', async () => {
  const calls = []
  const handler = makeDocument({
    port: 3199,
    hj: async (args) => {
      calls.push(args)
      if (args[0] === 'document' && args[1] === 'add') return { stored: 'cv.pdf', source: 'source/document-2026-12-08-cv', onboarding: 'reading' }
      if (args[0] === 'document' && args[1] === 'text') return { stored: 'cv.pdf', characters: 5 }
      throw new Error('unexpected ' + args.join(' '))
    },
  })
  const call = async (body, headers = {}) => {
    const req = Readable.from([Buffer.from(JSON.stringify(body))])
    req.method = 'POST'
    req.headers = { host: '127.0.0.1:3199', origin: 'http://127.0.0.1:3199', 'content-type': 'application/json', 'sec-fetch-site': 'same-origin', ...headers }
    let resolve
    const done = new Promise((r) => { resolve = r })
    const res = { statusCode: 0, headers: {}, setHeader(k, v) { this.headers[k] = v }, end(text) { this.body = text; resolve() } }
    await handler(req, res)
    await done
    return { status: res.statusCode, body: JSON.parse(res.body) }
  }
  const out = await call({ name: 'cv.pdf', base64: Buffer.from('hello').toString('base64') })
  assert.equal(out.status, 200)
  assert.equal(out.body.ok, true)
  assert.equal(out.body.document.stored, 'cv.pdf')
  assert.equal(out.body.text.characters, 5)
  assert.equal(calls.length, 2)
  assert.equal(calls[0][0], 'document')
  assert.equal(calls[0][1], 'add')
  assert.match(calls[0][2], /cv\.pdf$/)
  assert.ok(calls[0].includes('--json'))
  assert.deepEqual(calls[1].slice(0, 4), ['document', 'text', 'cv.pdf', '--json'])
  assert.equal(DOCUMENT_ROUTE, '/haxjobs/document')
  assert.match((await call({ name: 'x', base64: 'aGk=' }, { origin: 'http://evil.test' })).body.error, /origin/)
})


test('021: the upload route keeps and reads a real document, through hj on a person folder', async () => {
  const { initPerson } = await import(join(import.meta.dirname, '..', '..', '..', '..', 'hj', 'lib', 'init.mjs'))
  const { existsSync, readFileSync } = await import('node:fs')
  const { tmpdir } = await import('node:os')
  const home = mkdtempSync(join(tmpdir(), 'hj-upload-'))
  try {
    const person = initPerson('Ada Example', { home })
    const handler = makeDocument({ port: 3199, hj: (args) => runHj(args, { root: person.dir, code: ROOT }) })
    const call = async (body) => {
      const req = Readable.from([Buffer.from(JSON.stringify(body))])
      req.method = 'POST'
      req.headers = { host: '127.0.0.1:3199', origin: 'http://127.0.0.1:3199', 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' }
      let resolve
      const done = new Promise((r) => { resolve = r })
      const res = { statusCode: 0, headers: {}, setHeader(k, v) { this.headers[k] = v }, end(text) { this.body = text; resolve() } }
      await handler(req, res)
      await done
      return { status: res.statusCode, body: JSON.parse(res.body) }
    }
    const text = 'Ada Example\nBusiness analyst\n'
    const out = await call({ name: 'cv.txt', base64: Buffer.from(text).toString('base64'), what: 'The CV' })
    assert.equal(out.status, 200, JSON.stringify(out.body))
    assert.equal(out.body.document.stored, 'cv.txt')
    assert.ok(out.body.text.characters > 0)
    assert.equal(readFileSync(join(person.dir, 'documents', 'cv.txt'), 'utf8'), text)
    assert.ok(existsSync(join(person.dir, 'documents', 'text', 'cv.txt')), 'the extracted text is beside the original')
    const state = JSON.parse(readFileSync(join(person.dir, 'onboarding.json'), 'utf8'))
    assert.equal(state.state, 'reading')
    const model = JSON.parse(readFileSync(join(person.dir, 'model', 'build.json'), 'utf8'))
    const source = Object.values(model.objects).find((o) => o.id.startsWith('source/document-'))
    assert.ok(source, 'the document has its source object')
    assert.equal(source.values.kind, 'document')
  } finally {
    rmSync(home, { recursive: true, force: true })
  }
})

// ---- Plan 029 slice 3: the Profile reads and the model ops ----
import { planRead as planRead029, opArgs as opArgs029, parseOp as parseOp029 } from '../hj-data/index.js'

test('029: the profile read runs hj model view', async () => {
  assert.deepEqual(planRead029('profile'), ['model', 'view', '--json'])
  const profile = await runRead('profile', { root: ROOT })
  assert.ok(profile.revision > 0 && Array.isArray(profile.sections))
})

test('029: an edit_fact op carries the path, value, expected value and words to hj', () => {
  const parsed = parseOp029({ op: 'edit_fact', path: 'person/availability.work_schedule', value: 'x', expect: 'y', words: 'z' })
  const args = opArgs029('run', parsed)
  for (const s of ['op', 'run', 'edit_fact', '--path', 'person/availability.work_schedule', '--value', 'x', '--expect', 'y', '--words', 'z', '--json']) assert.ok(args.includes(s), s)
  assert.ok(!args.includes('--app'))
})

test('016: the setup ops name the question and its answer, and hj gets them as words, never one shell line', () => {
  assert.deepEqual(parseOp({ op: 'onboard_path', path: 'uni' }), { op: 'onboard_path', path: 'uni' })
  assert.deepEqual(parseOp({ op: 'onboard_finish' }), { op: 'onboard_finish' })
  assert.deepEqual(parseOp({ op: 'onboard_read' }), { op: 'onboard_read' })
  assert.deepEqual(parseOp({ op: 'onboard_needs_answer', id: 'note-1', value: 'It is still running.' }), { op: 'onboard_needs_answer', id: 'note-1', value: 'It is still running.' })
  assert.throws(() => parseOp({ op: 'onboard_needs_answer', id: 'note-1' }), /value is the person's answer/)
  assert.throws(() => parseOp({ op: 'onboard_needs_answer', id: 'x', value: 'y' }), /not one of the cards waiting/)
  assert.deepEqual(parseOp({ op: 'onboard_first' }), { op: 'onboard_first' })
  assert.deepEqual(opArgs('run', { op: 'onboard_finish' }).slice(-6), ['--by', 'owner', '--model', 'haxjobs-app', '--client', 'HaxJobs app'])
  assert.deepEqual(parseOp({ op: 'onboard_answer', key: 'rtw', value: 'limits' }), { op: 'onboard_answer', key: 'rtw', value: 'limits' })
  assert.deepEqual(parseOp({ op: 'onboard_answer', key: 'want', value: ['analysis', 'support'] }), { op: 'onboard_answer', key: 'want', value: ['analysis', 'support'] })
  assert.throws(() => parseOp({ op: 'onboard_path', path: 'astronaut!' }), /not one of the setup paths/)
  assert.throws(() => parseOp({ op: 'onboard_answer', key: 'not a key', value: 'x' }), /not a setup answer/)
  assert.throws(() => parseOp({ op: 'onboard_answer', key: 'rtw' }), /value is required/)
  assert.throws(() => parseOp({ op: 'onboard_answer', key: 'rtw', value: { a: 1 } }), /a word, a list of words/)
  assert.deepEqual(opArgs('plan', { op: 'onboard_answer', key: 'rtw', value: 'yes' }), ['op', 'plan', 'onboard_answer', '--key', 'rtw', '--value', 'yes', '--json'])
  assert.deepEqual(opArgs('plan', { op: 'onboard_path', path: 'uni' }), ['op', 'plan', 'onboard_path', '--path', 'uni', '--json'])
  const run = opArgs('run', { op: 'onboard_answer', key: 'want', value: ['analysis'] })
  assert.deepEqual(run.slice(-6), ['--by', 'owner', '--model', 'haxjobs-app', '--client', 'HaxJobs app'])
  assert.ok(run.includes('--value-json'))
})


test('Plan 029: the browser view reads the real activity log, without a picture', () => {
  const now = Date.parse('2026-12-12T00:00:00Z')
  const lines = [
    JSON.stringify({ ts: '2026-12-11T23:59:40Z', session: 's1', tool: 'mcp__browser__new_page', input: '{"url":"https://jobs.ashbyhq.com/acme/1"}', result: '1: https://jobs.ashbyhq.com/acme/1 [selected]', ok: true, ms: 41 }),
    JSON.stringify({ ts: '2026-12-11T23:59:50Z', session: 's1', tool: 'mcp__browser__fill_form', input: '{"elements":[]}', result: 'Filled 7 fields', ok: true, ms: 1200 }),
  ]
  const st = browserStatusFrom(lines, { session: 's1', now })
  assert.equal(st.active, true)
  assert.equal(st.status, 'working')
  assert.equal(st.host, 'jobs.ashbyhq.com')
  assert.equal(st.action.label, 'Filled the form')
  assert.equal(st.calls, 2)
  assert.equal(st.human, false)
  const old = browserStatusFrom(lines, { session: 's1', now: now + 300000 })
  assert.equal(old.status, 'waiting')
  const blocked = browserStatusFrom([JSON.stringify({ ts: '2026-12-11T23:59:59Z', session: 's2', tool: 'mcp__browser__click', result: 'Stopped by the owner', ok: false })], { now })
  assert.equal(blocked.status, 'stopped')
  assert.equal(BROWSER_ROUTE, '/haxjobs/browser')
})

// ---- Plan 032 S2: For you, its ops, the host question join and the structured answer route ----

test('032 S2: For you ops name an id or ids, and send --id or comma-joined --ids to hj', () => {
  assert.deepEqual([...FORYOU_OPS].sort(), ['bring_back_item', 'clear_updates', 'dismiss_update', 'need_bring_back', 'need_done', 'need_put_away', 'need_undone', 'needs_read_all', 'needs_unread_all', 'put_away', 'seen_foryou', 'update_dismiss', 'update_read', 'update_restore', 'update_unread', 'updates_clear', 'updates_restore'])
  assert.deepEqual(parseOp({ op: 'put_away', id: '  question:sess-1:call-1  ' }), { op: 'put_away', id: 'question:sess-1:call-1' })
  assert.deepEqual(parseOp({ op: 'bring_back_item', id: 'action:2026-12-08-x' }), { op: 'bring_back_item', id: 'action:2026-12-08-x' })
  assert.deepEqual(parseOp({ op: 'dismiss_update', id: 'update:2026-12-14T07:31:00Z:1' }), { op: 'dismiss_update', id: 'update:2026-12-14T07:31:00Z:1' })
  assert.deepEqual(parseOp({ op: 'clear_updates' }), { op: 'clear_updates' })
  assert.deepEqual(parseOp({ op: 'seen_foryou', ids: ['a', 'update:1'] }), { op: 'seen_foryou', ids: ['a', 'update:1'] })
  // Plan 033 S2: the v3 names, with the same id rules and their no-id undo pairs.
  assert.deepEqual(parseOp({ op: 'need_put_away', id: 'action:x' }), { op: 'need_put_away', id: 'action:x' })
  assert.deepEqual(parseOp({ op: 'update_read', id: 'update:1' }), { op: 'update_read', id: 'update:1' })
  assert.deepEqual(parseOp({ op: 'update_dismiss', id: 'update:1' }), { op: 'update_dismiss', id: 'update:1' })
  assert.deepEqual(parseOp({ op: 'updates_clear' }), { op: 'updates_clear' })
  assert.deepEqual(parseOp({ op: 'updates_restore' }), { op: 'updates_restore' })
  assert.deepEqual(parseOp({ op: 'need_done', id: 'track:data', title: 'Agreed to the Data track', source: 'track', go: { place: 'team' } }), { op: 'need_done', id: 'track:data', title: 'Agreed to the Data track', source: 'track', go: { place: 'team' } })
  assert.deepEqual(parseOp({ op: 'need_undone', id: 'track:data' }), { op: 'need_undone', id: 'track:data' })
  assert.deepEqual(parseOp({ op: 'needs_read_all', ids: ['a', 'b'] }), { op: 'needs_read_all', ids: ['a', 'b'] })
  assert.deepEqual(parseOp({ op: 'needs_unread_all', ids: ['a'] }), { op: 'needs_unread_all', ids: ['a'] })
  assert.throws(() => parseOp({ op: 'need_put_away', id: '' }), /id is a non-empty/)
  for (const id of ['', '   ', 'x'.repeat(241), 'a\u0000b', 'a<b', 'a>b', null, 6, undefined]) {
    assert.throws(() => parseOp({ op: 'put_away', id }), /id is a non-empty/, JSON.stringify(id))
  }
  for (const ids of [undefined, [], 'a', Array.from({ length: 201 }, (_, i) => `i${i}`), ['ok', '   '], ['ok', 'a<b']]) {
    assert.throws(() => parseOp({ op: 'seen_foryou', ids }), /ids is a list|each id/, JSON.stringify(ids)?.slice(0, 60))
  }
  assert.deepEqual(opArgs('plan', { op: 'put_away', id: 'item:1' }), ['op', 'plan', 'put_away', '--id', 'item:1', '--json'])
  assert.deepEqual(opArgs('plan', { op: 'seen_foryou', ids: ['a', 'b'] }), ['op', 'plan', 'seen_foryou', '--ids-json', '["a","b"]', '--json'])
  assert.deepEqual(opArgs('plan', { op: 'seen_foryou', ids: ['q:handoff, one', 'a'] }), ['op', 'plan', 'seen_foryou', '--ids-json', '["q:handoff, one","a"]', '--json'], 'a comma in an id is not a separator')
  assert.deepEqual(opArgs('plan', { op: 'clear_updates' }), ['op', 'plan', 'clear_updates', '--json'])
  assert.deepEqual(opArgs('run', { op: 'put_away', id: 'item:1' }), ['op', 'run', 'put_away', '--id', 'item:1', '--json', '--by', 'owner', '--model', 'haxjobs-app', '--client', 'HaxJobs app'])
  assert.deepEqual(opArgs('run', { op: 'seen_foryou', ids: ['a', 'b'] }), ['op', 'run', 'seen_foryou', '--ids-json', '["a","b"]', '--json', '--by', 'owner', '--model', 'haxjobs-app', '--client', 'HaxJobs app'])
  assert.deepEqual(opArgs('run', { op: 'need_done', id: 'track:data', title: 'Agreed to the Data track', source: 'track', go: { place: 'team' } }), ['op', 'run', 'need_done', '--title', 'Agreed to the Data track', '--source', 'track', '--go-json', '{"place":"team"}', '--id', 'track:data', '--json', '--by', 'owner', '--model', 'haxjobs-app', '--client', 'HaxJobs app'])
  assert.ok(!opArgs('run', { op: 'dismiss_update', id: 'u1' }).includes('--app'), 'For you ops name no role')
})

test('032 S2: foryouStateFromLines follows put away, brought back and seen events', () => {
  const lines = [
    JSON.stringify({ ts: '2026-12-14T08:00:00Z', event: 'item/put_away', id: 'a', by: 'owner' }),
    JSON.stringify({ ts: '2026-12-14T08:01:00Z', event: 'item/seen', id: 'b', by: 'owner' }),
    'not json',
    JSON.stringify({ ts: '2026-12-14T08:02:00Z', event: 'update/added', id: 'u1', text: 'Hi' }),
    JSON.stringify({ ts: '2026-12-14T08:03:00Z', event: 'item/put_away', id: 'c', by: 'owner' }),
    JSON.stringify({ ts: '2026-12-14T08:04:00Z', event: 'item/brought_back', id: 'a', by: 'owner' }),
  ]
  const state = foryouStateFromLines(lines)
  assert.equal(state.putAway.has('a'), false)
  assert.equal(state.putAway.has('c'), true)
  assert.equal(state.explicitPutAway.get('a'), false)
  assert.equal(state.seen.has('b'), true)
  assert.equal(state.seen.has('a'), false)
  const state2 = foryouStateFromLines([
    JSON.stringify({ ts: '2026-12-14T08:01:00Z', event: 'item/seen', id: 'a', by: 'owner' }),
    JSON.stringify({ ts: '2026-12-14T08:02:00Z', event: 'item/unseen', id: 'a', by: 'owner' }),
    JSON.stringify({ ts: '2026-12-14T08:03:00Z', event: 'item/done', id: 'track:data', title: 'Agreed to the Data track', source: 'track', go: { place: 'team' }, by: 'owner' }),
  ])
  assert.equal(state2.seen.has('a'), false)
  assert.equal(state2.unseen.has('a'), true)
  assert.equal(state2.done.get('track:data').title, 'Agreed to the Data track')
  assert.equal(state2.done.get('track:data').source, 'track')
  const undone = foryouStateFromLines([
    JSON.stringify({ ts: '2026-12-14T08:03:00Z', event: 'item/done', id: 'track:data', title: 'x', by: 'owner' }),
    JSON.stringify({ ts: '2026-12-14T08:04:00Z', event: 'item/undone', id: 'track:data', by: 'owner' }),
  ])
  assert.equal(undone.done.has('track:data'), false)
})

test('032 S2: pendingQuestionNeeds builds Answer cards from every live root Hax session projection', () => {
  const active = [
    { callId: 'call-1', state: 'continued', questions: [
      { id: 'q1', question: 'Who are your two referees?', header: 'Urgent: closes tonight', options: [{ label: 'Leave it for now (Recommended)' }, { label: 'I have names' }] },
    ] },
  ]
  const session = { id: 'sess-1', header: { agentPreset: 'hax' }, readonlyView: () => ({ getState: (key) => key === 'userQuestions' ? { value: { inheritedEventCount: 0, timed: true, questions: { active, settled: [] } }, meta: {} } : undefined }) }
  const subagent = { id: 'sub-1', header: { agentPreset: 'hax', origin: 'subagent' }, readonlyView: () => ({ getState: () => ({ value: { questions: { active: [{ callId: 'c2', questions: [{ id: 'q', question: 'Not shown' }] }], settled: [] } } }) }) }
  const side = { id: 'side-1', header: { agentPreset: 'hax', origin: 'side' }, readonlyView: () => session.readonlyView() }
  const otherPreset = { id: 'other-1', header: { agentPreset: 'standard' }, readonlyView: () => session.readonlyView() }
  const sessionTitle = { get: (s) => s === session ? { title: 'London Ambulance application' } : undefined }
  const needs = pendingQuestionNeeds({ sessions: [session, subagent, side, otherPreset], sessionTitle })
  assert.equal(needs.length, 1)
  assert.equal(typeof needs[0].at, 'string')
  assert.deepEqual(needs[0], {
    id: 'question:sess-1:call-1', source: 'question', needs_you: true, kind: 'question', kind_label: 'Answer',
    urgent: true, urgent_why: 'closes tonight',
    title: 'Who are your two referees?', say: 'Who are your two referees?',
    work: 'London Ambulance application', more: null, meanwhile: null, due: null, when: null,
    at: needs[0].at, done: 'answered', group: 'now',
    answers: [{ label: 'Leave it for now', reply: 'Leave it for now', primary: true }, { label: 'I have names', reply: 'I have names', primary: false }],
    reply_hint: 'Your answer', app_id: null, new: true, read: false, put_away: false, go: { place: 'search' },
  })
  // State lines end new and mark put away; the projection registry shape works too, and non-urgent work falls back.
  const second = { id: 'sess-2', header: { agentPreset: 'hax' } }
  const open = { id: 'sess-3', header: { agentPreset: 'hax' } }
  const projections = { getProjections: (s, keys) => ({ values: { userQuestions: s === session ? { active, settled: [] } : s === second ? { active: [{ callId: 'call-2', state: 'continued', questions: [{ id: 'q', question: 'Second question', header: 'Confirm' }] }], settled: [] } : s === open ? { active: [{ callId: 'call-3', state: 'open', questions: [{ id: 'q', question: 'Still being asked in its chat' }] }], settled: [] } : { active: [], settled: [] } } }) }
  const state = foryouStateFromLines([
    JSON.stringify({ ts: '2026-12-14T08:00:00Z', event: 'item/seen', id: 'question:sess-1:call-1', by: 'owner' }),
    JSON.stringify({ ts: '2026-12-14T08:01:00Z', event: 'item/put_away', id: 'question:sess-1:call-1', by: 'owner' }),
  ])
  const joined = pendingQuestionNeeds({ sessions: [session, second, open], projections, sessionTitle, state })
  const first = joined.find((n) => n.id === 'question:sess-1:call-1')
  assert.equal(first.new, false)
  assert.equal(first.put_away, true)
  assert.equal(first.work, 'London Ambulance application')
  const secondNeed = joined.find((n) => n.id === 'question:sess-2:call-2')
  assert.equal(secondNeed.urgent, false)
  assert.equal(secondNeed.group, 'later')
  assert.equal(secondNeed.work, 'Confirm')
  assert.deepEqual(secondNeed.answers, [])
  assert.equal(joined.find((n) => n.id === 'question:sess-3:call-3'), undefined, 'an open timed call is still asked in its chat, not yet answerable from For you')
  assert.equal(pendingQuestionNeeds({ sessions: null, projections: null }).length, 0, 'missing services are calm')
  // A batch of several questions is answered in its chat: the sheet cannot send a complete batch from one card.
  const multi = { id: 'sess-4', header: { agentPreset: 'hax' } }
  const multiProjections = { getProjections: () => ({ values: { userQuestions: { active: [{ callId: 'call-4', state: 'continued', questions: [{ id: 'a', question: 'First' }, { id: 'b', question: 'Second' }] }], settled: [] } } }) }
  assert.equal(pendingQuestionNeeds({ sessions: [multi], projections: multiProjections }).length, 0)
})

test('032 S2: question options drop the recommendation marker for display and submit, keeping a collision label', () => {
  assert.deepEqual(questionOptions({ options: [{ label: 'Yes (Recommended)' }, { label: 'No' }] }), [
    { label: 'Yes', submitted: 'Yes' }, { label: 'No', submitted: 'No' },
  ])
  assert.deepEqual(questionOptions({ options: [{ label: 'Yes (Recommended)' }, { label: 'Yes' }] }), [
    { label: 'Yes', submitted: 'Yes (Recommended)' }, { label: 'Yes', submitted: 'Yes' },
  ])
  assert.deepEqual(questionOptions({}), [])
})

test('032 S2: host services are read through ctx.get, never as undeclared ctx properties', () => {
  const sessions = { list: () => [] }
  const ctx = new Proxy({ get: (name) => (name === 'sessions' ? sessions : undefined) }, {
    get(target, prop) {
      if (prop in target) return target[prop]
      throw new Error(`cannot get property "${String(prop)}" without inject`)
    },
  })
  assert.equal(serviceOf(ctx, 'sessions'), sessions)
  assert.equal(serviceOf(ctx, 'userQuestions'), null)
  assert.equal(serviceOf(null, 'sessions'), null)
  assert.equal(serviceOf({}, 'sessions'), null)
})

test('032 S2: joinForyou sorts urgent first then due then id, splits put away and recomputes counts', () => {
  const hjRead = {
    at: '2026-12-14T08:00:12Z',
    needs: [
      { id: 'late', kind: 'errand', urgent: false, due: null, new: true, put_away: false },
      { id: 'due', kind: 'yes', urgent: false, due: '2026-12-15T09:00:00Z', new: true, put_away: false },
      { id: 'urgent', kind: 'yes', urgent: true, due: '2026-12-16T09:00:00Z', new: false, put_away: false },
      { id: 'away', kind: 'errand', urgent: false, due: null, new: false, put_away: true },
    ],
    updates: [
      { id: 'u1', at: '2026-12-14T07:31:00Z', read: false },
      { id: 'u2', at: '2026-12-14T06:00:00Z', read: true },
    ],
    counts: { needs: 99, urgent: 99, put_away: 99, updates: 2, updates_unread: 1 },
  }
  const question = { id: 'question:sess-1:call-1', kind: 'question', urgent: false, due: null, new: true, put_away: false }
  const joined = joinForyou(hjRead, [question])
  assert.equal(joined.at, hjRead.at)
  assert.deepEqual(joined.needs.map((n) => n.id), ['urgent', 'due', 'away', 'late', 'question:sess-1:call-1'])
  assert.deepEqual(joined.counts, { needs: 4, urgent: 1, put_away: 1, updates: 2, updates_unread: 1, unread: 4, all: 7, done: 0 })
  // Event lines override new and put_away, including a brought-back item and a seen question.
  const state = foryouStateFromLines([
    JSON.stringify({ ts: '2026-12-14T08:00:00Z', event: 'item/put_away', id: 'question:sess-1:call-1', by: 'owner' }),
    JSON.stringify({ ts: '2026-12-14T08:01:00Z', event: 'item/seen', id: 'question:sess-1:call-1', by: 'owner' }),
    JSON.stringify({ ts: '2026-12-14T08:02:00Z', event: 'item/brought_back', id: 'away', by: 'owner' }),
  ])
  const joined2 = joinForyou(hjRead, [question], state)
  const seenQuestion = joined2.needs.find((n) => n.id === 'question:sess-1:call-1')
  assert.equal(seenQuestion.new, false)
  assert.equal(seenQuestion.put_away, true)
  assert.equal(joined2.needs.find((n) => n.id === 'away').put_away, false)
  assert.deepEqual(joined2.counts, { needs: 4, urgent: 1, put_away: 1, updates: 2, updates_unread: 1, unread: 3, all: 7, done: 0 })
  const noCounts = joinForyou({ at: '2026-12-14T08:00:12Z', needs: [], updates: [{ id: 'u1', read: false }, { id: 'u2', read: true }] }, [], null)
  assert.deepEqual(noCounts.counts, { needs: 0, urgent: 0, put_away: 0, updates: 2, updates_unread: 1, unread: 1, all: 2, done: 0 })
})

test('032 S2: readForyou joins a temp campaign/foryou.jsonl and fake sessions without touching real data', async () => {
  const root = mkdtempSync(join(tmpdir(), 'hj-read-foryou-'))
  try {
    mkdirSync(join(root, 'campaign'), { recursive: true })
    writeFileSync(join(root, 'campaign', 'foryou.jsonl'), [
      JSON.stringify({ ts: '2026-12-14T08:05:00Z', event: 'item/seen', id: 'question:sess-1:call-1', by: 'owner' }),
      JSON.stringify({ ts: '2026-12-14T08:06:00Z', event: 'item/put_away', id: 'item-away', by: 'owner' }),
    ].join('\n') + '\n')
    const active = [{ callId: 'call-1', state: 'continued', questions: [{ id: 'q1', question: 'Who are your referees?', header: 'Urgent: closes tonight' }] }]
    const session = { id: 'sess-1', header: { agentPreset: 'hax' }, readonlyView: () => ({ getState: () => ({ value: { timed: true, questions: { active, settled: [] } }, meta: {} }) }) }
    const calls = []
    const hjRead = {
      at: '2026-12-14T08:00:12Z',
      needs: [{ id: 'item-away', kind: 'errand', urgent: false, due: null, new: true, put_away: false }],
      updates: [{ id: 'u1', at: '2026-12-14T07:31:00Z', read: false }],
      counts: { needs: 1, urgent: 0, put_away: 0, updates: 1, updates_unread: 1 },
    }
    const out = await readForyou({
      root, code: '/code', sessions: [session],
      sessionTitle: { get: () => ({ title: 'London Ambulance application' }) },
      read: async (q, opts) => { calls.push({ q, opts }); return hjRead },
    })
    assert.deepEqual(calls, [{ q: 'foryou', opts: { root, code: '/code' } }])
    assert.equal(out.at, hjRead.at)
    assert.deepEqual(out.needs.map((n) => n.id), ['question:sess-1:call-1', 'item-away'])
    assert.equal(out.needs.find((n) => n.id === 'question:sess-1:call-1').new, false)
    assert.equal(out.needs.find((n) => n.id === 'item-away').put_away, true)
    const questionItem = out.items.find((i) => i.id === 'question:sess-1:call-1')
    assert.equal(questionItem.source, 'question')
    assert.equal(questionItem.needs_you, true)
    assert.equal(questionItem.kind, 'question')
    assert.equal(questionItem.done, 'answered')
    assert.deepEqual(questionItem.go, { place: 'search' })
    assert.equal(typeof questionItem.at, 'string')
    assert.equal(out.items.find((i) => i.id === 'item-away').put_away, true)
    assert.deepEqual(out.counts, { needs: 1, urgent: 1, put_away: 1, updates: 1, updates_unread: 1, unread: 2, all: 3, done: 0 })
    assert.deepEqual(out.updates, hjRead.updates)
    const resource = makeResource({ port: 3181, read: async () => hjRead, foryou: async () => out })
    const res = await resource(new Request(`http://placeholder${ROUTE}?q=foryou`, { headers: { host: '127.0.0.1:3181' } }))
    assert.equal(res.status, 200)
    assert.deepEqual((await res.json()).data, out)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
  const other = mkdtempSync(join(tmpdir(), 'hj-read-foryou-empty-'))
  try {
    const empty = await readForyou({ root: other, read: async () => ({ at: '2026-12-14T08:00:12Z', needs: [], updates: [], counts: { needs: 0, urgent: 0, put_away: 0, updates: 0, updates_unread: 0 } }), sessions: null })
    assert.deepEqual(empty.needs, [])
    await assert.rejects(readForyou({ root: other, read: async () => { throw new Error('hj has no foryou yet') } }), /could not read Needs you: hj has no foryou yet/)
  } finally {
    rmSync(other, { recursive: true, force: true })
  }
})

test('032 S2: parseAnswer keeps the plain shape and adds the structured question answer form', () => {
  assert.deepEqual(parseAnswer({ sessionId: 'chat-1', text: '  I did it.  ' }), { sessionId: 'chat-1', text: 'I did it.' })
  assert.deepEqual(parseAnswer({ sessionId: 'sess-1', callId: 'call-1', text: '  Names here  ', selected: ['Yes'] }), { sessionId: 'sess-1', callId: 'call-1', text: 'Names here', selected: ['Yes'] })
  assert.deepEqual(parseAnswer({ sessionId: 'sess-1', callId: 'call-1', selected: ['Yes', 'No'] }), { sessionId: 'sess-1', callId: 'call-1', text: '', selected: ['Yes', 'No'] })
  assert.throws(() => parseAnswer({ sessionId: 'sess-1', callId: 'call-1' }), /empty/)
  assert.throws(() => parseAnswer({ callId: 'call-1', text: 'x' }), /sessionId is required/)
  assert.throws(() => parseAnswer({ sessionId: 'sess-1', callId: 5, text: 'x' }), /callId/)
  assert.throws(() => parseAnswer({ sessionId: 'sess-1', callId: 'bad\u0000id', text: 'x' }), /callId/)
  assert.throws(() => parseAnswer({ sessionId: 'sess-1', callId: 'call-1', selected: 'Yes' }), /selected is a list/)
  assert.throws(() => parseAnswer({ sessionId: 'sess-1', callId: 'call-1', selected: ['Yes', '   '] }), /selected is a list/)
  assert.throws(() => parseAnswer({ sessionId: 'sess-1', selected: ['Yes'] }), /selected answers a question and needs a callId/)
})

test('032 S2: the answer route answers a waiting question through ctx.userQuestions.answer, never an op', async () => {
  const active = [{ callId: 'call-1', state: 'continued', questions: [{ id: 'q1', question: 'Who are your referees?' }] }]
  const agent = { session: { id: 'sess-1', header: { agentPreset: 'hax' }, readonlyView: () => ({ getState: (key) => key === 'userQuestions' ? { value: { questions: { active, settled: [] } }, meta: {} } : undefined }) } }
  const subagent = { session: { id: 'sub-1', header: { origin: 'subagent' }, readonlyView: () => agent.session.readonlyView() } }
  const agents = { get: (id) => id === 'sess-1' ? agent : id === 'sub-1' ? subagent : undefined }
  const answered = []
  const userQuestions = { answer: (a, callId, batch) => { answered.push({ agent: a, callId, batch }); return true } }
  const callWith = (handler, body) => new Promise(async (resolve) => {
    const req = Readable.from([Buffer.from(JSON.stringify(body))])
    req.method = 'POST'
    req.headers = { host: '127.0.0.1:3199', origin: 'http://127.0.0.1:3199', 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' }
    const res = { statusCode: 0, headers: {}, setHeader(k, v) { this.headers[k] = v }, end(text) { resolve({ status: this.statusCode, body: JSON.parse(text) }) } }
    await handler(req, res)
  })
  const handler = makeAnswer({ port: 3199, agents, userQuestions })
  const replied = await callWith(handler, { sessionId: 'sess-1', callId: 'call-1', text: ' Ada Lovelace, manager, ada@example.com ' })
  assert.equal(replied.status, 200)
  assert.deepEqual(replied.body, { ok: true, sessionId: 'sess-1', callId: 'call-1', answered: true })
  assert.equal(answered.length, 1)
  assert.equal(answered[0].agent, agent)
  assert.equal(answered[0].callId, 'call-1')
  assert.deepEqual(answered[0].batch, { answers: [{ id: 'q1', selected: [], custom: 'Ada Lovelace, manager, ada@example.com' }] })
  answered.length = 0
  const chosen = await callWith(handler, { sessionId: 'sess-1', callId: 'call-1', selected: ['Leave it for now'] })
  assert.equal(chosen.status, 200)
  assert.deepEqual(answered[0].batch.answers, [{ id: 'q1', selected: ['Leave it for now'] }])
  assert.deepEqual(buildQuestionAnswers({ questions: [{ id: 'a' }, { id: 'b' }] }, { text: 'words', selected: ['x'] }), [{ id: 'a', selected: [], custom: 'words' }, { id: 'b', selected: [] }])
  // Missing agent, subagent, unknown call, false and a thrown refusal each say why.
  const missing = await callWith(handler, { sessionId: 'ghost', callId: 'call-1', text: 'x' })
  assert.equal(missing.status, 409)
  assert.match(missing.body.error, /not open/)
  const child = await callWith(handler, { sessionId: 'sub-1', callId: 'call-1', text: 'x' })
  assert.equal(child.status, 409)
  assert.match(child.body.error, /helper session/)
  const gone = await callWith(handler, { sessionId: 'sess-1', callId: 'call-9', text: 'x' })
  assert.equal(gone.status, 409)
  assert.match(gone.body.error, /no longer waiting/)
  const refused = await callWith(makeAnswer({ port: 3199, agents, userQuestions: { answer: () => false } }), { sessionId: 'sess-1', callId: 'call-1', text: 'x' })
  assert.equal(refused.status, 409)
  assert.match(refused.body.error, /no longer waiting/)
  const fail = await callWith(makeAnswer({ port: 3199, agents, userQuestions: { answer: () => { throw Object.assign(new Error('a reply is already queued for this question'), { code: 'REPLY_QUEUED' }) } } }), { sessionId: 'sess-1', callId: 'call-1', text: 'x' })
  assert.equal(fail.status, 409)
  assert.match(fail.body.error, /already queued/)
  const openAgent = {
    session: {
      id: 'sess-open',
      header: { agentPreset: 'hax' },
      readonlyView: () => ({
        getState: () => ({
          value: { questions: { active: [{ callId: 'call-o', state: 'open', questions: [{ id: 'q', question: 'Still in its chat' }] }], settled: [] } },
          meta: {},
        }),
      }),
    },
  }
  const stillOpen = await callWith(makeAnswer({ port: 3199, agents: { get: (id) => id === 'sess-open' ? openAgent : undefined }, userQuestions }), { sessionId: 'sess-open', callId: 'call-o', text: 'x' })
  assert.equal(stillOpen.status, 409)
  assert.match(stillOpen.body.error, /still being asked/)
  const severalAgent = {
    session: {
      id: 'sess-several',
      header: { agentPreset: 'hax' },
      readonlyView: () => ({
        getState: () => ({
          value: { questions: { active: [{ callId: 'call-m', state: 'continued', questions: [{ id: 'a', question: 'One' }, { id: 'b', question: 'Two' }] }], settled: [] } },
          meta: {},
        }),
      }),
    },
  }
  const several = await callWith(makeAnswer({ port: 3199, agents: { get: (id) => id === 'sess-several' ? severalAgent : undefined }, userQuestions }), { sessionId: 'sess-several', callId: 'call-m', text: 'x' })
  assert.equal(several.status, 409)
  assert.match(several.body.error, /several questions/)
})

// ---- Plan 032 S3: the morning read, home session, append rule and host wiring ----

test('032 S3: planRead and runRead run hj morning --json --id <day>, and bad ids never start a process', async () => {
  const calls = []
  const exec = async (file, args, opts) => { calls.push({ file, args, opts }); return { stdout: '{"id":"2026-12-14"}' } }
  const out = await runRead('morning', { root: '/r', code: '/c', id: '2026-12-14', exec })
  assert.deepEqual(out, { id: '2026-12-14' })
  assert.equal(calls.length, 1)
  assert.deepEqual(calls[0].args, ['/c/hj/bin/hj.mjs', 'morning', '--json', '--id', '2026-12-14'])
  await assert.rejects(runRead('morning', { root: '/r', code: '/c', exec }), (e) => e.status === 400 && /needs a day id/.test(e.message))
  await assert.rejects(runRead('morning', { root: '/r', code: '/c', id: '2026-02-30', exec }), /needs a day id/)
  assert.equal(calls.length, 1, 'a bad or missing morning id never runs hj')
})

test('032 S3: morning ids are real calendar days in Europe/London', () => {
  assert.equal(validMorningId('2026-12-14'), true)
  assert.equal(validMorningId('2026-02-30'), false)
  assert.equal(validMorningId('2026-13-01'), false)
  assert.equal(validMorningId('2026-1-1'), false)
  for (const bad of ['', '../x', '2026-12-14/../x', null, undefined, 6]) assert.equal(validMorningId(bad), false, String(bad))
  assert.equal(morningIdFor(new Date('2026-12-14T07:30:00Z')), '2026-12-14')
  assert.equal(morningIdFor(new Date('2026-12-14T23:30:00Z')), '2026-12-14')
  assert.equal(morningIdFor(new Date('2026-06-30T23:30:00Z')), '2026-07-01', 'British Summer Time moves the calendar day')
})

test('032 S3: readMorning reads the contract shape and carries hj or route failures', async () => {
  const calls = []
  const seen = []
  const contract = {
    id: '2026-12-14', at: '2026-12-14T08:00:05Z', when: '08:00', text: 'Morning, Ada.', urgent_at_build: 1,
    came_in: { found: 2, worth_it: 1, put_aside: 1, replies: [] },
    did: [{ text: 'Packed the role' }],
    needs: [{ id: 'action:x', title: 'Right-to-work check', state: 'open' }],
    standing: { waiting: 3, replied: 1, to_send: 1 }, summary: 'One urgent thing',
  }
  const out = await readMorning('2026-12-14', { root: '/r', code: '/c', read: async (q, opts) => { calls.push([q, opts]); return contract } })
  assert.deepEqual(out, contract)
  assert.deepEqual(calls, [['morning', { root: '/r', code: '/c', id: '2026-12-14' }]])
  await assert.rejects(readMorning('2026-02-30', { root: '/r', read: async () => contract }), (e) => e.status === 400 && /morning day/.test(e.message))
  await assert.rejects(readMorning('2026-12-14', { root: '/r', read: async () => { throw new Error('hj exited 2') } }), /could not read the morning: hj exited 2/)
  await assert.rejects(readMorning('2026-12-14', { root: '/r', read: async () => ({ error: 'no morning built for 2026-12-14' }) }), /no morning built/)

  const resource = makeResource({ port: 3181, read: async (q) => ({ q }), morning: async (id) => { seen.push(id); return contract } })
  const get = (qs) => resource(new Request(`http://placeholder${ROUTE}?${qs}`, { headers: { host: '127.0.0.1:3181' } }))
  const ok = await get('q=morning&id=2026-12-14')
  assert.equal(ok.status, 200)
  assert.deepEqual((await ok.json()).data, contract)
  assert.deepEqual(seen, ['2026-12-14'])
  for (const qs of ['q=morning', 'q=morning&id=2026-1-1', 'q=morning&id=..%2Fx', 'q=morning&id=2026-02-30']) {
    const res = await get(qs)
    assert.equal(res.status, 400, qs)
    assert.match((await res.json()).error, /morning day/, qs)
  }
  const failing = makeResource({ port: 3181, read: async () => ({}), morning: async () => { throw new Error('hj morning failed') } })
  const bad = await failing(new Request(`http://placeholder${ROUTE}?q=morning&id=2026-12-14`, { headers: { host: '127.0.0.1:3181' } }))
  assert.equal(bad.status, 500)
  assert.match((await bad.json()).error, /hj morning failed/)
})

test('032 S3: the morning file check is read-only and safe for a bad id', async () => {
  const root = mkdtempSync(join(tmpdir(), 'hj-morning-file-'))
  try {
    mkdirSync(join(root, 'campaign', 'mornings'), { recursive: true })
    assert.equal(await morningFileExists(root, '2026-12-14'), false)
    writeFileSync(join(root, 'campaign', 'mornings', '2026-12-14.json'), '{"id":"2026-12-14"}\n')
    assert.equal(await morningFileExists(root, '2026-12-14'), true)
    assert.equal(await morningFileExists(root, '../x'), false)
    assert.equal(await morningFileExists(join(root, 'missing'), '2026-12-14'), false)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('032 S3: a valid day without a morning file keeps hj\'s clear error JSON from stdout', async () => {
  const words = 'no morning for 2026-12-14: campaign/mornings/2026-12-14.json is not there; build it with hj morning build'
  const exec = async () => {
    const error = new Error('Command failed: node hj/bin/hj.mjs morning --json --id 2026-12-14')
    error.code = 1
    error.stdout = `${JSON.stringify({ error: words })}\n`
    error.stderr = ''
    throw error
  }
  await assert.rejects(runRead('morning', { root: '/r', code: '/c', id: '2026-12-14', exec }), (e) => {
    assert.equal(e.message, words)
    assert.equal(e.status, 404)
    return true
  })
  const read = (q, opts) => runRead(q, { ...opts, exec })
  await assert.rejects(readMorning('2026-12-14', { root: '/r', code: '/c', read }), (e) => {
    assert.equal(e.message, words)
    assert.equal(e.status, 404)
    return true
  })
  // A rejected read carrying hj's stdout directly (not only through runRead) also keeps its words.
  const direct = async () => {
    const error = new Error('Command failed')
    error.stdout = JSON.stringify({ error: words })
    error.code = 1
    throw error
  }
  await assert.rejects(readMorning('2026-12-14', { root: '/r', read: direct }), (e) => e.status === 404 && e.message === words)
  const resource = makeResource({ port: 3181, read: async () => ({}), morning: (id) => readMorning(id, { root: '/r', code: '/c', read }) })
  const res = await resource(new Request(`http://placeholder${ROUTE}?q=morning&id=2026-12-14`, { headers: { host: '127.0.0.1:3181' } }))
  assert.equal(res.status, 404)
  assert.deepEqual(await res.json(), { ok: false, q: 'morning', error: words })
})

test('032 S3: homeSessionOf follows the lead note, the Today title, then a sole app-workspace Hax session', () => {
  const ws = '/ws/app'
  const mk = (id, cwd, title, extra = {}) => ({ id, header: { agentPreset: 'hax', cwd, createdAt: extra.createdAt ?? 1, ...(extra.header ?? {}) }, ...extra })
  const a = mk('a', ws, 'Other', { createdAt: 10 })
  const b = mk('b', ws, 'Today', { createdAt: 5 })
  const c = mk('c', ws, 'Another', { createdAt: 20 })
  const sub = mk('sub', ws, 'Today', { origin: 'subagent' })
  const otherPreset = mk('other', ws, 'Today', { header: { agentPreset: 'standard', cwd: ws } })
  const elsewhere = mk('away', '/ws/other', 'Today')
  const titles = { a: { title: 'Other' }, b: { title: 'Today' }, c: { title: 'Another' }, sub: { title: 'Today' }, other: { title: 'Today' }, away: { title: 'Today' } }
  const sessionTitle = { get: (s) => titles[s.id] }
  assert.deepEqual(homeCandidates({ sessions: [a, b, c, sub, otherPreset, elsewhere], workspace: ws, sessionTitle }).map((s) => s.id), ['c', 'a', 'b'], 'root Hax sessions in the app folder, newest first')
  assert.equal(homeSessionOf({ homeId: 'c', sessions: [a, b, c], workspace: ws, sessionTitle }), c, 'the noted lead talk wins')
  assert.equal(homeSessionOf({ homeId: 'gone', sessions: [a, b, c], workspace: ws, sessionTitle }), b, 'a stale note falls back to the Today chat')
  assert.equal(homeSessionOf({ sessions: [a, b, c], workspace: ws, sessionTitle }), b)
  assert.equal(homeSessionOf({ sessions: [a, c], workspace: ws, sessionTitle }), null, 'several untitled candidates wait for the note')
  assert.equal(homeSessionOf({ sessions: [a], workspace: ws, sessionTitle }), a, 'a sole app-workspace Hax session is the home talk')
  assert.equal(homeSessionOf({ sessions: [sub, otherPreset, elsewhere], workspace: ws, sessionTitle }), null)
  assert.equal(homeSessionOf({ sessions: null, workspace: ws, sessionTitle }), null)
})

test('032 S3: appendMorning appends once per day and never while a turn is open', async () => {
  const events = []
  const session = {
    id: 'lead-1',
    header: { agentPreset: 'hax', cwd: '/ws' },
    get seq() { return events.length },
    readEvents: async () => events.slice(),
    append: (type, data) => { const e = { type, data, seq: events.length }; events.push(e); return e },
  }
  let open = true
  const agents = { turnBoundaryOf: () => ({ openTurnStartSeq: open ? 0 : null }) }
  assert.equal(await sessionHasMorning(session, '2026-12-14'), false)
  const skipped = await appendMorning({ session, id: '2026-12-14', agents })
  assert.equal(skipped.appended, false)
  assert.equal(skipped.reason, 'turn-open')
  assert.equal(events.length, 0)
  assert.equal(await sessionTurnIsOpen(session, agents), true)
  open = false
  const first = await appendMorning({ session, id: '2026-12-14', agents })
  assert.equal(first.appended, true)
  assert.deepEqual(events, [{ type: MORNING_EVENT, data: { id: '2026-12-14' }, seq: 0 }])
  assert.equal(await sessionHasMorning(session, '2026-12-14'), true)
  const second = await appendMorning({ session, id: '2026-12-14', agents })
  assert.equal(second.appended, false)
  assert.equal(second.reason, 'already')
  assert.equal(events.length, 1, 'never two morning events with one id in a session')
  // The fallback turn scan reads the committed log when no projection is passed.
  const logged = []
  const bare = { id: 'lead-2', readEvents: async () => logged, append: (type, data) => { logged.push({ type, data }); return logged.at(-1) } }
  logged.push({ type: 'turn/start', data: { turn: 1 } })
  assert.equal(await sessionTurnIsOpen(bare, null), true)
  logged.push({ type: 'turn/end', data: { turn: 1 } })
  assert.equal(await sessionTurnIsOpen(bare, null), false)
})

test('032 S3: a failed flush after the morning append is logged and does not undo the append', async () => {
  const root = mkdtempSync(join(tmpdir(), 'hj-morning-flush-'))
  try {
    mkdirSync(join(root, 'campaign', 'mornings'), { recursive: true })
    writeFileSync(join(root, 'campaign', 'mornings', '2026-12-14.json'), '{"id":"2026-12-14"}\n')
    const events = []
    const session = {
      id: 'lead-1', header: { agentPreset: 'hax', cwd: '/ws', createdAt: 1 },
      get seq() { return events.length },
      readEvents: async () => events.slice(),
      append: (type, data) => { const e = { type, data, seq: events.length }; events.push(e); return e },
    }
    const logs = []
    const keeper = createMorningKeeper({
      root, workspace: '/ws', title: 'Today', now: () => new Date('2026-12-14T08:05:00Z'),
      enabled: true,
      getSessions: () => ({ list: () => [session], flush: async () => { throw new Error('flush failed') } }),
      getAgents: () => ({ turnBoundaryOf: () => ({ openTurnStartSeq: null }) }),
      getSessionTitle: () => ({ get: () => ({ title: 'Today' }) }),
      log: (message, error) => { logs.push([message, String(error?.message ?? error)]) },
    })
    const out = await keeper.check('flush-failure')
    assert.equal(out.appended, true)
    assert.equal(out.id, '2026-12-14')
    assert.deepEqual(events.map((e) => [e.type, e.data.id]), [[MORNING_EVENT, '2026-12-14']])
    assert.equal(logs.length, 1)
    assert.match(logs[0][0], /could not flush the morning append on lead-1/)
    assert.match(logs[0][1], /flush failed/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('032 S3: createMorningKeeper appends on the next chance, between turns, once per day', async () => {
  const root = mkdtempSync(join(tmpdir(), 'hj-morning-keeper-'))
  try {
    mkdirSync(join(root, 'campaign', 'mornings'), { recursive: true })
    writeFileSync(join(root, 'campaign', 'mornings', '2026-12-14.json'), '{"id":"2026-12-14"}\n')
    writeFileSync(join(root, 'campaign', 'mornings', '2026-12-15.json'), '{"id":"2026-12-15"}\n')
    const events = []
    const makeSession = (id, cwd = '/ws') => ({
      id, header: { agentPreset: 'hax', cwd, createdAt: 1 },
      get seq() { return events.length },
      readEvents: async () => events.slice(),
      append: (type, data) => { const e = { type, data, seq: events.length }; events.push(e); return e },
    })
    const first = makeSession('lead-1')
    const second = makeSession('lead-2')
    let live = []
    let title = 'Today'
    let openTurn = false
    let clock = new Date('2026-12-14T08:05:00Z')
    let flushed = 0
    const sessionsService = { list: () => live, flush: async () => { flushed++ } }
    const agents = { turnBoundaryOf: () => ({ openTurnStartSeq: openTurn ? 0 : null }) }
    const sessionTitle = { get: () => ({ title }) }
    const keeper = createMorningKeeper({
      root, workspace: '/ws', title: 'Today', now: () => clock,
      enabled: true,
      getSessions: () => sessionsService, getAgents: () => agents, getSessionTitle: () => sessionTitle,
      log: () => {},
    })
    const none = await keeper.check('no-session')
    assert.equal(none.appended, false)
    assert.equal(none.reason, 'no-session')
    live = [first]
    const appended = await keeper.check('first')
    assert.equal(appended.appended, true)
    assert.equal(appended.id, '2026-12-14')
    assert.equal(appended.sessionId, 'lead-1')
    assert.equal(flushed, 1)
    assert.deepEqual(events.map((e) => [e.type, e.data.id]), [[MORNING_EVENT, '2026-12-14']])
    const again = await keeper.check('again')
    assert.equal(again.appended, false)
    assert.equal(again.reason, 'already')
    assert.equal(events.length, 1)
    // Next day: wait while a turn is open, then append once the turn boundary is reached.
    clock = new Date('2026-12-15T08:05:00Z')
    openTurn = true
    const waiting = await keeper.check('turn-open')
    assert.equal(waiting.appended, false)
    assert.equal(waiting.reason, 'turn-open')
    assert.equal(events.length, 1)
    openTurn = false
    const nextDay = await keeper.check('turn-end')
    assert.equal(nextDay.appended, true)
    assert.equal(nextDay.id, '2026-12-15')
    assert.deepEqual(events.map((e) => e.data.id), ['2026-12-14', '2026-12-15'])
    // No morning file for the current day means no append.
    clock = new Date('2026-12-16T08:05:00Z')
    const noFile = await keeper.check('no-file')
    assert.equal(noFile.reason, 'no-file')
    // The client's lead note moves the home talk, even when several sessions share the folder.
    writeFileSync(join(root, 'campaign', 'mornings', '2026-12-16.json'), '{"id":"2026-12-16"}\n')
    title = 'Other'
    live = [first, second]
    assert.equal((await keeper.check('ambiguous')).reason, 'no-session')
    assert.equal(keeper.noteHome('lead-2'), true)
    const moved = await keeper.check('lead-note')
    assert.equal(moved.appended, true)
    assert.equal(moved.sessionId, 'lead-2')
    assert.equal(events.at(-1).data.id, '2026-12-16')
    keeper.dispose()
    assert.equal((await keeper.check('after-dispose')).reason, 'disposed')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('032 S3: attachMorningHost defers session/created and turn/end outside the dispatch, and disposes cleanly', async () => {
  const root = mkdtempSync(join(tmpdir(), 'hj-morning-host-'))
  const wait = (ms = 25) => new Promise((resolve) => setTimeout(resolve, ms))
  try {
    mkdirSync(join(root, 'campaign', 'mornings'), { recursive: true })
    writeFileSync(join(root, 'campaign', 'mornings', '2026-12-14.json'), '{"id":"2026-12-14"}\n')
    writeFileSync(join(root, 'campaign', 'mornings', '2026-12-15.json'), '{"id":"2026-12-15"}\n')
    const events = []
    const session = {
      id: 'lead-1', header: { agentPreset: 'hax', cwd: '/ws', createdAt: 1 },
      get seq() { return events.length },
      readEvents: async () => events.slice(),
      append: (type, data) => { const e = { type, data, seq: events.length }; events.push(e); return e },
    }
    let clock = new Date('2026-12-14T08:05:00Z')
    let openTurn = false
    const sessionsService = { list: () => [session], flush: async () => {} }
    const agents = { turnBoundaryOf: () => ({ openTurnStartSeq: openTurn ? 0 : null }) }
    const sessionTitle = { get: () => ({ title: 'Today' }) }
    const keeper = createMorningKeeper({
      root, workspace: '/ws', title: 'Today', now: () => clock,
      enabled: true,
      getSessions: () => sessionsService, getAgents: () => agents, getSessionTitle: () => sessionTitle, log: () => {},
    })
    const listeners = new Map()
    const ctx = {
      on(name, fn) {
        listeners.set(name, fn)
        return () => { listeners.delete(name) }
      },
    }
    let timerFn = null
    let timerMs = null
    let cleared = 0
    const dispose = attachMorningHost(ctx, keeper, {
      retryMs: 4321,
      setTimer: (fn, ms) => { timerFn = fn; timerMs = ms; return { id: 1 } },
      clearTimer: () => { cleared++ },
    })
    assert.equal(timerMs, 4321)
    assert.equal(typeof timerFn, 'function')
    assert.ok(listeners.has('session/created') && listeners.has('session/event') && listeners.has('session/disposed'))
    await wait()
    assert.deepEqual(events.map((e) => e.data.id), ['2026-12-14'], 'the start trigger appends the morning')
    // session/created: deferred, not appended inside the listener call.
    clock = new Date('2026-12-15T08:05:00Z')
    openTurn = true
    listeners.get('session/created')(session)
    assert.equal(events.length, 1, 'nothing appends synchronously inside session/created')
    await wait()
    assert.equal(events.length, 1, 'an open turn keeps the morning waiting')
    // turn/end: deferred outside the dispatch, then appends once the turn is closed.
    openTurn = false
    listeners.get('session/event')(session, { type: 'turn/end' })
    assert.equal(events.length, 1, 'nothing appends synchronously inside the turn/end dispatch')
    await wait()
    assert.deepEqual(events.map((e) => e.data.id), ['2026-12-14', '2026-12-15'])
    // A retry tick runs a check and finds the morning already appended.
    timerFn()
    await wait()
    assert.equal(events.length, 2)
    // The lead note and answer route move the home talk; session/disposed forgets it.
    assert.equal(keeper.noteHome('lead-1'), true)
    listeners.get('session/disposed')(session)
    assert.equal(keeper.homeId, null)
    dispose()
    assert.equal(cleared, 1)
    assert.equal(listeners.size, 0)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('032 S3: the morning append is gated off by default; no listener, timer or session write without config.morningEvent', async () => {
  const root = mkdtempSync(join(tmpdir(), 'hj-morning-gated-'))
  try {
    mkdirSync(join(root, 'campaign', 'mornings'), { recursive: true })
    writeFileSync(join(root, 'campaign', 'mornings', '2026-12-14.json'), '{"id":"2026-12-14"}\n')
    const events = []
    const session = {
      id: 'lead-1', header: { agentPreset: 'hax', cwd: '/ws', createdAt: 1 },
      get seq() { return events.length },
      readEvents: async () => events.slice(),
      append: (type, data) => { const e = { type, data, seq: events.length }; events.push(e); return e },
    }
    const keeper = createMorningKeeper({
      root, workspace: '/ws', title: 'Today', now: () => new Date('2026-12-14T08:05:00Z'),
      getSessions: () => ({ list: () => [session], flush: async () => {} }),
      getAgents: () => ({ turnBoundaryOf: () => ({ openTurnStartSeq: null }) }),
      getSessionTitle: () => ({ get: () => ({ title: 'Today' }) }),
      log: () => {},
    })
    assert.equal(keeper.enabled, false)
    assert.deepEqual(await keeper.check('default-off'), { appended: false, reason: 'disabled' })
    assert.deepEqual(await keeper.schedule('default-off'), { appended: false, reason: 'disabled' })
    assert.equal(keeper.noteHome('lead-1'), true, 'the home note may still be remembered in memory')
    assert.deepEqual(await keeper.check('after-note'), { appended: false, reason: 'disabled' })
    assert.deepEqual(events, [], 'nothing is appended to the session while gated off')
    const listeners = new Map()
    let timerStarted = false
    const dispose = attachMorningHost({
      on(name, fn) { listeners.set(name, fn); return () => listeners.delete(name) },
    }, keeper, { setTimer: () => { timerStarted = true; return { unref() {} } }, clearTimer: () => {} })
    assert.equal(listeners.size, 0, 'no lifecycle listeners attach while gated off')
    assert.equal(timerStarted, false, 'no retry timer starts while gated off')
    dispose()
    assert.deepEqual(events, [])
    // The real bundle and dev profiles do not turn the append on.
    const repo = resolve(import.meta.dirname, '..', '..', '..', '..')
    for (const patch of ['cordis.patch.yml', 'dev.patch.yml']) {
      const text = readFileSync(join(repo, 'harness', 'dsh', 'haxjobs', patch), 'utf8')
      assert.ok(!/morningEvent\s*:\s*true/.test(text), `${patch} does not enable the gated morning append`)
    }
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('032 S3: POST /haxjobs/home notes the lead talk and is guarded like the other write routes', async () => {
  assert.equal(HOME_ROUTE, '/haxjobs/home')
  const noted = []
  const scheduled = []
  const keeper = { noteHome: (id) => { noted.push(id); return true }, schedule: (r) => { scheduled.push(r) } }
  const handler = makeHomeNote({ port: 3199, keeper })
  const call = (body, method = 'POST', headers = {}) => new Promise(async (resolve) => {
    const req = Readable.from(method === 'POST' ? [Buffer.from(JSON.stringify(body))] : [])
    req.method = method
    req.headers = { host: '127.0.0.1:3199', origin: 'http://127.0.0.1:3199', 'content-type': 'application/json', 'sec-fetch-site': 'same-origin', ...headers }
    const res = { statusCode: 0, headers: {}, setHeader(k, v) { this.headers[k] = v }, end(text) { resolve({ status: this.statusCode, body: JSON.parse(text) }) } }
    await handler(req, res)
  })
  const ok = await call({ sessionId: '  haxjobs-lead-1  ' })
  assert.equal(ok.status, 200)
  assert.deepEqual(ok.body, { ok: true, sessionId: 'haxjobs-lead-1' })
  assert.deepEqual(noted, ['haxjobs-lead-1'])
  assert.deepEqual(scheduled, ['lead-note'])
  const bad = await call({ sessionId: 'not a session!' })
  assert.equal(bad.status, 400)
  assert.match(bad.body.error, /sessionId/)
  // Plan 033 S3: GET reads the noted home back; a note with no home reads null.
  const read = await call(null, 'GET')
  assert.equal(read.status, 200)
  assert.deepEqual(read.body, { ok: true, homeId: null })
  const notedKeeper = { noteHome: () => true, homeId: 'haxjobs-lead-1' }
  const withHome = await new Promise(async (resolve) => {
    const h = makeHomeNote({ port: 3199, keeper: notedKeeper })
    const req = Readable.from([])
    req.method = 'GET'
    req.headers = { host: '127.0.0.1:3199', 'sec-fetch-site': 'same-origin' }
    const res = { statusCode: 0, headers: {}, setHeader(k, v) { this.headers[k] = v }, end(text) { resolve({ status: this.statusCode, body: JSON.parse(text) }) } }
    await h(req, res)
  })
  assert.deepEqual(withHome.body, { ok: true, homeId: 'haxjobs-lead-1' })
  assert.equal((await call({ sessionId: 'x' }, 'POST', { origin: 'http://evil.test' })).status, 403)
})

test('032 S3: an answer-started chat and an answer sent to an open chat note the home talk', async () => {
  const made = []
  const ws = sessionWorkspace()
  const ctx = {
    agents: { create: async () => ({ agent: { session: { id: 's' } } }) },
    agentPresets: { resolve: async () => ({ id: 'hax' }), acquireScope: async () => ({ [Symbol.dispose]: () => {} }), mount: async () => {} },
    workspaceRegistry: { create: async (p) => ({ path: p, attachSession: async () => {} }) },
    permissionPresets: { set: () => {} },
    sessionTitle: { rename: () => {} },
    agentDefaultModel: { currentSelection: () => ({ provider: 'deepseek-api-key', model: 'deepseek-flash' }) },
  }
  try {
    const create = makeCreator(ctx, { workspace: ws.dir, permissionPreset: 'campaign', title: 'Today' }, { onHome: (id) => made.push(id) })
    await create()
    assert.equal(made.length, 1)
    assert.match(made[0], /^haxjobs-/)
    await create({ title: 'Prep: Kroo, Analyst' })
    assert.equal(made.length, 1, 'a task chat with its own title is not the home talk')
  } finally { ws.done() }

  const homeSeen = []
  const agents = { get: (id) => (id === 'open' ? { followup: () => {} } : undefined) }
  const handler = makeAnswer({ port: 3199, agents, create: async () => { throw new Error('not needed') }, onHome: (id) => homeSeen.push(id) })
  const replied = await new Promise(async (resolve) => {
    const req = Readable.from([Buffer.from(JSON.stringify({ sessionId: 'open', text: 'Hello' }))])
    req.method = 'POST'
    req.headers = { host: '127.0.0.1:3199', origin: 'http://127.0.0.1:3199', 'sec-fetch-site': 'same-origin' }
    const res = { statusCode: 0, headers: {}, setHeader(k, v) { this.headers[k] = v }, end(text) { resolve({ status: this.statusCode, body: JSON.parse(text) }) } }
    await handler(req, res)
  })
  assert.equal(replied.status, 200)
  assert.deepEqual(homeSeen, ['open'])
})

test('P0-4: makeCreator allows the empty setup workspace and a valid person, and refuses HOME, escapes and secrets', async () => {
  const home = mkdtempSync(join(tmpdir(), 'hj-session-refuse-'))
  const outside = mkdtempSync(join(tmpdir(), 'hj-session-outside-'))
  const previous = process.env.HAXJOBS_HOME
  process.env.HAXJOBS_HOME = home
  try {
    writePerson(outside)
    mkdirSync(join(home, 'setup'), { recursive: true })
    mkdirSync(join(home, 'people'), { recursive: true })
    symlinkSync(outside, join(home, 'people', 'linked'))
    let workspacesCreated = 0
    let agentsCreated = 0
    const ctx = {
      agents: { create: async () => { agentsCreated++; return { agent: { session: { id: 's' } } } } },
      agentPresets: { resolve: async () => ({ id: 'hax' }), acquireScope: async () => ({ [Symbol.dispose]: () => {} }), mount: async () => {} },
      workspaceRegistry: { create: async (p) => { workspacesCreated++; return { path: p, attachSession: async () => {} } } },
      permissionPresets: { set: () => {} },
      sessionTitle: { rename: () => {} },
    }
    for (const workspace of [home, join(home, 'people'), join(home, 'people', 'missing'), join(home, 'people', 'linked'), outside]) {
      const create = makeCreator(ctx, { workspace, permissionPreset: 'campaign', title: 'Today' })
      await assert.rejects(() => create(), /P0-4/, workspace)
    }
    assert.equal(workspacesCreated, 0, 'no workspace was created')
    assert.equal(agentsCreated, 0, 'no agent started')
    // A first-run session may run in the empty setup workspace...
    const setup = join(home, 'setup')
    const createSetup = makeCreator(ctx, { workspace: setup, permissionPreset: 'campaign', title: 'Today' })
    assert.match((await createSetup()).sessionId, /^haxjobs-/)
    assert.equal(workspacesCreated, 1)
    assert.equal(agentsCreated, 1)
    // ...but a setup workspace holding a secret path is refused.
    writeFileSync(join(setup, '.env'), 'X=1\n')
    await assert.rejects(() => makeCreator(ctx, { workspace: setup, permissionPreset: 'campaign', title: 'Today' })(), /P0-4/)
    assert.equal(agentsCreated, 1)
    // A real person workspace works, and its manifest id must match the folder.
    const person = join(home, 'people', 'test')
    mkdirSync(person, { recursive: true })
    writePerson(person)
    const create = makeCreator(ctx, { workspace: person, permissionPreset: 'campaign', title: 'Today' })
    assert.match((await create()).sessionId, /^haxjobs-/)
    assert.equal(workspacesCreated, 2)
    assert.equal(agentsCreated, 2)
    // Without HAXJOBS_HOME there is no home to trust, so sessions fail closed too.
    delete process.env.HAXJOBS_HOME
    const noHome = makeCreator(ctx, { workspace: person, permissionPreset: 'campaign', title: 'Today' })
    await assert.rejects(() => noHome(), /HAXJOBS_HOME/)
  } finally {
    if (previous === undefined) delete process.env.HAXJOBS_HOME
    else process.env.HAXJOBS_HOME = previous
    rmSync(home, { recursive: true, force: true })
    rmSync(outside, { recursive: true, force: true })
  }
})

// ---- Plan 032 S4: Jobs reads, A job detail and contest_gate ----

test('032 S4: jobs and watch_inbox plan their hj arguments and bad tab or day never starts a process', async () => {
  assert.deepEqual(JOB_TABS, ['new', 'worth', 'ready', 'sent', 'back', 'later', 'aside'])
  for (const tab of JOB_TABS) assert.deepEqual(planRead('jobs', { tab }), ['jobs', '--json', '--tab', tab])
  assert.deepEqual(planRead('jobs'), ['jobs', '--json'])
  assert.deepEqual(planRead('jobs', {}), ['jobs', '--json'])
  for (const tab of ['', 'all', 'NEW', 'ready ', null, 6, '../x']) {
    assert.equal(planRead('jobs', { tab }), null, JSON.stringify(tab))
  }
  assert.deepEqual(planRead('watch_inbox'), ['watch', 'inbox', '--json'])
  assert.deepEqual(planRead('watch_inbox', {}), ['watch', 'inbox', '--json'])
  assert.deepEqual(planRead('watch_inbox', { day: '2026-12-14' }), ['watch', 'inbox', '--json', '--day', '2026-12-14'])
  for (const day of ['', '2026-1-1', '2026-02-30', '../x', null, 6]) {
    assert.equal(planRead('watch_inbox', { day }), null, JSON.stringify(day))
  }
  const calls = []
  const exec = async (file, args, opts) => { calls.push({ file, args, opts }); return { stdout: '{}' } }
  await runRead('jobs', { root: '/r', code: '/c', exec })
  await runRead('jobs', { root: '/r', code: '/c', tab: 'ready', exec })
  await runRead('watch_inbox', { root: '/r', code: '/c', exec })
  await runRead('watch_inbox', { root: '/r', code: '/c', day: '2026-12-14', exec })
  assert.deepEqual(calls.map((c) => c.args), [
    ['/c/hj/bin/hj.mjs', 'jobs', '--json'],
    ['/c/hj/bin/hj.mjs', 'jobs', '--json', '--tab', 'ready'],
    ['/c/hj/bin/hj.mjs', 'watch', 'inbox', '--json'],
    ['/c/hj/bin/hj.mjs', 'watch', 'inbox', '--json', '--day', '2026-12-14'],
  ])
  assert.ok(calls.every((c) => c.opts.cwd === '/r'))
  await assert.rejects(runRead('jobs', { root: '/r', code: '/c', tab: 'bogus', exec }), (e) => e.status === 400 && /tab/.test(e.message))
  await assert.rejects(runRead('watch_inbox', { root: '/r', code: '/c', day: '2026-02-30', exec }), (e) => e.status === 400 && /day/.test(e.message))
  assert.equal(calls.length, 4, 'a bad tab or day never runs hj')
})

test('032 S4: the resource passes jobs tab and watch day to the read, and refuses bad ones with 400', async () => {
  const seen = []
  const resource = makeResource({ port: 3181, read: async (q, input) => { seen.push([q, input]); return { q, input } } })
  const get = (qs) => resource(new Request(`http://placeholder${ROUTE}?${qs}`, { headers: { host: '127.0.0.1:3181' } }))
  const jobs = await get('q=jobs&tab=ready')
  assert.equal(jobs.status, 200)
  assert.deepEqual(await jobs.json(), { ok: true, q: 'jobs', data: { q: 'jobs', input: { tab: 'ready' } } })
  const all = await get('q=jobs')
  assert.deepEqual(await all.json(), { ok: true, q: 'jobs', data: { q: 'jobs', input: {} } })
  const inbox = await get('q=watch_inbox&day=2026-12-14')
  assert.equal(inbox.status, 200)
  assert.deepEqual(await inbox.json(), { ok: true, q: 'watch_inbox', data: { q: 'watch_inbox', input: { day: '2026-12-14' } } })
  const latest = await get('q=watch_inbox')
  assert.deepEqual(await latest.json(), { ok: true, q: 'watch_inbox', data: { q: 'watch_inbox', input: {} } })
  for (const qs of ['q=jobs&tab=bogus', 'q=jobs&tab=', 'q=jobs&tab=..%2Fx']) {
    const res = await get(qs)
    assert.equal(res.status, 400, qs)
    assert.match((await res.json()).error, /tab must be one of/, qs)
  }
  for (const qs of ['q=watch_inbox&day=2026-02-30', 'q=watch_inbox&day=', 'q=watch_inbox&day=..%2Fx']) {
    const res = await get(qs)
    assert.equal(res.status, 400, qs)
    assert.match((await res.json()).error, /calendar day/, qs)
  }
  assert.equal(seen.length, 4, 'a bad tab or day never reaches the read')
})

test('032 S4: readRole merges jobDetail over papers and pack, and keeps the base when detail is absent or fails', async () => {
  const id = '2026-12-08-acme-analyst'
  const timeline = JSON.stringify({ ts: '2026-12-08T09:00:00Z', event: 'role/scored', app_id: id, company: 'Acme', role: 'Analyst', url: 'https://x/y' }) + '\n'
  const files = { 'SEND.md': 'what', 'fit.md': 'why' }
  const readFile = async (p) => {
    if (p === '/r/campaign/timeline.jsonl') return timeline
    const f = p.split('/').at(-1)
    if (!(f in files)) { const e = new Error('ENOENT'); e.code = 'ENOENT'; throw e }
    return files[f]
  }
  const detail = {
    app_id: id, company: 'Acme', role: 'Analyst', url: 'https://x/y', stage: 'packed', stage_label: 'Packed', stage_n: 4,
    tab: 'ready', ended: null, place: 'London', pay: null, closes: null, closes_when: null, path: 'support', path_name: 'Technical support',
    answer: 'Packed and read back; waiting on your referees.', flags: [], found: { on: '2026-12-08', when: '8 Dec', via: 'owner', via_label: 'From you', source: null },
    score: 72, verdict: 'APPLY', facts: [['Where', 'London']], state: 'Packed and read back. Waiting on your referees.',
    assess: { verdict: 'fail', stopped_at: 'gates', steps: [] }, story: [{ on: '2026-12-08', when: '8 Dec', text: 'Found by you' }],
    applying: { site: 'Greenhouse', platform: 'greenhouse', account: { exists: false, method: null, created: null }, mode: 'walk', mode_label: 'Walked through with you', steps: [] },
    after: [], people: [],
  }
  const called = []
  const out = await readRole(id, { root: '/r', readFile, jobDetail: async (root, appId) => { called.push([root, appId]); return detail } })
  assert.deepEqual(called, [['/r', id]])
  assert.equal(out.stage, 'packed')
  assert.equal(out.stage_label, 'Packed')
  assert.equal(out.stage_n, 4)
  assert.equal(out.tab, 'ready')
  assert.deepEqual(out.story, [{ on: '2026-12-08', when: '8 Dec', text: 'Found by you' }], 'the timeline story is the new words')
  assert.deepEqual(out.facts, detail.facts)
  assert.equal(out.state, detail.state)
  assert.deepEqual(out.assess, detail.assess)
  assert.deepEqual(out.applying, detail.applying)
  assert.deepEqual(out.after, [])
  assert.deepEqual(out.people, [])
  assert.equal(out.answer, detail.answer)
  assert.equal(out.company, 'Acme')
  assert.deepEqual(out.papers.map((p) => p.name), ['SEND.md', 'fit.md'])
  assert.equal(out.pack.send, 'what')
  const base = await readRole(id, { root: '/r', readFile, jobDetail: async () => { throw new Error('no detail') } })
  assert.equal(base.app_id, id)
  assert.equal(base.stage, undefined)
  assert.equal(base.company, 'Acme')
  assert.equal(base.papers.length, 2)
  assert.ok(Array.isArray(base.story))
  const errorOnly = await readRole(id, { root: '/r', readFile, jobDetail: async () => ({ error: 'not found' }) })
  assert.equal(errorOnly.stage, undefined)
  assert.equal(errorOnly.papers.length, 2)
  const noCompany = await readRole(id, { root: '/r', readFile, jobDetail: async () => ({ ...detail, company: null }) })
  assert.equal(noCompany.company, 'Acme', 'the timeline company fills a missing detail company')
})

test('032 S4: readRole merges the real jobDetail from a temp campaign fixture', async () => {
  const root = mkdtempSync(join(tmpdir(), 'hj-host-role-'))
  try {
    // jobDetail reads through hj's person folder manifest; write a minimal one inside the temp folder.
    writeFileSync(join(root, 'hax.person.json'), JSON.stringify({
      schema: 'hax.person/1',
      person: { id: 'fixture', full_name: 'Fixture Person', file_stem: 'Fixture' },
      campaign: { id: 'c1' },
      paths: {
        applicant_model: 'model/.built.json', model_sources: 'model', answer_bank: 'bank.json',
        targeting: 'campaign/targeting.md', decisions: 'campaign/surfaces/DECISIONS.md',
        person_rules: 'campaign/person-rules.md', owner_actions: 'campaign/owner-actions.md',
        policy: 'campaign/surfaces/policy.json', cv_dir: 'cv', cv_style: 'cv/style.json',
        applications: 'campaign/applications', timeline: 'campaign/timeline.jsonl', watch_inbox: 'campaign/watch/inbox',
      },
    }, null, 2))
    const id = '2026-12-08-acme-analyst'
    const appDir = join(root, 'campaign', 'applications', id)
    mkdirSync(appDir, { recursive: true })
    writeFileSync(join(appDir, 'SEND.md'), 'what goes out\n')
    const lines = [
      { ts: '2026-12-08T09:00:00Z', event: 'role/scored', app_id: id, company: 'Acme', role: 'Analyst', url: 'https://x/y', first_seen_at: '2026-12-08', verdict: 'APPLY', score: 72 },
      { ts: '2026-12-09T10:00:00Z', event: 'application/staged', app_id: id, company: 'Acme', role: 'Analyst', url: 'https://x/y' },
    ].map((e) => JSON.stringify(e)).join('\n') + '\n'
    writeFileSync(join(root, 'campaign', 'timeline.jsonl'), lines)
    const out = await readRole(id, { root })
    assert.equal(out.app_id, id)
    assert.deepEqual(out.papers.map((p) => p.name), ['SEND.md'])
    assert.equal(out.stage, 'packed')
    assert.equal(out.stage_label, 'Packed')
    assert.equal(out.stage_n, 4)
    assert.equal(out.tab, 'ready')
    assert.equal(out.company, 'Acme')
    assert.equal(out.role, 'Analyst')
    assert.equal(out.url, 'https://x/y')
    assert.ok(Array.isArray(out.facts))
    assert.ok(typeof out.state === 'string' || out.state === null)
    assert.ok(Array.isArray(out.story) && out.story.length > 0)
    assert.ok(out.story.every((s) => typeof s.on === 'string' && typeof s.when === 'string' && typeof s.text === 'string'), 'story is the new [{on, when, text}] shape')
    assert.ok('ended' in out && 'assess' in out && 'applying' in out && 'after' in out && 'people' in out)
    assert.ok(Array.isArray(out.after) && Array.isArray(out.people))
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('032 S4: contest_gate checks a role, gate and words, sends them to hj, and runs as an instant op', async () => {
  const id = '2026-12-08-acme-analyst'
  const body = { op: 'contest_gate', app_id: id, gate: 'place', words: '  The office is in Waterloo, London.  ' }
  const parsed = parseOp(body)
  assert.deepEqual(parsed, { op: 'contest_gate', app_id: id, gate: 'place', words: 'The office is in Waterloo, London.' })
  const plan = opArgs('plan', parsed)
  assert.deepEqual(plan, ['op', 'plan', 'contest_gate', '--app', id, '--gate', 'place', '--words', 'The office is in Waterloo, London.', '--json'])
  const run = opArgs('run', parsed)
  assert.deepEqual(run, ['op', 'run', 'contest_gate', '--app', id, '--gate', 'place', '--words', 'The office is in Waterloo, London.', '--json', '--by', 'owner', '--model', 'haxjobs-app', '--client', 'HaxJobs app'])
  const bad = [
    { op: 'contest_gate', gate: 'place', words: 'x' },
    { op: 'contest_gate', app_id: '..', gate: 'place', words: 'x' },
    { op: 'contest_gate', app_id: id, gate: 'Place', words: 'x' },
    { op: 'contest_gate', app_id: id, gate: '', words: 'x' },
    { op: 'contest_gate', app_id: id, gate: 'place' },
    { op: 'contest_gate', app_id: id, gate: 'place', words: '   ' },
    { op: 'contest_gate', app_id: id, gate: 'place', words: 'x'.repeat(1001) },
  ]
  for (const b of bad) assert.throws(() => parseOp(b), /app_id|gate|words/, JSON.stringify(b).slice(0, 90))
  assert.equal(parseOp({ op: 'contest_gate', app_id: id, gate: 'place', words: 'x'.repeat(1000) }).words.length, 1000)
  for (const op of ['check_role', 'onboard_pack', 'not_for_me', 'bring_back', 'walk_application', 'mark_sent']) {
    assert.deepEqual(parseOp({ op, app_id: id }), { op, app_id: id }, op)
  }
  assert.deepEqual(parseOp({ op: 'later', app_id: id, by_date: '2026-12-10' }), { op: 'later', app_id: id, by_date: '2026-12-10' })
  const calls = []
  const hj = async (args) => {
    calls.push(args)
    return args[1] === 'plan' ? { kind: 'instant' } : { said: 'Recorded what you said; the role is checked again.', undo: null }
  }
  const handler = makeOp({ port: 3199, hj })
  const reply = await new Promise(async (resolve) => {
    const req = Readable.from([Buffer.from(JSON.stringify(body))])
    req.method = 'POST'
    req.headers = { host: '127.0.0.1:3199', origin: 'http://127.0.0.1:3199', 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' }
    const res = { statusCode: 0, headers: {}, setHeader(k, v) { this.headers[k] = v }, end(text) { resolve({ status: this.statusCode, body: JSON.parse(text) }) } }
    await handler(req, res)
  })
  assert.equal(reply.status, 200)
  assert.deepEqual(reply.body, { ok: true, kind: 'instant', op: 'contest_gate', app_id: id, said: 'Recorded what you said; the role is checked again.', undo: null })
  assert.deepEqual(calls, [plan, run])
})

test('033 S4: parseOp carries the app job ops and the person-only check dispute', () => {
  assert.deepEqual(parseOp({ op: 'job_sent', app_id: '2026-12-12-acme-data-engineer' }), { op: 'job_sent', app_id: '2026-12-12-acme-data-engineer' })
  assert.deepEqual(parseOp({ op: 'job_aside', app_id: '2026-12-12-acme-data-engineer' }), { op: 'job_aside', app_id: '2026-12-12-acme-data-engineer' })
  assert.deepEqual(parseOp({ op: 'job_get_ready', app_id: '2026-12-12-acme-data-engineer' }), { op: 'job_get_ready', app_id: '2026-12-12-acme-data-engineer' })
  assert.deepEqual(parseOp({ op: 'check_dispute', app_id: '2026-12-12-acme-data-engineer', gate: 'place', words: ' It is in London. ' }), { op: 'check_dispute', app_id: '2026-12-12-acme-data-engineer', gate: 'place', words: 'It is in London.' })
  assert.throws(() => parseOp({ op: 'check_dispute', app_id: '2026-12-12-acme-data-engineer', gate: 'place', words: '   ' }), /words is not empty/)
})

test('033 S5: parseOp carries the track ops and the permission row, and refuses a locked send row', () => {
  assert.deepEqual(parseOp({ op: 'track_propose', id: 'ai-operations', name: '  AI operations ', aim: 'Next', branches: [' AI operations ', 'Agent operations'], why: 'Hax proposed it.' }), { op: 'track_propose', id: 'ai-operations', name: 'AI operations', aim: 'Next', branches: ['AI operations', 'Agent operations'], why: 'Hax proposed it.' })
  assert.deepEqual(parseOp({ op: 'track_agree', id: 'ai-operations' }), { op: 'track_agree', id: 'ai-operations' })
  assert.deepEqual(parseOp({ op: 'track_decline', id: 'ai-operations' }), { op: 'track_decline', id: 'ai-operations' })
  assert.deepEqual(parseOp({ op: 'track_remove', id: 'ai-operations' }), { op: 'track_remove', id: 'ai-operations' })
  assert.deepEqual(parseOp({ op: 'track_reopen', id: 'ai-operations' }), { op: 'track_reopen', id: 'ai-operations' })
  assert.deepEqual(parseOp({ op: 'permission_set', id: 'messages', value: 'always' }), { op: 'permission_set', id: 'messages', value: 'always' })
  assert.throws(() => parseOp({ op: 'permission_set', id: 'submit', value: 'always' }), /locked to Only when I name it/)
  assert.throws(() => parseOp({ op: 'permission_set', id: 'messages', value: 'named' }), /always, ask or never/)
  assert.throws(() => parseOp({ op: 'track_agree', id: 'Bad Id' }), /not a track id/)
  assert.throws(() => parseOp({ op: 'track_propose', id: 'ai-operations', name: 'AI operations', aim: 'Sideways' }), /aim must be one of/)
})

test('Gmail connector: parseOp and opArgs carry a tool permission change', () => {
  assert.deepEqual(parseOp({ op: 'mail_tool_permission_set', tool: 'mail_file', value: 'always' }), { op: 'mail_tool_permission_set', tool: 'mail_file', value: 'always' })
  assert.deepEqual(parseOp({ op: 'mail_tool_permission_set', group: 'write', value: 'never' }), { op: 'mail_tool_permission_set', group: 'write', value: 'never' })
  assert.throws(() => parseOp({ op: 'mail_tool_permission_set', tool: 'not_a_tool', value: 'always' }), /not one of the Gmail connector tools/)
  assert.throws(() => parseOp({ op: 'mail_tool_permission_set', group: 'not_a_group', value: 'always' }), /not one of the Gmail connector groups/)
  assert.throws(() => parseOp({ op: 'mail_tool_permission_set', tool: 'mail_file', group: 'write', value: 'always' }), /name a tool or a group, not both/)
  assert.throws(() => parseOp({ op: 'mail_tool_permission_set', tool: 'mail_file', value: 'yes' }), /always, ask or never/)
  assert.deepEqual(opArgs('plan', { op: 'mail_tool_permission_set', tool: 'mail_file', value: 'never' }), ['op', 'plan', 'mail_tool_permission_set', '--value', 'never', '--tool', 'mail_file', '--json'])
  assert.deepEqual(opArgs('plan', { op: 'mail_tool_permission_set', group: 'write', value: 'never' }), ['op', 'plan', 'mail_tool_permission_set', '--value', 'never', '--group', 'write', '--json'])
})


test('033 S5: hax-track-<id> composes the hax preset plugins with a track persona and falls back cleanly', async () => {
  assert.equal(trackPresetId('ai-operations'), 'hax-track-ai-operations')
  const persona = trackPersona({ id: 'ai-operations', name: 'AI operations', aim: 'Next', branches: ['AI operations', 'Agent operations'] })
  assert.match(persona, /You are the AI operations agent/)
  assert.match(persona, /AI operations, Agent operations/)
  assert.match(persona, /You own the jobs routed to your track/)
  assert.match(persona, /hj strategy list --track/)
  assert.match(persona, /never submit a role other than the one named by the owner/)
  assert.match(persona, /never send an email or message without the owner's yes/)
  // Plan 039: track agents share the get-hired objective, research and evidence mindset, case workflow and bin guard.
  const flatPersona = persona.replace(/\s+/g, ' ')
  for (const needed of [
    'Your job is to get this person hired, honestly.',
    'Decide in this order: hard rules are constraints, never trade-offs',
    'then getting this person hired, honestly; then local efficiency',
    'The default for a lead or a role on your track is to prepare, not to screen.',
    'research the company and role with dated sources',
    'read the applicant model and proof bank for the evidence that answers the employer\'s need',
    'build the hiring case (needs, evidence map, positioning, narrative, objections, honest gaps and targeted questions)',
    'run the evidence auditor and blind recruiter critic',
    'both reviews are fresh-context on deepseek-flash',
    'Tier the effort: a full case for a named or strong lead, a quick case for the rest, so nothing is silently binned.',
    'Ask the owner only what only they own, one round of at most two questions through ask_user_question in its timed mode',
    'Draft freely; sending stays owner-named and applications are always owner-named.',
    'Case before bin: an agent-initiated aside (job_aside or not_for_me) is refused unless there is a completed case, a named negative reason and a current passing auditor record; a hard gate or hard rule failure may be a fast, named skip; the owner can override.',
    'The assess gates and score stay a priority and separate from the case readiness judgement; a score alone never bins a role.',
    'Evidence comes from the applicant model and the person\'s real work, never from memory; load the lead skill for the full workflow.',
    'hj case build/show/check/audit/critic, hj case ready',
  ]) assert.ok(flatPersona.includes(needed), `track persona carries: ${needed}`)
  assert.ok(!persona.includes('\u2014'), 'no em dash in the track persona')
  const haxPlugins = [
    { id: 'persona', name: '@deepseek-ai/dsh-persona', config: { prefix: '# Hax\n\nYou are Hax.' } },
    { id: 'tool-web', name: '@deepseek-ai/dsh-tool-web', config: { fetch: true } },
  ]
  const defs = new Map([['hax', { config: { id: 'hax', plugins: haxPlugins } }]])
  const registered = []
  let unregistered = 0
  const fake = {
    definitions: defs,
    async register(def) {
      registered.push(def)
      defs.set(def.id, { config: def })
      return async () => { unregistered += 1; defs.delete(def.id) }
    },
    async resolve(id) { const r = defs.get(id); return r ? { id, ...(r.broken ? { broken: r.broken } : {}) } : null },
  }
  const track = { id: 'ai-operations', name: 'AI operations', aim: 'Next', branches: ['AI operations', 'Agent operations'] }
  assert.equal(await ensureTrackPreset(fake, track), 'hax-track-ai-operations')
  assert.equal(registered.length, 1)
  assert.equal(registered[0].id, 'hax-track-ai-operations')
  assert.equal(registered[0].name, 'AI operations agent')
  assert.match(registered[0].description, /Track agent for the AI operations track/)
  assert.match(registered[0].plugins[0].config.prefix, /You are the AI operations agent/)
  assert.equal(registered[0].plugins[1].name, '@deepseek-ai/dsh-tool-web')
  assert.equal(haxPlugins[0].config.prefix, '# Hax\n\nYou are Hax.', 'the hax preset plugins are not mutated')
  // A second call reuses the registered preset.
  assert.equal(await ensureTrackPreset(fake, track), 'hax-track-ai-operations')
  assert.equal(registered.length, 1)
  // A broken composition is unregistered and reported as unavailable, so the caller falls back to hax.
  const defs2 = new Map([['hax', { config: { id: 'hax', plugins: haxPlugins } }]])
  let undoBroken = 0
  const broken = {
    definitions: defs2,
    async register(def) { defs2.set(def.id, { config: def, broken: 'the composition cannot be installed' }); return async () => { undoBroken += 1; defs2.delete(def.id) } },
    async resolve(id) { const r = defs2.get(id); return r ? { id, ...(r.broken ? { broken: r.broken } : {}) } : null },
  }
  assert.equal(await ensureTrackPreset(broken, track), null)
  assert.equal(undoBroken, 1)
  // Without the registry internals or a hax preset, it declines rather than guessing.
  assert.equal(await ensureTrackPreset({ register: async () => {}, resolve: async () => ({}) }, track), null)
  assert.equal(await ensureTrackPreset({ definitions: new Map(), register: async () => {}, resolve: async () => ({}) }, track), null)
})


test('033 S5/S6: a new track agent gets a first assignment and the person\'s permissions, on hax-track-<id>', async () => {
  const brief = trackAgentBrief({ id: 'ai-operations', name: 'AI operations', aim: 'Next', branches: ['AI operations', 'Agent operations'] }, { rows: [
    { id: 'find', label: 'Find and check jobs', value: 'always' },
    { id: 'submit', label: 'Send an application', value: 'named', locked: true },
    { id: 'messages', label: 'Message employers and agencies', value: 'ask' },
    { id: 'docs', label: 'Edit my documents', value: 'never' },
  ] })
  assert.match(brief, /You are the AI operations agent/)
  assert.match(brief, /Your first assignment is a short read-only note to Hax/)
  assert.match(brief, /hj strategy list --track/)
  assert.match(brief, /hj job list --json/)
  assert.match(brief, /one short turn and at most eight tool calls/)
  assert.match(brief, /do not use the browser; do not change any files or records; do not apply, send, submit or message/)
  assert.match(brief, /Find and check jobs: Always/)
  assert.match(brief, /Send an application: Only when I name it/)
  assert.match(brief, /Message employers and agencies: Ask first/)
  assert.match(brief, /Edit my documents: Never/)
  assert.match(brief, /Hax and the app will route the first job to you/)
  assert.ok(!brief.includes('\u2014'), 'no em dash in the track agent brief')
  assert.match(trackAgentBrief({ id: 'x', name: 'X' }), /campaign\/permissions\.json/, 'without the read it still points at the permissions file')

  const sent = [], created = [], cancelled = [], calls = []
  const made = { sessionId: 'haxjobs-track-1', agent: { followup: (m) => sent.push(m), cancel: (c) => cancelled.push(c) } }
  const hj = async (args) => {
    calls.push(args)
    if (args[0] === 'job' && args[1] === 'route' && args[2] === '--all') return { routed: 31, total: 31 }
    return args[1] === 'plan'
      ? { kind: 'instant', label: 'Agree to the track' }
      : { said: 'Added the AI operations track to your applicant model', undo: 'track_remove', track: { id: 'ai-operations', name: 'AI operations', aim: 'Next', branches: ['AI operations'], state: 'active' }, agent: 'hax-track-ai-operations' }
  }
  const agents = { get: (id) => (id === 'haxjobs-track-1' ? made.agent : undefined) }
  const handler = makeOp({ port: 3199, hj, agents, create: async (opts) => { created.push(opts); return made }, trackPreset: async (track) => `hax-track-${track.id}`, trackBrief: async (track) => `BRIEF ${track.name}` })
  const req = Readable.from([Buffer.from(JSON.stringify({ op: 'track_agree', id: 'ai-operations' }))])
  req.method = 'POST'
  req.headers = { host: '127.0.0.1:3199', origin: 'http://127.0.0.1:3199', 'sec-fetch-site': 'same-origin' }
  let resolve
  const done = new Promise((r) => { resolve = r })
  const res = { statusCode: 0, headers: {}, setHeader(k, v) { this.headers[k] = v }, end(text) { this.body = text; resolve() } }
  await handler(req, res)
  await done
  const body = JSON.parse(res.body)
  assert.equal(res.statusCode, 200)
  assert.deepEqual(created, [{ title: 'AI operations agent', agentPreset: 'hax-track-ai-operations' }], 'the host starts the track agent on its own preset')
  assert.equal(sent.length, 1)
  assert.deepEqual(sent[0].content, [{ type: 'text', text: 'BRIEF AI operations' }])
  assert.equal(body.trackAgentPreset, 'hax-track-ai-operations')
  assert.equal(body.trackSessionId, 'haxjobs-track-1')
  assert.ok(calls.some((a) => a[0] === 'job' && a[1] === 'route' && a[2] === '--all'), 'agreeing a track reroutes all jobs/paths')
  assert.deepEqual(body.jobsRerouted, { routed: 31, total: 31 })
  // Remove stops the agent the app started for that track.
  const stopReq = Readable.from([Buffer.from(JSON.stringify({ stop: 'haxjobs-track-1' }))])
  stopReq.method = 'POST'
  stopReq.headers = req.headers
  let resolve2
  const done2 = new Promise((r) => { resolve2 = r })
  const res2 = { statusCode: 0, headers: {}, setHeader(k, v) { this.headers[k] = v }, end(text) { this.body = text; resolve2() } }
  await handler(stopReq, res2)
  await done2
  assert.equal(res2.statusCode, 200)
  assert.deepEqual(cancelled, [{ kind: 'user' }])
})

test('037: job_sent routes the job and marks it awaiting acknowledgement; it no longer starts a people way-in', async () => {
  const calls = [], created = [], sent = []
  const app = '2026-12-12-acme-data-engineer'
  const hj = async (args) => {
    calls.push(args)
    if (args[0] === 'op' && args[1] === 'plan') return { kind: 'instant' }
    if (args[0] === 'op' && args[1] === 'run') return { said: 'Marked Acme, Data Engineer as sent', app_id: app, submitted_at: '2026-12-17', undo: 'job_unsent' }
    if (args[0] === 'job' && args[1] === 'route') return { job: { app_id: app, agent: 'hax-track-ai-software', strategy_id: 'ai-swe', path_id: app }, track: { id: 'ai-software', name: 'AI and software engineering', agent: 'hax-track-ai-software' }, agent: 'hax-track-ai-software', strategy_id: 'ai-swe', path_id: app }
    if (args[0] === 'job' && args[1] === 'update') return { said: 'updated', job: { app_id: app, state: 'awaiting_ack' } }
    return { ok: true }
  }
  const handler = makeOp({ port: 3199, hj, create: async (opts) => { created.push(opts); return { sessionId: 's1', agent: { followup: (m) => sent.push(m), cancel: () => {} } } }, trackPreset: async (t) => `hax-track-${t.id}` })
  const req = Readable.from([Buffer.from(JSON.stringify({ op: 'job_sent', app_id: app }))])
  req.method = 'POST'; req.headers = { host: '127.0.0.1:3199', origin: 'http://127.0.0.1:3199', 'sec-fetch-site': 'same-origin' }
  const out = await new Promise(async (resolve) => {
    const res = { statusCode: 0, headers: {}, setHeader(k, v) { this.headers[k] = v }, end(text) { resolve({ status: this.statusCode, body: JSON.parse(text) }) } }
    await handler(req, res)
  })
  assert.equal(out.status, 200)
  assert.equal(out.body.ok, true)
  assert.deepEqual(created, [], 'no agent session is started for a manual send')
  assert.deepEqual(sent, [])
  assert.equal(out.body.jobRoute.track.id, 'ai-software')
  assert.equal(out.body.jobRoute.agent, 'hax-track-ai-software')
  assert.equal(out.body.jobRoute.path, true)
  const routeCall = calls.find((a) => a[0] === 'job' && a[1] === 'route')
  assert.deepEqual(routeCall, ['job', 'route', app, '--json'])
  const updateCall = calls.find((a) => a[0] === 'job' && a[1] === 'update')
  assert.deepEqual(updateCall.slice(0, 7), ['job', 'update', app, '--state', 'awaiting_ack', '--next', 'Read the acknowledgement and track the reply'])
  assert.ok(updateCall.includes('--json'), 'the host must ask for JSON when it updates the ledger')
})

test('034 S2: way_start is a task that starts the job track agent on the way-in brief; wayin read scrubs details', async () => {
  const way = { app_id: '2026-12-12-acme-data-engineer', company: 'Acme', role: 'Data Engineer', track: { id: 'data-analysis', name: 'Data and analysis', agent: 'hax-track-data-analysis' }, agent: 'hax-track-data-analysis', next: { action: 'Find the people behind the job', due: '2026-12-16' }, people: [] }
  const created = [], sent = [], cancelled = []
  const made = { sessionId: 'haxjobs-way-task', agent: { followup: (m) => sent.push(m), cancel: (c) => cancelled.push(c) } }
  const handler = makeOp({
    port: 3199,
    hj: async (args) => args[1] === 'plan'
      ? { kind: 'task', label: 'Start the way in', title: 'Way in: Acme, Data Engineer', prompt: 'PLAN PROMPT', result: 'campaign/applications/2026-12-12-acme-data-engineer/way-in.md', way }
      : { said: 'should not run' },
    agents: { get: (id) => (id === made.sessionId ? made.agent : undefined) },
    create: async (opts) => { created.push(opts); return made },
    trackPreset: async (track) => `hax-track-${track.id}`,
    wayBrief: async (w) => `WAY BRIEF ${w.app_id}`,
  })
  const call = async (body) => {
    const req = Readable.from([Buffer.from(JSON.stringify(body))])
    req.method = 'POST'
    req.headers = { host: '127.0.0.1:3199', origin: 'http://127.0.0.1:3199', 'sec-fetch-site': 'same-origin' }
    return new Promise(async (resolve) => {
      const res = { statusCode: 0, headers: {}, setHeader(k, v) { this.headers[k] = v }, end(text) { resolve({ status: this.statusCode, body: JSON.parse(text) }) } }
      await handler(req, res)
    })
  }
  const out = await call({ op: 'way_start', app_id: '2026-12-12-acme-data-engineer' })
  assert.equal(out.status, 200)
  assert.deepEqual(created, [{ title: 'Data and analysis agent', agentPreset: 'hax-track-data-analysis' }])
  assert.equal(out.body.title, 'Data and analysis agent')
  assert.equal(out.body.wayAgentPreset, 'hax-track-data-analysis')
  assert.deepEqual(sent[0].content, [{ type: 'text', text: 'WAY BRIEF 2026-12-12-acme-data-engineer' }])
  assert.equal((await call({ stop: 'haxjobs-way-task' })).status, 200)
  assert.deepEqual(cancelled, [{ kind: 'user' }])

  // The wayin read carries the job people's recorded routes: a public work email found or marked a guess, and socials.
  const resource = makeResource({ port: 3181, read: async () => ({ ways: [{ app_id: 'a', people: [{ reach: { email: { address: 'sam@acme.example', guessed: true, source: 'https://acme.example/team' }, socials: { linkedin: 'https://www.linkedin.com/in/sam' } } }] }] }) })
  const res = await resource(new Request(`http://placeholder${ROUTE}?q=wayin`, { headers: { host: '127.0.0.1:3181' } }))
  const body = await res.json()
  assert.equal(body.ok, true)
  assert.equal(body.data.ways[0].people[0].reach.email.address, 'sam@acme.example')
  assert.equal(body.data.ways[0].people[0].reach.email.guessed, true)
  assert.equal(body.data.ways[0].people[0].reach.socials.linkedin, 'https://www.linkedin.com/in/sam')
  assert.deepEqual(parseOp({ op: 'way_first', app_id: '2026-12-12-acme-data-engineer', contact_id: '2026-12-15-acme-sam-example' }), { op: 'way_first', app_id: '2026-12-12-acme-data-engineer', contact_id: '2026-12-15-acme-sam-example' })
  assert.throws(() => parseOp({ op: 'way_bin', app_id: '2026-12-12-acme-data-engineer', contact_id: '<bad>' }), /contact_id/)
})

test('033 S6: parseOp carries morning_build; the watch route runs one sweep at a time; the clock runs 08:00/20:00 once', async () => {
  assert.deepEqual(parseOp({ op: 'morning_build' }), { op: 'morning_build' })
  // The watch route: POST runs the host's sweep and returns counts only, and a non-POST is refused.
  const route = makeWatchRoute({ port: 3199, root: '/r', run: async () => ({ ok: true, day: '2026-12-15', boards: 194, found: 3, took_ms: 12 }) })
  const call = async (method, body) => {
    const req = Readable.from(body === undefined ? [] : [Buffer.from(JSON.stringify(body))])
    req.method = method
    req.headers = { host: '127.0.0.1:3199', origin: 'http://127.0.0.1:3199', 'sec-fetch-site': 'same-origin' }
    let resolve
    const done = new Promise((r) => { resolve = r })
    const res = { statusCode: 0, headers: {}, setHeader(k, v) { this.headers[k] = v }, end(text) { this.body = text; resolve() } }
    await route(req, res)
    await done
    return { status: res.statusCode, body: JSON.parse(res.body) }
  }
  const ran = await call('POST', { run: true })
  assert.equal(ran.status, 200)
  assert.equal(ran.body.ok, true)
  assert.deepEqual(ran.body.watch, { ok: true, day: '2026-12-15', boards: 194, found: 3, took_ms: 12 })
  assert.equal((await call('GET')).status, 405)
  // A failing sweep is reported, not hidden.
  const bad = makeWatchRoute({ port: 3199, root: '/r', run: async () => ({ ok: false, error: 'no network', found: 0 }) })
  const req = Readable.from([Buffer.from('{}')]); req.method = 'POST'; req.headers = { host: '127.0.0.1:3199', origin: 'http://127.0.0.1:3199', 'sec-fetch-site': 'same-origin' }
  let resolve; const done = new Promise((r) => { resolve = r })
  const res = { statusCode: 0, headers: {}, setHeader() {}, end(text) { this.body = text; resolve() } }
  await bad(req, res); await done
  assert.equal(res.statusCode, 502)
  assert.match(JSON.parse(res.body).error, /no network/)

  // The scheduler: due at 08:00 London, runs the sweep and builds the morning once; a second tick does not repeat.
  const { startWatchScheduler } = await import('../hj-data/index.js')
  const { readScheduleState } = await import('../../../../hj/lib/watchstate.mjs')
  const root = mkdtempSync(join(tmpdir(), 'hj-sched-'))
  writePerson(root)
  mkdirSync(join(root, 'campaign', 'watch'), { recursive: true })
  const swept = [], built = []
  let tick = null
  const stop = startWatchScheduler({
    root, watchAuto: true, now: () => new Date('2026-12-15T08:00:30Z'),
    runSweep: async () => { swept.push(1); return { ok: true, found: 2 } },
    build: async () => { built.push(1); return { id: '2026-12-15' } },
    setTimer: (fn) => { tick = fn; return { unref() {} } }, clearTimer: () => {}, everyMs: 50, log: () => {},
  })
  await new Promise((r) => setTimeout(r, 30))
  assert.equal(swept.length, 1)
  assert.equal(built.length, 1, 'the 08:00 slot builds the morning')
  assert.deepEqual(readScheduleState(root), { schema: 'hax.watch-schedule/1', last_slot: '2026-12-15T08', last_at: '2026-12-15T08:00:30Z', last_ok: true, found: 2, morning_id: '2026-12-15' })
  await tick()
  await new Promise((r) => setTimeout(r, 20))
  assert.equal(swept.length, 1, 'one run per slot')
  stop()
  // The 20:00 slot only looks; it does not build the morning.
  const root2 = mkdtempSync(join(tmpdir(), 'hj-sched2-'))
  writePerson(root2)
  mkdirSync(join(root2, 'campaign', 'watch'), { recursive: true })
  const swept2 = [], built2 = []
  const stop2 = startWatchScheduler({
    root: root2, watchAuto: true, now: () => new Date('2026-12-15T20:00:10Z'),
    runSweep: async () => { swept2.push(1); return { ok: true, found: 0 } },
    build: async () => { built2.push(1); return { id: '2026-12-15' } },
    setTimer: () => ({ unref() {} }), clearTimer: () => {}, log: () => {},
  })
  await new Promise((r) => setTimeout(r, 30))
  assert.equal(swept2.length, 1)
  assert.equal(built2.length, 0, 'the evening slot does not build the morning')
  stop2()
  // With the profile's watchSchedule off, the clock attaches nothing.
  const off = startWatchScheduler({ root: root2, watchAuto: false, runSweep: async () => { swept2.push(1); return { ok: true } }, setTimer: () => { throw new Error('no timer when off') } })
  assert.equal(typeof off, 'function'); off()
  // A failed sweep still records the slot (so it does not hammer the boards) with last_ok false and found null.
  const root3 = mkdtempSync(join(tmpdir(), 'hj-sched3-')); writePerson(root3); mkdirSync(join(root3, 'campaign', 'watch'), { recursive: true })
  const stop3 = startWatchScheduler({ root: root3, watchAuto: true, now: () => new Date('2026-12-15T08:00:05Z'), runSweep: async () => ({ ok: false, error: 'no network' }), build: async () => ({ id: '2026-12-15' }), setTimer: () => ({ unref() {} }), clearTimer: () => {}, log: () => {} })
  await new Promise((r) => setTimeout(r, 30))
  assert.deepEqual(readScheduleState(root3), { schema: 'hax.watch-schedule/1', last_slot: '2026-12-15T08', last_at: '2026-12-15T08:00:05Z', last_ok: false, found: null, morning_id: '2026-12-15' }, 'the morning still builds when the sweep fails')
  stop3()
  // A shared gate keeps Run now and the clock apart: a busy gate refuses the route with 409 and skips the tick.
  let gateRuns = 0
  const gatedRoute = makeWatchRoute({ port: 3199, root: '/r', gate: { running: true }, run: async () => { gateRuns += 1; return { ok: true, found: 1 } } })
  const gReq = Readable.from([Buffer.from('{}')]); gReq.method = 'POST'; gReq.headers = { host: '127.0.0.1:3199', origin: 'http://127.0.0.1:3199', 'sec-fetch-site': 'same-origin' }
  let gResolve; const gDone = new Promise((r) => { gResolve = r })
  const gRes = { statusCode: 0, headers: {}, setHeader() {}, end(text) { this.body = text; gResolve() } }
  await gatedRoute(gReq, gRes); await gDone
  assert.equal(gRes.statusCode, 409)
  assert.equal(gateRuns, 0)
  const gate = { running: true }
  let clockRuns = 0
  const stop4 = startWatchScheduler({ root: root3, watchAuto: true, now: () => new Date('2026-12-15T20:00:05Z'), gate, runSweep: async () => { clockRuns += 1; return { ok: true, found: 0 } }, setTimer: () => ({ unref() {} }), clearTimer: () => {}, log: () => {} })
  await new Promise((r) => setTimeout(r, 30))
  assert.equal(clockRuns, 0, 'the clock waits while another run holds the gate')
  stop4()
  rmSync(root, { recursive: true, force: true }); rmSync(root2, { recursive: true, force: true }); rmSync(root3, { recursive: true, force: true })
})

test('decision 8 as changed 2026-12-15: a contact\'s public work route reaches the UI, phones and other emails do not', async () => {
  const { scrubForUi } = await import('../hj-data/index.js')
  const out = scrubForUi({ contacts: [{ id: 'c1', name: 'Maya Chen', email: 'maya.private@home.test', phone: '07700 900123',
    reach: { email: { address: 'maya.chen@lovable.example', guessed: true, source: 'https://lovable.example/team' }, socials: { linkedin: 'https://www.linkedin.com/in/maya', github: 'javascript:alert(1)' }, best: 'email', why: 'Call 07700 900123 or write maya@x.test' } }] })
  const c = out.contacts[0]
  assert.equal(c.email, undefined)
  assert.equal(c.phone, undefined)
  assert.deepEqual(c.reach.email, { address: 'maya.chen@lovable.example', guessed: true, source: 'https://lovable.example/team' })
  assert.deepEqual(c.reach.socials, { linkedin: 'https://www.linkedin.com/in/maya' })
  assert.doesNotMatch(c.reach.why, /07700|maya@x\.test/)
})

test('011.5 M2: a watch run reads new mail and reports it; a mail failure never fails the watch', async () => {
  const good = await runMailForWatch({ root: '/tmp/does-not-matter', mailRun: async () => ({ reads: [{ account: 'apply' }, { account: 'other' }], written: [{ app_id: 'a' }, { app_id: 'b' }], waiting: 2, to_decide: 1, stopped: null }) })
  assert.deepEqual(good, { ok: true, accounts: 2, written: 2, waiting: 2, to_decide: 1 })
  const stopped = await runMailForWatch({ root: '/r', mailRun: async () => ({ reads: [{ error: 'boom' }], stopped: 'the unread count changed', written: [] }) })
  assert.equal(stopped.ok, false)
  assert.match(stopped.error, /unread count changed/)
  assert.equal(stopped.written, 0)
  const threw = await runMailForWatch({ root: '/r', mailRun: async () => { throw new Error('Gmail not connected') } })
  assert.equal(threw.ok, false)
  assert.match(threw.error, /Gmail not connected/)
  assert.equal(threw.accounts, 0)
  const opts = []
  await runMailForWatch({ root: '/r', model: 'deepseek-flash', now: new Date('2026-12-16T08:00:00Z'), mailRun: async (args) => { opts.push(args); return { reads: [], written: [], waiting: 0, to_decide: 0 } } })
  assert.equal(opts[0].model, 'deepseek-flash')
  assert.equal(opts[0].root, '/r')
})


// ---- Plan 033 UI-3: the Documents library, saving a base CV, and the lint route ----

test('UI-3: cv_save is parsed and passed through with its guard, text and name', () => {
  const expect = 'a'.repeat(64)
  assert.deepEqual(parseOp({ op: 'cv_save', name: 'hands-on', text: '# CV\n', expect }), { op: 'cv_save', name: 'hands-on', text: '# CV\n', expect })
  const args = opArgs('run', parseOp({ op: 'cv_save', name: 'hands-on', text: '# CV\n', expect }))
  assert.equal(args[0], 'op')
  assert.equal(args[2], 'cv_save')
  assert.ok(args.includes('--name'))
  assert.ok(args.includes('hands-on'))
  assert.ok(args.includes('--text'))
  assert.ok(args.includes('# CV\n'))
  assert.ok(args.includes('--expect'))
  assert.ok(args.includes(expect))
  assert.ok(args.includes('--by'))
  assert.throws(() => parseOp({ op: 'cv_save', name: '../hands-on', text: 'x', expect }), /base CV name/)
  assert.throws(() => parseOp({ op: 'cv_save', name: 'hands-on', text: '   ', expect }), /text is required/)
  assert.throws(() => parseOp({ op: 'cv_save', name: 'hands-on', text: 'x', expect: 'short' }), /sha256/)
  assert.throws(() => parseOp({ op: 'cv_save', name: 'hands-on', text: 'x'.repeat(101 * 1024), expect }), /over 100 KB/)
})

test('UI-3: the library read lists base CVs with their sha, kept files with a text preview, and role paper names', async () => {
  const lib = await readLibrary({ root: ROOT })
  const hands = lib.cv.find((c) => c.name === 'hands-on')
  assert.ok(hands, 'the real base CVs are listed')
  assert.match(hands.sha256, /^[0-9a-f]{64}$/)
  assert.equal(hands.pdf, true)
  assert.equal(lib.cv.every((c) => /^[0-9a-f]{64}$/.test(c.sha256 || '')), true)
  assert.ok(Array.isArray(lib.documents))
  assert.equal(lib.counts.cv, lib.cv.length)
  assert.equal(lib.counts.documents, lib.documents.length)
  assert.ok(lib.rolePapers.length > 0, 'roles with papers are indexed')
  const first = lib.rolePapers[0]
  assert.ok(first.app_id && Array.isArray(first.papers) && first.papers.length > 0)
  assert.ok(first.papers.every((p) => PAPERS.some((x) => x.name === p.name && x.label === p.label)))
  assert.equal(lib.counts.papers, lib.rolePapers.reduce((n, r) => n + r.papers.length, 0))
  const resource = makeResource({ port: 3181, read: async () => ({}), library: async () => ({ cv: [{ name: 'x' }], documents: [], rolePapers: [], counts: { cv: 1, documents: 0, roles: 0, papers: 0 } }) })
  const res = await resource(new Request(`http://placeholder${ROUTE}?q=library`, { headers: { host: '127.0.0.1:3181' } }))
  assert.equal(res.status, 200)
  assert.equal((await res.json()).data.cv[0].name, 'x')
  const missing = makeResource({ port: 3181, read: async () => ({}) })
  assert.equal((await missing(new Request(`http://placeholder${ROUTE}?q=library`, { headers: { host: '127.0.0.1:3181' } }))).status, 500)
})

test('UI-3: the lint route checks a base CV without writing, and refuses bad input or another origin', async () => {
  const cv = readFileSync(join(ROOT, 'campaign', 'cv', 'hands-on.md'), 'utf8')
  const handler = makeCvLint({ port: 3199, root: ROOT })
  const call = async (body, headers = {}) => {
    const req = Readable.from([Buffer.from(JSON.stringify(body))])
    req.method = 'POST'
    req.headers = { host: '127.0.0.1:3199', origin: 'http://127.0.0.1:3199', 'content-type': 'application/json', 'sec-fetch-site': 'same-origin', ...headers }
    let resolve
    const done = new Promise((r) => { resolve = r })
    const res = { statusCode: 0, headers: {}, setHeader(k, v) { this.headers[k] = v }, end(text) { this.body = text; resolve() } }
    await handler(req, res)
    await done
    return { status: res.statusCode, body: JSON.parse(res.body) }
  }
  const ok = await call({ name: 'hands-on', text: cv })
  assert.equal(ok.status, 200)
  assert.equal(ok.body.lint.ok, true)
  assert.match(ok.body.lint.report, /cv\.md: ok/)
  const bad = await call({ name: 'hands-on', text: cv + '\n\nI am a visionary ninja.\n' })
  assert.equal(bad.status, 200)
  assert.equal(bad.body.lint.ok, false)
  assert.match(bad.body.lint.report, /banned word: ninja/)
  assert.equal(CV_LINT_ROUTE, '/haxjobs/cv/lint')
  assert.throws(() => parseCvLint({ name: '../x', text: 'x' }), /base CV name/)
  assert.throws(() => parseCvLint({ name: 'hands-on', text: ' ' }), /text is required/)
  assert.match((await call({ name: 'hands-on', text: cv }, { origin: 'http://evil.test' })).body.error, /origin/)
})


// ---- Plan 033 UI-4: the owner's credential manager route and metadata read ----

test('UI-4: the credential route creates, reveals, updates and removes, never echoing the password into the list or a 409', async () => {
  const work = mkdtempSync(join(tmpdir(), 'hj-cred-route-'))
  try {
    const bankFile = join(work, 'credentials.json')
    const handler = makeCredential({ port: 3199, bankPath: bankFile })
    const call = async (body, headers = {}) => {
      const req = Readable.from([Buffer.from(JSON.stringify(body))])
      req.method = 'POST'
      req.headers = { host: '127.0.0.1:3199', origin: 'http://127.0.0.1:3199', 'content-type': 'application/json', 'sec-fetch-site': 'same-origin', ...headers }
      let resolve
      const done = new Promise((r) => { resolve = r })
      const res = { statusCode: 0, headers: {}, setHeader(k, v) { this.headers[k] = v }, end(text) { this.body = text; resolve() } }
      await handler(req, res)
      await done
      return { status: res.statusCode, body: JSON.parse(res.body) }
    }
    const SECRET = 'Route-secret-111!'
    assert.equal(CREDENTIAL_ROUTE, '/haxjobs/credential')
    assert.match((await call({ action: 'create', name: 'mitie', hosts: ['careers.mitie.com'], login: 'owner@example.com', value: SECRET, made: 'generated', note: 'hint' }, { origin: 'http://evil.test' })).body.error, /origin/)
    const created = await call({ action: 'create', name: 'mitie', hosts: ['https://www.careers.mitie.com/apply'], login: ' owner@example.com ', value: SECRET, made: 'generated', note: ' hint ' })
    assert.equal(created.status, 200)
    assert.equal(created.body.entry.name, 'mitie')
    assert.equal(created.body.entry.mask, '{{cred:mitie}}')
    assert.deepEqual(created.body.entry.hosts, ['careers.mitie.com'])
    assert.equal(created.body.entry.login, 'owner@example.com')
    assert.equal(created.body.entry.note, 'hint')
    assert.equal(created.body.entry.made, 'generated')
    assert.equal(JSON.stringify(created.body).includes(SECRET), false, 'create never returns the password')
    assert.equal(statSync(bankFile).mode & 0o777, 0o600)
    const dup = await call({ action: 'create', name: 'mitie', hosts: ['careers.mitie.com'], value: 'other-pass-22' })
    assert.equal(dup.status, 409)
    assert.equal(dup.body.error.includes(SECRET), false, 'an error never echoes a password')
    assert.match(dup.body.error, /already exists/)
    const revealed = await call({ action: 'reveal', name: 'mitie' })
    assert.equal(revealed.status, 200)
    assert.equal(revealed.body.value, SECRET)
    // Edit without a password keeps the saved value and the generated flag; change login, sites and note.
    const edited = await call({ action: 'update', name: 'mitie', hosts: ['careers.mitie.com', 'jobs.mitie.com'], login: 'owner+mitie@example.com', note: 'updated' })
    assert.equal(edited.status, 200)
    assert.equal(edited.body.entry.made, 'generated')
    assert.deepEqual(edited.body.entry.hosts, ['careers.mitie.com', 'jobs.mitie.com'])
    assert.equal(edited.body.entry.login, 'owner+mitie@example.com')
    assert.equal(edited.body.entry.note, 'updated')
    assert.equal((await call({ action: 'reveal', name: 'mitie' })).body.value, SECRET)
    // A new password changes the value and the made flag.
    const NEW_SECRET = 'Route-secret-222!'
    const changed = await call({ action: 'update', name: 'mitie', value: NEW_SECRET, made: 'owner_set' })
    assert.equal(changed.status, 200)
    assert.equal(changed.body.entry.made, 'owner_set')
    assert.equal((await call({ action: 'reveal', name: 'mitie' })).body.value, NEW_SECRET)
    const badHost = await call({ action: 'update', name: 'mitie', hosts: ['not a host'] })
    assert.equal(badHost.status, 400)
    assert.match(badHost.body.error, /host name/)
    assert.equal((await call({ action: 'update', name: 'nope', login: 'x' })).status, 404)
    assert.equal((await call({ action: 'reveal', name: 'nope' })).status, 404)
    assert.equal((await call({ action: 'remove', name: 'mitie' })).status, 200)
    assert.equal((await call({ action: 'remove', name: 'mitie' })).status, 404)
    assert.equal(JSON.stringify(created.body).includes(SECRET), false)
  } finally { rmSync(work, { recursive: true, force: true }) }
})

test('UI-4: the credentials read carries metadata and notes but never a value, and needs the host to pass it in', async () => {
  const resource = makeResource({ port: 3181, read: async () => ({}), credentials: async () => ({ entries: [{ name: 'mitie', mask: '{{cred:mitie}}', hosts: ['careers.mitie.com'], login: 'owner@example.com', made: 'owner_set', note: 'hint', created_at: '2026-12-17T09:00:00Z', last_used_at: null }] }) })
  const res = await resource(new Request(`http://placeholder${ROUTE}?q=credentials`, { headers: { host: '127.0.0.1:3181' } }))
  assert.equal(res.status, 200)
  const out = await res.json()
  assert.equal(out.data.entries[0].mask, '{{cred:mitie}}')
  assert.equal('value' in out.data.entries[0], false)
  const missing = makeResource({ port: 3181, read: async () => ({}) })
  assert.equal((await missing(new Request(`http://placeholder${ROUTE}?q=credentials`, { headers: { host: '127.0.0.1:3181' } }))).status, 500)
})

test('037 Block 3: job_get_ready and job_apply route the job, start its track agent and record the work state', async () => {
  const calls = [], created = [], sent = []
  const track = { id: 'income-hands-on', name: 'Hands-on and soft FM income', aim: 'Paying the way', agent: 'hax-track-income-hands-on' }
  const plans = {
    job_get_ready: { kind: 'task', prompt: 'TRACK PREPARE BRIEF', title: 'Hands-on and soft FM income agent: getting Anabas ready', track, route_hint: { title: 'Cleaning Operative VA136', company: 'Anabas', profile: 'cleaning' } },
    job_apply: { kind: 'task', prompt: 'TRACK APPLY BRIEF', title: 'Hands-on and soft FM income agent: applying for Anabas', track },
  }
  const hj = async (args) => {
    calls.push(args)
    if (args[0] === 'op' && args[1] === 'plan') return plans[args[2]]
    if (args[0] === 'job' && args[1] === 'route') return { track, agent: track.agent, strategy_id: 'cleaning-agency-portals', path: { app_id: args[2] } }
    if (args[0] === 'job' && args[1] === 'update') return { said: 'updated', job: { app_id: args[2], state: args[4] } }
    return { ok: true }
  }
  let n = 0
  const handler = makeOp({
    port: 3199, hj,
    create: async (opts) => { const sessionId = `s${++n}`; created.push(opts); return { sessionId, agent: { followup: (m) => sent.push({ sessionId, m }), cancel: () => {} } } },
    trackPreset: async (t) => `hax-track-${t.id}`,
  })
  const call = async (body) => {
    const req = Readable.from([Buffer.from(JSON.stringify(body))])
    req.method = 'POST'; req.headers = { host: '127.0.0.1:3199', origin: 'http://127.0.0.1:3199', 'sec-fetch-site': 'same-origin' }
    return new Promise(async (resolve) => {
      const res = { statusCode: 0, headers: {}, setHeader(k, v) { this.headers[k] = v }, end(text) { resolve({ status: this.statusCode, body: JSON.parse(text) }) } }
      await handler(req, res)
    })
  }
  const prep = await call({ op: 'job_get_ready', app_id: '2026-12-16-anabas-cleaning-operative-va136' })
  assert.equal(prep.status, 200)
  assert.deepEqual(created[0], { title: 'Hands-on and soft FM income agent: getting Anabas ready', agentPreset: 'hax-track-income-hands-on' })
  assert.equal(sent[0].m.content[0].text, 'TRACK PREPARE BRIEF')
  assert.equal(prep.body.sessionId, 's1')
  assert.equal(prep.body.wayAgentPreset, 'hax-track-income-hands-on')
  assert.equal(prep.body.track.id, 'income-hands-on')
  const routeCall = calls.find((a) => a[0] === 'job' && a[1] === 'route')
  assert.deepEqual(routeCall, ['job', 'route', '2026-12-16-anabas-cleaning-operative-va136', '--json', '--title', 'Cleaning Operative VA136', '--company', 'Anabas', '--profile', 'cleaning'])
  const updateCall = calls.find((a) => a[0] === 'job' && a[1] === 'update')
  assert.deepEqual(updateCall.slice(0, 6), ['job', 'update', '2026-12-16-anabas-cleaning-operative-va136', '--state', 'preparing', '--next'])
  assert.ok(updateCall.includes('--json'), 'the host must ask for JSON when it updates the ledger')

  const apply = await call({ op: 'job_apply', app_id: '2026-12-16-anabas-cleaning-operative-va136' })
  assert.equal(apply.status, 200)
  assert.deepEqual(created[1], { title: 'Hands-on and soft FM income agent: applying for Anabas', agentPreset: 'hax-track-income-hands-on' })
  assert.equal(sent[1].m.content[0].text, 'TRACK APPLY BRIEF')
  const applyUpdate = calls.filter((a) => a[0] === 'job' && a[1] === 'update').at(-1)
  assert.equal(applyUpdate[4], 'applying')
})

test('037: a finished manual Check it routes the role and starts track preparation; other sessions do nothing', async () => {
  const { attachCheckEvents } = await import('../hj-data/index.js')
  const listeners = new Map()
  const ctx = { on: (name, fn) => { listeners.set(name, fn); return () => listeners.delete(name) } }
  const started = new Map([['sid-check', { op: 'check_role', app_id: '2026-12-17-acme-ai' }], ['sid-other', { op: 'job_get_ready', app_id: '2026-12-17-other' }]])
  const routed = []; let kicks = 0, startedRunner = 0, disposed = 0
  const checkRunner = { live: new Map(), start: () => { startedRunner += 1 }, dispose: () => { disposed += 1 }, kick: async () => { kicks += 1 } }
  const off = attachCheckEvents(ctx, {
    root: '/tmp/not-used', checkRunner, started,
    outcomeOf: () => ({ verdict: 'MAYBE', outcome: 'worth a look' }),
    routeJobAfterCheck: async (x) => { routed.push(x) },
  })
  await listeners.get('session/event')({ id: 'sid-other' }, { type: 'turn/end' })
  assert.deepEqual(routed, [], 'a preparation task does not trigger a check follow-up')
  await listeners.get('session/event')({ id: 'sid-check' }, { type: 'turn/end' })
  await new Promise((r) => setTimeout(r, 5))
  assert.deepEqual(routed, [{ appId: '2026-12-17-acme-ai', verdict: 'MAYBE' }])
  assert.equal(started.has('sid-check'), false, 'the finished check is cleared from the started map')
  assert.equal(startedRunner, 1)
  off()
  assert.equal(disposed, 1)
})

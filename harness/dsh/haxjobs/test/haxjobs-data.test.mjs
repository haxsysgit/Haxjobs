// Plan 017a S3: haxjobs-data, the host half that answers the page's reads by running four read-only hj commands.
// Written before the code. Floor 1: every write command is refused by name, and the four reads run with --json.
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { Readable } from 'node:stream'
import { test } from 'node:test'
import { READS, ROUTE, PAPERS, planRead, runRead, readRole, readStory, guard, makeResource, parseAnswer, makeAnswer, readDocuments, readCv, readCvPdf, makeCvRoute, parseOp, opArgs, makeOp, runHj, OP_CALLER, makeCreator, agentOptionsFrom, parseDocument, makeDocument, DOCUMENT_ROUTE, browserStatusFrom, BROWSER_ROUTE, MAIL_CONNECT_TIMEOUT_MS, opTimeoutMs } from '../haxjobs-data/index.js'

const ROOT = resolve(import.meta.dirname, '..', '..', '..', '..')

test('exactly thirteen reads (today 2026-12-01, onboarding Plan 021, profile Plan 029, profiles saves holds C2, modelling C4, needs Plan 016, mail Plan 011.5), each an hj command ending in --json', () => {
  assert.deepEqual(Object.keys(READS).sort(), ['brief', 'holds', 'mail', 'modelling', 'needs', 'next', 'onboarding', 'people', 'profile', 'profiles', 'saves', 'status', 'today'])
  assert.deepEqual(planRead('brief'), ['brief', '--json'])
  assert.deepEqual(planRead('next'), ['next', '--json'])
  assert.deepEqual(planRead('status'), ['timeline', 'status', '--json'])
  assert.deepEqual(planRead('people'), ['contact', 'show', '--json'])
  assert.deepEqual(planRead('onboarding'), ['onboard', 'view', '--json'])
  assert.deepEqual(planRead('profile'), ['model', 'view', '--json'])
  assert.deepEqual(planRead('profiles'), ['profile', 'list', '--json'])
  assert.deepEqual(planRead('saves'), ['save', 'list', '--json'])
  assert.deepEqual(planRead('holds'), ['hold', 'list', '--json'])
  assert.deepEqual(planRead('needs'), ['onboard', 'needs', '--json'])
  assert.deepEqual(planRead('modelling'), ['modelling', 'show', '--json'])
  assert.deepEqual(planRead('mail'), ['mail', 'accounts', '--json'])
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

test('live: hj next --json from the real campaign parses and leaves the timeline as it was', async () => {
  const timeline = join(ROOT, 'campaign', 'timeline.jsonl')
  const before = readFileSync(timeline, 'utf8')
  const out = await runRead('next', { root: ROOT })
  assert.ok(Array.isArray(out.steps))
  assert.equal(readFileSync(timeline, 'utf8'), before)
})

test('the bundle mounts haxjobs-data by file path with the person folder and the code pinned, and injects webServer and agents', async () => {
  const mod = await import('../haxjobs-data/index.js')
  assert.deepEqual(mod.inject, ['webServer', 'agents', 'agentPresets', 'permissionPresets', 'sessionTitle', 'workspaceRegistry', 'agentDefaultModel'])
  const patch = readFileSync(join(import.meta.dirname, '..', 'cordis.patch.yml'), 'utf8')
  assert.match(patch, /- id: haxjobs-data\n\s+name: file:\/\/.*\/harness\/dsh\/haxjobs\/haxjobs-data\/index\.js\n\s+config:\n(?:\s*#[^\n]*\n)*\s+root: !!js /)
  assert.match(patch, /- id: haxjobs-data\n(?:[\s\S]*?)\n\s+code: \//)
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
  const ctx = {
    agents: { create: async (o) => { seen.create = o; return { agent: { session } } } },
    agentPresets: { resolve: async () => ({ id: 'hax' }), acquireScope: async () => ({ [Symbol.dispose]: () => { seen.disposed = true } }), mount: async () => {} },
    workspaceRegistry: { create: async (p) => ({ path: p, attachSession: async (id) => { seen.attached = id } }) },
    permissionPresets: { set: (s, p) => { seen.permission = p } },
    sessionTitle: { rename: (s, t) => { seen.title = t } },
    agentDefaultModel: { currentSelection: () => ({ provider: 'deepseek-api-key', model: 'deepseek-flash' }) },
  }
  const create = makeCreator(ctx, { workspace: '/sb/ws', permissionPreset: 'campaign', title: 'Today' })
  const made = await create({ title: 'Prep: Kroo, Analyst' })
  assert.match(made.sessionId, /^haxjobs-/)
  assert.equal(seen.create.agentOptions.provider, 'deepseek-api-key')
  assert.equal(seen.create.agentOptions.model, 'deepseek-flash')
  assert.equal(seen.create.meta.cwd, '/sb/ws')
  assert.equal(seen.title, 'Prep: Kroo, Analyst')
  assert.equal(seen.permission, 'campaign')
  assert.equal(seen.attached, made.sessionId)
  assert.ok(seen.disposed)
  await create()
  assert.equal(seen.title, 'Today', 'an answer with no title starts the home chat')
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
import { planRead as planRead029, opArgs as opArgs029, parseOp as parseOp029 } from '../haxjobs-data/index.js'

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

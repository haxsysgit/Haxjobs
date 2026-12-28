// Plan 053b slice 6b: the Workshop ask route sends the person's words to Hax, never builds or chooses a shape.
import assert from 'node:assert/strict'
import { Readable } from 'node:stream'
import { test } from 'node:test'
import { makeWorkshop } from '../hj-data/index.js'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { writePerson } from '../../../../hj/test/helpers.mjs'
import { openRouter } from '../../../../hj/lib/agentjobs.mjs'

const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })

function post(handler, body, { port = 4321, host = `127.0.0.1:${port}` } = {}) {
  return new Promise((resolve) => {
    const req = Readable.from([Buffer.from(JSON.stringify(body))])
    req.method = 'POST'
    req.headers = { host, origin: `http://${host}`, 'content-type': 'application/json' }
    const res = {
      statusCode: 0, headers: {}, body: '',
      setHeader(k, v) { this.headers[k] = v },
      end(text) { this.body = text; resolve({ status: this.statusCode, body: JSON.parse(text) }) },
    }
    handler(req, res).catch((error) => resolve({ status: 500, body: { ok: false, error: String(error?.message ?? error) } }))
  })
}

test('the Workshop ask action sends the person words to Hax and never builds', async () => {
  const told = []
  const handler = makeWorkshop({ port: 4321, tell: async (text) => { told.push(text); return true } })
  const out = await post(handler, { action: 'ask', text: 'Ask before contacting a recruiter.' })
  assert.equal(out.status, 200)
  assert.equal(out.body.ok, true)
  assert.equal(out.body.sent, true)
  assert.equal(told.length, 1)
  assert.match(told[0], /Workshop/)
  assert.match(told[0], /Ask before contacting a recruiter/)
})

test('the Workshop ask action refuses empty text, another action and another host', async () => {
  let called = 0
  const handler = makeWorkshop({ port: 4321, tell: async () => { called += 1; return true } })
  assert.equal((await post(handler, { action: 'ask', text: '   ' })).status, 400)
  assert.equal((await post(handler, { action: 'build', text: 'x' })).status, 400)
  assert.equal((await post(handler, { action: 'ask', text: 'x' }, { host: '127.0.0.1:9999' })).status, 403)
  assert.equal(called, 0)
})

test('when Hax has no open chat, the Workshop starts one and passes the words to it', async () => {
  let followed = null
  const handler = makeWorkshop({
    port: 4321,
    tell: async () => false,
    create: async () => ({ sessionId: 'haxjobs-new', agent: { followup: (message) => { followed = message.content[0].text } } }),
  })
  const out = await post(handler, { action: 'ask', text: 'A new rule for my search.' })
  assert.equal(out.status, 200)
  assert.equal(out.body.sessionId, 'haxjobs-new')
  assert.match(followed, /Workshop/)
  assert.match(followed, /A new rule for my search/)
})

test('when no Hax chat can be opened the person is told plainly, not left waiting', async () => {
  const handler = makeWorkshop({ port: 4321, tell: async () => false, create: null })
  const out = await post(handler, { action: 'ask', text: 'Something for my search.' })
  assert.equal(out.status, 409)
  assert.match(out.body.error, /Hax is not open/)
})


test('the Workshop try action checks a saved thing on a made-up example without calling Hax', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'hax-workshop-route-'))
  made.push(dir)
  const person = join(dir, 'people', 'test'), home = join(dir, 'home')
  mkdirSync(join(person, 'campaign'), { recursive: true }); mkdirSync(home, { recursive: true }); writePerson(person)
  const router = openRouter({ appHome: home, verifyGrant: (grant) => grant?.id === 'grant-1' })
  const job = router.submit({ actor: 'hax', person: 'test' }, {
    need: 'Watch a made-up board.', why: 'The person asked.', shape: 'source',
    evidence: [{ kind: 'preference', ref: 'chat-1' }], reads: ['campaign/person-rules.md'], contacts: [],
    acceptance: ['The board is read in a made-up example.'],
  })
  const c = { actor: 'creator-hax', person: 'test' }
  router.accept(c, job.id); router.startBuilding(c, job.id)
  router.finishTested(c, job.id, {
    card: { noticed: 'You keep checking this board.', change: 'Watch the example board.', reads: ['Your rules'], contacts: 'Nobody', checked: 'Checked on a made-up board.' },
    tests: [{ name: 'A sample board reads', ok: true }], revision: 'r1',
    recipe: {
      id: 'example-board', title: 'Example board', purpose: 'Reads a made-up board.',
      sources: [{ type: 'page', id: 'example', location: 'https://example.com/jobs' }], searches: [], filters: {},
      limits: { max_results: 5, search_budget: 2 }, stop_rules: {}, evidence: [{ why: 'Made-up example.', url: 'https://example.com/jobs', date: '2026-12-28' }],
    },
  })
  router.awaitYes({ actor: 'host', person: 'test' }, job.id)
  router.activate({ actor: 'host', person: 'test' }, job.id, { grant: { id: 'grant-1' } })
  let told = 0
  const handler = makeWorkshop({ port: 4321, root: person, appHome: home, tell: async () => { told += 1; return true } })
  const out = await post(handler, { action: 'try', jobId: job.id })
  assert.equal(out.status, 200, JSON.stringify(out.body))
  assert.equal(out.body.ok, true)
  assert.equal(out.body.result.ok, true)
  assert.equal(told, 0)
  assert.match(out.body.result.summary, /Nothing in your search changed/)
})

test('the Workshop try action refuses a job that is not in use', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'hax-workshop-route-'))
  made.push(dir)
  const person = join(dir, 'people', 'test'), home = join(dir, 'home')
  mkdirSync(join(person, 'campaign'), { recursive: true }); mkdirSync(home, { recursive: true }); writePerson(person)
  const job = openRouter({ appHome: home }).submit({ actor: 'hax', person: 'test' }, {
    need: 'Not in use yet.', why: 'The person asked.', shape: 'rule',
    evidence: [{ kind: 'preference', ref: 'chat-1' }], reads: ['campaign/person-rules.md'], contacts: [],
    acceptance: ['A message waits for the person before it goes out.'],
  })
  const handler = makeWorkshop({ port: 4321, root: person, appHome: home, tell: async () => true })
  const out = await post(handler, { action: 'try', jobId: job.id })
  assert.equal(out.status, 409)
})

test('the Workshop off, change and repair actions use the real host and keep cards in Needs you', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'hax-workshop-route-'))
  made.push(dir)
  const person = join(dir, 'people', 'test'), home = join(dir, 'home')
  mkdirSync(join(person, 'campaign'), { recursive: true }); mkdirSync(home, { recursive: true }); writePerson(person)
  const router = openRouter({ appHome: home, verifyGrant: (grant) => grant?.id === 'grant-1' })
  const spec = { says: 'Ask before contacting a recruiter.', words: 'Ask me first.', strength: 'must', applies: ['message'] }
  const job = router.submit({ actor: 'hax', person: 'test' }, {
    need: 'Ask before contacting a recruiter.', why: 'The person asked.', shape: 'rule',
    evidence: [{ kind: 'preference', ref: 'chat-1' }], reads: ['campaign/person-rules.md'], contacts: [],
    acceptance: ['A message waits for the person before it goes out.'],
  })
  const c = { actor: 'creator-hax', person: 'test' }
  router.accept(c, job.id); router.startBuilding(c, job.id)
  router.finishTested(c, job.id, { card: { noticed: 'You keep messaging first.', change: 'Ask before contacting a recruiter.', reads: ['Your rules'], contacts: 'Nobody', checked: 'Checked on a made-up message.' }, tests: [{ name: 'A message waits', ok: true }], revision: 'r1', rule: spec })
  router.awaitYes({ actor: 'host', person: 'test' }, job.id)
  router.activate({ actor: 'host', person: 'test' }, job.id, { grant: { id: 'grant-1' } })
  const { draftRule, agreeRule, rulesList } = await import('../../../../hj/lib/person-rules.mjs')
  const drafted = draftRule(person, spec, { by: 'hax' })
  agreeRule(person, drafted.rule.id, { words: 'Yes', by: 'hax' })
  const told = []
  const handler = makeWorkshop({ port: 4321, root: person, appHome: home, tell: async (text) => { told.push(text); return true } })
  const change = await post(handler, { action: 'change', jobId: job.id, text: 'Ask me before any message to a recruiter.' })
  assert.equal(change.status, 200, JSON.stringify(change.body))
  assert.equal(change.body.sent, true)
  assert.match(told[0], /change/i)
  assert.match(told[0], /Ask me before any message to a recruiter/)
  assert.equal(router.read({ actor: 'hax', person: 'test' }, job.id).status, 'active')
  const repair = await post(handler, { action: 'repair', jobId: job.id })
  assert.equal(repair.status, 200, JSON.stringify(repair.body))
  assert.match(told[1], /repair/i)
  assert.equal((await post(handler, { action: 'change', jobId: job.id, text: '   ' })).status, 409)
  const off = await post(handler, { action: 'off', jobId: job.id })
  assert.equal(off.status, 200, JSON.stringify(off.body))
  assert.equal(off.body.action, 'off')
  assert.equal(router.read({ actor: 'hax', person: 'test' }, job.id).status, 'removed')
  assert.equal(rulesList(person).rules.some((r) => r.state === 'active'), false)
  assert.equal((await post(handler, { action: 'try', jobId: job.id })).status, 409)
  const { readExtensionRecords } = await import('../../../../hj/lib/creator-extensions.mjs')
  const rec = readExtensionRecords(home, { person: 'test' }).find((r) => r.id === job.extension)
  assert.equal(rec.state, 'off')
  assert.deepEqual(rec.history.map((h) => h.action).slice(-3), ['change_asked', 'repair_asked', 'off'])
})

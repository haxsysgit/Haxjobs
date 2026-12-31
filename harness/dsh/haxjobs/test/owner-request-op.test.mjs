// Plan 058 slice 3: a task the person starts from a job button is recorded as their direct request for one role. Its
// requirements are checked before any agent starts, and the host claims the run for the session it creates.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { writePerson } from '../../../../hj/test/helpers.mjs'
import { makeOp } from '../hj-data/index.js'
import { readRuns, finishActiveRun } from '../../../../hj/lib/strategyrun.mjs'
import { activeRun } from '../../../../hj/lib/runcontext.mjs'

const ROLE = '2026-12-31-example-role'
const PORT = 3201

function fillBasics(root) {
  const manifest = JSON.parse(readFileSync(join(root, 'hax.person.json'), 'utf8'))
  const model = JSON.parse(readFileSync(join(root, manifest.paths.applicant_model), 'utf8'))
  model.objects = {
    'experience/one': { id: 'experience/one', values: { title: 'Test work' }, history: [] },
    'track/one': { id: 'track/one', values: { name: 'Test work' }, history: [] },
    'preference/location': { id: 'preference/location', values: { city: 'London' }, history: [] },
    'person/right-to-work': { id: 'person/right-to-work', values: { public_wording: 'I can work in the UK.' }, history: [] },
  }
  writeFileSync(join(root, manifest.paths.applicant_model), JSON.stringify(model, null, 2) + '\n')
}

async function post(handler, body) {
  const req = Readable.from([Buffer.from(JSON.stringify(body))])
  req.method = 'POST'
  req.headers = { host: `127.0.0.1:${PORT}`, origin: `http://127.0.0.1:${PORT}`, 'sec-fetch-site': 'same-origin' }
  let resolve
  const done = new Promise((r) => { resolve = r })
  const res = { statusCode: 0, headers: {}, setHeader(k, v) { this.headers[k] = v }, end(text) { this.body = text; resolve() } }
  await handler(req, res)
  await done
  return { status: res.statusCode, body: JSON.parse(res.body) }
}

test('058: a job button task is recorded as the person\'s direct request, checked before waking and claimed for its session', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'hj-owner-op-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  writePerson(root)
  const woken = []
  let created = 0
  const hj = async (args) => {
    if (args.includes('plan')) return { kind: 'task', title: 'Check this role', prompt: 'Check the role against the record.', result: 'check.md' }
    throw new Error(`unexpected hj call: ${args.join(' ')}`)
  }
  const create = async () => {
    created += 1
    return { sessionId: 'session-1', agent: { followup: (message) => woken.push(message.content[0].text) } }
  }
  const handler = makeOp({ port: PORT, hj, create, root })

  // The record has no basics, so the host records a blocked owner run and starts no agent.
  const blocked = await post(handler, { op: 'check_role', app_id: ROLE })
  assert.equal(blocked.status, 409)
  assert.match(blocked.body.error, /This needs something first/)
  assert.equal(created, 0)
  const first = readRuns(root, { source: 'owner' })
  assert.equal(first.length, 1)
  assert.equal(first[0].status, 'blocked')
  assert.equal(first[0].owner_request.by, 'person')
  assert.ok(first[0].blocked_by.includes('fact:basics'))

  fillBasics(root)
  const ok = await post(handler, { op: 'check_role', app_id: ROLE })
  assert.equal(ok.status, 200, JSON.stringify(ok.body))
  assert.equal(ok.body.ok, true)
  assert.equal(ok.body.owner_request.role, ROLE)
  assert.equal(ok.body.owner_request.action, 'check_role')
  assert.equal(created, 1)
  assert.equal(woken.length, 1)
  assert.match(woken[0], /person directly asked for this one role and action: check_role on 2026-12-31-example-role/)
  assert.match(woken[0], new RegExp(`recorded as their request under run ${ok.body.owner_request.run}`))
  const active = activeRun(root, { now: new Date() })
  assert.equal(active.run_id, ok.body.owner_request.run)
  assert.equal(active.source, 'owner')
  assert.equal(active.session_id, 'session-1')
  assert.equal(active.subject.id, ROLE)
  const runs = readRuns(root, { source: 'owner' })
  assert.equal(runs.length, 2)
  const open = runs.find((r) => r.id === ok.body.owner_request.run)
  assert.equal(open.status, 'open')
  assert.equal(open.owner_request.by, 'person')
  assert.equal(open.owner_request.action, 'check_role')

  const ended = finishActiveRun(root, { now: new Date(), reason: 'completed', sessionId: 'session-1' })
  assert.equal(ended.status, 'incomplete', 'the fake agent did no tool work')
  assert.equal(activeRun(root, { now: new Date() }), null)
})

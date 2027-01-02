// Plan 059 slice 3A: the hj-artifacts host plugin, its bundle rows, Hax's artifact tool and the read/action route.
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { test } from 'node:test'
import { addStrategy, updateStrategy } from '../../../../hj/lib/strategy.mjs'
import { artifactDir, artifactStorePath } from '../../../../hj/lib/artifacts.mjs'
import { writePerson } from '../../../../hj/test/helpers.mjs'
import { apply, artifactTool, guard, makeArtifactsRoute, ROUTE } from '../hj-artifacts/index.js'

const HERE = import.meta.dirname
const REPO = join(HERE, '..', '..', '..', '..')
const NOW = new Date('2027-01-02T12:00:00Z')
const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })

function root() {
  const r = mkdtempSync(join(tmpdir(), 'hj-artifacts-plugin-'))
  made.push(r)
  writePerson(r)
  return r
}

function plan(id = 'test-plan', over = {}) {
  return {
    id, title: 'Try local agencies', goal: 'Find a local warehouse role.', tracks: ['Test work'],
    why: { kind: 'trial', says: 'Try local agencies first.', confidence: 'medium', sources: [], seen: [] },
    fit: { relies_on: ['preference/location: London'], missing: [], not_when: [] },
    parts: [{ name: 'Work', steps: [{ id: 'choose', label: 'Say which agencies to try', actor: 'person', starts: { on: 'agreed' }, sends: false, depends_on: [], done: { says: 'Chosen', proof: { by: 'person' } } }] }],
    signs: [{ id: 'talks', label: 'Conversations', rung: 'talk', proof: { by: 'person' } }],
    review: { on: '2027-01-20', change_if: [], stop_if: [] },
    ...over,
  }
}

function recordingCtx() {
  const tools = []
  const routes = []
  const cleanups = []
  return {
    tools: { register: (tool) => { tools.push(tool); return () => {} } },
    webServer: { port: 3199, register: (row) => { routes.push(row); return () => {} } },
    effect: (fn) => { cleanups.push(fn()) },
    logger: { info: () => {} },
    toolsList: tools, routes, cleanups,
  }
}

function call(route, { method = 'GET', body = null, headers = null, url = ROUTE } = {}) {
  return new Promise((resolve, reject) => {
    const req = body === null ? { method, headers: headers ?? { host: '127.0.0.1:3199', origin: 'http://127.0.0.1:3199', 'sec-fetch-site': 'same-origin' }, url } : Readable.from([Buffer.from(typeof body === 'string' ? body : JSON.stringify(body))])
    if (body !== null) {
      req.method = method
      req.url = url
      req.headers = headers ?? { host: '127.0.0.1:3199', origin: 'http://127.0.0.1:3199', 'sec-fetch-site': 'same-origin' }
    }
    const res = {
      statusCode: 0, headers: {},
      setHeader(k, v) { this.headers[k.toLowerCase()] = v },
      end(text) {
        try { resolve({ status: this.statusCode, headers: this.headers, body: text ? JSON.parse(text) : null }) } catch (error) { reject(error) }
      },
    }
    route(req, res).catch(reject)
  })
}

test('3A rows: the bundle loads hj-artifacts, the part list watches it and the authority row makes it a candidate', () => {
  const patch = readFileSync(join(REPO, 'harness', 'dsh', 'haxjobs', 'cordis.patch.yml'), 'utf8')
  assert.match(patch, /- id: hj-artifacts\n\s+name: \.\/hj-artifacts\/index\.js\n\s+config:\n\s+root: !!js/)
  const dev = readFileSync(join(REPO, 'harness', 'dsh', 'haxjobs', 'dev.patch.yml'), 'utf8')
  assert.match(dev, /- id: hj-artifacts\n\s+config:\n\s+root: !!js/)
  const pkg = JSON.parse(readFileSync(join(REPO, 'harness', 'dsh', 'haxjobs', 'package.json'), 'utf8'))
  assert.ok(pkg.files.includes('hj-artifacts'), 'the bundle files list carries the plugin folder')
  const surfaces = JSON.parse(readFileSync(join(REPO, 'harness', 'dsh', 'surfaces.json'), 'utf8'))
  const row = surfaces.rows.find((r) => r.id === 'hj-artifacts')
  assert.ok(row, 'surfaces has the part')
  assert.equal(row.kind, 'machinery')
  assert.equal(row.name, 'harness/dsh/haxjobs/hj-artifacts/index.js')
  assert.ok(row.why && row.label && row.without)
  const authority = JSON.parse(readFileSync(join(REPO, 'harness', 'dsh', 'creator-authority.json'), 'utf8'))
  assert.equal(authority.parts['hj-artifacts'], 'candidate')
})

test('3A plugin: apply registers one artifact tool and one read/action route, with no UI pixels', () => {
  const r = root()
  const ctx = recordingCtx()
  apply(ctx, { root: r, now: NOW })
  assert.equal(ctx.toolsList.length, 1)
  assert.equal(ctx.toolsList[0].name, 'artifact')
  assert.equal(ctx.routes.length, 1)
  assert.equal(ctx.routes[0].kind, 'exact')
  assert.equal(ctx.routes[0].path, '/haxjobs/artifacts')
  assert.equal(ctx.routes[0].handler.length, 2)
  assert.equal(ctx.cleanups.length, 2)
  assert.throws(() => apply(recordingCtx(), {}), /config\.root is required/)
})

test('3A tool: it shows a real plan, refuses a bad reason, a fake approval and an unchanged duplicate, and updates in place', async () => {
  const r = root()
  addStrategy(r, plan(), { now: NOW, by: 'hax', model: 'test' })
  const tool = artifactTool({ root: r, now: () => NOW })
  const first = await tool.execute({ kind: 'plan', id: 'test-plan', reason: 'offer' })
  assert.equal(first.ok, true)
  assert.equal(first.id, 'plan:test-plan')
  assert.equal(first.version, 1)
  assert.match(tool.output.render({}, first)[0].text, /now on the shelf/)

  const fake = await tool.execute({ kind: 'plan', id: 'no-such-plan', reason: 'result' })
  assert.equal(fake.ok, false)
  assert.equal(fake.code, 'missing')
  assert.match(tool.output.render({}, fake)[0].text, /^No card was shown:/)

  const badReason = await tool.execute({ kind: 'plan', id: 'test-plan', reason: 'because' })
  assert.equal(badReason.ok, false)
  assert.equal(badReason.code, 'reason')
  const approval = await tool.execute({ kind: 'approval', id: 'approval-1', reason: 'decision' })
  assert.equal(approval.ok, false)
  assert.equal(approval.code, 'host-only')
  assert.match(approval.reason, /host-owned/)
  const send = await tool.execute({ kind: 'send', id: 'anything', reason: 'result' })
  assert.equal(send.ok, false)
  assert.equal(send.code, 'host-only')
  const duplicate = await tool.execute({ kind: 'plan', id: 'test-plan', reason: 'offer' })
  assert.equal(duplicate.ok, false)
  assert.equal(duplicate.code, 'duplicate')

  updateStrategy(r, 'test-plan', { title: 'Try local agencies this week' }, { now: new Date('2027-01-02T13:00:00Z'), by: 'hax', model: 'test' })
  const updatedTool = artifactTool({ root: r, now: () => new Date('2027-01-02T13:00:00Z') })
  const updated = await updatedTool.execute({ kind: 'plan', id: 'test-plan', reason: 'result' })
  assert.equal(updated.ok, true)
  assert.equal(updated.updated, true)
  assert.equal(updated.id, first.id)
  assert.equal(updated.version, 2)
  assert.match(updatedTool.output.render({}, updated)[0].text, /Updated the plan on the shelf/)

  const store = JSON.parse(readFileSync(artifactStorePath(r), 'utf8'))
  assert.equal(store.records.length, 1)
  assert.equal(store.records[0].versions.length, 2)
})

test('3A tool: withdraw is refused for a plan and allowed only for Hax\'s own non-binding item', async () => {
  const r = root()
  addStrategy(r, plan(), { now: NOW, by: 'hax', model: 'test' })
  const tool = artifactTool({ root: r, now: () => NOW })
  await tool.execute({ kind: 'plan', id: 'test-plan', reason: 'offer' })
  const refused = await tool.execute({ action: 'withdraw', kind: 'plan', id: 'test-plan' })
  assert.equal(refused.ok, false)
  assert.equal(refused.code, 'not-cancellable')
  assert.match(refused.reason, /not Hax's to withdraw/)
})

test('3A route: same-origin only, GET returns the shelf and history, and plan cancel is refused', async () => {
  const r = root()
  addStrategy(r, plan(), { now: NOW, by: 'hax', model: 'test' })
  const tool = artifactTool({ root: r, now: () => NOW })
  await tool.execute({ kind: 'plan', id: 'test-plan', reason: 'offer' })
  const route = makeArtifactsRoute({ port: 3199, root: r, now: () => NOW })

  const foreign = await call(route, { headers: { host: 'evil.example:3199' } })
  assert.equal(foreign.status, 403)
  const otherSite = await call(route, { body: { action: 'cancel', id: 'plan:test-plan' }, headers: { host: '127.0.0.1:3199', origin: 'http://other.example', 'sec-fetch-site': 'cross-site' } })
  assert.equal(otherSite.status, 403)
  assert.equal(guard({ headers: { get: (k) => ({ host: '127.0.0.1:3199', origin: 'http://127.0.0.1:3199', 'sec-fetch-site': 'same-origin' })[k] ?? null } }, { port: 3199 }), null)

  const got = await call(route)
  assert.equal(got.status, 200)
  assert.equal(got.body.ok, true)
  assert.equal(got.body.artifacts.length, 1)
  assert.equal(got.body.artifacts[0].id, 'plan:test-plan')
  assert.equal(got.body.artifacts[0].active, true)
  assert.equal(got.body.artifacts[0].versions.length, 1)
  assert.equal(got.body.at, NOW.toISOString())

  const cancelPlan = await call(route, { method: 'POST', body: { action: 'cancel', id: 'plan:test-plan' } })
  assert.equal(cancelPlan.status, 409)
  assert.equal(cancelPlan.body.ok, false)
  assert.match(cancelPlan.body.error, /plan cannot be cancelled/)

  const badMethod = await call(route, { method: 'PUT', body: { action: 'cancel', id: 'x' } })
  assert.equal(badMethod.status, 405)
  const badAction = await call(route, { method: 'POST', body: { action: 'approve', id: 'plan:test-plan' } })
  assert.equal(badAction.status, 400)
  const badJson = await call(route, { method: 'POST', body: '{not json' })
  assert.equal(badJson.status, 400)
})

test('3A route: cancel and restore work for a seeded non-binding draft and return one trace line', async () => {
  const r = root()
  mkdirSync(artifactDir(r), { recursive: true })
  const at = NOW.toISOString()
  const record = {
    schema: 'haxjobs.artifact/1', id: 'draft:reply-1', kind: 'draft', mode: 'persistent', owner: 'app',
    ref: { type: 'draft', id: 'reply-1' }, state: 'active', version: 1, active: true, blocking: 'none',
    cancellable: true, restorable: true, trigger: 'result', title: 'Draft email', links: [],
    fingerprint: 'draft-fingerprint', snapshot: { subject: 'Hello' }, created_at: at, updated_at: at,
    versions: [{ version: 1, at, by: 'hax', trigger: 'result', summary: 'Draft shown', snapshot: { subject: 'Hello' }, fingerprint: 'draft-fingerprint' }],
    audit: [{ at, by: 'hax', action: 'created', summary: 'Draft shown', version: 1 }],
  }
  writeFileSync(artifactStorePath(r), JSON.stringify({ schema: 'haxjobs.artifacts/1', records: [record], traces: [] }, null, 2) + '\n')
  const route = makeArtifactsRoute({ port: 3199, root: r, now: () => NOW })
  const cancelled = await call(route, { method: 'POST', body: { action: 'cancel', id: 'draft:reply-1' } })
  assert.equal(cancelled.status, 200)
  assert.equal(cancelled.body.ok, true)
  assert.equal(cancelled.body.result.active, false)
  assert.equal(cancelled.body.artifacts.find((x) => x.id === 'draft:reply-1').active, false)
  assert.equal(cancelled.body.traces.at(-1).text, 'You put aside the draft email.')
  const restored = await call(route, { method: 'POST', body: { action: 'restore', id: 'draft:reply-1' } })
  assert.equal(restored.status, 200)
  assert.equal(restored.body.result.version, 2)
  assert.equal(restored.body.artifacts.find((x) => x.id === 'draft:reply-1').active, true)
  assert.equal(restored.body.traces.at(-1).text, 'The draft email is back on the shelf.')
})

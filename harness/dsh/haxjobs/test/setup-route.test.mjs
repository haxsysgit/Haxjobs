// Plan 043 slice 2: the Setup gate reads only local setup facts; DSH owns the model credential.
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { test } from 'node:test'
import { makeSetup, SETUP_ROUTE } from '../hj-data/index.js'

const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })

function get(handler, { port = 4321, host = `127.0.0.1:${port}` } = {}) {
  return new Promise((resolve) => {
    const req = Readable.from([])
    req.method = 'GET'
    req.headers = { host, origin: `http://${host}` }
    const res = {
      statusCode: 0, headers: {}, body: '',
      setHeader(k, v) { this.headers[k] = v },
      end(text) { this.body = text; resolve({ status: this.statusCode, body: JSON.parse(text) }) },
    }
    handler(req, res).catch((error) => resolve({ status: 500, body: { ok: false, error: String(error?.message ?? error) } }))
  })
}

test('setup route reports the open person without exposing a path', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'hax-setup-'))
  made.push(dir)
  const home = join(dir, 'people', 'test'), root = join(dir, 'people', 'test')
  mkdirSync(join(home, 'campaign'), { recursive: true })
  writeFileSync(join(dir, 'haxjobs.json'), JSON.stringify({ open: 'test' }))
  writeFileSync(join(home, 'hax.person.json'), '{}')
  const handler = makeSetup({ port: 4321, root })
  assert.equal(SETUP_ROUTE, '/haxjobs/setup')
  const out = await get(handler)
  assert.equal(out.status, 200)
  assert.equal(out.body.ok, true)
  assert.equal(out.body.schema, 'haxjobs.setup/1')
  assert.equal(out.body.open, 'test')
  assert.equal(out.body.personReady, true)
  assert.equal(JSON.stringify(out.body).includes(dir), false)
})

test('setup route refuses another host and a POST without an action', async () => {
  const handler = makeSetup({ port: 4321 })
  assert.equal((await get(handler, { host: '127.0.0.1:9999' })).status, 403)
  const req = Readable.from([]); req.method = 'POST'; req.headers = { host: '127.0.0.1:4321', origin: 'http://127.0.0.1:4321' }
  const out = await new Promise((resolve) => {
    const res = { statusCode: 0, headers: {}, setHeader() {}, end(text) { resolve({ status: this.statusCode, body: JSON.parse(text) }) } }
    handler(req, res)
  })
  assert.equal(out.status, 400)
})

test('setup route refuses a create-person POST without a name', async () => {
  const handler = makeSetup({ port: 4321 })
  const req = Readable.from([Buffer.from(JSON.stringify({ action: 'create_person' }))])
  req.method = 'POST'; req.headers = { host: '127.0.0.1:4321', origin: 'http://127.0.0.1:4321', 'content-type': 'application/json' }
  const out = await new Promise((resolve) => {
    const res = { statusCode: 0, headers: {}, setHeader() {}, end(text) { resolve({ status: this.statusCode, body: JSON.parse(text) }) } }
    handler(req, res)
  })
  assert.equal(out.status, 400)
  assert.match(out.body.error, /name/i)
})

test('setup route checks the default model through the supplied checker and reports a plain failure', async () => {
  const ok = makeSetup({ port: 4321, checkModel: async () => ({ provider: 'deepseek-official', model: 'deepseek-flash', reply: 'OK' }) })
  const body = Buffer.from(JSON.stringify({ action: 'check_model' }))
  const req = Readable.from([body]); req.method = 'POST'; req.headers = { host: '127.0.0.1:4321', origin: 'http://127.0.0.1:4321', 'content-type': 'application/json' }
  const out = await new Promise((resolve) => {
    const res = { statusCode: 0, headers: {}, setHeader() {}, end(text) { resolve({ status: this.statusCode, body: JSON.parse(text) }) } }
    ok(req, res)
  })
  assert.equal(out.status, 200)
  assert.equal(out.body.ok, true)
  assert.equal(out.body.action, 'check_model')
  assert.equal(out.body.model, 'deepseek-flash')
  const bad = makeSetup({ port: 4321, checkModel: async () => { throw new Error('the model refused the request') } })
  const req2 = Readable.from([body]); req2.method = 'POST'; req2.headers = req.headers
  const fail = await new Promise((resolve) => {
    const res = { statusCode: 0, headers: {}, setHeader() {}, end(text) { resolve({ status: this.statusCode, body: JSON.parse(text) }) } }
    bad(req2, res)
  })
  assert.equal(fail.status, 502)
  assert.match(fail.body.error, /refused/)
})

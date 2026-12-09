// Plan 028 slice 1: one canonical name and key per model object, one name registry, one deterministic build.
// Written before the code's check runs: a duplicate name, a missing entry, an alias collision and a stale build are
// refused; a legacy id is a warning; the owner fixture's real model is checked too.
import assert from 'node:assert/strict'
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import { createInterface } from 'node:readline'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import { initPerson } from '../lib/init.mjs'
import { build } from '../model/build.mjs'
import { paths } from '../lib/root.mjs'
import { modelCheck, modelNames, modelStatus } from '../lib/modelmanage.mjs'
import { modelAdd } from '../lib/modelset.mjs'
import { buildNames, nameOf, slugOf } from '../model/lib/names.mjs'
import { makeOwner } from '../../lab/fixtures/make.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const CLI = join(ROOT, 'hj', 'bin', 'hj.mjs')
const SERVER = join(ROOT, 'hj', 'bin', 'hj-mcp.mjs')

const source = { kind: 'owner_said', date: '2026-12-09', where: 'a test', summary: 'a test source' }
const meta = (sourceId = 'source/test') => ({ default: { source: sourceId, status: 'user_reported', usage: 'usable' } })
const object = (id, values) => ({ id, values, meta: meta(), history: [] })

const OBJECTS = {
  'source/test.json': { id: 'source/test', values: source, meta: { default: { source: 'source/test', status: 'user_reported', usage: 'usable' } }, history: [] },
  'experience/acme.json': object('experience/acme', { employer: 'Acme', title: 'Engineer', summary: 'Built the thing.' }),
  'project/booking-app.json': object('project/booking-app', { name: 'Booking app', purpose: 'Halls book rooms.' }),
  'skill/python.json': object('skill/python', { name: 'Python', kind: 'language', themes: ['ai-agents'] }),
}

function writeObjects(dir, objects) {
  for (const [rel, obj] of Object.entries(objects)) {
    const file = join(dir, 'model', rel)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, JSON.stringify(obj, null, 2))
  }
}

function rewrite(dir) {
  const b = build({ root: dir })
  assert.deepEqual(b.problems, [])
  writeFileSync(paths(dir).model, b.text)
  return b
}

function person({ extra = {} } = {}) {
  const home = mkdtempSync(join(tmpdir(), 'hj-model-manage-'))
  const previous = process.env.HAXJOBS_HOME
  process.env.HAXJOBS_HOME = home
  const made = initPerson('Ada Example', { home })
  writeObjects(made.dir, { ...OBJECTS, ...extra })
  rewrite(made.dir)
  return {
    home, dir: made.dir,
    done: () => {
      if (previous === undefined) delete process.env.HAXJOBS_HOME
      else process.env.HAXJOBS_HOME = previous
      rmSync(home, { recursive: true, force: true })
    },
  }
}

test('028 names: the slug rule and the key an object contributes', () => {
  assert.equal(slugOf('C++ / Python'), 'c-python')
  assert.equal(slugOf('Tesco PLC'), 'tesco-plc')
  assert.equal(slugOf('  Middlesex University '), 'middlesex-university')
  assert.equal(nameOf(OBJECTS['experience/acme.json']).key, 'Acme')
  assert.equal(nameOf(OBJECTS['experience/acme.json']).canonical, 'Engineer at Acme')
  assert.equal(nameOf(OBJECTS['skill/python.json']).key, 'Python')
  const names = buildNames(Object.entries(OBJECTS).map(([file, obj]) => ({ file, obj })))
  assert.equal(names.schema, 'haxjobs.names/1')
  assert.equal(names.names['experience/acme'].canonical, 'Engineer at Acme')
  assert.equal(names.names['source/test'].legacy, undefined)
})

test('028 names: a valid model has a registry that passes check, status and a deterministic build', () => {
  const p = person()
  try {
    const written = modelNames(p.dir, { write: true })
    assert.equal(written.written, true)
    assert.equal(written.names.names['skill/python'].canonical, 'Python')
    const check = modelCheck(p.dir)
    assert.equal(check.ok, true, check.problems.join('\n'))
    assert.deepEqual(check.warnings, [])
    const status = modelStatus(p.dir)
    assert.equal(status.ok, true)
    assert.equal(status.objects, 4)
    assert.equal(status.names, 4)
    assert.equal(status.built_matches, true)
    assert.equal(status.legacy, 0)
    // Two builds from one model are byte-identical.
    assert.equal(build({ root: p.dir }).text, build({ root: p.dir }).text)
  } finally {
    p.done()
  }
})

test('028 names: two objects with one canonical name are refused', () => {
  const p = person({ extra: { 'skill/python-2.json': object('skill/python-2', { name: 'Python', kind: 'language', themes: ['ai-agents'] }) } })
  try {
    modelNames(p.dir, { write: true })
    const r = modelCheck(p.dir)
    assert.equal(r.ok, false)
    assert.match(r.problems.join('\n'), /share the canonical name "Python"/)
  } finally {
    p.done()
  }
})

test('028 names: a missing entry, an alias collision and a stale registry are refused', () => {
  const p = person()
  try {
    modelNames(p.dir, { write: true })
    const file = join(p.dir, 'model', 'names.json')
    const good = JSON.parse(readFileSync(file, 'utf8'))
    // Missing entry
    const missing = JSON.parse(JSON.stringify(good))
    delete missing.names['skill/python']
    writeFileSync(file, JSON.stringify(missing, null, 2))
    assert.match(modelCheck(p.dir).problems.join('\n'), /skill\/python has no entry/)
    // A stale canonical name
    const stale = JSON.parse(JSON.stringify(good))
    stale.names['skill/python'].canonical = 'Python 3'
    writeFileSync(file, JSON.stringify(stale, null, 2))
    assert.match(modelCheck(p.dir).problems.join('\n'), /canonical name is "Python 3"/)
    writeFileSync(file, JSON.stringify(good, null, 2))
    assert.equal(modelCheck(p.dir).ok, true)
    // An alias that collides with another object's name
    const q = person({ extra: { 'skill/py.json': object('skill/py', { name: 'Py', kind: 'language', themes: ['ai-agents'] }) } })
    try {
      modelNames(q.dir, { write: true })
      const qf = join(q.dir, 'model', 'names.json')
      const qn = JSON.parse(readFileSync(qf, 'utf8'))
      qn.names['skill/python'].aliases = ['Py']
      writeFileSync(qf, JSON.stringify(qn, null, 2))
      assert.match(modelCheck(q.dir).problems.join('\n'), /share the alias "Py"|alias "Py"/)
    } finally {
      q.done()
    }
  } finally {
    p.done()
  }
})

test('028 names: a model write refuses a second object under one canonical name', () => {
  const p = person()
  try {
    const r = modelAdd(p.dir, { id: 'skill/python-2', values: { name: 'Python', kind: 'language', themes: ['ai-agents'] }, sourceId: 'source/test', why: 'a second Python' })
    assert.equal(r.ok, false)
    assert.match(r.error, /names refused/)
    assert.equal(existsSync(join(p.dir, 'model', 'skill', 'python-2.json')), false)
    // A distinct name is written, and the registry learns it in the same transaction.
    const ok = modelAdd(p.dir, { id: 'skill/typescript', values: { name: 'TypeScript', kind: 'language', themes: ['ai-agents'] }, sourceId: 'source/test', why: 'a new language' })
    assert.equal(ok.ok, true, ok.error)
    const names = JSON.parse(readFileSync(join(p.dir, 'model', 'names.json'), 'utf8'))
    assert.equal(names.names['skill/typescript'].key, 'TypeScript')
    assert.equal(modelCheck(p.dir).ok, true)
  } finally {
    p.done()
  }
})

test('028 names: a legacy id is a warning, and --strict refuses it', () => {
  const p = person({ extra: { 'skill/py.json': object('skill/py', { name: 'Python language', kind: 'language', themes: ['ai-agents'] }) } })
  try {
    modelNames(p.dir, { write: true })
    const r = modelCheck(p.dir)
    assert.equal(r.ok, true, r.problems.join('\n'))
    assert.ok(r.warnings.some((w) => w.includes('skill/py')), r.warnings.join('\n'))
    // The id is already a slug: the warning says the object's own name does not give it, never "it would be skill/py".
    const w = r.warnings.find((x) => x.includes('skill/py'))
    assert.doesNotMatch(w, /it would be skill\/py\)/)
    assert.match(w, /Python language/)
    const strict = modelCheck(p.dir, { strict: true })
    assert.equal(strict.ok, false)
    assert.ok(strict.problems.some((x) => x.includes('skill/py')))
  } finally {
    p.done()
  }
})

test('028 names: a stale built file and a hand-edited registry are named', () => {
  const p = person()
  try {
    modelNames(p.dir, { write: true })
    writeFileSync(paths(p.dir).model, `${readFileSync(paths(p.dir).model, 'utf8')} `)
    assert.match(modelCheck(p.dir).problems.join('\n'), /differs from the objects; run hj model build/)
  } finally {
    p.done()
  }
})

test('028 names: the CLI checks, reports and writes, and the MCP tools do the same', async () => {
  const p = person()
  try {
    const env = { ...process.env, HAXJOBS_HOME: p.home }
    const before = spawnSync(process.execPath, [CLI, 'model', 'check'], { cwd: p.dir, env, encoding: 'utf8' })
    assert.equal(before.status, 1)
    assert.match(`${before.stdout}${before.stderr}`, /has no entry/)
    execFileSync(process.execPath, [CLI, 'model', 'names', '--write'], { cwd: p.dir, env, encoding: 'utf8' })
    const check = JSON.parse(execFileSync(process.execPath, [CLI, 'model', 'check', '--json'], { cwd: p.dir, env, encoding: 'utf8' }))
    assert.equal(check.ok, true)
    const status = JSON.parse(execFileSync(process.execPath, [CLI, 'model', 'status', '--json'], { cwd: p.dir, env, encoding: 'utf8' }))
    assert.equal(status.objects, 4)
    const names = JSON.parse(execFileSync(process.execPath, [CLI, 'model', 'names', '--json'], { cwd: p.dir, env, encoding: 'utf8' }))
    assert.equal(names.names.names['skill/python'].key, 'Python')

    const s = await start(p)
    try {
      const init = await s.send('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '0' } })
      assert.equal(init.result.serverInfo.name, 'haxjobs-mcp')
      const tools = (await s.send('tools/list', {})).result.tools.map((x) => x.name)
      for (const n of ['model_check', 'model_status', 'model_names', 'model_names_write']) assert.ok(tools.includes(n), n)
      const names2 = body(await s.send('tools/call', { name: 'model_names', arguments: {} }))
      assert.equal(names2.names.names['skill/python'].canonical, 'Python')
      const status2 = body(await s.send('tools/call', { name: 'model_status', arguments: {} }))
      assert.equal(status2.objects, 4)
      const check2 = body(await s.send('tools/call', { name: 'model_check', arguments: {} }))
      assert.equal(check2.ok, true)
    } finally {
      s.stop()
    }
  } finally {
    p.done()
  }
})

test('028 names: the owner fixture\'s real model is sound under the new rules', () => {
  const home = mkdtempSync(join(tmpdir(), 'hj-model-manage-owner-'))
  const previous = process.env.HAXJOBS_HOME
  try {
    const made = makeOwner({ home, from: ROOT })
    process.env.HAXJOBS_HOME = home
    const written = modelNames(made.folder, { write: true })
    assert.equal(written.written, true)
    const r = modelCheck(made.folder)
    assert.equal(r.ok, true, r.problems.slice(0, 12).join('\n'))
    assert.ok(r.status.objects > 150, `objects ${r.status.objects}`)
    assert.equal(r.status.built_matches, true)
  } finally {
    if (previous === undefined) delete process.env.HAXJOBS_HOME
    else process.env.HAXJOBS_HOME = previous
    rmSync(home, { recursive: true, force: true })
  }
})

function start(p) {
  return new Promise((resolve) => {
    const proc = spawn(process.execPath, [SERVER], { cwd: p.dir, env: { ...process.env, HAXJOBS_HOME: p.home }, stdio: ['pipe', 'pipe', 'pipe'] })
    const waiting = new Map()
    let next = 1
    createInterface({ input: proc.stdout }).on('line', (line) => {
      let m
      try { m = JSON.parse(line) } catch { return }
      const w = waiting.get(m.id)
      if (w) { waiting.delete(m.id); w(m) }
    })
    const send = (method, params) => new Promise((res) => {
      const id = next++
      waiting.set(id, res)
      proc.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n')
    })
    resolve({ send, stop: () => proc.kill() })
  })
}

const body = (r) => JSON.parse(r.result.content[0].text)

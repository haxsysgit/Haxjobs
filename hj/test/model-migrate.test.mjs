// Plan 028 slice 3: the model has a schema version, a migration from the old one, and a migration that is idempotent,
// transactional and named by check. Tests on the new-person fixture and the owner fixture.
import assert from 'node:assert/strict'
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import { createInterface } from 'node:readline'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import { initPerson } from '../lib/init.mjs'
import { paths } from '../lib/root.mjs'
import { modelCheck, modelStatus } from '../lib/modelmanage.mjs'
import { modelMigrate } from '../lib/modelset.mjs'
import { makeNewPerson, makeOwner } from '../../lab/fixtures/make.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const CLI = join(ROOT, 'hj', 'bin', 'hj.mjs')
const SERVER = join(ROOT, 'hj', 'bin', 'hj-mcp.mjs')
const S3 = 'hax.model/3'
const SRC3 = 'hax.model.sources/3'

const readJson = (f) => JSON.parse(readFileSync(f, 'utf8'))
const read = (root, rel) => readFileSync(join(root, rel), 'utf8')

/** Turn a current model back into the old one: no source schema and a /2 built file. */
function downgrade(folder) {
  const headerFile = join(folder, 'model', 'model.json')
  const header = readJson(headerFile)
  delete header.schema
  writeFileSync(headerFile, JSON.stringify(header, null, 2) + '\n')
  const built = readJson(paths(folder).model)
  built.schema = 'hax.model/2'
  writeFileSync(paths(folder).model, JSON.stringify(built, null, 2) + '\n')
}

function person() {
  const home = mkdtempSync(join(tmpdir(), 'hj-model-migrate-'))
  const previous = process.env.HAXJOBS_HOME
  process.env.HAXJOBS_HOME = home
  const made = initPerson('Ada Example', { home })
  return {
    home, dir: made.dir,
    done: () => {
      if (previous === undefined) delete process.env.HAXJOBS_HOME
      else process.env.HAXJOBS_HOME = previous
      rmSync(home, { recursive: true, force: true })
    },
  }
}

test('028 migrate: a /2 model is named by check, dry run writes nothing, and the migration is idempotent', () => {
  const p = person()
  try {
    downgrade(p.dir)
    const check = modelMigrate(p.dir, { check: true })
    assert.equal(check.ok, false)
    assert.equal(check.needs_migration, true)
    assert.equal(check.from, null)
    assert.equal(check.to, SRC3)
    // The build refuses an old model, with the migration named.
    const beforeCheck = modelCheck(p.dir)
    assert.equal(beforeCheck.ok, false)
    assert.match(beforeCheck.problems.join('\n'), /hj model migrate/)
    // A dry run changes nothing.
    const headerBefore = read(p.dir, 'model/model.json')
    const dry = modelMigrate(p.dir, { dryRun: true })
    assert.equal(dry.dry_run, true)
    assert.equal(dry.migrated, true)
    assert.equal(read(p.dir, 'model/model.json'), headerBefore)
    // The real migration.
    const r = modelMigrate(p.dir)
    assert.equal(r.ok, true, r.error)
    assert.equal(r.migrated, true)
    assert.equal(r.from_schema, null)
    assert.equal(r.to_schema, S3)
    const header = readJson(join(p.dir, 'model/model.json'))
    assert.equal(header.schema, SRC3)
    assert.equal(header.revision, r.revision)
    assert.equal(readJson(paths(p.dir).model).schema, S3)
    assert.equal(readJson(paths(p.dir).model).revision, r.revision)
    const last = read(p.dir, 'model/CHANGES.jsonl').trim().split('\n').map((l) => JSON.parse(l)).at(-1)
    assert.equal(last.action, 'schema_changed')
    assert.ok(last.revision === r.revision)
    const after = modelCheck(p.dir)
    assert.equal(after.ok, true, after.problems.join('\n'))
    // A second run changes nothing.
    const revision = modelStatus(p.dir).revision
    const again = modelMigrate(p.dir)
    assert.equal(again.migrated, false)
    assert.equal(modelStatus(p.dir).revision, revision)
    assert.equal(modelMigrate(p.dir, { check: true }).ok, true)
  } finally {
    p.done()
  }
})

test('028 migrate: the new-person fixture migrates from its /2 source', () => {
  const home = mkdtempSync(join(tmpdir(), 'hj-model-migrate-new-'))
  const previous = process.env.HAXJOBS_HOME
  try {
    process.env.HAXJOBS_HOME = home
    const made = makeNewPerson({ home })
    assert.equal(modelStatus(made.folder).ok, true)
    downgrade(made.folder)
    assert.equal(modelMigrate(made.folder, { check: true }).needs_migration, true)
    const r = modelMigrate(made.folder)
    assert.equal(r.ok, true, r.error)
    assert.equal(r.migrated, true)
    assert.equal(modelCheck(made.folder).ok, true)
    assert.equal(readJson(join(made.folder, 'model/model.json')).schema, SRC3)
  } finally {
    if (previous === undefined) delete process.env.HAXJOBS_HOME
    else process.env.HAXJOBS_HOME = previous
    rmSync(home, { recursive: true, force: true })
  }
})

test('028 migrate: the owner fixture migrates and keeps its objects and built values', () => {
  const home = mkdtempSync(join(tmpdir(), 'hj-model-migrate-owner-'))
  const previous = process.env.HAXJOBS_HOME
  try {
    process.env.HAXJOBS_HOME = home
    const made = makeOwner({ home, from: ROOT })
    const objectsBefore = modelStatus(made.folder).objects
    downgrade(made.folder)
    assert.match(modelCheck(made.folder).problems.join('\n'), /hj model migrate/)
    const r = modelMigrate(made.folder)
    assert.equal(r.ok, true, r.error)
    const status = modelStatus(made.folder)
    assert.equal(status.ok, true)
    assert.equal(status.objects, objectsBefore)
    assert.equal(readJson(paths(made.folder).model).schema, S3)
    assert.equal(modelCheck(made.folder).ok, true)
  } finally {
    if (previous === undefined) delete process.env.HAXJOBS_HOME
    else process.env.HAXJOBS_HOME = previous
    rmSync(home, { recursive: true, force: true })
  }
})

test('028 migrate: the CLI check, dry run and run, and the MCP tool', async () => {
  const p = person()
  try {
    downgrade(p.dir)
    const env = { ...process.env, HAXJOBS_HOME: p.home }
    const check = spawnSync(process.execPath, [CLI, 'model', 'migrate', '--check'], { cwd: p.dir, env, encoding: 'utf8' })
    assert.equal(check.status, 1)
    assert.match(`${check.stdout}${check.stderr}`, /needs migration/)
    const dry = execFileSync(process.execPath, [CLI, 'model', 'migrate', '--dry-run'], { cwd: p.dir, env, encoding: 'utf8' })
    assert.match(dry, /dry run/)
    assert.equal(readJson(join(p.dir, 'model/model.json')).schema, undefined)
    const run = JSON.parse(execFileSync(process.execPath, [CLI, 'model', 'migrate', '--json'], { cwd: p.dir, env, encoding: 'utf8' }))
    assert.equal(run.migrated, true)
    assert.equal(modelCheck(p.dir).ok, true)
    assert.equal(JSON.parse(execFileSync(process.execPath, [CLI, 'model', 'migrate', '--check', '--json'], { cwd: p.dir, env, encoding: 'utf8' })).needs_migration, false)

    // The MCP tool on a fresh old model.
    const q = person()
    try {
      downgrade(q.dir)
      const s = await start(q)
      try {
        await s.send('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '0' } })
        const tools = (await s.send('tools/list', {})).result.tools.map((x) => x.name)
        assert.ok(tools.includes('model_migrate'))
        const checked = body(await s.send('tools/call', { name: 'model_migrate', arguments: { check: true } }))
        assert.equal(checked.needs_migration, true)
        const migrated = body(await s.send('tools/call', { name: 'model_migrate', arguments: {} }))
        assert.equal(migrated.migrated, true)
        assert.equal(body(await s.send('tools/call', { name: 'model_check', arguments: {} })).ok, true)
      } finally {
        s.stop()
      }
    } finally {
      q.done()
    }
  } finally {
    p.done()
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

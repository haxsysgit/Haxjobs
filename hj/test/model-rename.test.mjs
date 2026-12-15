// Plan 028 slice 2: a rename or a merge changes an object id and every reference to it in one transaction, or changes
// nothing. Tests on a small model with a role, a CV, a profile and the bank, and on the owner fixture's real model.
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import { initPerson } from '../lib/init.mjs'
import { build } from '../model/build.mjs'
import { paths } from '../lib/root.mjs'
import { modelNames, modelStatus, modelCheck } from '../lib/modelmanage.mjs'
import { citationFiles, modelMerge, modelRename } from '../lib/modelset.mjs'
import { makeOwner } from '../../lab/fixtures/make.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const CLI = join(ROOT, 'hj', 'bin', 'hj.mjs')
const SERVER = join(ROOT, 'hj', 'bin', 'hj-mcp.mjs')

const meta = { default: { source: 'source/test', status: 'user_reported', usage: 'usable' } }
const object = (id, values) => ({ id, values, meta, history: [] })
const OBJECTS = {
  'source/test.json': { id: 'source/test', values: { kind: 'owner_said', date: '2026-12-09', where: 'a test', summary: 'a test source' }, meta: { default: { source: 'source/test', status: 'user_reported', usage: 'usable' } }, history: [] },
  'experience/acme.json': object('experience/acme', { employer: 'Acme', title: 'Engineer', summary: 'Built the thing.' }),
  'project/booking-app.json': object('project/booking-app', { name: 'Booking app', purpose: 'Halls book rooms.' }),
  'achievement/booking-app-shipped.json': object('achievement/booking-app-shipped', { of: 'project/booking-app', title: 'Booking app shipped', summary: 'It is in use.', details: [{ key: 'in-use', text: 'The hall team uses it.', skills: ['skill/py'], themes: ['ai-agents'] }] }),
}

function writeObject(dir, rel, obj) {
  const file = join(dir, 'model', rel)
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, JSON.stringify(obj, null, 2))
}

function rebuild(dir) {
  const b = build({ root: dir })
  assert.deepEqual(b.problems, [])
  writeFileSync(paths(dir).model, b.text)
}

function person({ objects = {}, skill = object('skill/py', { name: 'Python', kind: 'language', themes: ['ai-agents'] }) } = {}) {
  const home = mkdtempSync(join(tmpdir(), 'hj-model-rename-'))
  const previous = process.env.HAXJOBS_HOME
  process.env.HAXJOBS_HOME = home
  const made = initPerson('Ada Example', { home })
  for (const [rel, obj] of Object.entries({ ...OBJECTS, ...objects })) writeObject(made.dir, rel, obj)
  if (skill) writeObject(made.dir, `${skill.id}.json`, skill)
  rebuild(made.dir)
  // A role, a CV, a profile and the bank that cite the skill.
  const role = join(made.dir, 'campaign', 'applications', '2026-12-01-acme-engineer')
  mkdirSync(role, { recursive: true })
  writeFileSync(join(role, 'answers.md'), 'I built the thing with `skill/py`.\n<!-- claims: skill/py -->\n')
  writeFileSync(join(made.dir, 'campaign', 'cv', 'support.md'), 'Built with skill/py.\n<!-- claims: skill/py -->\n')
  const profiles = {
    schema: 'hax.profiles/1',
    profiles: [{ id: 'support', name: 'IT support', kind: 'office', covers: ['Support Analyst'], lead_with: ['skill/py'], cv: [] }],
  }
  writeFileSync(join(made.dir, 'campaign', 'profiles.json'), JSON.stringify(profiles, null, 2))
  const bank = JSON.parse(readFileSync(paths(made.dir).bank, 'utf8'))
  bank.purpose = 'The bank keeps its answers beside skill/py in the model.'
  writeFileSync(paths(made.dir).bank, JSON.stringify(bank, null, 2))
  modelNames(made.dir, { write: true })
  return {
    home, dir: made.dir,
    done: () => {
      if (previous === undefined) delete process.env.HAXJOBS_HOME
      else process.env.HAXJOBS_HOME = previous
      rmSync(home, { recursive: true, force: true })
    },
  }
}

const read = (p, rel) => readFileSync(join(p.dir, rel), 'utf8')

test('028 rename: an id and every reference move together, and the map records it', () => {
  const p = person()
  try {
    const before = JSON.parse(read(p, 'model/CHANGES.jsonl').trim().split('\n').at(-1) || '{}').revision ?? 0
    const r = modelRename(p.dir, { from: 'skill/py', to: 'skill/python', why: 'the skill is Python' })
    assert.equal(r.ok, true, r.error)
    assert.equal(existsSync(join(p.dir, 'model', 'skill', 'py.json')), false)
    assert.equal(existsSync(join(p.dir, 'model', 'skill', 'python.json')), true)
    const ach = JSON.parse(read(p, 'model/achievement/booking-app-shipped.json'))
    assert.deepEqual(ach.values.details[0].skills, ['skill/python'])
    assert.match(read(p, 'campaign/applications/2026-12-01-acme-engineer/answers.md'), /skill\/python/)
    assert.doesNotMatch(read(p, 'campaign/applications/2026-12-01-acme-engineer/answers.md'), /skill\/py(?![\w-])/)
    assert.match(read(p, 'campaign/cv/support.md'), /skill\/python/)
    const profiles = JSON.parse(read(p, 'campaign/profiles.json'))
    assert.deepEqual(profiles.profiles[0].lead_with, ['skill/python'])
    assert.match(read(p, 'bank.json'), /skill\/python/)
    const renames = JSON.parse(read(p, 'model/renames.json'))
    assert.equal(renames.objects['skill/py'], 'skill/python')
    const changes = read(p, 'model/CHANGES.jsonl').trim().split('\n').map((l) => JSON.parse(l))
    assert.equal(changes.at(-1).action, 'renamed')
    assert.ok(changes.at(-1).revision > before)
    const names = JSON.parse(read(p, 'model/names.json'))
    assert.ok(names.names['skill/python'])
    assert.equal(names.names['skill/py'], undefined)
    const check = modelCheck(p.dir)
    assert.equal(check.ok, true, check.problems.join('\n'))
    assert.deepEqual(check.warnings, [])
  } finally {
    p.done()
  }
})

test('028 rename: a dry run writes nothing, and an unknown or taken id is refused', () => {
  const p = person()
  try {
    const before = modelStatus(p.dir).revision
    const dry = modelRename(p.dir, { from: 'skill/py', to: 'skill/python', why: 'try it', dryRun: true })
    assert.equal(dry.dry_run, true)
    assert.equal(existsSync(join(p.dir, 'model', 'skill', 'python.json')), false)
    assert.equal(existsSync(join(p.dir, 'model', 'skill', 'py.json')), true)
    assert.equal(modelStatus(p.dir).revision, before)
    assert.throws(() => modelRename(p.dir, { from: 'skill/nothing', to: 'skill/x', why: 'x' }), /not in the model/)
    assert.throws(() => modelRename(p.dir, { from: 'skill/py', to: 'experience/py', why: 'x' }), /keeps the type/)
  } finally {
    p.done()
  }
})

test('028 merge: the kept object gains the name and aliases, every reference moves, and the change is recorded', () => {
  const py3 = object('skill/py3', { name: 'Python 3', kind: 'language', themes: ['backend'], aliases: ['py3'] })
  const p = person({
    skill: null,
    objects: {
      'skill/python.json': object('skill/python', { name: 'Python', kind: 'language', themes: ['ai-agents'] }),
      'skill/py3.json': py3,
      'achievement/booking-app-shipped.json': object('achievement/booking-app-shipped', { of: 'project/booking-app', title: 'Booking app shipped', summary: 'It is in use.', details: [{ key: 'in-use', text: 'The hall team uses it.', skills: ['skill/py3'], themes: ['backend'] }] }),
    },
  })
  // The role, CV and profile were written for skill/py; point them at py3 for this test.
  writeFileSync(join(p.dir, 'campaign', 'applications', '2026-12-01-acme-engineer', 'answers.md'), 'The work is skill/py3.\n<!-- claims: skill/py3 -->\n')
  writeFileSync(join(p.dir, 'campaign', 'cv', 'support.md'), 'Built with skill/py3.\n<!-- claims: skill/py3 -->\n')
  const profiles = JSON.parse(read(p, 'campaign/profiles.json'))
  profiles.profiles[0].lead_with = ['skill/py3']
  writeFileSync(join(p.dir, 'campaign', 'profiles.json'), JSON.stringify(profiles, null, 2))
  try {
    const r = modelMerge(p.dir, { from: 'skill/py3', into: 'skill/python', why: 'one language under two names' })
    assert.equal(r.ok, true, r.error)
    assert.equal(existsSync(join(p.dir, 'model', 'skill', 'py3.json')), false)
    const kept = JSON.parse(read(p, 'model/skill/python.json'))
    assert.deepEqual(kept.values.aliases.sort(), ['Python 3', 'py3'])
    assert.deepEqual(kept.values.themes.sort(), ['ai-agents', 'backend'])
    const ach = JSON.parse(read(p, 'model/achievement/booking-app-shipped.json'))
    assert.deepEqual(ach.values.details[0].skills, ['skill/python'])
    assert.match(read(p, 'campaign/applications/2026-12-01-acme-engineer/answers.md'), /skill\/python/)
    const names = JSON.parse(read(p, 'model/names.json'))
    assert.ok(names.names['skill/python'].aliases.includes('Python 3'))
    assert.equal(JSON.parse(read(p, 'model/renames.json')).objects['skill/py3'], 'skill/python')
    const changes = read(p, 'model/CHANGES.jsonl').trim().split('\n').map((l) => JSON.parse(l))
    assert.equal(changes.at(-1).action, 'merged')
    assert.equal(modelCheck(p.dir).ok, true)
  } finally {
    p.done()
  }
})

test('028 merge: two objects that disagree stop the merge and change nothing', () => {
  const p = person({ objects: { 'skill/fastapi.json': object('skill/fastapi', { name: 'FastAPI', kind: 'framework', themes: ['backend'] }) } })
  try {
    const before = modelStatus(p.dir).revision
    assert.throws(() => modelMerge(p.dir, { from: 'skill/fastapi', into: 'skill/py', why: 'no' }), /disagree on kind/)
    assert.equal(existsSync(join(p.dir, 'model', 'skill', 'fastapi.json')), true)
    assert.equal(modelStatus(p.dir).revision, before)
  } finally {
    p.done()
  }
})

test('028 rename: the CLI runs it and hj model check stays clean', () => {
  const p = person()
  try {
    const env = { ...process.env, HAXJOBS_HOME: p.home }
    const out = execFileSync(process.execPath, [CLI, 'model', 'rename', 'skill/py', 'skill/python', '--why', 'the skill is Python'], { cwd: p.dir, env, encoding: 'utf8' })
    assert.match(out, /renamed skill\/py to skill\/python/)
    assert.match(out, /file.*rewritten/)
    const check = JSON.parse(execFileSync(process.execPath, [CLI, 'model', 'check', '--json'], { cwd: p.dir, env, encoding: 'utf8' }))
    assert.equal(check.ok, true)
  } finally {
    p.done()
  }
})

test('028 rename: the MCP tool renames and the model stays sound', async () => {
  const p = person()
  const s = await start(p)
  try {
    const init = await s.send('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '0' } })
    assert.equal(init.result.serverInfo.name, 'haxjobs-mcp')
    const tools = (await s.send('tools/list', {})).result.tools.map((x) => x.name)
    for (const n of ['model_rename', 'model_merge']) assert.ok(tools.includes(n), n)
    const r = body(await s.send('tools/call', { name: 'model_rename', arguments: { from: 'skill/py', to: 'skill/python', why: 'the skill is Python' } }))
    assert.equal(r.ok, true, r.error)
    assert.equal(existsSync(join(p.dir, 'model', 'skill', 'python.json')), true)
    assert.equal(existsSync(join(p.dir, 'model', 'skill', 'py.json')), false)
    assert.equal(body(await s.send('tools/call', { name: 'model_check', arguments: {} })).ok, true)
  } finally {
    s.stop()
    p.done()
  }
})

test('028 rename: the owner fixture\'s wework id becomes the employer and no reference is left behind', () => {
  const home = mkdtempSync(join(tmpdir(), 'hj-model-rename-owner-'))
  const previous = process.env.HAXJOBS_HOME
  try {
    const made = makeOwner({ home, from: ROOT })
    process.env.HAXJOBS_HOME = home
    const before = modelCheck(made.folder)
    const warnings = before.warnings.length
    assert.ok(before.warnings.some((w) => w.includes('experience/wework')), before.warnings.join('\n'))
    const r = modelRename(made.folder, { from: 'experience/wework', to: 'experience/excellerate-services', why: 'the employer is Excellerate Services' })
    assert.equal(r.ok, true, r.error)
    const after = modelCheck(made.folder)
    assert.equal(after.ok, true, after.problems.join('\n'))
    assert.equal(after.warnings.length, warnings - 1)
    assert.equal(existsSync(join(made.folder, 'model', 'experience', 'wework.json')), false)
    for (const f of citationFiles(made.folder)) assert.doesNotMatch(readFileSync(f, 'utf8'), /(?<![\w-])experience\/wework(?![\w-])/, f)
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

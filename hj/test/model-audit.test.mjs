// Plan 028 slice 4: the audit modelling reads. Blocks, duplicate candidates, unused objects, stale values,
// conflicting sources and citation coverage, on the new-person fixture, the owner fixture and a thin model.
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import { initPerson } from '../lib/init.mjs'
import { build } from '../model/build.mjs'
import { paths } from '../lib/root.mjs'
import { modelNames } from '../lib/modelmanage.mjs'
import { asAuditText, modelAudit } from '../lib/modelaudit.mjs'
import { makeNewPerson, makeOwner } from '../../lab/fixtures/make.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const CLI = join(ROOT, 'hj', 'bin', 'hj.mjs')
const SERVER = join(ROOT, 'hj', 'bin', 'hj-mcp.mjs')
const NOW = new Date('2026-12-09T12:00:00Z')

const meta = (source = 'source/new') => ({ default: { source, status: 'user_reported', usage: 'usable' } })
const object = (id, values, source = 'source/new') => ({ id, values, meta: meta(source), history: [] })

const OBJECTS = {
  'source/new.json': object('source/new', { kind: 'owner_said', date: '2026-12-01', where: 'a note', summary: 'a fresh source' }, 'source/new'),
  'source/old.json': object('source/old', { kind: 'document', date: '2025-01-01', where: 'an old CV', summary: 'an old source' }, 'source/old'),
  'source/conflict-a.json': object('source/conflict-a', { kind: 'owner_said', date: '2026-12-01', where: 'a room', summary: 'one account' }, 'source/conflict-a'),
  'source/conflict-b.json': object('source/conflict-b', { kind: 'owner_said', date: '2026-12-01', where: 'a room', summary: 'another account' }, 'source/conflict-b'),
  'person/identity.json': object('person/identity', { full_name: 'Ada Example', given_name: 'Ada', family_name: 'Example' }),
  'person/contact.json': object('person/contact', { email: 'ada@example.com', city: 'Manchester', country: 'United Kingdom' }),
  'person/right-to-work.json': object('person/right-to-work', { public_wording: 'full right to work in the UK' }),
  'person/availability.json': object('person/availability', { employment_status: { current_employer: 'Acme', form_answer: 'Employed', since: '2026-01-01' }, earliest_start: 'next month' }),
  'preference/location.json': object('preference/location', { home: 'Manchester', places: ['Manchester'] }),
  'preference/pay.json': object('preference/pay', { on_forms: 'Open to discussion', floor: 30000 }, 'source/old'),
  'preference/contract.json': object('preference/contract', { type: 'permanent' }),
  'experience/acme.json': object('experience/acme', { employer: 'Acme', title: 'Engineer', summary: 'Built the thing.' }),
  'project/booking-app.json': object('project/booking-app', { name: 'Booking app', purpose: 'Halls book rooms.' }),
  'achievement/booking-app-shipped.json': object('achievement/booking-app-shipped', { of: 'project/booking-app', title: 'Booking app shipped', summary: 'It is in use.', details: [{ key: 'in-use', text: 'The hall team uses it.', skills: ['skill/javascript'], themes: ['ai-agents'] }] }),
  'skill/javascript.json': object('skill/javascript', { name: 'JavaScript', kind: 'language', themes: ['ai-agents'] }),
  'skill/java-script.json': object('skill/java-script', { name: 'Java Script', kind: 'language', themes: ['ai-agents'] }),
  'skill/unused.json': object('skill/unused', { name: 'Unused Skill', kind: 'tool', themes: ['ai-agents'] }),
  'view/direction.json': object('view/direction', { topic: 'direction', words: 'I want to build things that are used.', said_on: '2026-12-01' }),
  'gap/usage.json': object('gap/usage', { what: 'No usage numbers', kind: 'information_missing' }),
}

function writeObjects(dir, objects) {
  for (const [rel, obj] of Object.entries(objects)) {
    const file = join(dir, 'model', rel)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, JSON.stringify(obj, null, 2))
  }
}

function buildPerson() {
  const home = mkdtempSync(join(tmpdir(), 'hj-model-audit-'))
  const previous = process.env.HAXJOBS_HOME
  process.env.HAXJOBS_HOME = home
  const made = initPerson('Ada Example', { home })
  writeObjects(made.dir, OBJECTS)
  const b = build({ root: made.dir })
  assert.deepEqual(b.problems, [])
  writeFileSync(paths(made.dir).model, b.text)
  const profiles = {
    schema: 'hax.profiles/1',
    profiles: [{ id: 'support', name: 'IT support', kind: 'office', covers: ['Support Analyst'], lead_with: ['experience/acme'], cv: [] }],
  }
  writeFileSync(join(made.dir, 'campaign', 'profiles.json'), JSON.stringify(profiles, null, 2))
  const role = join(made.dir, 'campaign', 'applications', '2026-12-01-acme-engineer')
  mkdirSync(role, { recursive: true })
  writeFileSync(join(role, 'answers.md'), 'The booking app is in use.\n<!-- claims: achievement/booking-app-shipped#in-use skill/javascript -->\n')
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

test('028 audit: the seven blocks, duplicate candidates, unused, stale, conflicts and citations on a full model', () => {
  const p = buildPerson()
  try {
    const a = modelAudit(p.dir, { now: NOW })
    assert.equal(a.ok, true, a.problems?.join('\n'))
    const states = Object.fromEntries(a.blocks.map((b) => [b.block, b.state]))
    for (const block of ['identity', 'eligibility', 'preferences', 'evidence', 'direction', 'gaps', 'proof']) assert.equal(states[block], 'rich', `${block}: ${states[block]}`)
    assert.ok(a.duplicates.some((d) => d.ids.includes('skill/javascript') && d.ids.includes('skill/java-script')), JSON.stringify(a.duplicates))
    assert.ok(a.unused.some((u) => u.id === 'skill/unused'), JSON.stringify(a.unused))
    assert.ok(a.stale.some((s) => s.id === 'preference/pay'), JSON.stringify(a.stale))
    assert.ok(a.conflicts.some((c) => c.ids.includes('source/conflict-a') && c.ids.includes('source/conflict-b')), JSON.stringify(a.conflicts))
    assert.ok(a.coverage.claims >= 2)
    assert.ok(a.coverage.objects >= 2)
    const text = asAuditText(a)
    assert.match(text, /identity\s+rich/)
    assert.match(text, /Duplicate candidates/)
    assert.match(text, /Citations:/)
  } finally {
    p.done()
  }
})

test('028 audit: a thin model is all empty, with an action for each block', () => {
  const home = mkdtempSync(join(tmpdir(), 'hj-model-audit-thin-'))
  const previous = process.env.HAXJOBS_HOME
  try {
    process.env.HAXJOBS_HOME = home
    const made = initPerson('Ada Example', { home })
    const a = modelAudit(made.dir, { now: NOW })
    assert.equal(a.ok, true, a.problems?.join('\n'))
    assert.deepEqual(a.blocks.map((b) => b.state), ['empty', 'empty', 'empty', 'empty', 'empty', 'empty', 'empty'])
    assert.ok(a.blocks.filter((b) => b.state !== 'rich').every((b) => b.action !== 'none'))
    assert.equal(a.coverage.claims, 0)
  } finally {
    if (previous === undefined) delete process.env.HAXJOBS_HOME
    else process.env.HAXJOBS_HOME = previous
    rmSync(home, { recursive: true, force: true })
  }
})

test('028 audit: the new-person fixture is thin and names what it does not know', () => {
  const home = mkdtempSync(join(tmpdir(), 'hj-model-audit-new-'))
  const previous = process.env.HAXJOBS_HOME
  try {
    process.env.HAXJOBS_HOME = home
    const made = makeNewPerson({ home })
    const a = modelAudit(made.folder, { now: NOW })
    assert.equal(a.ok, true, a.problems?.join('\n'))
    const states = Object.fromEntries(a.blocks.map((b) => [b.block, b.state]))
    for (const block of ['identity', 'eligibility', 'preferences', 'evidence', 'direction', 'gaps']) assert.equal(states[block], 'empty', block)
    assert.equal(states.proof, 'rich', 'the CV is a source')
    assert.ok(a.summary.empty >= 6)
  } finally {
    if (previous === undefined) delete process.env.HAXJOBS_HOME
    else process.env.HAXJOBS_HOME = previous
    rmSync(home, { recursive: true, force: true })
  }
})

test('028 audit: the owner fixture is rich and its citations are counted', () => {
  const home = mkdtempSync(join(tmpdir(), 'hj-model-audit-owner-'))
  const previous = process.env.HAXJOBS_HOME
  try {
    process.env.HAXJOBS_HOME = home
    const made = makeOwner({ home, from: ROOT })
    const a = modelAudit(made.folder, { now: NOW })
    assert.equal(a.ok, true, a.problems?.slice(0, 8).join('\n'))
    const states = Object.fromEntries(a.blocks.map((b) => [b.block, b.state]))
    for (const block of ['identity', 'eligibility', 'preferences', 'evidence', 'direction', 'gaps', 'proof']) assert.equal(states[block], 'rich', `${block}: ${states[block]}`)
    assert.ok(a.coverage.files > 0)
    assert.ok(a.coverage.claims > 0)
    assert.ok(a.summary.gaps >= 1)
  } finally {
    if (previous === undefined) delete process.env.HAXJOBS_HOME
    else process.env.HAXJOBS_HOME = previous
    rmSync(home, { recursive: true, force: true })
  }
})

test('028 audit: the CLI and the MCP tool return the audit', async () => {
  const p = buildPerson()
  try {
    const env = { ...process.env, HAXJOBS_HOME: p.home }
    const cli = JSON.parse(execFileSync(process.execPath, [CLI, 'model', 'audit', '--json'], { cwd: p.dir, env, encoding: 'utf8' }))
    assert.equal(cli.ok, true)
    assert.equal(cli.blocks.length, 7)
    const text = execFileSync(process.execPath, [CLI, 'model', 'audit'], { cwd: p.dir, env, encoding: 'utf8' })
    assert.match(text, /Model audit/)
    const s = await start(p)
    try {
      await s.send('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '0' } })
      const tools = (await s.send('tools/list', {})).result.tools.map((x) => x.name)
      assert.ok(tools.includes('model_audit'))
      const body = JSON.parse((await s.send('tools/call', { name: 'model_audit', arguments: {} })).result.content[0].text)
      assert.equal(body.ok, true)
      assert.equal(body.blocks.length, 7)
    } finally {
      s.stop()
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

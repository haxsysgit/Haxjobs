// Plan 025 slice 1: the read is data in the person folder, written and agreed only through hj.
// Review focus 3 (a correction keeps its words and the next revision says what changed) and 4
// (a citation to a path that does not exist is refused). Written before the code.
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import { initPerson } from '../lib/init.mjs'
import { readAgree, readSet, readShow } from '../lib/read.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const CLI = join(ROOT, 'hj', 'bin', 'hj.mjs')
const SERVER = join(ROOT, 'hj', 'bin', 'hj-mcp.mjs')

const MODEL = {
  schema: 'hax.model/2',
  model_id: 'ada-applicant-model',
  person: 'Ada Example',
  revision: 3,
  as_of: '2026-12-09',
  about: 'a test model',
  themes: ['support'],
  objects: {
    'person/right-to-work': {
      id: 'person/right-to-work',
      values: { public_wording: 'full right to work in the UK', valid_until: '2028-10-16' },
      meta: { default: { source: 'source/test', status: 'user_reported', usage: 'form_only' }, public_wording: { usage: 'usable' } },
      history: [],
    },
    'experience/helpdesk': {
      id: 'experience/helpdesk',
      values: { title: 'Volunteer laptop helper', summary: 'Set up donated laptops and showed people how to use them.' },
      meta: { default: { source: 'source/test', status: 'document_reported', usage: 'usable' } },
      history: [],
    },
  },
  changes: [],
}

const PROFILES = {
  schema: 'hax.profiles/1',
  profiles: [
    { id: 'support', name: 'IT support', kind: 'office', covers: ['IT Support', 'Service Desk Analyst'], lead_with: ['experience/helpdesk'], cv: [] },
    { id: 'software', name: 'Software', kind: 'office', covers: ['Junior Developer'], lead_with: ['experience/helpdesk'], cv: [] },
  ],
}

/** A person folder under a temp home, with a model that holds the paths the read cites. */
function person({ profiles = true } = {}) {
  const home = mkdtempSync(join(tmpdir(), 'hj-read-'))
  const previous = process.env.HAXJOBS_HOME
  process.env.HAXJOBS_HOME = home
  const made = initPerson('Ada Example', { home })
  writeFileSync(join(made.dir, 'model', 'build.json'), JSON.stringify(MODEL, null, 2))
  if (profiles) {
    mkdirSync(join(made.dir, 'campaign'), { recursive: true })
    writeFileSync(join(made.dir, 'campaign', 'profiles.json'), JSON.stringify(PROFILES, null, 2))
  }
  return {
    home,
    dir: made.dir,
    done: () => {
      if (previous === undefined) delete process.env.HAXJOBS_HOME
      else process.env.HAXJOBS_HOME = previous
      rmSync(home, { recursive: true, force: true })
    },
  }
}

const base = (over = {}) => ({
  schema: 'haxjobs.read/1',
  headline: 'Ada is ready for a first IT support role',
  situation: [{ text: 'Ada has full right to work in the UK.', cites: ['person/right-to-work.public_wording'] }],
  needs_now: [{ text: 'A first paid role on a service desk.', cites: [], inferred: true }],
  route: [{
    step: 1,
    aim: 'IT support or service desk in Manchester',
    why: 'The work asks for the kind of hands-on fixing the community centre already trusts her with.',
    evidence: ['person: experience/helpdesk'],
    until: 'first offer or 6 weeks',
  }],
  search: { profiles: ['support'], titles: ['IT Support', 'Service Desk Analyst'], places: ['Manchester'] },
  would_change: ['A software engineering offer would move the route on'],
  voices: { person: 'Ada wants a first role where she learns on real systems.', market: 'Support roles near Manchester ask for ticket experience.', route: 'Start on a service desk, then move to software.', raised: [] },
  ...over,
})

const opts = { by: 'agent', model: 'deepseek-flash' }
const git = (dir, args) => execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8' }).trim()
const commitCount = (dir) => Number(git(dir, ['rev-list', '--count', 'HEAD']))
const lastSubject = (dir) => git(dir, ['log', '--format=%s', '-1'])

test('025 read: set writes revision 1, the file shows it, and the folder commits it', () => {
  const p = person()
  try {
    const r = readSet(p.dir, base(), opts)
    assert.equal(r.revision, 1)
    assert.equal(r.written, r.read.written)
    assert.match(r.written, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/)
    assert.equal(r.changed[0], 'first read')
    assert.ok(existsSync(join(p.dir, 'read.json')))
    const shown = readShow(p.dir)
    assert.equal(shown.schema, 'haxjobs.read/1')
    assert.equal(shown.revision, 1)
    assert.equal(shown.headline, 'Ada is ready for a first IT support role')
    assert.equal(shown.agreed.by, null)
    assert.equal(lastSubject(p.dir), 'hj: read set r1')
  } finally {
    p.done()
  }
})

test('025 read: a cite that is not in the model is refused, and nothing is written', () => {
  const p = person()
  try {
    const bad = base({ situation: [{ text: 'A sentence with no ground.', cites: ['person/nothing'] }] })
    assert.throws(() => readSet(p.dir, bad, opts), /person\/nothing/)
    assert.equal(existsSync(join(p.dir, 'read.json')), false)
    // A form-only object cannot carry a sentence either: the public wording may.
    const privateCite = base({ situation: [{ text: 'Ada can work in the UK.', cites: ['person/right-to-work'] }] })
    assert.throws(() => readSet(p.dir, privateCite, opts), /form_only/)
  } finally {
    p.done()
  }
})

test('025 read: a correction is a new revision that keeps its words, and the next set names what changed', () => {
  const p = person()
  try {
    readSet(p.dir, base(), { ...opts, now: new Date('2026-12-09T09:00:00Z') })
    const agreed = readAgree(p.dir, { corrections: ['Go for IT support first, not analysis.'], model: 'deepseek-flash', now: new Date('2026-12-09T10:00:00Z') })
    assert.equal(agreed.revision, 2)
    assert.equal(agreed.read.agreed.by, 'person')
    assert.equal(agreed.read.agreed.at, '2026-12-09T10:00:00.000Z')
    assert.deepEqual(agreed.read.agreed.corrections, ['Go for IT support first, not analysis.'])
    assert.equal(lastSubject(p.dir), 'hj: read agree r2')
    assert.equal(agreed.read.headline, 'Ada is ready for a first IT support role')

    const corrected = base({ headline: 'Ada is going for IT support first', route: [{ ...base().route[0], aim: 'IT support or service desk, Manchester' }] })
    const r3 = readSet(p.dir, corrected, { ...opts, now: new Date('2026-12-09T11:00:00Z') })
    assert.equal(r3.revision, 3)
    assert.ok(r3.changed.includes('headline'), `changed: ${r3.changed.join(', ')}`)
    assert.ok(r3.changed.includes('route[0].aim'), `changed: ${r3.changed.join(', ')}`)
    assert.equal(r3.read.agreed.by, null, 'a new revision is not agreed until the person agrees it')
    assert.equal(lastSubject(p.dir), 'hj: read set r3')
    assert.equal(readShow(p.dir).headline, 'Ada is going for IT support first')
  } finally {
    p.done()
  }
})

test('025 read: the shape is checked; a bad schema, key, step, profile or empty headline is refused', () => {
  const p = person()
  try {
    assert.throws(() => readSet(p.dir, base({ schema: 'haxjobs.read/2' }), opts), /schema/)
    assert.throws(() => readSet(p.dir, base({ extra: true }), opts), /extra/)
    assert.throws(() => readSet(p.dir, base({ headline: '   ' }), opts), /headline/)
    assert.throws(() => readSet(p.dir, base({ route: [{ ...base().route[0], step: 2 }] }), opts), /route\[0\]\.step/)
    assert.throws(() => readSet(p.dir, base({ route: [] }), opts), /route/)
    assert.throws(() => readSet(p.dir, base({ situation: [{ text: 'x', cites: [] }] }), opts), /inferred/)
    assert.throws(() => readSet(p.dir, base({ search: { profiles: ['sales'], titles: [], places: [] } }), opts), /sales/)
    assert.equal(existsSync(join(p.dir, 'read.json')), false)
  } finally {
    p.done()
  }
})

test('025 read: a person with no profiles file may name no profiles, and naming one is refused', () => {
  const p = person({ profiles: false })
  try {
    assert.throws(() => readSet(p.dir, base(), opts), /profiles/)
    const r = readSet(p.dir, base({ search: { profiles: [], titles: ['IT Support'], places: ['Manchester'] } }), opts)
    assert.equal(r.revision, 1)
  } finally {
    p.done()
  }
})

test('025 read: no visa word, no year in prose, no em dash', () => {
  const p = person()
  try {
    assert.throws(() => readSet(p.dir, base({ situation: [{ text: 'Her visa runs to 2028.', cites: ['person/right-to-work.public_wording'] }] }), opts), /visa/)
    assert.throws(() => readSet(p.dir, base({ headline: 'Ada graduated in 2026 and is ready' }), opts), /year/)
    assert.throws(() => readSet(p.dir, base({ headline: 'Ada is ready — for support' }), opts), /em dash/)
    assert.equal(existsSync(join(p.dir, 'read.json')), false)
  } finally {
    p.done()
  }
})

test('025 read: a dry run writes nothing and commits nothing', () => {
  const p = person()
  try {
    const before = commitCount(p.dir)
    const r = readSet(p.dir, base(), { ...opts, dryRun: true })
    assert.equal(r.dry_run, true)
    assert.equal(r.revision, 1)
    assert.equal(r.read.revision, 1)
    assert.equal(existsSync(join(p.dir, 'read.json')), false)
    assert.equal(commitCount(p.dir), before)
    assert.throws(() => readAgree(p.dir, { corrections: ['x'] }), /no read/)
  } finally {
    p.done()
  }
})

test('025 read: the CLI shows, sets and agrees, and records the write in the work log', () => {
  const p = person()
  try {
    const file = join(p.home, 'candidate.json')
    writeFileSync(file, JSON.stringify(base(), null, 2))
    const env = { ...process.env, HAXJOBS_HOME: p.home }
    const set = execFileSync(process.execPath, [CLI, 'read', 'set', '--file', file, '--by', 'agent', '--model', 'deepseek-flash'], { cwd: p.dir, env, encoding: 'utf8' })
    assert.match(set, /revision 1/)
    const shown = JSON.parse(execFileSync(process.execPath, [CLI, 'read', 'show', '--json'], { cwd: p.dir, env, encoding: 'utf8' }))
    assert.equal(shown.read.headline, base().headline)
    const text = execFileSync(process.execPath, [CLI, 'read', 'show'], { cwd: p.dir, env, encoding: 'utf8' })
    assert.match(text, /Read r1/)
    assert.match(text, /Headline: Ada is ready for a first IT support role/)
    const agree = execFileSync(process.execPath, [CLI, 'read', 'agree', '--correction', 'Support first.', '--model', 'deepseek-flash'], { cwd: p.dir, env, encoding: 'utf8' })
    assert.match(agree, /revision 2/)
    assert.equal(readShow(p.dir).agreed.corrections[0], 'Support first.')
    const log = readFileSync(join(p.dir, 'worklog', `${new Date().toISOString().slice(0, 10)}.md`), 'utf8')
    assert.match(log, /tool write: read_set/)
    assert.match(log, /tool write: read_agree/)
  } finally {
    p.done()
  }
})

test('025 read: the MCP tools read_show, read_set and read_agree work over stdio', async () => {
  const p = person()
  const s = await start(p)
  try {
    const init = await s.send('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '0' } })
    assert.equal(init.result.serverInfo.name, 'haxjobs-mcp')
    const tools = await s.send('tools/list', {})
    const names = tools.result.tools.map((x) => x.name)
    for (const n of ['read_show', 'read_set', 'read_agree']) assert.ok(names.includes(n), n)
    const empty = body(await s.send('tools/call', { name: 'read_show', arguments: {} }))
    assert.equal(empty.read, null)
    const set = body(await s.send('tools/call', { name: 'read_set', arguments: { read: base(), by: 'agent', model: 'deepseek-flash' } }))
    assert.equal(set.revision, 1)
    const shown = body(await s.send('tools/call', { name: 'read_show', arguments: {} }))
    assert.equal(shown.read.revision, 1)
    const agreed = body(await s.send('tools/call', { name: 'read_agree', arguments: { corrections: ['Support first.'], model: 'deepseek-flash' } }))
    assert.equal(agreed.revision, 2)
    assert.deepEqual(agreed.read.agreed.corrections, ['Support first.'])
    const bad = await s.send('tools/call', { name: 'read_set', arguments: { read: base({ situation: [{ text: 'x', cites: ['person/nothing'] }] }), by: 'agent', model: 'deepseek-flash' } })
    assert.equal(bad.result.isError, true)
    assert.match(bad.result.content[0].text, /person\/nothing/)
  } finally {
    s.stop()
    p.done()
  }
})

/** The MCP server on stdio, started inside the person folder. */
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

test('025 review: needs_now names its ground too, and may cite a numbered rule in the person\'s pack', () => {
  const p = person()
  try {
    writeFileSync(join(p.dir, 'rules.md'), '# Ada\n\n## Standing owner decisions\n\n1. **Pay is delegated** (owner).\n2. **Shifts: early or overnight** (owner).\n')
    // A need with nothing under it and not marked inferred is refused: the claim rules hold in every part of the read.
    const bare = base({ needs_now: [{ text: 'Her interview window is weekday afternoons.', cites: [] }] })
    assert.throws(() => readSet(p.dir, bare, opts), /needs_now\[0\]\.cites is empty/)
    // A need resting on the pack cites the rule's number; one that does not exist is refused.
    const fromRules = base({ needs_now: [{ text: 'Look for an early or overnight shift.', cites: ['rules/2'] }] })
    assert.equal(readSet(p.dir, fromRules, opts).revision, 1)
    const noRule = base({ needs_now: [{ text: 'Something the pack never said.', cites: ['rules/9'] }] })
    assert.throws(() => readSet(p.dir, noRule, opts), /rules\/9/)
    // A plain recommendation is marked inferred and passes.
    const advice = base({ needs_now: [{ text: 'Apply to ten support roles this week.', cites: [], inferred: true }] })
    assert.equal(readSet(p.dir, advice, opts).revision, 2)
  } finally {
    p.done()
  }
})


// Plan 025 slice 3: the three voices (the person, the market, the route) become one read, a disagreement keeps both
// views, and a voice that fails is named rather than hanging the run. Review focus 2 and 5. Written before the code.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import { mergeVoices } from '../lib/read.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const CLI = join(ROOT, 'hj', 'bin', 'hj.mjs')

const person = (over = {}) => ({
  role: 'person',
  ok: true,
  headline: 'Sam is ready for a first IT support role',
  situation: [{ text: 'Sam has full right to work in the UK.', cites: ['person/right-to-work.public_wording'] }],
  needs_now: [{ text: 'A paid first role where he learns on real systems.', cites: [], inferred: true }],
  would_change: ['A software engineering offer would move the route on'],
  summary: 'Sam wants a first role on real systems and will take a stepping stone.',
  raised: ['The community centre laptop work is evidence nobody named.'],
  ...over,
})
const market = (over = {}) => ({
  role: 'market',
  ok: true,
  evidence: ['Support roles in Manchester ask for ticket and Windows experience.', 'Service desk pay starts below the engineering bands.', 'Data support roles ask for SQL, which the coursework covers.'],
  would_change: ['A support role asking for two years on a service desk would change the route'],
  summary: 'Engineering roles ask for production experience Sam has not had; support roles are reachable now.',
  raised: ['The person\'s projects are more production-like than the market expects.'],
  ...over,
})
const route = (over = {}) => ({
  role: 'route',
  ok: true,
  route: [
    { aim: 'IT support or service desk in Manchester', why: 'It is reachable now and teaches the systems work engineering asks for.', evidence: ['market: support roles in Manchester ask for ticket and Windows experience'], until: 'first offer or 6 weeks' },
    { aim: 'Software engineering, after the first role', why: 'The market says engineering is out of reach today, so it stays the goal as a later step, not the first.', evidence: ['market: engineering roles ask for production experience'], until: 'after 12 months' },
  ],
  search: { profiles: ['support'], titles: ['IT Support', 'Service Desk Analyst'], places: ['Manchester'] },
  would_change: ['A junior engineering role that interviews on projects would move engineering up'],
  summary: 'Support first, engineering as the later step.',
  raised: ['A qualification in Microsoft administration would shorten the first step.'],
  ...over,
})

test('025 voices: three drafts become one read, with each voice kept and the route numbered', () => {
  const { read, raised, missing } = mergeVoices({ person: person(), market: market(), route: route() })
  assert.equal(read.headline, 'Sam is ready for a first IT support role')
  assert.equal(read.situation[0].cites[0], 'person/right-to-work.public_wording')
  assert.equal(read.route.length, 2)
  assert.deepEqual(read.route.map((s) => s.step), [1, 2])
  assert.equal(read.search.profiles[0], 'support')
  assert.equal(read.voices.person, person().summary)
  assert.equal(read.voices.market, market().summary)
  assert.equal(read.voices.route, route().summary)
  assert.deepEqual(missing, [])
  assert.deepEqual(raised, [
    'person: The community centre laptop work is evidence nobody named.',
    'market: The person\'s projects are more production-like than the market expects.',
    'route: A qualification in Microsoft administration would shorten the first step.',
  ])
  assert.deepEqual(read.voices.raised, raised)
  assert.equal(read.agreed.by, null)
})

test('025 voices: a disagreement keeps both views and the goal as a later step with its reason', () => {
  const { read } = mergeVoices({ person: person(), market: market(), route: route() })
  assert.match(read.voices.person, /first role/)
  assert.match(read.voices.market, /Engineering roles ask for production experience/)
  assert.match(read.route[1].aim, /Software engineering/)
  assert.match(read.route[1].why, /out of reach/)
  assert.match(read.route[1].why, /later step/)
  assert.equal(read.route[0].aim, 'IT support or service desk in Manchester')
})

test('025 voices: a market voice that fails is named, and the read is written from the others', () => {
  const { read, missing } = mergeVoices({ person: person(), market: { ok: false, error: 'timed out after 8 minutes' }, route: route() })
  assert.deepEqual(missing, ['market'])
  assert.deepEqual(read.voices.missing, ['market'])
  assert.equal(read.voices.market, null)
  assert.equal(read.route.length, 2)
  assert.equal(read.voices.person, person().summary)
  assert.equal(read.voices.route, route().summary)
})

test('025 voices: a route step with no evidence takes the market\'s, marked as such', () => {
  const r = route()
  r.route = [{ ...r.route[0], evidence: [] }]
  const { read } = mergeVoices({ person: person(), market: market(), route: r })
  assert.equal(read.route[0].evidence.length, 3)
  assert.ok(read.route[0].evidence.every((e) => e.startsWith('market: ')))
})

test('025 voices: a voice left out is missing too', () => {
  const { read, missing } = mergeVoices({ person: person(), route: route() })
  assert.deepEqual(missing, ['market'])
  assert.equal(read.voices.market, null)
  assert.equal(read.voices.person, person().summary)
})

test('025 voices: the understand skill is under 6,000 characters and names the team and the write', () => {
  const text = readFileSync(join(ROOT, '.agents', 'skills', 'understand', 'SKILL.md'), 'utf8')
  assert.ok(text.length < 6000, `the skill is ${text.length} characters`)
  for (const want of ['person-voice', 'market-voice', 'route-voice', 'subagent', 'send_message', 'wait_agent', 'hj read merge', 'hj read set', 'hj read agree', 'deepseek-flash']) {
    assert.match(text, new RegExp(want.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), want)
  }
  assert.equal(readFileSync(join(ROOT, '.claude', 'skills', 'understand', 'SKILL.md'), 'utf8'), text, 'the Claude copy is in step')
})

test('025 voices: hj read merge prints the merged read and writes nothing', () => {
  const dir = mkdtempSync(join(tmpdir(), 'hj-read-merge-'))
  try {
    const file = join(dir, 'drafts.json')
    writeFileSync(file, JSON.stringify({ person: person(), market: market(), route: route() }, null, 2))
    const out = execFileSync(process.execPath, [CLI, 'read', 'merge', '--file', file], { cwd: ROOT, encoding: 'utf8' })
    assert.match(out, /Sam is ready for a first IT support role/)
    assert.match(out, /1\. IT support or service desk in Manchester/)
    assert.match(out, /2\. Software engineering/)
    assert.match(out, /nothing written/)
    assert.equal(readFileSync(file, 'utf8').includes('drafts'), false)
    const json = JSON.parse(execFileSync(process.execPath, [CLI, 'read', 'merge', '--file', file, '--json'], { cwd: ROOT, encoding: 'utf8' }))
    assert.equal(json.read.route.length, 2)
    assert.deepEqual(json.missing, [])
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

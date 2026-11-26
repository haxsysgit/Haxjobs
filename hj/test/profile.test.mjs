// Plan 013.5 A1: employment profiles as the person's data, checked by code. Written before the code.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { writePerson, TEST_MODEL } from './helpers.mjs'
import { findRoot } from '../lib/root.mjs'
import { KINDS, loadProfiles, checkProfiles, fromTrack, profileList, showProfile } from '../lib/profile.mjs'

const REAL = findRoot(join(import.meta.dirname, '..', '..'))
const HJ = join(import.meta.dirname, '..', 'bin', 'hj.mjs')
const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })

const obj = (id, title, extra = {}) => ({ id, values: { title, ...extra }, meta: { default: { source: 'source/x', status: 'user_reported', usage: 'usable' } }, history: [] })

/** A small campaign with two profiles, one of each kind, and the model and CVs they name. */
function campaign(profiles) {
  const root = mkdtempSync(join(tmpdir(), 'hj-profile-'))
  made.push(root)
  writePerson(root)
  const objects = {
    'experience/office-work': obj('experience/office-work', 'Developer'),
    'experience/cleaning': obj('experience/cleaning', 'Cleaner'),
    'experience/old': { ...obj('experience/old', 'Old job'), meta: { default: { source: 'source/x', status: 'user_reported', usage: 'history_only' } } },
  }
  writeFileSync(join(root, TEST_MODEL), JSON.stringify({ schema: 'hax.model/2', revision: 18, themes: [], objects, changes: [] }))
  mkdirSync(join(root, 'campaign', 'cv'), { recursive: true })
  writeFileSync(join(root, 'campaign', 'cv', 'office.md'), '# CV\n')
  writeFileSync(join(root, 'campaign', 'cv', 'hands.md'), '# CV\n')
  writeFileSync(join(root, 'campaign', 'profiles.json'), JSON.stringify(profiles ?? good(), null, 1))
  return root
}

const good = () => ({
  schema: 'hax.profiles/1',
  gates: { hands_on: { min_hours_per_week: 20, min_hourly_rate_gbp: 14, zero_hour_contract: 'refuse', licence: 'name_missing', why: 'person rules 16' } },
  profiles: [
    { id: 'builder', name: 'Building things', kind: 'office', covers: ['Developer'], themes: ['backend'], lead_with: ['experience/office-work'], cv: ['office.md'], from_tracks: ['t_dev'] },
    { id: 'cleaning', name: 'Cleaning', kind: 'hands_on', covers: ['Cleaner'], themes: [], lead_with: ['experience/cleaning'], cv: ['hands.md'], from_tracks: ['t_hands'] },
  ],
})

test('A1: the two kinds, and what each sets in motion', () => {
  assert.deepEqual(Object.keys(KINDS).sort(), ['hands_on', 'office'])
  assert.equal(KINDS.office.outreach, true)
  assert.equal(KINDS.office.follow_ups, true)
  assert.equal(KINDS.office.hiring_manager, true)
  assert.equal(KINDS.office.gates, false)
  assert.equal(KINDS.hands_on.outreach, false)
  assert.equal(KINDS.hands_on.follow_ups, false)
  assert.equal(KINDS.hands_on.hiring_manager, false)
  assert.equal(KINDS.hands_on.gates, true)
})

test('A1: a good profiles file loads, from the default path when the manifest names none', () => {
  const root = campaign()
  const p = loadProfiles(root)
  assert.deepEqual(p.profiles.map((x) => x.id), ['builder', 'cleaning'])
  assert.equal(p.gates.hands_on.min_hours_per_week, 20)
})

test('A1: the check names every problem it finds', () => {
  const root = campaign()
  const bad = good()
  bad.profiles.push({ ...bad.profiles[0] })                                        // duplicate id
  bad.profiles[1] = { ...bad.profiles[1], kind: 'manual' }                         // unknown kind
  bad.profiles.push({ id: 'ghost', name: 'Ghost', kind: 'office', covers: ['x'], themes: [], lead_with: ['experience/nowhere', 'experience/old'], cv: ['missing.md'], from_tracks: [] })
  const problems = checkProfiles(root, bad)
  const all = problems.join('\n')
  assert.match(all, /builder.*more than once/)
  assert.match(all, /cleaning.*kind "manual"/)
  assert.match(all, /experience\/nowhere is not in the model/)
  assert.match(all, /experience\/old.*history_only/)
  assert.match(all, /missing\.md/)
  assert.throws(() => { writeFileSync(join(root, 'campaign', 'profiles.json'), JSON.stringify(bad)); loadProfiles(root) }, /profiles\.json/)
})

test('A1: a hands-on profile needs the hands-on gates, and an old track maps to one kind only', () => {
  const root = campaign()
  const noGates = good(); delete noGates.gates
  assert.match(checkProfiles(root, noGates).join('\n'), /gates\.hands_on/)
  const mixed = good(); mixed.profiles[1].from_tracks = ['t_dev']
  assert.match(checkProfiles(root, mixed).join('\n'), /t_dev.*office and hands_on/)
  const short = good(); short.gates.hands_on.min_hours_per_week = 'twenty'
  assert.match(checkProfiles(root, short).join('\n'), /min_hours_per_week/)
})

test('A1: an old track reads as its profiles', () => {
  const p = loadProfiles(campaign())
  assert.deepEqual(fromTrack(p, 't_dev'), ['builder'])
  assert.deepEqual(fromTrack(p, 't_nothing'), [])
  assert.deepEqual(fromTrack(p, null), [])
})

test('A1: list and show say the kind, the steps and the gates', () => {
  const root = campaign()
  const l = profileList(root)
  assert.deepEqual(l.map((x) => [x.id, x.kind]), [['builder', 'office'], ['cleaning', 'hands_on']])
  const s = showProfile(root, 'cleaning')
  assert.equal(s.steps.outreach, false)
  assert.equal(s.gates.min_hourly_rate_gbp, 14)
  assert.deepEqual(s.lead_with.map((x) => [x.path, x.title]), [['experience/cleaning', 'Cleaner']])
  assert.equal(showProfile(root, 'builder').gates, null)
  assert.throws(() => showProfile(root, 'nope'), /no profile "nope".*builder, cleaning/)
})

test("A1: the campaign's own profiles pass, and every old track has a home", () => {
  const p = loadProfiles(REAL)
  const kinds = p.profiles.reduce((a, x) => ({ ...a, [x.kind]: (a[x.kind] ?? 0) + 1 }), {})
  assert.deepEqual(kinds, { office: 4, hands_on: 4 })
  const tracks = JSON.parse(readFileSync(join(REAL, 'campaign', 'positioning', 'tracks.json'), 'utf8')).tracks.map((t) => t.id)
  for (const t of tracks) assert.ok(fromTrack(p, t).length > 0, `${t} has no profile`)
  for (const t of tracks.filter((x) => x !== 't_operations')) assert.equal(fromTrack(p, t).length, 1, `${t} maps to one office profile`)
  assert.equal(fromTrack(p, 't_operations').length, 4)
})

test('A1: hj profile list and show on the command line', () => {
  const root = campaign()
  const env = { ...process.env, HJ_ROOT: root }
  const list = execFileSync('node', [HJ, 'profile', 'list'], { env, encoding: 'utf8' })
  assert.match(list, /builder\s+office\s+Building things/)
  assert.match(list, /cleaning\s+hands-on\s+Cleaning/)
  const show = execFileSync('node', [HJ, 'profile', 'show', 'cleaning'], { env, encoding: 'utf8' })
  assert.match(show, /no outreach, no follow-ups/)
  assert.match(show, /20 hours a week or more/)
  assert.match(show, /above £14\.00 an hour/)
  const json = JSON.parse(execFileSync('node', [HJ, 'profile', 'list', '--json'], { env, encoding: 'utf8' }))
  assert.equal(json.length, 2)
})

// ---- A2: routing a posting to its profile, by the posting's own words. Written before the code.
import { route, asRouteText } from '../lib/profile.mjs'

const AI_LOADED_SWE = `Software Engineer. You will build agentic workflows on top of LLMs: retrieval-augmented generation, tool use and
evals. Our agents run in production for customers. Python and TypeScript, with OpenAI and Anthropic models; you will
own prompt engineering, the evaluation harness and the LLM gateway. Experience with RAG and vector databases helps.`
const PLAIN_SWE = `Software Engineer. Build and run our backend services in Python and Go, REST APIs, PostgreSQL, Kubernetes and CI/CD.
You will write unit tests, review code and work on microservices for our payments platform. We use some machine
learning in fraud detection, run by another team.`

test('A2: the title decides when the text says little, and the text decides when it says a lot', () => {
  const p = loadProfiles(REAL)
  assert.equal(route(p, { title: 'School Cleaner', text: '' }).pick, 'cleaning')
  assert.equal(route(p, { title: 'Kitchen Porter', text: 'Washing up and food preparation in a busy kitchen.' }).pick, 'kitchen')
  assert.equal(route(p, { title: 'Technical Business Analyst', text: '' }).pick, 'analysis')
  assert.equal(route(p, { title: '1st Line Service Desk Analyst', text: 'Logging tickets and troubleshooting.' }).pick, 'support')
  assert.equal(route(p, { title: 'Software Engineer', text: PLAIN_SWE }).pick, 'software')
  assert.equal(route(p, { title: 'Software Engineer', text: AI_LOADED_SWE }).pick, 'ai-agents', 'an AI-loaded software posting routes to ai-agents (owner, 2026-11-26)')
})

test('A2: the ranking says which words matched, and flags a close call', () => {
  const r = route(loadProfiles(REAL), { title: 'Software Engineer', text: AI_LOADED_SWE })
  assert.equal(r.ranked[0].id, 'ai-agents')
  assert.ok(r.ranked[0].text_hits.some((h) => h.word === 'llm' && h.count >= 2), JSON.stringify(r.ranked[0].text_hits))
  assert.ok(r.ranked.find((x) => x.id === 'software').title_hits.includes('software engineer'))
  assert.equal(typeof r.close, 'boolean')
  const tie = route(loadProfiles(REAL), { title: 'Data Analyst, AI Evaluation', text: 'SQL reporting on our LLM evals and agent prompts.' })
  assert.equal(tie.close, true, 'two profiles near each other: fit reads and decides')
  assert.match(asRouteText(r), /ai-agents.*office/)
})

test('A2: a title the person ruled out routes nowhere, with the reason', () => {
  const p = loadProfiles(REAL)
  for (const t of ['Customer Success Manager', 'Account Executive', 'Sales Development Representative', 'Pharmacist']) {
    const r = route(p, { title: t, text: '' })
    assert.equal(r.pick, null, t)
    assert.match(r.out.why, /person rules 1[45]/, t)
  }
})

test('A2: nothing to go on is no pick, not a guess', () => {
  const r = route(loadProfiles(REAL), { title: 'Office Services Operator', text: '' })
  assert.equal(r.pick, null)
  assert.equal(r.out, null)
})

test('A2: the check refuses signals that are not lists of words', () => {
  const root = campaign()
  const bad = good(); bad.profiles[0].signals = 'llm'; bad.profiles[1].strong_signals = [3]
  const all = checkProfiles(root, bad).join('\n')
  assert.match(all, /builder: signals/)
  assert.match(all, /cleaning: strong_signals/)
  const out = good(); out.out_of_scope = [{ covers: [] }]
  assert.match(checkProfiles(root, out).join('\n'), /out_of_scope/)
})

test('A2: hj profile route on the command line, from a posting file', () => {
  const root = mkdtempSync(join(tmpdir(), 'hj-route-'))
  made.push(root)
  const f = join(root, 'posting.md')
  writeFileSync(f, AI_LOADED_SWE)
  const out = execFileSync('node', [HJ, 'profile', 'route', '--title', 'Software Engineer', '--file', f], { env: { ...process.env, HJ_ROOT: REAL }, encoding: 'utf8' })
  assert.match(out, /^pick: ai-agents/m)
  const app = execFileSync('node', [HJ, 'profile', 'route', '--title', 'Customer Success Manager', '--json'], { env: { ...process.env, HJ_ROOT: REAL }, encoding: 'utf8' })
  assert.equal(JSON.parse(app).pick, null)
})

test('A2: on the saved postings fit already scored, the route agrees with fit on the kind every time and on the profile most times', () => {
  const p = loadProfiles(REAL)
  const lines = readFileSync(join(REAL, 'campaign', 'timeline.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l)).filter((e) => e.event === 'role/scored' && e.track)
  const last = new Map(lines.map((e) => [e.app_id, e]))
  let n = 0, same = 0, sameKind = 0, kindOf = new Map(p.profiles.map((x) => [x.id, x.kind]))
  const misses = []
  for (const [app, e] of last) {
    const file = join(REAL, 'campaign', 'applications', app, 'posting.md')
    let text
    try { text = readFileSync(file, 'utf8') } catch { continue }
    const r = route(p, { title: e.role, text })
    const want = fromTrack(p, e.track)
    n++
    if (r.pick && want.includes(r.pick)) same++
    else misses.push(`${e.role} (${e.track}) -> ${r.pick}`)
    if (r.pick && kindOf.get(r.pick) === kindOf.get(want[0])) sameKind++
  }
  assert.ok(n >= 70, `${n} postings`)
  assert.ok(sameKind / n >= 0.95, `kind agrees on ${sameKind} of ${n}`)
  assert.ok(same / n >= 0.75, `profile agrees on ${same} of ${n}; misses:\n${misses.join('\n')}`)
})

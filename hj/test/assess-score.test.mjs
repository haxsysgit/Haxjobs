// Plan 015 slice 9: the score, every part of both formulas. Written before the code.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { writePerson, TEST_MODEL } from './helpers.mjs'
import { writeRecord } from '../lib/assess/records.mjs'
import { saveFacts } from '../lib/assess/facts.mjs'
import { scoreOf, saveScore } from '../lib/assess/score.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const FIX = join(HERE, 'fixtures', 'assess')
const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })

const assess = {
  version: 1, thresholds: { apply: 60, maybe: 45 },
  pay: { target_min: 50000, acceptable_min: 45000, target_max: 60000, too_good_hourly: 40 },
  target_titles: ['AI Engineer', 'Data Analyst'], title_words_ignored: ['ai', 'engineer'], review_from: 70, why: 'test',
}

function campaign() {
  const root = mkdtempSync(join(tmpdir(), 'hj-assess-score-'))
  made.push(root)
  writePerson(root)
  const obj = (id, values) => ({ id, values, meta: { default: { source: 'source/x', status: 'user_reported', usage: 'usable' } }, history: [] })
  const objects = {
    'experience/acme': obj('experience/acme', { title: 'Engineer', employer: 'Acme' }),
    'preference/shifts': obj('preference/shifts', { preferred: [['22:00', '05:00'], ['06:00', '15:00']], late: [['14:00', '22:00']], held: [{ what: 'current', shift: ['14:00', '22:00'], pattern: 'four on two off' }] }),
    'preference/location': obj('preference/location', { places: ['London'] }),
  }
  writeFileSync(join(root, TEST_MODEL), JSON.stringify({ schema: 'hax.model/3', revision: 18, themes: [], objects, changes: [] }))
  mkdirSync(join(root, 'campaign', 'cv'), { recursive: true })
  writeFileSync(join(root, 'campaign', 'cv', 'office.md'), '# CV\n')
  writeFileSync(join(root, 'campaign', 'profiles.json'), JSON.stringify({
    schema: 'hax.profiles/1', gates: { hands_on: { min_hours_per_week: 20, min_hourly_rate_gbp: 13.5, zero_hour_contract: 'refuse', licence: 'skip', why: 'test' } }, out_of_scope: [],
    profiles: [
      { id: 'llm-applications', name: 'AI', kind: 'office', covers: ['AI Engineer'], themes: [], lead_with: ['experience/acme'], cv: ['office.md'] },
      { id: 'software', name: 'Software', kind: 'office', covers: ['Software Engineer'], themes: [], lead_with: ['experience/acme'], cv: ['office.md'] },
      { id: 'hands', name: 'Hands', kind: 'hands_on', covers: ['Cleaner'], themes: [], lead_with: ['experience/acme'], cv: ['office.md'] },
    ],
    assess,
  }, null, 1))
  return root
}

const base = () => ({
  employer: { name: 'Acme' }, title: 'AI Engineer', duties: [], requirements: [],
  entry_bar: { quote: null, value: 'none', lexicon: 'none' },
  pay: { quote: null, min: null, max: null, unit: null }, hours: { quote: null, per_week: null },
  schedule: { quote: null, shifts: [], rota: false }, contract: { quote: null, value: 'permanent' },
  workplace: { quote: null, value: 'on-site', site: 'office' }, place: { quote: null, city: 'London' },
  travel_away: { quote: null, value: 'none' }, process: { quote: null, unpaid_task_hours: null },
  reviews: { quote: null, count_quote: null, rating: null, count: null }, needs_second: [], unused_signals: [],
})
const pass = { verdict: 'pass', class_hint: null, rules: [], failed: [], flags: [] }

let n = 0
function score(root, { facts = {}, legitimacy = pass, cls = 'career', gates = {}, evidence = {} } = {}) {
  const id = '2026-12-11-score-' + (++n)
  mkdirSync(join(root, 'campaign', 'applications', id, 'assess'), { recursive: true })
  writeFileSync(join(root, 'campaign', 'applications', id, 'posting.md'), '# Posting\n\nSource: https://example.com/' + n + '\n\n---\n\nBuild.\n')
  writeRecord(root, id, 'facts', { ...base(), ...facts }, { by: 'agent', model: 'deepseek-flash', ts: '2026-12-11T18:00:00Z' })
  writeRecord(root, id, 'legitimacy', legitimacy, { by: 'agent', model: 'deepseek-flash', ts: '2026-12-11T18:00:10Z' })
  writeRecord(root, id, 'class', { class: cls }, { by: 'agent', model: 'deepseek-flash', ts: '2026-12-11T18:00:20Z' })
  writeRecord(root, id, 'gates', { verdict: 'pass', gates: [], open_questions: [], stopped_at: null, form: 'not read', ...gates }, { by: 'agent', model: 'deepseek-flash', ts: '2026-12-11T18:00:30Z' })
  writeRecord(root, id, 'evidence', { profile: cls === 'operator' || cls === 'hands-on' ? 'hands' : 'llm-applications', requirements: [], duties: [], ...evidence }, { by: 'agent', model: 'deepseek-flash', ts: '2026-12-11T18:00:40Z' })
  return scoreOf(root, id)
}

test('slice 9: career E, S, P and Q take every step', () => {
  const root = campaign()
  const req = (a, state) => ({ text: a, floor: false, state })
  assert.equal(score(root, { evidence: { requirements: [req('a', 'met'), req('b', 'partial')] } }).parts.E.points, 26)
  assert.equal(score(root, { evidence: { requirements: [req('a', 'met')] } }).parts.E.points, 35)
  assert.equal(score(root, { evidence: { requirements: [] } }).parts.E.points, 10)
  assert.equal(score(root, { facts: { title: 'AI Engineer' } }).parts.S.points, 25)
  assert.equal(score(root, { facts: { title: 'Software Engineer' } }).parts.S.points, 15)
  assert.equal(score(root, { facts: { title: 'Data Specialist' } }).parts.S.points, 8)
  assert.equal(score(root, { facts: { title: 'Chef' } }).parts.S.points, 0)
  assert.equal(score(root, { facts: { pay: { quote: '£50,000 a year', min: 50000, max: 50000, unit: 'year' } } }).parts.P.points, 15)
  assert.equal(score(root, { facts: { pay: { quote: '£45,000 a year', min: 45000, max: 45000, unit: 'year' } } }).parts.P.points, 10)
  assert.equal(score(root, { facts: { pay: { quote: '£40,000 a year', min: 40000, max: 40000, unit: 'year' } } }).parts.P.points, 5)
  assert.equal(score(root, { facts: { pay: { quote: null, min: null, max: null, unit: null } } }).parts.P.points, 0)
  const q = (rules, rating, count) => score(root, { legitimacy: { ...pass, rules }, facts: { reviews: { rating, count } } }).parts.Q.points
  assert.equal(q([{ id: 'employer_unconfirmed', result: 'pass' }], 4, 20), 10)
  assert.equal(q([{ id: 'employer_unconfirmed', result: 'pass' }], 3.5, 20), 5)
  assert.equal(q([{ id: 'employer_unconfirmed', result: 'pass' }], null, null), 5)
  assert.equal(q([{ id: 'employer_unconfirmed', result: 'flag' }], 4, 20), 2)
})

test('slice 9: career K is minus 5 each and never below minus 15', () => {
  const root = campaign()
  assert.equal(score(root, { facts: { travel_away: { value: 'open' } } }).parts.K.points, -5)
  assert.equal(score(root, { facts: { contract: { value: 'fixed-term' } } }).parts.K.points, -5)
  assert.equal(score(root, { gates: { seniority: { result: 'fail' } } }).parts.K.points, -5)
  const k = score(root, { facts: { travel_away: { value: 'required' }, contract: { value: 'fixed-term' }, schedule: { shifts: [['14:00', '22:00']] } }, gates: { seniority: { result: 'fail' } } }).parts.K
  assert.equal(k.points, -15)
  assert.equal(k.items.length, 4)
})

test('slice 9: stopgap R, T, H, W and K take every step', () => {
  const root = campaign()
  const g = (hourly, line) => ({ stopgap: { profile: 'hands', hourly, line }, gates: [{ gate: 'rate', result: 'pass' }] })
  assert.equal(score(root, { cls: 'operator', gates: g(15, 13.5) }).parts.R.points, 18)
  assert.equal(score(root, { cls: 'operator', gates: g(20, 13.5) }).parts.R.points, 30)
  assert.equal(score(root, { cls: 'operator', gates: { stopgap: { hourly: null, line: null }, gates: [{ gate: 'rate', result: 'unknown' }] } }).parts.R.points, 0)
  assert.equal(score(root, { cls: 'operator', facts: { workplace: { site: 'office' } } }).parts.T.points, 20)
  assert.equal(score(root, { cls: 'operator', facts: { workplace: { site: 'public' } } }).parts.T.points, 12)
  assert.equal(score(root, { cls: 'operator', facts: { workplace: { site: 'industrial' } } }).parts.T.points, 5)
  const h = (shifts) => score(root, { cls: 'operator', facts: { schedule: { shifts } } }).parts.H.points
  assert.equal(h([['06:00', '14:00']]), 25)
  assert.equal(h([['09:00', '17:00']]), 15)
  assert.equal(h([['06:30', '14:30'], ['14:30', '22:30']]), 10)
  assert.equal(h([['14:00', '22:00']]), 0)
  assert.equal(h([]), 8)
  const w = (hours) => score(root, { cls: 'operator', facts: { hours: { per_week: hours } } }).parts.W.points
  assert.equal(w(40), 10)
  assert.equal(w(32), 7)
  assert.equal(w(25), 4)
  assert.equal(w(null), 4)
  const k = score(root, { cls: 'operator', facts: { hours: { per_week: 30 }, schedule: { shifts: [['14:00', '22:00']] } } }).parts.K
  assert.equal(k.points, -5)
  assert.equal(k.items[0].id, 'held')
})

test('slice 9: Example AI scores 23 SKIP with the paid-hours question', async () => {
  const root = campaign()
  const id = '2026-12-09-example-job-29'
  const dir = join(root, 'campaign', 'applications', id)
  mkdirSync(join(dir, 'assess', 'sources'), { recursive: true })
  const fdir = join(FIX, id)
  writeFileSync(join(dir, 'posting.md'), readFileSync(join(fdir, 'posting.md'), 'utf8'))
  writeFileSync(join(dir, 'assess', 'form.md'), readFileSync(join(fdir, 'assess', 'form.md'), 'utf8'))
  writeFileSync(join(dir, 'assess', 'sources', '1-glassdoor-pay.md'), readFileSync(join(fdir, 'assess', 'sources', '1-glassdoor-pay.md'), 'utf8'))
  await saveFacts(root, id, JSON.parse(readFileSync(join(fdir, 'facts.input.json'), 'utf8')), { model: 'deepseek-flash', now: new Date('2026-12-11T12:00:00Z'), fetchImpl: async () => ({ ok: false, status: 404, json: async () => ({}), text: async () => '' }) })
  const legitimacy = { verdict: 'flag', class_hint: null, rules: [{ id: 'employer_unconfirmed', result: 'flag', evidence: 'the Companies House match is unconfirmed' }], failed: [], flags: ['employer_unconfirmed'] }
  writeRecord(root, id, 'legitimacy', legitimacy, { by: 'agent', model: 'deepseek-flash', ts: '2026-12-11T18:01:00Z' })
  writeRecord(root, id, 'class', { class: 'operator' }, { by: 'agent', model: 'deepseek-flash', ts: '2026-12-11T18:02:00Z' })
  writeRecord(root, id, 'gates', { verdict: 'unknown', gates: [{ gate: 'rate', result: 'unknown', detail: '£26,000 a year, but with no hours a week there is no hourly rate' }, { gate: 'hours', result: 'unknown' }], open_questions: ['how many paid hours a week?'], stopped_at: null, form: 'read', stopgap: { profile: 'operator', hourly: null, line: null } }, { by: 'agent', model: 'deepseek-flash', ts: '2026-12-11T18:03:00Z' })
  writeRecord(root, id, 'evidence', { profile: 'operator', requirements: [], duties: [] }, { by: 'agent', model: 'deepseek-flash', ts: '2026-12-11T18:04:00Z' })
  const r = saveScore(root, id, { model: 'deepseek-flash' })
  assert.equal(r.data.score, 23)
  assert.equal(r.data.verdict, 'SKIP')
  assert.equal(r.data.class, 'operator')
  assert.deepEqual(Object.fromEntries(Object.entries(r.data.parts).map(([k, v]) => [k, v.points])), { R: 0, T: 12, H: 10, W: 4, Q: 2, K: -5 })
  assert.ok(r.data.open_questions.includes('how many paid hours a week?'), r.data.open_questions.join('; '))
})

test('033 owner day: a gate-passing role just under the line with open questions is a MAYBE, not a SKIP', () => {
  const root = campaign()
  const g = { stopgap: { profile: 'hands', hourly: 13.6, line: 13.5 }, gates: [{ gate: 'rate', result: 'pass' }] }
  const r = score(root, { cls: 'hands-on', gates: g, facts: { schedule: { shifts: [['14:00', '22:00']] } } })
  assert.ok(r.open_questions.length, 'the paid hours are an open question')
  assert.ok(r.score < 45 && r.score >= 35, `score ${r.score} sits just under the MAYBE line`)
  assert.equal(r.verdict, 'MAYBE')
  const far = score(root, { cls: 'hands-on', gates: { stopgap: { profile: 'hands', hourly: null, line: null }, gates: [{ gate: 'rate', result: 'unknown' }] } })
  assert.ok(far.score < 35)
  assert.equal(far.verdict, 'SKIP', 'far below the line it stays a SKIP')
})

test('033 owner day: the advert\'s labelled employment type is the contract when the facts leave it out', async () => {
  const { labelledContract } = await import('../lib/assess/gates.mjs')
  assert.equal(labelledContract('Title: Cleaner\nEmployment type: Fixed Term Contract\nPay: £15.89'), 'Fixed Term Contract')
  assert.equal(labelledContract('Contract type: Zero hours'), 'Zero hours')
  assert.equal(labelledContract('Employment type: N/A'), null)
  assert.equal(labelledContract('We offer a permanent contract.'), null)
})

test('033 owner day: a full-time post with no hours number is read as 30 hours a week; part time is not', async () => {
  const { fullTimeWords, FULL_TIME_HOURS } = await import('../lib/assess/gates.mjs')
  assert.equal(FULL_TIME_HOURS, 30)
  assert.equal(fullTimeWords('This full-time, permanent position will be based across London'), true)
  assert.equal(fullTimeWords('Full time or part time hours available'), false)
  assert.equal(fullTimeWords('Evening shifts'), false)
})

test('048: hands-on work is scored on experience for someone whose career it is, and on pay for someone passing through', () => {
  const met = { requirements: [{ text: 'Has cooked', state: 'met' }, { text: 'Food hygiene', state: 'met' }] }
  const job = { cls: 'hands-on', facts: { title: 'Cleaner', pay: { quote: null, min: 13, max: 13, unit: 'hour' }, hours: { quote: null, per_week: 40 } }, evidence: met }
  const root = campaign()
  assert.equal(score(root, job).kind, 'stopgap', 'with office work kept beside it, as before')
  const file = join(root, 'campaign', 'profiles.json')
  const doc = JSON.parse(readFileSync(file, 'utf8'))
  const as = (change) => { const next = structuredClone(doc); change(next); writeFileSync(file, JSON.stringify(next)); return score(root, job) }
  const only = as((d) => { d.profiles = d.profiles.filter((p) => p.id === 'hands') })
  assert.deepEqual([only.kind, only.parts.E.points, only.parts.S.points], ['career', 35, 15])
  assert.equal(as((d) => { d.profiles.find((p) => p.id === 'hands').aim = 'career' }).kind, 'career')
  assert.equal(as((d) => { d.profiles = d.profiles.filter((p) => p.id === 'hands'); d.profiles[0].aim = 'income' }).kind, 'stopgap')
  assert.throws(() => as((d) => { d.profiles[0].aim = 'fun' }), /aim must be career or income/)
})

test('048: a job is scored when the person has not said what pay they want, and asks them', () => {
  const root = campaign(), file = join(root, 'campaign', 'profiles.json'), was = JSON.parse(readFileSync(file, 'utf8'))
  writeFileSync(file, JSON.stringify({ ...was, assess: { ...was.assess, pay: null } }))
  const out = score(root, { facts: { pay: { quote: '£30,000', min: 30000, max: 30000, unit: 'year' } } })
  assert.equal(out.parts.P.points, 0)
  assert.match(out.parts.P.why, /not said what pay/)
  assert.ok(out.open_questions.includes('what pay would the person accept?'))
  assert.ok(['APPLY', 'MAYBE', 'SKIP'].includes(out.verdict))
})

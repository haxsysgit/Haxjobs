// Plan 015 slice 7: the gates. Written before the code.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { writePerson, TEST_MODEL } from './helpers.mjs'
import { findRoot } from '../lib/root.mjs'
import { writeRecord } from '../lib/assess/records.mjs'
import { saveFacts } from '../lib/assess/facts.mjs'
import { saveClass } from '../lib/assess/class.mjs'
import { gatesOf, saveGates } from '../lib/assess/gates.mjs'
import { gate } from '../lib/profile.mjs'
import { postingGates, rightToWorkDates } from '../lib/gates.mjs'
import { get } from '../lib/model.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const REAL = findRoot(join(HERE, '..', '..'))
const FIX = join(HERE, 'fixtures', 'assess')
const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })

const assess = {
  version: 1, thresholds: { apply: 60, maybe: 45 },
  pay: { target_min: 50000, acceptable_min: 45000, target_max: 60000, too_good_hourly: 40 },
  target_titles: ['AI Engineer'], title_words_ignored: ['ai'], review_from: 70, why: 'test',
}

function campaign() {
  const root = mkdtempSync(join(tmpdir(), 'hj-assess-gates-'))
  made.push(root)
  writePerson(root)
  const obj = (id, values) => ({ id, values, meta: { default: { source: 'source/x', status: 'user_reported', usage: 'usable' } }, history: [] })
  const objects = {
    'experience/acme': obj('experience/acme', { title: 'Engineer', employer: 'Acme' }),
    'preference/location': obj('preference/location', { home: 'London', places: ['London', 'Remote UK', 'Hybrid UK', 'Manchester', 'Leeds', 'Glasgow'] }),
  }
  writeFileSync(join(root, TEST_MODEL), JSON.stringify({ schema: 'hax.model/3', revision: 18, themes: [], objects, changes: [] }))
  mkdirSync(join(root, 'campaign', 'cv'), { recursive: true })
  writeFileSync(join(root, 'campaign', 'cv', 'office.md'), '# CV\n')
  writeFileSync(join(root, 'campaign', 'profiles.json'), JSON.stringify({
    schema: 'hax.profiles/1',
    gates: { hands_on: { min_hours_per_week: 20, min_hourly_rate_gbp: 13.5, office_min_hourly_rate_gbp: 13.5, long_hours_min_hours_per_week: 35, long_hours_min_hourly_rate_gbp: 12.71, zero_hour_contract: 'refuse', licence: 'skip', why: 'person rules 16 and 23' } },
    out_of_scope: [{ covers: ['Customer Success'], why: 'person rules 14' }],
    profiles: [
      { id: 'office', name: 'Office', kind: 'office', covers: ['AI Engineer'], themes: [], lead_with: ['experience/acme'], cv: ['office.md'] },
      { id: 'hands', name: 'Hands-on', kind: 'hands_on', covers: ['Cleaner'], themes: [], lead_with: ['experience/acme'], cv: ['office.md'] },
    ],
    assess,
  }, null, 1))
  return root
}

const base = () => ({
  employer: { name: 'Acme', domain: 'acme.example' }, title: 'AI Engineer',
  duties: [{ text: 'Build software.', type: 'build', lexicon: ['build'] }], requirements: [],
  entry_bar: { quote: null, value: null, lexicon: null },
  pay: { quote: null, min: null, max: null, unit: null }, hours: { quote: null, per_week: null },
  schedule: { quote: null, shifts: [], rota: false }, contract: { quote: null, value: null },
  workplace: { quote: null, value: 'on-site', site: 'office' }, place: { quote: null, city: 'London' },
  travel_away: { quote: null, value: null }, process: { quote: null, unpaid_task_hours: null },
  reviews: { quote: null, count_quote: null }, needs_second: [], unused_signals: [],
})

function role(root, id, posting, facts = base(), cls = 'career') {
  mkdirSync(join(root, 'campaign', 'applications', id, 'assess'), { recursive: true })
  writeFileSync(join(root, 'campaign', 'applications', id, 'posting.md'), posting)
  writeRecord(root, id, 'facts', facts, { by: 'agent', model: 'deepseek-flash', ts: '2026-12-11T18:00:00Z' })
  writeRecord(root, id, 'legitimacy', { verdict: 'pass', class_hint: null, rules: [], failed: [], flags: [] }, { by: 'agent', model: 'deepseek-flash', ts: '2026-12-11T18:00:30Z' })
  writeRecord(root, id, 'class', { class: cls }, { by: 'agent', model: 'deepseek-flash', ts: '2026-12-11T18:01:00Z' })
  return join(root, 'campaign', 'applications', id)
}

test('slice 7: "unrestricted right to work" fails, naming the sentence', () => {
  const root = campaign()
  const id = '2026-12-11-elexon-engineer'
  role(root, id, '# Posting\n\nSource: https://example.com/1\n\n---\n\nYou must have unrestricted right to work in the UK. Build software.\n')
  const r = gatesOf(root, id, { today: '2026-12-11' })
  assert.equal(r.verdict, 'fail')
  assert.equal(r.stopped_at, 'right_to_work')
  assert.match(r.gates.find((g) => g.gate === 'right_to_work').detail, /unrestricted right to work/)
})

test('slice 7: a form question flags until it is resolved, then passes with its why and bank', () => {
  const root = campaign()
  const id = '2026-12-11-ics-engineer'
  const dir = role(root, id, '# Posting\n\nSource: https://example.com/2\n\n---\n\nBuild software.\n')
  writeFileSync(join(dir, 'assess', 'form.md'), '# Application form\n\nDo you have the right to work in the UK without sponsorship now or in the future?\nYes / No\n')
  assert.throws(() => gatesOf(root, id, { today: '2026-12-11' }), /flagged sentence is unresolved/)
  const flagged = postingGates(readFileSync(join(dir, 'posting.md'), 'utf8') + '\n' + readFileSync(join(dir, 'assess', 'form.md'), 'utf8'), rightToWorkDates((p) => get(root, p), '2026-12-11')).gates.find((g) => g.result === 'flag')
  const r = gatesOf(root, id, { today: '2026-12-11', resolutions: [{ sentence: flagged.sentence, decision: 'pass', why: 'the bank answers yes, true from October 2028', bank: 'question/sponsorship-now-or-future' }] })
  assert.equal(r.form, 'read')
  assert.notEqual(r.verdict, 'fail')
  const g = r.gates.find((x) => x.gate === 'right_to_work' && x.resolved)
  assert.equal(g.result, 'pass')
  assert.equal(g.resolved.bank, 'question/sponsorship-now-or-future')
})

test('slice 7: a Dublin role fails place and a Glasgow role passes it', () => {
  const root = campaign()
  const dublin = role(root, '2026-12-11-dublin-engineer', '# Posting\n\nSource: https://example.com/3\n\n---\n\nBuild software.\n', { ...base(), place: { quote: null, city: 'Dublin' } })
  assert.equal(gatesOf(root, '2026-12-11-dublin-engineer', { today: '2026-12-11' }).stopped_at, 'place')
  const glasgow = role(root, '2026-12-11-glasgow-engineer', '# Posting\n\nSource: https://example.com/4\n\n---\n\nBuild software.\n', { ...base(), place: { quote: null, city: 'Glasgow' } })
  const g = gatesOf(root, '2026-12-11-glasgow-engineer', { today: '2026-12-11' })
  assert.equal(g.gates.find((x) => x.gate === 'place').result, 'pass')
  assert.equal(g.stopped_at, null)
})

test('slice 7: an inline option list is read as choices, not as a type label', () => {
  const text = 'What is your work authorization status? (ValueSelect, required) options: Authorized to work without employer sponsorship | Authorized to work now, but will require employer sponsorship in the future | Not currently authorized to work'
  const g = postingGates(text, { validUntil: '2028-10-01', ukResidence: 1, today: '2026-12-11' })
  const flag = g.gates.find((x) => x.gate === 'future_sponsorship')
  assert.ok(flag, JSON.stringify(g.gates))
  assert.ok(!flag.sentence.includes('ValueSelect'), flag.sentence)
  assert.match(flag.sentence, /^Authorized to work now, but will require/)
})

test('slice 7: Humanoid\'s rate gate is unknown because the advert gives no hours a week', async () => {
  const root = campaign()
  const id = '2026-12-09-humanoid-ai-data-collector'
  const dir = join(root, 'campaign', 'applications', id)
  mkdirSync(join(dir, 'assess', 'sources'), { recursive: true })
  const posting = readFileSync(join(FIX, id, 'posting.md'), 'utf8')
  const input = JSON.parse(readFileSync(join(FIX, id, 'facts.input.json'), 'utf8'))
  writeFileSync(join(dir, 'posting.md'), posting)
  writeFileSync(join(dir, 'assess', 'form.md'), readFileSync(join(FIX, id, 'assess', 'form.md'), 'utf8'))
  writeFileSync(join(dir, 'assess', 'sources', '1-glassdoor-pay.md'), readFileSync(join(FIX, id, 'assess', 'sources', '1-glassdoor-pay.md'), 'utf8'))
  await saveFacts(root, id, input, { model: 'deepseek-flash', now: new Date('2026-12-11T12:00:00Z'), fetchImpl: async () => ({ ok: false, status: 404, json: async () => ({}), text: async () => '' }) })
  writeRecord(root, id, 'legitimacy', { verdict: 'pass', class_hint: null, rules: [], failed: [], flags: [] }, { by: 'agent', model: 'deepseek-flash', ts: '2026-12-11T18:00:30Z' })
  saveClass(root, id, { model: 'deepseek-flash' })
  const flags = postingGates(posting + '\n' + readFileSync(join(dir, 'assess', 'form.md'), 'utf8'), rightToWorkDates((p) => get(root, p), '2026-12-11')).gates.filter((g) => g.result === 'flag')
  const resolutions = flags.map((g) => ({ sentence: g.sentence, decision: 'pass', why: 'the bank answers yes, true from 2028', bank: 'question/sponsorship-now-or-future' }))
  const r = saveGates(root, id, { model: 'deepseek-flash', resolutions, today: '2026-12-11' })
  const rate = r.data.gates.find((g) => g.gate === 'rate')
  assert.equal(rate.result, 'unknown')
  assert.match(rate.detail, /no hours a week/)
  assert.ok(r.data.open_questions.includes('how many paid hours a week?'), r.data.open_questions.join('; '))
  assert.equal(r.data.verdict, 'unknown')
})

test('slice 7: the hands-on gate returns the hourly figure and the line it applied', () => {
  assert.equal(gate(REAL, 'cleaning', { hours: 40, rate: 14 }).hourly, 14)
  assert.equal(gate(REAL, 'cleaning', { hours: 40, rate: 14 }).line, 13.5)
  assert.equal(gate(REAL, 'cleaning', { hours: 35, rate: 12.71 }).line, 12.71)
  assert.equal(gate(REAL, 'cleaning', { hours: 30, rate: 12.71 }).line, 13.5)
  assert.equal(gate(REAL, 'cleaning', { hours: 30, rate: 12.71 }).hourly, 12.71)
  assert.equal(gate(REAL, 'cleaning', { hours: 30 }).line, null)
})

test('slice 7: a title the person ruled out fails before the right-to-work gate', () => {
  const root = campaign()
  const id = '2026-12-11-customer-success'
  role(root, id, '# Posting\n\nSource: https://example.com/5\n\n---\n\nYou must have unrestricted right to work in the UK.\n', { ...base(), title: 'Customer Success Manager' })
  const r = gatesOf(root, id, { today: '2026-12-11' })
  assert.equal(r.stopped_at, 'out_of_scope')
  assert.match(r.gates[0].detail, /person rules 14/)
})

// Plan 032 S4: the newer facts shape (workplace.kind and location.city), and the place gate that wrongly stopped a
// London role when the workplace was written as an office kind rather than the older on-site value.
const newer = (over = {}) => ({ ...base(), place: { quote: null, city: null }, location: { city: 'London' }, workplace: { quote: null, kind: 'office', city: 'London' }, ...over })

test('032 S4: a Middlesex-like office in London with the newer facts shape passes the place gate', () => {
  const root = campaign()
  const id = '2026-12-12-middlesex-data-engineer'
  role(root, id, '# Posting\n\nSource: https://example.com/6\n\n---\n\nBuild data pipelines in London.\n', newer())
  const r = gatesOf(root, id, { today: '2026-12-12' })
  const place = r.gates.find((g) => g.gate === 'place')
  assert.equal(place.result, 'pass', place.detail)
  assert.equal(r.stopped_at, null)
  assert.notEqual(r.verdict, 'fail')
})

test('032 S4: the newer shape reads location.city alone, and maps office, public and industrial to on-site and hybrid to hybrid', () => {
  const root = campaign()
  // workplace kind office, city only under location.city
  role(root, '2026-12-12-location-only', '# Posting\n\nSource: https://example.com/7\n\n---\n\nBuild software.\n', newer({ workplace: { quote: null, kind: 'office' }, location: { city: 'London' }, place: { quote: null, city: null } }))
  assert.equal(gatesOf(root, '2026-12-12-location-only', { today: '2026-12-12' }).gates.find((g) => g.gate === 'place').result, 'pass')
  // public and industrial behave as on-site; hybrid as hybrid; a city outside the list fails
  role(root, '2026-12-12-public-glasgow', '# Posting\n\nSource: https://example.com/8\n\n---\n\nBuild software.\n', newer({ workplace: { quote: null, kind: 'public', city: 'Glasgow' }, location: { city: 'Glasgow' } }))
  assert.equal(gatesOf(root, '2026-12-12-public-glasgow', { today: '2026-12-12' }).gates.find((g) => g.gate === 'place').result, 'pass')
  role(root, '2026-12-12-industrial-dublin', '# Posting\n\nSource: https://example.com/9\n\n---\n\nBuild software.\n', newer({ workplace: { quote: null, kind: 'industrial', city: 'Dublin' }, location: { city: 'Dublin' } }))
  const dublin = gatesOf(root, '2026-12-12-industrial-dublin', { today: '2026-12-12' })
  assert.equal(dublin.stopped_at, 'place')
  assert.match(dublin.gates.find((g) => g.gate === 'place').detail, /on-site in Dublin/)
  role(root, '2026-12-12-hybrid-manchester', '# Posting\n\nSource: https://example.com/10\n\n---\n\nBuild software.\n', newer({ workplace: { quote: null, kind: 'hybrid', city: 'Manchester' }, location: { city: 'Manchester' } }))
  assert.equal(gatesOf(root, '2026-12-12-hybrid-manchester', { today: '2026-12-12' }).gates.find((g) => g.gate === 'place').result, 'pass')
})

test('032 S4: a remote role in the UK passes on the newer location and workplace fields, and one outside fails', () => {
  const root = campaign()
  role(root, '2026-12-12-remote-uk', '# Posting\n\nSource: https://example.com/11\n\n---\n\nBuild software.\n', newer({ workplace: { quote: null, kind: 'remote' }, location: { city: 'London' } }))
  assert.equal(gatesOf(root, '2026-12-12-remote-uk', { today: '2026-12-12' }).gates.find((g) => g.gate === 'place').result, 'pass')
  role(root, '2026-12-12-remote-dublin', '# Posting\n\nSource: https://example.com/12\n\n---\n\nBuild software.\n', newer({ workplace: { quote: null, kind: 'remote' }, location: { city: 'Dublin' } }))
  assert.equal(gatesOf(root, '2026-12-12-remote-dublin', { today: '2026-12-12' }).stopped_at, 'place')
})

// Plan 039 hard-gate control: a licence the model records as missing is a SKIP at assess gates, not a pass the score
// can carry past (person rule 16).
test('039: a missing driving licence in the model fails the licence gate and stops the assessment at SKIP', () => {
  const root = campaign()
  const model = JSON.parse(readFileSync(join(root, TEST_MODEL), 'utf8'))
  model.objects['gap/driving-licence'] = { id: 'gap/driving-licence', values: { what: 'No driving licence, so no driving or mobile roles that need one' }, meta: { default: { source: 'source/x', status: 'user_reported', usage: 'usable' } }, history: [] }
  writeFileSync(join(root, TEST_MODEL), JSON.stringify(model))
  const id = '2026-12-19-northgate-mobile-cleaner'
  const facts = {
    ...base(), title: 'Mobile Cleaner',
    duties: [{ text: 'Carry out cleaning duties.', type: 'physical', lexicon: ['clean'] }, { text: 'Drive a company van between sites.', type: 'operate', lexicon: ['drive'] }],
    requirements: [{ text: 'Full UK driving licence, as you will drive a company van between sites' }],
    pay: { quote: '£13.80 an hour', min: 13.8, max: 13.8, unit: 'hour' }, hours: { quote: '35 per week', per_week: 35 },
    contract: { quote: 'Contract: Permanent', value: 'permanent' }, workplace: { quote: null, value: 'on-site', site: 'public' }, place: { quote: null, city: 'London' },
  }
  role(root, id, '# Posting\n\nSource: https://example.com/mobile\n\n---\n\nMobile Cleaning Operative. Full UK driving licence required.\n', facts, 'hands-on')
  const r = gatesOf(root, id, { today: '2026-12-19' })
  assert.equal(r.verdict, 'fail')
  assert.equal(r.stopped_at, 'licence')
  const licence = r.gates.find((g) => g.gate === 'licence')
  assert.equal(licence.result, 'missing')
  assert.match(licence.detail, /No driving licence/)
})

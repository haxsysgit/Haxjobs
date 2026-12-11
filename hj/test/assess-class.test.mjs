// Plan 015 slice 6: legitimacy and class. Written before the code.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, readdirSync, rmSync, copyFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { writePerson, TEST_MODEL } from './helpers.mjs'
import { writeRecord } from '../lib/assess/records.mjs'
import { saveFacts } from '../lib/assess/facts.mjs'
import { gigPlatform, gigTerms, messagingRecruit, saveLegitimacy, legitimacyOf } from '../lib/assess/legitimacy.mjs'
import { saveClass, classOf } from '../lib/assess/class.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const FIX = join(HERE, 'fixtures', 'assess')
const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })

const assess = {
  version: 1, thresholds: { apply: 60, maybe: 45 },
  pay: { target_min: 50000, acceptable_min: 45000, target_max: 60000, too_good_hourly: 40 },
  target_titles: ['AI Engineer'], title_words_ignored: ['ai'], review_from: 70, why: 'test',
}

function campaign() {
  const root = mkdtempSync(join(tmpdir(), 'hj-assess-class-'))
  made.push(root)
  writePerson(root)
  const objects = { 'experience/acme': { id: 'experience/acme', values: { title: 'Engineer', employer: 'Acme' }, meta: { default: { source: 'source/x', status: 'user_reported', usage: 'usable' } }, history: [] } }
  writeFileSync(join(root, TEST_MODEL), JSON.stringify({ schema: 'hax.model/3', revision: 18, themes: [], objects, changes: [] }))
  mkdirSync(join(root, 'campaign', 'cv'), { recursive: true })
  writeFileSync(join(root, 'campaign', 'cv', 'office.md'), '# CV\n')
  writeFileSync(join(root, 'campaign', 'profiles.json'), JSON.stringify({
    schema: 'hax.profiles/1', gates: {}, out_of_scope: [],
    profiles: [{ id: 'office', name: 'Office', kind: 'office', covers: ['AI Engineer'], themes: [], lead_with: ['experience/acme'], cv: ['office.md'] }],
    assess,
  }, null, 1))
  return root
}

const sourcePass = async () => ({ verdict: 'pass', reasons: [], verified: { site_names_company: true, companies_house: { status: 'active', name: 'Acme', found_by: 'website number', other_exact_matches: 0 } } })
const offline = async () => ({ ok: false, status: 404, json: async () => ({}), text: async () => '' })

function role(root, id, posting) {
  mkdirSync(join(root, 'campaign', 'applications', id, 'assess', 'sources'), { recursive: true })
  writeFileSync(join(root, 'campaign', 'applications', id, 'posting.md'), posting)
  return join(root, 'campaign', 'applications', id)
}

function fixture(id) {
  const dir = join(FIX, id)
  const posting = readFileSync(join(dir, 'posting.md'), 'utf8')
  const input = JSON.parse(readFileSync(join(dir, 'facts.input.json'), 'utf8'))
  const sources = {}
  const sdir = join(dir, 'assess', 'sources')
  if (existsSync(sdir)) for (const f of readdirSync(sdir)) sources[f] = readFileSync(join(sdir, f), 'utf8')
  const formFile = join(dir, 'assess', 'form.md')
  const form = existsSync(formFile) ? readFileSync(formFile, 'utf8') : null
  return { posting, input, sources, form }
}

const FIXTURES = [
  ['2026-12-09-humanoid-ai-data-collector', 'operator'],
  ['2026-11-27-lilt-ai-training-contributor-welsh-remote', 'gig'],
  ['2026-12-02-ocs-cleaner-central-london-70972', 'hands-on'],
  ['2026-11-23-mitie-cleaning-and-waste-operative-106910', 'hands-on'],
  ['2026-12-03-serco-operational-support-officer', 'hands-on'],
  ['2026-12-08-elevenlabs-content-operations-audiobooks', 'career'],
  ['2026-11-30-kroo-junior-data-protection-analyst-london', 'career'],
  ['2026-12-08-london-ambulance-assistant-digital-support-analyst', 'career'],
  ['2026-11-02-faculty-full-stack-software-engineer', 'career'],
  ['2026-11-27-cognition-forward-deployed-engineer-london', 'career'],
  ['2026-11-18-lawhive-data-analyst', 'career'],
]

test('slice 6: every fixture lands in the class the plan names', async () => {
  const root = campaign()
  for (const [id, want] of FIXTURES) {
    const f = fixture(id)
    const dir = role(root, id, f.posting)
    if (f.form) writeFileSync(join(dir, 'assess', 'form.md'), f.form)
    for (const [name, text] of Object.entries(f.sources)) writeFileSync(join(dir, 'assess', 'sources', name), text)
    await saveFacts(root, id, f.input, { model: 'deepseek-flash', now: new Date('2026-12-11T12:00:00Z'), fetchImpl: offline })
    await saveLegitimacy(root, id, { model: 'deepseek-flash', sourceCheck: sourcePass, fetchImpl: offline, today: '2026-12-11' })
    const r = saveClass(root, id, { model: 'deepseek-flash' })
    assert.equal(r.data.class, want, id + ': ' + r.data.because.join('; '))
  }
})

test('slice 6: a gig platform is recognised by its own name, domain or board, not by a mention', () => {
  assert.equal(gigPlatform({ name: 'LILT' }).platform.name, 'LILT contributor work')
  assert.equal(gigPlatform({ name: 'Outlier AI' }).platform.name, 'Outlier')
  assert.equal(gigPlatform({ name: 'Scale AI' }).platform.name, 'Scale AI')
  assert.equal(gigPlatform({ name: 'Acme Robotics', domain: 'mercor.com' }).platform.name, 'Mercor')
  assert.equal(gigPlatform({ name: 'Cognition', domain: 'cognition.com', board: 'ashby:cognition' }), null)
  assert.equal(gigPlatform({ name: 'LILT is named in this advert but not the employer' }), null)
})

test('slice 6: two gig terms fail, one flags, and a messaging app beside apply fails', () => {
  assert.deepEqual(gigTerms({ contract: { quote: 'Independent contractor, 1099' } }), ['independent contractor', '1099'])
  assert.deepEqual(gigTerms({ contract: { quote: 'contractor' } }), [])
  assert.equal(messagingRecruit('Message me on WhatsApp to apply'), 'Message me on WhatsApp')
  assert.equal(messagingRecruit('Apply through the careers site'), null)
})

test('slice 6: too-good pay, unpaid work and an unconfirmed employer are named', async () => {
  const root = campaign()
  const posting = '# Posting\n\nSource: https://example.com/job/1\n\n---\n\nClean the offices. No experience needed.\n'
  const id = '2026-12-11-acme-cleaner'
  role(root, id, posting)
  const data = {
    employer: { name: 'Acme', domain: 'acme.example' }, title: 'Cleaner',
    duties: [{ text: 'Clean the offices.', type: 'physical', lexicon: ['physical'] }],
    requirements: [], entry_bar: { quote: 'No experience needed.', value: 'none', lexicon: 'none' },
    pay: { quote: '£60 per hour', min: 60, max: 60, unit: 'hour' },
    hours: { quote: null, per_week: null }, schedule: { quote: null, shifts: [], rota: false },
    contract: { quote: null, value: null }, workplace: { quote: null, value: null, site: null },
    place: { quote: null, city: null }, travel_away: { quote: null, value: null },
    process: { quote: null, unpaid_task_hours: 3 }, reviews: { quote: null, count_quote: null },
    needs_second: [], unused_signals: [],
  }
  writeRecord(root, id, 'facts', data, { by: 'agent', model: 'deepseek-flash', ts: '2026-12-11T18:00:00Z' })
  const r = await saveLegitimacy(root, id, { model: 'deepseek-flash', sourceCheck: async () => ({ verdict: 'pass', verified: { site_names_company: false, companies_house: { found_by: 'name', other_exact_matches: 2 } } }), fetchImpl: offline, today: '2026-12-11' })
  assert.equal(r.data.class_hint, 'scam')
  const by = Object.fromEntries(r.data.rules.map((x) => [x.id, x]))
  assert.equal(by.pay_too_good.result, 'fail')
  assert.equal(by.unpaid_work.result, 'flag')
  assert.equal(by.employer_unconfirmed.result, 'flag')
})

test('slice 6: an invented WhatsApp advert is a scam, and a three-way split is uncertain', async () => {
  const root = campaign()
  const scamId = '2026-12-11-whatsapp-scam'
  role(root, scamId, '# Posting\n\nSource: https://example.com/scam\n\n---\n\nEasy data work. Message me on WhatsApp to apply. No experience needed.\n')
  const base = {
    employer: { name: 'Fast Data', domain: null }, title: 'Data Worker',
    duties: [{ text: 'Easy data work.', type: 'label', lexicon: ['label'] }], requirements: [],
    entry_bar: { quote: 'No experience needed.', value: 'none', lexicon: 'none' },
    pay: { quote: null, min: null, max: null, unit: null }, hours: { quote: null, per_week: null },
    schedule: { quote: null, shifts: [], rota: false }, contract: { quote: null, value: null },
    workplace: { quote: null, value: null, site: null }, place: { quote: null, city: null },
    travel_away: { quote: null, value: null }, contact_quote: 'Message me on WhatsApp to apply.',
    process: { quote: null, unpaid_task_hours: null }, reviews: { quote: null, count_quote: null }, needs_second: [], unused_signals: [],
  }
  writeRecord(root, scamId, 'facts', base, { by: 'agent', model: 'deepseek-flash', ts: '2026-12-11T18:00:00Z' })
  const leg = await saveLegitimacy(root, scamId, { model: 'deepseek-flash', sourceCheck: sourcePass, fetchImpl: offline, today: '2026-12-11' })
  assert.equal(leg.data.class_hint, 'scam')
  assert.equal(saveClass(root, scamId, { model: 'deepseek-flash' }).data.class, 'scam')

  const splitId = '2026-12-11-three-way-split'
  role(root, splitId, '# Posting\n\nSource: https://example.com/split\n\n---\n\nBuild, operate and clean.\n')
  const split = { ...base, employer: { name: 'Split Co', domain: null }, title: 'Split Role', duties: [
    { text: 'Build.', type: 'build', lexicon: ['build'] }, { text: 'Operate.', type: 'operate', lexicon: ['operate'] }, { text: 'Clean.', type: 'physical', lexicon: ['physical'] } ], contact_quote: null }
  writeRecord(root, splitId, 'facts', split, { by: 'agent', model: 'deepseek-flash', ts: '2026-12-11T18:00:00Z' })
  await saveLegitimacy(root, splitId, { model: 'deepseek-flash', sourceCheck: sourcePass, fetchImpl: offline, today: '2026-12-11' })
  assert.equal(saveClass(root, splitId, { model: 'deepseek-flash' }).data.class, 'uncertain')
})

test('slice 6: the title is not read; the agreed duty labels decide', () => {
  const facts = { title: 'AI Engineering Manager', entry_bar: { value: 'low' }, needs_second: [], duties: [
    { text: 'a', type: 'physical' }, { text: 'b', type: 'physical' }, { text: 'c', type: 'front' },
  ] }
  assert.equal(classOf(facts, { class_hint: null }).class, 'hands-on')
})

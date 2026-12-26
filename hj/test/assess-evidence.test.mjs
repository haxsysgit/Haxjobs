// Plan 015 slice 8: evidence and the profile by coverage. Written before the code.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { writePerson, TEST_MODEL } from './helpers.mjs'
import { writeRecord } from '../lib/assess/records.mjs'
import { isFloor, checkEvidence, saveEvidence } from '../lib/assess/evidence.mjs'
import { loadModel } from '../lib/model.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })

const assess = {
  version: 1, thresholds: { apply: 60, maybe: 45 },
  pay: { target_min: 50000, acceptable_min: 45000, target_max: 60000, too_good_hourly: 40 },
  target_titles: ['AI Engineer'], title_words_ignored: ['ai'], review_from: 70, why: 'test',
}

function campaign() {
  const root = mkdtempSync(join(tmpdir(), 'hj-assess-evidence-'))
  made.push(root)
  writePerson(root)
  const obj = (id, values, meta) => ({ id, values, meta: { default: { source: 'source/x', status: 'user_reported', usage: 'usable' }, ...(meta ?? {}) }, history: [] })
  const objects = {
    'experience/reporting': obj('experience/reporting', { title: 'Reporting Analyst', employer: 'Acme' }),
    'experience/aiwork': obj('experience/aiwork', { title: 'AI Engineer', employer: 'Acme' }),
    'achievement/reporting': obj('achievement/reporting', { of: 'experience/reporting', details: [
      { key: 'reports', text: 'Built the monthly reports and dashboards.', themes: ['data', 'production'], skills: ['skill/sql'] },
      { key: 'old', text: 'An old report nobody uses.', themes: ['data'], skills: [] },
    ] }, { 'details.old': { usage: 'history_only' } }),
    'achievement/aiwork': obj('achievement/aiwork', { of: 'experience/aiwork', details: [
      { key: 'agent', text: 'Built an agent that ran in production.', themes: ['llm-applications', 'production'], skills: ['skill/python'] },
    ] }),
    'skill/sql': obj('skill/sql', { name: 'SQL', kind: 'language' }),
    'skill/python': obj('skill/python', { name: 'Python', kind: 'language' }),
  }
  writeFileSync(join(root, TEST_MODEL), JSON.stringify({ schema: 'hax.model/3', revision: 18, themes: [], objects, changes: [] }))
  mkdirSync(join(root, 'campaign', 'cv'), { recursive: true })
  writeFileSync(join(root, 'campaign', 'cv', 'office.md'), '# CV\n')
  writeFileSync(join(root, 'campaign', 'profiles.json'), JSON.stringify({
    schema: 'hax.profiles/1', gates: {}, out_of_scope: [],
    profiles: [
      { id: 'llm-applications', name: 'AI', kind: 'office', covers: ['AI Engineer'], themes: [], lead_with: ['experience/aiwork'], cv: ['office.md'], strong_signals: ['agent', 'llm'] },
      { id: 'analysis', name: 'Analysis', kind: 'office', covers: ['Reporting Analyst', 'Data Analyst'], themes: [], lead_with: ['experience/reporting'], cv: ['office.md'], signals: ['reporting', 'data'] },
    ],
    assess,
  }, null, 1))
  return root
}

const facts = () => ({
  employer: { name: 'Acme' }, title: 'AI Engineer',
  duties: [{ text: 'Build software', type: 'build', lexicon: ['build'] }],
  requirements: [
    { text: 'Comfortable using computers' },
    { text: 'Experience with SQL' },
    { text: 'Attention to detail' },
    { text: 'Build reporting dashboards' },
  ],
  entry_bar: { quote: null, value: null, lexicon: null },
  pay: { quote: null, min: null, max: null, unit: null }, hours: { quote: null, per_week: null },
  schedule: { quote: null, shifts: [], rota: false }, contract: { quote: null, value: null },
  workplace: { quote: null, value: 'on-site', site: 'office' }, place: { quote: null, city: 'London' },
  travel_away: { quote: null, value: null }, process: { quote: null, unpaid_task_hours: null },
  reviews: { quote: null, count_quote: null }, needs_second: [], unused_signals: [],
})

function role(root) {
  const id = '2026-12-11-evidence-role'
  const dir = join(root, 'campaign', 'applications', id, 'assess')
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(root, 'campaign', 'applications', id, 'posting.md'), '# Posting\n\nSource: https://example.com/1\n\n---\n\nAI Engineer. Build software.\n')
  writeRecord(root, id, 'facts', facts(), { by: 'agent', model: 'deepseek-flash', ts: '2026-12-11T18:00:00Z' })
  writeRecord(root, id, 'legitimacy', { verdict: 'pass', class_hint: null, rules: [], failed: [], flags: [] }, { by: 'agent', model: 'deepseek-flash', ts: '2026-12-11T18:00:30Z' })
  writeRecord(root, id, 'class', { class: 'career' }, { by: 'agent', model: 'deepseek-flash', ts: '2026-12-11T18:01:00Z' })
  writeRecord(root, id, 'gates', { verdict: 'pass', gates: [], open_questions: [], stopped_at: null, form: 'not read' }, { by: 'agent', model: 'deepseek-flash', ts: '2026-12-11T18:02:00Z' })
  return id
}

const entry = (text, extra = {}) => ({ text, cites: ['achievement/reporting#reports'], state: 'met', ...extra })

function evidenceInput() {
  return { requirements: [
    entry('Comfortable using computers', { floor: true }),
    entry('Experience with SQL', { floor: false }),
    entry('Attention to detail', { floor: true }),
    entry('Build reporting dashboards', { floor: false }),
    { text: 'Build software', cites: ['achievement/aiwork#agent'] },
  ] }
}

test('slice 8: a citation with usage history_only is refused', () => {
  const root = campaign()
  const id = role(root)
  const input = evidenceInput()
  input.requirements[1].cites = ['achievement/reporting#old']
  const r = checkEvidence(root, id, input)
  assert.equal(r.data, null)
  assert.match(r.problems.join('\n'), /history_only/)
})

test('slice 8: a requirement missing from the input is refused', () => {
  const root = campaign()
  const id = role(root)
  const input = evidenceInput()
  input.requirements = input.requirements.filter((x) => x.text !== 'Attention to detail')
  const r = checkEvidence(root, id, input)
  assert.equal(r.data, null)
  assert.match(r.problems.join('\n'), /missing "Attention to detail"/)
})

test('slice 8: "comfortable using computers" is floor, "experience with SQL" is not', () => {
  const root = campaign()
  const model = loadModel(root)
  assert.equal(isFloor('Comfortable using computers', model), true)
  assert.equal(isFloor('Attention to detail', model), true)
  assert.equal(isFloor('Experience with SQL', model), false)
  assert.equal(isFloor('Build tables with Python and FastAPI', model), false)
})

test('slice 8: coverage picks analysis over llm-applications when the evidence is all reporting', () => {
  const root = campaign()
  const id = role(root)
  const r = checkEvidence(root, id, evidenceInput())
  assert.deepEqual(r.problems, [])
  assert.equal(r.data.profile, 'analysis')
  assert.equal(r.data.coverage.analysis, 1)
  assert.equal(r.data.coverage['llm-applications'], 0)
})

test('slice 8: the word route only breaks a coverage tie', () => {
  const root = campaign()
  const id = role(root)
  const input = evidenceInput()
  for (const x of input.requirements) if (x.text === 'Experience with SQL' || x.text === 'Build reporting dashboards') x.cites = ['achievement/reporting#reports', 'achievement/aiwork#agent']
  const r = checkEvidence(root, id, input)
  assert.deepEqual(r.problems, [])
  assert.equal(r.data.coverage.analysis, 1)
  assert.equal(r.data.coverage['llm-applications'], 1)
  assert.equal(r.data.profile, 'llm-applications', 'the route ranks AI Engineer first')
})

test('slice 8: saveEvidence writes evidence.json and fit.json, and a dry run writes neither', () => {
  const root = campaign()
  const id = role(root)
  const dry = saveEvidence(root, id, evidenceInput(), { model: 'deepseek-flash', dryRun: true })
  assert.equal(dry.dry_run, true)
  assert.equal(existsSync(join(root, 'campaign', 'applications', id, 'assess', 'evidence.json')), false)
  assert.equal(existsSync(join(root, 'campaign', 'applications', id, 'fit.json')), false)
  const r = saveEvidence(root, id, evidenceInput(), { model: 'deepseek-flash' })
  const rec = JSON.parse(readFileSync(join(root, 'campaign', 'applications', id, 'assess', 'evidence.json'), 'utf8'))
  assert.equal(rec.data.profile, 'analysis')
  const fit = JSON.parse(readFileSync(join(root, 'campaign', 'applications', id, 'fit.json'), 'utf8'))
  assert.equal(fit.profile, 'analysis')
  assert.equal(fit.requirements.find((x) => x.text === 'Experience with SQL').state, 'met')
})

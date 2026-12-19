// Plan 015 slice 12: the company facts. Written before the code.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { writePerson, TEST_MODEL } from './helpers.mjs'
import { writeRecord } from '../lib/assess/records.mjs'
import { checkCompany, saveCompany } from '../lib/draft/company.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const APP = '2026-12-11-company-role'
const POSTING = '# Posting\n\nSource: https://jobs.ashbyhq.com/acme/1\n\n---\n\nWe build humanoid robots for warehouse work and train them in our own labs every single day.\n'
const SOURCE_OK = '# Source\n\nURL: https://acme.example/about\nRead: 2026-12-11 (read in the browser; wording unchanged)\n\n---\n\nWe build humanoid robots for warehouse work. Our customers run them in their own facilities.\n'
const SOURCE_BOARD = '# Source\n\nURL: https://jobs.ashbyhq.com/acme/1\nRead: 2026-12-11 (read in the browser; wording unchanged)\n\n---\n\nWe build humanoid robots for warehouse work.\n'
const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })

const good = () => ({ facts: [
  { id: 'c1', kind: 'product', text: 'They build humanoid robots for warehouse work.', quote: 'We build humanoid robots for warehouse work.', source: 'sources/1-about.md' },
  { id: 'c2', kind: 'customer', text: 'Their customers run the robots in their own facilities.', quote: 'Our customers run them in their own facilities.', source: 'sources/1-about.md' },
] })

function campaign(source = SOURCE_OK) {
  const root = mkdtempSync(join(tmpdir(), 'hj-draft-company-'))
  made.push(root)
  writePerson(root)
  writeFileSync(join(root, TEST_MODEL), JSON.stringify({ schema: 'hax.model/3', revision: 18, themes: [], objects: {}, changes: [] }))
  const dir = join(root, 'campaign', 'applications', APP)
  mkdirSync(join(dir, 'assess', 'sources'), { recursive: true })
  writeFileSync(join(dir, 'posting.md'), POSTING)
  writeFileSync(join(dir, 'assess', 'sources', '1-about.md'), source)
  const at = (ts) => ({ by: 'agent', model: 'deepseek-flash', ts })
  writeRecord(root, APP, 'facts', { employer: { name: 'Acme', domain: 'acme.example' }, title: 'Engineer', duties: [], requirements: [], entry_bar: { quote: null, value: null, lexicon: null }, pay: { quote: null, min: null, max: null, unit: null }, hours: { quote: null, per_week: null }, schedule: { quote: null, shifts: [], rota: false }, contract: { quote: null, value: null }, workplace: { quote: null, value: null, site: null }, place: { quote: null, city: null }, travel_away: { quote: null, value: null }, process: { quote: null, unpaid_task_hours: null }, reviews: { quote: null, count_quote: null }, needs_second: [], unused_signals: [] }, at('2026-12-11T18:00:00Z'))
  writeRecord(root, APP, 'legitimacy', { verdict: 'pass', class_hint: null, rules: [], failed: [], flags: [] }, at('2026-12-11T18:00:10Z'))
  writeRecord(root, APP, 'class', { class: 'career' }, at('2026-12-11T18:00:20Z'))
  writeRecord(root, APP, 'gates', { verdict: 'pass', gates: [], open_questions: [], stopped_at: null, form: 'not read' }, at('2026-12-11T18:00:30Z'))
  writeRecord(root, APP, 'evidence', { profile: 'analysis', requirements: [], duties: [] }, at('2026-12-11T18:00:40Z'))
  writeRecord(root, APP, 'score', { class: 'career', profile: 'analysis', score: 70, verdict: 'APPLY', parts: {}, review_required: false, open_questions: [], weights_version: 'w' }, at('2026-12-11T18:00:50Z'))
  writeRecord(root, APP, 'draft-plan', { app_id: APP, pieces: [], lead: null }, at('2026-12-11T18:01:00Z'))
  return root
}

const check = (source, input = good()) => checkCompany({ posting: POSTING, facts: input, sources: { '1-about.md': source }, domain: 'acme.example' })

test('slice 12: a quote from the job board is refused', () => {
  const r = check(SOURCE_BOARD)
  assert.equal(r.data, null)
  assert.match(r.problems.join('\n'), /job board|not the employer's domain/)
})

test('slice 12: a quote that repeats eight words of the advert is refused', () => {
  const source = '# Source\n\nURL: https://acme.example/about\n\n---\n\nWe build humanoid robots for warehouse work and train them in our own labs every single day.\n'
  const input = { facts: [{ id: 'c1', kind: 'product', text: 'x', quote: 'We build humanoid robots for warehouse work and train them', source: 'sources/1-about.md' }] }
  const r = check(source, input)
  assert.equal(r.data, null)
  assert.match(r.problems.join('\n'), /repeats eight words/)
})

test('slice 12: a set with no product or work fact is refused', () => {
  const input = { facts: [{ id: 'c1', kind: 'news', text: 'They raised money.', quote: 'We build humanoid robots', source: 'sources/1-about.md' }] }
  const r = check(SOURCE_OK, input)
  assert.equal(r.data, null)
  assert.match(r.problems.join('\n'), /product or the work/)
})

test('slice 12: a good set is recorded after the plan', () => {
  const root = campaign()
  const r = saveCompany(root, APP, good(), { model: 'deepseek-flash' })
  assert.equal(r.record.step, 'draft-company')
  assert.ok(existsSync(join(root, 'campaign', 'applications', APP, 'draft', 'company.json')))
  const rec = JSON.parse(readFileSync(join(root, 'campaign', 'applications', APP, 'draft', 'company.json'), 'utf8'))
  assert.equal(rec.data.facts.length, 2)
  assert.deepEqual(rec.data.sources, ['1-about.md'])
})

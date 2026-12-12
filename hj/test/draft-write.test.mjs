// Plan 015 slice 13: the writing checks. Written before the code.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { writePerson, TEST_MODEL } from './helpers.mjs'
import { writeRecord } from '../lib/assess/records.mjs'
import { checkDraft, saveDraftWrite } from '../lib/draft/check.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const APP = '2026-12-11-write-role'
const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })

const plan = () => ({
  app_id: APP, lead: 'achievement/acme#built',
  requirements: [
    { text: 'Build reliable systems', cites: ['achievement/acme#built'] },
    { text: 'Experience with SQL', cites: ['achievement/acme#sql'] },
  ],
  pieces: [
    { id: 'p1', question: 'Why us?', kind: 'answer', route: 'new', limit: { unit: 'words', max: 150 }, budget: 2, requirements: ['Build reliable systems'], details: ['achievement/acme#built'], lead: 'achievement/acme#built', allowed: ['achievement/acme#built', 'experience/acme.title'], terms: [], needs_company: true },
    { id: 'p2', question: 'Describe a build', kind: 'answer', route: 'new', limit: { unit: 'words', max: 150 }, budget: 2, requirements: ['Experience with SQL'], details: ['achievement/acme#sql'], lead: null, allowed: ['achievement/acme#sql'], terms: [], needs_company: false },
    { id: 'p3', question: 'Are you authorised to work in the UK?', kind: 'answer', route: 'fixed', limit: { unit: 'words', max: 50 }, text: 'I have full right to work in the UK.', allowed: [], requirements: [], needs_company: false },
    { id: 'p4', question: 'What are your salary expectations?', kind: 'answer', route: 'owner', allowed: [], requirements: [], needs_company: false },
  ],
})
const company = () => ({ facts: [{ id: 'c1', text: 'They run pharmacy systems in warehouses.', quote: 'They run pharmacy systems in warehouses.', source: 'sources/1-about.md' }] })
const bank = () => ({ entries: [] })
const text = () => [
  '## Why us?', '',
  'I built reliable pharmacy systems. <!-- claims: achievement/acme#built --> <!-- company: c1 -->', '',
  '## Describe a build', '',
  'I wrote SQL reports for the pharmacy. <!-- claims: achievement/acme#sql -->', '',
  '## Are you authorised to work in the UK?', '',
  'I have full right to work in the UK.', '',
  '## Questions for owner', '',
  '- What are your salary expectations?', '',
].join('\n')

const check = (change) => {
  const input = change ?? text()
  return checkDraft({ plan: plan(), company: company(), bank: bank(), piece: 'answers', input })
}

test('slice 13: a detail outside the plan is refused', () => {
  const r = check(text().replace('achievement/acme#built', 'achievement/acme#ocr'))
  assert.ok(r.errors.some((e) => /not in this piece's plan/.test(e)), r.errors.join('\n'))
})

test('slice 13: the first claim must cite the lead', () => {
  const r = check(text().replace('I built reliable pharmacy systems. <!-- claims: achievement/acme#built -->', 'I like the company. <!-- claims: experience/acme.title -->'))
  assert.ok(r.errors.some((e) => /does not lead with/.test(e)), r.errors.join('\n'))
})

test('slice 13: a fixed field before the answers is written first, even when the agent omits it', () => {
  const p = plan()
  p.pieces = [p.pieces[2], p.pieces[0], p.pieces[1], p.pieces[3]]
  const input = text().replace('## Are you authorised to work in the UK?\n\nI have full right to work in the UK.\n\n', '')
  const r = checkDraft({ plan: p, company: company(), bank: bank(), piece: 'answers', input })
  assert.deepEqual(r.errors, [])
  assert.match(r.text, /^## Are you authorised to work in the UK\?/)
})

test('slice 13: a requirement left uncovered is refused, and a sentence with none of its terms', () => {
  const missing = check(text().replace('I wrote SQL reports for the pharmacy. <!-- claims: achievement/acme#sql -->', ''))
  assert.ok(missing.errors.some((e) => /leaves "Experience with SQL" uncovered/.test(e)), missing.errors.join('\n'))
  const terms = check(text().replace('I wrote SQL reports for the pharmacy.', 'I like robots.'))
  assert.ok(terms.errors.some((e) => /shares (none|any) of its terms/.test(e)), terms.errors.join('\n'))
})

test('slice 13: a why-us with no company tag, or the tag on an unrelated sentence, is refused', () => {
  const none = check(text().replace('<!-- company: c1 -->', ''))
  assert.ok(none.errors.some((e) => /needs a sentence tagged with a company fact/.test(e)), none.errors.join('\n'))
  const unrelated = check(text().replace('I built reliable pharmacy systems. <!-- claims: achievement/acme#built --> <!-- company: c1 -->', 'I built reliable pharmacy systems. <!-- claims: achievement/acme#built -->\nI like robots. <!-- company: c1 -->'))
  assert.ok(unrelated.errors.some((e) => /shares fewer than two words/.test(e)), unrelated.errors.join('\n'))
})

test('slice 13: a bank answer with its middle changed is refused', () => {
  const p = plan()
  p.pieces[0] = { ...p.pieces[0], route: 'bank', bank: 'question/why', allowed: ['achievement/acme#built', 'experience/acme.title'], requirements: [], needs_company: false }
  const b = { entries: [{ id: 'question/why', answer_sentences: ['I like the work.', 'I build pharmacy systems.', 'I want more.'] }] }
  const bad = '## Why us?\n\nI like the work.\n\nI build robots.\n\nI want more.\n\n## Describe a build\n\nI wrote SQL reports. <!-- claims: achievement/acme#sql -->\n\n## Are you authorised to work in the UK?\n\nI have full right to work in the UK.\n\n## Questions for owner\n\n- What are your salary expectations?\n'
  const r = checkDraft({ plan: p, company: company(), bank: b, piece: 'answers', input: bad })
  assert.ok(r.errors.some((e) => /bank answer's middle sentence is missing or changed/.test(e)), r.errors.join('\n'))
})

test('slice 13: an answer over its limit is refused', () => {
  const r = check(text().replace('I wrote SQL reports for the pharmacy.', 'I wrote SQL reports. '.repeat(120)))
  assert.ok(r.errors.some((e) => /over 150/.test(e)), r.errors.join('\n'))
})

test('slice 13: a fixed answer typed differently is replaced by the bank\'s, and a passing draft is written', () => {
  const changed = check(text().replace('I have full right to work in the UK.', 'Yes, I can work.'))
  assert.deepEqual(changed.errors, [])
  assert.match(changed.text, /I have full right to work in the UK/)
  const root = mkdtempSync(join(tmpdir(), 'hj-draft-write-'))
  made.push(root)
  writePerson(root)
  writeFileSync(join(root, TEST_MODEL), JSON.stringify({ schema: 'hax.model/3', revision: 18, themes: [], objects: {}, changes: [] }))
  writeFileSync(join(root, 'Test_Person_Answer_Bank.json'), JSON.stringify(bank()))
  const dir = join(root, 'campaign', 'applications', APP)
  mkdirSync(join(dir, 'assess'), { recursive: true })
  writeFileSync(join(dir, 'posting.md'), '# Posting\n\nSource: https://example.com/job\n\n---\n\nBuild.\n')
  const at = (ts) => ({ by: 'agent', model: 'deepseek-flash', ts })
  writeRecord(root, APP, 'facts', { employer: { name: 'Acme' }, title: 'Engineer', duties: [], requirements: [], entry_bar: { quote: null, value: null, lexicon: null }, pay: { quote: null, min: null, max: null, unit: null }, hours: { quote: null, per_week: null }, schedule: { quote: null, shifts: [], rota: false }, contract: { quote: null, value: null }, workplace: { quote: null, value: null, site: null }, place: { quote: null, city: null }, travel_away: { quote: null, value: null }, process: { quote: null, unpaid_task_hours: null }, reviews: { quote: null, count_quote: null }, needs_second: [], unused_signals: [] }, at('2026-12-11T18:00:00Z'))
  writeRecord(root, APP, 'legitimacy', { verdict: 'pass', class_hint: null, rules: [], failed: [], flags: [] }, at('2026-12-11T18:00:10Z'))
  writeRecord(root, APP, 'class', { class: 'career' }, at('2026-12-11T18:00:20Z'))
  writeRecord(root, APP, 'gates', { verdict: 'pass', gates: [], open_questions: [], stopped_at: null, form: 'read' }, at('2026-12-11T18:00:30Z'))
  writeRecord(root, APP, 'evidence', { profile: 'analysis', requirements: [], duties: [] }, at('2026-12-11T18:00:40Z'))
  writeRecord(root, APP, 'score', { class: 'career', profile: 'analysis', score: 70, verdict: 'APPLY', parts: {}, review_required: false, open_questions: [], weights_version: 'w' }, at('2026-12-11T18:00:50Z'))
  writeRecord(root, APP, 'draft-plan', plan(), at('2026-12-11T18:01:00Z'))
  writeRecord(root, APP, 'draft-company', company(), at('2026-12-11T18:01:10Z'))
  const r = saveDraftWrite(root, APP, 'answers', text(), { model: 'deepseek-flash' })
  assert.ok(existsSync(join(dir, 'answers.md')))
  assert.match(readFileSync(join(dir, 'answers.md'), 'utf8'), /I wrote SQL reports/)
  assert.equal(r.data.piece, 'answers')
})

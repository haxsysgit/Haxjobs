// Plan 015 slice 14: the recruiter's read-back and the draft commit. Written before the code.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { writePerson, TEST_MODEL } from './helpers.mjs'
import { writeRecord, readExtra } from '../lib/assess/records.mjs'
import { readBrief, saveRead, checkReading } from '../lib/draft/read.mjs'
import { commitDraft } from '../lib/draft/commit.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const APP = '2026-12-11-read-role'
const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })

const plan = () => ({
  app_id: APP, lead: 'achievement/acme#built',
  requirements: [{ text: 'Build reliable systems', cites: ['achievement/acme#built'] }],
  pieces: [{ id: 'p1', question: 'Why us?', kind: 'answer', route: 'new', limit: { unit: 'words', max: 150 }, budget: 2, requirements: ['Build reliable systems'], details: ['achievement/acme#built'], lead: 'achievement/acme#built', allowed: ['achievement/acme#built'], terms: [], needs_company: true }],
})
const company = () => ({ facts: [{ id: 'c1', kind: 'product', text: 'They run pharmacy systems in warehouses.', quote: 'They run pharmacy systems in warehouses.', source: 'sources/1-about.md' }] })
const answers = () => '## Why us?\n\nI built reliable pharmacy systems. <!-- claims: achievement/acme#built --> <!-- company: c1 -->\n'

function campaign() {
  const root = mkdtempSync(join(tmpdir(), 'hj-draft-read-'))
  made.push(root)
  writePerson(root)
  writeFileSync(join(root, TEST_MODEL), JSON.stringify({ schema: 'hax.model/3', revision: 18, themes: [], objects: {}, changes: [] }))
  writeFileSync(join(root, 'Test_Person_Answer_Bank.json'), JSON.stringify({ entries: [] }))
  const dir = join(root, 'campaign', 'applications', APP)
  mkdirSync(join(dir, 'assess'), { recursive: true })
  writeFileSync(join(dir, 'posting.md'), '# Posting\n\nSource: https://example.com/job\n\n---\n\nBuild reliable systems.\n')
  writeFileSync(join(dir, 'answers.md'), answers())
  const at = (ts) => ({ by: 'agent', model: 'deepseek-flash', ts })
  writeRecord(root, APP, 'facts', { employer: { name: 'Acme' }, title: 'Engineer', duties: [], requirements: [], entry_bar: { quote: null, value: null, lexicon: null }, pay: { quote: null, min: null, max: null, unit: null }, hours: { quote: null, per_week: null }, schedule: { quote: null, shifts: [], rota: false }, contract: { quote: null, value: null }, workplace: { quote: null, value: null, site: null }, place: { quote: null, city: null }, travel_away: { quote: null, value: null }, process: { quote: null, unpaid_task_hours: null }, reviews: { quote: null, count_quote: null }, needs_second: [], unused_signals: [] }, at('2026-12-11T18:00:00Z'))
  writeRecord(root, APP, 'legitimacy', { verdict: 'pass', class_hint: null, rules: [], failed: [], flags: [] }, at('2026-12-11T18:00:10Z'))
  writeRecord(root, APP, 'class', { class: 'career' }, at('2026-12-11T18:00:20Z'))
  writeRecord(root, APP, 'gates', { verdict: 'pass', gates: [], open_questions: [], stopped_at: null, form: 'read' }, at('2026-12-11T18:00:30Z'))
  writeRecord(root, APP, 'evidence', { profile: 'analysis', requirements: [], duties: [] }, at('2026-12-11T18:00:40Z'))
  writeRecord(root, APP, 'score', { class: 'career', profile: 'analysis', score: 70, verdict: 'APPLY', parts: {}, review_required: false, open_questions: [], weights_version: 'w' }, at('2026-12-11T18:00:50Z'))
  writeRecord(root, APP, 'draft-plan', plan(), at('2026-12-11T18:01:00Z'))
  writeRecord(root, APP, 'draft-company', company(), at('2026-12-11T18:01:10Z'))
  writeRecord(root, APP, 'draft-answers', { piece: 'answers', text_sha: 'x' }, at('2026-12-11T18:01:20Z'))
  return root
}

const reading = () => ({ sections: [{ question: 'Why us?', posting_sentence: 'Build reliable systems.', reply_line: 'The pharmacy work.', generic: '', doubt: 'Where did the system run?', interview_question: 'How did you test it?' }] })

test('slice 14: the brief holds the posting and the outgoing text only, no tag, path or plan', () => {
  const root = campaign()
  const brief = readBrief(root, APP)
  assert.match(brief, /Build reliable systems/)
  assert.match(brief, /I built reliable pharmacy systems/)
  assert.doesNotMatch(brief, /<!--/)
  assert.doesNotMatch(brief, /achievement\/acme/)
  assert.doesNotMatch(brief, /draft-plan|draft\/plan|lead:/)
})

test('slice 14: a quoted sentence that is not the piece\'s requirement fails, and a generic answer fails', () => {
  const root = campaign()
  const bad = reading(); bad.sections[0].posting_sentence = 'We are a fast-growing startup.'
  assert.throws(() => saveRead(root, APP, bad, { reader: 'deepseek-flash, fresh context', model: 'deepseek-flash' }), /did not see/)
  const generic = reading(); generic.sections[0].generic = 'I am a hard worker.'
  assert.throws(() => saveRead(root, APP, generic, { reader: 'deepseek-flash, fresh context', model: 'deepseek-flash' }), /reads generic/)
})

test('slice 14: doubts and interview questions pass and are kept; a rewrite makes the reading stale', () => {
  const root = campaign()
  const r = saveRead(root, APP, reading(), { reader: 'deepseek-flash, fresh context', model: 'deepseek-flash' })
  assert.equal(r.data.sections[0].doubt, 'Where did the system run?')
  assert.equal(r.data.sections[0].interview_question, 'How did you test it?')
  assert.equal(readExtra(root, APP, 'draft-read').state, 'ok')
  writeRecord(root, APP, 'draft-answers', { piece: 'answers', text_sha: 'y' }, { by: 'agent', model: 'deepseek-flash', ts: '2026-12-11T18:02:00Z' })
  assert.throws(() => commitDraft(root, APP, { model: 'deepseek-flash' }), /read-back is stale/)
})

test('slice 14: commit refuses a stale chain and writes the bank proposals and commit.json', () => {
  const root = campaign()
  assert.throws(() => commitDraft(root, APP, { model: 'deepseek-flash' }), /read-back is missing|read-back is/)
  saveRead(root, APP, reading(), { reader: 'deepseek-flash, fresh context', model: 'deepseek-flash' })
  const r = commitDraft(root, APP, { model: 'deepseek-flash' })
  assert.equal(r.data.proposals, 1)
  assert.equal(readExtra(root, APP, 'draft-commit').state, 'ok')
  assert.ok(existsSync(join(root, 'campaign', 'applications', APP, 'draft', 'bank-proposals.json')))
  const props = JSON.parse(readFileSync(join(root, 'campaign', 'applications', APP, 'draft', 'bank-proposals.json'), 'utf8'))
  assert.equal(props.entries[0].id, 'question/draft-p1')
  assert.match(props.entries[0].answer_sentences[0], /pharmacy/)
})

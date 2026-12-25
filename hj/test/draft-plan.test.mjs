// Plan 015 slice 11: the draft plan. Written before the code.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { writePerson, TEST_MODEL } from './helpers.mjs'
import { writeRecord } from '../lib/assess/records.mjs'
import { append } from '../lib/timeline.mjs'
import { draftPlan, saveDraftPlan } from '../lib/draft/plan.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const APP = '2026-12-11-draft-role'
const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })

const POSTING = '# Posting\n\nSource: https://example.com/job\n\n---\n\n## About the role\n\n- Build reliable systems\n\n## Nice to have\n\n- Experience with SQL\n'
const FORM = '# Application form\n\n1. Build reliable systems (String, required)\n2. Why do you want to work here? (String, required)\n3. Tell us about a time you built something (Textarea, required) max 150 words\n4. Are you authorised to work in the UK? (String, required)\n5. What are your salary expectations? (String, required)\n'

function campaign() {
  const root = mkdtempSync(join(tmpdir(), 'hj-draft-plan-'))
  made.push(root)
  writePerson(root)
  const obj = (id, values) => ({ id, values, meta: { default: { source: 'source/x', status: 'user_reported', usage: 'usable' } }, history: [] })
  const objects = {
    'experience/acme': obj('experience/acme', { title: 'Engineer', employer: 'Acme' }),
    'achievement/acme': obj('achievement/acme', { of: 'experience/acme', details: [
      { key: 'built', text: 'Built the system that the pharmacy ran on.', themes: ['production'], skills: [], in_production: true, used_by: 'business', numbers: ['3'] },
      { key: 'sql', text: 'Wrote SQL reports.', themes: ['data'], skills: [], used_by: 'nobody_yet', numbers: [] },
    ] }),
    'person/right-to-work': obj('person/right-to-work', { public_wording: 'I have the right to work in the UK.' }),
  }
  writeFileSync(join(root, TEST_MODEL), JSON.stringify({ schema: 'hax.model/3', revision: 18, themes: [], objects, changes: [] }))
  mkdirSync(join(root, 'campaign', 'cv'), { recursive: true })
  writeFileSync(join(root, 'campaign', 'cv', 'office.md'), '# CV\n')
  writeFileSync(join(root, 'campaign', 'profiles.json'), JSON.stringify({
    schema: 'hax.profiles/1', gates: {}, out_of_scope: [],
    profiles: [{ id: 'analysis', name: 'Analysis', kind: 'office', covers: ['Data Analyst'], themes: [], lead_with: ['experience/acme'], cv: ['office.md'] }],
    assess: { version: 1, thresholds: { apply: 60, maybe: 45 }, pay: { target_min: 50000, acceptable_min: 45000, target_max: 60000, too_good_hourly: 40 }, target_titles: ['Data Analyst'], title_words_ignored: ['data'], review_from: 70, why: 'test' },
  }, null, 1))
  writeFileSync(join(root, 'Test_Person_Answer_Bank.json'), JSON.stringify({ entries: [
    { id: 'question/right-to-work', autonomy: 'agent_fills', answer_from: 'person/right-to-work.public_wording', wordings: ['Are you authorised to work in the UK?'] },
    { id: 'question/why-company', autonomy: 'agent_drafts', answer_from: 'draft', answer_sentences: ['I like the work.', 'I built systems like it.', 'I want to do more.'], wordings: ['Why do you want to work here?'] },
    { id: 'question/salary', autonomy: 'owner_only', wordings: ['What are your salary expectations?'] },
  ] }, null, 1))
  const dir = join(root, 'campaign', 'applications', APP)
  mkdirSync(join(dir, 'assess'), { recursive: true })
  writeFileSync(join(dir, 'posting.md'), POSTING)
  writeFileSync(join(dir, 'assess', 'form.md'), FORM)
  const at = (ts) => ({ by: 'agent', model: 'deepseek-flash', ts })
  writeRecord(root, APP, 'facts', {
    employer: { name: 'Acme' }, title: 'Data Analyst',
    duties: [{ text: 'Build reliable systems', type: 'build', lexicon: ['build'] }],
    requirements: [{ text: 'Build reliable systems' }, { text: 'Experience with SQL' }],
    entry_bar: { quote: null, value: 'none', lexicon: 'none' }, pay: { quote: null, min: null, max: null, unit: null },
    hours: { quote: null, per_week: null }, schedule: { quote: null, shifts: [], rota: false },
    contract: { quote: null, value: 'permanent' }, workplace: { quote: null, value: 'on-site', site: 'office' },
    place: { quote: null, city: 'London' }, travel_away: { quote: null, value: 'none' },
    process: { quote: null, unpaid_task_hours: null }, reviews: { quote: null, count_quote: null },
    needs_second: [], unused_signals: [],
  }, at('2026-12-11T18:00:00Z'))
  writeRecord(root, APP, 'legitimacy', { verdict: 'pass', class_hint: null, rules: [], failed: [], flags: [] }, at('2026-12-11T18:00:10Z'))
  writeRecord(root, APP, 'class', { class: 'career' }, at('2026-12-11T18:00:20Z'))
  writeRecord(root, APP, 'gates', { verdict: 'pass', gates: [], open_questions: [], stopped_at: null, form: 'read' }, at('2026-12-11T18:00:30Z'))
  writeRecord(root, APP, 'evidence', { profile: 'analysis', requirements: [
    { text: 'Build reliable systems', floor: false, state: 'met', cites: ['achievement/acme#built'] },
    { text: 'Experience with SQL', floor: false, state: 'partial', cites: ['achievement/acme#sql'], missing: 'not at scale' },
  ], duties: [] }, at('2026-12-11T18:00:40Z'))
  writeRecord(root, APP, 'score', { class: 'career', profile: 'analysis', score: 70, verdict: 'APPLY', parts: { E: { points: 35 }, S: { points: 15 }, P: { points: 15 }, Q: { points: 5 }, K: { points: 0 } }, review_required: false, open_questions: [], weights_version: 'w' }, at('2026-12-11T18:00:50Z'))
  append(join(root, 'campaign', 'timeline.jsonl'), { ts: '2026-12-11T19:00:00Z', event: 'role/scored', app_id: APP, campaign_id: 'c1', model_revision: 18, by: 'agent', model: 'deepseek-flash', company: 'Acme', role: 'Data Analyst', url: 'https://example.com/job', first_seen_at: '2026-12-11', verdict: 'APPLY', score: 70, profile: 'analysis', class: 'career', parts: { E: 35, S: 15, P: 15, Q: 5, K: 0 }, weights_version: 'w', assess_sha: 'abc', found_via: 'feed:ashby' }, { campaignId: 'c1', assessFrom: null })
  return root
}

test('slice 11: a fixed answer_from is written as its value, not as the bank instruction', () => {
  const root = campaign()
  const modelFile = join(root, TEST_MODEL)
  const model = JSON.parse(readFileSync(modelFile, 'utf8'))
  model.objects['person/identity'] = { id: 'person/identity', values: { full_name: 'Test Person' }, meta: { default: { source: 'source/x', status: 'user_reported', usage: 'usable' } }, history: [] }
  writeFileSync(modelFile, JSON.stringify(model))
  const bankFile = join(root, 'Test_Person_Answer_Bank.json')
  const bank = JSON.parse(readFileSync(bankFile, 'utf8'))
  const rtw = bank.entries.find((e) => e.id === 'question/right-to-work')
  rtw.render = 'The public wording, not a sentence about the record.'
  rtw.answer_from = 'person/right-to-work.public_wording'
  writeFileSync(bankFile, JSON.stringify(bank))
  const plan = draftPlan(root, APP)
  const piece = plan.pieces.find((p) => p.question === 'Are you authorised to work in the UK?')
  assert.equal(piece.route, 'fixed')
  assert.equal(piece.text, 'I have the right to work in the UK.')
})

test("slice 11: a cover is written for the employer, never fixed to the bank's render instruction", () => {
  const root = campaign()
  const bankFile = join(root, 'Test_Person_Answer_Bank.json')
  const bank = JSON.parse(readFileSync(bankFile, 'utf8'))
  bank.entries.push({ id: 'question/cover-letter', autonomy: 'agent_drafts', render: 'Paste send/cover.md as plain paragraphs (claim tags stripped)', wordings: ['Cover letter'] })
  writeFileSync(bankFile, JSON.stringify(bank))
  const plan = draftPlan(root, APP, { cover: true })
  const cover = plan.pieces.find((p) => p.kind === 'cover')
  assert.equal(cover.route, 'new')
  assert.equal(cover.bank, null)
  assert.equal(cover.text, undefined)
})

test('slice 11: a role with no assess commit cannot be planned', () => {
  const root = campaign()
  const root2 = mkdtempSync(join(tmpdir(), 'hj-draft-none-'))
  made.push(root2)
  writePerson(root2)
  assert.throws(() => draftPlan(root2, APP), /no role\/scored line/)
  assert.throws(() => draftPlan(root, '2026-12-11-nothing'), /no role\/scored line/)
})

test('slice 11: routes, levels and the lead', () => {
  const root = campaign()
  const p = draftPlan(root, APP)
  const by = Object.fromEntries(p.pieces.map((x) => [x.question, x]))
  assert.equal(by['Build reliable systems'].route, 'new')
  assert.equal(by['Why do you want to work here?'].route, 'bank')
  assert.equal(by['Are you authorised to work in the UK?'].route, 'fixed')
  assert.match(by['Are you authorised to work in the UK?'].text, /right to work/)
  assert.equal(by['What are your salary expectations?'].route, 'owner')
  const sql = p.requirements.find((r) => r.text === 'Experience with SQL')
  assert.equal(sql.level, 0.5)
  assert.match(sql.level_from, /Nice to have/)
  assert.equal(p.lead, 'achievement/acme#built')
  const leadPieces = p.pieces.filter((x) => x.details.includes(p.lead) || x.lead === p.lead)
  assert.equal(leadPieces.length, 1)
  assert.equal(leadPieces[0].route, 'bank')
})

test('slice 11: the 150-word question gets a budget of 2, and allowed holds no unrelated detail', () => {
  const root = campaign()
  const p = draftPlan(root, APP)
  const tell = p.pieces.find((x) => x.question === 'Tell us about a time you built something')
  assert.equal(tell.limit.max, 150)
  assert.equal(tell.budget, 2)
  const build = p.pieces.find((x) => x.question === 'Build reliable systems')
  assert.ok(!build.allowed.includes('achievement/acme#sql'))
  const why = p.pieces.find((x) => x.question === 'Why do you want to work here?')
  assert.ok(why.details.includes('achievement/acme#built'))
})

test('slice 11: the plan is a draft-plan record after the score', () => {
  const root = campaign()
  const r = saveDraftPlan(root, APP, { model: 'deepseek-flash' })
  assert.equal(r.record.step, 'draft-plan')
  assert.equal(r.record.after.score, r.record.after.score)
  assert.ok(existsSync(join(root, 'campaign', 'applications', APP, 'draft', 'plan.json')))
  const rec = JSON.parse(readFileSync(join(root, 'campaign', 'applications', APP, 'draft', 'plan.json'), 'utf8'))
  assert.equal(rec.step, 'draft-plan')
  assert.equal(rec.data.lead, 'achievement/acme#built')
})

// Plan 053a slice 3: no kind of work has a head start, and Hax can settle what leads.
/** The same campaign with these requirements and details in place of its own. */
function withWork({ details, requirements, posting = null, extra = {} }) {
  const root = campaign()
  const file = join(root, TEST_MODEL)
  const model = JSON.parse(readFileSync(file, 'utf8'))
  const obj = (id, values) => ({ id, values, meta: { default: { source: 'source/x', status: 'user_reported', usage: 'usable' } }, history: [] })
  model.objects['project/own'] = obj('project/own', { name: 'Own project' })
  for (const [id, of, d] of details) (model.objects[id] ??= obj(id, { of, details: [] })).values.details.push({ themes: ['data'], skills: [], ...d })
  Object.assign(model.objects, Object.fromEntries(Object.entries(extra).map(([id, v]) => [id, obj(id, v)])))
  writeFileSync(file, JSON.stringify(model))
  if (posting) writeFileSync(join(root, 'campaign', 'applications', APP, 'posting.md'), posting)
  const at = (ts) => ({ by: 'agent', model: 'deepseek-flash', ts })
  writeRecord(root, APP, 'evidence', { profile: 'analysis', requirements: requirements.map((r) => ({ floor: false, state: 'met', ...r })), duties: [] }, at('2026-12-11T18:00:40Z'))
  writeRecord(root, APP, 'score', { class: 'career', profile: 'analysis', score: 70, verdict: 'APPLY', parts: { E: { points: 35 }, S: { points: 15 }, P: { points: 15 }, Q: { points: 5 }, K: { points: 0 } }, review_required: false, open_questions: [], weights_version: 'w' }, at('2026-12-11T18:00:50Z'))
  return root
}
const PAID = ['achievement/paid', 'experience/acme', { key: 'ran', text: 'Kept 40 staff records in order.', in_production: true, used_by: 'business', measured: '40 records', numbers: ['40'] }]
const OWN = ['achievement/own', 'project/own', { key: 'made', text: 'Kept a public record in order.', used_by: 'nobody_yet' }]

test('053a: the kind of work adds nothing, so the advert decides and not production, users, numbers or lead_with', () => {
  for (const order of [[PAID, OWN], [OWN, PAID]]) {
    const cites = order.map(([id, , d]) => `${id}#${d.key}`)
    const p = draftPlan(withWork({ details: [PAID, OWN], requirements: [{ text: 'Build reliable systems', cites }] }), APP)
    assert.equal(p.lead, cites[0], 'two that answer the same thing: the one named first, whichever it is')
    assert.equal(new Set(p.lead_choices.map((c) => c.path)).size, 2)
  }
  const p = draftPlan(withWork({ details: [PAID, OWN], requirements: [{ text: 'Build reliable systems', cites: ['achievement/own#made'] }, { text: 'Experience with SQL', cites: ['achievement/paid#ran'] }] }), APP)
  assert.equal(p.lead, 'achievement/own#made', 'the one that answers the essential requirement, not the paid one')
})

test('053a: Hax picks what leads from the work that answers an essential requirement, and says why', () => {
  const root = withWork({ details: [PAID, OWN], requirements: [{ text: 'Build reliable systems', cites: ['achievement/paid#ran', 'achievement/own#made'] }, { text: 'Experience with SQL', cites: ['achievement/acme#sql'] }] })
  const p = draftPlan(root, APP, { cover: true })
  assert.equal(p.lead_by, 'the advert')
  assert.deepEqual(p.lead_choices.map((c) => [c.path, c.work]), [['achievement/paid#ran', 'experience/acme'], ['achievement/own#made', 'project/own']])
  assert.equal(p.lead_choices[1].says, 'Kept a public record in order.')
  assert.deepEqual(p.lead_choices[1].answers, ['Build reliable systems'])
  const mine = draftPlan(root, APP, { cover: true, lead: 'achievement/own#made', lead_why: 'They can open it for themselves.' })
  assert.equal(mine.lead, 'achievement/own#made')
  assert.equal(mine.lead_by, 'Hax')
  assert.equal(mine.lead_why, 'They can open it for themselves.')
  const cover = mine.pieces.find((x) => x.kind === 'cover')
  assert.equal(cover.lead, 'achievement/own#made', 'the check on the letter follows the choice')
  assert.equal(cover.details[0], 'achievement/own#made')
  assert.throws(() => draftPlan(root, APP, { lead: 'achievement/own#made' }), /lead_why/)
  assert.throws(() => draftPlan(root, APP, { lead: 'achievement/acme#sql', lead_why: 'I like it.' }), /achievement\/paid#ran/)
})

test('053a: a letter leads with work, never with a right to work or a check', () => {
  const root = withWork({ details: [OWN], requirements: [{ text: 'Build reliable systems', cites: ['person/right-to-work.public_wording', 'achievement/own#made'] }] })
  assert.equal(draftPlan(root, APP).lead, 'achievement/own#made')
  const none = withWork({ details: [], requirements: [{ text: 'Build reliable systems', cites: ['person/right-to-work.public_wording'] }] })
  const p = draftPlan(none, APP, { cover: true })
  assert.equal(p.lead, null)
  assert.deepEqual(p.lead_choices, [])
  assert.ok(p.pieces.every((x) => !x.lead))
})

test('053a: a letter in the chat to a saved role is shown the work that could open it, until one is chosen with a reason', async () => {
  const { letterReview } = await import('../lib/letter-check.mjs')
  const cites = ['achievement/paid#ran', 'achievement/own#made']
  const root = withWork({ details: [PAID, OWN], requirements: [{ text: 'Build reliable systems', cites }] })
  const ask = (more) => letterReview(root, { text: 'I built the system.', app_id: APP, ...more })
  const shown = ask({})
  assert.ok(new Set(shown.lead_choices.map((c) => c.work)).size > 1)
  assert.match(shown.problems.join(' '), /lead_why/)
  assert.deepEqual(ask({ lead: shown.lead_choices[0].path, lead_why: 'They worry it has never run for real users.' }).problems, [])
  assert.match(ask({ lead: shown.lead_choices[0].path }).problems.join(' '), /lead_why is needed/)
})

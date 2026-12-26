// Plan 015 slice 9: the commit, the cutover and the page. Written before the code.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { writePerson, TEST_MODEL } from './helpers.mjs'
import { writeRecord, readChain } from '../lib/assess/records.mjs'
import { saveScore } from '../lib/assess/score.mjs'
import { saveAgainst, againstCandidates } from '../lib/assess/against.mjs'
import { reviewBrief, saveReview } from '../lib/assess/review.mjs'
import { commitAssessment, overrideAssessment, verifyAssess, assessSha } from '../lib/assess/commit.mjs'
import { append, validate, check, readTimeline } from '../lib/timeline.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })

const assess = {
  version: 1, thresholds: { apply: 60, maybe: 45 },
  pay: { target_min: 50000, acceptable_min: 45000, target_max: 60000, too_good_hourly: 40 },
  target_titles: ['AI Engineer'], title_words_ignored: ['ai'], review_from: 70, why: 'test',
}

function campaign() {
  const root = mkdtempSync(join(tmpdir(), 'hj-assess-commit-'))
  made.push(root)
  writePerson(root)
  const obj = (id, values) => ({ id, values, meta: { default: { source: 'source/x', status: 'user_reported', usage: 'usable' } }, history: [] })
  const objects = {
    'experience/acme': obj('experience/acme', { title: 'Engineer', employer: 'Acme' }),
    'achievement/acme': obj('achievement/acme', { of: 'experience/acme', details: [{ key: 'report', text: 'Built the reports.', themes: ['data'], skills: [] }] }),
    'preference/shifts': obj('preference/shifts', { preferred: [['22:00', '05:00'], ['06:00', '15:00']], late: [], held: [] }),
  }
  writeFileSync(join(root, TEST_MODEL), JSON.stringify({ schema: 'hax.model/3', revision: 18, themes: [], objects, changes: [] }))
  mkdirSync(join(root, 'campaign', 'cv'), { recursive: true })
  writeFileSync(join(root, 'campaign', 'cv', 'office.md'), '# CV\n')
  writeFileSync(join(root, 'campaign', 'profiles.json'), JSON.stringify({
    schema: 'hax.profiles/1', gates: {}, out_of_scope: [],
    profiles: [{ id: 'llm-applications', name: 'AI', kind: 'office', covers: ['AI Engineer'], themes: [], lead_with: ['experience/acme'], cv: ['office.md'] }],
    assess,
  }, null, 1))
  return root
}

const facts = () => ({
  employer: { name: 'Acme' }, title: 'Chef',
  duties: [{ text: 'Build.', type: 'build', lexicon: ['build'] }],
  requirements: [{ text: 'Cook well' }, { text: 'Build reports' }],
  entry_bar: { quote: null, value: 'none', lexicon: 'none' },
  pay: { quote: null, min: null, max: null, unit: null }, hours: { quote: null, per_week: null },
  schedule: { quote: null, shifts: [], rota: false }, contract: { quote: null, value: 'permanent' },
  workplace: { quote: null, value: 'on-site', site: 'office' }, place: { quote: null, city: 'London' },
  travel_away: { quote: null, value: 'none' }, process: { quote: null, unpaid_task_hours: null },
  reviews: { quote: null, count_quote: null, rating: null, count: null }, needs_second: [], unused_signals: [],
})

const ID = '2026-12-11-commit-role'
function chain(root) {
  const dir = join(root, 'campaign', 'applications', ID, 'assess')
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(root, 'campaign', 'applications', ID, 'posting.md'), '# Posting\n\nSource: https://example.com/job/1\n\n---\n\nBuild reports.\n')
  const at = (ts) => ({ by: 'agent', model: 'deepseek-flash', ts })
  writeRecord(root, ID, 'facts', facts(), at('2026-12-11T18:00:00Z'))
  writeRecord(root, ID, 'legitimacy', { verdict: 'pass', class_hint: null, rules: [{ id: 'employer_unconfirmed', result: 'pass', evidence: 'confirmed' }], failed: [], flags: [], source: { verdict: 'verified', rules: [] } }, at('2026-12-11T18:00:10Z'))
  writeRecord(root, ID, 'class', { class: 'career' }, at('2026-12-11T18:00:20Z'))
  writeRecord(root, ID, 'gates', { verdict: 'pass', gates: [], open_questions: [], stopped_at: null, form: 'not read' }, at('2026-12-11T18:00:30Z'))
  writeRecord(root, ID, 'evidence', { profile: 'llm-applications', requirements: [
    { text: 'Cook well', floor: false, state: 'missing', cites: [], missing: 'no cooking' },
    { text: 'Build reports', floor: false, state: 'partial', cites: ['achievement/acme#report'], missing: 'not at scale' },
  ], duties: [] }, at('2026-12-11T18:00:40Z'))
  saveScore(root, ID, { model: 'deepseek-flash' })
  const score = JSON.parse(readFileSync(join(dir, 'score.json'), 'utf8')).data
  const legitimacy = JSON.parse(readFileSync(join(dir, 'legitimacy.json'), 'utf8')).data
  const gates = JSON.parse(readFileSync(join(dir, 'gates.json'), 'utf8')).data
  const { candidates } = againstCandidates(score, legitimacy, gates)
  const reasons = candidates.slice(0, 3).map((c) => ({ text: c.text, fact: c.id }))
  saveAgainst(root, ID, { reasons }, { model: 'deepseek-flash' })
}

test('slice 9: a complete chain commits a role/scored line and writes assess.md', () => {
  const root = campaign()
  chain(root)
  const r = commitAssessment(root, ID, { foundVia: 'feed:ashby', model: 'deepseek-flash' })
  assert.equal(r.line.event, 'role/scored')
  assert.equal(r.line.app_id, ID)
  assert.equal(r.line.assess_sha, assessSha(root, ID))
  assert.equal(r.line.class, 'career')
  assert.equal(r.line.parts.E, 9)
  assert.match(readFileSync(join(root, 'campaign', 'applications', ID, 'assess.md'), 'utf8'), /# Assessment/)
  assert.equal(readTimeline(join(root, 'campaign', 'timeline.jsonl')).events.length, 1)
  assert.equal(verifyAssess(root, r.line), true)
  const after = readChain(root, ID)
  assert.equal(after.steps.find((s) => s.step === 'commit').state, 'ok')
  assert.equal(after.next, null)
  assert.equal(after.ok, true)
  // A later draft record shares the ledger; the commit line still names the assessment it came from.
  writeRecord(root, ID, 'draft-plan', { pieces: [] }, { model: 'deepseek-flash' })
  assert.equal(readChain(root, ID).steps.find((s) => s.step === 'commit').state, 'ok')
})

test('slice 9: a hand-typed role/scored after the cutover is refused, and a correction by an agent too', () => {
  const root = campaign()
  chain(root)
  const line = { ts: '2026-12-11T19:00:00Z', event: 'role/scored', app_id: ID, campaign_id: 'c1', model_revision: 18, by: 'agent', model: 'deepseek-flash', company: 'Acme', role: 'Chef', url: 'https://example.com/job/1', first_seen_at: '2026-12-11', verdict: 'APPLY', score: 99, found_via: 'feed:ashby' }
  assert.match(validate(line, 'c1', { assessFrom: '2026-12-11T00:00:00Z' }).join('\n'), /assess_sha is required/)
  assert.throws(() => append(join(root, 'campaign', 'timeline.jsonl'), line, { campaignId: 'c1', assessFrom: '2026-12-11T00:00:00Z', verifyAssess: (x) => verifyAssess(root, x) }), /assess_sha is required/)
  const fix = { ts: '2026-12-11T19:01:00Z', event: 'timeline/corrected', app_id: ID, campaign_id: 'c1', model_revision: 18, by: 'agent', model: 'deepseek-flash', corrects_ts: line.ts, corrects_event: 'role/scored', reason: 'oops', set: { score: 10 } }
  assert.match(validate(fix, 'c1', { assessFrom: '2026-12-11T00:00:00Z' }).join('\n'), /must be by owner/)
  const owner = { ...fix, by: 'owner', model: 'owner' }
  assert.deepEqual(validate(owner, 'c1', { assessFrom: '2026-12-11T00:00:00Z' }), [])
})

test('slice 9: a stale chain, an edited score or changed weights are refused at commit', () => {
  const root = campaign()
  chain(root)
  writeFileSync(join(root, 'campaign', 'applications', ID, 'posting.md'), '# Posting\n\nSource: https://example.com/job/1\n\n---\n\nChanged.\n')
  assert.throws(() => commitAssessment(root, ID, { foundVia: 'feed:ashby', model: 'deepseek-flash' }), /stale|facts is stale/)
  const root2 = campaign()
  chain(root2)
  const dir = join(root2, 'campaign', 'applications', ID, 'assess')
  const score = JSON.parse(readFileSync(join(dir, 'score.json'), 'utf8'))
  score.data.score = 99
  writeFileSync(join(dir, 'score.json'), JSON.stringify(score, null, 2) + '\n')
  assert.throws(() => commitAssessment(root2, ID, { foundVia: 'feed:ashby', model: 'deepseek-flash' }), /score.json was not made|unlogged|stale/)
  const root3 = campaign()
  chain(root3)
  const profilesFile = join(root3, 'campaign', 'profiles.json')
  const profiles = JSON.parse(readFileSync(profilesFile, 'utf8'))
  profiles.assess.thresholds.apply = 50
  writeFileSync(profilesFile, JSON.stringify(profiles, null, 1))
  assert.throws(() => commitAssessment(root3, ID, { foundVia: 'feed:ashby', model: 'deepseek-flash' }), /score.json was not made|does not match/)
})

test('slice 9: the owner override is accepted without a chain, and timeline check flags a cutover line without assess_sha', () => {
  const root = campaign()
  mkdirSync(join(root, 'campaign', 'applications', ID, 'assess'), { recursive: true })
  writeFileSync(join(root, 'campaign', 'applications', ID, 'posting.md'), '# Posting\n\nSource: https://example.com/job/1\n\n---\n\nBuild.\n')
  const r = overrideAssessment(root, ID, { verdict: 'APPLY', words: 'apply to this' })
  assert.equal(r.line.by, 'owner')
  assert.equal(r.line.override, true)
  assert.equal(r.line.owner_words, 'apply to this')
  const tl = join(root, 'campaign', 'timeline.jsonl')
  writeFileSync(tl, JSON.stringify({ ts: '2026-12-11T19:00:00Z', event: 'role/scored', app_id: ID, campaign_id: 'c1', model_revision: 18, by: 'agent', model: 'deepseek-flash', company: 'Acme', role: 'Chef', url: 'https://example.com/job/1', first_seen_at: '2026-12-11', verdict: 'APPLY', score: 99, found_via: 'feed:ashby' }) + '\n')
  const c = check(tl, 'c1', { assessFrom: '2026-12-11T00:00:00Z' })
  assert.equal(c.errors.length, 1)
  assert.match(c.errors[0].error, /assess_sha is required/)
})
test('slice 9: the against needs three reasons on the candidate facts, and a disagreeing review caps an APPLY at MAYBE', () => {
  const root = campaign()
  const strong = '2026-12-11-strong-role'
  const dir = join(root, 'campaign', 'applications', strong, 'assess')
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(root, 'campaign', 'applications', strong, 'posting.md'), '# Posting\n\nSource: https://example.com/strong\n\n---\n\nBuild reports.\n')
  const at = (ts) => ({ by: 'agent', model: 'deepseek-flash', ts })
  const f = facts()
  f.title = 'AI Engineer'
  f.pay = { quote: '£50,000 a year', min: 50000, max: 50000, unit: 'year' }
  f.reviews = { quote: '4.0', count_quote: '20 ratings', rating: 4, count: 20 }
  writeRecord(root, strong, 'facts', f, at('2026-12-11T18:00:00Z'))
  writeRecord(root, strong, 'legitimacy', { verdict: 'pass', class_hint: null, rules: [{ id: 'employer_unconfirmed', result: 'pass', evidence: 'confirmed' }], failed: [], flags: [] }, at('2026-12-11T18:00:10Z'))
  writeRecord(root, strong, 'class', { class: 'career' }, at('2026-12-11T18:00:20Z'))
  writeRecord(root, strong, 'gates', { verdict: 'pass', gates: [], open_questions: [], stopped_at: null, form: 'not read' }, at('2026-12-11T18:00:30Z'))
  writeRecord(root, strong, 'evidence', { profile: 'llm-applications', requirements: [{ text: 'Build reports', floor: false, state: 'met', cites: ['achievement/acme#report'] }], duties: [] }, at('2026-12-11T18:00:40Z'))
  const s = saveScore(root, strong, { model: 'deepseek-flash' })
  assert.equal(s.data.verdict, 'APPLY')
  assert.equal(s.data.review_required, true)
  const { candidates, largest } = againstCandidates(s.data, JSON.parse(readFileSync(join(dir, 'legitimacy.json'), 'utf8')).data, JSON.parse(readFileSync(join(dir, 'gates.json'), 'utf8')).data)
  assert.ok(largest)
  assert.throws(() => saveAgainst(root, strong, { reasons: [{ text: 'a', fact: 'nope' }, { text: 'b', fact: candidates[1].id }, { text: 'c', fact: candidates[2].id }] }, { model: 'deepseek-flash' }), /largest negative|must be one of the candidates/)
  const reasons = [candidates[0], candidates[1], candidates[2]].map((c) => ({ text: c.text, fact: c.id }))
  saveAgainst(root, strong, { reasons }, { model: 'deepseek-flash' })
  const brief = reviewBrief(root, strong)
  assert.match(brief, /advocate/)
  saveReview(root, strong, { verdict: 'disagree', notes: 'the role is not what it says', reviewer: 'deepseek-flash, fresh context', model: 'deepseek-flash' })
  const r = commitAssessment(root, strong, { foundVia: 'feed:ashby', model: 'deepseek-flash' })
  assert.equal(r.line.verdict, 'MAYBE')
})

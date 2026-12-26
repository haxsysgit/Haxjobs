// Plan 037 S0: the profile kind for an uncertain class follows a clear route pick, and a clear route-kind mismatch
// cannot pass silently through evidence, score or commit.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { writePerson, TEST_MODEL } from './helpers.mjs'
import { writeRecord } from '../lib/assess/records.mjs'
import { checkEvidence, saveEvidence, routeKind } from '../lib/assess/evidence.mjs'
import { loadProfiles } from '../lib/profile.mjs'
import { saveScore, asScoreText } from '../lib/assess/score.mjs'
import { saveAgainst, againstCandidates } from '../lib/assess/against.mjs'
import { verifyAssess, commitAssessment } from '../lib/assess/commit.mjs'

const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })

const assess = {
  version: 1, thresholds: { apply: 60, maybe: 45 },
  pay: { target_min: 50000, acceptable_min: 45000, target_max: 60000, too_good_hourly: 40 },
  target_titles: ['AI Engineer'], title_words_ignored: ['ai'], review_from: 70, why: 'test',
}

const OFFICE = {
  id: 'software', name: 'Software', kind: 'office', covers: ['AI Engineer', 'Software Engineer'], themes: [],
  lead_with: ['experience/officework'], cv: ['office.md'], signals: ['software', 'python', 'backend'], strong_signals: ['llm', 'agent'],
}
const CLEANING = {
  id: 'cleaning', name: 'Cleaning', kind: 'hands_on', covers: ['Cleaner', 'Cleaning Operative'], themes: [],
  lead_with: ['experience/cleaning'], cv: ['hands.md'], signals: ['clean', 'cleaning', 'floor'], strong_signals: ['cleaning', 'hygiene'],
}
const GATES = { hands_on: { min_hours_per_week: 20, min_hourly_rate_gbp: 14, zero_hour_contract: 'refuse', licence: 'name_missing', why: 'test' } }

function campaign(profiles = [OFFICE, CLEANING]) {
  const root = mkdtempSync(join(tmpdir(), 'hj-assess-kind-'))
  made.push(root)
  writePerson(root)
  const obj = (id, values) => ({ id, values, meta: { default: { source: 'source/x', status: 'user_reported', usage: 'usable' } }, history: [] })
  const objects = {
    'experience/officework': obj('experience/officework', { title: 'AI Engineer', employer: 'Acme' }),
    'experience/cleaning': obj('experience/cleaning', { title: 'Cleaner', employer: 'Acme Facilities' }),
    'achievement/officework': obj('achievement/officework', { of: 'experience/officework', details: [
      { key: 'agent', text: 'Built an LLM agent used in production.', themes: ['llm-applications', 'production'], skills: [] },
    ] }),
    'achievement/cleaning': obj('achievement/cleaning', { of: 'experience/cleaning', details: [
      { key: 'dbs', text: 'Holds a DBS check for cleaning work.', themes: [], skills: [] },
    ] }),
  }
  writeFileSync(join(root, TEST_MODEL), JSON.stringify({ schema: 'hax.model/3', revision: 18, themes: [], objects, changes: [] }))
  mkdirSync(join(root, 'campaign', 'cv'), { recursive: true })
  writeFileSync(join(root, 'campaign', 'cv', 'office.md'), '# CV\n')
  writeFileSync(join(root, 'campaign', 'cv', 'hands.md'), '# CV\n')
  writeFileSync(join(root, 'campaign', 'profiles.json'), JSON.stringify({
    schema: 'hax.profiles/1', gates: GATES, out_of_scope: [], profiles, assess,
  }, null, 1))
  return root
}

const baseFacts = (over = {}) => ({
  employer: { name: 'Acme', website: 'https://acme.example', domain: 'acme.example' },
  title: 'Cleaning Operative VA136',
  duties: [],
  requirements: [{ text: 'Experience cleaning offices' }],
  entry_bar: { quote: null, value: 'none', lexicon: null },
  pay: { quote: null, min: null, max: null, unit: null },
  hours: { quote: null, per_week: null },
  schedule: { quote: null, shifts: [], rota: false },
  contract: { quote: null, value: 'permanent' },
  workplace: { quote: null, value: 'on-site', kind: 'office', site: 'office', city: 'London' },
  place: { quote: null, city: 'London' },
  location: { city: 'London' },
  travel_away: { quote: null, value: 'none' },
  process: { quote: null, unpaid_task_hours: null },
  reviews: { quote: null, count_quote: null, rating: null, count: null },
  needs_second: [],
  unused_signals: [],
  ...over,
})

const CLEANING_POSTING = '# Posting\n\nSource: https://example.com/clean\n\n---\n\nCleaning Operative VA136. Clean the offices, vacuuming, mopping and waste bins as part of the cleaning team. Early morning shift; hygiene and COSHH standards. Cleaning experience preferred.\n'
const OFFICE_POSTING = '# Posting\n\nSource: https://example.com/office\n\n---\n\nAI Engineer. Build LLM agents and backend software in Python. Work with the software team on production agents.\n'
const GENERAL_POSTING = '# Posting\n\nSource: https://example.com/general\n\n---\n\nGeneral Assistant. Duties as assigned.\n'

const at = (ts) => ({ by: 'agent', model: 'deepseek-flash', ts })
let n = 0
/** Writes facts, legitimacy, class and gates for one role; evidence is optional and written directly when given. */
function role(root, { posting, cls, facts = {}, evidence = null }) {
  const id = '2026-12-11-kind-' + (++n)
  const dir = join(root, 'campaign', 'applications', id, 'assess')
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(root, 'campaign', 'applications', id, 'posting.md'), posting)
  writeRecord(root, id, 'facts', baseFacts(facts), at('2026-12-11T18:00:00Z'))
  writeRecord(root, id, 'legitimacy', { verdict: 'pass', class_hint: null, rules: [{ id: 'employer_unconfirmed', result: 'pass', evidence: 'confirmed' }], failed: [], flags: [] }, at('2026-12-11T18:00:10Z'))
  writeRecord(root, id, 'class', { class: cls }, at('2026-12-11T18:00:20Z'))
  writeRecord(root, id, 'gates', { verdict: 'pass', gates: [], open_questions: [], stopped_at: null, form: 'not read' }, at('2026-12-11T18:00:30Z'))
  if (evidence) writeRecord(root, id, 'evidence', evidence, at('2026-12-11T18:00:40Z'))
  return id
}

const evidenceInput = (text, cites = ['achievement/cleaning#dbs']) => ({ requirements: [{ text, cites, state: 'met' }] })

test('037 S0: an uncertain cleaning posting follows the clear route to cleaning and the hands-on pool', () => {
  const root = campaign()
  const id = role(root, { posting: CLEANING_POSTING, cls: 'uncertain' })
  const r = checkEvidence(root, id, evidenceInput('Experience cleaning offices'))
  assert.deepEqual(r.problems, [])
  assert.equal(r.data.class, 'uncertain')
  assert.equal(r.data.kind, 'hands_on')
  assert.equal(r.data.profile, 'cleaning')
  assert.equal(r.data.coverage.cleaning, 1)
  assert.ok(!('software' in r.data.coverage), 'the routed pool is hands-on; the office profile is not scored')
})

test('037 S0: an uncertain posting with no clear route considers both pools and coverage decides', () => {
  const root = campaign()
  // No profile word in the title or body: the route has no pick, so the cleaning evidence picks cleaning.
  const cleaning = role(root, { posting: GENERAL_POSTING, cls: 'uncertain', facts: { title: 'General Assistant' } })
  const a = checkEvidence(root, cleaning, evidenceInput('Experience cleaning offices'))
  assert.deepEqual(a.problems, [])
  assert.equal(a.data.kind, 'hands_on')
  assert.equal(a.data.profile, 'cleaning')
  assert.equal(a.data.coverage.software, 0)
  // The same no-pick route with office evidence picks the office profile from the other pool.
  const office = role(root, { posting: GENERAL_POSTING, cls: 'uncertain', facts: { title: 'General Assistant', requirements: [{ text: 'Build LLM agents' }] } })
  const b = checkEvidence(root, office, evidenceInput('Build LLM agents', ['achievement/officework#agent']))
  assert.deepEqual(b.problems, [])
  assert.equal(b.data.kind, 'office')
  assert.equal(b.data.profile, 'software')
  assert.equal(b.data.coverage.cleaning, 0)
})

test('037 S0: a career role keeps its office profile on a clear office route', () => {
  const root = campaign()
  const id = role(root, { posting: OFFICE_POSTING, cls: 'career', facts: { title: 'AI Engineer', requirements: [{ text: 'Build LLM agents' }] }, evidence: null })
  const r = checkEvidence(root, id, evidenceInput('Build LLM agents', ['achievement/officework#agent']))
  assert.deepEqual(r.problems, [])
  assert.equal(r.data.class, 'career')
  assert.equal(r.data.kind, 'office')
  assert.equal(r.data.profile, 'software')
  assert.ok(!('cleaning' in r.data.coverage))
})

test('037 S0: a clear route-kind mismatch is refused at evidence', () => {
  const root = campaign()
  // Career class keeps the office pool while the cleaning route clearly picks a hands-on profile.
  const career = role(root, { posting: CLEANING_POSTING, cls: 'career' })
  const a = checkEvidence(root, career, evidenceInput('Experience cleaning offices'))
  assert.equal(a.data, null)
  assert.match(a.problems.join('\n'), /route clearly picks cleaning \(hands-on, score .* against .* for the best office profile\), but the profile is software \(office\)/)

  // Hands-on class keeps the hands-on pool while the AI route clearly picks an office profile.
  const hands = role(root, { posting: OFFICE_POSTING, cls: 'hands-on', facts: { title: 'AI Engineer', requirements: [{ text: 'Build LLM agents' }] } })
  const b = checkEvidence(root, hands, evidenceInput('Build LLM agents', ['achievement/officework#agent']))
  assert.equal(b.data, null)
  assert.match(b.problems.join('\n'), /route clearly picks software \(office, score .* against .* for the best hands-on profile\), but the profile is cleaning \(hands-on\)/)
})

test('037 S0: a close cross-kind route is not treated as a clear mismatch', () => {
  const root = campaign([
    { id: 'alpha', name: 'Alpha', kind: 'hands_on', covers: ['Operator'], themes: [], lead_with: ['experience/cleaning'], cv: ['hands.md'], signals: ['operator'] },
    { id: 'beta', name: 'Beta', kind: 'office', covers: ['Data Analyst'], themes: [], lead_with: ['experience/officework'], cv: ['office.md'], signals: ['data'] },
  ])
  const posting = '# Posting\n\nSource: https://example.com/tie\n\n---\n\nData Analyst Operator. Carry out the work.\n'
  const id = role(root, { posting, cls: 'career', facts: { title: 'Data Analyst Operator', requirements: [{ text: 'Build LLM agents' }] } })
  // Both profiles score 7: the route picks alpha but calls it close, so the career class keeps office profile beta.
  const routed = routeKind(loadProfiles(root), { title: 'Data Analyst Operator', text: posting })
  assert.equal(routed.pick, 'alpha')
  assert.equal(routed.pickKind, 'hands_on')
  assert.equal(routed.close, true)
  assert.equal(routed.clear, false)
  const r = checkEvidence(root, id, { requirements: [{ text: 'Build LLM agents', cites: ['achievement/officework#agent'], state: 'met' }] })
  assert.deepEqual(r.problems, [])
  assert.equal(r.data.profile, 'beta')
  assert.equal(r.data.kind, 'office')
})

test('037 S0: a stale clear mismatch is flagged at score, refused at commit, and cleared by redoing evidence', () => {
  const root = campaign()
  const id = role(root, {
    posting: CLEANING_POSTING,
    cls: 'uncertain',
    evidence: {
      class: 'uncertain', kind: 'office', profile: 'software',
      coverage: { software: 0 }, close: ['software'],
      requirements: [{ text: 'Experience cleaning offices', floor: false, state: 'met', cites: ['achievement/officework#agent'], missing: null }],
      duties: [], floor_disagreements: [],
    },
  })
  const s = saveScore(root, id, { model: 'deepseek-flash' })
  assert.equal(s.data.profile, 'software')
  assert.equal(s.data.profile_mismatch.route_pick, 'cleaning')
  assert.equal(s.data.profile_mismatch.profile_kind, 'office')
  assert.match(asScoreText(s), /warning: .*route clearly picks cleaning/)

  const dir = join(root, 'campaign', 'applications', id, 'assess')
  const legitimacy = JSON.parse(readFileSync(join(dir, 'legitimacy.json'), 'utf8')).data
  const gates = JSON.parse(readFileSync(join(dir, 'gates.json'), 'utf8')).data
  const reasons = (score) => againstCandidates(score, legitimacy, gates).candidates.slice(0, 3).map((c) => ({ text: c.text, fact: c.id }))
  saveAgainst(root, id, { reasons: reasons(s.data) }, { model: 'deepseek-flash' })

  assert.throws(() => verifyAssess(root, { event: 'role/scored', app_id: id }), /route clearly picks cleaning/)
  assert.throws(() => commitAssessment(root, id, { foundVia: 'feed:eploy', model: 'deepseek-flash' }), /route clearly picks cleaning.*nothing written/)

  // Redo the evidence through the fixed path: it selects cleaning, the score is clean and the commit goes through.
  saveEvidence(root, id, evidenceInput('Experience cleaning offices'), { model: 'deepseek-flash' })
  const s2 = saveScore(root, id, { model: 'deepseek-flash' })
  assert.equal(s2.data.profile, 'cleaning')
  assert.equal(s2.data.profile_mismatch, null)
  saveAgainst(root, id, { reasons: reasons(s2.data) }, { model: 'deepseek-flash' })
  const committed = commitAssessment(root, id, { foundVia: 'feed:eploy', model: 'deepseek-flash' })
  assert.equal(committed.line.profile, 'cleaning')
  assert.equal(committed.line.class, 'uncertain')
})

test('037: a clear title route wins a competitive profile over a slightly higher evidence coverage', () => {
  const ANALYSIS = { id: 'analysis', name: 'Analysis', kind: 'office', covers: ['Business Analyst'], themes: [], lead_with: ['experience/analysis'], cv: ['office.md'], signals: ['analysis', 'stakeholder'], strong_signals: [] }
  const OFFICE2 = { ...OFFICE, lead_with: ['experience/officework'] }
  const root = campaign([OFFICE2, ANALYSIS])
  const modelPath = join(root, TEST_MODEL)
  const model = JSON.parse(readFileSync(modelPath, 'utf8'))
  model.objects['experience/analysis'] = { id: 'experience/analysis', values: { title: 'Business Analyst', employer: 'Acme' }, meta: { default: { source: 'source/x', status: 'user_reported', usage: 'usable' } }, history: [] }
  model.objects['achievement/analysis'] = { id: 'achievement/analysis', values: { of: 'experience/analysis', details: [{ key: 'work', text: 'Analysed stakeholder requirements for an AI prototype.', themes: ['analysis'], skills: [] }] }, meta: { default: { source: 'source/x', status: 'user_reported', usage: 'usable' } }, history: [] }
  writeFileSync(modelPath, JSON.stringify(model))
  const reqs = Array.from({ length: 9 }, (_, i) => ({ text: `Requirement ${i + 1}: deliver the AI solution work` }))
  const id = role(root, { posting: OFFICE_POSTING, cls: 'career', facts: { title: 'AI Solution Engineer', requirements: reqs } })
  const input = { requirements: reqs.map((r, i) => ({ text: r.text, cites: i < 8 ? ['achievement/officework#agent', 'achievement/analysis#work'] : ['achievement/analysis#work'], state: 'met' })) }
  const r = checkEvidence(root, id, input)
  assert.deepEqual(r.problems, [])
  assert.equal(r.data.profile, 'software', 'the title route picks the AI/software family; analysis coverage 1.0 vs 0.889 must not steal it')
  assert.ok(r.data.coverage.analysis > r.data.coverage.software, 'the test really has higher analysis coverage')
})

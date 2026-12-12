// Plan 015 slice 15: the CV plan and rewording. Written before the code.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { writePerson, TEST_MODEL } from './helpers.mjs'
import { writeRecord } from '../lib/assess/records.mjs'
import { buildCvPlan, parseCv } from '../lib/pack/cv-plan.mjs'
import { checkReword } from '../lib/pack/reword.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const APP = '2026-12-11-cv-role'
const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })

const CV = (bulletClaim) => ['# Test Person', '', 'London · test@example.com <!-- claims: person/contact.city -->', '', '## Profile', '', 'I build systems. <!-- claims: achievement/acme#built -->', '', '## Selected projects', '', '**Project A** <!-- claims: project/a.name -->', '- Did a thing. <!-- claims: ' + bulletClaim + ' -->', '', '## Experience', '', '**Engineer** <!-- claims: experience/acme.title -->', '- Wrote SQL. <!-- claims: achievement/acme#sql -->', '- Hobbies. <!-- claims: project/other.purpose -->', '', '## Skills', '', 'Python <!-- claims: skill/python -->', ''].join('\n')
const OTHER = ['# Test Person', '', 'London · test@example.com', '', '## Experience', '', '**Engineer** <!-- claims: experience/acme.title -->', '- Built the thing. <!-- claims: project/other.purpose -->', ''].join('\n')
const OTHER_BUILT = ['# Test Person', '', 'London · test@example.com', '', '## Experience', '', '**Engineer** <!-- claims: experience/acme.title -->', '- Built the thing. <!-- claims: achievement/acme#built -->', ''].join('\n')

function campaign() {
  const root = mkdtempSync(join(tmpdir(), 'hj-pack-cv-'))
  made.push(root)
  writePerson(root)
  writeFileSync(join(root, TEST_MODEL), JSON.stringify({ schema: 'hax.model/3', revision: 18, themes: [], objects: { 'experience/acme': { id: 'experience/acme', values: { title: 'Engineer' }, meta: { default: { source: 'source/x', status: 'user_reported', usage: 'usable' } }, history: [] } }, changes: [] }))
  mkdirSync(join(root, 'campaign', 'cv'), { recursive: true })
  writeFileSync(join(root, 'campaign', 'cv', 'office.md'), CV('achievement/acme#built'))
  writeFileSync(join(root, 'campaign', 'cv', 'other.md'), OTHER)
  writeFileSync(join(root, 'campaign', 'profiles.json'), JSON.stringify({ schema: 'hax.profiles/1', gates: {}, out_of_scope: [], profiles: [{ id: 'analysis', name: 'Analysis', kind: 'office', covers: ['Data Analyst'], themes: [], lead_with: ['experience/acme'], cv: ['office.md'] }], assess: { version: 1, thresholds: { apply: 60, maybe: 45 }, pay: { target_min: 50000, acceptable_min: 45000, target_max: 60000, too_good_hourly: 40 }, target_titles: ['AI Engineer'], title_words_ignored: ['ai'], review_from: 70, why: 't' } }, null, 1))
  const dir = join(root, 'campaign', 'applications', APP)
  mkdirSync(join(dir, 'assess'), { recursive: true })
  writeFileSync(join(dir, 'posting.md'), '# Posting\n\nSource: https://example.com/job\n\n---\n\nTitle: AI Engineer\n\nPython and SQL.\n')
  const at = (ts) => ({ by: 'agent', model: 'deepseek-flash', ts })
  writeRecord(root, APP, 'facts', { employer: { name: 'Acme' }, title: 'AI Engineer', duties: [], requirements: [], entry_bar: { quote: null, value: null, lexicon: null }, pay: { quote: null, min: null, max: null, unit: null }, hours: { quote: null, per_week: null }, schedule: { quote: null, shifts: [], rota: false }, contract: { quote: null, value: null }, workplace: { quote: null, value: null, site: null }, place: { quote: null, city: null }, travel_away: { quote: null, value: null }, process: { quote: null, unpaid_task_hours: null }, reviews: { quote: null, count_quote: null }, needs_second: [], unused_signals: [] }, at('2026-12-11T18:00:00Z'))
  writeRecord(root, APP, 'legitimacy', { verdict: 'pass', class_hint: null, rules: [], failed: [], flags: [] }, at('2026-12-11T18:00:10Z'))
  writeRecord(root, APP, 'class', { class: 'career' }, at('2026-12-11T18:00:20Z'))
  writeRecord(root, APP, 'gates', { verdict: 'pass', gates: [], open_questions: [], stopped_at: null, form: 'read' }, at('2026-12-11T18:00:30Z'))
  writeRecord(root, APP, 'evidence', { profile: 'analysis', requirements: [], duties: [] }, at('2026-12-11T18:00:40Z'))
  writeRecord(root, APP, 'score', { class: 'career', profile: 'analysis', score: 70, verdict: 'APPLY', parts: {}, review_required: false, open_questions: [], weights_version: 'w' }, at('2026-12-11T18:00:50Z'))
  const plan = { app_id: APP, profile: 'analysis', lead: 'achievement/acme#built', requirements: [{ text: 'Build reliable systems', cites: ['achievement/acme#built'], weight: 3 }, { text: 'SQL', cites: ['achievement/acme#sql'], weight: 1 }], pieces: [] }
  writeRecord(root, APP, 'draft-plan', plan, at('2026-12-11T18:01:00Z'))
  writeRecord(root, APP, 'draft-company', { facts: [] }, at('2026-12-11T18:01:10Z'))
  writeRecord(root, APP, 'draft-commit', { draft_sha: 'd', pieces: [], proposals: 0, read: null }, at('2026-12-11T18:01:20Z'))
  return { root, dir }
}

test('slice 15: a unit with no requirement detail is dropped, projects go first when they score more, skills and headline follow', () => {
  const { root } = campaign()
  const r = buildCvPlan(root, APP)
  assert.equal(r.data.projects_first, true)
  assert.ok(r.data.dropped.some((u) => /Hobbies/.test(u.text)))
  assert.ok(r.data.units.some((u) => /Did a thing/.test(u.text)))
  assert.ok(r.data.skills.includes('python'))
  assert.equal(r.data.headline, 'AI Engineer')
  assert.match(r.text, /## Selected projects[\s\S]*## Experience/)
})

test('slice 15: a unit from another base comes in only when it outscores its neighbours, and is listed', () => {
  const { root, dir } = campaign()
  writeFileSync(join(root, 'campaign', 'cv', 'other.md'), OTHER_BUILT)
  const plan = { app_id: APP, profile: 'analysis', lead: 'achievement/acme#built', requirements: [{ text: 'Build reliable systems', cites: ['achievement/acme#built'], weight: 2 }, { text: 'SQL', cites: ['achievement/acme#sql'], weight: 1 }], pieces: [] }
  const r = buildCvPlan(root, APP, { plan })
  assert.equal(r.data.imported, 1)
  assert.ok(r.data.units.some((u) => u.imported && /Built the thing/.test(u.text)))
  assert.equal(r.data.projects_first, false)
})

test('slice 15: the headline refuses Junior', () => {
  const { root, dir } = campaign()
  writeFileSync(join(dir, 'posting.md'), '# Posting\n\nSource: https://example.com/job\n\n---\n\nTitle: Junior AI Engineer\n\nPython.\n')
  assert.equal(buildCvPlan(root, APP).data.headline, null)
})

test('slice 15: a reword with a new number, a new technology, a lost meaning or no posting term is refused, and a good one passes', () => {
  const unit = { text: 'Built a system for the pharmacy.', raw: 'Built a system for the pharmacy. <!-- claims: achievement/acme#built -->', claims: ['achievement/acme#built'] }
  const plan = { requirements: [{ text: 'Build reliable systems with Python', cites: ['achievement/acme#built'], weight: 1 }] }
  assert.match(checkReword(unit, 'Built 3 systems for the pharmacy with Python.', plan).join('\n'), /adds the number 3/)
  assert.match(checkReword(unit, 'Built a Docker system for the pharmacy with Python.', plan).join('\n'), /adds the technology Docker/)
  assert.match(checkReword(unit, 'Did work.', plan).join('\n'), /adds none of the posting's terms/)
  assert.match(checkReword(unit, 'Built a Boots system for the pharmacy.', plan).join('\n'), /adds the name Boots/)
  assert.match(checkReword(unit, 'Built a pharmacy system.', plan).join('\n'), /adds none of the posting's terms/)
  assert.deepEqual(checkReword(unit, 'Built reliable systems for pharmacy.', plan), [])
  // A rewrite may change most of the wording: the claims carry the meaning, not the old words.
  assert.deepEqual(checkReword(unit, 'Delivered stock systems for pharmacy.', { requirements: [{ text: 'invoicing and stock systems for pharmacy' }] }), [])
})

test('slice 15: a profile paragraph is one unit, not one unit per line', () => {
  const units = parseCv('# Test Person\n\n## Profile\nPython and SQL engineer who builds systems.\nI model business state and keep it consistent.\n\n## Experience\n- Built it.\n', 'office.md')
  const profile = units.filter((u) => u.kind === 'profile')
  assert.equal(profile.length, 1)
  assert.match(profile[0].raw, /Python and SQL engineer[\s\S]*consistent\./)
})

test('slice 15: parseCv keeps the claims and the section of every line', () => {
  const units = parseCv(CV('achievement/acme#built'), 'office.md')
  assert.ok(units.some((u) => u.kind === 'header' && /Test Person/.test(u.text)))
  assert.ok(units.some((u) => u.kind === 'bullet' && u.claims.includes('achievement/acme#built')))
  assert.ok(units.some((u) => u.section === 'skills' && u.claims.includes('skill/python')))
})

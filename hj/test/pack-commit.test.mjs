// Plan 015 slice 16: one page, SEND.md, staged and sent. Written before the code.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { writePerson, TEST_MODEL } from './helpers.mjs'
import { writeRecord } from '../lib/assess/records.mjs'
import { fitOnePage, buildSend, commitPack, verifyPack, sendSha, packShow, cvProblems } from '../lib/pack/commit.mjs'
import { checkTailor } from '../lib/pack/tailor.mjs'
import { append, validate } from '../lib/timeline.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const APP = '2026-12-11-pack-role'
const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })

const units = [
  { id: 'u1', kind: 'header', text: '# Test Person', claims: [], score: 0, section: null },
  { id: 'u2', kind: 'education', text: 'BSc Something', claims: ['education/x.qualification'], score: 0, section: 'education' },
  { id: 'u3', kind: 'bullet', text: 'Built the pharmacy system.', claims: ['achievement/acme#built'], score: 3, section: 'experience' },
  { id: 'u4', kind: 'bullet', text: 'Wrote SQL reports.', claims: ['achievement/acme#sql'], score: 1, section: 'experience' },
  { id: 'u5', kind: 'bullet', text: 'A small extra line.', claims: [], score: 0.5, section: 'experience' },
]
const cv = '# Test Person\n\n## Education\nBSc Something <!-- claims: achievement/acme#built -->\n\n## Experience\nBuilt the pharmacy system. <!-- claims: achievement/acme#built -->\nWrote SQL reports. <!-- claims: achievement/acme#sql -->\nA small extra line.\n'

function campaign() {
  const root = mkdtempSync(join(tmpdir(), 'hj-pack-commit-'))
  made.push(root)
  writePerson(root)
  // Plan 036: staging now requires the role's score; this fixture isolates the pack flow.
  writeFileSync(join(root, 'campaign', 'timeline.jsonl'), JSON.stringify({ ts: '2026-12-11T18:00:50Z', event: 'role/scored', app_id: APP, campaign_id: 'c1', model_revision: 18, by: 'agent', model: 'deepseek-flash', company: 'Acme', role: 'AI Engineer', url: 'https://example.com/job', first_seen_at: '2026-12-11', verdict: 'APPLY', score: 70, profile: 'analysis', found_via: 'owner' }) + '\n')
  writeFileSync(join(root, TEST_MODEL), JSON.stringify({ schema: 'hax.model/3', revision: 18, themes: [], objects: { 'achievement/acme': { id: 'achievement/acme', values: { of: 'experience/acme', details: [{ key: 'built', text: 'Built it', themes: [], skills: [] }, { key: 'sql', text: 'SQL', themes: [], skills: [] }] }, meta: { default: { source: 'source/x', status: 'user_reported', usage: 'usable' } }, history: [] } }, changes: [] }))
  writeFileSync(join(root, 'Test_Person_Answer_Bank.json'), JSON.stringify({ entries: [] }))
  const dir = join(root, 'campaign', 'applications', APP)
  mkdirSync(join(dir, 'assess'), { recursive: true })
  writeFileSync(join(dir, 'posting.md'), '# Posting\n\nSource: https://example.com/job\n\n---\n\nTitle: AI Engineer\n\nBuild.\n')
  writeFileSync(join(dir, 'cv.md'), cv)
  writeFileSync(join(dir, 'answers.md'), '## Why us?\n\nI built the pharmacy system. <!-- claims: achievement/acme#built -->\n\n## Do you need sponsorship?\n\nNo. <!-- claims: achievement/acme#built -->\n')
  writeFileSync(join(dir, 'assess', 'form.md'), '# Application form\n\n1. Why us? (String, required)\n2. Do you need sponsorship? (String, required)\n')
  const at = (ts) => ({ by: 'agent', model: 'deepseek-flash', ts })
  writeRecord(root, APP, 'facts', { employer: { name: 'Acme' }, title: 'AI Engineer', duties: [], requirements: [], entry_bar: { quote: null, value: null, lexicon: null }, pay: { quote: null, min: null, max: null, unit: null }, hours: { quote: null, per_week: null }, schedule: { quote: null, shifts: [], rota: false }, contract: { quote: null, value: null }, workplace: { quote: null, value: null, site: null }, place: { quote: null, city: null }, travel_away: { quote: null, value: null }, process: { quote: null, unpaid_task_hours: null }, reviews: { quote: null, count_quote: null }, needs_second: [], unused_signals: [] }, at('2026-12-11T18:00:00Z'))
  writeRecord(root, APP, 'legitimacy', { verdict: 'pass', class_hint: null, rules: [], failed: [], flags: [] }, at('2026-12-11T18:00:10Z'))
  writeRecord(root, APP, 'class', { class: 'career' }, at('2026-12-11T18:00:20Z'))
  writeRecord(root, APP, 'gates', { verdict: 'pass', gates: [], open_questions: [], stopped_at: null, form: 'read' }, at('2026-12-11T18:00:30Z'))
  writeRecord(root, APP, 'evidence', { profile: 'analysis', requirements: [], duties: [] }, at('2026-12-11T18:00:40Z'))
  writeRecord(root, APP, 'score', { class: 'career', profile: 'analysis', score: 70, verdict: 'APPLY', parts: {}, review_required: false, open_questions: ['the pay is unknown'], weights_version: 'w' }, at('2026-12-11T18:00:50Z'))
  writeRecord(root, APP, 'draft-plan', { app_id: APP, profile: 'analysis', lead: 'achievement/acme#built', requirements: [], pieces: [{ id: 'p1', question: 'Why us?', kind: 'answer', route: 'new', text: 'I built the pharmacy system.' }, { id: 'p2', question: 'Do you need sponsorship?', kind: 'answer', route: 'fixed', text: 'No.' }] }, at('2026-12-11T18:01:00Z'))
  writeRecord(root, APP, 'draft-company', { facts: [] }, at('2026-12-11T18:01:10Z'))
  writeRecord(root, APP, 'draft-commit', { draft_sha: 'd', pieces: [], proposals: 1, read: null }, at('2026-12-11T18:01:20Z'))
  writeRecord(root, APP, 'pack-cv', { app_id: APP, profile: 'analysis', skeleton: 'office.md', units, dropped: [], cv_note: 'experience first', imported: 0 }, at('2026-12-11T18:02:00Z'))
  writeRecord(root, APP, 'pack-tailor', { cv_sha: 't', text: cv, lines: cv.split('\n').filter((x) => x.trim()).length }, at('2026-12-11T18:02:30Z'))
  return { root, dir }
}

test('slice 16: the whole CV may be rewritten for the role; a new number or name is refused', () => {
  const { root, dir } = campaign()
  const base = readFileSync(join(dir, 'cv.md'), 'utf8')
  const rewritten = base.replace('A small extra line.', 'Delivered pharmacy systems for the team.')
  assert.deepEqual(checkTailor(root, APP, rewritten), [])
  assert.match(checkTailor(root, APP, rewritten + ' 99').join('\n'), /adds the number 99/)
  assert.match(checkTailor(root, APP, base.replace('A small extra line.', 'Built a Zyxwv systems.')).join('\n'), /adds the name Zyxwv/)
})

test('slice 16: the CV loses its lowest units until one page, never the education or the lead', async () => {
  const { root } = campaign()
  let calls = 0
  const fake = async () => { calls++; return { ok: true, pdf: { pages: calls === 1 ? 2 : 1 }, files: [] } }
  const r = await fitOnePage(root, APP, { packImpl: fake })
  assert.equal(calls, 2)
  assert.deepEqual(r.dropped, ['u5'])
  assert.match(readFileSync(join(root, 'campaign', 'applications', APP, 'cv.md'), 'utf8'), /BSc Something/)
  assert.match(readFileSync(join(root, 'campaign', 'applications', APP, 'cv.md'), 'utf8'), /Built the pharmacy system/)
})

test('053a: when lines tie for points, the one lowest on the page goes first', async () => {
  const { root, dir } = campaign()
  const at = { by: 'agent', model: 'deepseek-flash', ts: '2026-12-11T18:02:00Z' }
  const line = (n) => ({ id: 'office:u' + n, kind: 'bullet', text: 'Line ' + n + ' here.', claims: [], score: 0, section: 'experience' })
  const nine = line(9), ten = line(10), eleven = line(11)
  writeRecord(root, APP, 'pack-cv', { app_id: APP, profile: 'analysis', skeleton: 'office.md', units: [...units.slice(0, 4), nine, ten, eleven], dropped: [], cv_note: 'experience first', imported: 0 }, at)
  writeFileSync(join(dir, 'cv.md'), cv + [nine, ten, eleven].map((u) => u.text).join('\n') + '\n')
  let calls = 0
  const r = await fitOnePage(root, APP, { packImpl: async () => { calls++; return { ok: true, pdf: { pages: calls < 3 ? 2 : 1 }, files: [] } } })
  assert.deepEqual(r.dropped, ['office:u11', 'office:u10'])
})

test('slice 16: a line typed into cv.md that is not in the plan is refused; an approved reword is allowed', async () => {
  const { root, dir } = campaign()
  assert.deepEqual(cvProblems(root, APP), [])
  writeFileSync(join(dir, 'cv.md'), readFileSync(join(dir, 'cv.md'), 'utf8') + 'Invented sentence.\n')
  assert.deepEqual(cvProblems(root, APP), ['Invented sentence.'])
  await assert.rejects(commitPack(root, APP, { model: 'deepseek-flash', packImpl: async () => ({ ok: true, pdf: { pages: 1 } }) }), /not in the plan or an approved reword/)
  writeRecord(root, APP, 'pack-reword', { rewords: [{ unit: 'u3', text: 'Delivered pharmacy systems.' }] }, { model: 'deepseek-flash' })
  const edited = readFileSync(join(dir, 'cv.md'), 'utf8').replace('Built the pharmacy system.', 'Delivered pharmacy systems.').replace('Invented sentence.\n', '')
  writeFileSync(join(dir, 'cv.md'), edited)
  assert.deepEqual(cvProblems(root, APP), [])
})

test('slice 16: SEND.md lists every form field with its answer and autonomy', () => {
  const { root } = campaign()
  const s = buildSend(root, APP, { treatment: 'T1' })
  assert.match(s.text, /\| Why us\? \| I built the pharmacy system\. \| agent_drafts \|/)
  assert.match(s.text, /\| Do you need sponsorship\? \| No\. \| agent_fills \|/)
  assert.match(s.text, /the pay is unknown/)
  assert.match(s.text, /Bank proposals/)
})

test('slice 16: staged is refused by hand after PACK_FROM, and a submitted line whose typed answer differs is refused', () => {
  const { root, dir } = campaign()
  const staged = { ts: '2026-12-11T19:00:00Z', event: 'application/staged', app_id: APP, campaign_id: 'c1', model_revision: 18, by: 'agent', model: 'deepseek-flash', company: 'Acme', role: 'AI Engineer', url: 'https://example.com/job', profile: 'analysis', cv_variant: 'analysis', claim_states_used: ['user_reported'] }
  assert.match(validate(staged, 'c1', { packFrom: '2026-12-11T00:00:00Z' }).join('\n'), /pack_sha is required/)
  mkdirSync(join(dir, 'send'), { recursive: true })
  writeFileSync(join(dir, 'send', 'cv.md'), 'cv')
  const good = { ...staged, pack_sha: sendSha(root, APP) }
  assert.equal(verifyPack(root, good), true)
  assert.throws(() => verifyPack(root, { ...good, pack_sha: 'nope' }), /pack_sha does not match/)
  assert.equal(verifyPack(root, { ...good, by: 'owner' }), true)
  append(join(root, 'campaign', 'timeline.jsonl'), good, { campaignId: 'c1', packFrom: null })
  writeFileSync(join(dir, 'fill.json'), JSON.stringify({ fields: [{ label: 'Why us?', value: 'Something else.' }] }))
  const submitted = { ts: '2026-12-11T19:10:00Z', event: 'application/submitted', app_id: APP, campaign_id: 'c1', model_revision: 18, by: 'agent', model: 'deepseek-flash', submitted_at: '2026-12-11T19:10:00Z', treatment: 'T1', source: 'ashby', first_seen_at: '2026-12-11', pack_sha: good.pack_sha }
  assert.throws(() => verifyPack(root, { ...submitted, pack_sha: 'wrong' }), /pack_sha does not match the staged pack/)
  assert.throws(() => verifyPack(root, submitted), /typed answer for "Why us\?" is not what was packed/)
})

test('slice 16: commitPack fits the CV, writes SEND.md and the staged line with its hashes', async () => {
  const { root, dir } = campaign()
  const fake = async () => { mkdirSync(join(dir, 'send'), { recursive: true }); writeFileSync(join(dir, 'send', 'cv.md'), 'cv'); return { ok: true, pdf: { pages: 1 }, files: [] } }
  const r = await commitPack(root, APP, { model: 'deepseek-flash', treatment: 'T1', packImpl: fake })
  assert.equal(r.line.event, 'application/staged')
  assert.equal(r.line.pack_sha, sendSha(root, APP))
  assert.deepEqual(r.line.claim_states_used, ['user_reported'])
  assert.equal(r.line.draft_sha, 'd')
  assert.ok(existsSync(join(dir, 'SEND.md')))
  const shown = packShow(root, APP)
  assert.equal(shown.score.verdict, 'APPLY')
  assert.equal(shown.pieces.length, 2)
  assert.match(shown.send, /## Form fields/)
})

test('Plan 045: the staged pack is bound to the model revision and its cited values/statuses', async () => {
  const { root, dir } = campaign()
  const fake = async () => { mkdirSync(join(dir, 'send'), { recursive: true }); writeFileSync(join(dir, 'send', 'cv.md'), 'cv'); return { ok: true, pdf: { pages: 1 }, files: [] } }
  const r = await commitPack(root, APP, { model: 'deepseek-flash', treatment: 'T1', packImpl: fake })
  assert.equal(r.line.model_revision, 18)
  assert.match(r.line.evidence_sha, /^[0-9a-f]{64}$/)
  const modelFile = join(root, TEST_MODEL)
  const model = JSON.parse(readFileSync(modelFile, 'utf8'))
  // A cited value changes without a revision bump: the bound evidence hash must no longer match.
  model.objects['achievement/acme'].values.details[0].text = 'Changed claim text'
  writeFileSync(modelFile, JSON.stringify(model))
  assert.throws(() => verifyPack(root, r.line), /cited value or status changed/)
  // A model edit that bumps the revision invalidates the staged pack too.
  model.objects['achievement/acme'].values.details[0].text = 'Built it'
  model.revision = 19
  writeFileSync(modelFile, JSON.stringify(model))
  assert.throws(() => verifyPack(root, r.line), /model changed since packing/)
})

// Plan 013.5 D: commands instead of one-off scripts (owner, 2026-11-20: "we need less one off scripts please, i want
// maximum reproduction when it comes to haxjobs"). hj model set and add change the model the way AGENTS.md says
// (source, value, history, revision, CHANGES.jsonl, build) and undo everything if the build refuses; hj cv edit makes
// exact CV wording changes; hj pack --cv builds a base CV without a role folder. Written before the code. Every test
// runs on a throwaway copy of the real model.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, cpSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { findRoot } from '../lib/root.mjs'
import { modelSet, modelAdd, modelHistory } from '../lib/modelset.mjs'
import { cvEdit, cvSave } from '../lib/cv.mjs'
import { createHash } from 'node:crypto'

const REAL = findRoot(join(import.meta.dirname, '..', '..'))
const HJ = join(import.meta.dirname, '..', 'bin', 'hj.mjs')
const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })
const readJson = (f) => JSON.parse(readFileSync(f, 'utf8'))

/** A copy of the campaign's model, bank, manifest and one CV: enough for the build and the linter. */
function copy() {
  const root = mkdtempSync(join(tmpdir(), 'hj-modelset-'))
  made.push(root)
  const m = readJson(join(REAL, 'hax.person.json'))
  writeFileSync(join(root, 'hax.person.json'), JSON.stringify(m, null, 2))
  cpSync(join(REAL, 'model'), join(root, 'model'), { recursive: true, filter: (s) => !/\/(test|node_modules)(\/|$)/.test(s.slice(join(REAL, 'model').length)) })
  cpSync(join(REAL, 'campaign', 'bin'), join(root, 'campaign', 'bin'), { recursive: true }) // the campaign's own linter
  for (const k of ['applicant_model', 'answer_bank']) cpSync(join(REAL, m.paths[k]), join(root, m.paths[k]))
  mkdirSync(join(root, 'campaign', 'cv'), { recursive: true })
  cpSync(join(REAL, 'campaign', 'cv', 'hands-on.md'), join(root, 'campaign', 'cv', 'hands-on.md'))
  cpSync(join(REAL, 'campaign', 'cv', 'cv-style.html'), join(root, 'campaign', 'cv', 'cv-style.html'))
  cpSync(join(REAL, 'campaign', 'surfaces'), join(root, 'campaign', 'surfaces'), { recursive: true })
  writeFileSync(join(root, 'campaign', 'timeline.jsonl'), '')
  return root
}

const PATH = 'experience/mera.summary'

test('D: model set changes a field, keeps the old value in history, raises the revision, logs it and builds', () => {
  const root = copy()
  const before = readJson(join(root, 'model', 'experience', 'mera.json'))
  const rev = readJson(join(root, 'model', 'model.json')).revision
  const r = modelSet(root, { path: PATH, value: 'Event setup and welcoming guests.', source: 'Owner, in chat: "say event setup and welcoming guests"', why: 'the owner shortened it', expect: before.values.summary, date: '2026-11-26' })
  assert.equal(r.ok, true, r.error)
  const after = readJson(join(root, 'model', 'experience', 'mera.json'))
  assert.equal(after.values.summary, 'Event setup and welcoming guests.')
  const h = after.history.at(-1)
  assert.deepEqual([h.field, h.was, h.now, h.on], ['summary', before.values.summary, 'Event setup and welcoming guests.', '2026-11-26'])
  assert.equal(readJson(join(root, 'model', 'model.json')).revision, rev + 1)
  const changes = readFileSync(join(root, 'model', 'CHANGES.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l)).filter((c) => c.revision === rev + 1)
  assert.deepEqual(changes.map((c) => c.action), ['added', 'corrected'], 'a new source, then the correction')
  assert.equal(changes[1].paths[0], PATH)
  assert.ok(existsSync(join(root, 'model', `${changes[0].paths[0]}.json`)), 'the new source object is written')
  const built = readJson(join(root, readJson(join(root, 'hax.person.json')).paths.applicant_model))
  assert.equal(built.revision, rev + 1)
  assert.equal(built.objects['experience/mera'].values.summary, 'Event setup and welcoming guests.')
  assert.ok(Array.isArray(r.cited_by), 'the files citing the path come back, not hidden')
})

test('model set reaches a detail by its key, keeps its own meta, and refuses a key that is not there', () => {
  // 2026-11-27: the owner added that the five Vigilis users were all non-technical; the detail had no path the command took.
  const root = copy()
  const file = join(root, 'model', 'achievement', 'vigilis-operations-system.json')
  const before = readJson(file)
  const old = before.values.details.find((d) => d.key === 'trained-staff').text
  const now = 'Ran onboarding sessions for the five staff, none of them technical'
  const r = modelSet(root, { path: 'achievement/vigilis-operations-system#trained-staff.text', value: now, source: 'Owner, in chat: "all 5 are non technical"', why: 'the owner added it', expect: old, date: '2026-11-27' })
  assert.equal(r.ok, true, r.error)
  const after = readJson(file)
  assert.equal(after.values.details.find((d) => d.key === 'trained-staff').text, now)
  assert.equal(after.meta['details.trained-staff'].source, r.source, 'the detail’s own meta names the new source')
  assert.equal(after.meta['details.trained-staff'].usage, before.meta['details.trained-staff'].usage, 'its usage is kept')
  assert.deepEqual(after.meta.details, before.meta.details, 'no meta for the whole details list is made')
  assert.equal(after.history.at(-1).field, 'details.trained-staff.text')
  const bad = (() => { try { return modelSet(root, { path: 'achievement/vigilis-operations-system#no-such-key.text', value: 'x', source: 's', why: 'w' }) } catch (e) { return { ok: false, error: e.message } } })()
  assert.equal(bad.ok, false)
  assert.match(bad.error, /no detail no-such-key/)
})

test('D: model set refuses when the old value is not the one expected, and writes nothing', () => {
  const root = copy()
  const snapshot = readFileSync(join(root, 'model', 'experience', 'mera.json'), 'utf8')
  const r = modelSet(root, { path: PATH, value: 'x', source: 'owner', why: 'w', expect: 'not what it says' })
  assert.equal(r.ok, false)
  assert.match(r.error, /expected/)
  assert.equal(readFileSync(join(root, 'model', 'experience', 'mera.json'), 'utf8'), snapshot)
})

test('D: model set undoes every file when the build refuses', () => {
  const root = copy()
  const files = ['experience/mera.json', 'model.json', 'CHANGES.jsonl'].map((f) => join(root, 'model', f))
  const snaps = files.map((f) => readFileSync(f, 'utf8'))
  const r = modelSet(root, { path: 'experience/mera.start', value: 'last summer', source: 'owner', why: 'w' })
  assert.equal(r.ok, false)
  assert.match(r.error, /build refused/)
  files.forEach((f, i) => assert.equal(readFileSync(f, 'utf8'), snaps[i], f))
  assert.ok(!r.source_written || !existsSync(join(root, 'model', `${r.source_written}.json`)), 'the new source is removed too')
})

test('D: model set refuses a path to nothing and a dry run writes nothing', () => {
  const root = copy()
  assert.match(modelSet(root, { path: 'experience/nobody.summary', value: 'x', source: 'o', why: 'w' }).error, /not in the model/)
  const snap = readFileSync(join(root, 'model', 'model.json'), 'utf8')
  const d = modelSet(root, { path: PATH, value: 'Dry.', source: 'o', why: 'w', dryRun: true })
  assert.equal(d.ok, true, d.error)
  assert.equal(d.dry_run, true)
  assert.equal(readFileSync(join(root, 'model', 'model.json'), 'utf8'), snap)
})

test('D: model add makes a new object from its values, with its source, and builds', () => {
  const root = copy()
  const r = modelAdd(root, { id: 'gap/forklift-licence', values: { what: 'No forklift licence, so no counterbalance or reach truck work', kind: 'capability_to_develop', themes: ['domain-other'], seen_in: [] }, source: 'Owner, in chat: "no forklift licence"', why: 'the owner said he has none', usage: 'history_only', date: '2026-11-26' })
  assert.equal(r.ok, true, r.error)
  const o = readJson(join(root, 'model', 'gap', 'forklift-licence.json'))
  assert.equal(o.meta.default.usage, 'history_only')
  assert.throws(() => modelAdd(root, { id: 'gap/forklift-licence', values: {}, source: 'o', why: 'w' }), /already/)
})

test('Phase 0: model set can correct usage without changing the value, and logs it as usage_changed', () => {
  const root = copy()
  const file = join(root, 'model', 'person', 'contact.json')
  const before = readJson(file)
  const oldUsage = before.meta?.city?.usage ?? before.meta.default.usage
  const usage = oldUsage === 'form_only' ? 'usable' : 'form_only'
  const rev = readJson(join(root, 'model', 'model.json')).revision
  const r = modelSet(root, { path: 'person/contact.city', usage, sourceId: before.meta.city?.source ?? before.meta.default.source, why: 'a classification test', date: '2026-12-15' })
  assert.equal(r.ok, true, r.error)
  assert.equal(r.meta_only, true)
  assert.equal(r.usage_was, oldUsage)
  const after = readJson(file)
  assert.deepEqual(after.values, before.values, 'the value stands')
  assert.deepEqual(after.history, before.history, 'no value history entry is invented')
  assert.equal(after.meta.city.usage, usage)
  const changes = readFileSync(join(root, 'model', 'CHANGES.jsonl'), 'utf8').trim().split('\n').map(JSON.parse)
  assert.equal(changes.at(-1).action, 'usage_changed')
  assert.equal(changes.at(-1).revision, rev + 1)
  const empty = modelSet(root, { path: 'person/contact.city', sourceId: before.meta.default.source, why: 'nothing to change' })
  assert.equal(empty.ok, false)
  assert.match(empty.error, /usage|status|usage-note/)
  const eqFile = join(root, 'model', 'preference', 'equality-answers.json')
  const eqBefore = readJson(eqFile)
  const def = modelSet(root, { path: 'preference/equality-answers', usage: 'form_only', sourceId: eqBefore.meta.default.source, why: 'default meta test', date: '2026-12-15' })
  assert.equal(def.ok, true, def.error)
  assert.equal(def.default_meta, true)
  assert.equal(readJson(eqFile).meta.default.usage, 'form_only')
  assert.deepEqual(readJson(eqFile).values, eqBefore.values, 'default meta changes no value')
})

test('Phase 0: model history repairs a value change already in the model without changing it', () => {
  const root = copy()
  const file = join(root, 'model', 'experience', 'mera.json')
  const before = readJson(file)
  const old = before.values.summary
  const now = `${old} (test change)`
  const set = modelSet(root, { path: 'experience/mera.summary', value: now, source: 'Owner: "a test change"', why: 'a test change', date: '2026-12-11' })
  assert.equal(set.ok, true, set.error)
  // Simulate a value change made outside the tool: the value moved, its history entry did not.
  const raw = readJson(file)
  raw.history = raw.history.filter((h) => !(h.field === 'summary' && h.now === now))
  writeFileSync(file, JSON.stringify(raw, null, 2) + '\n')
  const wrong = modelHistory(root, { path: 'experience/mera.summary', on: '2026-12-11', was: old, now: old, sourceId: set.source, why: 'a repair' })
  assert.equal(wrong.ok, false)
  assert.match(wrong.error, /not the expected current value/)
  const r = modelHistory(root, { path: 'experience/mera.summary', on: '2026-12-11', was: old, now, sourceId: set.source, why: 'a test change was made outside the tool' })
  assert.equal(r.ok, true, r.error)
  assert.equal(r.history_entry, true)
  const after = readJson(file)
  assert.equal(after.values.summary, now, 'the value is unchanged')
  assert.deepEqual(after.history.at(-1), { on: '2026-12-11', field: 'summary', was: old, now, source: set.source, why: 'a test change was made outside the tool' })
  const changes = readFileSync(join(root, 'model', 'CHANGES.jsonl'), 'utf8').trim().split('\n').map(JSON.parse)
  assert.equal(changes.at(-1).action, 'corrected')
  const again = modelHistory(root, { path: 'experience/mera.summary', on: '2026-12-11', was: old, now, sourceId: set.source, why: 'a test change was made outside the tool' })
  assert.equal(again.ok, false)
  assert.match(again.error, /already recorded/)
})

test('D: cv edit makes exact replacements, each found once, then lints; it refuses and restores otherwise', () => {
  const root = copy()
  const f = join(root, 'campaign', 'cv', 'hands-on.md')
  const snap = readFileSync(f, 'utf8')
  const line = snap.split('\n').find((l) => /^# /.test(l))
  const r = cvEdit(root, 'hands-on.md', [[line, line]])
  assert.equal(r.ok, true, r.error)
  const missing = cvEdit(root, 'hands-on.md', [['words that are not in it', 'x']])
  assert.equal(missing.ok, false)
  assert.match(missing.error, /not found/)
  const bad = cvEdit(root, 'hands-on.md', [[line, `${line} — passionate`]])
  assert.equal(bad.ok, false)
  assert.match(bad.error, /lint/)
  assert.equal(readFileSync(f, 'utf8'), snap, 'restored after a failed lint')
})

test('UI-3: cv save writes a whole CV after the lint, guards the opened sha, and saves the old text back for Undo', () => {
  const root = copy()
  const f = join(root, 'campaign', 'cv', 'hands-on.md')
  const snap = readFileSync(f, 'utf8')
  const sha = createHash('sha256').update(snap, 'utf8').digest('hex')
  const stale = cvSave(root, 'hands-on', snap + '\n', { expect: '0'.repeat(64) })
  assert.equal(stale.ok, false)
  assert.match(stale.error, /changed since you opened it/)
  assert.equal(readFileSync(f, 'utf8'), snap, 'a stale guard writes nothing')
  const bad = cvSave(root, 'hands-on', snap + '\n\nI am a visionary ninja.\n', { expect: sha })
  assert.equal(bad.ok, false)
  assert.match(bad.error, /lint failed/)
  assert.equal(readFileSync(f, 'utf8'), snap, 'a failed lint writes nothing')
  const dry = cvSave(root, 'hands-on', snap + '\n', { expect: sha, dryRun: true })
  assert.equal(dry.ok, true)
  assert.equal(dry.dry_run, true)
  assert.equal(readFileSync(f, 'utf8'), snap, 'a dry run writes nothing')
  const saved = cvSave(root, 'hands-on', snap + '\n', { expect: sha })
  assert.equal(saved.ok, true, saved.error)
  assert.equal(saved.file, 'hands-on.md')
  assert.equal(saved.previous_sha256, sha)
  assert.notEqual(saved.sha256, sha)
  assert.match(saved.lint, /cv\.md: ok/)
  assert.equal(readFileSync(f, 'utf8'), snap + '\n')
  const back = cvSave(root, 'hands-on', snap, { expect: saved.sha256 })
  assert.equal(back.ok, true, back.error)
  assert.equal(readFileSync(f, 'utf8'), snap, 'saving the old text back restores it for Undo')
})

test('D: the commands on the command line, and pack --cv without a role folder', () => {
  const root = copy()
  const env = { ...process.env, HJ_ROOT: root }
  const out = execFileSync('node', [HJ, 'model', 'set', PATH, 'Event setup.', '--source', 'Owner: "event setup"', '--why', 'shorter', '--dry-run'], { env, encoding: 'utf8' })
  assert.match(out, /dry run/)
  const pack = JSON.parse(execFileSync('node', [HJ, 'pack', '--cv', 'hands-on.md', '--no-pdf', '--json'], { env, encoding: 'utf8' }))
  assert.equal(pack.ok, true, pack.error)
  assert.ok(existsSync(join(root, 'campaign', 'cv', 'send', 'hands-on', 'cv.md')))
  assert.ok(pack.files.some((x) => x.endsWith('.docx')))
})

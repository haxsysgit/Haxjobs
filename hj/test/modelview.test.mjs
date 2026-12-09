// Plan 029 slice 3: the model as the Profile reads it, and where a fact went. Written before the code.
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { test } from 'node:test'
import { makeOwner } from '../../lab/fixtures/make.mjs'
import { modelAudit } from '../lib/modelaudit.mjs'
import { viewModel, whereFact } from '../lib/modelview.mjs'

const made = makeOwner({ home: mkdtempSync(join(tmpdir(), 'hj-modelview-')) })
const ROOT = made.folder
test.after(() => rmSync(join(ROOT, '..'), { recursive: true, force: true }))

const facts = (vm) => vm.sections.flatMap((s) => s.facts.map((f) => ({ ...f, section: s.id })))
const fact = (vm, path) => facts(vm).find((f) => f.path === path)

test('029: the model reads as sections in the audit order, each fact in the person\'s words', () => {
  const vm = viewModel(ROOT)
  assert.ok(vm.revision > 0)
  assert.deepEqual(vm.sections.map((s) => s.id), modelAudit(ROOT).blocks.map((b) => b.block))
  for (const s of vm.sections) assert.ok(s.title && s.why && s.state && Array.isArray(s.facts), s.id)
  const all = facts(vm)
  assert.ok(all.length > 0)
  for (const f of all) {
    assert.ok(f.label && f.label !== f.path, `${f.path} has a bare path as its label`)
    assert.ok(f.display && typeof f.display === 'string', f.path)
    assert.ok(f.status && f.usage, f.path)
    assert.ok(f.meaning, f.path)
  }
  const form = fact(vm, 'person/availability.work_schedule')
  assert.equal(form.usage, 'form_only')
  assert.match(form.meaning, /form/i)
  const history = fact(vm, 'person/availability.interview_times')
  assert.equal(history.usage, 'history_only')
  assert.match(history.meaning, /past/i)
})

test('029: a list or an object displays as text, never JSON', () => {
  const vm = viewModel(ROOT)
  const list = fact(vm, 'preference/location.places') ?? fact(vm, 'person/availability.planned_absences')
  assert.ok(list, 'a list fact is present')
  assert.doesNotMatch(list.display, /^\[|\]$/)
  const object = fact(vm, 'person/availability.employment_status')
  assert.ok(object, 'the employment object is present')
  assert.doesNotMatch(object.display, /^\{|\}$/)
  assert.match(object.display, /:/)
})

test('029: where a fact went lists its history and the sent files that rested on it', () => {
  const path = 'person/availability.employment_status'
  const w = whereFact(ROOT, path)
  assert.equal(w.path, path)
  assert.ok(w.label && w.label !== path)
  assert.ok(Array.isArray(w.history) && w.history.length > 0)
  assert.ok(w.history.every((h) => h.why && h.at))
  assert.ok(Array.isArray(w.went))
  const app = '2026-12-09-model-view-test'
  mkdirSync(join(ROOT, 'campaign', 'applications', app), { recursive: true })
  writeFileSync(join(ROOT, 'campaign', 'applications', app, 'SEND.md'), `<!-- claims: ${path} -->\n\nA draft.\n`)
  writeFileSync(join(ROOT, 'campaign', 'timeline.jsonl'), `${JSON.stringify({ ts: '2026-12-09T12:00:00Z', event: 'application/submitted', app_id: app, campaign_id: 'c1', model_revision: 1, by: 'owner', model: 'test', submitted_at: '2026-12-09' })}\n`, { flag: 'a' })
  const after = whereFact(ROOT, path)
  const hit = after.went.find((x) => x.app_id === app)
  assert.ok(hit, 'the sent draft is listed')
  assert.equal(hit.sent, true)
  assert.match(hit.file, /SEND\.md$/)
})

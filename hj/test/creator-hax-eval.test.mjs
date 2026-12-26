// The free logic and record cases for the Creator Hax evaluation by bug class.
// These need no model and no network: they catch stale records, invalid profile kinds and class flips in code.
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { writePerson, TEST_MODEL } from './helpers.mjs'
import { writeRecord, readChain } from '../lib/assess/records.mjs'
import { loadProfiles } from '../lib/profile.mjs'
import { classOf } from '../lib/assess/class.mjs'

const APP = '2026-12-20-fernlea-homes-software-developer'
const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })

function campaign(posting = '# Posting\n\nSoftware Developer at Fernlea Homes.\n') {
  const root = mkdtempSync(join(tmpdir(), 'hj-creator-eval-'))
  made.push(root)
  writePerson(root)
  mkdirSync(join(root, 'campaign', 'applications', APP), { recursive: true })
  writeFileSync(join(root, 'campaign', 'applications', APP, 'posting.md'), posting)
  return root
}

const at = (minute) => ({ by: 'agent', model: 'deepseek-flash', ts: `2026-12-20T10:${String(minute).padStart(2, '0')}:00Z` })
const states = (root) => Object.fromEntries(readChain(root, APP).steps.map((s) => [s.step, s]))

test('a model change makes facts, legitimacy, class and gates stale, and redoing the chain in order clears them', () => {
  const root = campaign()
  const put = (step, data, minute) => writeRecord(root, APP, step, data, at(minute))
  put('facts', { employer: { name: 'Fernlea Homes' }, needs_second: [] }, 0)
  put('legitimacy', { rules: [] }, 1)
  put('class', { class: 'career' }, 2)
  put('gates', { verdict: 'pass' }, 3)
  assert.deepEqual(['facts', 'legitimacy', 'class', 'gates'].map((k) => states(root)[k].state), ['ok', 'ok', 'ok', 'ok'])

  // The applicant model changes; every earlier record was written against the old revision.
  const modelFile = join(root, TEST_MODEL)
  const model = JSON.parse(readFileSync(modelFile, 'utf8'))
  model.revision = 19
  writeFileSync(modelFile, JSON.stringify(model, null, 2) + '\n')
  for (const step of ['facts', 'legitimacy', 'class', 'gates']) {
    assert.equal(states(root)[step].state, 'stale', step)
    assert.match(states(root)[step].reason, /applicant model changed/)
  }

  // Redoing the stale records in chain order makes the chain fresh again; evidence can then be written.
  put('facts', { employer: { name: 'Fernlea Homes' }, needs_second: [] }, 4)
  put('legitimacy', { rules: [] }, 5)
  put('class', { class: 'career' }, 6)
  put('gates', { verdict: 'pass' }, 7)
  put('evidence', { profile: 'software', requirements: [] }, 8)
  for (const step of ['facts', 'legitimacy', 'class', 'gates', 'evidence']) assert.equal(states(root)[step].state, 'ok', step)
})

test('a profile kind with a hyphen, and a hands-on profile without its gates, are refused; valid profiles load', () => {
  const root = mkdtempSync(join(tmpdir(), 'hj-creator-eval-'))
  made.push(root)
  writePerson(root)
  const file = join(root, 'campaign', 'profiles.json')
  const base = {
    schema: 'hax.profiles/1', about: 'Trial profiles', out_of_scope: [], gates: { hands_on: { min_hours_per_week: 20, min_hourly_rate_gbp: 14, zero_hour_contract: 'refuse', licence: 'name_missing' } },
    profiles: [{ id: 'kitchen', name: 'Kitchens', kind: 'hands-on', covers: ['Head Chef'], lead_with: [], setup: true }],
  }
  writeFileSync(file, JSON.stringify(base))
  assert.throws(() => loadProfiles(root), /kind "hands-on" is not one of office, hands_on/)
  writeFileSync(file, JSON.stringify({ ...base, profiles: [{ ...base.profiles[0], kind: 'hands_on' }] }))
  assert.equal(loadProfiles(root).profiles[0].kind, 'hands_on')
  writeFileSync(file, JSON.stringify({ ...base, gates: undefined, profiles: [{ ...base.profiles[0], kind: 'hands_on' }] }))
  assert.throws(() => loadProfiles(root), /gates\.hands_on is missing/)
  writeFileSync(file, JSON.stringify({ ...base, profiles: [{ ...base.profiles[0], kind: 'office' }] }))
  assert.equal(loadProfiles(root).profiles[0].kind, 'office')
})

test('the class follows the duty labels and the entry bar: operator work with a low bar becomes operator, career work stays career', () => {
  const legit = { verdict: 'pass', class_hint: null }
  const operator = classOf({ duties: [{ text: 'Label records', type: 'label' }, { text: 'Collect stock counts', type: 'collect' }, { text: 'Plan the week', type: 'decide' }], entry_bar: { value: 'low' } }, legit)
  assert.equal(operator.class, 'operator')
  const career = classOf({ duties: [{ text: 'Build the service', type: 'build' }, { text: 'Analyse the faults', type: 'analyse' }, { text: 'Plan the work', type: 'decide' }], entry_bar: { value: 'low' } }, legit)
  assert.equal(career.class, 'career')
  // When the entry bar is not low, operator work alone does not force the operator class.
  const highBar = classOf({ duties: [{ text: 'Label records', type: 'label' }, { text: 'Collect stock counts', type: 'collect' }, { text: 'Decide priorities', type: 'decide' }], entry_bar: { value: 'degree' } }, legit)
  assert.notEqual(highBar.class, 'operator')
})

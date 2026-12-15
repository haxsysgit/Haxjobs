// Plan 024 slice 4: Lever's form from the Spotify fill record; the demographic survey and the future-opportunities
// consent are the judgement calls, not fields the adapter fills.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import * as lever from '../lever.mjs'
import { isSubmitLike } from '../adapter.mjs'

const PAGES = join(import.meta.dirname, '..', '..', '..', 'lab', 'fixtures', 'pages')
const PAGE = JSON.parse(readFileSync(join(PAGES, 'lever', 'spotify-fullstack.json'), 'utf8'))
const ANSWERS = {
  'Are you interested in working out of any of the following office locations?': 'London',
  'Resume/CV': '/tmp/sam-okafor-cv.pdf',
  'Full name': 'Sam Okafor',
  'Email': 'sam.okafor@example.test',
  'Phone': '07700 900000',
  'Current location': 'Manchester',
  'Current company': 'Example Ltd',
  'LinkedIn URL': 'https://www.linkedin.com/in/sam-okafor',
  'GitHub URL': 'https://github.com/sam-okafor',
  'Have you ever been previously employed by Spotify?': 'No',
  'What is your location? (demographic survey)': 'Prefer not to say',
  'What best describes your gender?': 'Prefer not to say',
  'What best describes your ethnicity?': 'Prefer not to say',
}

test('024: Lever reads the Spotify form with every field', () => {
  const form = lever.readForm(PAGE.root)
  assert.equal(form.page, 'form')
  assert.equal(form.fields.length, 14)
  const by = new Map(form.fields.map((f) => [f.label, f]))
  assert.equal(by.get('Resume/CV').kind, 'file')
  assert.equal(by.get('What best describes your gender?').kind, 'choice')
  assert.equal(by.get('Spotify has my consent to contact me about future job opportunities.').kind, 'checkbox')
})

test('024: the future-opportunities consent is neither a privacy nor a terms box', () => {
  const form = lever.readForm(PAGE.root)
  const out = lever.boxes(form.fields)
  assert.deepEqual(out.tick, [])
  assert.deepEqual(out.person, [])
})

test('024: a full Lever plan answers the 13 fields, leaves the consent box alone, and never clicks Submit', () => {
  const form = lever.readForm(PAGE.root)
  const plan = lever.planFill(form.fields, ANSWERS)
  assert.deepEqual(plan.questions, [])
  assert.equal(plan.steps.length, 13)
  const nodes = (function walk(n, out = []) { out.push(n); for (const c of n.children ?? []) walk(c, out); return out })(PAGE.root)
  for (const step of plan.steps) assert.equal(isSubmitLike(nodes.find((n) => n.ref === step.ref)), false, step.label)
  assert.deepEqual(nodes.filter((n) => isSubmitLike(n)).map((n) => n.name), ['Submit'])
})

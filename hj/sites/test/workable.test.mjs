// Plan 024 slice 4: Workable's form from the Exampleco12 fill record, every field with its kind.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import * as workable from '../workable.mjs'
import { isSubmitLike } from '../adapter.mjs'

const PAGES = join(import.meta.dirname, '..', '..', '..', 'lab', 'fixtures', 'pages')
const PAGE = JSON.parse(readFileSync(join(PAGES, 'workable', 'exampleco12-graduate.json'), 'utf8'))
const ANSWERS = {
  'First name': 'Sam',
  'Last name': 'Okafor',
  'Email': 'sam.okafor@example.test',
  'Phone': '07700 900000',
  'Address': 'Manchester, United Kingdom',
  'Resume': '/tmp/sam-okafor-cv.pdf',
  'Do you have right to work in the UK or Ireland?': true,
  'What is your current notice period?': 'One month',
  'Did you use AI to help write this application? If so, how?': 'I used it to check the spelling.',
  'Was there anything in this job description that gave you pause, or that you disagreed with?': 'No.',
}

test('024: Workable reads the Exampleco12 form with every field', () => {
  const form = workable.readForm(PAGE.root)
  assert.equal(form.page, 'form')
  assert.equal(form.fields.length, 10)
  const by = new Map(form.fields.map((f) => [f.label, f]))
  assert.equal(by.get('Resume').kind, 'file')
  assert.equal(by.get('Do you have right to work in the UK or Ireland?').kind, 'yes_no')
  assert.equal(by.get('Was there anything in this job description that gave you pause, or that you disagreed with?').kind, 'textarea')
})

test('024: a full Workable plan answers every field and never clicks Submit', () => {
  const form = workable.readForm(PAGE.root)
  const plan = workable.planFill(form.fields, ANSWERS)
  assert.deepEqual(plan.questions, [])
  assert.equal(plan.steps.length, 10)
  const nodes = (function walk(n, out = []) { out.push(n); for (const c of n.children ?? []) walk(c, out); return out })(PAGE.root)
  for (const step of plan.steps) assert.equal(isSubmitLike(nodes.find((n) => n.ref === step.ref)), false, step.label)
  assert.deepEqual(nodes.filter((n) => isSubmitLike(n)).map((n) => n.name), ['Submit'])
})

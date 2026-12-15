// Plan 024 slice 4: Greenhouse's form from the Wireless Logic fill record, every field with its kind.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import * as greenhouse from '../greenhouse.mjs'
import { isSubmitLike } from '../adapter.mjs'

const PAGES = join(import.meta.dirname, '..', '..', '..', 'lab', 'fixtures', 'pages')
const PAGE = JSON.parse(readFileSync(join(PAGES, 'greenhouse', 'wireless-logic-l1.json'), 'utf8'))
const ANSWERS = {
  'First Name': 'Sam',
  'Last Name': 'Okafor',
  'Email': 'sam.okafor@example.test',
  'Phone': '07700 900000',
  'Location (City)': 'Manchester',
  'Resume/CV': '/tmp/sam-okafor-cv.pdf',
  'Do you have experience in Customer Service?': true,
  'Are you happy to come to the Reading office 3 days a week?': true,
  'Do you currently have, or will you require in the future, visa sponsorship to work in the United Kingdom?': 'No',
  'What are your salary expectations?': 'Open to discussion',
  'What is your notice period/availability to start?': 'Immediately',
  'LinkedIn Profile': 'https://www.linkedin.com/in/sam-okafor',
  'By selecting YES, I consent to receive recruiting SMS messages from Wireless Logic at the phone number provided on my job application.': 'No',
}

test('024: Greenhouse reads the Wireless Logic form with every field', () => {
  const form = greenhouse.readForm(PAGE.root)
  assert.equal(form.page, 'form')
  assert.equal(form.fields.length, 13)
  const by = new Map(form.fields.map((f) => [f.label, f]))
  assert.equal(by.get('Resume/CV').kind, 'file')
  assert.equal(by.get('Do you have experience in Customer Service?').kind, 'yes_no')
  assert.equal(by.get('Location (City)').kind, 'choice')
  assert.equal(by.get('What are your salary expectations?').kind, 'text')
})

test('024: a full Greenhouse plan answers every field and never clicks Submit', () => {
  const form = greenhouse.readForm(PAGE.root)
  const plan = greenhouse.planFill(form.fields, ANSWERS)
  assert.deepEqual(plan.questions, [])
  assert.equal(plan.steps.length, 13)
  const nodes = (function walk(n, out = []) { out.push(n); for (const c of n.children ?? []) walk(c, out); return out })(PAGE.root)
  for (const step of plan.steps) assert.equal(isSubmitLike(nodes.find((n) => n.ref === step.ref)), false, step.label)
})

test('024: the SMS consent is a question the plan can answer No to', () => {
  const form = greenhouse.readForm(PAGE.root)
  const no = greenhouse.planFill(form.fields, { ...ANSWERS, 'By selecting YES, I consent to receive recruiting SMS messages from Wireless Logic at the phone number provided on my job application.': 'No' })
  const sms = no.steps.find((s) => s.label.startsWith('By selecting YES'))
  assert.equal(sms.action, 'click')
  assert.equal(sms.value, 'No')
})

test('024: only Submit is submit-like on the recorded page', () => {
  const nodes = (function walk(n, out = []) { out.push(n); for (const c of n.children ?? []) walk(c, out); return out })(PAGE.root)
  assert.deepEqual(nodes.filter((n) => isSubmitLike(n)).map((n) => n.name), ['Submit'])
})

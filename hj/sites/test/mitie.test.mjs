// Plan 024 slice 4: Mitie's quick-apply form, its boxes, and its sign-in page. The recorded page's labels and order come
// from a real fill record; the record predates field kinds, so the roles here come from Mitie's own form (the skill).
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import * as mitie from '../mitie.mjs'
import { isSubmitLike } from '../adapter.mjs'

const PAGES = join(import.meta.dirname, '..', '..', '..', 'lab', 'fixtures', 'pages')
const PAGE = JSON.parse(readFileSync(join(PAGES, 'mitie', 'cleaner-107831.json'), 'utf8'))

const ANSWERS = {
  'Email address': 'sam.okafor@example.test',
  'Mobile number': '07700 900000',
  'Address 1': '1 Example Street',
  'Address 2': 'Flat 2',
  'City': 'Manchester',
  'Country': 'United Kingdom',
  'Post Code': 'M1 1AA',
  'Do you have a current (Valid and In date) British or Irish Passport, or a valid digital Share Code issued by the UK Home Office?': true,
  'CV': '/tmp/sam-okafor-cv.pdf',
  'Where did you hear about this job?': 'LinkedIn',
  'Please Specify?': 'LinkedIn',
  'Referred': 'No',
}

test('024: Mitie reads the quick-apply form with its real roles', () => {
  const form = mitie.readForm(PAGE.root)
  assert.equal(form.page, 'form')
  assert.equal(form.fields.length, 16)
  const by = new Map(form.fields.map((f) => [f.label, f]))
  assert.equal(by.get('CV').kind, 'file')
  assert.equal(by.get('Where did you hear about this job?').kind, 'choice')
  assert.equal(by.get('I confirm that I am eligible to work in the UK').kind, 'checkbox')
  assert.equal(by.get('Do you have a current (Valid and In date) British or Irish Passport, or a valid digital Share Code issued by the UK Home Office?').kind, 'yes_no')
})

test('024: the privacy, terms and right-to-work boxes tick; the other-vacancies box stays alone', () => {
  const form = mitie.readForm(PAGE.root)
  const out = mitie.boxes(form.fields)
  const tickLabels = out.tick.map((ref) => form.fields.find((f) => f.ref === ref).label).sort()
  assert.deepEqual(tickLabels, [
    'I agree with the statement above (terms of application and declaration)',
    'I confirm that I am eligible to work in the UK',
    'I consent to Mitie processing my data under the privacy policy',
  ])
  assert.deepEqual(out.person, [])
})

test('024: a full Mitie plan answers the fields and leaves the boxes to boxes()', () => {
  const form = mitie.readForm(PAGE.root)
  const plan = mitie.planFill(form.fields, ANSWERS)
  assert.deepEqual(plan.questions, [])
  assert.equal(plan.steps.length, 12)
  for (const step of plan.steps) {
    const node = (function walk(n, out = []) { out.push(n); for (const c of n.children ?? []) walk(c, out); return out })(PAGE.root).find((n) => n.ref === step.ref)
    assert.equal(isSubmitLike(node), false, step.label)
  }
})

test('024: Mitie sign-in pages: Google where offered, a password-only page says sign in', () => {
  const googlePage = { ref: 'root', role: 'RootWebArea', name: 'Sign in', children: [
    { ref: 'email', role: 'textbox', name: 'Email', props: { value: '' } },
    { ref: 'password', role: 'textbox', name: 'Password', props: { password: true, value: '' } },
    { ref: 'google', role: 'button', name: 'Continue with Google', props: {} },
  ] }
  const got = mitie.readForm(googlePage)
  assert.equal(got.page, 'register')
  assert.equal(got.google, 'google')
  assert.equal(got.password, 'password')
  const passwordOnly = { ref: 'root', role: 'RootWebArea', name: 'Sign in', children: [
    { ref: 'password', role: 'textbox', name: 'Password', props: { password: true, value: '' } },
  ] }
  const only = mitie.readForm(passwordOnly)
  assert.equal(only.page, 'register')
  assert.equal(only.google, null)
})

test('024: a Mitie form with a Next control says where Next is', () => {
  const tree = { ref: 'root', role: 'RootWebArea', name: 'Step one', children: [
    { ref: 'name', role: 'textbox', name: 'Name', props: { value: '' } },
    { ref: 'next', role: 'button', name: 'Continue', props: {} },
  ] }
  const form = mitie.readForm(tree)
  assert.equal(form.page, 'form')
  assert.equal(form.next, 'next')
  assert.equal(isSubmitLike({ role: 'button', name: 'Continue' }), false)
})

// Plan 024 slice 5: LinkedIn Easy Apply in human mode. The saved CV is the owner's upload; screeners are planned; Next
// is passed through; the review page is read, not filled.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import * as linkedin from '../linkedin.mjs'
import { isSubmitLike } from '../adapter.mjs'

const PAGES = join(import.meta.dirname, '..', '..', '..', 'lab', 'fixtures', 'pages')
const load = (name) => JSON.parse(readFileSync(join(PAGES, name), 'utf8'))
const FORM = load('linkedin/easy-apply-form.json')
const REVIEW = load('linkedin/easy-apply-review.json')

test('024: LinkedIn Easy Apply is a human site; the saved CV is not planned and Next is passed through', () => {
  assert.equal(linkedin.human, true)
  assert.equal(linkedin.platform, 'linkedin')
  const form = linkedin.readForm(FORM.root)
  assert.equal(form.page, 'form')
  assert.equal(form.fields.length, 4)
  assert.equal(form.fields.find((f) => f.label === 'Upload resume').kind, 'file')
  assert.equal(form.next, 'next')
  const plan = linkedin.planFill(form.fields, { 'Email address': 'sam.okafor@example.test', 'Mobile phone number': '07700 900000', 'Years of experience in Python': '3' })
  assert.deepEqual(plan.questions, [])
  assert.equal(plan.steps.length, 3)
  assert.ok(!plan.steps.some((s) => s.action === 'upload'))
})

test('024: the LinkedIn review page is a review, not a form to fill', () => {
  const review = linkedin.readForm(REVIEW.root)
  assert.equal(review.page, 'review')
  assert.deepEqual(review.fields, [])
})

test('024: LinkedIn sign-in pages: Google where offered, a password-only page says sign in', () => {
  const got = linkedin.readForm({ ref: 'root', role: 'RootWebArea', name: 'Sign in', children: [
    { ref: 'p', role: 'textbox', name: 'Password', props: { password: true, value: '' } },
    { ref: 'g', role: 'button', name: 'Continue with Google', props: {} },
  ] })
  assert.equal(got.page, 'register')
  assert.equal(got.google, 'g')
  assert.equal(linkedin.readForm({ ref: 'root', role: 'RootWebArea', name: 'Sign in', children: [{ ref: 'p', role: 'textbox', name: 'Password', props: { password: true, value: '' } }] }).google, null)
})

test('024: the review page Submit is the person\'s press, and Next is not a submit', () => {
  const nodes = (function walk(n, out = []) { out.push(n); for (const c of n.children ?? []) walk(c, out); return out })(REVIEW.root)
  assert.deepEqual(nodes.filter((n) => isSubmitLike(n)).map((n) => n.name), ['Submit application'])
  assert.equal(isSubmitLike({ role: 'button', name: 'Next' }), false)
})

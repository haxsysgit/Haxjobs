// Plan 024 slice 5: Indeed Apply in human mode. The form's CV is the person's upload, never planned; Next is passed
// through; the review page is read, not filled.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import * as indeed from '../indeed.mjs'
import { isSubmitLike } from '../adapter.mjs'

const PAGES = join(import.meta.dirname, '..', '..', '..', 'lab', 'fixtures', 'pages')
const load = (name) => JSON.parse(readFileSync(join(PAGES, name), 'utf8'))
const FORM = load('indeed/exampleco2-form.json')
const REVIEW = load('indeed/exampleco2-review.json')

test('024: Indeed Apply is a human site; the CV is not planned and Next is passed through', () => {
  assert.equal(indeed.human, true)
  assert.equal(indeed.platform, 'indeed')
  const form = indeed.readForm(FORM.root)
  assert.equal(form.page, 'form')
  assert.equal(form.fields.length, 5)
  assert.equal(form.fields.find((f) => f.label === 'Upload CV').kind, 'file')
  assert.equal(form.next, 'next')
  const plan = indeed.planFill(form.fields, { 'First name': 'Sam', 'Last name': 'Okafor', 'Phone number': '07700 900000' })
  assert.deepEqual(plan.questions, [])
  assert.equal(plan.steps.length, 3)
  assert.ok(!plan.steps.some((s) => s.action === 'upload'))
  assert.equal(plan.steps.filter((s) => s.action === 'click').length, 0)
})

test('024: the Indeed review page is a review, not a form to fill', () => {
  const review = indeed.readForm(REVIEW.root)
  assert.equal(review.page, 'review')
  assert.deepEqual(review.fields, [])
})

test('024: Indeed sign-in pages: Google where offered, a password-only page says sign in', () => {
  const got = indeed.readForm({ ref: 'root', role: 'RootWebArea', name: 'Sign in', children: [
    { ref: 'p', role: 'textbox', name: 'Password', props: { password: true, value: '' } },
    { ref: 'g', role: 'button', name: 'Continue with Google', props: {} },
  ] })
  assert.equal(got.page, 'register')
  assert.equal(got.google, 'g')
  assert.equal(indeed.readForm({ ref: 'root', role: 'RootWebArea', name: 'Sign in', children: [{ ref: 'p', role: 'textbox', name: 'Password', props: { password: true, value: '' } }] }).google, null)
})

test('024: only Submit is submit-like, and Next is not', () => {
  const nodes = (function walk(n, out = []) { out.push(n); for (const c of n.children ?? []) walk(c, out); return out })(REVIEW.root)
  assert.deepEqual(nodes.filter((n) => isSubmitLike(n)).map((n) => n.name), ['Submit'])
  assert.equal(isSubmitLike({ role: 'button', name: 'Next' }), false)
})

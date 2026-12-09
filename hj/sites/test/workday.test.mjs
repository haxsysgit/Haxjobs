// Plan 024 slice 4: Workday's form (Use My Last Application) from the Williams Lea fill record, its sign-in and pages.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import * as workday from '../workday.mjs'
import { isSubmitLike } from '../adapter.mjs'

const PAGES = join(import.meta.dirname, '..', '..', '..', 'lab', 'fixtures', 'pages')
const PAGE = JSON.parse(readFileSync(join(PAGES, 'workday', 'williams-lea-operator.json'), 'utf8'))
const fields = workday.readForm(PAGE.root).fields
const answers = Object.fromEntries(fields
  .filter((f) => f.kind !== 'checkbox')
  .map((f) => [f.label, f.kind === 'file' ? '/tmp/sam-okafor-cv.pdf' : f.kind === 'yes_no' ? true : f.kind === 'choice' ? 'Prefer not to say' : 'Fixture answer']))

test('024: Workday reads the Williams Lea form with every field', () => {
  const form = workday.readForm(PAGE.root)
  assert.equal(form.page, 'form')
  assert.equal(form.fields.length, 25)
  const by = new Map(form.fields.map((f) => [f.label, f]))
  assert.equal(by.get('Resume/CV').kind, 'file')
  assert.equal(by.get('Yes, I have read and consent to the terms and conditions').kind, 'checkbox')
  assert.equal(by.get('Race/Ethnicity – select one from list').kind, 'choice')
})

test('024: the terms box ticks, and a full plan answers every other field', () => {
  const form = workday.readForm(PAGE.root)
  const out = workday.boxes(form.fields)
  assert.deepEqual(out.tick.map((ref) => form.fields.find((f) => f.ref === ref).label), ['Yes, I have read and consent to the terms and conditions'])
  assert.deepEqual(out.person, [])
  const plan = workday.planFill(form.fields, answers)
  assert.deepEqual(plan.questions, [])
  assert.equal(plan.steps.length, 23)
  const nodes = (function walk(n, out = []) { out.push(n); for (const c of n.children ?? []) walk(c, out); return out })(PAGE.root)
  for (const step of plan.steps) assert.equal(isSubmitLike(nodes.find((n) => n.ref === step.ref)), false, step.label)
})

test('024: Workday sign-in pages: Google where offered, a password-only page says sign in', () => {
  const google = { ref: 'root', role: 'RootWebArea', name: 'Sign in', children: [
    { ref: 'email', role: 'textbox', name: 'Email', props: { value: '' } },
    { ref: 'password', role: 'textbox', name: 'Password', props: { password: true, value: '' } },
    { ref: 'g', role: 'button', name: 'Sign in with Google', props: {} },
  ] }
  const got = workday.readForm(google)
  assert.equal(got.page, 'register')
  assert.equal(got.google, 'g')
  assert.equal(workday.readForm({ ref: 'root', role: 'RootWebArea', name: 'Sign in', children: [{ ref: 'p', role: 'textbox', name: 'Password', props: { password: true, value: '' } }] }).google, null)
})

test('024: a Workday page with Next says where Next is, and Next is not a submit', () => {
  const tree = { ref: 'root', role: 'RootWebArea', name: 'My Information', children: [
    { ref: 'name', role: 'textbox', name: 'Given Name(s)', props: { value: '' } },
    { ref: 'next', role: 'button', name: 'Next', props: {} },
  ] }
  const form = workday.readForm(tree)
  assert.equal(form.page, 'form')
  assert.equal(form.next, 'next')
  assert.equal(isSubmitLike({ role: 'button', name: 'Next' }), false)
})

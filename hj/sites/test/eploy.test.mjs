// Plan 024 slice 3: Eploy's adapter over recorded pages: the OCS form, the Bidvest form, the registration page, and
// a multi-page form's Next control. Labels and kinds only; no real answer is in a recorded page.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import * as eploy from '../eploy.mjs'
import { isSubmitLike } from '../adapter.mjs'

const PAGES = join(import.meta.dirname, '..', '..', '..', 'lab', 'fixtures', 'pages')
const load = (name) => JSON.parse(readFileSync(join(PAGES, name), 'utf8'))
const OCS = load('eploy/ocs-cleaner-dagenham.json')
const BIDVEST = load('eploy/bidvest-register-form.json')
const REGISTER = load('eploy/registration.json')

const answersFor = (fields) => Object.fromEntries(fields.map((f) => [
  f.label,
  f.kind === 'file' ? '/tmp/sam-okafor-cv.pdf' : f.kind === 'yes_no' ? true : f.kind === 'choice' ? 'Prefer not to say' : 'Fixture answer',
]))

test('024: Eploy reads the OCS and Bidvest forms with every field', () => {
  const ocs = eploy.readForm(OCS.root)
  assert.equal(ocs.page, 'form')
  assert.equal(ocs.fields.length, 28)
  assert.equal(ocs.fields.filter((f) => f.kind === 'yes_no').length, 8)
  assert.ok(ocs.fields.some((f) => f.label === 'CV' && f.kind === 'file'))
  const bidvest = eploy.readForm(BIDVEST.root)
  assert.equal(bidvest.page, 'form')
  assert.equal(bidvest.fields.length, 14)
  assert.ok(bidvest.fields.some((f) => f.label === 'Your CV' && f.kind === 'file'))
})

test('024: a full Eploy plan answers every field and never clicks Submit', () => {
  for (const page of [OCS, BIDVEST]) {
    const fields = eploy.readForm(page.root).fields
    const plan = eploy.planFill(fields, answersFor(fields))
    assert.deepEqual(plan.questions, [], page.url)
    assert.equal(plan.steps.length, fields.length)
    for (const step of plan.steps) {
      const node = [...(function walk(n, out = []) { out.push(n); for (const c of n.children ?? []) walk(c, out); return out })(page.root)].find((n) => (n.ref ?? n.uid) === step.ref)
      assert.equal(isSubmitLike(node), false, step.label)
    }
  }
})

test('024: the registration page is a register page, with the Google click and the password field', () => {
  const got = eploy.readForm(REGISTER.root)
  assert.equal(got.page, 'register')
  assert.equal(got.google, 'google')
  assert.equal(got.password, 'password')
  assert.deepEqual(got.fields, [])
})

test('024: a form with a Next control says where Next is, and Next is not a submit', () => {
  const tree = {
    ref: 'root', role: 'RootWebArea', name: 'Step one',
    children: [
      { ref: 'name', role: 'textbox', name: 'Name', props: { value: '' } },
      { ref: 'next', role: 'button', name: 'Next', props: {} },
    ],
  }
  const form = eploy.readForm(tree)
  assert.equal(form.page, 'form')
  assert.equal(form.next, 'next')
  assert.equal(isSubmitLike({ role: 'button', name: 'Next' }), false)
  const plan = eploy.planFill(form.fields, { Name: 'Sam Okafor' })
  assert.equal(plan.steps.length, 1)
  assert.deepEqual(plan.questions, [])
})

test('the last Eploy page is the review page, and only its Submit button is the one to press', async () => {
  const { readForm: read } = await import('../eploy.mjs')
  const { submitControl, boxes: boxesOf, labelOf: label } = await import('../adapter.mjs')
  const nodes = [{ ref: '1', role: 'link', name: 'Submit your Application  Incomplete' }, { ref: '2', role: 'button', name: 'Previous' }, { ref: '3', role: 'button', name: 'Submit' }]
  assert.equal(read({ root: { role: 'RootWebArea', name: 'Submit your Application', children: nodes } }).page, 'review')
  assert.equal(submitControl(nodes).ref, '3')
  assert.equal(label('*Address 1:'), 'Address 1')
  const [field] = [{ ref: 'd', kind: 'checkbox', label: '*I declare that the information given in this application is true and that I personally completed this form.' }]
  assert.deepEqual(boxesOf([field]).review, ['d'])
})

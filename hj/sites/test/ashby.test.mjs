// Plan 024 slice 2: the adapter contract and Ashby, pure over recorded accessibility trees.
// Two recorded Ashby forms (Exampleco3 and Exampleco23) stand in for the owner's Chrome; no browser and no real answer leaves
// this file. The values are fictional.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { render } from '../../../harness/browser/lib/snapshot.mjs'
import * as ashby from '../ashby.mjs'
import { boxes, isSubmitLike, parseSnapshot, planFill } from '../adapter.mjs'

const PAGES = join(import.meta.dirname, '..', '..', '..', 'lab', 'fixtures', 'pages')
const load = (name) => JSON.parse(readFileSync(join(PAGES, name), 'utf8'))
const EXAMPLECO3 = load('ashby/exampleco3-ai-engineer.json')
const EXAMPLECO23 = load('ashby/exampleco23-strategy-analyst.json')
const tree = (page) => page.root

const EXAMPLECO3_ANSWERS = {
  'Name': 'Sam Okafor',
  'Preferred first name': 'Sam',
  'Email': 'sam.okafor@example.test',
  'Resume': '/tmp/sam-okafor-cv.pdf',
  'Preferred pronouns': 'He/him',
  'How did you first hear about this role?': 'LinkedIn',
  'What is your base salary expectation for this role?': '45000',
  'Do you have the right to work long-term without visa sponsorship in the UK?': true,
  'Are you based in the UK?': true,
  'Tell us about an AI or agent system you built and shipped at a company.': 'A booking app for a community hall.',
  'Link we can look at:': 'https://example.test/booking',
  'Anything else you want us to know?': 'Happy to work shifts.',
}
const EXAMPLECO23_ANSWERS = {
  'Name': 'Sam Okafor',
  'Email': 'sam.okafor@example.test',
  'LinkedIn': 'https://www.linkedin.com/in/sam-okafor',
  'Resume': '/tmp/sam-okafor-cv.pdf',
  'Please confirm your right to work status': 'Yes',
  'What is your salary expectation?': '45000',
  'What is your notice period?': 'One month',
  'Are you able to be in the office 3 days per week?': 'Yes',
  'Do you have a loan/credit card/auto loan with us? If yes - which product?': 'No',
  'By applying for this position, you understand that your data will be processed as per Exampleco23\'s privacy policy': 'I agree',
}

const find = (node, ref) => {
  if (node.ref === ref) return node
  for (const child of node.children ?? []) {
    const hit = find(child, ref)
    if (hit) return hit
  }
  return null
}

const applySteps = (root, steps) => {
  const tree = structuredClone(root)
  for (const step of steps) {
    const node = find(tree, step.ref)
    if (!node) throw new Error(`no ${step.ref}`)
    if (step.action === 'upload') node.props = { ...node.props, value: String(step.value).split('/').pop() }
    else if (step.action === 'click') node.props = { ...node.props, checked: true }
    else node.props = { ...node.props, value: String(step.value) }
  }
  return tree
}

test('024: Ashby reads both recorded forms, every field with its kind', () => {
  const exampleco3 = ashby.readForm(tree(EXAMPLECO3))
  assert.equal(exampleco3.page, 'form')
  assert.equal(exampleco3.fields.length, 12)
  const byLabel = new Map(exampleco3.fields.map((f) => [f.label, f]))
  assert.equal(byLabel.get('Name').kind, 'text')
  assert.equal(byLabel.get('Resume').kind, 'file')
  assert.equal(byLabel.get('Preferred pronouns').kind, 'choice')
  assert.equal(byLabel.get('Do you have the right to work long-term without visa sponsorship in the UK?').kind, 'yes_no')
  assert.deepEqual(byLabel.get('Do you have the right to work long-term without visa sponsorship in the UK?').options.map((o) => o.label), ['Yes', 'No'])
  assert.equal(byLabel.get('Tell us about an AI or agent system you built and shipped at a company.').kind, 'textarea')

  const exampleco23 = ashby.readForm(tree(EXAMPLECO23))
  assert.equal(exampleco23.page, 'form')
  assert.equal(exampleco23.fields.length, 10)
  assert.ok(exampleco23.fields.some((f) => f.label === 'Resume' && f.kind === 'file'))
})

test('024: a plan with an answer for every field has no questions and no submit click', () => {
  for (const [page, answers] of [[EXAMPLECO3, EXAMPLECO3_ANSWERS], [EXAMPLECO23, EXAMPLECO23_ANSWERS]]) {
    const root = tree(page)
    const { fields } = ashby.readForm(root)
    const plan = ashby.planFill(fields, answers)
    assert.deepEqual(plan.questions, [], page.url)
    assert.equal(plan.steps.length, fields.length, page.url)
    for (const step of plan.steps) {
      const node = find(root, step.ref)
      assert.ok(node, `${step.ref} exists`)
      assert.equal(isSubmitLike(node), false, `${step.label} must not be a submit control`)
    }
    const back = ashby.readBack(applySteps(root, plan.steps), plan.steps)
    assert.ok(back.every((row) => row.ok), JSON.stringify(back.filter((r) => !r.ok)))
  }
})

test('024: a required question the bank cannot answer comes back, and the rest is filled', () => {
  // The page generated from a fill record has no required flags; the real form marks this one, so the test does too.
  const root = structuredClone(tree(EXAMPLECO3))
  find(root, 'f10').props.required = true
  const answers = { ...EXAMPLECO3_ANSWERS }
  delete answers['Link we can look at:']
  const plan = ashby.planFill(ashby.readForm(root).fields, answers)
  assert.deepEqual(plan.questions, ['Link we can look at:'])
  assert.equal(plan.steps.length, 11)
})

test('024: the read-back reports a reformatted value as a mismatch, with both texts', () => {
  const fields = ashby.readForm(tree(EXAMPLECO3)).fields
  const phone = { ref: 'f6', action: 'fill', value: '07700 900000', label: 'Phone' }
  const root = structuredClone(tree(EXAMPLECO3))
  find(root, 'f6').props.value = '+44 7700 900000'
  const back = ashby.readBack(root, [{ ...phone, typed: '07700 900000' }])
  assert.equal(back[0].ok, false)
  assert.equal(back[0].typed, '07700 900000')
  assert.equal(back[0].shown, '+44 7700 900000')
  assert.ok(fields.length > 0)
})

test('024: an unknown, a review and a success page are told apart', () => {
  const heading = (name) => ({ ref: 'root', role: 'RootWebArea', name, children: [{ ref: 'h', role: 'heading', name, children: [] }] })
  assert.equal(ashby.readForm(heading('Something else')).page, 'unknown')
  assert.equal(ashby.readForm(heading('Review your application')).page, 'review')
  assert.equal(ashby.readForm(heading('Thank you, your application was received')).page, 'success')
})

test('024: only Submit is submit-like on every node of both recorded pages', () => {
  const walk = (node, out = []) => { out.push(node); for (const c of node.children ?? []) walk(c, out); return out }
  for (const page of [EXAMPLECO3, EXAMPLECO23]) {
    const hits = walk(tree(page)).filter((node) => isSubmitLike(node)).map((node) => node.name)
    assert.deepEqual(hits, ['Submit'], page.url)
  }
})

test('024: the privacy and terms boxes are ticked, binding consents go to the person, marketing stays alone', () => {
  const checkbox = (ref, name) => ({ ref, role: 'checkbox', name, props: { checked: false }, children: [] })
  const root = {
    ref: 'root', role: 'RootWebArea', name: 'Apply',
    children: [
      checkbox('a', 'I agree to the privacy policy'),
      checkbox('b', 'I have read and accept the terms and conditions'),
      checkbox('c', 'Send me marketing emails from time to time'),
      checkbox('d', 'I consent to a credit check'),
      checkbox('e', 'I confirm I am eligible for this scheme'),
      checkbox('f', 'I confirm that I am eligible to work in the UK'),
    ],
  }
  const { fields } = ashby.readForm(root)
  const out = boxes(fields)
  assert.deepEqual(out.tick.sort(), ['a', 'b', 'f'])
  assert.deepEqual(out.person.sort(), ['I confirm I am eligible for this scheme', 'I consent to a credit check'])
  assert.ok(!out.tick.includes('c') && !out.person.includes('c'))
})

test('024: a snapshot parsed back from the browser text reads the same fields', () => {
  const { text } = render(1, tree(EXAMPLECO3))
  const parsed = parseSnapshot(text)
  const got = ashby.readForm(parsed.root)
  assert.equal(got.page, 'form')
  assert.equal(got.fields.length, 12)
  assert.ok(got.fields.every((f) => f.ref.startsWith('1_')))
  const byLabel = new Map(got.fields.map((f) => [f.label, f]))
  assert.equal(byLabel.get('Resume').kind, 'file')
  assert.equal(byLabel.get('Tell us about an AI or agent system you built and shipped at a company.').kind, 'textarea')
  assert.equal(byLabel.get('Are you based in the UK?').kind, 'yes_no')
})

test('024: a checkbox clicks only when its answer is true, and a false one leaves it alone', () => {
  const fields = [
    { ref: 'a', label: 'Send me marketing emails', kind: 'checkbox' },
    { ref: 'b', label: 'I agree to the terms', kind: 'checkbox' },
  ]
  const plan = planFill(fields, { 'Send me marketing emails': false, 'I agree to the terms': true })
  assert.deepEqual(plan.steps.map((s) => [s.ref, s.value]), [['b', true]])
  assert.deepEqual(plan.questions, [])
})

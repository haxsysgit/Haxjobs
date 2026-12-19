// Plan 024 slice 4: SmartRecruiters' screening form from the Version 1 fill record; the privacy notice ticks, the
// diversity questions prefer not to say, and the profile page's Next is passed through.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import * as smart from '../smartrecruiters.mjs'
import { isSubmitLike } from '../adapter.mjs'

const PAGES = join(import.meta.dirname, '..', '..', '..', 'lab', 'fixtures', 'pages')
const PAGE = JSON.parse(readFileSync(join(PAGES, 'smartrecruiters', 'version1-business-analyst.json'), 'utf8'))
const form = smart.readForm(PAGE.root)
const answers = Object.fromEntries(form.fields
  .filter((f) => f.kind !== 'checkbox')
  .map((f) => [f.label, f.kind === 'file' ? '/tmp/sam-okafor-cv.pdf' : f.kind === 'yes_no' ? true : f.kind === 'choice' ? 'Prefer not to say' : f.kind === 'number' ? '30000' : 'Fixture answer']))

test('024: SmartRecruiters reads the Version 1 screening form with every field', () => {
  assert.equal(form.page, 'form')
  assert.equal(form.fields.length, 23)
  const by = new Map(form.fields.map((f) => [f.label, f]))
  assert.equal(by.get('Resume').kind, 'file')
  assert.equal(by.get('You declare that you have read and agree to the privacy notice of Version 1.').kind, 'checkbox')
  assert.equal(by.get('What is your current base salary?').kind, 'text')
})

test('024: the privacy notice ticks and a full plan answers the other 22 fields', () => {
  const out = smart.boxes(form.fields)
  assert.deepEqual(out.tick.map((ref) => form.fields.find((f) => f.ref === ref).label), ['You declare that you have read and agree to the privacy notice of Version 1.'])
  assert.deepEqual(out.person, [])
  const plan = smart.planFill(form.fields, answers)
  assert.deepEqual(plan.questions, [])
  assert.equal(plan.steps.length, 22)
  const nodes = (function walk(n, out = []) { out.push(n); for (const c of n.children ?? []) walk(c, out); return out })(PAGE.root)
  for (const step of plan.steps) assert.equal(isSubmitLike(nodes.find((n) => n.ref === step.ref)), false, step.label)
})

test('024: a SmartRecruiters profile page passes its Next through, and Next is not a submit', () => {
  const tree = { ref: 'root', role: 'RootWebArea', name: 'Profile', children: [
    { ref: 'name', role: 'textbox', name: 'First name', props: { value: '' } },
    { ref: 'next', role: 'button', name: 'Next', props: {} },
  ] }
  const got = smart.readForm(tree)
  assert.equal(got.page, 'form')
  assert.equal(got.next, 'next')
  assert.equal(isSubmitLike({ role: 'button', name: 'Next' }), false)
})

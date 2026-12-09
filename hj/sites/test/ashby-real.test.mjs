// 9 December: the first watched run on a real Ashby form (Trainline, .NET Backend) failed where the generated pages had
// passed. Ashby names every dropdown "Start typing...", asks Yes/No with two plain buttons and leaves radios ungrouped,
// with the question in the text above; it also has an autofill upload beside the real Resume field. These tests read
// the real recorded pages, so each of those is pinned.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import * as ashby from '../ashby.mjs'
import { entryOf, labelOf, pickOption, planFill } from '../adapter.mjs'

const REAL = join(import.meta.dirname, '..', '..', '..', 'lab', 'fixtures', 'pages', 'real')
const page = (f) => JSON.parse(readFileSync(join(REAL, f), 'utf8')).root
const byLabel = (fields) => Object.fromEntries(fields.map((f) => [labelOf(f.label), f]))

test('real Ashby (Trainline): each control is named by its question, and only Resume is the CV', () => {
  const form = ashby.readForm(page('ashby-trainline.json'))
  assert.equal(form.page, 'form')
  const f = byLabel(form.fields)
  const files = form.fields.filter((x) => x.kind === 'file')
  assert.deepEqual(files.map((x) => labelOf(x.label)), ['Resume'])
  assert.equal(f['What is your current notice period?']?.kind, 'choice')
  assert.equal(f['Where are you currently located?']?.kind, 'choice')
  assert.equal(f['Describe your gender']?.kind, 'choice')
  assert.ok(!form.fields.some((x) => x.label === 'Start typing...'), 'no field is named by its placeholder')
  const sponsor = f["Do you require sponsorship now or in the future to work in the job's location?"]
  assert.equal(sponsor?.kind, 'yes_no')
  assert.deepEqual(sponsor.options.map((o) => o.label), ['Yes', 'No'])
  assert.equal(sponsor.required, true)
  assert.equal(f['Are you able to commit to our hybrid working policy?']?.kind, 'yes_no')
  const pronouns = f['What are your preferred pronouns?']
  assert.equal(pronouns?.kind, 'yes_no')
  assert.equal(pronouns.options.length, 5)
  assert.equal(f['Do you have a disability?']?.options.length, 3)
  assert.equal(f['What are your salary expectations?']?.kind, 'number')
  assert.ok(!form.fields.some((x) => x.label === 'Yes' || x.label === 'No'), 'a Yes or No button is an option, not a field')
})

test('real Ashby (Masabi): the autofill upload is not the CV field', () => {
  const form = ashby.readForm(page('ashby-masabi.json'))
  assert.deepEqual(form.fields.filter((x) => x.kind === 'file').map((x) => labelOf(x.label)), ['Resume'])
})

test('a number field takes a number, and a sentence for it is a question for the person', () => {
  const fields = [{ ref: 'a', label: 'What are your salary expectations?', kind: 'number', required: true, value: '' }]
  assert.deepEqual(planFill(fields, { 'What are your salary expectations?': 'Open to discussion' }).questions, ['What are your salary expectations?'])
  assert.equal(planFill(fields, { 'What are your salary expectations?': '45000' }).steps[0]?.action, 'fill')
})

test('a dropdown option is picked from the list, never typed', () => {
  const options = [{ ref: 'o1', label: 'Immediately' }, { ref: 'o2', label: '1 month' }, { ref: 'o3', label: '3 months' }, { ref: 'o4', label: 'Other' }]
  assert.equal(pickOption(options, 'Available to start immediately.')?.ref, 'o1')
  assert.equal(pickOption(options, '1 month')?.ref, 'o2')
  assert.equal(pickOption(options, 'six weeks'), null)
  assert.equal(pickOption([{ ref: 'l', label: 'London, England, United Kingdom' }], 'London')?.ref, 'l')
})

test('a posting page leads to its form through the Application tab or an Apply control', () => {
  const posting = { role: 'RootWebArea', name: 'Engineer', children: [{ role: 'tab', ref: 't1', name: 'Overview' }, { role: 'tab', ref: 't2', name: 'Application' }] }
  assert.equal(entryOf(posting), 't2')
  assert.equal(entryOf({ role: 'RootWebArea', children: [{ role: 'link', ref: 'l1', name: 'Apply for this job' }] }), 'l1')
  assert.equal(entryOf({ role: 'RootWebArea', children: [{ role: 'button', ref: 'b1', name: 'Submit Application' }] }), null)
})

test('read-back finds a field by its question, and an option the page does not mark is unverified, not a match', async () => {
  const { readBack } = await import('../adapter.mjs')
  const tree = { role: 'RootWebArea', children: [
    { role: 'StaticText', name: 'What is your current notice period?' },
    { role: 'combobox', ref: 'n9', name: 'Start typing...', props: { value: 'Immediately' } },
    { role: 'StaticText', name: 'Do you require sponsorship now or in the future?' },
    { role: 'button', ref: 'y9', name: 'Yes' }, { role: 'button', ref: 'x9', name: 'No' },
    { role: 'StaticText', name: 'Are you neurodivergent?' },
    { role: 'radio', ref: 'r1', name: 'Yes' }, { role: 'radio', ref: 'r2', name: 'No', props: { checked: true } },
  ] }
  const back = readBack(tree, [
    { ref: 'old1', label: 'What is your current notice period?', action: 'select', value: 'Immediately' },
    { ref: 'old2', label: 'Do you require sponsorship now or in the future?', action: 'click', value: 'Yes' },
    { ref: 'old3', label: 'Are you neurodivergent?', action: 'click', value: 'No' },
  ])
  assert.equal(back[0].ok, true, JSON.stringify(back[0]))
  assert.equal(back[1].ok, null)
  assert.equal(back[1].unverified, true)
  assert.equal(back[2].ok, true, JSON.stringify(back[2]))
})

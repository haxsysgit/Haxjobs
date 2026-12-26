// Plan 014 S5: the recruiter-side seniority check (Part E). It reads the years a posting asks for and the person's years
// for one profile from that profile's own experience, and says pass, flag or fail with the sentence it read. It never
// blocks a role by itself. Written before the code.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { writePerson } from './helpers.mjs'
import { yearsAsked, titleSeniority, personYears, seniorityCheck } from '../lib/seniority.mjs'

const HJ = join(import.meta.dirname, '..', 'bin', 'hj.mjs')
const experience = (start, end) => ({ values: { start, end }, meta: { default: { source: 'source/test', status: 'user_reported', usage: 'usable' } } })
const modelWith = (objects) => ({ schema: 'hax.model/3', revision: 1, themes: [], objects })

// Two overlapping roles (18 months together), and a project: the project counts for nothing.
const OVERLAP = modelWith({
  'experience/a': experience('2020-01', '2020-12'),
  'experience/b': experience('2020-07', '2021-06'),
  'project/p': { values: { name: 'A project', start: '2019-01' }, meta: { default: { source: 'source/test', status: 'user_reported', usage: 'usable' } } },
})
const OVERLAP_PROFILE = { id: 'career', lead_with: ['experience/a', 'experience/b', 'project/p'] }

// Two clean years, for the boundaries: 24 months.
const TWO_YEARS = modelWith({ 'experience/two': experience('2020-01', '2021-12') })
const TWO_YEARS_PROFILE = { id: 'career', lead_with: ['experience/two'] }

test('S5: yearsAsked reads the forms a posting uses, with the sentence it read', () => {
  assert.equal(yearsAsked('5+ years of experience in Python').years, 5)
  assert.equal(yearsAsked("3-5 years' experience").years, 3, 'a range counts from its lower bound')
  assert.equal(yearsAsked('at least two years working in data').years, 2)
  assert.equal(yearsAsked('minimum of two years of experience').years, 2)
  assert.equal(yearsAsked('5 or more years of experience in data').years, 5)
  assert.equal(yearsAsked("five years' experience in a data role").years, 5, 'numbers in words up to ten')
  assert.match(yearsAsked('5+ years of experience in Python').sentence, /5\+ years of experience/)
})

test('S5: yearsAsked leaves out a company story and a benefit', () => {
  assert.equal(yearsAsked('founded over 20 years ago'), null)
  assert.equal(yearsAsked('after 2 years of service you get extra leave'), null)
  assert.equal(yearsAsked('We have over 20 years of experience in business'), null, 'the company speaks about itself')
})

test('S5: yearsAsked returns the highest of several requirements', () => {
  const r = yearsAsked('2 years of experience in support. 5+ years of experience in Python.')
  assert.equal(r.years, 5)
  assert.match(r.sentence, /5\+ years/)
})

test('S5: titleSeniority reads the words in a role title', () => {
  assert.deepEqual(titleSeniority('Senior AI Engineer'), ['senior'])
  assert.deepEqual(titleSeniority('Graduate Data Analyst'), ['graduate'])
  assert.deepEqual(titleSeniority('Lead Engineer'), ['lead'])
  assert.deepEqual(titleSeniority('Head of Data'), ['head'])
  assert.deepEqual(titleSeniority('Engineering Manager'), ['manager'])
})

test('S5: personYears counts overlapping months once, ignores projects, and reads no end as now', () => {
  assert.equal(personYears(OVERLAP, OVERLAP_PROFILE, { now: new Date('2026-06-15T00:00:00Z') }).years, 1.5)
  assert.deepEqual(personYears(OVERLAP, OVERLAP_PROFILE).from, ['experience/a', 'experience/b'])
  const open = modelWith({ 'experience/open': experience('2026-01', null) })
  assert.equal(personYears(open, { id: 'career', lead_with: ['experience/open'] }, { now: new Date('2026-06-15T00:00:00Z') }).years, 0.5)
})

test('S5: seniorityCheck gives pass, flag and fail on the boundaries', () => {
  const now = new Date('2026-06-15T00:00:00Z')
  const check = (text, title = 'AI Engineer') => seniorityCheck({ text, title }, TWO_YEARS, TWO_YEARS_PROFILE, { now })
  const p = check('2+ years of experience required')
  assert.equal(p.result, 'pass')
  assert.equal(p.asked, 2)
  assert.equal(p.has, 2)
  assert.equal(p.profile, 'career')
  assert.equal(check('3+ years of experience required').result, 'flag')
  assert.equal(check('5+ years of experience required').result, 'flag', 'three years over is still a flag')
  assert.equal(check('6+ years of experience required').result, 'fail', 'more than three years over fails')
})

test('S5: seniorityCheck fails a senior title whatever the years, and flags lead or manager', () => {
  const now = new Date('2026-06-15T00:00:00Z')
  const s = seniorityCheck({ text: 'Building agents. 1+ years of experience', title: 'Senior AI Engineer' }, TWO_YEARS, TWO_YEARS_PROFILE, { now })
  assert.equal(s.result, 'fail')
  assert.deepEqual(s.title_words, ['senior'])
  assert.equal(seniorityCheck({ text: 'Building agents.', title: 'Staff Engineer' }, TWO_YEARS, TWO_YEARS_PROFILE, { now }).result, 'fail')
  assert.equal(seniorityCheck({ text: 'Building agents.', title: 'Lead Engineer' }, TWO_YEARS, TWO_YEARS_PROFILE, { now }).result, 'flag')
  assert.equal(seniorityCheck({ text: 'Building agents.', title: 'Engineering Manager' }, TWO_YEARS, TWO_YEARS_PROFILE, { now }).result, 'flag')
})

test('S5: hj posting gates --file --profile prints the seniority line', () => {
  const root = mkdtempSync(join(tmpdir(), 'hj-seniority-'))
  try {
    writePerson(root)
    writeFileSync(join(root, 'Test_Person_Applicant_Model.json'), JSON.stringify(TWO_YEARS))
    const posting = join(root, 'posting.txt')
    writeFileSync(posting, 'Title: Senior AI Engineer\n\nWe need 6+ years of experience in Python.\n')
    mkdirSync(join(root, 'campaign', 'cv'), { recursive: true })
    writeFileSync(join(root, 'campaign', 'cv', 'llm-applications.md'), '# CV\n')
    writeFileSync(join(root, 'campaign', 'profiles.json'), JSON.stringify({
      schema: 'hax.profiles/1',
      profiles: [{ id: 'career', name: 'Career', kind: 'office', covers: ['AI Engineer'], lead_with: ['experience/two'], cv: ['llm-applications.md'], why: 'test' }],
    }))
    const out = execFileSync('node', [HJ, 'posting', 'gates', '--file', posting, '--profile', 'career'], { env: { ...process.env, HJ_ROOT: root }, encoding: 'utf8' })
    assert.match(out, /^seniority: fail/m)
    assert.match(out, /6\+ years of experience/)
    assert.match(out, /2(?:\.0)? years/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

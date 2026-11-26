// Plan 013.5 B: the right-to-work and clearance gates in code (fit step 4; targeting §1). The posting's own sentences
// decide: a requirement for long-term, permanent, indefinite, settled or unrestricted right to work, a Graduate route
// not accepted, security clearance, or years of UK residence is a fail; the same words in a list of options, and
// questions about sponsorship in the future, are flags for fit to read. Written before the code.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { findRoot } from '../lib/root.mjs'
import { postingGates } from '../lib/gates.mjs'

const REAL = findRoot(join(import.meta.dirname, '..', '..'))
const HJ = join(import.meta.dirname, '..', 'bin', 'hj.mjs')
const g = (text) => postingGates(text)
const posting = (app) => readFileSync(join(REAL, 'campaign', 'applications', app, 'posting.md'), 'utf8')

test('B: a stated requirement for long-term right to work fails, with the sentence', () => {
  for (const t of [
    'Applicants must already have the unrestricted right to work in the UK to be considered.',
    'You must have indefinite leave to remain.',
    'Candidates are required to hold permanent right to work in the UK.',
    'This role requires long-term right to work.',
  ]) {
    const r = g(t)
    assert.equal(r.verdict, 'fail', t)
    assert.equal(r.gates.find((x) => x.result === 'fail').gate, 'right_to_work', t)
    assert.ok(r.gates.find((x) => x.result === 'fail').sentence.length > 10)
  }
})

test('B: the Graduate route refused, clearance, and years of residence fail', () => {
  assert.equal(g('Unfortunately we cannot accept applicants on the Graduate visa.').gates[0].gate, 'graduate_route')
  assert.equal(g('Eligibility: UK SC Clearance eligibile.').verdict, 'fail')
  assert.equal(g('You may need to be eligible for UK Security Clearance (SC).').gates[0].gate, 'clearance')
  assert.equal(g('You will need 5 years of continuous UK residence.').gates[0].gate, 'residence')
  assert.equal(g('BPSS checks apply to all staff.').verdict, 'pass', 'baseline checks are not clearance')
})

test('B: the same words in a list of options, and future sponsorship questions, are flags, not fails', () => {
  const opts = g('[ValueSelect]: I am a British or Irish Citizen / I hold a type of visa that gives me the permanent right to work in the UK (i.e. Indefinite Leave to Remain) / I hold another type of visa')
  assert.equal(opts.verdict, 'flag')
  const fut = g('Will you now or in the future require sponsorship for employment visa status? (Yes / No)')
  assert.equal(fut.verdict, 'flag')
  assert.equal(fut.gates[0].gate, 'future_sponsorship')
  assert.match(fut.gates[0].rule, /Yes/, 'the answer bank says Yes; a form may knock it out')
})

test('B: no sponsorship on offer passes; he needs none', () => {
  for (const t of ['Please note: sponsorship is not available.', 'Note: we cannot sponsor visas.', 'Clarion are not able to offer visa sponsorship.']) assert.equal(g(t).verdict, 'pass', t)
})

test('B: on saved postings: Elexon and Version 1 fail, Lendable flags, Lloyds passes', () => {
  const at = (app) => (existsSync(join(REAL, 'campaign', 'applications', app, 'posting.md')) ? g(posting(app)).verdict : null)
  assert.equal(at('2026-11-22-elexon-hr-systems-data-ai-analyst'), 'fail')
  assert.equal(at('2026-11-18-version1-associate-itsm-analyst'), 'fail')
  assert.equal(at('2026-11-02-lendable-ai-engineer'), 'flag')
  assert.equal(at('2026-11-16-lloyds-data-science-ai-graduate-manchester'), 'pass')
})

test('B: hj posting gates on the command line', () => {
  const out = execFileSync('node', [HJ, 'posting', 'gates', '2026-11-22-elexon-hr-systems-data-ai-analyst'], { env: { ...process.env, HJ_ROOT: REAL }, encoding: 'utf8' })
  assert.match(out, /^verdict: fail/m)
  assert.match(out, /unrestricted right to work/)
})

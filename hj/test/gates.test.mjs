// Plan 013.5 B: the right-to-work and clearance gates in code (the assess gates; targeting §1). The posting's own sentences
// decide: a requirement for long-term, permanent, indefinite, settled or unrestricted right to work, a Graduate route
// not accepted, security clearance, or years of UK residence is a fail; the same words in a list of options, and
// questions about sponsorship in the future, are flags for assess to read. Written before the code.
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

test('B: on saved postings: Elexon and Version 1 fail, Lendable flags; Lloyds flags without the dates', () => {
  const at = (app) => (existsSync(join(REAL, 'campaign', 'applications', app, 'posting.md')) ? g(posting(app)).verdict : null)
  assert.equal(at('2026-11-22-elexon-hr-systems-data-ai-analyst'), 'fail')
  assert.equal(at('2026-11-18-version1-associate-itsm-analyst'), 'fail')
  assert.equal(at('2026-11-02-lendable-ai-engineer'), 'flag')
  // 2026-12-03: a two-year scheme is now compared with the end date; without the dates given it is a flag, with them a
  // fail (it runs past the end date and Lloyds does not sponsor graduate schemes). See the duration tests below.
  assert.equal(at('2026-11-16-lloyds-data-science-ai-graduate-manchester'), 'flag')
})

test('B: hj posting gates on the command line', () => {
  const out = execFileSync('node', [HJ, 'posting', 'gates', '2026-11-22-elexon-hr-systems-data-ai-analyst'], { env: { ...process.env, HJ_ROOT: REAL }, encoding: 'utf8' })
  assert.match(out, /^verdict: fail/m)
  assert.match(out, /unrestricted right to work/)
})

// 2026-12-03, Serco HMP Thameside: "Have at least two years remaining on your current visa" passed the gates. A stated
// minimum of time left on the right to work is now read and compared with person/right-to-work.valid_until.
test('time remaining: a required minimum longer than what is left fails; shorter passes; unknown is a flag', () => {
  const serco = 'Have at least two years remaining on your current visa to ensure sufficient time in the role.'
  const at = { validUntil: '2028-10-16', today: '2026-12-03' }
  const r = postingGates(serco, at)
  assert.equal(r.verdict, 'fail')
  assert.equal(r.gates[0].gate, 'time_remaining')
  assert.match(r.gates[0].rule, /22 months/)
  assert.equal(postingGates('You must have at least 12 months remaining on your visa.', at).verdict, 'pass')
  assert.equal(postingGates('A minimum of 24 months left on your right to work is required.', at).verdict, 'fail')
  assert.equal(postingGates('Your visa must have at least 18 months validity remaining.', at).verdict, 'pass')
  assert.equal(postingGates(serco).verdict, 'flag', 'without the date, assess reads it')
  assert.equal(postingGates('We have two years of remaining budget on this project.', at).verdict, 'pass', 'not about the visa')
})

test('time remaining: the saved Serco posting fails through the command, from the model', () => {
  const app = '2026-12-03-serco-operational-support-officer'
  if (!existsSync(join(REAL, 'campaign', 'applications', app, 'posting.md'))) return
  const out = execFileSync(process.execPath, [HJ, 'posting', 'gates', app], { cwd: REAL, encoding: 'utf8' })
  assert.match(out, /verdict: fail/)
  assert.match(out, /time_remaining/)
})

// 2026-12-03 audit: every rule that has to be compared with the right-to-work end date or with UK residence. The
// sentences are from saved postings (named) unless marked as made up for the wording the task names.
const RTW = { validUntil: '2028-10-16', today: '2026-12-03', ukResidence: 'less than 3 years (as of 2026-11-19); no travel abroad planned for the next 2 years' }
const gate = (t, name) => postingGates(t, RTW).gates.find((x) => x.gate === name)

test('residence: "lived in the UK for at least N years" is read and compared with uk_residence', () => {
  // Serco HMP Thameside, 2026-12-03.
  const serco = 'Have lived in the UK for at least one year, as the vetting process requires a counter-signatory from a recognised professional who has known you for that duration.'
  const r = postingGates(serco, RTW)
  assert.equal(r.verdict, 'flag', 'one year against "less than 3 years" cannot be decided: flag, never pass')
  assert.equal(r.gates[0].gate, 'residence')
  assert.equal(postingGates('You must have lived in the UK for the last 5 years.', RTW).verdict, 'fail', '5 against less than 3')
  assert.equal(postingGates('Applicants must have been resident in the UK for a minimum of three years.', RTW).verdict, 'fail')
  assert.equal(postingGates('You will need 5 years of continuous UK residence.', RTW).verdict, 'fail')
  assert.equal(postingGates('You will need 2 years of UK residence.', RTW).verdict, 'flag', 'below the bound: cannot decide')
  assert.equal(postingGates('You will need 5 years of continuous UK residence.', { ...RTW, ukResidence: undefined }).verdict, 'flag', 'no residence given: flag')
  assert.equal(postingGates('A counter-signatory who has known you for 3 years is required for vetting.', RTW).verdict, 'flag', 'counter-signatory wording is read')
})

test('residence: living in a region for the job is not a residence test', () => {
  // Clarion Housing, 2026-11-22.
  assert.equal(postingGates('You are required to reside in England or Wales for the duration of your employment.', RTW).verdict, 'pass')
})

test('duration: a programme or contract that runs past the end date flags, and fails with no sponsorship or a duration requirement', () => {
  // Lloyds Data Science & AI graduate scheme, 2026-11-16: two years, no start date, no sponsorship for graduate schemes.
  assert.equal(postingGates('This two-year programme blends office and home working.', RTW).verdict, 'flag', 'runs past 2028-10-16 even if it started today')
  assert.equal(gate('This two-year programme blends office and home working.', 'duration').result, 'flag')
  const lloyds = 'This two-year programme blends office and home working.\n"Sponsorship is not offered for graduate schemes."'
  assert.equal(postingGates(lloyds, RTW).verdict, 'fail', 'runs past the end date and they will not sponsor')
  // The task's example: a two-year programme starting September 2027.
  const sept = 'Programme start date: September 2027\nThis is a two-year programme for graduates.'
  assert.equal(postingGates(sept, RTW).verdict, 'flag')
  assert.match(gate(sept, 'duration').rule, /2029-09/)
  // Short contracts fit: Elexon 12-month FTC, Mitie 6 month FTC, Aptura 3-month contract, Wheely 12 month programme.
  for (const t of [
    'We’re looking for an HR Systems, Data & AI Analyst (Grade 9) to join our Human Resources team at Elexon on a 12-month fixed-term contract.',
    'Guest Services Receptionist – 6 Month Fixed Term Contract',
    'In this 3-month contract, you will apply your knowledge to improve AI reasoning across complex financial workflows.',
    'Our Associate Product Manager programme is a 12 month programme for early-career product people.',
  ]) assert.equal(gate(t, 'duration'), undefined, t)
  // Years of experience asked of the candidate are not a term (Databricks, Anabas, 2026-11).
  for (const t of ['- Min 4 years experience in DS, ML, AI', 'Minimum of 3 years experience is a must.']) assert.equal(gate(t, 'duration'), undefined, t)
  // Network Rail, 2026-11-04: the whole scheme asked for, its length not given: a flag.
  assert.equal(gate('Applicants must have the right to work in the UK for the full duration of the graduate scheme.', 'duration').result, 'flag')
  // LSEG, 2026-11-05: a graduate year starting September 2027 ends September 2028, inside the end date.
  assert.equal(gate('Programme start date: September 2027\nThe Graduate Program is a 12-month experience with two six-month rotations.', 'duration'), undefined)
})

test('duration: "able to work in the UK for the duration of the contract" is compared with the contract\'s end', () => {
  // Made up for the wording the task names.
  const req = 'You must be able to work in the UK for the duration of the contract.'
  assert.equal(postingGates(req, RTW).verdict, 'flag', 'no length given: assess reads it')
  assert.equal(postingGates(`This is a 12-month fixed-term contract. ${req}`, RTW).verdict, 'pass', 'ends inside the end date')
  assert.equal(postingGates(`This is a 24-month fixed-term contract. ${req}`, RTW).verdict, 'fail', 'ends after it')
  assert.equal(postingGates('You must have the right to work in the UK for the duration of your employment.', RTW).verdict, 'flag', 'a permanent role: assess reads it')
})

test('right to work "without restrictions for the duration" of a programme is read (LSEG, 2026-11-05)', () => {
  const lseg = 'Programme start date: September 2027\nIdeal candidates will have the right to work in the UK without restrictions for the duration of the graduate programme and join us on a permanent basis from day one.'
  const r = postingGates(lseg, RTW)
  assert.equal(r.verdict, 'flag', '"ideal" is not a requirement; and the permanent job runs on past it')
  assert.ok(r.gates.some((x) => x.gate === 'right_to_work'))
  assert.equal(postingGates('You must have the right to work in the UK without restrictions.', RTW).verdict, 'fail')
})

test('nationality: "must be a British National" fails (Mitie visitor escort, 2026-11-27)', () => {
  const r = postingGates('Must be a British National and eligible to obtain DV (Developed Vetting) clearance (in‑depth and intrusive clearance process).', RTW)
  assert.equal(r.verdict, 'fail')
  assert.ok(r.gates.some((x) => x.gate === 'nationality' && x.result === 'fail'))
  assert.equal(postingGates('We welcome applicants regardless of race, gender, nationality, religion or age.', RTW).verdict, 'pass')
})

test('rightToWorkDates hands the gate the end date and uk_residence from the model', async () => {
  const { rightToWorkDates } = await import('../lib/gates.mjs')
  const vals = { 'person/right-to-work.valid_until': '2028-10-16', 'person/right-to-work.uk_residence': 'less than 3 years' }
  const r = rightToWorkDates((p) => ({ ok: true, value: vals[p] }), '2026-12-03')
  assert.deepEqual(r, { validUntil: '2028-10-16', ukResidence: 'less than 3 years', today: '2026-12-03' })
})

test('duration: the saved Lloyds and LSEG postings, with the model\'s dates', () => {
  const at = (app) => (existsSync(join(REAL, 'campaign', 'applications', app, 'posting.md')) ? postingGates(posting(app), RTW) : null)
  const lloyds = at('2026-11-16-lloyds-data-science-ai-graduate-manchester')
  if (lloyds) { assert.equal(lloyds.verdict, 'fail'); assert.equal(lloyds.gates[0].gate, 'duration'); assert.match(lloyds.gates[0].rule, /no sponsorship/) }
  const lseg = at('2026-11-05-lseg-product-market-planning-graduate')
  if (lseg) { assert.equal(lseg.verdict, 'flag'); assert.ok(lseg.gates.some((x) => x.gate === 'right_to_work')) }
  const serco = at('2026-12-03-serco-operational-support-officer')
  if (serco) { assert.equal(serco.verdict, 'fail'); assert.ok(serco.gates.some((x) => x.gate === 'residence' && x.result === 'flag')) }
})

test('Plan 016: a person who needs sponsorship cannot take a posting that offers none', () => {
  const needs = { sponsorshipNow: true }
  assert.equal(postingGates('We are sorry, we cannot offer visa sponsorship for this role.', needs).verdict, 'fail')
  assert.equal(postingGates('You must have the right to work in the UK without sponsorship.', needs).verdict, 'fail')
  assert.equal(postingGates('Sponsorship is not available for this role.', needs).verdict, 'fail')
  // the same posting with a person who has full right to work, or no answer, is not stopped by it
  assert.equal(postingGates('We are sorry, we cannot offer visa sponsorship for this role.').verdict, 'pass')
  assert.equal(postingGates('We are sorry, we cannot offer visa sponsorship for this role.', { sponsorshipNow: false }).verdict, 'pass')
  // a form option is read as a flag, as every other rule reads one
  assert.equal(postingGates('Will you need sponsorship now or in the future? Yes / No', needs).verdict, 'flag')
})

// Owner, 2026-11-05 (to Hax): "i dont think that answer bank was built accurately ... it fails to mention
// it mightve been a dropdown with different options and we chose to add in the best option". Built
// 2026-11-14, tests first. A fill record's fields can say what kind of field each was, the options the form
// offered, whether the answer was typed or picked, who decided it and which bank entry it came from; `hj bank
// seen` writes each one into the bank as a dated occurrence for that form, so the bank shows how an answer was
// given, not only that it was.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { appendFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { recordFill } from '../lib/fill.mjs'
import { recordSeen } from '../lib/bank.mjs'
import { writePerson } from './helpers.mjs'

const APP = '2026-11-14-faculty-ml-engineer'
const URL = 'https://jobs.ashbyhq.com/faculty/1d3f/application'
const NOW = new Date('2026-11-14T02:17:00Z')
const SPONSOR = 'Do you require visa sponsorship either now, or at any point in the future, to work in the UK?'
const SOURCE = 'Where did you first hear about Faculty?'
const SOURCE_OPTIONS = ['LinkedIn - advertised role', 'Faculty Employee', 'Other']

const BANK = {
  bank_id: 'test-bank', revision: 5, as_of: '2026-11-07',
  change_log: [{ revision: 5, date: '2026-11-07', summary: 'earlier' }],
  entries: [
    { id: 'question/full-name', category: 'identity', wordings: ['Full name', 'Name'], answer_type: 'text', answer_from: 'person/identity.full_name', autonomy: 'agent_fills', seen_in: [] },
    { id: 'question/sponsorship', category: 'right_to_work', wordings: ['Do you require visa sponsorship, either now or in the future, to work in the UK?'], answer_type: 'yes_no', answer_from: 'person/right-to-work.sponsorship_later', render: 'Yes', autonomy: 'agent_fills', seen_in: ['2026-11-02-older-role'] },
    { id: 'question/how-did-you-hear', category: 'source', wordings: ['How did you hear about us / this vacancy?'], answer_type: 'choice', answer_from: 'rule', rule: 'the honest channel', autonomy: 'agent_fills', seen_in: [] },
    { id: 'question/age-range', category: 'monitoring', wordings: ['What is your age range?'], answer_type: 'choice', answer_from: null, autonomy: 'owner_only', seen_in: [] },
  ],
}

function campaign() {
  const root = mkdtempSync(join(tmpdir(), 'hj-bank-'))
  const m = writePerson(root, { revision: 22 })
  mkdirSync(join(root, 'campaign', 'applications', APP), { recursive: true })
  writeFileSync(join(root, m.paths.answer_bank), JSON.stringify(BANK, null, 2) + '\n')
  appendFileSync(join(root, m.paths.timeline), JSON.stringify({ ts: '2026-11-14T01:14:20Z', event: 'role/scored', app_id: APP, campaign_id: 'c1', model_revision: 22, by: 'agent', model: 'claude-opus-5-5', company: 'Faculty', role: 'MLE', url: URL, first_seen_at: '2026-11-14', verdict: 'MAYBE', score: 48 }) + '\n')
  return { root, bankFile: join(root, m.paths.answer_bank) }
}
const bankOf = (file) => JSON.parse(readFileSync(file, 'utf8'))

const FIELDS = [
  { label: 'Name*', value: 'Test Person', kind: 'text', bank: 'question/full-name' },
  { label: SPONSOR, value: 'Yes', kind: 'yes_no', options: ['Yes', 'No'] },
  { label: SOURCE, value: 'Other', kind: 'choice', options: SOURCE_OPTIONS, bank: 'question/how-did-you-hear' },
  { label: "If 'other', please provide details", value: 'Faculty careers page', kind: 'text', bank: 'question/how-did-you-hear' },
  { label: 'What is your age range?', value: '25-34', kind: 'choice', options: ['18-24', '25-34'], by: 'owner' },
  { label: 'CV*', value: 'Test_Person_CV.pdf', kind: 'file' },
  { label: 'Have you used our product?', value: 'No', kind: 'yes_no', options: ['Yes', 'No'], by: 'owner' },
]

test('fill record keeps how each field was answered, and says typed or picked when the caller does not', () => {
  const { root } = campaign()
  try {
    const r = recordFill(root, { appId: APP, url: URL, fields: [...FIELDS.slice(0, 3), 'Email=t@p.co'], now: NOW })
    const [name, sponsor, source, email] = r.record.fields
    assert.deepEqual(name, { label: 'Name*', value: 'Test Person', kind: 'text', given_as: 'typed', bank: 'question/full-name', by: 'agent' })
    assert.deepEqual(sponsor, { label: SPONSOR, value: 'Yes', kind: 'yes_no', options: ['Yes', 'No'], given_as: 'picked', by: 'agent' })
    assert.equal(source.given_as, 'picked')
    assert.deepEqual(source.options, SOURCE_OPTIONS)
    assert.deepEqual(email, { label: 'Email', value: 't@p.co' }, 'a plain label=value field keeps its old shape')
    // An optional box left alone is recorded as left blank, not ticked (Faculty's contact box, 2026-11-14).
    const box = recordFill(root, { appId: APP, url: URL, fields: [{ label: 'Contact me for a year', value: '', kind: 'checkbox', options: ['I agree'] }], now: NOW, dryRun: true })
    assert.equal(box.record.fields[0].given_as, 'left_blank')
    assert.throws(() => recordFill(root, { appId: APP, url: URL, fields: [{ label: 'X', value: 'y', kind: 'dropdownish' }], now: NOW }), /kind must be one of/)
    assert.throws(() => recordFill(root, { appId: APP, url: URL, fields: [{ label: 'X', value: 'y', kind: 'choice', options: ['a', 'b'] }], now: NOW }), /not one of the options/)
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('bank seen: each answered field becomes a dated occurrence on its bank entry, with the options and who decided', () => {
  const { root, bankFile } = campaign()
  try {
    recordFill(root, { appId: APP, url: URL, site: 'ashby', fields: FIELDS, now: NOW })
    const r = recordSeen(root, { appId: APP, now: NOW })
    const bank = bankOf(bankFile)
    const b03 = bank.entries.find((e) => e.id === 'question/sponsorship')
    assert.deepEqual(b03.occurrences, [{ app_id: APP, date: '2026-11-14', site: 'ashby', question: SPONSOR, kind: 'yes_no', options: ['Yes', 'No'], given: 'Yes', given_as: 'picked', by: 'agent' }])
    assert.deepEqual(b03.seen_in, ['2026-11-02-older-role', APP])
    const h09 = bank.entries.find((e) => e.id === 'question/how-did-you-hear')
    assert.deepEqual(h09.occurrences.map((o) => [o.question, o.given, o.given_as]), [[SOURCE, 'Other', 'picked'], ["If 'other', please provide details", 'Faculty careers page', 'typed']])
    assert.deepEqual(h09.seen_in, [APP], 'one role is listed once, however many of its fields used the entry')
    // An owner_only answer is recorded as met, never stored (never_store).
    const e09 = bank.entries.find((e) => e.id === 'question/age-range')
    assert.equal(e09.occurrences[0].given, null)
    assert.equal(e09.occurrences[0].by, 'owner')
    // A question the bank does not know is named, not invented; an upload is not a bank question.
    assert.deepEqual(r.unmatched.map((u) => u.question), ['Have you used our product?'])
    assert.deepEqual(r.skipped.map((s) => s.question), ['CV*'])
    assert.equal(bank.revision, 6)
    assert.equal(bank.as_of, '2026-11-14')
    assert.equal(bank.change_log.at(-1).revision, 6)
    assert.match(bank.change_log.at(-1).summary, new RegExp(`${APP}: 5 answers recorded as given`))
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('bank seen: running it twice adds nothing; a dry run writes nothing; an unknown bank id is refused', () => {
  const { root, bankFile } = campaign()
  try {
    recordFill(root, { appId: APP, url: URL, fields: FIELDS.slice(0, 3), now: NOW })
    const before = readFileSync(bankFile, 'utf8')
    const dry = recordSeen(root, { appId: APP, now: NOW, dryRun: true })
    assert.equal(dry.dry_run, true)
    assert.equal(dry.recorded.length, 3)
    assert.equal(readFileSync(bankFile, 'utf8'), before, 'the dry run wrote nothing')
    recordSeen(root, { appId: APP, now: NOW })
    const once = readFileSync(bankFile, 'utf8')
    const again = recordSeen(root, { appId: APP, now: NOW })
    assert.equal(again.recorded.length, 0)
    assert.equal(again.already.length, 3)
    assert.equal(readFileSync(bankFile, 'utf8'), once, 'the second run left the bank as it was')
    assert.throws(() => recordSeen(root, { appId: APP, fields: [{ label: 'X', value: 'y', bank: 'zz9' }], now: NOW }), /no bank entry zz9/)
    // An id renamed by Plan 010 (model/renames.json) is refused too, and the message names the new id.
    mkdirSync(join(root, 'model'), { recursive: true })
    writeFileSync(join(root, 'model', 'renames.json'), JSON.stringify({ claims: {}, bank: { f01: 'form.pay.01' }, bank_to_questions: { 'form.pay.01': ['question/salary-expectations'] } }))
    assert.throws(() => recordSeen(root, { appId: APP, fields: [{ label: 'Pay', value: 'y', bank: 'f01' }], now: NOW }), /f01 is an old id: it is now question\/salary-expectations/)
    assert.equal(readFileSync(bankFile, 'utf8'), once)
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('bank seen: with no fill record it needs the fields given; the command line prints what it did', () => {
  const { root, bankFile } = campaign()
  try {
    assert.throws(() => recordSeen(root, { appId: APP, now: NOW }), /no fill record for/)
    const file = join(root, 'fields.json')
    writeFileSync(file, JSON.stringify(FIELDS.slice(1, 3)))
    const hj = join(import.meta.dirname, '..', 'bin', 'hj.mjs')
    const out = execFileSync(process.execPath, [hj, 'bank', 'seen', APP, '--fields-file', file], { cwd: root, env: { ...process.env, HJ_ROOT: '' }, encoding: 'utf8' })
    assert.match(out, /2 answers recorded/)
    const occ = bankOf(bankFile).entries.find((e) => e.id === 'question/sponsorship').occurrences
    assert.equal(occ.length, 1)
    // Fields from a file get the same treatment as a fill record (found 2026-11-14 on the Faculty backfill).
    assert.equal(occ[0].given_as, 'picked')
    assert.equal(occ[0].site, null, 'no site given')
    const site = recordSeen(root, { appId: APP, fields: [FIELDS[0]], site: 'ashby', now: NOW })
    assert.equal(site.recorded.length, 1)
    assert.equal(bankOf(bankFile).entries.find((e) => e.id === 'question/full-name').occurrences[0].site, 'ashby')
  } finally { rmSync(root, { recursive: true, force: true }) }
})

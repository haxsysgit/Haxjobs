// Plan 033 S1: the v3 reads (full readModel, readBank, readRules) on a fixture person: shape, counts and the
// server-side privacy scrub. The privacy assertions follow the design generator's: no date of birth, equality value,
// pay number, phone, address or real email survives; only example.com placeholders remain.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readModel, readBank, readRules, makeResource } from '../haxjobs-data/index.js'

const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })

const EMAIL = 'ada.real@realmail.test'
const PHONE = '7123 456789'
const POSTCODE = 'NW1 1AA'
const DOB = '1997-03-14'
const RTW = '2029-09-30'

function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'hj-v3-reads-'))
  made.push(root)
  mkdirSync(join(root, 'model'), { recursive: true })
  const obj = (id, values, meta = {}, history = []) => ({
    id, values,
    meta: { default: { source: 'source/owner-2026-01-01-acme', status: 'user_reported', usage: 'usable', ...meta } },
    history,
  })
  const objects = {
    'person/identity': obj('person/identity', {
      full_name: 'Ada Example', given_name: 'Ada', family_name: 'Example', legal_name: 'Ada Example', preferred_name: 'ada',
      pronouns: 'she/her', nationality: 'Nigerian', age: 29, date_of_birth: DOB,
    }),
    'person/contact': obj('person/contact', {
      email: EMAIL, phone: { number: PHONE, country_code: '+44', type: 'mobile' },
      postal_address: { line1: '12 Secret Lane', line2: 'Camden', city: 'London', postcode: POSTCODE, country: 'United Kingdom' },
      city: 'London', country: 'United Kingdom',
    }),
    'person/equality': obj('person/equality', { gender: 'Female', ethnic_origin: 'Black / African', disability: 'None', religion: 'Christianity - Protestant', sexual_orientation: 'Heterosexual' }),
    'person/right-to-work': obj('person/right-to-work', { public_wording: 'full right to work in the UK', valid_until: RTW, granted_on: '2025-09-30', route: 'Graduate' }),
    'person/availability': obj('person/availability', { earliest_start: 'Available to start immediately.', work_schedule: 'Acme, 14:00 to 22:00, four on two off' }),
    'preference/location': obj('preference/location', { home: 'London', places: ['London', 'Remote UK'], commute_ok: ['London'], office_days_ok: 'up to three days' }),
    'preference/pay': obj('preference/pay', { currency: 'GBP', floor: 28000, target_min: 40000, target_max: 50000, on_forms: 'Open to discussion', basis: 'floor 28000 lowered by the owner' }),
    'preference/contract': obj('preference/contract', { on_forms: 'Permanent', tie_ins: 'None' }),
    'preference/shifts': obj('preference/shifts', { preferred: [['22:00', '05:00']], late: [['14:00', '22:00']] }),
    'preference/equality-answers': obj('preference/equality-answers', {
      set: {
        ethnic_origin: { first_choice: ['Prefer not to say'], then: 'person/equality.ethnic_origin' },
        household_occupation_at_14: { answer: 'Modern professional and traditional professional occupations' },
      },
    }),
    'experience/acme': obj('experience/acme', { employer: 'Acme Ltd', title: 'Data Analyst', start: '2025-01', end: 'present', location: 'London', summary: 'Analysed data.' }, {}, [
      { on: '2026-12-01', field: 'end', was: '2025-12', now: 'present', source: 'source/owner-2026-01-01-acme', why: 'the job is still going' },
    ]),
    'education/uni': obj('education/uni', { institution: 'Example University', qualification: 'BSc', subject: 'Computer Science', start: '2022-09', end: '2025-06' }),
    'project/widget': obj('project/widget', { name: 'Widget', purpose: 'A small tool', outcome_line: 'Used by a team' }),
    'achievement/widget-launch': obj('achievement/widget-launch', { title: 'Shipped Widget', of: 'project/widget' }),
    'skill/sql': obj('skill/sql', { name: 'SQL', kind: 'language' }),
    'skill/pytest': obj('skill/pytest', { name: 'pytest', kind: 'framework' }),
    'gap/sql-depth': obj('gap/sql-depth', { kind: 'capability_to_develop', what: 'Deeper SQL', themes: ['data'], seen_in: ['2026-12-01-role'] }),
    'view/how-i-work': obj('view/how-i-work', { topic: 'How I work', words: 'I like clear specs.' }),
    'source/owner-2026-01-01-acme': {
      id: 'source/owner-2026-01-01-acme', values: { kind: 'owner_said', date: '2026-01-01', summary: 'Owner said this.' },
      meta: { default: { source: 'source/owner-2026-01-01-acme', status: 'user_reported', usage: 'history_only' } }, history: [],
    },
  }
  // A sensitive history entry and a source-object history entry are not shown.
  objects['person/contact'].history.push({ on: '2026-12-02', field: 'email', was: EMAIL, now: EMAIL, why: 'sensitive' })
  objects['source/owner-2026-01-01-acme'].history.push({ on: '2026-12-02', field: 'summary', was: 'old', now: 'new', why: 'source history' })
  writeFileSync(join(root, 'model', 'build.json'), JSON.stringify({
    model_id: 'ada-model', person: 'Ada Example', revision: 7, as_of: '2026-12-15', about: 'Fixture', schema: 'hax.model/3', objects,
  }, null, 2))
  writeFileSync(join(root, 'hax.person.json'), JSON.stringify({
    schema: 'hax.person/1', person: { id: 'ada', full_name: 'Ada Example' },
    paths: { applicant_model: 'model/build.json', model_sources: 'model', answer_bank: 'bank.json', person_rules: 'rules.md' },
  }, null, 2))
  writeFileSync(join(root, 'rules.md'), `# Ada's pack

## Right to work

Outgoing text says "full right to work in the UK" and never the end date (${RTW}) or the word visa. Forms may ask for ${EMAIL}.

## Nameable entities

Acme Ltd may be named in public.

## Standing owner decisions

1. **Equality and contact are form answers only** (owner, 2026-01-01: "I am Black / African, and write to ${EMAIL}"). I am Female, my date of birth is ${DOB} (14 March 1997), my phone is 0${PHONE}, my address is 12 Secret Lane, ${POSTCODE}, and my pay floor is 28000. Prefer not to say first; pick the band that contains 29. None changes.
2. **A second rule** (owner, 2026-01-02: "Plain words please"). Say the point first.

## Voice

- Short sentences, plain words.
- Concrete things beat adjectives.

21. **A later rule** (owner, 2026-01-03: "Keep it simple"). End on substance.
`)
  writeFileSync(join(root, 'bank.json'), JSON.stringify({
    revision: 42, as_of: '2026-12-15', purpose: 'Every question met so far.',
    autonomy_levels: { agent_fills: 'desc', agent_drafts: 'drafts', owner_confirms: 'confirms', owner_only: 'only you' },
    platform_notes: { ashby: ['A note about Ashby'] },
    entries: [
      { id: 'question/email', category: 'contact', autonomy: 'agent_fills', answer_type: 'email', wordings: ['Email', 'Your email'], answer_from: ['person/contact.email'], render: EMAIL, notes: 'Use the saved email', rule: [], seen_in: ['a', 'b'],
        occurrences: [{ app_id: 'r1', given: EMAIL }] },
      { id: 'question/ethnicity', category: 'diversity', autonomy: 'owner_confirms', answer_type: 'choice', wordings: ['Ethnic origin'], answer_from: ['person/equality.ethnic_origin'], render: 'The answer is Black / African', notes: 'The owner picked Black / African', rule: ['Prefer not to answer first; otherwise Black / African'], seen_in: ['a'] },
      { id: 'question/salary', category: 'pay', autonomy: 'agent_drafts', answer_type: 'text', wordings: ['Salary expectations'], answer_from: ['preference/pay.on_forms'], render: 'Open to discussion', notes: 'Never state 28000 or 50000 or the range', rule: ['Pay is delegated'], seen_in: [] },
    ],
  }, null, 2))
  return root
}

test('033 S1: readModel returns the full typed record, evidence, skills, gaps, views and changes', async () => {
  const root = fixture()
  const m = await readModel({ root })
  assert.equal(m.meta.revision, 7)
  assert.equal(m.meta.asOf, '15 December 2026')
  assert.equal(m.meta.objects, 18, 'typed objects only; the source object is not a model object')
  assert.equal(m.meta.sources, 1)
  assert.equal(m.meta.gapTotal, 1)
  assert.equal(m.meta.rulesTotal, 3, 'three numbered decisions in the fixture rules')
  assert.equal(m.meta.bankTotal, 3)
  assert.ok(m.meta.facts > 20)
  assert.match(m.person.summary, /Ada Example/)
  assert.match(m.person.summary, /full right to work in the UK/)
  const labels = m.person.fields.map((f) => f.label)
  for (const label of ['Name', 'Legal name', 'Right to work', 'Contact', 'Can start', 'Working now', 'Equality monitoring']) assert.ok(labels.includes(label), label)
  const contact = m.person.fields.find((f) => f.label === 'Contact')
  assert.equal(contact.summarised, true)
  assert.equal(contact.usage, 'form_only')
  assert.equal(contact.note.startsWith('Phone, prefix'), true)
  const dob = m.person.fields.find((f) => f.label === 'Date of birth')
  assert.equal(dob.summarised, true)
  assert.equal(m.person.fields.find((f) => f.label === 'Nationality').summarised, true)
  assert.equal(m.wants.fields.find((f) => f.label === 'Pay').note.includes('no floor'), true)
  assert.equal(m.experience.roles.length, 1)
  assert.equal(m.experience.roles[0].employer, 'Acme Ltd')
  assert.equal(m.experience.roles[0].span, 'Jan 2025 to present')
  assert.equal(m.experience.education.length, 1)
  assert.equal(m.experience.projects.length, 1)
  assert.equal(m.experience.achievements[0].of, 'Project: Widget')
  assert.deepEqual(m.skills.groups.map((g) => [g.kind, g.names]), [['language', ['SQL']], ['framework', ['pytest']]])
  assert.equal(m.gaps.total, 1)
  assert.equal(m.gaps.groups[0].items[0].what, 'Deeper SQL')
  assert.equal(m.views.items[0].words, 'I like clear specs.')
  assert.equal(m.changes.items.length, 1, 'the visible history entry only; the sensitive and source entries are dropped')
  assert.equal(m.changes.items[0].field, 'end')
  assert.equal(m.changes.items[0].was, '2025-12')
  assert.equal(m.changes.items[0].now, 'present')
  assert.equal(m.changes.summary.startsWith('2 changes recorded'), true, 'all typed history counts in the summary')
})

test('033 S1: readBank returns the full question shape, summarises diversity and scrubs answers', async () => {
  const root = fixture()
  const b = await readBank({ root })
  assert.equal(b.revision, 42)
  assert.equal(b.total, 3)
  assert.equal(b.entries.length, 3)
  assert.equal(b.autonomy.agent_fills.startsWith('A stable fact'), true)
  assert.deepEqual(b.platformNotes, [{ platform: 'ashby', notes: ['A note about Ashby'] }])
  const email = b.entries.find((e) => e.id === 'question/email')
  assert.equal(email.group, 'about')
  assert.equal(email.type, 'email')
  assert.equal(email.seen, 2)
  assert.deepEqual(email.answer_from, ['person/contact.email'])
  assert.match(email.render, /you@example\.com/)
  const eth = b.entries.find((e) => e.id === 'question/ethnicity')
  assert.equal(eth.group, 'diversity')
  assert.equal(eth.summarised, true)
  assert.ok(!eth.render.includes('Black'))
  assert.ok(!eth.notes.includes('Black'))
  assert.ok(!eth.rule.includes('Black'))
  const pay = b.entries.find((e) => e.id === 'question/salary')
  assert.equal(pay.group, 'preferences')
  assert.equal(pay.type, 'text')
  assert.ok(!pay.notes.includes('28000') && !pay.notes.includes('50000'))
})

test('033 S1: readRules returns the four sections, dated decisions with the person\'s words and in-place voice lines', async () => {
  const root = fixture()
  const r = await readRules({ root })
  const by = Object.fromEntries(r.sections.map((s) => [s.id, s]))
  assert.equal(by.standing.count, 3)
  assert.equal(by.standing.items[0].n, 1)
  assert.match(by.standing.items[0].title, /Equality and contact/)
  assert.equal(by.standing.items[0].date, '1 Jan')
  assert.match(by.standing.items[0].said, /I am \[saved answer\]/)
  assert.match(by.standing.items[0].text, /Prefer not to say first/)
  assert.equal(by['right-to-work'].count, 1)
  assert.match(by['right-to-work'].items[0], /full right to work in the UK/)
  assert.equal(by.voice.count, 2)
  assert.equal(by.nameable.count, 1)
  assert.equal(r.standingTotal, 3)
  assert.equal(r.voiceTotal, 2)
})

test('033 S1: no restricted value survives in any read; only example.com emails remain', async () => {
  const root = fixture()
  const model = await readModel({ root })
  const bank = await readBank({ root })
  const rules = await readRules({ root })
  const body = JSON.stringify({ model, bank, rules })
  const sensitive = [EMAIL, PHONE, POSTCODE, '12 Secret Lane', 'Camden', DOB, '14 March 1997', '14/03/1997', RTW, 'September 2029', 'Nigerian', 'Black / African', 'Female', 'Heterosexual', 'Christianity - Protestant', 'Modern professional and traditional professional occupations']
  for (const v of sensitive) assert.ok(!body.includes(v), `sensitive value survived: ${v.slice(0, 6)}...`)
  for (const n of ['28000', '40000', '50000']) assert.ok(!new RegExp(`\\b${n}\\b`).test(body), `pay number survived: ${n}`)
  assert.ok(!/pick the band that contains \d+/.test(body), 'age band phrasing survived')
  const emails = [...new Set(body.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[a-z]{2,}/g) || [])]
  assert.ok(emails.length > 0)
  assert.ok(emails.every((e) => e.endsWith('@example.com')), `a real email survived: ${emails.join(', ')}`)
  // The old readModel's raw contact email is gone from the shape too.
  assert.equal(model.person.fields.some((f) => f.value === EMAIL), false)
})

test('033 S1: the read route serves model, bank and rules and refuses an unknown read by name', async () => {
  const root = fixture()
  const resource = makeResource({
    port: 3181, read: async () => ({}), role: async () => ({}), model: () => readModel({ root }), roles: async () => ({}),
    documents: async () => ({}), cv: async () => ({}), bank: () => readBank({ root }), rules: () => readRules({ root }), accounts: async () => ({}),
  })
  const call = async (q) => {
    const res = await resource({ url: `http://127.0.0.1:3181/haxjobs/read?q=${q}`, headers: new Headers({ host: '127.0.0.1:3181' }) })
    return { status: res.status, body: await res.json() }
  }
  const rules = await call('rules')
  assert.equal(rules.status, 200)
  assert.equal(rules.body.ok, true)
  assert.equal(rules.body.data.sections.find((s) => s.id === 'standing').count, 3)
  const model = await call('model')
  assert.equal(model.status, 200)
  assert.equal(model.body.data.meta.revision, 7)
  const bank = await call('bank')
  assert.equal(bank.status, 200)
  assert.equal(bank.body.data.revision, 42)
  const bad = await call('nonsense')
  assert.equal(bad.status, 400)
  assert.match(bad.body.error, /is not a read/)
})

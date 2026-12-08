// node --test "model/test/*.test.mjs"
// Plan 010 B4: the typed objects (design.md). The checks build.mjs and lint will run, tried on the Ada example
// (model/test/fixtures/ada), a made-up second person in the new shape, and on broken copies of it.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  loadObjects, checkObjects, checkChanges, buildModel, resolve, mayGoOut, backedSkills, allowedNumbers, find,
  formOnlyValues, scanForValues, metaOf,
} from '../lib/objects.mjs'
import { checkBank, answerOf, redact } from '../lib/bank.mjs'

const ADA = join(import.meta.dirname, 'fixtures', 'ada')
const THEMES = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'schema', 'themes.json'), 'utf8')).themes.map((t) => t.id)
const list = () => structuredClone(loadObjects(ADA))
const header = JSON.parse(readFileSync(join(ADA, 'model.json'), 'utf8'))
const changes = readFileSync(join(ADA, 'CHANGES.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l))
const built = () => buildModel({ header, list: list(), changes, themes: THEMES })
const problems = (edit) => {
  const l = list()
  edit(l, (id) => l.find((x) => x.obj.id === id).obj)
  return checkObjects(l, { themes: THEMES }).join('\n')
}

test('themes: unique slugs, each with a meaning and keywords', () => {
  const t = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'schema', 'themes.json'), 'utf8')).themes
  assert.equal(new Set(t.map((x) => x.id)).size, t.length)
  for (const x of t) {
    assert.match(x.id, /^[a-z]+(?:-[a-z]+)*$/)
    assert.ok(x.means && x.keywords.length, x.id)
  }
})

test('the Ada example is sound: objects, changes and bank', () => {
  assert.deepEqual(checkObjects(list(), { themes: THEMES }), [])
  assert.deepEqual(checkChanges(changes, header.revision), [])
  const bank = JSON.parse(readFileSync(join(ADA, 'bank.json'), 'utf8'))
  assert.deepEqual(checkBank(bank, built()), [])
})

test('ids: a bad id, a file in the wrong place, an unknown type and a person object outside the fixed list are refused', () => {
  assert.match(problems((l) => { l[0].obj.id = 'Person/Identity' }), /does not fit <type>\/<slug>/)
  assert.match(problems((l, o) => { o('skill/python').id = 'skill/python3' }), /must live in skill\/python3\.json/)
  assert.match(problems((l) => { l.push({ file: 'person/hobbies.json', obj: { id: 'person/hobbies', values: {}, meta: {} } }) }), /person\/ has fixed objects only/)
  assert.match(problems((l) => { l.push({ file: 'skill/python.json', obj: structuredClone(l.find((x) => x.obj.id === 'skill/python').obj) }) }), /skill\/python appears twice/)
})

test('fields: a field the type does not have, a wrong kind and an unknown nested key are refused', () => {
  assert.match(problems((l, o) => { o('person/identity').values.favourite_colour = 'blue' }), /does not have .*a new field is a schema change/)
  assert.match(problems((l, o) => { o('experience/acme').values.start = 'January 2025' }), /start must be a date/)
  assert.match(problems((l, o) => { o('person/contact').values.phone.extension = '12' }), /phone has "extension"/)
})

test('meta: no default, a bad status or usage, a missing source, derived without basis, and null without unknown are refused', () => {
  assert.match(problems((l, o) => { delete o('skill/python').meta.default }), /no meta\.default/)
  assert.match(problems((l, o) => { o('skill/python').meta.default.status = 'superseded' }), /status is "superseded"/)
  assert.match(problems((l, o) => { o('skill/python').meta.default.usage = 'answer_if_asked' }), /usage is "answer_if_asked"/)
  assert.match(problems((l, o) => { o('skill/python').meta.default.source = 'source/nowhere' }), /source\/nowhere is not a source/)
  assert.match(problems((l, o) => { o('skill/python').meta.default.status = 'derived' }), /is derived, so its meta needs basis/)
  assert.match(problems((l, o) => { o('person/identity').values.nationality = null }), /nationality is null, so its meta must say status "unknown"/)
  assert.match(problems((l, o) => { o('person/identity').meta.flavour = { usage: 'usable' } }), /meta\.flavour names a field/)
})

test('achievements: details name skills and themes that exist, state their numbers, and the slug starts with what it belongs to', () => {
  assert.match(problems((l, o) => { o('achievement/acme-billing').values.details[0].skills.push('skill/kubernetes') }), /names skill\/kubernetes, which is not a skill/)
  assert.match(problems((l, o) => { o('achievement/acme-billing').values.details[0].themes = ['vibes'] }), /theme "vibes"/)
  assert.match(problems((l, o) => { o('achievement/acme-billing').values.details[0].numbers = [] }), /states 3 in its text, so numbers must list it/)
  assert.match(problems((l, o) => { o('achievement/acme-billing').values.of = 'project/other' }), /names project\/other, which is not in the model|must be an experience/)
  assert.match(problems((l, o) => { o('achievement/acme-billing').values.details[1].key = 'invoice-api' }), /#invoice-api appears twice/)
  assert.match(problems((l, o) => { o('achievement/acme-billing').values.details[0].used_by = 'everyone' }), /used_by is "everyone"/)
})

test('history: needs a date, a field of the type and why', () => {
  assert.match(problems((l, o) => { o('preference/pay').history[0].field = 'mood' }), /field "mood" is not a field/)
  assert.match(problems((l, o) => { delete o('preference/pay').history[0].why }), /needs why/)
})

test('changes: the last line carries the revision in model.json, and every action is one of five', () => {
  assert.match(checkChanges(changes, 3).join('\n'), /says revision 3 but the last CHANGES\.jsonl line is revision 2/)
  assert.match(checkChanges([{ ...changes[0], action: 'tweaked' }], 1).join('\n'), /action "tweaked"/)
})

test('build: objects keyed by id with reverse links', () => {
  const m = built()
  assert.equal(m.schema, 'hax.model/2')
  assert.equal(m.revision, 2)
  assert.deepEqual(m.objects['experience/acme'].linked.achievements, ['achievement/acme-billing'])
  assert.deepEqual(m.objects['experience/acme'].linked.skills, ['skill/python', 'skill/fastapi'])
  assert.deepEqual(m.objects['skill/python'].linked.evidenced_by, ['achievement/acme-billing#invoice-api', 'achievement/acme-billing#old-report'])
  assert.deepEqual(Object.keys(m.objects).slice(0, 2), ['person/availability', 'person/contact'])
})

test('resolve: an object, a nested field and a detail, each with the meta that governs it', () => {
  const m = built()
  assert.equal(resolve(m, 'person/contact.phone.country_code').value, '+44')
  assert.equal(resolve(m, 'person/contact.phone').meta.usage, 'form_only', 'phone is a form field')
  assert.equal(resolve(m, 'person/contact.email').meta.usage, 'usable')
  assert.equal(resolve(m, 'achievement/acme-billing#invoice-api').value.used_by, 'staff')
  assert.equal(resolve(m, 'achievement/acme-billing#old-report').meta.usage, 'history_only')
  assert.equal(resolve(m, 'skill/python').kind, 'object')
  assert.equal(resolve(m, 'skill/fastapi.evidenced_by').value[0], 'achievement/acme-billing#invoice-api')
  assert.match(resolve(m, 'achievement/acme-billing#nope').error, /has no detail #nope/)
  assert.match(resolve(m, 'person/hobbies').error, /not in the model/)
  assert.match(resolve(m, 'v04').error, /not a model path/)
  assert.equal(mayGoOut(resolve(m, 'achievement/acme-billing#old-report').meta), 'is history_only')
  assert.equal(mayGoOut(metaOf(m.objects['person/equality'], 'disability')), 'is unknown')
})

test('skills a citation backs: a detail, an achievement, an experience, a skill', () => {
  const m = built()
  assert.deepEqual(backedSkills(m, 'achievement/acme-billing#old-report'), ['skill/python'])
  assert.deepEqual(backedSkills(m, 'achievement/acme-billing').sort(), ['skill/fastapi', 'skill/python'])
  assert.deepEqual(backedSkills(m, 'experience/acme').sort(), ['skill/fastapi', 'skill/python'])
  assert.deepEqual(backedSkills(m, 'skill/fastapi'), ['skill/fastapi'])
  assert.deepEqual(backedSkills(m, 'person/contact.email'), [])
})

test('numbers: usable values only; form-only and history-only values are left out', () => {
  const n = allowedNumbers(built())
  assert.ok(n.has('3'))
  assert.ok(!n.has('7'), 'the history-only detail')
  assert.ok(!n.has('40000'), 'the pay floor is a form field')
  assert.ok(!n.has('900123'), 'the phone is a form field')
})

test('find: details by theme and by skill (id, short id or name), history-only ones left out', () => {
  const m = built()
  assert.deepEqual(find(m, { theme: 'backend' }).map((d) => d.path), ['achievement/acme-billing#invoice-api'])
  assert.deepEqual(find(m, { skill: 'Python 3' }).map((d) => d.path), ['achievement/acme-billing#invoice-api'])
  assert.deepEqual(find(m, { skill: 'fastapi', theme: 'production' }).length, 1)
  assert.deepEqual(find(m, { theme: 'communication' }), [])
  assert.deepEqual(find(m, { skill: 'cobol' }), [])
})

test('form-only values are found in other text, by digits for a phone and by words for an address', () => {
  const v = formOnlyValues(built())
  assert.ok(v.some((x) => x.path === 'person/contact.phone.number'))
  assert.ok(!v.some((x) => x.path === 'person/identity.prefix'), 'too short to look for')
  assert.deepEqual(scanForValues('Call +44 7700 900123 or 07700 900123', v), ['person/contact.phone.number'])
  assert.deepEqual(scanForValues('Type 1 Example Street in line 1', v), ['person/contact.postal_address.line1'])
  assert.deepEqual(scanForValues('Type person/contact.phone.number without +44.', v), [])
})

test('bank: old keys, shared wordings, bad paths, values that may not go out and held values are refused', () => {
  const m = built()
  const bank = JSON.parse(readFileSync(join(ADA, 'bank.json'), 'utf8'))
  const p = (edit) => { const b = structuredClone(bank); edit(b.entries); return checkBank(b, m).join('\n') }
  assert.match(p((e) => { e[0].answer = '+44 7700 900123' }), /has "answer": the answer comes from the model/)
  assert.match(p((e) => { e[0].answer = '+44 7700 900123' }), /holds the value of person\/contact\.phone\.number/)
  assert.match(p((e) => { e[0].id = 'form.identity.03' }), /does not fit question\/<slug>/)
  assert.match(p((e) => { e[1].wordings.push('Mobile number') }), /share the wording "Mobile number"/)
  assert.match(p((e) => { e[0].answer_from = 'person/contact.fax' }), /has no field fax/)
  assert.match(p((e) => { e[5].answer_sentences[0].cites = ['achievement/acme-billing#old-report'] }), /is history_only/)
  assert.match(p((e) => { delete e[2].rule }), /needs rule/)
  assert.match(p((e) => { delete e[3].pending }), /needs pending/)
})

test('bank answers: a value, a rule, a pending fact and an unknown value the owner must give', () => {
  const m = built()
  const bank = JSON.parse(readFileSync(join(ADA, 'bank.json'), 'utf8'))
  const by = (id) => bank.entries.find((e) => e.id === id)
  const phone = answerOf(by('question/phone'), m)
  assert.equal(phone.kind, 'value')
  assert.equal(phone.values['person/contact.phone'].number, '7700 900123')
  assert.equal(answerOf(by('question/privacy-consent'), m).kind, 'rule')
  assert.match(answerOf(by('question/other-commitments'), m).why, /ask the owner first: Ada has not said/)
  const dis = answerOf(by('question/disability'), m)
  assert.equal(dis.kind, 'owner', 'a null the owner has not set stops the fill')
  assert.equal(redact('+44 7700 900123', m), '<person/contact.phone.number>')
  assert.equal(redact('Yes', m), 'Yes')
})

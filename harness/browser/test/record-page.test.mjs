// Plan 024 slice 11: the recorder empties every value, refuses a page carrying the person's own data, and the committed
// pages hold no person's email, phone, name or answer. Public employer contact details are not the person's data.
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { render } from '../lib/snapshot.mjs'
import { pageHits, personalData, snapshotToPage } from '../bin/record-page.mjs'

const PAGES = join(import.meta.dirname, '..', '..', '..', 'lab', 'fixtures', 'pages')
const PERSON = { names: ['Arinze', 'Elenasulu', 'Arinze Elenasulu', 'Sam', 'Okafor', 'Sam Okafor'], emails: ['sam.okafor@example.test'], phones: ['07700 900000'] }
const walk = (dir, out = []) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p, out)
    else if (name.endsWith('.json') && name !== 'pages.json') out.push(p)
  }
  return out
}
const tree = {
  ref: 'root', role: 'RootWebArea', name: 'Application', children: [
    { ref: 'f1', role: 'textbox', name: 'Full name', props: { value: 'Sam Okafor' } },
    { ref: 'f2', role: 'textbox', name: 'Email', props: { value: 'sam.okafor@example.test' } },
    { ref: 'f3', role: 'combobox', name: 'Location', props: { value: 'Manchester' } },
    { ref: 'f4', role: 'checkbox', name: 'Terms', props: { checked: true } },
    { ref: 't', role: 'StaticText', name: 'Apply below' },
  ],
}

test('024: a snapshot becomes a page with every value emptied', () => {
  const { text } = render(1, tree)
  const page = snapshotToPage(text, { url: 'https://jobs.example.test/apply' })
  const fields = (function walk(n, out = []) { out.push(n); for (const c of n.children ?? []) walk(c, out); return out })(page.root)
  assert.deepEqual(fields.filter((n) => n.role === 'textbox').map((n) => n.props.value), ['', ''])
  assert.equal(fields.find((n) => n.role === 'combobox').props.value, '')
  assert.equal(fields.find((n) => n.role === 'checkbox').props.checked, false)
  assert.deepEqual(pageHits(page, PERSON), [])
})

test('024: a signed-in header and account menu are recorded with the person blanked out', () => {
  const signedIn = { ref: 'root', role: 'RootWebArea', name: 'Application', children: [
    { ref: 'h', role: 'StaticText', name: 'Signed in as Sam Okafor' },
    { ref: 'm', role: 'link', name: 'sam.okafor@example.test' },
    { ref: 'p', role: 'StaticText', name: 'Call 07700 900000' },
  ] }
  const { text } = render(2, signedIn)
  const recorded = snapshotToPage(text, { url: 'https://jobs.example.test/apply', ...PERSON })
  const json = JSON.stringify(recorded)
  assert.doesNotMatch(json, /Sam|Okafor|sam\.okafor|07700/i)
  assert.match(json, /Candidate/)
  assert.match(json, /candidate@example\.com/)
  assert.match(json, /07000000000/)
  assert.deepEqual(pageHits(recorded, PERSON), [])
})

test('024: the name is blanked whole and in parts, in any case', () => {
  const named = { ref: 'root', role: 'RootWebArea', name: 'ARINZE elenasulu', children: [{ ref: 't', role: 'StaticText', name: 'sAm oKAfor' }] }
  const { text } = render(3, named)
  const recorded = snapshotToPage(text, { url: 'https://jobs.example.test/apply', ...PERSON })
  const json = JSON.stringify(recorded)
  assert.doesNotMatch(json, /arinze|elenasulu|sam|okafor/i)
  assert.match(json, /Candidate/)
})

test('024: a name in an attribute redact does not look at is still refused', () => {
  const hidden = { ref: 'root', role: 'RootWebArea', name: 'Application', children: [{ ref: 't', role: 'StaticText', name: 'Apply', props: { title: 'Sam Okafor' } }] }
  const { text } = render(4, hidden)
  assert.throws(() => snapshotToPage(text, { url: 'https://jobs.example.test/apply', ...PERSON }), /person's data/)
})

test('024: a saved page holding the person\'s email, phone, name or an answer is refused, a public contact is not', () => {
  const page = { url: 'https://jobs.example.test/apply', root: { ref: 'r', role: 'RootWebArea', name: 'x', children: [
    { ref: 'a', role: 'textbox', name: 'Notice', props: { value: 'One month' } },
    { ref: 't', role: 'StaticText', name: 'Call 07700 900000 or sam.okafor@example.test; recruitment@employer.test or 020 7946 0000' },
  ] } }
  const hits = pageHits(page, PERSON)
  assert.ok(hits.some((h) => h.startsWith('answer Notice')))
  assert.ok(hits.some((h) => h.startsWith('email sam.okafor@example.test')))
  assert.ok(hits.some((h) => h.startsWith('phone 07700 900000')))
  assert.ok(!hits.some((h) => h.includes('recruitment@employer.test')))
  assert.ok(!hits.some((h) => h.includes('020 7946')))
  assert.ok(personalData('Arinze Elenasulu applied', PERSON).some((h) => h.startsWith('name')))
})

test('024: the committed recorded pages hold no person\'s email, phone, name or answer', () => {
  const files = walk(PAGES)
  assert.ok(files.length > 10)
  for (const file of files) {
    const page = JSON.parse(readFileSync(file, 'utf8'))
    assert.deepEqual(pageHits(page, PERSON), [], file)
  }
})

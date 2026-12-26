// Plan 056: the base CV library reads labels, profiles and PDF paths from the person's own folder. No profile id or
// file name is fixed in the host.
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { writePerson } from '../../../../hj/test/helpers.mjs'
import { readCv, readCvPdf, readDocuments } from '../hj-data/index.js'

const made = []
test.after(() => { for (const dir of made) rmSync(dir, { recursive: true, force: true }) })

function person() {
  const root = mkdtempSync(join(tmpdir(), 'hj-cv-'))
  made.push(root)
  writePerson(root, { stem: 'Ada_Example' })
  const cv = join(root, 'campaign', 'cv')
  mkdirSync(join(cv, 'send', 'zebra'), { recursive: true })
  writeFileSync(join(cv, 'send', 'zebra', 'ada.pdf'), 'zebra pdf')
  mkdirSync(join(cv, 'send', 'zebra-cv'), { recursive: true })
  writeFileSync(join(cv, 'send', 'zebra-cv', 'ada-cv.pdf'), 'zebra send pdf')
  mkdirSync(join(cv, 'send', 'kiwi-cv'), { recursive: true })
  writeFileSync(join(cv, 'send', 'kiwi-cv', 'ada-cv.pdf'), 'kiwi pdf')
  writeFileSync(join(cv, 'zebra-cv.md'), '# Ada Example\n')
  writeFileSync(join(cv, 'kiwi-cv.md'), '# Ada Example\n')
  writeFileSync(join(cv, 'mango-cv.md'), '# Ada Example\n')
  writeFileSync(join(cv, 'index.json'), JSON.stringify({
    schema: 'hax.cv-index/1',
    cvs: { 'zebra-cv': { label: 'Zebra CV label', pdf: 'send/zebra/ada.pdf' } },
  }))
  writeFileSync(join(root, 'campaign', 'profiles.json'), JSON.stringify({
    schema: 'hax.profiles/1',
    profiles: [
      { id: 'zebra', name: 'Zebra work', kind: 'office', covers: ['Zebra Analyst'], lead_with: [], setup: true, cv: ['zebra-cv.md'] },
      { id: 'kiwi', name: 'Kiwi work', kind: 'office', covers: ['Kiwi Analyst'], lead_with: [], setup: true, cv: ['kiwi-cv.md'] },
      { id: 'shared-a', name: 'Shared work one', kind: 'office', covers: ['Shared Analyst'], lead_with: [], setup: true, cv: ['mango-cv.md'] },
      { id: 'shared-b', name: 'Shared work two', kind: 'office', covers: ['Shared Analyst'], lead_with: [], setup: true, cv: ['mango-cv.md'] },
    ],
  }))
  return root
}

test('056: a base CV label comes from the index or its single profile, and a PDF from the index or its send folder', async () => {
  const root = person()
  const { items } = await readDocuments({ root })
  assert.deepEqual(items, [
    { name: 'kiwi-cv', label: 'Kiwi work', pdf: true },
    { name: 'mango-cv', label: 'Mango cv', pdf: false },
    { name: 'zebra-cv', label: 'Zebra CV label', pdf: true },
  ])
  const kiwi = await readCv({ root, name: 'kiwi-cv' })
  assert.equal(kiwi.label, 'Kiwi work')
  assert.equal(kiwi.pdf, true)
  const zebra = await readCv({ root, name: 'zebra-cv' })
  assert.equal(zebra.label, 'Zebra CV label', 'the person index names this CV')
  assert.equal(zebra.pdf, true)
  const pdf = await readCvPdf({ root, name: 'kiwi-cv' })
  assert.equal(pdf.file, 'ada-cv.pdf')
  assert.equal(String(pdf.body), 'kiwi pdf')
})

test('056: an index PDF path that escapes the CV folder is ignored', async () => {
  const root = person()
  writeFileSync(join(root, 'campaign', 'cv', 'index.json'), JSON.stringify({ cvs: { 'zebra-cv': { label: 'Zebra', pdf: '../outside.pdf' } } }))
  const zebra = await readCv({ root, name: 'zebra-cv' })
  assert.equal(zebra.pdf, true, 'the send folder still finds the PDF')
  await assert.rejects(() => readCvPdf({ root, name: 'mango-cv' }), /no PDF for this CV/)
})

test('056: an index can say a CV has no PDF, even when its send folder holds one', async () => {
  const root = person()
  writeFileSync(join(root, 'campaign', 'cv', 'index.json'), JSON.stringify({ cvs: { 'zebra-cv': { label: 'Zebra', pdf: null } } }))
  const zebra = await readCv({ root, name: 'zebra-cv' })
  assert.equal(zebra.pdf, false)
  await assert.rejects(() => readCvPdf({ root, name: 'zebra-cv' }), /no PDF for this CV/)
})

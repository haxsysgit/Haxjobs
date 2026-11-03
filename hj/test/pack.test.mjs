// Plan 005 slice 3: hj pack. Written before the code.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { strip, pdfPages, pack, findChrome, findPandoc } from '../lib/pack.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const APPS = join(ROOT, 'campaign', 'applications')
const lf = (s) => s.replace(/\r\n/g, '\n')

test('strip: removes claim tags, stops at "Questions for owner", squeezes blank lines', () => {
  const src = [
    '# Sam Okafor',
    'Built the system end to end. <!-- claims: v01 v02 -->',
    'No space before the tag<!-- claims: v03 -->',
    '',
    '',
    '',
    'Two tags <!-- claims: a --> in <!-- claims: b --> one line',
    '## Questions for owner',
    'Should not appear',
  ].join('\r\n') + '\r\n'
  assert.equal(strip(src), [
    '# Sam Okafor',
    'Built the system end to end.',
    'No space before the tag',
    '',
    'Two tags in one line',
    '',
  ].join('\n'))
  assert.ok(!strip('a <!-- claims: x -->\n').includes('<!--'))
})

test('strip reproduces the send copies of past roles exactly', () => {
  const roles = ['2026-11-02-lendable-ai-engineer', '2026-11-02-faculty-full-stack-software-engineer', '2026-10-26-elevenlabs-applied-ai-engineer']
  let compared = 0
  for (const app of roles) {
    for (const f of ['cv', 'cover', 'answers']) {
      const src = join(APPS, app, `${f}.md`), sent = join(APPS, app, 'send', `${f}.md`)
      if (!existsSync(src) || !existsSync(sent)) continue
      assert.equal(strip(readFileSync(src, 'utf8')), lf(readFileSync(sent, 'utf8')), `${app}/${f}.md`)
      compared++
    }
  }
  assert.ok(compared >= 5, `compared ${compared} files`)
})

test('pdfPages counts page objects, not the page tree', () => {
  const two = '%PDF-1.4\n1 0 obj << /Type /Pages /Kids [2 0 R 3 0 R] /Count 2 >> endobj\n2 0 obj << /Type /Page /Parent 1 0 R >> endobj\n3 0 obj <</Type/Page/Parent 1 0 R>> endobj\n'
  assert.equal(pdfPages(Buffer.from(two)), 2)
  const known = join(APPS, '2026-11-02-lendable-ai-engineer', 'send', 'Sam_Okafor_CV.pdf')
  assert.equal(pdfPages(readFileSync(known)), 1)
})

test('pack: lint failure stops before anything is written', async () => {
  const out = mkdtempSync(join(tmpdir(), 'hj-pack-'))
  const r = await pack('2026-11-02-lendable-ai-engineer', {
    root: ROOT, out, lint: () => ({ ok: false, report: 'cv.md: ERROR: em dash x1' }),
  })
  assert.equal(r.ok, false)
  assert.match(r.error, /lint/)
  assert.equal(existsSync(join(out, 'cv.md')), false)
  rmSync(out, { recursive: true, force: true })
})

test('pack: unknown role is refused', async () => {
  const r = await pack('2026-01-01-nobody-nothing', { root: ROOT, out: tmpdir() })
  assert.equal(r.ok, false)
  assert.match(r.error, /no folder/)
})

const tools = findPandoc() && findChrome()
test('pack end to end: send copies, docx, html and a one-page PDF', { skip: !tools && 'pandoc or Chrome not found' }, async () => {
  const out = mkdtempSync(join(tmpdir(), 'hj-pack-'))
  const app = '2026-11-02-lendable-ai-engineer'
  const r = await pack(app, { root: ROOT, out })
  assert.equal(r.ok, true, r.error)
  for (const f of ['cv.md', 'answers.md', 'Sam_Okafor_CV.docx', 'cv.html', 'Sam_Okafor_CV.pdf']) assert.ok(existsSync(join(out, f)), f)
  assert.equal(r.pdf.pages, 1)
  assert.equal(readFileSync(join(out, 'cv.md'), 'utf8'), lf(readFileSync(join(APPS, app, 'send', 'cv.md'), 'utf8')))
  assert.ok(readFileSync(join(out, 'Sam_Okafor_CV.docx')).subarray(0, 2).toString() === 'PK') // a zip, as docx is
  rmSync(out, { recursive: true, force: true })
})

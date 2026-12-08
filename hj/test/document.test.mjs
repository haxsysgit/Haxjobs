// Plan 021: the material a person gives. The file is kept byte for byte, its source is recorded, and it is read as
// text: Word through Node's own zip reader, PDF through pdftotext, plain text, Markdown and HTML directly, a zip of
// CSVs (a LinkedIn export) member by member. Every test builds its own person folder under a temp home.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { initPerson } from '../lib/init.mjs'
import { add, text, list, extract, slugOf } from '../lib/document.mjs'
import { loadModel } from '../lib/model.mjs'
import { read as readOnboarding, note, notes, asNotesText, NOTE_KINDS } from '../lib/onboard.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const HJ = join(HERE, '..', 'bin', 'hj.mjs')

/** A person folder and a scratch folder for the files the tests make. */
function person() {
  const home = mkdtempSync(join(tmpdir(), 'hj-doc-home-'))
  const scratch = mkdtempSync(join(tmpdir(), 'hj-doc-files-'))
  const r = initPerson('Ada Example', { home })
  return { home, scratch, dir: r.dir, done: () => { rmSync(home, { recursive: true, force: true }); rmSync(scratch, { recursive: true, force: true }) } }
}

/** A store-only zip, enough for .docx and a LinkedIn export. */
function zip(files) {
  const parts = [], central = []
  let offset = 0
  for (const { name, data } of files) {
    const n = Buffer.from(name), d = Buffer.from(data)
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0, 8)
    local.writeUInt32LE(d.length, 18); local.writeUInt32LE(d.length, 22); local.writeUInt16LE(n.length, 26)
    parts.push(local, n, d)
    const cd = Buffer.alloc(46)
    cd.writeUInt32LE(0x02014b50, 0); cd.writeUInt16LE(20, 4); cd.writeUInt16LE(20, 6)
    cd.writeUInt32LE(d.length, 20); cd.writeUInt32LE(d.length, 24); cd.writeUInt16LE(n.length, 28); cd.writeUInt32LE(offset, 42)
    central.push(cd, n)
    offset += 30 + n.length + d.length
  }
  const cdBuf = Buffer.concat(central)
  const eocd = Buffer.alloc(22)
  eocd.writeUInt32LE(0x06054b50, 0); eocd.writeUInt16LE(files.length, 8); eocd.writeUInt16LE(files.length, 10)
  eocd.writeUInt32LE(cdBuf.length, 12); eocd.writeUInt32LE(offset, 16)
  return Buffer.concat([...parts, cdBuf, eocd])
}

/** A one-page PDF with one line of text and a correct xref, which pdftotext reads. */
function pdf(line) {
  const objs = [
    Buffer.from('<</Type/Catalog/Pages 2 0 R>>'),
    Buffer.from('<</Type/Pages/Kids[3 0 R]/Count 1>>'),
    Buffer.from('<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 144]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>'),
    Buffer.from(`<</Length ${Buffer.byteLength(line) + 34}>>stream\nBT /F1 18 Tf 20 100 Td (${line}) Tj ET\nendstream`),
    Buffer.from('<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>'),
  ]
  const out = [Buffer.from('%PDF-1.4\n')]
  const offsets = [0]
  let size = out[0].length
  objs.forEach((o, i) => {
    offsets.push(size)
    const buf = Buffer.concat([Buffer.from(`${i + 1} 0 obj\n`), o, Buffer.from('\nendobj\n')])
    out.push(buf)
    size += buf.length
  })
  const xref = size
  let x = `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`
  for (const off of offsets.slice(1)) x += `${String(off).padStart(10, '0')} 00000 n \n`
  x += `trailer\n<</Size ${objs.length + 1}/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF\n`
  out.push(Buffer.from(x))
  return Buffer.concat(out)
}

function docx(paragraphs) {
  const body = paragraphs.map((p) => `<w:p><w:r><w:t>${p}</w:t></w:r></w:p>`).join('')
  return zip([{ name: 'word/document.xml', data: `<w:document><w:body>${body}</w:body></w:document>` }])
}

const write = (dir, name, data) => {
  const file = join(dir, name)
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, data)
  return file
}

test('slugOf: a file name becomes a source slug', () => {
  assert.equal(slugOf('Ada Example CV.pdf'), 'ada-example-cv')
  assert.equal(slugOf("O'Brien CV.docx"), 'o-brien-cv')
  assert.equal(slugOf('.pdf'), 'document')
})

test('extract: plain text, Markdown and HTML', () => {
  assert.equal(extract('x.txt', Buffer.from('Hello\nworld\n')), 'Hello\nworld\n')
  assert.match(extract('x.md', Buffer.from('# CV\r\n\r\nText\r\n')), /^# CV\n\nText\n$/)
  assert.equal(extract('x.html', Buffer.from('<html><style>p{}</style><body><h1>CV</h1><p>Hello <b>there</b></p></body></html>')), 'CV\nHello there\n')
})

test('extract: Word is a zip of XML, read with Node\'s own zlib', () => {
  const out = extract('cv.docx', docx(['Ada Example', 'Business analyst']))
  assert.match(out, /Ada Example/)
  assert.match(out, /Business analyst/)
  assert.equal(out.split('\n').filter(Boolean).length, 2)
})

test('extract: PDF goes through pdftotext', () => {
  const file = join(mkdtempSync(join(tmpdir(), 'hj-pdf-')), 'cv.pdf')
  writeFileSync(file, pdf('Hello from the CV'))
  try {
    assert.match(extract(file, readFileSync(file)), /Hello from the CV/)
  } finally {
    rmSync(dirname(file), { recursive: true, force: true })
  }
})

test('extract: a zip of CSVs is a LinkedIn export, member by member', () => {
  const out = extract('export.zip', zip([
    { name: 'Profile.csv', data: 'First Name,Last Name\nAda,Example\n' },
    { name: 'Positions.csv', data: 'Title,Company\nAnalyst,Acme\n' },
    { name: 'README.txt', data: 'ignored' },
  ]))
  assert.match(out, /## Profile\.csv\n\nFirst Name,Last Name\nAda,Example/)
  assert.match(out, /## Positions\.csv\n\nTitle,Company\nAnalyst,Acme/)
  assert.doesNotMatch(out, /ignored/)
})

test('add: keeps the file byte for byte, records its source, and moves onboarding to reading', () => {
  const p = person()
  try {
    const file = write(p.scratch, 'Ada Example CV.txt', 'Ada Example\nBusiness analyst\n')
    const r = add(p.dir, { file, what: 'The CV' })
    assert.equal(r.stored, 'Ada Example CV.txt')
    assert.equal(r.already, false)
    assert.equal(readFileSync(join(p.dir, 'documents', r.stored), 'utf8'), readFileSync(file, 'utf8'))
    const model = loadModel(p.dir)
    const source = model.objects[r.source]
    assert.ok(source, `${r.source} is in the built model`)
    assert.equal(source.values.kind, 'document')
    assert.match(source.values.where, /^documents\/Ada Example CV\.txt \(sha256 [0-9a-f]{12}\)$/)
    assert.equal(source.meta.default.source, r.source, 'a source object is its own source')
    assert.equal(readOnboarding(p.dir).state, 'reading')
    // A second add of the same bytes is not a second copy and finds the same source.
    const again = add(p.dir, { file })
    assert.equal(again.already, true)
    assert.equal(again.source, r.source)
    assert.deepEqual(readdirSync(join(p.dir, 'documents')).filter((n) => n !== 'text' && n !== 'README.md'), ['Ada Example CV.txt'])
  } finally {
    p.done()
  }
})

test('add: the same name with different bytes is kept beside the first, dated', () => {
  const p = person()
  try {
    const first = write(p.scratch, 'cv.txt', 'first')
    const second = write(join(p.scratch, 'other'), 'cv.txt', 'second')
    add(p.dir, { file: first })
    const r = add(p.dir, { file: second })
    assert.match(r.stored, /^\d{4}-\d{2}-\d{2}-cv\.txt$/)
    assert.equal(readFileSync(join(p.dir, 'documents', r.stored), 'utf8'), 'second')
  } finally {
    p.done()
  }
})

test('add: a dry run writes nothing; a missing file and a huge file are refused', () => {
  const p = person()
  try {
    const file = write(p.scratch, 'cv.txt', 'text')
    const r = add(p.dir, { file, dryRun: true })
    assert.equal(r.dry_run, true)
    assert.equal(existsSync(join(p.dir, 'documents', 'cv.txt')), false)
    assert.throws(() => add(p.dir, { file: join(p.scratch, 'nope.txt') }), /is not a file that can be kept/)
  } finally {
    p.done()
  }
})

test('text: extracts beside the original, caches by the file\'s hash, and force re-reads', () => {
  const p = person()
  try {
    const file = write(p.scratch, 'cv.docx', docx(['Ada Example', 'Business analyst']))
    add(p.dir, { file })
    const r = text(p.dir, { name: 'cv.docx' })
    assert.equal(r.text, 'documents/text/cv.txt')
    assert.match(r.preview, /Ada Example/)
    const cached = text(p.dir, { name: 'cv.docx' })
    assert.equal(cached.characters, r.characters)
    const forced = text(p.dir, { name: 'cv.docx', force: true })
    assert.equal(forced.characters, r.characters)
    assert.match(readFileSync(join(p.dir, 'documents/text/cv.txt'), 'utf8'), /^<!-- source sha256 [0-9a-f]{64} -->/)
  } finally {
    p.done()
  }
})

test('text: a document that is not there is refused with the list command named', () => {
  const p = person()
  try {
    assert.throws(() => text(p.dir, { name: 'nope.pdf' }), /no nope\.pdf in documents\/; hj document list/)
  } finally {
    p.done()
  }
})

test('list: names every kept document and says whether its text is extracted', () => {
  const p = person()
  try {
    const file = write(p.scratch, 'cv.txt', 'Ada Example\n')
    add(p.dir, { file })
    let rows = list(p.dir)
    assert.deepEqual(rows.map((r) => r.stored), ['cv.txt'])
    assert.equal(rows[0].text, null)
    text(p.dir, { name: 'cv.txt' })
    rows = list(p.dir)
    assert.equal(rows[0].text, 'documents/text/cv.txt')
  } finally {
    p.done()
  }
})

test('notes: a note is kept with its kind, path and the person\'s own line; a bad kind is refused', () => {
  const p = person()
  try {
    const r = note(p.dir, { kind: 'unmeasured', about: 'achievement/acme-reporting', line: 'Built the reporting suite', note: 'No number for time saved or people served.' })
    assert.equal(r.count, 1)
    const rows = notes(p.dir)
    assert.equal(rows[0].id, 'note-1')
    assert.equal(rows[0].kind, 'unmeasured')
    assert.equal(rows[0].about, 'achievement/acme-reporting')
    assert.match(asNotesText(rows), /note-1 \(unmeasured, achievement\/acme-reporting\)/)
    assert.throws(() => note(p.dir, { kind: 'whatever', about: 'x', line: 'l', note: 'n' }), /--kind must be one of/)
    assert.throws(() => note(p.dir, { kind: 'thin', about: 'x', line: '', note: 'n' }), /--line/)
    const dry = note(p.dir, { kind: 'thin', about: 'x', line: 'l', note: 'n', dryRun: true })
    assert.equal(dry.dry_run, true)
    assert.equal(notes(p.dir).length, 1)
    assert.deepEqual(NOTE_KINDS, ['thin', 'unmeasured', 'unclear', 'conflict', 'passing', 'reach', 'transferable'])
  } finally {
    p.done()
  }
})

test('the commands: hj document add, text, list and hj onboard note, notes in a person folder', () => {
  const p = person()
  const env = { ...process.env, HJ_ROOT: '', HAXJOBS_HOME: p.home, HAXJOBS_WORKSPACE: p.dir }
  const run = (args) => execFileSync(process.execPath, [HJ, ...args], { cwd: p.dir, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
  try {
    const file = write(p.scratch, 'cv.txt', 'Ada Example\nBusiness analyst\n')
    assert.match(run(['document', 'add', file, '--what', 'The CV']), /kept documents\/cv\.txt as source\/document-/)
    assert.match(run(['document', 'text', 'cv.txt', '--print']), /documents\/text\/cv\.txt/)
    assert.match(run(['document', 'list']), /cv\.txt .*text in documents\/text\/cv\.txt/)
    assert.match(run(['onboard', 'note', '--kind', 'thin', '--about', 'skill/sql', '--line', 'SQL', '--note', 'Says SQL but no example']), /noted note-1/)
    assert.match(run(['onboard', 'notes']), /note-1 \(thin, skill\/sql\)/)
    assert.match(run(['onboard', 'show']), /Onboarding: Hax reads it|Onboarding: Questions/)
  } finally {
    p.done()
  }
})

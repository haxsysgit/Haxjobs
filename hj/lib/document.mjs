// The material a person gives Hax (Plan 021): keep it exactly as given, then read it as text.
//
//   add(root, { file, what })      copy the file into documents/ byte for byte and record a source/document-* object
//   text(root, { name })           extract its text into documents/text/, and say where and how much
//   list(root)                     the documents kept, and whether each has its text
//   listAll(root)                  those, and the papers Hax wrote, for the agent's own tool
//
// The original is never changed and is never parsed in place. Word (.docx) is a zip of XML, read with Node's own
// zlib; PDF goes through the installed `pdftotext`; plain text, Markdown and HTML are read directly; a zip of CSVs
// (a LinkedIn export) gives its CSV members. Nothing is installed for any of it.
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { basename, dirname, extname, join, relative, sep } from 'node:path'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { inflateRawSync } from 'node:zlib'
import { modelAdd } from './modelset.mjs'
import { paths } from './root.mjs'
import * as onboard from './onboard.mjs'

export const DOCUMENTS = 'documents'
export const TEXT = 'text'
export const MAX_BYTES = 25 * 1024 * 1024
/** How much of an extracted document a tool reply shows; the rest is in the file. */
export const PREVIEW = 4000
/** The folder's own note, not material the person gave. */
const NOT_MATERIAL = new Set(['README.md'])

const sha = (buf) => createHash('sha256').update(buf).digest('hex')
const documentsDir = (root) => join(root, DOCUMENTS)
const textDir = (root) => join(documentsDir(root), TEXT)
const shown = (root, file) => relative(root, file).split(sep).join('/')
const fail = (msg) => {
  throw new Error(`hj document: ${msg}`)
}

/** A file's text, whatever its format. Throws with a clear line when a format cannot be read. */
export function extract(file, buf = readFileSync(file)) {
  const name = basename(file).toLowerCase()
  if (buf.subarray(0, 4).toString('latin1') === '%PDF' || name.endsWith('.pdf')) return pdfText(file)
  if (buf.subarray(0, 2).toString('latin1') === 'PK') {
    if (name.endsWith('.docx')) return docxText(buf)
    if (name.endsWith('.zip')) return zipText(buf)
    return docxText(buf)
  }
  if (name.endsWith('.docx')) fail('this .docx is not a zip archive; it may be damaged or renamed from another format')
  if (name.endsWith('.doc')) fail('the old .doc format cannot be read; save it as .docx or PDF and give it again')
  const raw = buf.toString('utf8').replace(/\r\n?/g, '\n')
  if (name.endsWith('.html') || name.endsWith('.htm')) return stripHtml(raw)
  return raw
}

/** The `word/document.xml` of a .docx, as plain text with paragraph breaks. */
function docxText(buf) {
  const xml = zipMember(buf, 'word/document.xml')
  if (!xml) fail('this .docx holds no word/document.xml, so it is not a Word document')
  return xml
    .toString('utf8')
    .replace(/<w:tab[^>]*\/>/g, '\t')
    .replace(/<w:br[^>]*\/>/g, '\n')
    .replace(/<\/w:p>/g, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim() + '\n'
}

/** A zip of CSVs (a LinkedIn export): each member as a heading and its rows. */
function zipText(buf) {
  const entries = zipEntries(buf)
  const csv = entries.filter((e) => /\.csv$/i.test(e.name))
  if (!csv.length) fail('this zip holds no CSV files; a LinkedIn export does, and a Word file is read as .docx')
  const parts = []
  for (const entry of csv.sort((a, b) => a.name.localeCompare(b.name))) {
    const data = zipData(buf, entry).toString('utf8').replace(/\r\n?/g, '\n').trim()
    if (data) parts.push(`## ${entry.name}\n\n${data}`)
  }
  return parts.join('\n\n') + '\n'
}

function zipEntries(buf) {
  const EOCD = 0x06054b50
  let at = -1
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 66000); i--) {
    if (buf.readUInt32LE(i) === EOCD) { at = i; break }
  }
  if (at < 0) fail('this file says it is a zip but its directory cannot be found; it may be damaged')
  const count = buf.readUInt16LE(at + 10)
  let off = buf.readUInt32LE(at + 16)
  const entries = []
  for (let n = 0; n < count; n++) {
    if (off + 46 > buf.length || buf.readUInt32LE(off) !== 0x02014b50) fail('a zip directory entry cannot be read; the file may be damaged')
    const method = buf.readUInt16LE(off + 10)
    const compSize = buf.readUInt32LE(off + 20)
    const nameLen = buf.readUInt16LE(off + 28)
    const extraLen = buf.readUInt16LE(off + 30)
    const commentLen = buf.readUInt16LE(off + 32)
    const localOff = buf.readUInt32LE(off + 42)
    entries.push({ name: buf.toString('utf8', off + 46, off + 46 + nameLen), method, compSize, localOff })
    off += 46 + nameLen + extraLen + commentLen
  }
  return entries
}

function zipData(buf, entry) {
  const at = entry.localOff
  if (at + 30 > buf.length || buf.readUInt32LE(at) !== 0x04034b50) fail(`the zip member ${entry.name} cannot be read`)
  const nameLen = buf.readUInt16LE(at + 26)
  const extraLen = buf.readUInt16LE(at + 28)
  const start = at + 30 + nameLen + extraLen
  const data = buf.subarray(start, start + entry.compSize)
  if (entry.method === 0) return data
  if (entry.method === 8) {
    try {
      return inflateRawSync(data)
    } catch (error) {
      fail(`the zip member ${entry.name} cannot be unpacked (${error.message})`)
    }
  }
  fail(`the zip member ${entry.name} uses compression ${entry.method}, which is not supported`)
}

function zipMember(buf, name) {
  const entry = zipEntries(buf).find((e) => e.name === name)
  return entry ? zipData(buf, entry) : null
}

function pdfText(file) {
  const r = spawnSync('pdftotext', ['-layout', file, '-'], { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 })
  if (r.error?.code === 'ENOENT') fail('pdf text needs pdftotext, which is not on this machine; give the CV as text or Word')
  if (r.status !== 0) fail(`pdftotext could not read ${basename(file)}: ${String(r.stderr ?? '').trim().split('\n')[0] || `exit ${r.status}`}`)
  return String(r.stdout ?? '').replace(/\r\n?/g, '\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim() + '\n'
}

function stripHtml(html) {
  return String(html)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(?:p|div|li|h[1-6]|tr)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim() + '\n'
}

/** A name safe to keep under documents/: no folders, no escapes. */
function safeName(file) {
  const base = basename(String(file)).replace(/[\u0000-\u001f]/g, '').trim()
  if (!base || base === '.' || base === '..') fail('the file has no usable name')
  return base
}

/** The slug for a source id, from the file name without its extension. */
export function slugOf(name) {
  return String(name)
    .replace(/\.[^.]+$/, '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'document'
}

/**
 * Keeps one file as the person gave it and records where it came from. Returns
 * { file, stored, source, sha256, already, bytes, onboarding }.
 */
export function add(root, { file, what = null, now = new Date(), dryRun = false } = {}) {
  if (!file) fail('add needs the path of the file to keep')
  if (!existsSync(file) || !statSync(file).isFile()) fail(`${file} is not a file that can be kept`)
  const bytes = statSync(file).size
  if (bytes > MAX_BYTES) fail(`${basename(file)} is ${(bytes / 1048576).toFixed(1)} MB, over the 25 MB limit`)
  const buf = readFileSync(file)
  const hash = sha(buf)
  const date = now.toISOString().slice(0, 10)
  const base = safeName(file)
  const dir = documentsDir(root)
  mkdirSync(dir, { recursive: true })
  let name = base
  let already = false
  if (existsSync(join(dir, name))) {
    if (sha(readFileSync(join(dir, name))) === hash) {
      already = true
      const found = sourceForDocument(root, name)
      if (found) return { file: join(dir, name), stored: name, source: found, sha256: hash, already: true, bytes, dry_run: dryRun || undefined }
    } else {
      name = `${date}-${base}`
      for (let n = 2; existsSync(join(dir, name)); n++) name = `${date}-${n}-${base}`
    }
  }
  const source = sourceIdFor(root, slugOf(name), date)
  if (dryRun) return { file: join(dir, name), stored: name, source, sha256: hash, already, bytes, dry_run: true }
  if (!already) writeFileSync(join(dir, name), buf)
  modelAdd(root, {
    id: source,
    values: { kind: 'document', date, where: `${DOCUMENTS}/${name} (sha256 ${hash.slice(0, 12)})`, summary: what?.trim() || `The person gave ${name} as their material.` },
    why: what?.trim() || `The person gave ${name} during onboarding`,
    status: 'document_reported',
    usage: 'history_only',
    date,
  })
  const before = onboard.read(root)
  if (before && before.state === 'material') onboard.write(root, { state: 'reading' })
  return { file: join(dir, name), stored: name, source, sha256: hash, already: false, bytes, onboarding: onboard.state(root) }
}

/** The source object that already names a kept document, or null. */
function sourceForDocument(root, stored) {
  const dir = join(paths(root).modelSources, 'source')
  if (!existsSync(dir)) return null
  for (const f of readdirSync(dir)) {
    if (!f.endsWith('.json')) continue
    try {
      const o = JSON.parse(readFileSync(join(dir, f), 'utf8'))
      if (o?.values?.kind === 'document' && String(o.values.where ?? '').startsWith(`${DOCUMENTS}/${stored}`)) return o.id
    } catch {
      // an unreadable source object is the build's problem, not this one
    }
  }
  return null
}

/** The first free source/document-<date>-<slug> id. */
function sourceIdFor(root, slug, date) {
  const dir = join(paths(root).modelSources, 'source')
  let id = `source/document-${date}-${slug}`
  for (let n = 2; existsSync(join(dir, `${id.replace(/^source\//, '')}.json`)); n++) id = `source/document-${date}-${slug}-${n}`
  return id
}

const WRITTEN_NOTE = 'These two lists are everything saved. A paper that is on neither was not saved, whatever an earlier message or the work log says: tell the person it was not saved, then save it with paper_save if you still have its words. Never say it is on their Documents page.'

/** The folders Hax's own papers are saved in, as paper_save names them: the paper folder first, then the CVs. */
const writtenDirs = (root) => [join(documentsDir(root), 'papers'), paths(root).cvDir]

/** The papers Hax wrote for the person. ref is the name paper_save gave, and the one document_text reads. */
function written(root) {
  return writtenDirs(root).flatMap((dir) => (existsSync(dir) ? readdirSync(dir, { withFileTypes: true }) : [])
    .filter((e) => e.isFile() && e.name.endsWith('.md') && !NOT_MATERIAL.has(e.name))
    .map((e) => ({ ref: shown(root, join(dir, e.name)), bytes: statSync(join(dir, e.name)).size }))
    .sort((a, b) => a.ref.localeCompare(b.ref)))
}

/** Everything saved for the person: what they gave, what Hax wrote, and what it means when a paper is on neither list. */
export const listAll = (root) => ({ given: list(root), written: written(root), note: WRITTEN_NOTE })

/** Where a kept document's text is, and whether it exists. */
export const textPathOf = (root, stored) => join(textDir(root), `${stored.replace(/\.[^.]+$/, '')}.txt`)

/**
 * Reads one kept document as text, writes the text beside it under documents/text/, and returns
 * { stored, text, characters, preview }. `force` re-extracts an unchanged text.
 */
export function text(root, { name, force = false } = {}) {
  if (!name) fail('text needs the document\'s name, as hj document list shows it')
  // A paper Hax wrote is named by its ref, and only a ref on the list is read, so no other file can be reached.
  const paper = written(root).find((w) => w.ref === String(name))
  if (paper) return report(root, paper.ref, join(root, paper.ref), readFileSync(join(root, paper.ref), 'utf8'))
  const stored = safeName(name)
  const file = join(documentsDir(root), stored)
  if (!existsSync(file)) fail(`there is no ${stored} in ${DOCUMENTS}/; hj document list shows what is kept`)
  const out = textPathOf(root, stored)
  const source = sha(readFileSync(file))
  if (existsSync(out) && !force) {
    const have = readFileSync(out, 'utf8')
    if (have.startsWith(`<!-- source sha256 ${source} -->`)) return report(root, stored, out, have)
  }
  const body = extract(file)
  mkdirSync(dirname(out), { recursive: true })
  writeFileSync(out, `<!-- source sha256 ${source} -->\n<!-- extracted ${new Date().toISOString().slice(0, 10)} by hj document text; regenerated from the original -->\n\n${body}`)
  return report(root, stored, out, readFileSync(out, 'utf8'))
}

function report(root, stored, out, full) {
  const body = full.replace(/^(?:<!--[\s\S]*?-->\n)+/, '').replace(/^\n+/, '')
  return { stored, text: shown(root, out), characters: body.length, preview: body.slice(0, PREVIEW), truncated: body.length > PREVIEW }
}

/** The documents kept, with their size and whether their text has been extracted. */
export function list(root) {
  const dir = documentsDir(root)
  if (!existsSync(dir)) return []
  return readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isFile() && !NOT_MATERIAL.has(e.name))
    .map((e) => ({
      stored: e.name,
      bytes: statSync(join(dir, e.name)).size,
      text: existsSync(textPathOf(root, e.name)) ? shown(root, textPathOf(root, e.name)) : null,
    }))
    .sort((a, b) => a.stored.localeCompare(b.stored))
}

/** One line per document, for the command line. */
export function asText(rows) {
  if (!rows.length) return `No documents kept yet: a CV or anything else the person gave goes in ${DOCUMENTS}/.`
  return rows.map((r) => `${r.stored} (${(r.bytes / 1024).toFixed(0)} KB)${r.text ? `, text in ${r.text}` : ', no text yet'}`).join('\n')
}

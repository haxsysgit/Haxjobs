// hj pack: turn a role's drafts into the files the owner sends (Plan 005 slice 3).
// Same steps as the pack skill's old bash block, done in code so an agent never has to
// improvise them: lint what goes out, strip claim tags, docx, html, one-page PDF.
// Every name and path comes from hax.person.json (Plan 007 slice 3): the send file names from
// person.file_stem, the PDF title from person.full_name, the style sheet from paths.cv_style
// and the role folder from paths.applications. The linter stays at campaign/bin/lint.mjs.
import { readFileSync, writeFileSync, existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { execFileSync, spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { dirname, join, delimiter } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { display, paths } from './root.mjs'
import { readTimeline, effective } from './timeline.mjs'
import { traceGate } from './trace.mjs'

// Plan 021: the linter is code, at the checkout's fixed place; the person folder is passed as --root.
const LINTER = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'campaign', 'bin', 'lint.mjs')

// The layout everyone starts with, for a person folder made before setup gave each one its own copy.
const CV_STYLE = join(dirname(fileURLToPath(import.meta.url)), '..', 'data', 'cv-style.html')

export const SOURCES = ['cv', 'cover', 'answers', 'outreach'] // the files that go out
const QUESTIONS = /^## Questions for owner/
const FROM = 'markdown+hard_line_breaks+lists_without_preceding_blankline' // CV lines have no blank lines between them

/** The send file names for a person, from the manifest's person.file_stem. */
export const sendNames = (stem) => ({ cv: `${stem}_CV`, cover: `${stem}_Cover_Letter` })

const linesOf = (src) => {
  const lines = src.replace(/\r\n/g, '\n').split('\n')
  if (lines.at(-1) === '') lines.pop()
  return lines
}
const cut = (lines) => {
  const i = lines.findIndex((l) => QUESTIONS.test(l))
  return i < 0 ? lines : lines.slice(0, i)
}

/** The part of a draft that goes out, claim tags kept (for lint). */
export const outgoing = (src) => cut(linesOf(src)).map((l) => l + '\n').join('')

/** The send copy: stops at "## Questions for owner", removes claim tags, squeezes blank lines. */
export function strip(src) {
  const out = []
  for (const raw of cut(linesOf(src))) {
    const l = raw.replace(/ ?<!--[^>]*-->/g, '')
    if (l === '' && out.at(-1) === '') continue
    out.push(l)
  }
  return out.map((l) => l + '\n').join('')
}

/** Pages in a PDF: page objects, not the page tree node. */
export const pdfPages = (buf) => (buf.toString('latin1').match(/\/Type\s*\/Page(?![A-Za-z])/g) ?? []).length

function onPath(names) {
  for (const dir of (process.env.PATH ?? '').split(delimiter)) {
    for (const n of names) if (dir && existsSync(join(dir, n))) return join(dir, n)
  }
  return null
}

export function findPandoc() {
  return process.env.HJ_PANDOC || onPath(process.platform === 'win32' ? ['pandoc.exe'] : ['pandoc'])
}

export function findChrome() {
  const env = process.env.HJ_CHROME || process.env.CHROME
  if (env) return env
  const win = [process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA]
    .filter(Boolean).map((d) => join(d, 'Google', 'Chrome', 'Application', 'chrome.exe'))
  const mac = ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome']
  const candidates = process.platform === 'win32' ? win : process.platform === 'darwin' ? mac : []
  return candidates.find((p) => existsSync(p)) ?? onPath(['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser'])
}

/** Lints exactly the outgoing text (claim tags kept), under the original file names. */
export function lintOutgoing(root, dir, sources) {
  const tmp = mkdtempSync(join(tmpdir(), 'hj-lint-'))
  try {
    const files = sources.map((f) => {
      const p = join(tmp, `${f}.md`)
      writeFileSync(p, outgoing(readFileSync(join(dir, `${f}.md`), 'utf8')))
      return p
    })
    const r = spawnSync(process.execPath, [LINTER, '--root', root, ...files], { cwd: root, encoding: 'utf8' })
    const report = `${r.stdout ?? ''}${r.stderr ?? ''}`.split(tmp).join('').replace(/^[\\/]/gm, '').trim()
    return { ok: r.status === 0, report }
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
}

/**
 * Builds the send files for one role. Options: root (campaign folder), out (default
 * <role>/send), pdf (default true), lint (a function, for tests), pandoc, chrome.
 * Returns { ok, error?, files, pdf, warnings, lint }. Never submits anything.
 *
 * Dry run (Plan 005.5): dryRun true (or HJ_DRY_RUN=1) builds everything in a temporary
 * folder instead, reports the files and PDF pages, then deletes the folder, unless keep (or
 * out) names a folder to leave them in. The role's own folder is never touched.
 */
export async function pack(app, opts = {}) {
  const dryRun = opts.dryRun ?? process.env.HJ_DRY_RUN === '1'
  if (!dryRun) return safe(app, build(app, opts))
  const keep = opts.keep ?? opts.out ?? null
  const tmp = keep ? null : mkdtempSync(join(tmpdir(), 'hj-dry-pack-'))
  try {
    const r = await safe(app, build(app, { ...opts, out: keep ?? tmp }))
    return { ...r, dry_run: true, kept: keep }
  } finally {
    if (tmp) rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
  }
}

/** A manifest that cannot be read is reported, not thrown: every caller gets a result shape. */
async function safe(app, work) {
  try {
    return await work
  } catch (err) {
    return { ok: false, app, files: [], warnings: [], error: err.message }
  }
}

async function build(app, opts) {
  const root = opts.root
  const person = paths(root)
  const dir = join(person.applications, app)
  const res = { ok: false, app, files: [], warnings: [] }
  if (!/^\d{4}-\d{2}-\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(String(app))) return { ...res, error: `app_id must look like YYYY-MM-DD-company-role, got ${app}` }
  if (!existsSync(dir)) return { ...res, error: `no folder ${display(root, dir)}` }
  const sources = SOURCES.filter((f) => existsSync(join(dir, `${f}.md`)))
  if (!sources.includes('cv')) return { ...res, error: `no cv.md in ${display(root, dir)}` }

  // Plan 014 S5: the same gate as application/staged. A plausible role with no open trace is not packed.
  const gate = traceGate(effective(readTimeline(person.timeline).events), app)
  if (!gate.ok) return { ...res, error: gate.error }

  const lint = (opts.lint ?? ((s) => lintOutgoing(root, dir, s)))(sources)
  res.lint = lint.report
  if (!lint.ok) return { ...res, error: `lint failed on the outgoing text; nothing written.\n${lint.report}` }

  return render(root, dir, sources, opts.out ?? join(dir, 'send'), sendNames(person.person.file_stem), opts, res)
}

/**
 * Plan 013.5 D: builds a base CV from the CV folder (`hj pack --cv hands-on.md`), with no role folder: the same
 * lint, send copy, docx, html and one-page PDF, into <cv folder>/send/<cv name>/ unless out names another folder.
 * label puts a word in the file names (<file_stem>_Cleaning_CV.pdf).
 */
export async function packCv(name, opts = {}) {
  const root = opts.root
  const dryRun = opts.dryRun ?? process.env.HJ_DRY_RUN === '1'
  return safe(name, (async () => {
    const person = paths(root)
    const res = { ok: false, cv: name, files: [], warnings: [] }
    if (!name || /[\\/]/.test(name) || !name.endsWith('.md')) return { ...res, error: `--cv needs a base CV file name in the CV folder, such as hands-on.md, got ${name}` }
    const file = join(person.cvDir, name)
    if (!existsSync(file)) return { ...res, error: `no ${name} in ${display(root, person.cvDir)}` }
    const work = mkdtempSync(join(tmpdir(), 'hj-pack-cv-'))
    const tmpOut = dryRun && !opts.keep ? mkdtempSync(join(tmpdir(), 'hj-dry-pack-')) : null
    try {
      writeFileSync(join(work, 'cv.md'), readFileSync(file, 'utf8'))
      const lint = (opts.lint ?? ((s) => lintOutgoing(root, work, s)))(['cv'])
      res.lint = lint.report
      if (!lint.ok) return { ...res, error: `lint failed on ${name}; nothing written.\n${lint.report}` }
      const stem = person.person.file_stem
      const names = opts.label ? { cv: `${stem}_${opts.label}_CV`, cover: `${stem}_${opts.label}_Cover_Letter` } : sendNames(stem)
      const out = tmpOut ?? opts.keep ?? opts.out ?? join(person.cvDir, 'send', name.replace(/\.md$/, ''))
      const r = await render(root, work, ['cv'], out, names, opts, res)
      return { ...r, out: tmpOut ? null : display(root, out), ...(dryRun ? { dry_run: true, kept: opts.keep ?? null } : {}) }
    } finally {
      rmSync(work, { recursive: true, force: true })
      if (tmpOut) rmSync(tmpOut, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
    }
  })())
}

async function render(root, dir, sources, out, names, opts, res) {
  const person = paths(root)
  mkdirSync(out, { recursive: true })
  for (const f of sources) {
    writeFileSync(join(out, `${f}.md`), strip(readFileSync(join(dir, `${f}.md`), 'utf8')))
    res.files.push(`${f}.md`)
  }

  const pandoc = opts.pandoc ?? findPandoc()
  if (!pandoc) return { ...res, error: 'pandoc not found (set HJ_PANDOC); send .md copies written, no docx, html or PDF' }
  const run = (args) => execFileSync(pandoc, args, { cwd: out, stdio: ['ignore', 'pipe', 'pipe'], timeout: 60000 })
  for (const f of ['cv', 'cover']) {
    if (!sources.includes(f)) continue
    run(['-f', FROM, `${f}.md`, '-o', `${names[f]}.docx`])
    res.files.push(`${names[f]}.docx`)
  }
  run(['-f', FROM, 'cv.md', '-s', '-H', existsSync(person.cvStyle) ? person.cvStyle : CV_STYLE, '--metadata', `pagetitle=${person.person.full_name} CV`, '-o', 'cv.html'])
  res.files.push('cv.html')

  if (opts.pdf === false) return { ...res, ok: true, pdf: null }
  const chrome = opts.chrome ?? findChrome()
  if (!chrome) return { ...res, error: 'Chrome not found (set HJ_CHROME); hand over cv.html and the docx instead' }
  const pdfPath = join(out, `${names.cv}.pdf`)
  const profile = mkdtempSync(join(tmpdir(), 'hj-chrome-')) // throwaway profile: never the owner's
  try {
    rmSync(pdfPath, { force: true })
    execFileSync(chrome, ['--headless', '--disable-gpu', '--no-first-run', '--no-pdf-header-footer', `--user-data-dir=${profile}`,
      `--print-to-pdf=${pdfPath}`, pathToFileURL(join(out, 'cv.html')).href], { stdio: ['ignore', 'pipe', 'pipe'], timeout: 90000 })
  } catch (err) {
    return { ...res, error: `Chrome could not print the PDF: ${String(err.stderr || err.message).trim().split('\n').slice(-2).join(' ')}. Hand over cv.html and the docx instead` }
  } finally {
    try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) } catch { /* Chrome may hold it briefly */ }
  }
  if (!existsSync(pdfPath)) return { ...res, error: 'Chrome ran but wrote no PDF; hand over cv.html and the docx instead' }
  const pages = pdfPages(readFileSync(pdfPath))
  res.files.push(`${names.cv}.pdf`)
  res.pdf = { file: `${names.cv}.pdf`, pages }
  if (pages !== 1) res.warnings.push(`the CV PDF has ${pages} pages; aim for one (trim or reorder cv.md)`)
  return { ...res, ok: true }
}

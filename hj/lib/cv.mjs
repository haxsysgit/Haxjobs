// hj cv edit (Plan 013.5 D): exact wording changes to a base CV in the CV folder, each old text found exactly once,
// then the linter on the outgoing text. A change that fails the linter, or an old text not found once, leaves the file
// as it was. So a small CV change is one command, not a script.
import { existsSync, readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join, basename, dirname } from 'node:path'
import { tmpdir } from 'node:os'
import { paths } from './root.mjs'
import { lintOutgoing } from './pack.mjs'

const sha256 = (text) => createHash('sha256').update(String(text), 'utf8').digest('hex')
const MAX_CV_BYTES = 100 * 1024

export function cvFile(root, name) {
  const f = join(paths(root).cvDir, basename(String(name ?? '')))
  if (!name || basename(name) !== name || !name.endsWith('.md')) throw new Error(`hj cv: name a base CV file in the CV folder, such as hands-on.md, got ${JSON.stringify(name)}`)
  if (!existsSync(f)) throw new Error(`hj cv: no ${name} in the CV folder`)
  return f
}

/** Lints one paper's text under a plain name, through the same linter other papers pass. */
export function lintPaper(root, text, source = 'paper') {
  const tmp = mkdtempSync(join(tmpdir(), 'hj-paper-'))
  try {
    writeFileSync(join(tmp, `${source}.md`), text)
    return lintOutgoing(root, tmp, [source])
  } finally { rmSync(tmp, { recursive: true, force: true }) }
}

/** Lints one CV's outgoing text under the name cv.md. */
export function lintCv(root, text) { return lintPaper(root, text, 'cv') }

export function cvEdit(root, name, pairs, { dryRun = false } = {}) {
  let file
  try { file = cvFile(root, name) } catch (err) { return { ok: false, error: err.message } }
  if (!pairs.length) return { ok: false, error: 'hj cv edit: give at least one --replace "<old>" "<new>"' }
  const was = readFileSync(file, 'utf8')
  let text = was
  for (const [from, to] of pairs) {
    const n = from ? text.split(from).length - 1 : 0
    if (n !== 1) return { ok: false, error: `hj cv edit: "${from}" ${n === 0 ? 'was not found' : `was found ${n} times`} in ${name}; nothing changed (each old text must be found exactly once)` }
    text = text.replace(from, () => to)
  }
  const lint = lintCv(root, text)
  if (!lint.ok) return { ok: false, error: `hj cv edit: the lint failed on the changed CV; nothing changed.\n${lint.report}` }
  if (!dryRun) writeFileSync(file, text)
  return { ok: true, file: name, replaced: pairs.length, dry_run: dryRun, lint: lint.report }
}

/**
 * Plan 033 UI-3: saves a whole base CV from the app's editor, with the lint enforced exactly as cv edit does. `expect`
 * is the sha256 of the text the editor opened, so a save never overwrites a file that changed underneath it. The old
 * text is not kept here; the caller (and git) has it for Undo. Returns { ok: false, error, report? } on refusal.
 */
export function cvSave(root, name, text, { expect, dryRun = false } = {}) {
  const fileName = String(name ?? '').endsWith('.md') ? String(name) : `${name}.md`
  let file
  try { file = cvFile(root, fileName) } catch (err) { return { ok: false, error: err.message } }
  if (typeof text !== 'string' || !text.trim()) return { ok: false, error: 'hj cv save: the CV text is empty; nothing changed' }
  if (Buffer.byteLength(text, 'utf8') > MAX_CV_BYTES) return { ok: false, error: `hj cv save: the CV is over ${MAX_CV_BYTES / 1024} KB; nothing changed` }
  if (typeof expect !== 'string' || !/^[0-9a-f]{64}$/.test(expect)) return { ok: false, error: 'hj cv save: expect is the sha256 of the version you opened; nothing changed' }
  const was = readFileSync(file, 'utf8')
  const oldSha = sha256(was)
  if (expect !== oldSha) return { ok: false, error: 'hj cv save: this CV changed since you opened it; reopen it and try again', stale: true, current_sha256: oldSha }
  if (text === was) return { ok: true, file: fileName, unchanged: true, sha256: oldSha, previous_sha256: oldSha, bytes: Buffer.byteLength(text, 'utf8'), lint: lintCv(root, text).report, dry_run: dryRun || undefined }
  const lint = lintCv(root, text)
  if (!lint.ok) return { ok: false, error: `hj cv save: the lint failed on the changed CV; nothing changed.\n${lint.report}`, lint: lint.report }
  if (!dryRun) writeFileSync(file, text)
  return {
    ok: true, file: fileName, changed: !dryRun, dry_run: dryRun || undefined,
    sha256: sha256(text), previous_sha256: oldSha, bytes: Buffer.byteLength(text, 'utf8'), lint: lint.report,
  }
}

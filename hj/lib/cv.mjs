// hj cv edit (Plan 013.5 D): exact wording changes to a base CV in the CV folder, each old text found exactly once,
// then the linter on the outgoing text. A change that fails the linter, or an old text not found once, leaves the file
// as it was. So a small CV change is one command, not a script.
import { existsSync, readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs'
import { join, basename, dirname } from 'node:path'
import { tmpdir } from 'node:os'
import { paths } from './root.mjs'
import { lintOutgoing } from './pack.mjs'

export function cvFile(root, name) {
  const f = join(paths(root).cvDir, basename(String(name ?? '')))
  if (!name || basename(name) !== name || !name.endsWith('.md')) throw new Error(`hj cv: name a base CV file in the CV folder, such as t_operations.md, got ${JSON.stringify(name)}`)
  if (!existsSync(f)) throw new Error(`hj cv: no ${name} in the CV folder`)
  return f
}

/** Lints one CV's outgoing text under the name cv.md. */
export function lintCv(root, text) {
  const tmp = mkdtempSync(join(tmpdir(), 'hj-cv-'))
  try {
    writeFileSync(join(tmp, 'cv.md'), text)
    return lintOutgoing(root, tmp, ['cv'])
  } finally { rmSync(tmp, { recursive: true, force: true }) }
}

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

// Plan 048 slice 10: papers Hax writes for the person, saved where the person can find them.
//   savePaper(root, { kind, name, title, text, replace, dryRun })
// A CV goes in the CV folder, where cv_edit and the CV tools change it. Any other paper goes in documents/papers/.
// The words pass the same linter as other outgoing papers, and an existing paper is never written over by accident.
import { existsSync, mkdirSync, realpathSync, writeFileSync } from 'node:fs'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { display, paths } from './root.mjs'
import { withLock } from './lock.mjs'
import { lintCv, lintPaper } from './cv.mjs'

const NAME = /^[a-z0-9][a-z0-9_-]*$/i
const fail = (msg) => { throw new Error(`paper save: ${msg}`) }

function paperName(name) {
  const raw = String(name ?? '').trim()
  const bare = raw.endsWith('.md') ? raw.slice(0, -3) : raw
  if (!bare || bare.length > 100 || !NAME.test(bare)) fail('name is one plain file name, such as interview-examples, with no folders')
  return bare
}

/** Whether the file would really sit inside the person's folder, even through a linked folder. */
function insideRoot(root, file) {
  const base = realpathSync(root)
  let at = resolve(file)
  const rest = []
  while (!existsSync(at) && dirname(at) !== at) { rest.unshift(basename(at)); at = dirname(at) }
  let real
  try { real = join(realpathSync(at), ...rest) } catch { return false }
  const rel = relative(base, real)
  return rel !== '' && !rel.startsWith('..' + sep) && rel !== '..' && !isAbsolute(rel)
}

/**
 * Saves one paper. kind is cv or paper (default paper). name is the file name without folders. text is the whole
 * paper; title is what the person sees for it. An existing file is refused unless replace is true. A dry run checks
 * everything and writes nothing. Returns { ok, ref, ... }; ref is the file path to name in strategy_prove.
 */
export function savePaper(root, { kind = 'paper', name, title = null, text, replace = false, dryRun = false } = {}) {
  const k = kind === undefined || kind === null || kind === '' ? 'paper' : String(kind)
  if (!['paper', 'cv'].includes(k)) fail('kind is paper or cv')
  const bare = paperName(name)
  if (typeof text !== 'string' || !text.trim()) fail('text is empty; nothing written')
  const body = text.endsWith('\n') ? text : `${text}\n`
  const dir = k === 'cv' ? paths(root).cvDir : join(root, 'documents', 'papers')
  const file = join(dir, `${bare}.md`)
  if (!insideRoot(root, file)) fail('the paper must sit inside the person\'s folder')
  const ref = display(root, file)
  if (existsSync(file) && !replace) fail(`${ref} already exists; nothing written. Use replace true to write over it, or another name`)
  const lint = k === 'cv' ? lintCv(root, body) : lintPaper(root, body, 'paper')
  if (!lint.ok) fail(`the lint failed on the paper; nothing written.\n${lint.report}`)
  if (!dryRun) {
    mkdirSync(dir, { recursive: true })
    withLock(file, () => writeFileSync(file, body))
  }
  const shownTitle = typeof title === 'string' && title.trim() ? title.trim() : bare
  return {
    ok: true, ref, kind: k, name: bare, title: shownTitle, lint: lint.report,
    ...(dryRun ? { dry_run: true } : {}),
    said: `${dryRun ? 'Dry run: would save' : 'Saved'} ${ref}. To name it as proof of a plan step, give strategy_prove this ref: ${ref}`,
  }
}

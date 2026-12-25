// hj lint: run campaign/bin/lint.mjs. Given a role's app_id, it lints only that role's
// outgoing text (cv, cover, answers, outreach, cut at "Questions for owner", claim tags
// kept), the same check hj pack runs (Plan 004 R6). Given file paths, it lints them as they are.
//
// The role folder comes from hax.person.json (paths.applications, Plan 007 slice 3). The
// linter does not: campaign/bin/lint.mjs is engine code at a fixed place, so a manifest can
// never point a pack at a linter that always says yes.
import { brokenRules } from './person-rules.mjs'
import { mustBeCurrent } from './oldcopies.mjs'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { SOURCES, lintOutgoing } from './pack.mjs'
import { display, paths } from './root.mjs'

// Plan 021: the linter is code, at the checkout's fixed place, and the person folder is an argument. It used to be
// read from the campaign folder, which only worked while code and one person's data were the same folder.
export const CODE_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
export const LINTER = join(CODE_ROOT, 'campaign', 'bin', 'lint.mjs')

export function lint(root, args) {
  const person = paths(root)
  if (args.length === 1 && /^\d{4}-\d{2}-\d{2}-[a-z0-9-]+$/.test(args[0])) {
    const dir = join(person.applications, args[0])
    if (!existsSync(dir)) return { ok: false, report: `no folder ${display(root, dir)}` }
    const sources = SOURCES.filter((f) => existsSync(join(dir, `${f}.md`)))
    if (!sources.length) return { ok: false, report: `no outgoing files (${SOURCES.join(', ')}) in ${display(root, dir)}` }
    const r = lintOutgoing(person.root, dir, sources)
    try { mustBeCurrent(root, { appId: args[0] }) } catch (err) { return { ok: false, report: `${r.report}\nERROR: ${err.message}`.trim() } }
    return r
  }
  const r = spawnSync(process.execPath, [LINTER, '--root', person.root, ...args.map((a) => resolve(a))], { cwd: person.root, encoding: 'utf8' })
  return { ok: r.status === 0, report: `${r.stdout ?? ''}${r.stderr ?? ''}`.trim() }
}

/** Plan 034: lint one network opener as outreach text, with the voice rules and the opener rules on. */
export function lintOpener(root, text) {
  const body = typeof text === 'string' ? text.trim() : ''
  if (!body) return { ok: false, errors: ['the opener is empty'], warnings: [], report: 'the opener is empty' }
  const tmp = mkdtempSync(join(tmpdir(), 'hj-opener-'))
  try {
    writeFileSync(join(tmp, 'outreach.md'), `${body}\n`, 'utf8')
    const r = lintOutgoing(paths(root).root, tmp, ['outreach'])
    const errors = r.report.split(/\r?\n/).filter((l) => l.includes('ERROR:')).map((l) => l.replace(/^.*?ERROR:\s*/, ''))
    const warnings = r.report.split(/\r?\n/).filter((l) => l.includes('warn:')).map((l) => l.replace(/^.*?warn:\s*/, ''))
    errors.push(...brokenRules(root, { work: 'message', text: body }))
    return { ok: r.ok && !errors.length, errors, warnings, report: r.report.split(tmp).join('').replace(/^[\\/]/gm, '').trim() }
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
}

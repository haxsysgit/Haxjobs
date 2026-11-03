// hj lint: run campaign/bin/lint.mjs. Given a role's app_id, it lints only that role's
// outgoing text (cv, cover, answers, outreach, cut at "Questions for owner", claim tags
// kept), the same check hj pack runs (Plan 004 R6). Given file paths, it lints them as they are.
import { existsSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { join, resolve } from 'node:path'
import { SOURCES, lintOutgoing } from './pack.mjs'

export function lint(root, args) {
  if (args.length === 1 && /^\d{4}-\d{2}-\d{2}-[a-z0-9-]+$/.test(args[0])) {
    const dir = join(root, 'campaign', 'applications', args[0])
    if (!existsSync(dir)) return { ok: false, report: `no folder campaign/applications/${args[0]}` }
    const sources = SOURCES.filter((f) => existsSync(join(dir, `${f}.md`)))
    if (!sources.length) return { ok: false, report: `no outgoing files (${SOURCES.join(', ')}) in ${args[0]}` }
    return lintOutgoing(root, dir, sources)
  }
  const r = spawnSync(process.execPath, [join(root, 'campaign', 'bin', 'lint.mjs'), ...args.map((a) => resolve(a))], { cwd: root, encoding: 'utf8' })
  return { ok: r.status === 0, report: `${r.stdout ?? ''}${r.stderr ?? ''}`.trim() }
}

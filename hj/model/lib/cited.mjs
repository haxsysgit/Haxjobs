// Plan 010 B6 (B3 break 9): which files cited a model path, so a correction shows what already went out.
// A draft cites a path in its `<!-- claims: ... -->` tags; a fill record cites it through the bank entry its field
// names (the entry's answer_from). A role counts as sent when the timeline has application/submitted for it.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

const TAG = /<!--\s*claims:([^>]*)-->/g
const covers = (cited, path) => cited === path || path.startsWith(`${cited}.`) || path.startsWith(`${cited}#`) || cited.startsWith(`${path}.`) || cited.startsWith(`${path}#`)

function walk(d) {
  if (!existsSync(d)) return []
  return readdirSync(d).flatMap((n) => {
    const f = join(d, n)
    if (n === 'send' || n === 'node_modules') return []
    return statSync(f).isDirectory() ? walk(f) : [f]
  })
}

export function citedBy(root, path) {
  const manifest = JSON.parse(readFileSync(join(root, 'hax.person.json'), 'utf8'))
  const p = manifest.paths
  const sent = new Set()
  if (existsSync(join(root, p.timeline))) {
    for (const line of readFileSync(join(root, p.timeline), 'utf8').split('\n')) {
      if (!line.trim()) continue
      try { const e = JSON.parse(line); if (e.event === 'application/submitted') sent.add(e.app_id) } catch { /* timeline check reports it */ }
    }
  }
  const bank = existsSync(join(root, p.answer_bank)) ? JSON.parse(readFileSync(join(root, p.answer_bank), 'utf8')) : { entries: [] }
  const fromOf = new Map(bank.entries.map((e) => [e.id, [e.answer_from].flat().filter((x) => typeof x === 'string')]))
  const hits = []
  const dirs = [p.applications, p.cv_dir, 'campaign/outreach', 'campaign/surfaces'].map((d) => join(root, d))
  for (const f of dirs.flatMap(walk)) {
    const rel = relative(root, f).replace(/\\/g, '/')
    const app = rel.match(/applications\/([^/]+)\//)?.[1] ?? null
    if (f.endsWith('.md')) {
      const text = readFileSync(f, 'utf8')
      const cited = [...text.matchAll(TAG)].flatMap((m) => m[1].trim().split(/\s+/))
      if (cited.some((c) => covers(c, path))) hits.push({ file: rel, app_id: app, sent: app ? sent.has(app) : false })
    } else if (f.endsWith('fill.json')) {
      const fill = JSON.parse(readFileSync(f, 'utf8'))
      if ((fill.fields ?? []).some((x) => x.bank && (fromOf.get(x.bank) ?? []).some((c) => covers(c, path)))) hits.push({ file: rel, app_id: app, sent: app ? sent.has(app) : false })
    }
  }
  return hits
}

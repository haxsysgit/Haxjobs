// hj scripts (Plan 012.6, owner 2026-11-22: "making script is fine, but we need to know if its one off scripts or
// script for navigating sites"). Reads a day's activity logs (Claude Code: logs/activity, Hax: logs/hax) and sorts
// every script by what it was. Nothing is refused; the report is for seeing which commands to sharpen.
//   page_script   a script run in a web page (reading or driving a site)
//   batch         several browser actions in one call
//   one_off_edit  an inline script or shell edit that wrote a campaign file (named, with the command that covers it)
//   code_edit     an inline script that changed tool code (development work)
//   one_off_read  an inline script that only read or counted
//   tool_code     DSH's run_code (the way Hax calls its tools; its code is not logged)
//   command       a campaign command (hj, campaign/bin, model/build, tests)
//   shell         any other shell command (git, ls ...)
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { paths } from './root.mjs'

const PAGE = /(^|__)(javascript_tool|evaluate_script)$/
const BATCH = /(^|__)(browser_batch|batch)$/
const INLINE = /\bpython3?\s+(-I\s+)?-c\b|\bpython3?\s+(-I\s+)?-\s|\bnode\s+(-e|--eval|--input-type)\b|<<\s*-?['"]?EOF|\bsed\s+-i\b|\bperl\s+-p?i\b/
const WRITES = /open\([^)]*['"][wa]\+?['"]|writeFileSync|appendFileSync|json\.dump\(|\.write_text\(|\bsed\s+-i\b|\bperl\s+-p?i\b|(?:^|[\s;&|])(?:cat|echo|printf)\b[^|;&]*>>?\s*\S|>>\s*\S/
const COMMAND = /\bhj\/bin\/hj(-mcp)?\.mjs\b|\bcampaign\/bin\/[\w-]+\.mjs\b|\bhj\/model\/build\.mjs\b|\bnode\s+--test\b|\bharness\/browser\/bin\//
const DATA = /(?:^|[\s'"(=/])((?:model\/(?!lib\/|schema\/|build\.mjs)[\w./-]+\.json(?:l)?)|(?:[A-Z][A-Za-z0-9]*_)+[\w]+\.json|campaign\/(?!bin\/|test\/)[\w./-]+\.(?:json|jsonl|md|html)|worklog\/[\w.-]+\.md|WORKLOG\.md|lab\/REPLICATION\.md|plans\/[\w.-]+\.md|\.agents\/skills\/[\w./-]+|state\/[\w.-]+\.json|hax\.person\.json)/g
const CODE = /(?:^|[\s'"(=/])((?:hj|harness|campaign\/bin|campaign\/test)\/[\w./-]+\.(?:mjs|js|json|yml))/g
const COVERED = [
  [/^campaign\/sites\//, 'hj site set'],
  [/Answer_Bank\.json$/, 'hj bank add or hj bank set'],
  [/^(worklog\/|WORKLOG\.md$|lab\/REPLICATION\.md$)/, 'hj log'],
  [/^campaign\/timeline\.jsonl$/, 'hj timeline add'],
  [/^state\/handoff\.json$/, 'hj handoff'],
  [/^model\//, 'none yet (hj model set is queued)'],
]
const files = (cmd, re) => [...new Set([...cmd.matchAll(re)].map((m) => m[1]))]

/** What one logged call was, or null when it is not a script or a shell command at all. */
export function classify({ tool, input }) {
  const name = String(tool ?? '')
  if (PAGE.test(name)) return { kind: 'page_script' }
  if (BATCH.test(name)) return { kind: 'batch' }
  if (name === 'run_code') return { kind: 'tool_code' }
  if (name !== 'Bash' && name !== 'bash') return null
  const cmd = typeof input === 'string' ? input : String(input?.command ?? '')
  // Staging or committing writes git's index and a temp patch, not the campaign file it names (false positive, 2026-11-22).
  if (/\bgit\s+(apply\s+--cached|add|commit)\b/.test(cmd) && !/\bopen\([^)]*['"](?:campaign|model|worklog|WORKLOG|AGENTS|plans|[A-Z][A-Za-z0-9_]*_)/.test(cmd)) return { kind: 'shell' }
  if (!INLINE.test(cmd) && !/>>|\bcat\s*>/.test(cmd)) return { kind: COMMAND.test(cmd) ? 'command' : 'shell' }
  const data = files(cmd, DATA), code = files(cmd, CODE)
  if (!WRITES.test(cmd)) return { kind: 'one_off_read', files: data }
  if (data.length) {
    const covered = data.map((f) => COVERED.find(([re]) => re.test(f))?.[1]).filter(Boolean)
    return { kind: 'one_off_edit', files: data, covered_by: [...new Set(covered)].join(', ') || null }
  }
  return { kind: code.length ? 'code_edit' : 'one_off_read', files: code }
}

const readLines = (file) => (existsSync(file) ? readFileSync(file, 'utf8').split(/\r?\n/).filter(Boolean).map((l) => { try { return JSON.parse(l) } catch { return null } }).filter(Boolean) : [])

/** One day's scripts from both logs. Options: date (YYYY-MM-DD, default today UTC), session (a prefix). */
export function scriptsReport(root, { date = new Date().toISOString().slice(0, 10), session = null } = {}) {
  const base = paths(root).root
  const rows = [
    ...readLines(join(base, 'logs', 'activity', `${date}.jsonl`)).filter((e) => e.event === 'PostToolUse').map((e) => ({ ...e, who: 'claude-code' })),
    ...readLines(join(base, 'logs', 'hax', `${date}.jsonl`)).map((e) => ({ ...e, who: 'hax' })),
  ].filter((e) => !session || String(e.session ?? '').replace(/^session-/, '').startsWith(session))
  const by_kind = {}, one_off_edits = [], by_session = {}
  for (const e of rows) {
    const c = classify(e)
    if (!c) continue
    by_kind[c.kind] = (by_kind[c.kind] ?? 0) + 1
    const s = (by_session[`${e.who} ${String(e.session ?? '').replace(/^session-/, '').slice(0, 8)}`] ??= {})
    s[c.kind] = (s[c.kind] ?? 0) + 1
    if (c.kind === 'one_off_edit') one_off_edits.push({ ts: e.ts, who: e.who, session: String(e.session ?? '').replace(/^session-/, '').slice(0, 8), what: e.input?.description ?? null, files: c.files, covered_by: c.covered_by })
  }
  return { date, by_kind, by_session, one_off_edits }
}

const LABEL = { page_script: 'page scripts (reading or driving a site)', batch: 'batched browser calls', one_off_edit: 'one-off edits of campaign files', code_edit: 'edits of tool code', one_off_read: 'one-off reads', tool_code: 'DSH run_code calls (tool calling)', command: 'campaign commands', shell: 'other shell commands' }
export function asScriptsText(r) {
  const lines = [`Scripts on ${r.date}:`]
  for (const k of Object.keys(LABEL)) if (r.by_kind[k]) lines.push(`  ${LABEL[k]}: ${r.by_kind[k]}`)
  if (lines.length === 1) lines.push('  none logged')
  if (r.one_off_edits.length) {
    lines.push('One-off edits:')
    for (const x of r.one_off_edits.slice(0, 20)) lines.push(`  ${String(x.ts).slice(11, 16)} ${x.who} ${x.session}: ${x.what ?? '(no description)'} -> ${x.files.join(', ')}${x.covered_by ? ` (covered by ${x.covered_by})` : ''}`)
    if (r.one_off_edits.length > 20) lines.push(`  (+${r.one_off_edits.length - 20} more; --json lists them all)`)
  }
  return lines.join('\n')
}

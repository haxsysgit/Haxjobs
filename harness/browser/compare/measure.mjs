#!/usr/bin/env node
// Plan 009 slice 8, item 2: the comparison between browser routes, measured from the logs, not judged
// (owner, 2026-11-14: "i still need actual proof that using the extension is better than the other
// alternatives").
//
// One run is one agent filling one form through one route, between two times. Its log is Claude Code's
// activity log (logs/activity/<day>.jsonl: second precision, no duration per call) or Hax's tool log
// (logs/hax/<day>.jsonl: millisecond precision, the time each call took, the policy decision). The measure
// is what that log says: elapsed time, calls, browser calls, failures, retries, refusals, tool time and the
// slowest calls. What a log cannot say (fields right on read-back, CV uploaded, bot checks met) is entered
// by hand on the run and printed beside it.
//
//   node harness/browser/compare/measure.mjs --log <file> [--session <id>] [--from <iso>] [--to <iso>] [--route <r>] [--json]
//   node harness/browser/compare/measure.mjs --runs <runs.jsonl>          (the table for results.md)
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const BROWSER = /^mcp__(hax-browser|claude-in-chrome|browser|chrome-devtools)__/

/** The route a run used, from its browser tool names; null when the name does not say (mcp__browser__ is
 * the harness browser or the extension in Hax, depending on HJ_BROWSER). */
export function routeOf(tools) {
  if (tools.some((t) => t.startsWith('mcp__hax-browser__'))) return 'extension'
  if (tools.some((t) => t.startsWith('mcp__claude-in-chrome__'))) return 'claude-in-chrome'
  return null
}

const readLog = (file) => {
  if (!existsSync(file)) throw new Error(`measure: no log at ${file}`)
  return readFileSync(file, 'utf8').split('\n').filter(Boolean).flatMap((l) => { try { return [JSON.parse(l)] } catch { return [] } })
}

const failed = (e) => e.ok === false || e.event === 'PostToolUseFailure'
const key = (e) => `${e.tool} ${typeof e.input === 'string' ? e.input : JSON.stringify(e.input ?? null)}`

/** Measures one run. Options: log (file), session, from, to (ISO times, inclusive), route (when the tool
 * names do not say). */
export function measureRun({ log, session = null, from = null, to = null, route = null, host = null, browser = 'chrome' } = {}) {
  const base = measureLog({ log, session, from, to, route })
  if (!host || !base.calls) return base
  // The helper's own log (logs/browser/host-<day>.jsonl) times every command the extension ran, so an
  // extension run gets the browser's time even when the agent's log has none (Claude Code's).
  const t0 = Date.parse(base.from) - 1000, t1 = Date.parse(base.to) + 1000
  const done = readLog(host).filter((e) => e.kind === 'done' && e.browser === browser && typeof e.ms === 'number' && Date.parse(e.ts) >= t0 && Date.parse(e.ts) <= t1)
  const slow = [...done].sort((a, b) => b.ms - a.ms)[0]
  return { ...base, tool_ms: done.reduce((s, e) => s + e.ms, 0), slowest_cmd: slow ? { cmd: slow.cmd, ms: slow.ms } : null }
}

function measureLog({ log, session = null, from = null, to = null, route = null } = {}) {
  const t0 = from ? Date.parse(from) : -Infinity
  const t1 = to ? Date.parse(to) : Infinity
  const calls = readLog(log).filter((e) => e.tool && (!session || e.session === session) && Date.parse(e.ts) >= t0 && Date.parse(e.ts) <= t1)
  if (!calls.length) return { route, calls: 0, elapsed_s: 0, browser_calls: 0, failures: 0, retries: 0, refused: 0, tool_ms: null, slowest: [], by_tool: {} }
  const times = calls.map((e) => Date.parse(e.ts))
  let retries = 0
  for (let i = 1; i < calls.length; i++) if (failed(calls[i - 1]) && key(calls[i]) === key(calls[i - 1])) retries++
  const timed = calls.filter((e) => typeof e.ms === 'number')
  const by_tool = {}
  for (const e of calls) by_tool[e.tool] = (by_tool[e.tool] ?? 0) + 1
  return {
    route: route ?? routeOf(calls.map((e) => e.tool)),
    from: calls[0].ts, to: calls.at(-1).ts,
    elapsed_s: Math.round((Math.max(...times) - Math.min(...times)) / 1000),
    calls: calls.length,
    browser_calls: calls.filter((e) => BROWSER.test(e.tool)).length,
    failures: calls.filter(failed).length,
    retries,
    refused: calls.filter((e) => e.decision === 'deny').length,
    tool_ms: timed.length ? timed.reduce((s, e) => s + e.ms, 0) : null,
    slowest: timed.sort((a, b) => b.ms - a.ms).slice(0, 3).map((e) => ({ tool: e.tool, ms: e.ms })),
    by_tool,
  }
}

const mmss = (s) => (s == null ? '' : `${Math.floor(s / 60)}m ${String(s % 60)}s`)
const COLS = [
  ['Form', (r) => r.form], ['Agent', (r) => r.agent], ['Route', (r) => r.route], ['Time', (r) => mmss(r.elapsed_s)],
  ['Calls', (r) => r.calls], ['Browser calls', (r) => r.browser_calls], ['Failures', (r) => r.failures], ['Retries', (r) => r.retries],
  ['Tool time', (r) => (r.tool_ms == null ? 'n/a' : `${(r.tool_ms / 1000).toFixed(1)}s`)],
  ['Fields right', (r) => r.fields_right ?? ''], ['CV upload', (r) => r.upload ?? ''], ['Signed-in pages', (r) => r.signed_in ?? ''],
  ['Owner sees and stops', (r) => r.visible ?? ''], ['Bot checks', (r) => r.bot_checks ?? ''], ['Notes', (r) => r.notes ?? ''],
]

/** The comparison as a Markdown table, one row per run. */
export function table(runs) {
  const head = `| ${COLS.map(([h]) => h).join(' | ')} |`
  const rule = `|${COLS.map(() => '---').join('|')}|`
  return [head, rule, ...runs.map((r) => `| ${COLS.map(([, f]) => String(f(r) ?? '')).join(' | ')} |`)].join('\n') + '\n'
}

function main(argv) {
  const opt = {}
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--json') opt.json = true
    else if (a.startsWith('--')) opt[a.slice(2)] = argv[++i]
  }
  if (opt.runs) {
    // Each line: { form, agent, log, session, from, to, route?, fields_right?, upload?, signed_in?, visible?, bot_checks?, notes? }
    const runs = readFileSync(opt.runs, 'utf8').split('\n').filter((l) => l.trim() && !l.startsWith('//')).map((l) => JSON.parse(l))
    const rows = runs.map((r) => ({ ...r, ...measureRun(r), route: r.route ?? measureRun(r).route }))
    process.stdout.write(opt.json ? JSON.stringify(rows, null, 2) + '\n' : table(rows))
    return
  }
  if (!opt.log) { console.error('usage: measure.mjs --log <file> [--session id] [--from iso] [--to iso] [--route r] [--json] | --runs <runs.jsonl>'); process.exit(2) }
  const m = measureRun(opt)
  if (opt.json) { console.log(JSON.stringify(m, null, 2)); return }
  console.log(`route ${m.route ?? '?'} · ${mmss(m.elapsed_s)} · ${m.calls} calls (${m.browser_calls} browser) · ${m.failures} failed · ${m.retries} retried · ${m.refused} refused · tool time ${m.tool_ms == null ? 'n/a' : (m.tool_ms / 1000).toFixed(1) + 's'}`)
  for (const s of m.slowest) console.log(`  slow: ${s.tool} ${s.ms} ms`)
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try { main(process.argv.slice(2)) } catch (err) { console.error(err.message); process.exit(1) }
}

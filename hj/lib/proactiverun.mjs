// Plan 042 S8: a bounded proactive report run. It reads the shared state, writes a plain report, records run usage
// (tokens and time) against the person's budgets, and leaves one note on the shared record. It never sends, submits or
// signs in. The model work, if any, happens outside; this records and reports it within the fixed caps.
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { paths } from './root.mjs'
import { readUserSettings } from './user-settings.mjs'
import { recordFirstRun, recordRunUsage, firstMonth, usageSummary } from './learning.mjs'
import { readRecord, addRecord, readTeamInbox } from './teamrecord.mjs'
import { readApprovals } from './approvals.mjs'
import { readRecipes } from './watchrecipes.mjs'
import { readWatchInbox } from './watchinbox.mjs'
import { watchHealth, watchHealthLine } from './watchhealth.mjs'
import { truthOfNeeds } from './needs-truth.mjs'
import { acceptedOfferIds } from './offers.mjs'
import { needsQuality, sourceHealth, wakeCatchUp, plainSummary } from './team-metrics.mjs'
import { readRecipeRuns } from './watchrecipes.mjs'
import { readQueue } from './wakequeue.mjs'
import { foryou } from './foryou.mjs'
import { listAgents } from './agents.mjs'
import { zoneFor, dayIn } from './place.mjs'

export const RUN_SCHEMA = 'hax.run/1'
export const REPORT_DIR = 'campaign/reports'
export const DEFAULT_BRIEF = 'Look at what changed since the last run. Read the shared record and saved watch recipes. Check new roles and mail. Prepare any owner decisions. Update watch notes within the spending ceiling. Leave a short plain report.'
export const BUDGET_STOP_OUTCOME = 'budget_stop'

const iso = (d) => new Date(d).toISOString().replace(/\.\d{3}Z$/, 'Z')
const stampOf = (d, zone) => `${dayIn(zone, d).replace(/-/g, '')}-${String(d.getUTCHours()).padStart(2, '0')}${String(d.getUTCMinutes()).padStart(2, '0')}${String(d.getUTCSeconds()).padStart(2, '0')}`

/** Budgets from the person's settings, with optional caller overrides (never above a caller's own caps). */
export function runBudget(root, { tokenBudget, timeBudgetMin } = {}) {
  let user
  try { user = readUserSettings(root) } catch { user = null }
  const a = user?.agents ?? {}
  const tokens = Number.isInteger(tokenBudget) && tokenBudget > 0 ? tokenBudget : (Number(a.token_budget) || 120000)
  const minutes = Number.isFinite(timeBudgetMin) && timeBudgetMin > 0 ? timeBudgetMin : (Number(a.time_budget_min) || 15)
  const sp = user?.spending ?? { enabled: true, daily_tokens: 10000000, monthly_tokens: 200000000 }
  return { token_budget: tokens, time_budget_min: minutes, helpers: a.helpers === true, spending: { enabled: sp.enabled !== false, daily_tokens: Number(sp.daily_tokens) || 10000000, monthly_tokens: Number(sp.monthly_tokens) || 200000000 } }
}

function plainList(lines) { return lines.filter(Boolean).join('\n') }

/** Read the current state into the plain report. No network and no write. */
export function buildRunReport(root, { now = new Date(), brief = DEFAULT_BRIEF, budget = null, usage = null } = {}) {
  const at = now instanceof Date ? now : new Date(now)
  const zone = zoneFor(root)
  const dayOf = (d) => dayIn(zone, d)
  const user = (() => { try { return readUserSettings(root) } catch { return null } })()
  const active = (() => { try { return listAgents(root, { state: 'active' }) } catch { return [] } })()
  const paused = (() => { try { return listAgents(root, { state: 'paused' }) } catch { return [] } })()
  const inbox = (() => { try { return readTeamInbox(root, { agent: 'hax', now: at }) } catch { return { count: 0, wakes: [] } } })()
  const record = (() => { try { return readRecord(root, { limit: 8 }) } catch { return [] } })()
  const recipes = (() => { try { return readRecipes(root) } catch { return [] } })()
  const inboxToday = (() => { try { return readWatchInbox(root, { day: dayOf(at) }) } catch { return null } })()
  const needs = (() => { try { return foryou(root, { now: at }) } catch { return null } })()
  const health = (() => { try { return watchHealth(root, { now: at }) } catch { return null } })()
  const roles = Array.isArray(inboxToday?.roles) ? inboxToday.roles : []
  const freshRoles = roles.filter((r) => !/^already in the timeline/.test(String(r.note ?? '')))
  const b = budget ?? runBudget(root)
  const u = usage ?? { input_tokens: 0, output_tokens: 0, ms: 0, outcome: 'ok' }
  const totalTokens = (Number(u.input_tokens) || 0) + (Number(u.output_tokens) || 0)
  const needsItems = Array.isArray(needs?.needs) ? needs.needs : []
  const approvals = (() => { try { return readApprovals(root, { now: at }) } catch { return { pending: [] } } })()
  const pendingApprovals = Array.isArray(approvals.pending) ? approvals.pending : []
  // Plan 042 S5: the owner decisions are the truth-filtered For you needs (not every raw need, and not a field that the
  // old read never set). Pending approvals from the host are added on top.
  let needsForPerson = []
  try { needsForPerson = truthOfNeeds(needsItems, { now: at, acceptedOffers: acceptedOfferIds(root), staleReplyDays: readUserSettings(root).waiting?.reply_days ?? null }).needs ?? [] } catch { needsForPerson = [] }
  const ownerDecisionCount = needsForPerson.length + pendingApprovals.length
  let measures = null
  try {
    const HAX_SOURCES = new Set(['watch', 'reply', 'application', 'contact'])
    const mapped = needsForPerson.map((n) => ({
      id: String(n.id), kind: String(n.kind ?? 'need'), why_owner: String(n.urgent_why ?? n.title ?? n.id),
      source: HAX_SOURCES.has(String(n.source)) ? 'hax' : 'owner', created_at: n.at ?? null, resolved_at: null,
      status: n.put_away === true ? 'put_away' : n.snoozed === true ? 'snoozed' : n.done ? 'done' : 'open',
      ...(n.done ? { outcome: 'done' } : {}),
    }))
    const runs = (() => { try { return readRecipeRuns(root) } catch { return [] } })()
    const wakes = (() => { try { return readQueue(root) } catch { return [] } })()
    measures = plainSummary({ needs: needsQuality(mapped, { now: at }), sources: sourceHealth(runs, { now: at }), wakes: wakeCatchUp(wakes, { now: at }), now: at })
  } catch { measures = null }
  const lines = []
  lines.push(`# Hax run report, ${dayOf(at)} ${String(at.getUTCHours()).padStart(2, '0')}:${String(at.getUTCMinutes()).padStart(2, '0')} UTC`)
  lines.push('')
  lines.push(`Brief: ${brief}`)
  lines.push('')
  lines.push('## Run limits and use')
  lines.push(`- Result: ${u.outcome === BUDGET_STOP_OUTCOME ? 'stopped at a limit' : 'finished inside its limits'}.`)
  lines.push(`- Tokens: ${totalTokens} of ${b.token_budget}${totalTokens > b.token_budget ? ' (over the limit)' : ''}.`)
  lines.push(`- Time: ${Math.round((Number(u.ms) || 0) / 1000)}s of ${b.time_budget_min} minutes${(Number(u.ms) || 0) > b.time_budget_min * 60_000 ? ' (over the limit)' : ''}.`)
  lines.push(`- Helpers in this run: ${b.helpers ? 'allowed by the person' : 'off'}.`)
  if (b.spending) {
    let dayUsed = null, monthUsed = null
    try { const day = dayOf(at); dayUsed = usageSummary(root, { from: day, to: day }).totals.total_tokens || 0; monthUsed = usageSummary(root, { from: `${day.slice(0, 8)}01`, to: day }).totals.total_tokens || 0 } catch { /* report without spend if unreadable */ }
    const sp = b.spending
    if (sp.enabled === false) lines.push('- Spending ceiling: off.')
    else {
      const overDay = dayUsed !== null && dayUsed + totalTokens > sp.daily_tokens
      const overMonth = monthUsed !== null && monthUsed + totalTokens > sp.monthly_tokens
      lines.push(`- Spending ceiling: today ${dayUsed ?? '?'} of ${sp.daily_tokens} tokens${overDay ? ' (over today\'s ceiling)' : ''}; this month ${monthUsed ?? '?'} of ${sp.monthly_tokens}${overMonth ? ' (over the month ceiling)' : ''}.`)
    }
  }
  lines.push('')
  lines.push('## Needs you (owner decisions)')
  if (pendingApprovals.length || needsForPerson.length) {
    lines.push(`- ${pendingApprovals.length} approval${pendingApprovals.length === 1 ? '' : 's'} waiting for the person${needsForPerson.length ? `, plus ${needsForPerson.length} other owner decision${needsForPerson.length === 1 ? '' : 's'}` : ''}.`)
    for (const req of pendingApprovals.slice(0, 3)) lines.push(`- Approval: ${String(req.payload?.title || req.summary || req.type || 'Request').slice(0, 120)}`)
    for (const item of needsForPerson.slice(0, 4)) lines.push(`- ${String(item.title || item.say || item.id || 'Item').slice(0, 120)}`)
  } else lines.push('- Nothing needs the person right now.')
  lines.push('')
  lines.push('## Team')
  lines.push(`- Active agents: ${active.length ? active.map((a) => `${a.name} (${a.id})`).join(', ') : 'none; Hax alone'}.`)
  if (paused.length) lines.push(`- Paused agents: ${paused.map((a) => a.name).join(', ')}.`)
  lines.push(`- Unread wake-ups for Hax: ${inbox.count ?? 0}.`)
  for (const w of (inbox.wakes ?? []).slice(0, 5)) lines.push(`- Wake: ${String(w.message ?? w.kind ?? 'wake').slice(0, 140)}`)
  if (record.length) {
    lines.push('- Recent shared record:')
    for (const e of record.slice(-5)) lines.push(`  - ${e.kind} by ${e.by}${e.about ? ` about ${e.about}` : ''}: ${String(e.text ?? '').slice(0, 140)}`)
  } else lines.push('- The shared record is empty.')
  lines.push('')
  lines.push('## Watch and roles')
  lines.push(`- Saved watch recipes: ${recipes.length}.`)
  lines.push(`- Watch inbox today: ${freshRoles.length} new role${freshRoles.length === 1 ? '' : 's'}${roles.length ? `, ${roles.length} matching` : ''}.`)
  lines.push(`- Source health: ${watchHealthLine(health)}`)
  for (const r of freshRoles.slice(0, 5)) lines.push(`- ${String(r.role || r.title || 'Role').slice(0, 80)}${r.company ? ` at ${String(r.company).slice(0, 80)}` : ''}${r.url ? `: ${String(r.url).slice(0, 160)}` : ''}`)
  if (measures?.sentences?.length) {
    lines.push('')
    lines.push('## Measures')
    for (const sentence of measures.sentences) lines.push(`- ${sentence}`)
  }
  lines.push('')
  lines.push('## Next')
  lines.push('- The person sees the owner decisions above in Needs you; Hax works the rest without waiting.')
  lines.push('- Nothing was sent or submitted by this run.')
  return { schema: RUN_SCHEMA, at: iso(at), day: dayOf(at), brief, budget: b, usage: { input_tokens: Number(u.input_tokens) || 0, output_tokens: Number(u.output_tokens) || 0, ms: Number(u.ms) || 0, outcome: u.outcome ?? 'ok' }, counts: { active_agents: active.length, paused_agents: paused.length, unread: inbox.count ?? 0, recipes: recipes.length, fresh_roles: freshRoles.length, sources_healthy: health?.totals?.healthy_sources ?? null, sources_with_errors: health?.totals?.sources_with_errors ?? null, needs: needsItems.length, pending_approvals: pendingApprovals.length, owner_decisions: ownerDecisionCount, measures: measures?.text ?? null }, text: lines.join('\n') + '\n' }
}

/** Write the report to campaign/reports/<run>.md; returns the path and the text. */
export function writeRunReport(root, report, { runId } = {}) {
  const at = new Date(report.at)
  const id = runId ?? `run-${stampOf(at, zoneFor(root))}`
  const file = join(paths(root).root, ...REPORT_DIR.split('/'), `${id}.md`)
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, report.text, 'utf8')
  return { id, file, path: join(REPORT_DIR, `${id}.md`) }
}

/**
 * Finish a bounded run: check the token and time caps, write the plain report, record usage and the first run,
 * and leave a note on the shared record. Never sends, submits or signs in.
 */
export function runProactive(root, {
  now = new Date(),
  brief = DEFAULT_BRIEF,
  inputTokens = 0,
  outputTokens = 0,
  ms = 0,
  outcome = null,
  dryRun = false,
  budget: budgetOverride = null,
  reportId = null,
} = {}) {
  const at = now instanceof Date ? now : new Date(now)
  const zone = zoneFor(root)
  const dayOf = (d) => dayIn(zone, d)
  const budget = budgetOverride ?? runBudget(root)
  const tokens = Math.max(0, Number(inputTokens) || 0) + Math.max(0, Number(outputTokens) || 0)
  const elapsed = Math.max(0, Number(ms) || 0)
  const overTokens = tokens > budget.token_budget
  const overTime = elapsed > budget.time_budget_min * 60_000
  let overSpending = false
  let spendUsed = null
  if (budget.spending && budget.spending.enabled !== false) {
    try {
      const day = dayOf(at)
      const dayUsed = usageSummary(root, { from: day, to: day }).totals.total_tokens || 0
      const monthUsed = usageSummary(root, { from: `${day.slice(0, 8)}01`, to: day }).totals.total_tokens || 0
      spendUsed = { day: dayUsed, month: monthUsed }
      overSpending = dayUsed + tokens > budget.spending.daily_tokens || monthUsed + tokens > budget.spending.monthly_tokens
    } catch { overSpending = false }
  }
  const status = outcome === BUDGET_STOP_OUTCOME || overTokens || overTime || overSpending ? BUDGET_STOP_OUTCOME : 'ok'
  const usage = { input_tokens: Math.max(0, Number(inputTokens) || 0), output_tokens: Math.max(0, Number(outputTokens) || 0), ms: elapsed, outcome: status }
  const report = buildRunReport(root, { now: at, brief, budget, usage })
  const runId = reportId ?? `run-${stampOf(at, zone)}`
  if (dryRun) return { ok: true, dry_run: true, status, budget, usage, report, run: { id: runId, file: null, path: null }, recorded: false }
  // A real model run starts the person's first-month clock. A zero-token report or worker tick does not.
  let first = null
  if (tokens > 0) { try { first = recordFirstRun(root, { at: iso(at), summary: 'First bounded Hax run.', now: at }) } catch { first = null } }
  const written = writeRunReport(root, report, { runId })
  let learning = null
  try { learning = recordRunUsage(root, { run_id: runId, agent_id: 'hax', input_tokens: usage.input_tokens, output_tokens: usage.output_tokens, ms: elapsed, outcome: status, summary: `Bounded run ${status === 'ok' ? 'finished inside its limits' : 'stopped at a limit'}; report ${written.path}.`, now: at }) } catch (error) { learning = { error: String(error?.message ?? error) } }
  let note = null
  try { note = addRecord(root, { kind: 'job_update', by: 'hax', text: `Bounded run ${status === 'ok' ? 'finished' : 'stopped at a limit'}: ${report.counts.fresh_roles} new role${report.counts.fresh_roles === 1 ? '' : 's'}, ${report.counts.owner_decisions} owner decision${report.counts.owner_decisions === 1 ? '' : 's'}, ${report.counts.unread} unread wake${report.counts.unread === 1 ? '' : 's'}. Report: ${written.path}.`, marks: ['hax'], data: { report: written.path, status, ms: elapsed } }, { now: at }) } catch (error) { note = { error: String(error?.message ?? error) } }
  let month = null
  try { month = firstMonth(root, { now: at }) } catch { month = null }
  return { ok: true, status, budget, usage, spending_used: spendUsed, over_spending: overSpending, report, run: { id: written.id, file: written.file, path: written.path }, first_run: first?.at ?? null, learning, note, first_month: month ? { in_first_month: month.in_first_month === true, agent_submit_blocked: month.agent_submit_blocked === true, agent_send_blocked: month.agent_send_blocked === true } : null }
}

/** Read one saved report by run id (plain text), or null. */
export function readRunReport(root, runId) {
  if (typeof runId !== 'string' || !/^run-[0-9]{8}-[0-9]{6}$/.test(runId)) return null
  const file = join(paths(root).root, ...REPORT_DIR.split('/'), `${runId}.md`)
  try { return existsSync(file) ? { id: runId, file, text: readFileSync(file, 'utf8') } : null } catch { return null }
}


/** Recent saved run reports, newest first, with a plain summary and the full text. Never reads secrets. */
export function listRunReports(root, { limit = 8 } = {}) {
  const dir = join(paths(root).root, ...REPORT_DIR.split('/'))
  if (!existsSync(dir)) return []
  let names = []
  try { names = readdirSync(dir).filter((name) => /^run-[0-9]{8}-[0-9]{6}\.md$/.test(name)) } catch { return [] }
  names.sort().reverse()
  const n = Number.isInteger(limit) && limit > 0 ? Math.min(limit, 50) : 8
  const out = []
  for (const name of names.slice(0, n)) {
    const file = join(dir, name)
    try {
      const text = readFileSync(file, 'utf8')
      const at = statSync(file).mtime.toISOString().replace(/\.\d{3}Z$/, 'Z')
      const id = name.slice(0, -3)
      const first = text.split('\n')[0].replace(/^#\s*/, '').trim()
      const brief = /^Brief:\s*(.+)$/m.exec(text)?.[1]?.trim() ?? ''
      const result = /^- Result:\s*(.+?)\.?$/m.exec(text)?.[1]?.trim() ?? ''
      const tokens = /^- Tokens:\s*(\d+) of (\d+)/m.exec(text)
      const newRoles = /Watch inbox today:\s*(\d+) new role/m.exec(text)
      const approvals = /^- (\d+) approval/m.exec(text)
      out.push({ id, at, title: first || id, brief, result, counts: { tokens: tokens ? Number(tokens[1]) : null, token_cap: tokens ? Number(tokens[2]) : null, new_roles: newRoles ? Number(newRoles[1]) : null, pending_approvals: approvals ? Number(approvals[1]) : null }, text })
    } catch { /* a broken report is skipped */ }
  }
  return out
}

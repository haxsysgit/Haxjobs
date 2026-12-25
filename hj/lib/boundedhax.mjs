// Plan 042 S8/S9: a bounded Hax run. It builds a fixed brief from the shared state, calls an injected runner (the real
// one boots a headless Hax session), checks the run against the token, time and spending caps, then hands the result to
// the plain-report writer (runProactive) for the report, learning, first run and shared note. It never sends or submits.
import { readUserSettings } from './user-settings.mjs'
import { runBudget, runProactive, DEFAULT_BRIEF } from './proactiverun.mjs'
import { usageSummary } from './learning.mjs'
import { readRecord, readTeamInbox } from './teamrecord.mjs'
import { readRecipes } from './watchrecipes.mjs'
import { readWatchInbox } from './watchinbox.mjs'
import { readApprovals } from './approvals.mjs'
import { listAgents } from './agents.mjs'

export const BOUNDED_RUN_SCHEMA = 'hax.boundedRun/1'
const dayOf = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d)
const clean = (v) => (typeof v === 'string' ? v.trim() : '')

/** A fixed, plain brief for one bounded run. It carries state counts only; never secrets or page text. */
export function buildBoundedBrief(root, { now = new Date(), brief = DEFAULT_BRIEF, budget = null } = {}) {
  const at = now instanceof Date ? now : new Date(now)
  const b = budget ?? runBudget(root)
  const agents = (() => { try { return listAgents(root, { state: 'active' }) } catch { return [] } })()
  const record = (() => { try { return readRecord(root, { limit: 5 }) } catch { return [] } })()
  const inbox = (() => { try { return readTeamInbox(root, { agent: 'hax', now: at }) } catch { return { count: 0, wakes: [] } } })()
  const recipes = (() => { try { return readRecipes(root) } catch { return [] } })()
  const inboxToday = (() => { try { return readWatchInbox(root, { day: dayOf(at) }) } catch { return null } })()
  const approvals = (() => { try { return readApprovals(root, { now: at }) } catch { return { pending: [] } } })()
  const roles = Array.isArray(inboxToday?.roles) ? inboxToday.roles : []
  const fresh = roles.filter((r) => !/^already in the timeline/.test(String(r.note ?? '')))
  const pending = Array.isArray(approvals.pending) ? approvals.pending.length : 0
  const lines = [
    clean(brief) || DEFAULT_BRIEF,
    '',
    'Run limits:',
    `- Tokens: ${b.token_budget}. Time: ${b.time_budget_min} minutes. Helpers: ${b.helpers ? 'allowed by the person' : 'off'}.`,
    `- Spending ceiling: ${b.spending?.enabled === false ? 'off' : `${b.spending.daily_tokens} tokens a day, ${b.spending.monthly_tokens} a month`}.`,
    '',
    'What is known now:',
    `- Active agents: ${agents.length ? agents.map((a) => `${a.name} (${a.id})`).join(', ') : 'none; Hax alone'}.`,
    `- Unread wake-ups for Hax: ${inbox.count ?? 0}.`,
    `- Pending owner approvals: ${pending}.`,
    `- Saved watch recipes: ${recipes.length}. Watch inbox today: ${fresh.length} new role${fresh.length === 1 ? '' : 's'}.`,
    ...record.slice(-3).map((e) => `- Shared record ${e.kind} by ${e.by}: ${String(e.text ?? '').slice(0, 140)}`),
    '',
    'Do this run:',
    '- Read the shared record, saved recipes and today\'s watch inbox.',
    '- Check new roles and mail, prepare any owner decisions, and update watch notes only within the limits and the person\'s rules.',
    '- Leave a short plain note on the shared record. Never submit, send or sign in without the person\'s rules and approvals.',
    '- Stop at any CAPTCHA or security check and tell the person where you stopped.',
  ]
  return lines.join('\n') + '\n'
}

/** Sum token use from runner events or a usage object. Supports snake_case and camelCase. */
export function usageOf(result = {}) {
  const num = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : 0)
  let input = num(result?.usage?.input_tokens ?? result?.usage?.inputTokens ?? result?.input_tokens ?? result?.inputTokens)
  let output = num(result?.usage?.output_tokens ?? result?.usage?.outputTokens ?? result?.output_tokens ?? result?.outputTokens)
  if (!input && !output && Array.isArray(result?.events)) {
    for (const e of result.events) {
      const u = e?.usage ?? (e?.phase === 'step_end' ? e?.usage : null)
      if (!u || typeof u !== 'object') continue
      input += num(u.input_tokens ?? u.inputTokens ?? u.prompt_tokens ?? u.promptTokens)
      output += num(u.output_tokens ?? u.outputTokens ?? u.completion_tokens ?? u.completionTokens)
    }
  }
  return { input_tokens: input, output_tokens: output, tokens: input + output }
}

/**
 * Run one bounded Hax session. `runner` is required for a real run and returns { events?, usage?, code?, error?, ms? };
 * tests inject a fake. `dryRun` or a missing runner returns the fixed brief and limits without spending anything.
 * The pre-check stops before any model call when today's or this month's spending ceiling is already reached.
 */
export async function runBoundedHax(root, {
  now = new Date(),
  brief = DEFAULT_BRIEF,
  runner = null,
  dryRun = false,
  tokenBudget = null,
  timeBudgetMin = null,
  model = 'deepseek-flash',
} = {}) {
  const at = now instanceof Date ? now : new Date(now)
  const base = runBudget(root)
  const budget = {
    ...base,
    ...(Number.isInteger(tokenBudget) && tokenBudget > 0 ? { token_budget: tokenBudget } : {}),
    ...(Number.isFinite(timeBudgetMin) && timeBudgetMin > 0 ? { time_budget_min: timeBudgetMin } : {}),
  }
  const text = buildBoundedBrief(root, { now: at, brief, budget })
  const ref = { schema: BOUNDED_RUN_SCHEMA, at: at.toISOString().replace(/\.\d{3}Z$/, 'Z'), brief: text, budget }
  if (dryRun || typeof runner !== 'function') return { ...ref, ok: true, dry_run: true, ran: false, note: typeof runner === 'function' ? 'Dry run; nothing was spent.' : 'No runner was given, so no model was started.' }

  // Spending pre-check: if today or this month is already at or over the ceiling, do not start a model call.
  let overCeiling = false
  if (budget.spending && budget.spending.enabled !== false) {
    try {
      const day = dayOf(at)
      const d = usageSummary(root, { from: day, to: day }).totals.total_tokens || 0
      const m = usageSummary(root, { from: `${day.slice(0, 8)}01`, to: day }).totals.total_tokens || 0
      overCeiling = d >= budget.spending.daily_tokens || m >= budget.spending.monthly_tokens
    } catch { overCeiling = false }
  }
  if (overCeiling) return { ...ref, ok: false, ran: false, status: 'spending_ceiling', stopped: 'spending_ceiling', note: 'The spending ceiling is already reached; no model call was started.' }

  const started = Date.now()
  let result
  try {
    result = await runner({ brief: text, cwd: root, model, tokenBudget: budget.token_budget, timeBudgetMin: budget.time_budget_min, timeoutMs: budget.time_budget_min * 60_000, env: { HAXJOBS_WORKSPACE: root, HJ_ROOT: root } })
  } catch (error) {
    const message = String(error?.message ?? error).slice(0, 300)
    return { ...ref, ok: false, ran: true, status: 'error', stopped: 'error', error: message, note: 'The run could not start or stopped with an error.' }
  }
  const ms = Number.isFinite(Number(result?.ms)) ? Math.max(0, Number(result.ms)) : Math.max(0, Date.now() - started)
  const u = usageOf(result)
  const overTokens = u.tokens > budget.token_budget
  const overTime = ms > budget.time_budget_min * 60_000
  const failed = result?.error || (typeof result?.code === 'number' && result.code !== 0)
  const status = overTokens || overTime ? 'budget_stop' : failed ? 'error' : 'ok'
  // A real run (even one that fails after steps) is reported and recorded; no first run is started for a failed start.
  const written = runProactive(root, { now: at, brief: text, inputTokens: u.input_tokens, outputTokens: u.output_tokens, ms, outcome: status === 'ok' ? 'ok' : 'budget_stop', budget })
  return { ...ref, ok: status === 'ok', ran: true, status, usage: { input_tokens: u.input_tokens, output_tokens: u.output_tokens, tokens: u.tokens, ms }, over_tokens: overTokens, over_time: overTime, runner_code: typeof result?.code === 'number' ? result.code : null, error: failed ? String(result?.error ?? `runner exited with code ${result?.code}`).slice(0, 240) : null, run: written.run, report: { counts: written.report?.counts ?? null, status: written.status, text: written.report?.text ?? null } }
}

// hj-tasks: what a Hax task is, read from its session log (Plan 017b S4).
//
// A task is one Hax chat. Its steps are Hax's own to-do list (`todo_write`, logged as `todo/write` with the whole list);
// the actions under a step are the tool calls made while that step was in progress. Nothing is written anywhere: this is
// a session projection (`dsh-session-projection`), a pure fold over the committed events whose `wire.view` the window
// reads with `useProjection('haxjobs.task')`. DSH's rule: "the session log is the only source of truth".
//
// Events read (shapes checked in a real Hax session, 2026-11-24): `session/title`, the first `user/message`,
// `todo/write`, `tool/call`, `tool/result`, `tool/ptc-dispatch-start` and `tool/ptc-dispatch` (Hax works through
// `run_code`, whose reads, commands and hj calls are dispatched one by one), `turn/start`, `turn/end`. Any other event
// returns the state unchanged, so the view is not sent again.
export const name = 'hj-tasks'
export const inject = ['sessionProjections']
export const KEY = 'haxjobs.task'

const MAX_ACTIONS = 40
const TARGET_LEN = 80

/** The projection's schema: the registry only calls `parse`, so a plain check does (no zod import from a file plugin). */
export const schema = {
  parse(value) {
    if (!value || typeof value !== 'object' || !Array.isArray(value.steps) || !value.before || !Array.isArray(value.before.actions)) {
      throw new Error('haxjobs.task: not a task state')
    }
    return value
  },
}

export function init(_header, _inherited) {
  return { v: 1, title: '', prompt: '', item: null, startedAt: null, running: false, ended: null, turn: 0, steps: [], before: { actions: [], more: 0 } }
}

const APP_ID = /\b(\d{4}-\d{2}-\d{2}-[a-z0-9]+(?:-[a-z0-9]+)+)\b/
const CONTACT = /\bcontact ([a-z0-9][a-z0-9-]*) \(/

/** The item a task is about, from its first message: an app_id, or a contact named the way Ask Hax names one. */
export function itemOf(text) {
  const t = String(text ?? '')
  const a = t.match(APP_ID)
  if (a) return a[1]
  const c = t.match(CONTACT)
  return c ? `contact:${c[1]}` : null
}

// Tool name (without an MCP prefix) to the verb shown under a step.
const VERBS = [
  [/^(read|read_file|fs_read|view|cat)$/, 'read'],
  [/^(bash|shell|pwsh|run|exec|command)$/, 'run'],
  [/^(grep|glob|search|fs_search|find|list|ls)$/, 'search'],
  [/^(write|edit|write_file|edit_file|apply_patch|multi_edit)$/, 'edit'],
  [/^(hj_)?model_(get|find|usable)$/, 'model'],
  [/^(hj_)?lint$/, 'lint'],
  [/^(hj_)?timeline_\w+$/, 'timeline'],
  [/^(web_search|web_fetch|fetch|search_web|websearch|webfetch)$/, 'research'],
  [/^(subagent|agent|spawn_agent|task|delegate)\w*$/, 'agent'],
  [/^(ask_user|ask|question)$/, 'ask'],
]
const HIDDEN = new Set(['run_code', 'todo_write', 'update_plan', 'wrap_up'])
const TARGET_KEYS = ['file_path', 'path', 'command', 'pattern', 'query', 'url', 'app_id', 'question', 'prompt', 'theme', 'files', 'id', 'text']

function bareName(toolName) {
  const n = String(toolName ?? '').toLowerCase()
  const parts = n.split(/__|\.|:/).filter(Boolean)
  return parts.at(-1) ?? n
}

function parseArgs(args) {
  if (args && typeof args === 'object') return args
  if (typeof args === 'string') { try { return JSON.parse(args) } catch { return {} } }
  return {}
}

/** One action row, or null for a tool that is not shown (run_code is a container; the plan and wrap-up tools are the list and close themselves). */
export function actionOf(toolName, args, id) {
  const bare = bareName(toolName)
  if (HIDDEN.has(bare)) return null
  const a = parseArgs(args)
  const verb = VERBS.find(([re]) => re.test(bare))?.[1] ?? bare
  let target = ''
  for (const k of TARGET_KEYS) {
    const v = a[k]
    if (typeof v === 'string' && v.trim()) { target = v.trim(); break }
    if (Array.isArray(v) && v.length && typeof v[0] === 'string') { target = v.join(', '); break }
  }
  target = target.replace(/\s+/g, ' ')
  if (target.length > TARGET_LEN) target = `${target.slice(0, TARGET_LEN)}…`
  const out = { id, verb, target }
  if (verb === 'model' && typeof a.path === 'string' && /^[a-z-]+\/[\w-]/.test(a.path)) out.source = a.path
  return out
}

/** Where a new action goes: the step in progress, else the last finished one, else before any list (-1). */
function slot(steps) {
  const i = steps.findIndex((s) => s.status === 'in_progress')
  if (i >= 0) return i
  for (let j = steps.length - 1; j >= 0; j--) if (steps[j].status === 'completed') return j
  return -1
}

function pushAction(state, action) {
  const at = slot(state.steps)
  const add = (bucket) => {
    const actions = [...bucket.actions, action]
    const over = actions.length - MAX_ACTIONS
    return over > 0 ? { ...bucket, actions: actions.slice(over), more: (bucket.more ?? 0) + over } : { ...bucket, actions }
  }
  if (at < 0) return { ...state, before: add(state.before) }
  const steps = state.steps.slice()
  steps[at] = add(steps[at])
  return { ...state, steps }
}

function markFailed(state, id) {
  const hit = (bucket) => bucket.actions.some((a) => a.id === id)
  const mark = (bucket) => ({ ...bucket, actions: bucket.actions.map((a) => (a.id === id ? { ...a, failed: true } : a)) })
  if (hit(state.before)) return { ...state, before: mark(state.before) }
  const i = state.steps.findIndex(hit)
  if (i < 0) return state
  const steps = state.steps.slice()
  steps[i] = mark(steps[i])
  return { ...state, steps }
}

function textOf(content) {
  if (typeof content === 'string') return content
  return (Array.isArray(content) ? content : []).filter((c) => c?.type === 'text').map((c) => c.text).join('\n')
}

/** The fold: pure and synchronous, and the same state back for an event that does not concern a task. */
export function fold(state, event) {
  const d = event?.data ?? {}
  switch (event?.type) {
    case 'session/title': {
      const title = String(d.title ?? '').trim()
      return title && title !== state.title ? { ...state, title } : state
    }
    case 'user/message': {
      if (state.prompt) return state
      const text = textOf(d.content).trim()
      if (!text) return state
      return { ...state, prompt: text.slice(0, 200), item: itemOf(text), startedAt: event.time ?? null }
    }
    case 'todo/write': {
      const todos = Array.isArray(d.todos) ? d.todos : []
      const old = new Map(state.steps.map((s) => [s.text, s]))
      const steps = todos.map((t) => {
        const text = String(t.content ?? '').trim()
        const prev = old.get(text)
        return { text, status: t.status, actions: prev?.actions ?? [], more: prev?.more ?? 0 }
      })
      return { ...state, steps }
    }
    case 'tool/call': {
      const action = actionOf(d.name, d.arguments, d.callId)
      return action ? pushAction(state, action) : state
    }
    case 'tool/ptc-dispatch-start': {
      const action = actionOf(d.name, d.arguments, d.subCallId)
      return action ? pushAction(state, action) : state
    }
    case 'tool/result': {
      const m = d.message ?? {}
      return m.isError ? markFailed(state, m.toolCallId) : state
    }
    case 'tool/ptc-dispatch':
      return d.isError ? markFailed(state, d.subCallId) : state
    case 'haxjobs/browser-action': {
      // Plan 038 S1: site_fill drives the browser through its local bridge, so these lightweight events carry each
      // real browser step into Under the desk (the browser pane reads the bridge action log separately).
      const action = actionOf(d.name, d.arguments, d.id)
      if (!action) return state
      const next = pushAction(state, action)
      return d.isError ? markFailed(next, d.id) : next
    }
    case 'turn/start': {
      const turn = Number(d.turn)
      // turnAt lets the Team page say how long the work in hand has been going, not how old the chat is.
      const next = Number.isFinite(turn) && turn !== state.turn ? { ...state, turn, turnAt: event.time ?? null } : state
      return next.running && next.ended === null ? next : { ...next, running: true, ended: null }
    }
    case 'turn/end':
      return { ...state, running: false, ended: { reason: d.reason?.kind ?? 'unknown' } }
    default:
      return state
  }
}

/** The client view is the state itself: the same reference when nothing changed. */
export const view = (state) => state

// ---- Plan 017j S4: the receipt under a turn, what Hax changed in the search ----
//
// Per turn, the hj writes that succeeded, in order. A write is one of WRITES, called directly (`tool/call`, settled by
// `tool/result`) or from run_code (`tool/ptc-dispatch-start`, settled by `tool/ptc-dispatch`). A rehearsal
// (`dry_run: true`) changes nothing and is not a write. The client words each line; the projection keeps the tool's bare
// name and the few arguments that name what changed. Bookkeeping (`handoff`, `log_entry`) is not a search change and is
// left out of "Changed in your search"; it still shows in Under the desk.
export const RECEIPT_KEY = 'haxjobs.receipt'
export const WRITES = new Set(['timeline_add', 'posting_save', 'bank_add', 'bank_set', 'bank_seen', 'model_set', 'model_add', 'model_from_page', 'cv_edit',
  'pack', 'fill_record', 'rule_draft', 'rule_agree', 'rule_end', 'rule_undo', 'jobs_close', 'jobs_reopen', 'jobs_join', 'hold_set', 'hold_lift', 'save_role', 'unsave_role', 'contact_add', 'contact_stage', 'mail_decide',
  'mail_apply', 'mail_label_create', 'mail_file', 'mail_draft', 'mail_compose', 'mail_notify', 'site_set', 'review_record', 'op_run',
  'foryou_tell', 'pack_commit', 'lead_add', 'case_build', 'case_audit', 'case_critic',
  // Plan 047: what the What changed list under a turn also shows.
  'draft_commit', 'assess_commit', 'assess_override', 'pack_cv', 'pack_tailor', 'pack_reword', 'stale_settle',
  'profile_add', 'profile_cut', 'agency', 'way_plan', 'contact_research', 'contact_reach', 'model_history',
  'model_rename', 'model_merge', 'modelling_set', 'modelling_agree', 'onboard_positioning'])
// 017k: an op_run for a task writes nothing itself (Hax does the work after it), so it is not a write.
export const TASK_OPS = new Set(['prepare_interview', 'prepare_role', 'check_role', 'change_fact', 'onboard_read', 'onboard_first', 'onboard_linkedin', 'onboard_pack', 'walk_application', 'lead_ready', 'job_get_ready', 'job_apply', 'way_start', 'way_change', 'way_ask', 'person_ask'])
const RECEIPT_ARGS = ['app_id', 'place', 'text', 'event', 'kind', 'path', 'key', 'id', 'contact_id', 'name', 'host', 'title', 'reason', 'until', 'site', 'question', 'surface', 'channel', 'why', 'to', 'into', 'action', 'company', 'first', 'role']
const RECEIPT_TURNS = 60
const ARG_LEN = 120

export const receiptSchema = {
  parse(value) {
    if (!value || typeof value !== 'object' || typeof value.turns !== 'object' || typeof value.pending !== 'object') throw new Error('haxjobs.receipt: not a receipt state')
    return value
  },
}

export function receiptInit() { return { v: 1, turn: 0, pending: {}, turns: {} } }

/** The hj write a tool call is, as { tool, args }, or null for anything else. */
export function writeOf(toolName, args) {
  const n = String(toolName ?? '').toLowerCase()
  if (!n.startsWith('mcp__hj__') && !n.startsWith('hj__') && !n.startsWith('hj.')) return null
  const bare = bareName(n)
  if (!WRITES.has(bare)) return null
  const a = parseArgs(args)
  if (a.dry_run === true || a.dryRun === true) return null
  if (bare === 'op_run' && TASK_OPS.has(a.name)) return null
  if (bare === 'case_audit' && !a.verdict) return null
  if (bare === 'case_critic' && a.advance === undefined) return null
  // Plan 047: the agency tool also reads; only these change anything.
  if (bare === 'agency' && !['add', 'call', 'register', 'reminders'].includes(a.action)) return null
  const kept = {}
  for (const k of RECEIPT_ARGS) {
    const v = a[k]
    if (typeof v === 'string' && v.trim()) kept[k] = v.trim().slice(0, ARG_LEN)
    else if (typeof v === 'number' || typeof v === 'boolean') kept[k] = v
  }
  // Plan 047: saving roles takes a list of ids; each one gets its own row.
  if (Array.isArray(a.ids)) kept.ids = a.ids.filter((x) => typeof x === 'string' && x.trim()).slice(0, 8).map((x) => x.trim().slice(0, ARG_LEN))
  if (a.set && typeof a.set === 'object' && !Array.isArray(a.set)) kept.fields = Object.keys(a.set).slice(0, 6)
  return { tool: bare, args: kept }
}

function settle(state, id, failed) {
  const p = state.pending[id]
  if (!p) return state
  const pending = { ...state.pending }
  delete pending[id]
  if (failed) return { ...state, pending }
  const key = String(p.turn)
  const turns = { ...state.turns, [key]: [...(state.turns[key] ?? []), { tool: p.tool, args: p.args }] }
  const keys = Object.keys(turns).map(Number).sort((a, b) => a - b)
  for (const old of keys.slice(0, Math.max(0, keys.length - RECEIPT_TURNS))) delete turns[String(old)]
  return { ...state, pending, turns }
}

/** The receipt fold: pure, and the same state back for an event that changes no receipt. */
export function receiptFold(state, event) {
  const d = event?.data ?? {}
  switch (event?.type) {
    case 'turn/start': {
      const turn = Number(d.turn)
      return Number.isFinite(turn) && turn !== state.turn ? { ...state, turn } : state
    }
    case 'tool/call':
    case 'tool/ptc-dispatch-start': {
      const w = writeOf(d.name, d.arguments)
      const id = event.type === 'tool/call' ? d.callId : d.subCallId
      if (!w || !id) return state
      return { ...state, pending: { ...state.pending, [id]: { ...w, turn: state.turn } } }
    }
    case 'tool/result': {
      const m = d.message ?? {}
      return settle(state, m.toolCallId, Boolean(m.isError))
    }
    case 'tool/ptc-dispatch':
      return settle(state, d.subCallId, Boolean(d.isError))
    default:
      return state
  }
}

/** What the browser gets: the settled writes by turn; pending calls stay on the host. */
const VIEWS = new WeakMap()
export function receiptView(state) {
  let v = VIEWS.get(state.turns)
  if (!v) { v = { v: 1, turns: state.turns }; VIEWS.set(state.turns, v) }
  return v
}
export const receiptViewSchema = { parse(value) { if (!value || typeof value.turns !== 'object') throw new Error('haxjobs.receipt: not a receipt view'); return value } }

export async function apply(ctx) {
  try {
    await ctx.sessionProjections.register({
      key: KEY,
      stateSchema: schema,
      stateVersion: 1,
      init,
      apply: fold,
      // Plan 032 H1: the task projection rides each session summary so At work can label a row without opening it.
      wire: { viewSchema: schema, view, summary: true },
    })
    await ctx.sessionProjections.register({
      key: RECEIPT_KEY,
      stateSchema: receiptSchema,
      stateVersion: 2,
      init: receiptInit,
      apply: receiptFold,
      wire: { viewSchema: receiptViewSchema, view: receiptView, summary: false },
    })
  } catch (error) {
    // Cordis marks a failed apply without printing why (dsh-client-plugin skill, rule 4).
    console.error('hj-tasks: apply failed', error)
    throw error
  }
}

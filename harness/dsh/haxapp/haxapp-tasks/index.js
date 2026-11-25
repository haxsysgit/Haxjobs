// haxapp-tasks: what a Hax task is, read from its session log (Plan 017b S4).
//
// A task is one Hax chat. Its steps are Hax's own to-do list (`todo_write`, logged as `todo/write` with the whole list);
// the actions under a step are the tool calls made while that step was in progress. Nothing is written anywhere: this is
// a session projection (`dsh-session-projection`), a pure fold over the committed events whose `wire.view` the window
// reads with `useProjection('haxapp.task')`. DSH's rule: "the session log is the only source of truth".
//
// Events read (shapes checked in a real Hax session, 2026-11-24): `session/title`, the first `user/message`,
// `todo/write`, `tool/call`, `tool/result`, `tool/ptc-dispatch-start` and `tool/ptc-dispatch` (Hax works through
// `run_code`, whose reads, commands and hj calls are dispatched one by one), `turn/start`, `turn/end`. Any other event
// returns the state unchanged, so the view is not sent again.
export const name = 'haxapp-tasks'
export const inject = ['sessionProjections']
export const KEY = 'haxapp.task'

const MAX_ACTIONS = 40
const TARGET_LEN = 80

/** The projection's schema: the registry only calls `parse`, so a plain check does (no zod import from a file plugin). */
export const schema = {
  parse(value) {
    if (!value || typeof value !== 'object' || !Array.isArray(value.steps) || !value.before || !Array.isArray(value.before.actions)) {
      throw new Error('haxapp.task: not a task state')
    }
    return value
  },
}

export function init(_header, _inherited) {
  return { v: 1, title: '', prompt: '', item: null, startedAt: null, running: false, ended: null, steps: [], before: { actions: [], more: 0 } }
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
const HIDDEN = new Set(['run_code', 'todo_write'])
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

/** One action row, or null for a tool that is not shown (run_code is a container; todo_write is the list itself). */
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
    case 'turn/start':
      return state.running && state.ended === null ? state : { ...state, running: true, ended: null }
    case 'turn/end':
      return { ...state, running: false, ended: { reason: d.reason?.kind ?? 'unknown' } }
    default:
      return state
  }
}

/** The client view is the state itself: the same reference when nothing changed. */
export const view = (state) => state

export async function apply(ctx) {
  try {
    await ctx.sessionProjections.register({
      key: KEY,
      stateSchema: schema,
      stateVersion: 1,
      init,
      apply: fold,
      wire: { viewSchema: schema, view, summary: false },
    })
  } catch (error) {
    // Cordis marks a failed apply without printing why (dsh-client-plugin skill, rule 4).
    console.error('haxapp-tasks: apply failed', error)
    throw error
  }
}

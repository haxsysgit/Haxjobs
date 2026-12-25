// Plan 033 turn plan: Hax's plan for the turn (whole list, scope, advance, done/start) and its close
// (recap, one question with one or two options). Pure helpers shared by the tools (which validate the
// call and append the matching `todo/write`) and the `haxjobs.plan` projection (which folds the same
// built-in `tool/call` / `tool/ptc-dispatch-start` / `todo/write` events, so nothing custom is written
// to the session log and a restored session can always be replayed).

export const SCOPE_VALUES = ['first_task', 'continuation', 'new_task']
export const STATUS_VALUES = ['pending', 'in_progress', 'completed']
export const CLOSE_RECAP_MAX = 600
export const CLOSE_LABEL_MAX = 80
export const CLOSE_REPLY_MAX = 400

const PLAN_KEYS = new Set(['items', 'scope', 'intro', 'advance', 'done', 'start'])
const CLOSE_KEYS = new Set(['recap', 'question', 'options', 'done'])
export const INTRO_MAX = 160
/** How many earlier turns keep their list, so an older turn still opens to its own steps. */
export const PAST_MAX = 12

const isObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v)
const text = (v) => typeof v === 'string' ? v.trim() : ''
const clamp = (s, n) => s.length > n ? s.slice(0, n) : s

/** The bare tool name: the part after any mcp/server prefix, lowercased. */
export function bareName(name) {
  const n = String(name ?? '').toLowerCase()
  const parts = n.split(/__|\.|:/).filter(Boolean)
  return parts.at(-1) ?? n
}

export function parseArgs(raw) {
  if (isObject(raw)) return raw
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw)
      return isObject(parsed) ? parsed : {}
    } catch { return {} }
  }
  return {}
}

export function initPlan() {
  return {
    v: 1,
    turn: 0,
    running: false,
    startedAt: null,
    steps: [],
    scope: null,
    intro: null,
    planTurn: null,
    planAt: null,
    close: null,
    past: [],
    // What Hax is doing this moment, in its own words: the description it gives each step's code. Null before the first.
    now: null,
  }
}

export function countsOf(steps = []) {
  const count = (status) => steps.filter((s) => s.status === status).length
  return { pending: count('pending'), inProgress: count('in_progress'), completed: count('completed'), total: steps.length }
}

export function currentStep(steps = []) {
  return steps.find((s) => s.status === 'in_progress') ?? null
}

/** Validate and normalise a full list of short steps for `todo/write` and the plan. */
export function normalizeSteps(raw) {
  if (!Array.isArray(raw)) throw new Error('items must be an array of steps')
  if (!raw.length) throw new Error('items must hold at least one step')
  if (raw.length > 20) throw new Error('items must hold at most 20 steps')
  const seen = new Set()
  const steps = []
  for (const [i, item] of raw.entries()) {
    if (!isObject(item)) throw new Error(`items[${i}] must be an object with content and status`)
    const extra = Object.keys(item).filter((k) => k !== 'content' && k !== 'status')
    if (extra.length) throw new Error(`items[${i}] has unknown field ${extra[0]}`)
    const content = text(item.content)
    if (!content) throw new Error(`items[${i}].content must be a short non-empty step`)
    if (content.length > 160) throw new Error(`items[${i}].content must be 160 characters or fewer`)
    if (seen.has(content)) throw new Error(`items[${i}].content duplicates an earlier step`)
    seen.add(content)
    if (!STATUS_VALUES.includes(item.status)) throw new Error(`items[${i}].status must be pending, in_progress or completed`)
    steps.push({ content, status: item.status })
  }
  const active = steps.filter((s) => s.status === 'in_progress').length
  if (active > 1) throw new Error('at most one step may be in_progress')
  // A fresh list with pending steps starts on its first pending step, so the list never looks stalled.
  if (!active) {
    const first = steps.findIndex((s) => s.status === 'pending')
    if (first >= 0) steps[first] = { ...steps[first], status: 'in_progress' }
  }
  return steps
}

function setPlan(state, steps, extra = {}) {
  return { ...state, steps, planTurn: state.turn || 0, planAt: extra.at ?? state.planAt ?? null, close: null, ...extra }
}

function indexOfStep(value, total, field) {
  if (!Number.isInteger(value) || value < 1 || value > total) throw new Error(`${field} must be a step number from 1 to ${total}`)
  return value - 1
}

/**
 * Apply one `update_plan` call to the current plan state. Supports:
 * - `{ items, scope, intro? }`: the whole list (scope required, first_task | continuation | new_task) and one sentence
 *   saying what Hax is about to do, shown above it
 * - `{ advance: true }`: complete the current step and start the next pending one
 * - `{ done: [n...], start?: m }`: complete steps by number and optionally start a step
 * Throws with a person-readable message for a malformed call; the tool reports it to Hax.
 */
export function applyPlanCall(state, rawArgs, { at = null } = {}) {
  const args = parseArgs(rawArgs)
  const base = state ?? initPlan()
  for (const key of Object.keys(args)) if (!PLAN_KEYS.has(key)) throw new Error(`update_plan does not take ${key}`)
  const hasItems = args.items !== undefined
  const hasAdvance = args.advance !== undefined
  const hasDone = args.done !== undefined
  const hasStart = args.start !== undefined

  if (hasAdvance && args.advance !== true) throw new Error('advance must be true when given')
  if (hasItems && (hasAdvance || hasDone || hasStart)) throw new Error('send either the whole list (items with scope) or advance, or done/start, not both')
  if (hasAdvance && (hasDone || hasStart)) throw new Error('send either advance or done/start, not both')

  if (args.intro !== undefined && !hasItems) throw new Error('intro goes with the whole list (items and scope)')
  if (hasItems) {
    const scope = text(args.scope)
    if (!SCOPE_VALUES.includes(scope)) throw new Error('scope is required with the whole list: first_task, continuation or new_task')
    const steps = normalizeSteps(args.items)
    if (args.intro !== undefined && typeof args.intro !== 'string') throw new Error('intro must be one short sentence')
    const intro = text(args.intro)
    if (intro.length > INTRO_MAX) throw new Error(`intro must be ${INTRO_MAX} characters or fewer`)
    // A list sent again without an intro keeps the one it had.
    return setPlan(base, steps, { scope, at, intro: intro || (base.steps?.length ? base.intro ?? null : null) })
  }

  if (!base.steps?.length) throw new Error('send the whole plan with update_plan (items and scope) before advancing or marking steps done')

  if (hasAdvance) {
    const steps = base.steps.map((s) => ({ ...s }))
    const active = steps.findIndex((s) => s.status === 'in_progress')
    if (active >= 0) steps[active].status = 'completed'
    const next = steps.findIndex((s) => s.status === 'pending')
    if (next >= 0) steps[next].status = 'in_progress'
    else if (active < 0 && !steps.some((s) => s.status === 'in_progress')) {
      // Nothing in progress and nothing pending: the list is already complete; leave it as it is.
      return { ...base, steps, planTurn: base.turn || 0, planAt: at ?? base.planAt ?? null }
    }
    return { ...base, steps, planTurn: base.turn || 0, planAt: at ?? base.planAt ?? null }
  }

  if (hasDone || hasStart) {
    const steps = base.steps.map((s) => ({ ...s }))
    const done = hasDone ? args.done : []
    if (!Array.isArray(done)) throw new Error('done must be an array of step numbers')
    const doneIdx = new Set()
    for (const n of done) doneIdx.add(indexOfStep(n, steps.length, 'done'))
    if (hasStart && !doneIdx.size && done.length === 0 && !Number.isInteger(args.start)) throw new Error('start must be a step number')
    for (const i of doneIdx) steps[i].status = 'completed'
    let startIdx = null
    if (hasStart) {
      startIdx = indexOfStep(args.start, steps.length, 'start')
      if (doneIdx.has(startIdx)) throw new Error('start cannot also be in done')
      if (steps[startIdx].status === 'completed') throw new Error('start must be a step that is not already completed')
    }
    if (startIdx === null) {
      // Keep the current step if it is still active; otherwise start the next pending step.
      const current = steps.findIndex((s) => s.status === 'in_progress')
      if (current >= 0 && doneIdx.has(current)) {
        const next = steps.findIndex((s) => s.status === 'pending')
        if (next >= 0) startIdx = next
      } else if (current < 0) {
        const next = steps.findIndex((s) => s.status === 'pending')
        if (next >= 0) startIdx = next
      }
    }
    if (startIdx !== null) {
      for (let i = 0; i < steps.length; i++) {
        if (i === startIdx) steps[i].status = 'in_progress'
        else if (steps[i].status === 'in_progress') steps[i].status = 'pending'
      }
    }
    for (const i of doneIdx) steps[i].status = 'completed'
    if (steps.filter((s) => s.status === 'in_progress').length > 1) throw new Error('at most one step may be in_progress')
    return { ...base, steps, planTurn: base.turn || 0, planAt: at ?? base.planAt ?? null }
  }

  throw new Error('update_plan needs items and scope, or advance: true, or done/start')
}

/** Validate a wrap_up call: recap, optional question with one or two options (label + reply). */
export function normalizeClose(rawArgs) {
  const args = parseArgs(rawArgs)
  for (const key of Object.keys(args)) if (!CLOSE_KEYS.has(key)) throw new Error(`wrap_up does not take ${key}`)
  const recap = text(args.recap)
  if (!recap) throw new Error('recap is required: two or three sentences on what is now true and what is not done or checked')
  if (recap.length > CLOSE_RECAP_MAX) throw new Error(`recap must be ${CLOSE_RECAP_MAX} characters or fewer`)
  const question = text(args.question)
  const rawOptions = args.options
  if (rawOptions !== undefined && !Array.isArray(rawOptions)) throw new Error('options must be an array of one or two { label, reply } buttons')
  const options = (rawOptions ?? []).map((option, i) => {
    if (!isObject(option)) throw new Error(`options[${i}] must be an object with label and reply`)
    const extra = Object.keys(option).filter((k) => k !== 'label' && k !== 'reply')
    if (extra.length) throw new Error(`options[${i}] has unknown field ${extra[0]}`)
    const label = text(option.label)
    const reply = text(option.reply)
    if (!label) throw new Error(`options[${i}].label must be a short non-empty button label`)
    if (!reply) throw new Error(`options[${i}].reply must be the message the button sends`)
    if (label.length > CLOSE_LABEL_MAX) throw new Error(`options[${i}].label must be ${CLOSE_LABEL_MAX} characters or fewer`)
    if (reply.length > CLOSE_REPLY_MAX) throw new Error(`options[${i}].reply must be ${CLOSE_REPLY_MAX} characters or fewer`)
    return { label: clamp(label, CLOSE_LABEL_MAX), reply: clamp(reply, CLOSE_REPLY_MAX) }
  })
  if (options.length > 2) throw new Error('options must hold one or two buttons')
  if (question && !options.length) throw new Error('a question waits on the person, so give one or two options that answer it')
  if (options.length && !question) throw new Error('options need a question: one short question and one or two buttons to answer it')
  return { recap, question: question || null, options }
}

/** The steps a close leaves unticked. */
export const openSteps = (steps = []) => steps.filter((s) => s.status !== 'completed')

/**
 * Apply one `wrap_up` call. Only the step in progress and the steps named in `done` are ticked (Plan 047; owner, 22
 * December: "make it more accurate"): a step nobody ticked stays open, so the list never claims work that was not done.
 */
export function applyWrapCall(state, rawArgs, { at = null } = {}) {
  const base = state ?? initPlan()
  const parsed = normalizeClose(rawArgs)
  const list = base.steps ?? []
  const named = parseArgs(rawArgs).done ?? []
  if (!Array.isArray(named)) throw new Error('done must be an array of step numbers')
  const ticked = new Set(named.map((n) => indexOfStep(n, list.length, 'done')))
  return {
    ...base,
    steps: list.map((s, i) => (s.status === 'in_progress' || ticked.has(i) ? { ...s, status: 'completed' } : s)),
    close: { ...parsed, at: at ?? base.close?.at ?? null, turn: base.turn || 0 },
  }
}

function foldTodoWrite(state, todos, at = null) {
  if (!Array.isArray(todos)) return state
  const old = new Map((state.steps ?? []).map((s) => [s.content, s]))
  const steps = todos.map((t) => {
    const content = text(t?.content)
    const prev = old.get(content)
    if (!content) return null
    return { content, status: STATUS_VALUES.includes(t?.status) ? t.status : (prev?.status ?? 'pending') }
  }).filter(Boolean)
  return { ...state, steps, planTurn: state.planTurn ?? (state.turn || 0), planAt: state.planAt ?? at }
}

/** Fold one session event into the plan state. Built-in events only; nothing custom is written. */
export function foldPlan(rawState, event) {
  const state = rawState ?? initPlan()
  const d = event?.data ?? {}
  switch (event?.type) {
    case 'turn/start': {
      const turn = Number(d.turn)
      return {
        ...state,
        turn: Number.isFinite(turn) ? turn : state.turn,
        running: true,
        startedAt: event.time ?? null,
        steps: [],
        scope: null,
        intro: null,
        planTurn: null,
        planAt: null,
        close: null,
        now: null,
        past: state.steps?.length && state.turn
          ? [...(state.past ?? []).filter((p) => p.turn !== state.turn), { turn: state.turn, intro: state.intro ?? null, steps: state.steps }].slice(-PAST_MAX)
          : state.past ?? [],
      }
    }
    case 'turn/end': {
      if (!state.running) return state
      return { ...state, running: false, now: null }
    }
    case 'todo/write': {
      const next = foldTodoWrite(state, d.todos, event.time ?? null)
      return next === state ? state : next
    }
    case 'tool/result':
      // The step is over but Hax is still working out what it found, so its words stay, marked with when it ended.
      return state.now && !state.now.ended ? { ...state, now: { ...state.now, ended: event.time ?? null } } : state
    case 'tool/call':
    case 'tool/ptc-dispatch-start': {
      const name = bareName(d.name)
      const args = parseArgs(d.arguments)
      if (name === 'run_code' && event.type === 'tool/call') {
        const said = clamp(text(args.description).replace(/\s+/g, ' '), 160)
        return said ? { ...state, now: { text: said, at: event.time ?? null } } : state
      }
      if (name === 'update_plan') {
        try { return applyPlanCall(state, args, { at: event.time ?? null }) } catch { return state }
      }
      if (name === 'wrap_up') {
        try { return applyWrapCall(state, args, { at: event.time ?? null }) } catch { return state }
      }
      if (name === 'todo_write') return foldTodoWrite(state, args.todos, event.time ?? null)
      return state
    }
    default:
      return state
  }
}

/**
 * How often Hax speaks while it works (Settings, Chat). Owner, 24 December: an update now and then, not every step and not
 * silence behind the list. `steps` and `ms` are how long it may go without a word before it is reminded; `ask` is what the
 * plan tool tells it each time the list moves, so a chat already open follows a change at once.
 */
export const UPDATES = Object.freeze({
  few: Object.freeze({ steps: 12, ms: 240000, ask: 'The person has asked to hear from you on the way only when it matters: a deadline, a role that has closed, a change of course.' }),
  normal: Object.freeze({ steps: 4, ms: 45000, ask: 'With your next call, tell the person in one short sentence what that means for their search, or what you are weighing now. About the jobs, the people or their record, never about how you read them (a page, a form, a file, a tool).' }),
  many: Object.freeze({ steps: 1, ms: 15000, ask: 'The person has asked to follow you step by step: with every call, say in one short sentence what the last one showed about their search and what you are checking next. Never how you read it (a page, a form, a file, a tool).' }),
})
export const updatesOf = (value) => UPDATES[Object.hasOwn(UPDATES, value) ? value : 'normal']
export const NUDGE_KIND = 'hj-context'
const NUDGE_START = '<system-reminder>\nThe person has heard nothing from you for a while'
export const NUDGE = `${NUDGE_START}, only the list. With your next call, say one short sentence: what you have just found about their search, or what you are doing now and why. Say it about the jobs, the people or their record, never about a page, a form, a lookup, an id, a file or a tool. If you are ready to answer, answer instead. Do not mention this reminder.\n</system-reminder>`

/**
 * How long Hax has gone without a word in this turn: calls made, and when it last spoke (or was reminded, or opened the
 * list with a sentence). Null when nobody is waiting: no person in the turn, or it is already closing.
 */
export function quietFor(events = []) {
  let steps = 0
  for (let i = events.length - 1; i >= 0; i--) {
    const e = events[i], at = Number(e?.time) || null
    const name = e?.type === 'tool/call' || e?.type === 'tool/ptc-dispatch-start' ? bareName(e.data?.name) : ''
    if (name === 'wrap_up') return null
    // A question on their screen is a word from Hax, and the wait after it is theirs, not Hax's silence.
    if (name === 'ask_user_question') return { steps, at: null }
    if (name === 'update_plan' && text(parseArgs(e.data?.arguments).intro)) return { steps, at }
    if (e?.type === 'tool/call') steps += 1
    else if (e?.type === 'assistant/message' && (e.data?.message?.content ?? []).some((b) => b?.type === 'text' && b.text?.trim())) return { steps, at }
    else if (e?.type === 'user/message') {
      if (e.data?.source?.kind === 'user') return { steps, at }
      if ((e.data?.content ?? []).some((b) => String(b?.text ?? '').startsWith(NUDGE_START))) return { steps, at }
    }
  }
  return null
}

/** Whether it is time to remind Hax, at the pace the person chose. */
export function tooQuiet(events, updates, now = Date.now()) {
  const quiet = quietFor(events), pace = updatesOf(updates)
  if (!quiet || quiet.steps < 1) return false
  return quiet.steps >= pace.steps || Boolean(quiet.at && now - quiet.at >= pace.ms)
}

export const STALE_STEPS = 4
const STALE_START = '<system-reminder>\nThe list the person is watching still says you are on'
export const staleWords = (step) => `${STALE_START} "${step}". If that is finished, move the list in the same message as your next call: \`update_plan\` with \`{ "advance": true }\`, or \`{ "done": [numbers], "start": number }\` when more than one is finished. If you are still on it, carry on. Do not mention this reminder.\n</system-reminder>`

/** How many steps Hax has taken in this turn since it last moved its list (or was reminded to). Null with no list. */
export function staleSteps(events = []) {
  let steps = 0
  for (let i = events.length - 1; i >= 0; i--) {
    const e = events[i]
    const name = e?.type === 'tool/call' || e?.type === 'tool/ptc-dispatch-start' ? bareName(e.data?.name) : ''
    if (name === 'update_plan') return steps
    if (name === 'wrap_up' || e?.type === 'turn/start') return null
    if (e?.type === 'tool/call') steps += 1
    else if (e?.type === 'user/message' && (e.data?.content ?? []).some((b) => String(b?.text ?? '').startsWith(STALE_START))) return steps
  }
  return null
}

/** The projection's schema: the registry only calls `parse`, so a plain check is enough. */
export const schema = {
  parse(value) {
    if (!value || typeof value !== 'object' || !Array.isArray(value.steps)) {
      throw new Error('haxjobs.plan: not a turn plan state')
    }
    return value
  },
}

export const view = (state) => state

/** The most a person is asked at once. Seven on one card read as a form, not a conversation. */
export const ASK_MAX = 3
/** Why a card of questions goes back to Hax, or null when it may be shown. */
export function tooManyQuestions(name, rawArgs) {
  if (bareName(name) !== 'ask_user_question') return null
  const n = parseArgs(rawArgs)?.questions?.length ?? 0
  if (!(n > ASK_MAX)) return null
  return `The person was not asked: ${n} questions at once is too many. Ask the one that matters most now, three at the very most, and drop any you can answer yourself. Ask the rest later, once these answers show you still need them.`
}

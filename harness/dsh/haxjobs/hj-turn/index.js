// hj-turn: Hax's plan for a turn and the close under its reply (Plan 033).
//
// Two tools and their projection; screen.mjs is the second, smaller one. `update_plan` records the whole plan first (with what the request is to the session:
// first_task, continuation or new_task), moves it with `advance`, or marks steps done and starts another by number.
// `wrap_up` ends a work turn: it ticks the list off and records a short recap, plus one question with one or two
// buttons when something waits on the person. The tools append the matching built-in `todo/write` event, so the
// session log holds only built-in events and a restored session always replays; nothing custom is written.
//
// The `haxjobs.plan` projection folds those built-in tool calls and `todo/write` events for the window. It is a
// pure fold over the log; the app reads it with useProjection('haxjobs.plan') and draws the list folded under Hax's
// latest reply, with the close box beneath it.
import { randomUUID } from 'node:crypto'
import {
  applyPlanCall,
  applyWrapCall,
  bareName,
  countsOf,
  currentStep,
  foldPlan,
  initPlan,
  openSteps,
  tooManyQuestions,
  tooQuiet,
  updatesOf,
  NUDGE,
  NUDGE_KIND,
  STALE_STEPS,
  staleSteps,
  staleWords,
  schema,
  view,
} from './plan.mjs'
import { readUserSettings } from '@haxsys/hj/lib/user-settings.mjs'
import { SCREEN_KEY, foldScreen, initScreen, screenSchema, screenView } from './screen.mjs'

export const name = 'hj-turn'
export const inject = ['tools', 'sessionProjections']
export const KEY = 'haxjobs.plan'

export { initPlan, foldPlan, schema, view, bareName }
export const init = initPlan
export const fold = foldPlan

/** The session events of the agent behind a tool call, read the same way hj-data reads a session. */
async function sessionEventsOf(session) {
  if (!session || typeof session !== 'object') return []
  try {
    if (typeof session.readEvents === 'function') return await session.readEvents()
    const view = typeof session.readonlyView === 'function' ? session.readonlyView() : null
    if (view && typeof view.readEvents === 'function') return await view.readEvents()
    if (typeof session.snapshotEvents === 'function') return session.snapshotEvents()
  } catch { /* a tool call must not fail because the log could not be replayed */ }
  return []
}

async function planOf(exec) {
  const events = await sessionEventsOf(exec?.agent?.session)
  // DSH logs the tool call (or the PTC dispatch start) before running the tool. The current call is therefore
  // already in the log; folding it here as well would apply an `advance` twice or a `done` twice. Leave it to the
  // projection to fold once it is complete; the tool computes its next state from the calls before this one.
  const callId = exec?.callId === undefined || exec?.callId === null ? null : String(exec.callId)
  const before = callId === null ? events : events.filter((event) => {
    if (event?.type === 'tool/call') return String(event.data?.callId ?? '') !== callId
    if (event?.type === 'tool/ptc-dispatch-start') return String(event.data?.subCallId ?? '') !== callId
    return true
  })
  return before.reduce((state, event) => foldPlan(state, event), initPlan())
}

function countsLine(steps) {
  const c = countsOf(steps)
  return `${c.completed} of ${c.total} done${c.inProgress ? `, 1 in progress` : ''}${c.pending ? `, ${c.pending} pending` : ''}`
}

/** How often the person wants to hear from Hax, read fresh each time so a change in Settings works at once. */
export function updatesFrom(root) {
  try { return root ? readUserSettings(root).chat.updates : 'normal' } catch { return 'normal' }
}

export function updatePlanTool({ updates = () => 'normal' } = {}) {
  return {
    name: 'update_plan',
    description: [
      'Record the turn\'s plan, which the app shows under your reply, and move it as you work.',
      '`items` is the whole plan: short imperative steps with status `pending`, `in_progress` or `completed`, exactly one',
      '`in_progress` and at most 20 steps. Send the whole list with `scope`: `first_task` when nothing has been finished in',
      'this chat yet, `continuation` for more work here, `new_task` for unrelated work. `intro` is one short sentence shown',
      'above the list.',
      'To move the list, call `{ advance: true }` to complete the current step and start the next, or',
      '`{ done: [step numbers], start?: step number }` to mark steps out of order (numbers are 1-based as shown).',
      'Sending `items` again replaces the whole list.',
      'This only records the plan; do the work with the real tools and close the turn with `wrap_up`.',
    ].join(' '),
    parameters: {
      type: 'object',
      properties: {
        items: {
          type: 'array',
          description: 'The complete plan, in order: short imperative steps with status pending, in_progress or completed.',
          items: {
            type: 'object',
            properties: {
              content: { type: 'string', description: 'A short imperative step, about seven words.' },
              status: { type: 'string', enum: ['pending', 'in_progress', 'completed'], description: 'Step state.' },
            },
            required: ['content', 'status'],
            additionalProperties: false,
          },
        },
        scope: {
          type: 'string',
          enum: ['first_task', 'continuation', 'new_task'],
          description: 'What this request is to the session; required with items.',
        },
        intro: { type: 'string', description: 'With items: one short sentence, in the person\'s words, saying what you are about to do. Shown above the list.' },
        advance: { type: 'boolean', description: 'True: complete the current in_progress step and start the next pending one.' },
        done: {
          type: 'array',
          items: { type: 'integer' },
          description: '1-based step numbers to mark completed (for steps finished out of order).',
        },
        start: { type: 'integer', description: '1-based step number to mark in_progress with done.' },
      },
      additionalProperties: false,
    },
    output: {
      // DSH's tool schema checker accepts only single type strings, not type unions; the free object shape is enough
      // for the result Hax reads, and the render function is the contract it sees.
      schema: { type: 'object', additionalProperties: true },
      render: (_args, value) => [{ type: 'text', text: `Plan updated: ${value.steps?.length ? countsLine(value.steps) : 'no steps'}${value.current ? `. Now: ${value.current}.` : '.'}${value.say ? ` ${value.say}` : ' Carry on.'}` }],
    },
    async execute(rawArgs, exec) {
      if (!rawArgs || typeof rawArgs !== 'object') throw new Error('update_plan needs an object argument')
      const before = await planOf(exec)
      const next = applyPlanCall(before, rawArgs)
      const session = exec?.agent?.session
      if (!session || typeof session.append !== 'function') throw new Error('update_plan requires an owning agent session')
      await session.append('todo/write', { todos: next.steps })
      return {
        ok: true,
        scope: next.scope,
        steps: next.steps,
        counts: countsOf(next.steps),
        current: currentStep(next.steps)?.content ?? null,
        say: watched(exec) ? updatesOf(updates()).ask : null,
      }
    },
    presentCall: (args) => ({ card: 'generic', title: 'Update the plan', kind: 'other', rawInput: args }),
  }
}

export function wrapUpTool() {
  return {
    name: 'wrap_up',
    description: [
      'Close a work turn: tick the step in progress, mark any other finished steps in `done` (1-based numbers), and save',
      '`recap` (required), two or three sentences on what is now true and what is not done or not checked.',
      'The recap is kept for your next session and the person never sees it; the app lists what changed from the records',
      'itself. A step left unticked is shown to the person as not done. It never asks the person anything.',
    ].join(' '),
    parameters: {
      type: 'object',
      properties: {
        done: { type: 'array', items: { type: 'integer' }, description: '1-based numbers of finished steps not ticked yet; the step in progress is ticked for you.' },
        recap: { type: 'string', description: 'Two or three sentences on what is now true and what is not done or not checked.' },
      },
      required: ['recap'],
      additionalProperties: false,
    },
    output: {
      schema: { type: 'object', additionalProperties: true },
      render: (_args, value) => [{
        type: 'text',
        text: `Turn closed. Recap: ${value.recap}${value.open?.length ? ` Shown as not done: ${value.open.join('; ')}.` : ''}`,
      }],
    },
    async execute(rawArgs, exec) {
      if (!rawArgs || typeof rawArgs !== 'object') throw new Error('wrap_up needs an object argument')
      const before = await planOf(exec)
      const { question: _question, options: _options, ...closeArgs } = rawArgs
      const next = applyWrapCall(before, closeArgs)
      const session = exec?.agent?.session
      if (!session || typeof session.append !== 'function') throw new Error('wrap_up requires an owning agent session')
      if (next.steps.length) await session.append('todo/write', { todos: next.steps })
      return {
        ok: true,
        recap: next.close?.recap,
        steps: next.steps,
        open: openSteps(next.steps).map((s) => s.content),
      }
    },
    presentCall: (args) => ({ card: 'generic', title: 'Close the turn', kind: 'other', rawInput: args }),
  }
}

const idOf = (exec) => String(exec?.agent?.session?.header?.id ?? exec?.agent?.session?.id ?? exec?.agent?.id ?? '')
/** Someone is reading: the person's own chat, or an agent's. Background runs (`haxjobs-*`) have nobody watching. */
const watched = (exec) => /^(?:session|agent)-/.test(idOf(exec))

/**
 * Plan 047 (owner, 22 and 24 December): the instructions ask Hax for a short update now and then, and the model often
 * forgets, or leaves the list behind. After each step the app checks both, at the pace the person chose, and reminds it.
 */
export async function nudgeIfQuiet(exec, { updates = 'normal', now = Date.now() } = {}) {
  const agent = exec?.agent
  if (exec?.parent || typeof agent?.inject !== 'function' || !watched(exec)) return false
  const events = await sessionEventsOf(agent.session)
  const words = []
  // A list that says "0 of 5 done" three minutes in tells the person nothing.
  if ((staleSteps(events) ?? 0) >= STALE_STEPS) {
    const step = currentStep(events.reduce(foldPlan, initPlan()).steps)
    if (step) words.push(staleWords(step.content))
  }
  if (tooQuiet(events, updates, now)) words.push(NUDGE)
  if (!words.length) return false
  agent.inject({ role: 'user', id: randomUUID(), content: words.map((text) => ({ type: 'text', text })), source: { kind: NUDGE_KIND } })
  return true
}

export async function apply(ctx, config = {}) {
  const updates = () => updatesFrom(config?.root || process.env.HAXJOBS_WORKSPACE)
  try {
    await ctx.sessionProjections.register({
      key: KEY,
      stateSchema: schema,
      stateVersion: 3,
      init: () => initPlan(),
      apply: foldPlan,
      // Summary false: the plan rides the session's live projection to the open chat; summaries stay small.
      wire: { viewSchema: schema, view, summary: false },
    })
    await ctx.sessionProjections.register({
      key: SCREEN_KEY, stateSchema: screenSchema, stateVersion: 1, init: initScreen, apply: foldScreen,
      wire: { viewSchema: screenSchema, view: screenView, summary: false },
    })
    ctx.effect(() => ctx.tools.register(updatePlanTool({ updates })))
    ctx.effect(() => ctx.tools.register(wrapUpTool()))
    ctx.on?.('tools/pre-execute', async (exec, next) => {
      const reason = tooManyQuestions(exec.name, exec.arguments)
      return reason ? { kind: 'deny', reason } : next()
    })
    ctx.on?.('tools/result', (exec) => { nudgeIfQuiet(exec, { updates: updates() }).catch((error) => console.warn('hj-turn: could not remind Hax to write', error)) })
  } catch (error) {
    console.error('hj-turn: apply failed', error)
    throw error
  }
}

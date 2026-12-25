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
import { readUserSettings } from '../../../../hj/lib/user-settings.mjs'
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
      'Show the person what you are doing in this turn, as a short task list pinned under your reply (folded in the app).',
      'Call it in the same message as your first real tool call, with the WHOLE plan: `items` (short imperative steps of',
      'about seven words, first `in_progress` and the rest `pending`) and `scope` (`first_task` when nothing has been',
      'finished in this chat yet, `continuation` for more work here, `new_task` for unrelated work), plus `intro`: one',
      'short sentence telling the person what you are about to do.',
      'Keep exactly one step in progress. When a step finishes, either send the whole list again with the new statuses,',
      'or call `{ advance: true }` to complete the current step and start the next. To finish steps out of order use',
      '`{ done: [step numbers], start?: step number }` (numbers are 1-based as shown).',
      'If the plan changes, send the whole list again. Do not use todo_write for this list and do not write the plan as',
      'a numbered list in your reply. Trivial one-call questions need no plan.',
      'This only records the plan; perform the work with the real tools, then close the turn with `wrap_up`.',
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
      'Close a work turn. Call it BEFORE your final message on any turn that did real work (more than one tool call, edits,',
      'a form, a sweep, a check, an application step). It ticks the step in progress and, when something waits on the person, puts your question on their message box.',
      'Any other step you finished but have not ticked goes in `done` by number; a step left unticked is shown to the person',
      'as not done, so never tick what you did not do.',
      '`recap` in two or three sentences (about forty words) saying what is now true and what is not done or not checked;',
      'when something waits on the person, one short `question` and one or two `options` (`label` for the button and',
      '`reply`, the message the button sends; the FIRST option is your recommendation).',
      'When a card in your message asks it (a strategy, improve or choice block), the card has the buttons: send no question here.',
      'If nothing waits on the person, send the recap only: no question and no options. The person never sees the recap (the app',
      'lists what changed from the records itself), so anything they need goes in your message. The question stands alone on',
      'their message box, so it must make sense without your reply above it. After wrap_up, do not call more tools:',
      'write your final message and stop. On a middle turn, or when there is nothing to close, do not call it; never put',
      'a plan or a recap in prose instead of the tools, and never claim a change you did not make.',
    ].join(' '),
    parameters: {
      type: 'object',
      properties: {
        done: { type: 'array', items: { type: 'integer' }, description: '1-based numbers of finished steps not ticked yet; the step in progress is ticked for you.' },
        recap: { type: 'string', description: 'Two or three sentences on what is now true and what is not done or not checked.' },
        question: { type: 'string', description: 'One short question when something waits on the person and no card in your message asks it.' },
        options: {
          type: 'array',
          description: 'One or two buttons answering the question; the first is the recommendation.',
          items: {
            type: 'object',
            properties: {
              label: { type: 'string', description: 'Button text, short and in the person\'s words.' },
              reply: { type: 'string', description: 'The message sent back to Hax when the button is pressed.' },
            },
            required: ['label', 'reply'],
            additionalProperties: false,
          },
        },
      },
      required: ['recap'],
      additionalProperties: false,
    },
    output: {
      schema: { type: 'object', additionalProperties: true },
      render: (_args, value) => [{
        type: 'text',
        text: `Turn closed${value.question ? `, waiting on the person: ${value.question}` : ''}. Recap: ${value.recap}${value.open?.length ? ` Shown as not done: ${value.open.join('; ')}. If you did finish one, tick it now with update_plan { done: [number] }, then write your message.` : ''}`,
      }],
    },
    async execute(rawArgs, exec) {
      if (!rawArgs || typeof rawArgs !== 'object') throw new Error('wrap_up needs an object argument')
      const before = await planOf(exec)
      const next = applyWrapCall(before, rawArgs)
      const session = exec?.agent?.session
      if (!session || typeof session.append !== 'function') throw new Error('wrap_up requires an owning agent session')
      if (next.steps.length) await session.append('todo/write', { todos: next.steps })
      return {
        ok: true,
        recap: next.close?.recap,
        question: next.close?.question ?? null,
        options: next.close?.options ?? [],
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

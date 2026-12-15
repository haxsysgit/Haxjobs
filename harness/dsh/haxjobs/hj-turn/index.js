// hj-turn: Hax's plan for a turn and the close under its reply (Plan 033).
//
// Two tools, one projection. `update_plan` records the whole plan first (with what the request is to the session:
// first_task, continuation or new_task), moves it with `advance`, or marks steps done and starts another by number.
// `wrap_up` ends a work turn: it ticks the list off and records a short recap, plus one question with one or two
// buttons when something waits on the person. The tools append the matching built-in `todo/write` event, so the
// session log holds only built-in events and a restored session always replays; nothing custom is written.
//
// The `haxjobs.plan` projection folds those built-in tool calls and `todo/write` events for the window. It is a
// pure fold over the log; the app reads it with useProjection('haxjobs.plan') and draws the list folded under Hax's
// latest reply, with the close box beneath it.
import {
  applyPlanCall,
  applyWrapCall,
  bareName,
  countsOf,
  currentStep,
  foldPlan,
  initPlan,
  schema,
  view,
} from './plan.mjs'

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

export function updatePlanTool() {
  return {
    name: 'update_plan',
    description: [
      'Show the person what you are doing in this turn, as a short task list pinned under your reply (folded in the app).',
      'Call it in the same message as your first real tool call, with the WHOLE plan: `items` (short imperative steps of',
      'about seven words, first `in_progress` and the rest `pending`) and `scope` (`first_task` when nothing has been',
      'finished in this chat yet, `continuation` for more work here, `new_task` for unrelated work).',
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
      schema: {
        type: 'object',
        additionalProperties: true,
        properties: {
          ok: { type: 'boolean' },
          steps: { type: 'array' },
          scope: { type: ['string', 'null'] },
          counts: { type: 'object' },
          current: { type: ['string', 'null'] },
        },
      },
      render: (_args, value) => [{ type: 'text', text: `Plan updated: ${value.steps?.length ? countsLine(value.steps) : 'no steps'}${value.current ? `. Now: ${value.current}.` : '.'}` }],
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
      'a form, a sweep, a check, an application step). It ticks the plan off and puts a close under your reply:',
      '`recap` in two or three sentences (about forty words) saying what is now true and what is not done or not checked;',
      'when something waits on the person, one short `question` and one or two `options` (`label` for the button and',
      '`reply`, the message the button sends; the FIRST option is your recommendation).',
      'If nothing waits on the person, send the recap only: no question and no options; the recap becomes the status line.',
      'The person sees the close under your reply and can press a button to answer. After wrap_up, do not call more tools:',
      'write your final message and stop. On a middle turn, or when there is nothing to close, do not call it; never put',
      'a plan or a recap in prose instead of the tools, and never claim a change you did not make.',
    ].join(' '),
    parameters: {
      type: 'object',
      properties: {
        recap: { type: 'string', description: 'Two or three sentences on what is now true and what is not done or not checked.' },
        question: { type: 'string', description: 'One short question when something waits on the person.' },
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
      schema: {
        type: 'object',
        additionalProperties: true,
        properties: {
          ok: { type: 'boolean' },
          recap: { type: 'string' },
          question: { type: ['string', 'null'] },
          options: { type: 'array' },
          steps: { type: 'array' },
        },
      },
      render: (_args, value) => [{
        type: 'text',
        text: `Turn closed${value.question ? `, waiting on the person: ${value.question}` : ''}. Recap: ${value.recap}`,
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
      }
    },
    presentCall: (args) => ({ card: 'generic', title: 'Close the turn', kind: 'other', rawInput: args }),
  }
}

export async function apply(ctx) {
  try {
    await ctx.sessionProjections.register({
      key: KEY,
      stateSchema: schema,
      stateVersion: 1,
      init: () => initPlan(),
      apply: foldPlan,
      // Summary false: the plan rides the session's live projection to the open chat; summaries stay small.
      wire: { viewSchema: schema, view, summary: false },
    })
    ctx.effect(() => ctx.tools.register(updatePlanTool()))
    ctx.effect(() => ctx.tools.register(wrapUpTool()))
  } catch (error) {
    console.error('hj-turn: apply failed', error)
    throw error
  }
}

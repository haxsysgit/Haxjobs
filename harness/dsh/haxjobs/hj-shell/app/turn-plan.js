// Plan 033: pure helpers for Hax's turn plan and close. The projection `haxjobs.plan` gives
// { turn, running, steps: [{ content, status }], scope, planTurn, planAt, close: { recap, question, options, at, turn } }.
// The DSH conversation seats (TurnPlan.jsx) and their tests read these; no UI state lives here.

export const STEP_STATUS = new Set(['pending', 'in_progress', 'completed'])
export const STEP_WORD = { completed: 'Done', in_progress: 'In progress', pending: 'Not started' }

/** The plan projection's steps, kept only when they carry words the person can read. */
export function planSteps(plan) {
  if (!plan || !Array.isArray(plan.steps)) return []
  return plan.steps
    .map((step) => (step && typeof step.content === 'string' ? step : null))
    .filter(Boolean)
    .map((step) => ({ content: step.content.trim(), status: STEP_STATUS.has(step.status) ? step.status : 'pending' }))
    .filter((step) => step.content)
}

/** The step in progress, else the first step not done, else null. */
export function currentPlanStep(steps) {
  const list = Array.isArray(steps) ? steps : []
  return list.find((step) => step.status === 'in_progress') ?? list.find((step) => step.status !== 'completed') ?? null
}

/** How many plan steps are done. */
export function planDone(steps) {
  return (Array.isArray(steps) ? steps : []).filter((step) => step.status === 'completed').length
}

/** The turn number the plan projection belongs to; 0 when there is no plan yet. */
export function planTurnOf(plan) {
  const n = Number(plan?.turn ?? 0)
  return Number.isFinite(n) && n > 0 ? n : 0
}

/** The turn-tail seat draws the plan and close only under the turn the projection belongs to (the latest reply). */
export function planForTurn(plan, turn) {
  const n = Number(turn?.turn ?? turn ?? 0)
  const steps = planSteps(plan)
  const close = plan?.close && typeof plan.close === 'object' ? plan.close : null
  if (!n || planTurnOf(plan) !== n) return { steps: [], close: null }
  return { steps, close }
}

/** A stable key for one close, so a sent button stays sent when the same close comes back from a projection read. */
export function closeKeyOf(close) {
  return `${close?.turn ?? ''}:${close?.at ?? ''}:${close?.recap ?? ''}:${close?.question ?? ''}:${(close?.options ?? []).map((option) => option?.label ?? '').join('|')}`
}

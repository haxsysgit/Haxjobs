// Plan 033: Hax's turn plan and close, drawn in DSH's own conversation seats instead of HjHax.
// - PlanTail: `conversation.chat.turnTail` list entry; under the latest reply only, containing the folded-by-default
//   plan dropdown and the close box (recap + question + one or two buttons) or the quiet recap line.
// - WorkingStep: `conversation.input.dock` list entry; while Hax runs, one line naming the plan step in progress.
// Both read the session projection `haxjobs.plan`. Close buttons set the chat draft and submit through DSH's own
// inputActions, the same path as typing in the composer.
import React, { useState } from 'react'
import { Icon } from './v3/icons.jsx'
import { schemeOf } from './look.js'
import { planForTurn, planSteps, planDone, currentPlanStep, closeKeyOf, STEP_WORD } from './turn-plan.js'
import { useHistoryReadOnly } from './history-context.js'
import CSS_PLAN from './plan.css'

/** The plan dropdown: folded by default, the count and current step in the summary, the steps inside. */
function PlanList({ steps }) {
  if (!steps.length) return null
  const done = planDone(steps)
  const allDone = done === steps.length
  const current = currentPlanStep(steps)
  const now = allDone ? 'All steps done' : current?.content ?? ''
  return (
    <details className="v3-plan">
      <summary>
        <span className="v3-plan-title">Plan</span>
        <span className="v3-plan-sep" aria-hidden="true">{' · '}</span>
        <span className="v3-plan-count">{done} of {steps.length} done</span>
        {now ? (
          <>
            <span className="v3-plan-sep" aria-hidden="true">{' · '}</span>
            <span className={`v3-plan-now${allDone ? ' is-done' : ''}`}>{now}</span>
          </>
        ) : null}
        <Icon name="chev" size={14} className="v3-plan-chev" />
      </summary>
      <ol className="v3-plan-list">
        {steps.map((step, i) => (
          <li
            key={`${i}-${step.content}`}
            className={`v3-plan-item is-${step.status}${step.status === 'in_progress' ? ' is-current' : ''}`}
            aria-current={step.status === 'in_progress' ? 'step' : undefined}
          >
            <span className="v3-plan-mark" aria-hidden="true">
              {step.status === 'completed' ? <Icon name="check" size={13} /> : step.status === 'in_progress' ? <span className="v3-spin" /> : <span className="v3-plan-dot" />}
            </span>
            <span className="v3-plan-n" aria-hidden="true">{i + 1}</span>
            <span className="v3-plan-text">{step.content}</span>
            <span className="v3-sr">{STEP_WORD[step.status] ?? STEP_WORD.pending}</span>
          </li>
        ))}
      </ol>
    </details>
  )
}

/** The close under the plan: the question and its buttons when something waits, else the quiet recap status line. */
function CloseBox({ close, send, readOnly = false }) {
  const key = closeKeyOf(close)
  const [sent, setSent] = useState(null)
  const [note, setNote] = useState(null)
  const recap = String(close?.recap ?? '').trim()
  const question = String(close?.question ?? '').trim()
  const options = (Array.isArray(close?.options) ? close.options : [])
    .filter((option) => option && (String(option.label ?? '').trim() || String(option.reply ?? '').trim()))
    .slice(0, 2)
  if (!options.length) {
    if (!recap) return null
    return (
      <p className="v3-status-line" role="status">
        <Icon name="check" size={13} />
        <span>{recap}</span>
      </p>
    )
  }
  const isSent = sent != null && sent.key === key
  const pick = (option) => {
    if (isSent) return
    const reply = String(option.reply ?? option.label ?? '').trim()
    if (!reply) return
    setNote(null)
    if (send(reply)) setSent({ key, label: String(option.label ?? option.reply ?? '').trim() })
    else setNote('The message could not be sent. Try again when you can.')
  }
  return (
    <div className="v3-close" role="group" aria-label="What Hax asks">
      {recap ? <p className="v3-close-recap">{recap}</p> : null}
      {question ? <p className="v3-close-q">{question}</p> : null}
      <div className="v3-close-acts">
        {options.map((option, i) => (
          <button key={`${i}-${option.label ?? ''}`} type="button" className={`btn small ${i === 0 ? 'primary' : 'ghost'}`} disabled={isSent || readOnly} onClick={readOnly ? undefined : () => pick(option)}>
            {String(option.label ?? option.reply ?? '').trim()}
          </button>
        ))}
      </div>
      {isSent ? (
        <p className="v3-close-sent" role="status">
          <Icon name="check" size={13} />
          <span>Sent: {sent.label}</span>
        </p>
      ) : null}
      {note ? <p className="v3-close-note" role="alert">{note}</p> : null}
    </div>
  )
}

/**
 * `conversation.chat.turnTail` entry. The projection holds the latest turn's plan and close; older turn tails get
 * nothing, so the plan and close sit only under Hax's latest reply.
 */
export function PlanTail({ turn, useProjection, inputActions, useTheme }) {
  const plan = typeof useProjection === 'function' ? useProjection('haxjobs.plan') : undefined
  const readOnly = useHistoryReadOnly()
  // schemeOf calls the useTheme hook: call it before any early return so the hook order stays stable when a plan
  // appears or disappears (React error 310 otherwise).
  const theme = schemeOf(useTheme)
  const { steps, close } = planForTurn(plan, turn)
  if (!steps.length && !close) return null
  const send = (text) => {
    const clean = String(text ?? '').trim()
    if (!clean) return false
    if (!inputActions || typeof inputActions.setDraft !== 'function' || typeof inputActions.submit !== 'function') return false
    try {
      inputActions.setDraft(clean)
      inputActions.submit()
      return true
    } catch (error) {
      console.warn('haxjobs: could not send the close reply', error)
      return false
    }
  }
  return (
    <div className="hj3 hj-plan-seat" data-theme={theme}>
      <style>{CSS_PLAN}</style>
      <div className="v3-turn-tail">
        <PlanList steps={steps} />
        {close ? <CloseBox close={close} send={send} readOnly={readOnly} /> : null}
      </div>
    </div>
  )
}

/** `conversation.input.dock` entry: the current plan step while Hax runs, so the live row still names it. */
export function WorkingStep({ useProjection, useSession, useTheme }) {
  const plan = typeof useProjection === 'function' ? useProjection('haxjobs.plan') : undefined
  const running = typeof useSession === 'function' ? useSession((s) => s?.running) : undefined
  const theme = schemeOf(useTheme)
  const active = running === true || plan?.running === true
  const current = currentPlanStep(planSteps(plan))
  if (!active || !current) return null
  return (
    <div className="hj3 hj-working-seat" data-theme={theme}>
      <style>{CSS_PLAN}</style>
      <div className="v3-working" role="status" aria-live="polite">
        <span className="v3-spin" aria-hidden="true" />
        <span>{`Hax is working on ${current.content}`}</span>
      </div>
    </div>
  )
}

export default PlanTail

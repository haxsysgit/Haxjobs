// Plan 047 (owner, 24 December: "the subsequent messages show above it and it's below ... till the todo is done", and "the
// app needs to wrap those up so the users will see the actual final answer"). A turn reads top to bottom:
//   who is speaking, and once it is over how long it took   (WorkAreaNode, DSH's turn-process seat)
//   what Hax says as it goes                                 (turn-fold.js)
//   the plan and the moving line, always at the foot         (PlanCard here, drawn by LiveLine.jsx)
// As Hax turns to its answer everything on the way folds behind the top line, unless the person chose otherwise.
import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { pageStyle } from './page-style.js'
import { Icon } from './v3/icons.jsx'
import { Bot } from './Bot.jsx'
import { chatSettings, useV3 } from './v3/store.js'
import { staysOpen } from './chat-view.js'
import { agentOfSession, calledName } from './agent-chats.js'
import { planForTurn, planTurnOf, STEP_WORD } from './turn-plan.js'
import { readPlan, subscribePlan, workAreaView } from './plan-store.js'
import { useHistoryPlan, useHistoryReadOnly } from './history-context.js'
import { applyFold } from './turn-fold.js'
import CSS_WORK from './work-area.css'
import CSS_SPIN from './hax-spin.css'

// One copy in the page head: the spinning Hax is a picture, and a <style> per turn would repeat it.
const ensureStyle = () => pageStyle('hj-work-css', CSS_WORK + CSS_SPIN)

function Steps({ steps, closed }) {
  if (!steps.length) return null
  return (
    <ol className="hj-work-steps">
      {steps.map((step, i) => {
        const done = step.status === 'completed'
        const now = !closed && step.status === 'in_progress'
        const word = done ? STEP_WORD.completed : closed ? 'Not done' : STEP_WORD[step.status] ?? STEP_WORD.pending
        return (
          <li key={`${i}-${step.content}`} className={done ? 'is-completed' : now ? 'is-in_progress' : 'is-pending'} aria-current={now ? 'step' : undefined}>
            {now ? <span className="hj-spin" aria-hidden="true" /> : <span className="hj-work-dot" aria-hidden="true">{done ? <Icon name="check" size={11} /> : null}</span>}
            <span className="hj-work-text">{step.content}</span>
            {closed && !done ? <span className="hj-work-left">Not done</span> : <span className="hj-sr">{word}</span>}
          </li>
        )
      })}
    </ol>
  )
}

/** Milliseconds since the turn began, once a second while it runs. */
export function useElapsed(startedAt, running) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!running) return undefined
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [running])
  return startedAt ? Math.max(1000, now - startedAt) : null
}

/** The plan of the turn in hand, at the foot of the chat above the moving line: always open, gone when the turn ends. */
export function PlanCard({ plan }) {
  const { steps, intro } = planForTurn(plan, planTurnOf(plan))
  const elapsed = useElapsed(plan?.startedAt ?? null, true)
  if (!steps.length) return null
  ensureStyle()
  const view = workAreaView({ steps, intro })
  const current = steps.find((s) => s.status === 'in_progress')?.content ?? ''
  const took = elapsed ? `${Math.floor(elapsed / 60000)}:${String(Math.floor(elapsed / 1000) % 60).padStart(2, '0')}` : null
  return (
    <section className="hj-plan" aria-label="What Hax is doing">
      <span className="hj-sr" role="status" aria-live="polite">{`Hax is working on ${current || view.title}`}</span>
      <div className="hj-plan-top"><span className="hj-plan-topline"><span>Live work</span><i aria-hidden="true">·</i><span>Hax</span></span><span className="hj-plan-status"><span className="hj-plan-dot" aria-hidden="true" />Working</span></div>
      <header className="hj-plan-head"><h3 className="hj-plan-title">{view.title}</h3><span className="hj-work-meta">{view.meta}{took ? ` · ${took}` : ''}</span></header>
      <Steps steps={steps} closed={false} />
    </section>
  )
}

const clock = (ms) => (ms ? new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '')

/** Keeps one turn folded to what matters (turn-fold.js), as rows arrive and change. Returns how many updates are tucked. */
function useFold(at, turn, { open, closed, keep }) {
  const [tucked, setTucked] = useState(0)
  useEffect(() => {
    const flow = at.current?.closest('[data-chat-flow]') ?? at.current?.closest('[data-slot="conversation.chat.flow"]')
    if (!flow || turn === undefined) return undefined
    let frame = 0
    const run = () => { frame = 0; setTucked(applyFold(flow, turn, { open, closed, keep })) }
    run()
    if (typeof MutationObserver !== 'function') return undefined
    const watch = new MutationObserver(() => { frame ||= requestAnimationFrame(run) })
    // A running turn changes inside its rows; a finished one only gains rows, when the page draws them late.
    watch.observe(flow, { childList: true, subtree: !closed })
    return () => { watch.disconnect(); if (frame) cancelAnimationFrame(frame) }
  }, [turn, open, closed, keep])
  return tucked
}

export function WorkAreaNode({ node, turnProcess, sessionId }) {
  const plan = useSyncExternalStore(subscribePlan, readPlan, readPlan)
  // The plan belongs to the open session. An earlier session's turns carry the same numbers, so they read their own.
  const history = useHistoryReadOnly()
  const historyPlan = useHistoryPlan()
  const team = useV3().data?.team?.agents
  const at = useRef(null)
  const turn = node?.location?.kind === 'turn' || node?.location?.kind === 'step' ? node.location.turn : undefined
  const number = node?.data?.turn ?? turn?.turn
  const { steps, intro, close } = planForTurn(history ? historyPlan : plan, number)
  const closed = turn?.status === 'closed'
  const reason = turn?.end?.data?.reason?.kind
  const tookMs = closed && turn?.start && turn?.end ? Math.max(1000, turn.end.time - turn.start.time) : null
  const view = workAreaView({ steps, intro, closed, stopped: reason === 'aborted' || reason === 'interrupted', failed: reason === 'error', tookMs })
  const chat = chatSettings()
  // `wrap_up` comes just before the answer: from there on the turn is closing, and what was said on the way folds.
  const latest = !history && planTurnOf(plan) === number
  const usual = staysOpen(chat, { closed: closed || Boolean(close), latest: closed ? latest : true })
  const [pressed, setPressed] = useState(null)
  const open = pressed ?? usual
  const setOpen = (next) => setPressed(typeof next === 'function' ? next(open) : next)
  const tucked = useFold(at, number, { open, closed, keep: chat.keep })
  // DSH keeps its own fold for the runs of steps in a finished turn; the two open and close as one.
  const theirs = Boolean(closed && turnProcess?.foldable && turnProcess?.hasContent)
  useEffect(() => { if (theirs && turnProcess.open !== open) turnProcess.setOpen(open) }, [theirs, open])
  const canOpen = tucked > 0 || (!closed && pressed === true) || (closed && (theirs || steps.length > 0 || node?.data?.toolCallCount > 0))
  ensureStyle()
  // Until something is said or done there is nothing to put a name to; the moving line says Hax is there.
  const quiet = !closed && !turnProcess?.hasContent && !tucked
  const id = agentOfSession(sessionId)
  const agent = id ? (team ?? []).find((a) => a.id === id) ?? { id, name: id } : null
  const ended = view.meta ? `${view.title}${view.state === 'stopped' || view.state === 'failed' ? ', ' : ' in '}${view.meta}` : view.title
  const slight = closed && view.state === 'done' && !tucked && !steps.length && (tookMs ?? 0) < 30000
  const label = closed ? ended : tucked ? `${tucked} earlier update${tucked === 1 ? '' : 's'}` : 'Earlier updates'
  return (
    <div className={`hj-who is-${view.state}`} data-hj-work-turn={number} ref={at} hidden={quiet || undefined}>
      <div className="hj-who-line">
        <span className="hj-who-mark"><Bot agent={agent} size={28} /></span>
        <b>{agent ? calledName(agent) : 'Hax'}</b>
        {closed ? <time>{clock(turn?.end?.time)}</time> : null}
        {canOpen ? (
          <button type="button" className={`hj-who-fold${slight ? ' is-quiet' : ''}`} aria-expanded={open} onClick={() => setOpen((v) => !v)} title={open ? 'Hide the updates' : 'Show the updates'}>
            {label}<Icon name="chev" size={12} className={open ? 'is-up' : ''} />
          </button>
        ) : closed && view.state !== 'done' ? <span className="hj-who-said">{ended}</span> : null}
      </div>
      {closed && open ? <Steps steps={steps} closed /> : null}
    </div>
  )
}

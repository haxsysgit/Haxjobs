// Plan 043: the first conversation's learning side sheet. It shows what Hax has been told and what it still needs to
// learn. It is not a score, a progress bar or a profile form. The chat with Hax is where the person answers.
import React from 'react'
import { Icon } from './icons.jsx'
import CSS_ELICITATION from './elicitation.css'

export function ElicitationPanel({ elicitation, onClose }) {
  if (!elicitation) return null
  const goal = elicitation.goal?.text || ''
  const hypotheses = Array.isArray(elicitation.hypotheses) ? elicitation.hypotheses : []
  const open = Array.isArray(elicitation.open) ? elicitation.open : []
  const strategy = elicitation.strategy || null
  const hasContent = Boolean(goal || hypotheses.length || open.length || strategy)
  return (
    <>
      <style>{CSS_ELICITATION}</style>
      <aside id="hax-learning-panel" className="hax-learning" aria-label="What Hax is learning">
        <header className="hax-learning-head">
          <h2>{goal ? 'Your goal so far' : 'What Hax is learning'}</h2>
          <button type="button" className="hax-learning-close" onClick={onClose} aria-label="Close what Hax is learning"><Icon name="close" size={16} /></button>
        </header>
        {!hasContent ? (
          <div className="hax-learning-empty">
            <p>Nothing here yet.</p>
            <p>As you talk, Hax will show what it has learned, what is still open and your first strategy here.</p>
          </div>
        ) : (
          <>
            {goal ? <p className="hax-learning-lede">{goal}</p> : null}
            {hypotheses.length ? (
              <section className="hax-learning-sec">
                <h3>What Hax is working out</h3>
                <ul>{hypotheses.map((h) => <li key={h.id || h.text}>{h.text}{h.about ? <span>{h.about}</span> : null}</li>)}</ul>
              </section>
            ) : null}
            {open.length ? (
              <section className="hax-learning-sec">
                <h3>Still open</h3>
                <ul>{open.map((q) => <li key={q.id || q.text}>{q.text}{q.why ? <span>{q.why}</span> : null}</li>)}</ul>
              </section>
            ) : null}
            {strategy ? <p className="hax-learning-strategy">First strategy: <b>{strategy.status || 'draft'}</b>. You can correct it in the chat.</p> : null}
          </>
        )}
        <p className="hax-learning-note">Facts come from you or your documents and keep their source. Hax does not invent the rest.</p>
      </aside>
    </>
  )
}

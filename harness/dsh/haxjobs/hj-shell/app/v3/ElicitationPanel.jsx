// Plan 043: the first conversation's working side panel. It shows what Hax has been told and what it still needs to
// learn. It is not a score, a progress bar or a profile form. The chat with Hax is where the person answers.
import React from 'react'
import CSS_ELICITATION from './elicitation.css'

export function ElicitationPanel({ elicitation, onClose }) {
  if (!elicitation) return null
  const goal = elicitation.goal?.text || ''
  const hypotheses = Array.isArray(elicitation.hypotheses) ? elicitation.hypotheses : []
  const open = Array.isArray(elicitation.open) ? elicitation.open : []
  const strategy = elicitation.strategy || null
  return (
    <>
      <style>{CSS_ELICITATION}</style>
      <aside className="hax-learning" aria-label="What Hax is learning">
        <header className="hax-learning-head">
          <div>
            <span className="hax-learning-kicker">Hax is learning</span>
            <h2>{goal ? 'Your goal so far' : 'Start with what you have'}</h2>
          </div>
          <button type="button" className="hax-learning-close" onClick={onClose} aria-label="Close what Hax is learning">Close</button>
        </header>
        <p className="hax-learning-lede">{goal || 'Tell Hax in a sentence, or give it a CV or pasted text. It will ask only what changes the first useful move.'}</p>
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
        ) : (
          <section className="hax-learning-sec"><h3>Still open</h3><p>Nothing blocks the next step right now. Hax will ask when real work needs an answer.</p></section>
        )}
        {strategy ? <p className="hax-learning-strategy">First strategy: <b>{strategy.status || 'draft'}</b>. You can correct it in the chat.</p> : null}
        <p className="hax-learning-note">Facts come from you or your documents and keep their source. Hax does not invent the rest.</p>
      </aside>
    </>
  )
}

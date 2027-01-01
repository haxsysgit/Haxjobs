// Plan 048 (owner, 24 December): the cards for a job and for a plan have one shape. The title opens the whole thing, the
// arrow folds the card to its heading, and what the person folded stays folded when they come back.
import React, { useState } from 'react'
import { Icon } from './icons.jsx'
import { getV3 } from './store.js'

const place = (key) => `haxjobs.fold.${getV3().person?.id ?? ''}.${key}`
function kept(key) { try { const v = globalThis.localStorage?.getItem(place(key)); return v === null || v === undefined ? null : v === '1' } catch { return null } }

/** Open or folded: what the person last chose for this card, else how it starts. */
export function useFold(key, start = true) {
  const [chosen, setChosen] = useState({ key, open: kept(key) })
  const mine = chosen.key === key ? chosen.open : kept(key)
  const open = mine ?? start
  return [open, () => { setChosen({ key, open: !open }); try { globalThis.localStorage?.setItem(place(key), open ? '0' : '1') } catch { /* storage may be off */ } }]
}

/** The top of a card. A press anywhere on it folds or opens the card, except on the title, which opens the whole thing. */
export function CardHead({ over, status = null, title, name, onTitle, titleHint, open, onFold, children = null }) {
  const statusMark = status?.icon ? <Icon name={status.icon} size={12} /> : status?.state === 'running' ? <span className="hjj-status-dot" aria-hidden="true" /> : status?.state === 'pending' ? <Icon name="wait" size={12} /> : status?.state === 'done' ? <Icon name="check" size={12} /> : status?.state === 'failed' ? <Icon name="fail" size={12} /> : null
  return (
    <header className="hjj-head" onClick={(e) => { if (!e.target.closest('button, a')) onFold() }}>
      <div>
        <p className="hjj-co"><span className="hjj-top">{over}</span>{status ? <span className={`hjj-status is-${status.tone || 'quiet'}`}>{statusMark}{status.label}</span> : null}</p>
        <h3><button type="button" onClick={onTitle} title={titleHint}>{title}</button></h3>
        {children}
      </div>
      <button type="button" className="hjj-fold" aria-expanded={open} aria-label={`${open ? 'Fold' : 'Open'} ${name}`} title={open ? 'Fold' : 'Open'} onClick={onFold}><Icon name="chev" size={16} className={open ? 'is-up' : ''} /></button>
    </header>
  )
}

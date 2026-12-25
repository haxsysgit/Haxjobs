// Plan 047 (owner, 22 December: "i have to just keep staring at my message and that detail text"): one moving line at the
// foot of the turn while Hax works, saying what it is doing this moment in its own words, with the time so far. It is
// drawn in the place DSH keeps for its running status, with the plan above it, so both always sit under the last thing
// said. Pressing it opens the steps behind it.
import React, { useEffect, useState } from 'react'
import { pageStyle } from './page-style.js'
import { createPortal } from 'react-dom'
import { Icon } from './v3/icons.jsx'
import { liveWords, tookWords } from './plan-store.js'
import { PlanCard, useElapsed } from './WorkArea.jsx'
import { useHistoryReadOnly } from './history-context.js'
import CSS from './live-line.css'

const SEAT = '[data-chat-running]:not([data-holding])'
const GROUP = '[data-step-process]'
const clean = (v) => String(v ?? '').replace(/\s+/g, ' ').trim()

const ensureStyle = () => pageStyle('hj-live-css', CSS)

/** A step row reads "Tool call\u00d72Read the offer"; its own words are what follows DSH's name for the kind of step. */
export const stepWords = (text) => clean(text).replace(/\s*(?:Failed|Stopped)$/, '').replace(/^(?:[A-Z][a-z]*(?: [a-z]+)*\s*\u00d7\s*\d+|Tool calls?|Run commands?|Run code|Code|Web)\s*(?=[A-Z])/, '')

/** "Read the Anabas offer, and 3 more steps": what a finished run of steps held, for its fold. */
export function groupWords(names) {
  const list = [...new Set(names.map(clean).filter(Boolean))]
  if (!list.length) return 'Thought it through'
  return `${list[0]}${list.length > 1 ? `, and ${list.length - 1} more step${list.length === 2 ? '' : 's'}` : ''}`
}

/** Find DSH's running seat, mark the run of steps it speaks for, and give finished runs their own words. */
function useSeat(active) {
  const [seat, setSeat] = useState(null)
  useEffect(() => {
    if (!active || typeof MutationObserver !== 'function') return undefined
    ensureStyle()
    const look = () => {
      const at = [...document.querySelectorAll(SEAT)].at(-1) ?? null
      setSeat((was) => (was === at ? was : at))
      const groups = [...document.querySelectorAll(GROUP)]
      const last = at ? groups.at(-1) : null
      const spoken = [...document.querySelectorAll('[data-chat-flow-kind="assistant-step"]')].filter((el) => !el.closest(GROUP)).at(-1) ?? null
      for (const g of groups) {
        // Once Hax has said something after them, a run of steps is finished and shows its own words.
        const live = g === last && !(spoken && g.compareDocumentPosition(spoken) & 4)
        if (live !== g.hasAttribute('data-hj-live')) g.toggleAttribute('data-hj-live', live)
        const label = groupWords([...g.querySelectorAll('[data-chat-flow-kind="tool-call"]')].map((row) => stepWords(row.querySelector('[data-disclosure-row]')?.textContent)))
        const button = g.querySelector(':scope > div > button')
        const words = button?.querySelector(':scope > span:last-child')
        if (words && words.getAttribute('data-hj-label') !== label) { words.setAttribute('data-hj-label', label); button.setAttribute('aria-label', label) }
      }
    }
    look()
    const watch = new MutationObserver(look)
    watch.observe(document.body, { childList: true, subtree: true })
    return () => watch.disconnect()
  }, [active])
  return seat
}

function Line({ plan, startedAt }) {
  const elapsed = useElapsed(startedAt, true)
  const words = liveWords(plan)
  const open = () => { document.querySelector(`${GROUP}[data-hj-live] > div > button`)?.click() }
  return (
    <button type="button" className="hj-live" onClick={open} title="Show the steps">
      <span className="hj-live-dots" aria-hidden="true"><i /><i /><i /></span>
      <span className="hj-live-words" key={words}>{words}</span>
      {elapsed ? <span className="hj-live-time">{tookWords(elapsed)}</span> : null}
      <Icon name="chevR" size={12} />
    </button>
  )
}

/** In the open session's dock, which is given the session's own plan. */
export function LiveLineDock({ useProjection }) {
  const plan = typeof useProjection === 'function' ? useProjection('haxjobs.plan') : undefined
  const history = useHistoryReadOnly()
  const seat = useSeat(!history)
  if (history || !seat || plan?.running !== true) return null
  return createPortal(<div className="hj-foot"><PlanCard plan={plan} /><Line plan={plan} startedAt={plan.startedAt ?? null} /></div>, seat)
}

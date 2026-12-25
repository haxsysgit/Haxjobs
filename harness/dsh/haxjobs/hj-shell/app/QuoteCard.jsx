// Plan 047: a quote in the person's own message drawn as a card (`conversation.user.text.node`, key `hj-quote`). The
// node covers the quote block that quote-card.js found; Hax still receives the whole text, references included.
import React from 'react'
import { useV3 } from './v3/store.js'
import { pageStyle } from './page-style.js'
import { quoteFromWords } from './quote-card.js'
import CSS_QUOTE from './quote-card.css'

// One copy of the sheet in the page head: a <style> inside a card leaves with that card (a session preview that unmounts
// took it away from the cards still on screen).
const ensureStyle = () => pageStyle('hj-quote-card-css', CSS_QUOTE)

/** The quote card; `ellipsis` (a one-line preview, as in the session list) shows only where it came from. */
export function QuoteCardNode({ node }) {
  const data = node?.data ?? {}
  const quote = String(data.quote ?? '').trim()
  if (!quote) return null
  const from = quoteFromWords(data.from)
  ensureStyle()
  return (
    <span className="hj-qcard" role="group" aria-label={`${from}: ${quote}`}>
      <span className="hj-qcard-from">{from}</span>
      <span className="hj-qcard-text">{quote}</span>
    </span>
  )
}

/**
 * What HaxJobs handed to Hax from the day before. The person did not write it, so their own message does not show it, unless
 * they switched the raw event trail on in Settings.
 */
export function CarryNode({ node }) {
  const [open, setOpen] = React.useState(false)
  const shown = useV3().rawTrail === true
  const text = String(node?.data?.text ?? '')
  if (!text || !shown) return null
  ensureStyle()
  return (
    <span className="hj-carry">
      <button type="button" className="hj-carry-head" aria-expanded={open} onClick={() => setOpen(!open)}>
        Earlier conversation carried over {open ? '▴' : '▾'}
      </button>
      {open ? <span className="hj-carry-text">{text}</span> : null}
    </span>
  )
}

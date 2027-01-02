// Plan 047 S3: the queue's cards about sending: waiting for a yes, and everything that can happen after it. A card
// never just vanishes. Nothing here approves anything: Check and send opens the card, Stop uses the existing revoke.
import React, { useEffect, useState } from 'react'
import { Icon } from './icons.jsx'
import { approvalOwner } from '../live.js'
import { openJob, reloadV3, goPlace } from './store.js'
import { openArtifact, refreshArtifacts } from '../artifact-store.js'
import { sendCardWords, waitingRow, webAddress } from './needs-cards.js'

/** Sent cards that have been on screen long enough to read. Kept here so another page does not show them again. */
const folded = new Set()
/** Cards the person asked for again, shown as being checked until Hax raises the new one. */
const asking = new Set()
const FOLD_AFTER = 6000

/** Open a host approval in its artifact sheet in Hax. */
export const openCardById = (id) => {
  if (!id) return
  openArtifact(`approval:${String(id)}`)
  refreshArtifacts().catch(() => {})
  try { goPlace('hj-hax') } catch { /* navigation not ready */ }
}
export const openSheetById = (id) => globalThis.dispatchEvent?.(new CustomEvent('haxjobs:open-sheet', { detail: { id } }))
export const openAddress = (url) => { if (webAddress(url)) globalThis.open?.(url, '_blank', 'noopener,noreferrer') }

function Card({ tone = '', hot = false, dashed = false, icon, ask, why, when, soon = false, children = null }) {
  return (
    <div className={`ny-card${hot ? ' hot' : ''}${dashed ? ' dashed' : ''}`}>
      <div className="ny-card-line">
        <span className={`ny-card-ic ${tone}`} aria-hidden="true"><Icon name={icon} size={14} /></span>
        <span className="ny-card-main"><span className="ny-card-ask">{ask}</span><span className="ny-card-why">{why}</span></span>
        {when ? <span className={`ny-card-when${soon ? ' amber' : ''}`}>{when}</span> : null}
      </div>
      {children ? <div className="ny-card-body">{children}</div> : null}
    </div>
  )
}

export function WaitingSendCard({ request }) {
  const row = waitingRow(request)
  return (
    <Card tone="amber" hot icon={row.soon ? 'clock' : 'send'} ask={row.ask} why={row.why} when={row.when} soon>
      <div className="ny-card-acts"><button type="button" className="btn small primary" onClick={() => openCardById(request.id)}>Check and send</button></div>
    </Card>
  )
}

/** `sayForm(card)` draws the box for saying something else; `onSay(card)` opens or shuts it. */
export function GoneSendCard({ card, onSay, sayForm = null }) {
  const words = sendCardWords(card)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [, redraw] = useState(0)
  const checking = asking.has(card.request_id)

  useEffect(() => {
    if (card.state !== 'sent' || folded.has(card.request_id)) return undefined
    const timer = setTimeout(() => { folded.add(card.request_id); redraw((n) => n + 1) }, FOLD_AFTER)
    return () => clearTimeout(timer)
  }, [card.state, card.request_id])

  const call = async (body) => {
    setBusy(true); setError('')
    try {
      const out = await approvalOwner(body)
      await reloadV3(['approvals', 'foryou', 'today', 'hub'])
      return out
    } catch (e) {
      setError(String(e?.message ?? e ?? 'That did not go through. Try again.'))
      return null
    } finally { setBusy(false) }
  }
  const run = async (id) => {
    if (id === 'see') return openJob(card.app_id)
    if (id === 'check') return openSheetById(card.request_id)
    if (id === 'open_form') return openAddress(card.url)
    if (id === 'say') return onSay(card)
    if (id === 'stop') return call({ action: 'revoke', grant_id: card.grant_id, reason: 'the owner pressed Stop' })
    if (id === 'arrived') return call({ action: 'arrived', request_id: card.request_id })
    if (id === 'ask_again') {
      const out = await call({ action: 'ask_again', request_id: card.request_id })
      if (!out) return undefined
      if (out.told) { asking.add(card.request_id); redraw((n) => n + 1) }
      else setError('Hax could not be told. Ask it in the chat to check the form again.')
    }
    return undefined
  }

  if (card.state === 'sent' && folded.has(card.request_id)) return null
  if (checking && ['ran_out', 'yes_ran_out', 'not_sent'].includes(card.state)) {
    return (
      <Card tone="blue" icon="send" ask={words.ask} why="Checking the form is still filled in.">
        <p className="ny-card-working" role="status"><span className="ny-spin" aria-hidden="true" />About a minute. Nothing is sent.</p>
      </Card>
    )
  }
  const settled = !['sending', 'sent'].includes(card.state)
  return (
    <Card tone={words.tone} hot={words.hot} dashed={words.dashed} icon={words.icon} ask={words.ask} why={words.why} when={words.when}>
      {words.say ? <p className="ny-card-say">{words.say}</p> : null}
      {words.working ? <p className="ny-card-working" role="status"><span className="ny-spin" aria-hidden="true" />{words.working}</p> : null}
      {words.actions.length ? (
        <div className="ny-card-acts">
          {words.actions.map((a) => <button key={a.id} type="button" className={`btn small ${a.primary ? 'primary' : 'ghost'}`} disabled={busy} onClick={() => run(a.id)}>{a.label}</button>)}
        </div>
      ) : null}
      {sayForm?.(card)}
      {error ? <p className="need-say urgent-text" role="alert">{error}</p> : null}
      {settled ? (
        <div className="ny-card-foot">
          <button type="button" className="link quiet" onClick={() => onSay(card)}>Say something else</button>
          <button type="button" className="link quiet" disabled={busy} onClick={() => call({ action: 'put_away', request_id: card.request_id })}>Put it away</button>
        </div>
      ) : null}
    </Card>
  )
}

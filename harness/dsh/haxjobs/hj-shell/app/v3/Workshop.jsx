// Plan 053b slice 6, redesigned: the Workshop is a bench of paper work orders and a shelf of things in use.
// It shows what Hax has asked for and what is in use in plain words. Hax and Needs you keep every Yes or No card.
import React, { useEffect, useMemo, useState } from 'react'
import { V3Frame } from './Frame.jsx'
import { useV3, reloadV3, goPlace } from './store.js'
import { dateFormat } from '../when.js'
import { workshopOwner } from '../live.js'
import CSS_WORKSHOP from './workshop.css'

const openNeeds = () => { try { globalThis.dispatchEvent?.(new CustomEvent('haxjobs:open-needs')) } catch { /* ignore */ } }
const openHax = () => goPlace('hj-hax')
const scrollTo = (id) => { try { globalThis.document?.getElementById?.(id)?.scrollIntoView?.({ behavior: 'smooth' }) } catch { /* ignore */ } }

function whenWords(at) {
  if (!at) return ''
  const date = new Date(at)
  if (Number.isNaN(date.getTime())) return ''
  try { return dateFormat('en-GB', { hour: '2-digit', minute: '2-digit' }).format(date) } catch { return '' }
}

function Stamp({ tone = 'quiet', children }) {
  return <span className={`ws-stamp is-${tone}`}>{children}</span>
}

function Ticket({ item, index = 0, waiting = false }) {
  return (
    <article className={`ws-ticket is-${item.tone || 'quiet'}${waiting ? ' is-waiting' : ''}`} style={{ '--ws-i': index }}>
      <header className="ws-ticket-head">
        <Stamp tone={item.tone}>{item.stage}</Stamp>
        {item.when ? <time>{item.when}</time> : null}
      </header>
      <h3 className="ws-ticket-title">{item.title}</h3>
      {item.noticed ? <p className="ws-said">{item.noticed}</p> : null}
      {item.reason ? <p className="ws-reason">{item.reason}</p> : null}
      {waiting ? (
        <footer className="ws-ticket-foot">
          <button type="button" className="ws-ink-button" onClick={openNeeds}>Open Needs you</button>
          <span className="ws-faint">Hax put the card there. Your yes or no stays in Needs you.</span>
        </footer>
      ) : null}
    </article>
  )
}

function ShelfCard({ item, index = 0, check, onTry }) {
  const tests = Array.isArray(item.tests) ? item.tests : []
  const [changeOpen, setChangeOpen] = useState(false)
  const [changeText, setChangeText] = useState('')
  const [busy, setBusy] = useState('')
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [offConfirm, setOffConfirm] = useState(false)
  const remember = (out) => { setChangeOpen(false); setChangeText(''); setOffConfirm(false); setNotice(out) }
  const askHax = async (action) => {
    if (busy) return
    setBusy(action); setNotice(''); setError('')
    try {
      await workshopOwner({ action, jobId: item.key, ...(action === 'change' ? { text: changeText.trim() } : {}) })
      remember('Hax has it. The card stays on Needs you.')
    } catch (err) {
      setError(String(err?.message ?? 'Hax is not open right now. Open Hax and send it there.').replace(/^workshopOwner: /, ''))
    } finally { setBusy('') }
  }
  const turnOff = async () => {
    if (busy) return
    setBusy('off'); setNotice(''); setError('')
    try {
      await workshopOwner({ action: 'off', jobId: item.key })
      remember('Turned off. It is in Recently finished.')
      await reloadV3(['workshop']).catch(() => {})
    } catch (err) {
      setError(String(err?.message ?? 'It could not be turned off just now.').replace(/^workshopOwner: /, ''))
    } finally { setBusy('') }
  }
  return (
    <article className="ws-index-card" style={{ '--ws-i': index }}>
      <header className="ws-index-head">
        <Stamp tone="good">In use</Stamp>
      </header>
      <h3 className="ws-index-title">{item.title}</h3>
      {item.noticed ? <p className="ws-said">{item.noticed}</p> : null}
      <dl className="ws-facts">
        <div><dt>Reads</dt><dd>{item.reads?.length ? item.reads.join('; ') : 'Nothing in your record'}</dd></div>
        <div><dt>Contacts</dt><dd>{item.contacts || 'Nobody'}</dd></div>
        <div><dt>Checked</dt><dd>{item.checked || 'Hax checked it before it went in'}</dd></div>
      </dl>
      {tests.length ? (
        <details className="ws-checks">
          <summary>See how it was checked</summary>
          <ul>
            {tests.map((test, i) => (
              <li key={`${test.name}-${i}`}><span className={`ws-mark ${test.ok ? 'is-ok' : 'is-bad'}`}>{test.ok ? 'Passed' : 'Failed'}</span> {test.name}{test.says ? `: ${test.says}` : ''}</li>
            ))}
          </ul>
        </details>
      ) : null}
      <div className="ws-card-actions">
        <button type="button" className="ws-text-action is-strong" onClick={() => onTry(item.key)} disabled={Boolean(check?.loading)}>{check?.loading ? 'Checking...' : 'Check it again'}</button>
        <button type="button" className="ws-text-action" onClick={() => { setNotice(''); setError(''); setChangeOpen(!changeOpen) }} disabled={Boolean(busy)}>Ask Hax to change this</button>
        <button type="button" className="ws-text-action" onClick={() => askHax('repair')} disabled={Boolean(busy)}>{busy === 'repair' ? 'Sending...' : 'Ask Hax to repair it'}</button>
        {offConfirm ? null : <button type="button" className="ws-text-action is-danger" onClick={() => { setNotice(''); setError(''); setOffConfirm(true) }} disabled={Boolean(busy)}>Turn off</button>}
      </div>
      {offConfirm ? (
        <div className="ws-off-note" role="group" aria-label="Turn this off">
          <span>Turn it off now?</span>
          <button type="button" className="ws-ink-button is-danger" onClick={turnOff} disabled={Boolean(busy)}>{busy === 'off' ? 'Turning off...' : 'Yes, turn it off'}</button>
          <button type="button" className="ws-text-action" onClick={() => setOffConfirm(false)} disabled={Boolean(busy)}>Keep it</button>
        </div>
      ) : null}
      {changeOpen ? (
        <form className="ws-change-form" onSubmit={(e) => { e.preventDefault(); askHax('change') }}>
          <label htmlFor={`ws-change-${item.key}`} className="ws-sr">What should Hax change?</label>
          <input id={`ws-change-${item.key}`} type="text" value={changeText} onChange={(e) => setChangeText(e.target.value)} maxLength={2000} placeholder="What should change?" disabled={Boolean(busy)} />
          <button type="submit" className="ws-ink-button" disabled={Boolean(busy) || !changeText.trim()}>{busy === 'change' ? 'Sending...' : 'Send to Hax'}</button>
        </form>
      ) : null}
      {notice ? <p className="ws-notice" role="status">{notice}</p> : null}
      {error ? <p className="ws-ask-error" role="alert">{error}</p> : null}
      {check?.error ? <p className="ws-ask-error" role="alert">{check.error}</p> : null}
      {check?.result ? (
        <div className="ws-try-result" role="status">
          <p>{check.result.summary}</p>
          <ul>
            {check.result.lines?.map((line, i) => (
              <li key={`${line.name}-${i}`}><span className={`ws-mark ${line.ok ? 'is-ok' : 'is-bad'}`}>{line.ok ? 'Passed' : 'Needs a look'}</span> {line.name}{line.says ? `: ${line.says}` : ''}</li>
            ))}
          </ul>
        </div>
      ) : null}
      <p className="ws-faint ws-card-foot">Checking uses a made-up example and changes nothing. A change or repair waits on Hax and your card on Needs you.</p>
    </article>
  )
}

function HistoryItem({ item }) {
  return (
    <li className="ws-ledger-row">
      <span className="ws-ledger-title">{item.title}</span>
      {item.reason ? <span className="ws-ledger-reason">{item.reason}</span> : null}
      <span className="ws-ledger-stage">{item.stage}</span>
    </li>
  )
}

function Skeleton() {
  return (
    <div className="ws-skeleton" aria-hidden="true">
      <span /><span /><span className="is-short" />
    </div>
  )
}

export function WorkshopPage() {
  const state = useV3()
  const data = state.data.workshop
  const error = state.errors?.workshop
  const [refreshing, setRefreshing] = useState(false)
  const [tries, setTries] = useState({})
  const [askText, setAskText] = useState('')
  const [asked, setAsked] = useState(false)
  const [askError, setAskError] = useState('')
  const [asking, setAsking] = useState(false)

  // The bench stays alive while the page is open. It picks up a stage change; it never invents one.
  useEffect(() => {
    let stopped = false
    let timer = null
    const tick = async () => {
      if (!stopped) setRefreshing(true)
      try { await reloadV3(['workshop']) } catch { /* the store keeps the error for the page */ }
      if (stopped) return
      setRefreshing(false)
      timer = setTimeout(tick, 3000)
    }
    timer = setTimeout(tick, 3000)
    const onFocus = () => { reloadV3(['workshop']).catch(() => {}) }
    const onVisible = () => { if (globalThis.document?.visibilityState === 'visible') onFocus() }
    globalThis.addEventListener?.('focus', onFocus)
    globalThis.document?.addEventListener?.('visibilitychange', onVisible)
    return () => {
      stopped = true
      if (timer) clearTimeout(timer)
      globalThis.removeEventListener?.('focus', onFocus)
      globalThis.document?.removeEventListener?.('visibilitychange', onVisible)
    }
  }, [])

  const view = data && data.schema === 'haxjobs.workshop/1' ? data : null
  const bench = view?.bench ?? []
  const waiting = view?.waiting ?? []
  const inUse = view?.in_use ?? []
  const history = view?.history ?? []
  const counts = view?.counts ?? { bench: 0, waiting: 0, in_use: 0, history: 0 }
  const empty = view && !bench.length && !waiting.length && !inUse.length && !history.length
  const stamp = useMemo(() => whenWords(view?.at), [view?.at])

  const checkItem = async (key) => {
    if (!key || tries[key]?.loading) return
    setTries((old) => ({ ...old, [key]: { loading: true } }))
    try {
      const out = await workshopOwner({ action: 'try', jobId: key })
      setTries((old) => ({ ...old, [key]: { result: out.result } }))
    } catch (err) {
      setTries((old) => ({ ...old, [key]: { error: String(err?.message ?? 'It could not be checked just now.').replace(/^workshopOwner: /, '') } }))
    }
  }

  const ask = async (event) => {
    event?.preventDefault?.()
    const text = askText.trim()
    if (!text || asking) return
    setAsking(true); setAskError(''); setAsked(false)
    try {
      await workshopOwner({ action: 'ask', text })
      setAskText(''); setAsked(true)
    } catch (err) {
      setAskError(String(err?.message ?? 'Hax could not be reached just now.').replace(/^workshopOwner: /, ''))
    } finally { setAsking(false) }
  }

  const askForm = (
    <>
      <form className="ws-ask-form" onSubmit={ask}>
        <label htmlFor="ws-ask-text" className="ws-sr">What do you need Hax to look at?</label>
        <input id="ws-ask-text" type="text" value={askText} onChange={(e) => setAskText(e.target.value)} maxLength={2000} placeholder="For example: ask me before contacting any recruiter" disabled={asking} />
        <button type="submit" className="ws-ink-button" disabled={asking || !askText.trim()}>{asking ? 'Sending...' : 'Ask Hax'}</button>
      </form>
      {asked ? <p className="ws-ask-ok" role="status">Hax has it. <button type="button" className="ws-text-action is-strong" onClick={openHax}>Open Hax to see the reply</button></p> : null}
      {askError ? <p className="ws-ask-error" role="alert">{askError}</p> : null}
    </>
  )

  return (
    <V3Frame title="Workshop" sub="What Hax is making for you, and what is already in use." place="workshop" pageClass="workshop-page">
      <style>{CSS_WORKSHOP}</style>
      <div className="ws" aria-live="polite">
        {!empty ? <header className="ws-masthead">
          <div className="ws-masthead-copy">
            <h2>What Hax is making for you</h2>
            <p>Small, checked changes for your search. Hax makes them. You decide what goes in.</p>
          </div>
          {!empty ? <div className="ws-masthead-meta">
            <span className="ws-live">{refreshing ? 'Checking the bench' : `Live, updated ${stamp || 'just now'}`}</span>
            <div className="ws-counts" aria-label="Workshop counts">
              <button type="button" onClick={() => scrollTo('ws-bench')}><b>{counts.bench}</b> on the bench</button>
              <button type="button" onClick={openNeeds}><b>{counts.waiting}</b> waiting for you</button>
              <button type="button" onClick={() => scrollTo('ws-shelf')}><b>{counts.in_use}</b> in use</button>
            </div>
          </div> : null}
        </header> : null}

        {!empty ? <section className="ws-ask" aria-label="Ask Hax for something new">
          <div className="ws-ask-copy">
            <h3>Need something for your search?</h3>
            <p>Tell Hax in your own words. Hax decides whether something should be made, and the work will appear on the bench. You never choose a kind or a tool.</p>
          </div>
          {askForm}
        </section> : null}

        {error ? (
          <div className="ws-error" role="alert">
            <p>The Workshop could not be read just now. Nothing has changed.</p>
            <button type="button" className="ws-ink-button" onClick={() => reloadV3(['workshop']).catch(() => {})}>Try again</button>
          </div>
        ) : null}

        {!view && !error ? <Skeleton /> : null}

        {empty ? (
          <section className="ws-empty" aria-label="The bench is clear">
            <h3>The bench is clear</h3>
            <p>Nothing is being made or in use. Tell Hax what your search needs, and it will appear here as it is made.</p>
            {askForm}
          </section>
        ) : null}

        {view && !empty ? (
          <div className="ws-desk">
            <div className="ws-bench-col">
              {bench.length ? (
                <section className="ws-section" id="ws-bench">
                  <div className="ws-section-head"><h3>On the bench</h3><p>What Hax has asked for, and what is still being made or checked.</p></div>
                  <div className="ws-tickets">{bench.map((item, i) => <Ticket key={`${item.key}:${item.stage}`} item={{ ...item, when: whenWords(item.updated_at) }} index={i} />)}</div>
                </section>
              ) : <p className="ws-bench-empty">The bench is clear. New work will appear here when Hax asks for it.</p>}

              {waiting.length ? (
                <section className="ws-section" id="ws-waiting">
                  <div className="ws-section-head"><h3>Waiting for your yes</h3><p>The card is on Needs you. Hax put it there, and your yes or no stays there.</p></div>
                  <div className="ws-tickets">{waiting.map((item, i) => <Ticket key={`${item.key}:${item.stage}`} item={{ ...item, when: whenWords(item.updated_at) }} index={i} waiting />)}</div>
                </section>
              ) : null}
            </div>

            <aside className="ws-shelf" id="ws-shelf" aria-label="In use">
              <div className="ws-section-head"><h3>In use</h3><p>On the shelf: what Hax has made for you and may do now.</p></div>
              {inUse.length ? (
                <div className="ws-shelf-cards">{inUse.map((item, i) => <ShelfCard key={item.key} item={item} index={i} check={tries[item.key]} onTry={checkItem} />)}</div>
              ) : <p className="ws-shelf-empty">Nothing is in use yet.</p>}
            </aside>
          </div>
        ) : null}

        {history.length ? (
          <section className="ws-section" id="ws-history">
            <div className="ws-section-head"><h3>Recently finished</h3><p>Things that were not used, or could not be made, with the plain reason.</p></div>
            <ul className="ws-ledger">{history.map((item) => <HistoryItem key={item.key} item={item} />)}</ul>
          </section>
        ) : null}

        <footer className="ws-foot"><span>Every yes or no card stays in Hax and Needs you.</span></footer>
      </div>
    </V3Frame>
  )
}

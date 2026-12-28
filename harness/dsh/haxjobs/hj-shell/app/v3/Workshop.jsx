// Plan 053b slice 6a: the Workshop's live bench. The person sees what Hax has asked for and what is in use, in plain
// words, with no shape, file, path or code word. Needs you keeps every Yes or No card.
import React, { useEffect, useMemo, useState } from 'react'
import { V3Frame } from './Frame.jsx'
import { Icon } from './icons.jsx'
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

function Slip({ item, index = 0, waiting = false }) {
  return (
    <article className={`ws-slip is-${item.tone || 'quiet'}${waiting ? ' is-waiting' : ''}`} style={{ '--ws-i': index }}>
      <div className="ws-slip-copy">
        <h3>{item.title}</h3>
        {item.noticed ? <p className="ws-quote">{item.noticed}</p> : null}
        {item.reason ? <p className="ws-reason">{item.reason}</p> : null}
      </div>
      <div className="ws-slip-side">
        <span className="ws-state">{item.stage}</span>
        {item.when ? <time>{item.when}</time> : null}
        {waiting ? (
          <div className="ws-slip-action">
            <button type="button" className="ws-btn" onClick={openNeeds}>Open Needs you</button>
            <span className="ws-note">Hax put the card there. Your yes or no stays in Needs you.</span>
          </div>
        ) : null}
      </div>
    </article>
  )
}

function UseSlip({ item, index = 0, check, onTry }) {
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
    <article className="ws-slip ws-use-slip" style={{ '--ws-i': index }}>
      <div className="ws-slip-copy">
        <div className="ws-use-head"><h3>{item.title}</h3><span className="ws-state">In use</span></div>
        {item.noticed ? <p className="ws-quote">{item.noticed}</p> : null}
        <dl className="ws-facts">
          <div><dt>Reads</dt><dd>{item.reads?.length ? item.reads.join('; ') : 'Nothing in your record'}</dd></div>
          <div><dt>Contacts</dt><dd>{item.contacts || 'Nobody'}</dd></div>
          <div><dt>Checked</dt><dd>{item.checked || 'Hax checked it before it went in'}</dd></div>
        </dl>
        {tests.length ? (
          <details className="ws-checks">
            <summary><Icon name="eye" size={14} />See how it was checked</summary>
            <ul>
              {tests.map((test, i) => (
                <li key={`${test.name}-${i}`}><span className={`ws-mark ${test.ok ? 'is-ok' : 'is-bad'}`}>{test.ok ? 'Passed' : 'Failed'}</span> {test.name}{test.says ? `: ${test.says}` : ''}</li>
              ))}
            </ul>
          </details>
        ) : null}
        <div className="ws-actions">
          <button type="button" className="ws-btn ws-try-btn" onClick={() => onTry(item.key)} disabled={Boolean(check?.loading)}>{check?.loading ? 'Checking...' : 'Check it again'}</button>
          <button type="button" className="ws-btn" onClick={() => { setNotice(''); setError(''); setChangeOpen(!changeOpen) }} disabled={Boolean(busy)}>Ask Hax to change this</button>
          <button type="button" className="ws-btn" onClick={() => askHax('repair')} disabled={Boolean(busy)}>{busy === 'repair' ? 'Sending...' : 'Ask Hax to repair it'}</button>
          {offConfirm ? (
            <span className="ws-off-confirm" role="group" aria-label="Turn this off">
              <span>Turn it off now?</span>
              <button type="button" className="ws-btn" onClick={turnOff} disabled={Boolean(busy)}>{busy === 'off' ? 'Turning off...' : 'Yes, turn it off'}</button>
              <button type="button" className="ws-btn" onClick={() => setOffConfirm(false)} disabled={Boolean(busy)}>Keep it</button>
            </span>
          ) : <button type="button" className="ws-btn" onClick={() => { setNotice(''); setError(''); setOffConfirm(true) }} disabled={Boolean(busy)}>Turn off</button>}
          <span className="ws-note">The made-up check changes nothing. A change or repair waits on Hax and your card on Needs you.</span>
        </div>
        {changeOpen ? (
          <form className="ws-change-form" onSubmit={(e) => { e.preventDefault(); askHax('change') }}>
            <label htmlFor={`ws-change-${item.key}`} className="ws-sr">What should Hax change?</label>
            <input id={`ws-change-${item.key}`} type="text" value={changeText} onChange={(e) => setChangeText(e.target.value)} maxLength={2000} placeholder="What should change?" disabled={Boolean(busy)} />
            <button type="submit" className="ws-btn ws-ask-btn" disabled={Boolean(busy) || !changeText.trim()}>{busy === 'change' ? 'Sending...' : 'Send to Hax'}</button>
          </form>
        ) : null}
        {notice ? <p className="ws-notice" role="status">{notice}</p> : null}
        {error ? <p className="ws-ask-error" role="alert">{error}</p> : null}
        {check?.error ? <p className="ws-ask-error" role="alert">{check.error}</p> : null}
        {check?.result ? (
          <div className="ws-try-result" role="status">
            <p className="ws-try-summary">{check.result.summary}</p>
            <ul>
              {check.result.lines?.map((line, i) => (
                <li key={`${line.name}-${i}`}><span className={`ws-mark ${line.ok ? 'is-ok' : 'is-bad'}`}>{line.ok ? 'Passed' : 'Needs a look'}</span> {line.name}{line.says ? `: ${line.says}` : ''}</li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </article>
  )
}

function HistoryItem({ item }) {
  return (
    <li className="ws-history-row">
      <span className="ws-history-main"><b>{item.title}</b>{item.reason ? <small>{item.reason}</small> : null}</span>
      <span className="ws-history-stage">{item.stage}</span>
    </li>
  )
}

function Skeleton() {
  return (
    <div className="ws-skeletons" aria-hidden="true">
      {[0, 1].map((i) => <div key={i} className="ws-slip ws-skeleton"><span /><span className="is-short" /></div>)}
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

  // The bench is alive while the page is open. A light poll picks up a stage change; it never invents one.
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

  return (
    <V3Frame title="Workshop" sub="What Hax is making for you, and what is already in use." place="workshop" pageClass="workshop-page">
      <style>{CSS_WORKSHOP}</style>
      <div className="ws" aria-live="polite">
        <header className="ws-head">
          <div className="ws-head-copy">
            <h2>What Hax is making for you</h2>
            <p>Watch the work move, see what is already in use, and open the card on Needs you when Hax asks for your yes.</p>
            <div className="ws-live">{refreshing ? 'Checking for changes' : `Live, updated ${stamp || 'just now'}`}</div>
          </div>
          <div className="ws-ledger" aria-label="Workshop counts">
            <button type="button" onClick={() => scrollTo('ws-bench')}><b>{counts.bench}</b><span>on the bench</span></button>
            <button type="button" onClick={openNeeds}><b>{counts.waiting}</b><span>waiting for you</span></button>
            <button type="button" onClick={() => scrollTo('ws-use')}><b>{counts.in_use}</b><span>in use</span></button>
          </div>
        </header>

        <section className="ws-ask" aria-label="Ask Hax for something new">
          <div className="ws-ask-copy">
            <h3>Need something for your search?</h3>
            <p>Tell Hax in your own words. Hax decides whether something should be made, and the work will appear on the bench below. You do not choose a kind or a tool.</p>
          </div>
          <form className="ws-ask-form" onSubmit={ask}>
            <label htmlFor="ws-ask-text" className="ws-sr">What do you need Hax to look at?</label>
            <input id="ws-ask-text" type="text" value={askText} onChange={(e) => setAskText(e.target.value)} maxLength={2000} placeholder="For example: ask me before contacting any recruiter" disabled={asking} />
            <button type="submit" className="ws-btn ws-ask-btn" disabled={asking || !askText.trim()}>{asking ? 'Sending...' : 'Ask Hax'}</button>
          </form>
          {asked ? <p className="ws-ask-ok" role="status">Hax has it. <button type="button" className="ws-link" onClick={openHax}>Open Hax to see the reply</button></p> : null}
          {askError ? <p className="ws-ask-error" role="alert">{askError}</p> : null}
        </section>

        {error ? (
          <div className="ws-error" role="alert">
            <p>The Workshop could not be read just now. Nothing has changed.</p>
            <button type="button" className="ws-btn" onClick={() => reloadV3(['workshop']).catch(() => {})}>Try again</button>
          </div>
        ) : null}

        {!view && !error ? <Skeleton /> : null}

        {empty ? (
          <section className="ws-empty">
            <Icon name="workshop" size={22} />
            <div><h3>The bench is quiet</h3><p>Nothing has been made for your search yet. Tell Hax what your search needs above, and it will appear here as it is made.</p></div>
          </section>
        ) : null}

        {bench.length ? (
          <section className="ws-section" id="ws-bench">
            <div className="ws-section-head"><h3>On the bench</h3><p>Work Hax has asked for and the workshop is making or checking.</p></div>
            <div className="ws-slips">{bench.map((item, i) => <Slip key={`${item.key}:${item.stage}`} item={{ ...item, when: whenWords(item.updated_at) }} index={i} />)}</div>
          </section>
        ) : null}

        {waiting.length ? (
          <section className="ws-section" id="ws-waiting">
            <div className="ws-section-head"><h3>Waiting for your yes</h3><p>The card is on Needs you. Hax presents it there, and your yes or no stays there.</p></div>
            <div className="ws-slips">{waiting.map((item, i) => <Slip key={`${item.key}:${item.stage}`} item={{ ...item, when: whenWords(item.updated_at) }} index={i} waiting />)}</div>
          </section>
        ) : null}

        {inUse.length ? (
          <section className="ws-section" id="ws-use">
            <div className="ws-section-head"><h3>In use</h3><p>What the workshop has made for your search, and what each one may do.</p></div>
            <div className="ws-slips">{inUse.map((item, i) => <UseSlip key={item.key} item={item} index={i} check={tries[item.key]} onTry={checkItem} />)}</div>
          </section>
        ) : null}

        {history.length ? (
          <section className="ws-section" id="ws-history">
            <div className="ws-section-head"><h3>Recently finished</h3><p>Things that were not used, or could not be made, with the plain reason.</p></div>
            <ul className="ws-history">{history.map((item) => <HistoryItem key={item.key} item={item} />)}</ul>
          </section>
        ) : null}

        <footer className="ws-foot"><span>Hax still presents every Yes or No card on Needs you.</span></footer>
      </div>
    </V3Frame>
  )
}

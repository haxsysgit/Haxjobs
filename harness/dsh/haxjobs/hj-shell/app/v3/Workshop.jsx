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

function whenWords(at) {
  if (!at) return ''
  const date = new Date(at)
  if (Number.isNaN(date.getTime())) return ''
  try { return dateFormat('en-GB', { hour: '2-digit', minute: '2-digit' }).format(date) } catch { return '' }
}

function Dot({ tone }) {
  return <span className={`ws-dot is-${tone || 'quiet'}`} aria-hidden="true" />
}

function BenchItem({ item }) {
  return (
    <article className={`ws-card is-${item.tone || 'quiet'}`}>
      <div className="ws-card-top">
        <span className="ws-stage"><Dot tone={item.tone} />{item.stage}</span>
        {item.when ? <time>{item.when}</time> : null}
      </div>
      <h3>{item.title}</h3>
      {item.noticed ? <p className="ws-noticed">{item.noticed}</p> : null}
      {item.reason ? <p className="ws-reason">{item.reason}</p> : null}
      {item.can_see_card ? (
        <div className="ws-card-actions">
          <button type="button" className="ws-btn" onClick={openNeeds}>Open Needs you</button>
          <span className="ws-note">Hax has put the card there. Your yes or no stays in Needs you.</span>
        </div>
      ) : null}
    </article>
  )
}

function UseItem({ item, check, onTry }) {
  const tests = Array.isArray(item.tests) ? item.tests : []
  return (
    <article className="ws-card is-good ws-use-card">
      <div className="ws-card-top">
        <span className="ws-stage"><Dot tone="good" />In use</span>
      </div>
      <h3>{item.title}</h3>
      {item.noticed ? <p className="ws-noticed">{item.noticed}</p> : null}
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
      <div className="ws-try-row">
        <button type="button" className="ws-btn ws-try-btn" onClick={() => onTry(item.key)} disabled={Boolean(check?.loading)}>{check?.loading ? 'Checking...' : 'Check it again'}</button>
        <span className="ws-note">Uses a made-up example. Nothing in your search changes.</span>
      </div>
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
    </article>
  )
}

function HistoryItem({ item }) {
  return (
    <li className="ws-history-row">
      <Dot tone={item.tone} />
      <span className="ws-history-main"><b>{item.title}</b>{item.reason ? <small>{item.reason}</small> : null}</span>
      <span className="ws-history-stage">{item.stage}</span>
    </li>
  )
}

export function WorkshopPage() {
  const state = useV3()
  const data = state.data.workshop
  const error = state.errors?.workshop
  const [refreshing, setRefreshing] = useState(false)
  const [now, setNow] = useState(() => Date.now())
  const [askText, setAskText] = useState('')
  const [asked, setAsked] = useState(false)
  const [askError, setAskError] = useState('')
  const [asking, setAsking] = useState(false)
  const [tries, setTries] = useState({})

  // The bench is alive while the page is open. A light poll picks up a stage change; it never invents one.
  useEffect(() => {
    let stopped = false
    let timer = null
    const tick = async () => {
      if (!stopped) setRefreshing(true)
      try { await reloadV3(['workshop']) } catch { /* the store keeps the error for the page */ }
      if (stopped) return
      setRefreshing(false)
      setNow(Date.now())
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
    } catch (error) {
      setTries((old) => ({ ...old, [key]: { error: String(error?.message ?? 'It could not be checked just now.').replace(/^workshopOwner: /, '') } }))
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
    } catch (error) {
      setAskError(String(error?.message ?? 'Hax could not be reached just now.').replace(/^workshopOwner: /, ''))
    } finally { setAsking(false) }
  }
  const subtitle = 'What Hax is making for you, and what is already in use.'

  return (
    <V3Frame title="Workshop" sub={subtitle} place="workshop" pageClass="workshop-page"
      actions={<button type="button" className="ws-btn ws-head-action" onClick={openHax}><Icon name="chat" size={14} />Open Hax</button>}>
      <style>{CSS_WORKSHOP}</style>
      <div className="ws" aria-live="polite">
        <header className="ws-head">
          <div className="ws-head-copy">
            <div className="ws-kicker"><span className={`ws-live-dot${refreshing ? ' is-on' : ''}`} aria-hidden="true" />Live bench
              {stamp ? <span className="ws-updated">Updated {stamp}</span> : null}
            </div>
            <h2>Things Hax is making for your search</h2>
            <p>Watch the work move, see what is already in use, and open the card on Needs you when Hax asks for your yes.</p>
          </div>
          <div className="ws-counts" aria-label="Workshop counts">
            <button type="button" className="ws-count" onClick={() => globalThis.document?.getElementById?.('ws-bench')?.scrollIntoView?.({ behavior: 'smooth' })}>
              <b>{counts.bench}</b><span>on the bench</span>
            </button>
            <button type="button" className="ws-count" onClick={openNeeds}>
              <b>{counts.waiting}</b><span>waiting for you</span>
            </button>
            <button type="button" className="ws-count" onClick={() => globalThis.document?.getElementById?.('ws-use')?.scrollIntoView?.({ behavior: 'smooth' })}>
              <b>{counts.in_use}</b><span>in use</span>
            </button>
          </div>
        </header>

        {error ? (
          <div className="ws-error" role="alert">
            <p>The Workshop could not be read just now. Nothing has changed.</p>
            <button type="button" className="ws-btn" onClick={() => reloadV3(['workshop']).catch(() => {})}>Try again</button>
          </div>
        ) : null}

        {!view && !error ? (
          <div className="ws-empty"><p>Opening the workshop...</p></div>
        ) : null}

        {empty ? (
          <section className="ws-empty">
            <h3>The bench is quiet</h3>
            <p>Nothing has been made for your search yet. Ask Hax for something your search needs, and it will appear here as it is made.</p>
            <button type="button" className="ws-btn" onClick={openHax}><Icon name="chat" size={14} />Talk to Hax</button>
          </section>
        ) : null}

        {bench.length ? (
          <section className="ws-section" id="ws-bench">
            <div className="ws-section-head"><h3>On the bench</h3><p>Work Hax has asked for and the workshop is making or checking.</p></div>
            <div className="ws-grid">{bench.map((item) => <BenchItem key={item.key} item={{ ...item, when: whenWords(item.updated_at) }} />)}</div>
          </section>
        ) : null}

        {waiting.length ? (
          <section className="ws-section" id="ws-waiting">
            <div className="ws-section-head"><h3>Waiting for your yes</h3><p>The card is on Needs you. Hax presents it there, and your yes or no stays there.</p></div>
            <div className="ws-grid">{waiting.map((item) => <BenchItem key={item.key} item={{ ...item, when: whenWords(item.updated_at) }} />)}</div>
          </section>
        ) : null}

        {inUse.length ? (
          <section className="ws-section" id="ws-use">
            <div className="ws-section-head"><h3>In use</h3><p>What the workshop has made for your search, and what each one may do.</p></div>
            <div className="ws-grid">{inUse.map((item) => <UseItem key={item.key} item={item} check={tries[item.key]} onTry={checkItem} />)}</div>
          </section>
        ) : null}

        {history.length ? (
          <section className="ws-section" id="ws-history">
            <div className="ws-section-head"><h3>Recently finished</h3><p>Things that were not used, or could not be made, with the plain reason.</p></div>
            <ul className="ws-history">{history.map((item) => <HistoryItem key={item.key} item={item} />)}</ul>
          </section>
        ) : null}

        <section className="ws-ask" aria-label="Ask Hax for something new">
          <div className="ws-ask-copy">
            <h3>Need something for your search?</h3>
            <p>Tell Hax in your own words. Hax decides whether something should be made, and the work will appear on the bench above. You do not choose a kind or a tool.</p>
          </div>
          <form className="ws-ask-form" onSubmit={ask}>
            <label htmlFor="ws-ask-text" className="ws-sr">What do you need Hax to look at?</label>
            <input id="ws-ask-text" type="text" value={askText} onChange={(e) => setAskText(e.target.value)} maxLength={2000} placeholder="For example: ask me before contacting any recruiter" disabled={asking} />
            <button type="submit" className="ws-btn ws-ask-btn" disabled={asking || !askText.trim()}>{asking ? 'Sending...' : 'Ask Hax'}</button>
          </form>
          {asked ? <p className="ws-ask-ok" role="status">Hax has it. <button type="button" className="ws-link" onClick={openHax}>Open Hax to see the reply</button></p> : null}
          {askError ? <p className="ws-ask-error" role="alert">{askError}</p> : null}
        </section>
        <footer className="ws-foot">
          <span>Hax still presents every Yes or No card on Needs you.</span>
        </footer>
      </div>
    </V3Frame>
  )
}

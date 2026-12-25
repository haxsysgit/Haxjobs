// Plan 054, the core: the notice in the left column while Hax is limited, and Parts of HaxJobs in Settings.
import React, { useEffect, useState } from 'react'
import { Icon } from './icons.jsx'
import { openSettings, readParts, useV3 } from './store.js'
import { retryPart } from '../live.js'
import { partsView } from '../parts.js'

/** In the left column, so it is in sight in every place and in the chat. It stays until the part works again. */
export function PartsNotice({ wide = true }) {
  const state = useV3()
  useEffect(() => {
    readParts()
    const timer = setInterval(() => { if (!document.hidden) readParts() }, 20_000)
    return () => clearInterval(timer)
  }, [])
  const view = partsView(state.parts)
  if (!view?.tell) return null
  return (
    <div role="status"><button type="button" className="v3-limited" onClick={() => openSettings('parts')} title={view.means} aria-label={`${view.says}. ${view.means} See what is wrong`}>
      <Icon name="shield" size={16} />
      {wide === false ? null : <span><b>{view.says}</b><span>{view.short} See what is wrong</span></span>}
    </button></div>
  )
}

export function PartsSection({ state, navigate }) {
  const [busy, setBusy] = useState(null)
  const [said, setSaid] = useState(null)
  const [open, setOpen] = useState(null)
  useEffect(() => { readParts() }, [])
  const view = partsView(state.parts)
  const previous = state.data.about?.version?.previous
  if (!view) return <p className="hjs-hint" role="status">{state.partsError ? 'HaxJobs could not say how its parts are doing. Start HaxJobs again to see.' : 'Looking at the parts.'}</p>
  const retry = async (part) => {
    setBusy(part.id); setSaid(null)
    try {
      const now = await retryPart(part.id)
      setSaid(now.state === 'working' ? `${part.label} is working again.` : `${part.label} still does not work.`)
    } catch (e) { setSaid(`${part.label} could not be tried again: ${e.message}`) }
    await readParts()
    setBusy(null)
  }
  return (
    <>
      <div className={`hjs-parts-now${view.limited ? ' limited' : ''}`} data-setting="parts-now">
        <b>{view.says}</b>
        <p>{view.means}</p>
      </div>
      <p className="hjs-parts-said" role="status" aria-live="polite">{said}</p>
      {view.wrong.map((p) => (
        <div className="hjs-row" key={p.id} data-part={p.id}>
          <div className="hjs-row-main">
            <div className="hjs-row-title"><b>{p.label}</b><span className="hjs-badge">Not working</span></div>
            <p>{p.lost}</p>
            <p>{p.why}</p>
          </div>
          {p.canRetry ? <div className="hjs-row-control"><button type="button" className="hjs-btn" disabled={busy !== null} onClick={() => retry(p)}>{busy === p.id ? 'Trying' : 'Try it again'}</button></div> : null}
        </div>
      ))}
      {view.wrong.length && previous ? (
        <div className="hjs-row"><div className="hjs-row-main"><div className="hjs-row-title"><b>Go back to version {previous.number}</b></div><p>If trying again does not help, the version before this one is still here.</p></div>
          <div className="hjs-row-control"><button type="button" className="hjs-btn" onClick={() => navigate('desktop')}>See versions</button></div></div>
      ) : null}
      <div className="hjs-parts" data-setting="parts-all">
        {view.groups.map((g) => (
          <div key={g.kind} className="hjs-parts-kind">
            <button type="button" aria-expanded={open === g.kind} onClick={() => setOpen(open === g.kind ? null : g.kind)}>
              <span><b>{g.name}</b><span>{g.what}</span></span>
              <span className="n">{g.count}</span>
              <Icon name="chev" size={14} className={open === g.kind ? 'is-up' : ''} />
            </button>
            {open === g.kind ? <ul>{g.parts.map((p) => <li key={p.id} className={p.ok ? '' : 'bad'}>{p.label}{p.ok ? null : <em>Not working</em>}</li>)}</ul> : null}
          </div>
        ))}
      </div>
    </>
  )
}

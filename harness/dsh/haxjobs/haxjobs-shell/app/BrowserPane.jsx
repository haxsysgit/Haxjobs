import React, { useEffect, useState } from 'react'
import { Icon } from './proto/Icon.jsx'

/** The same page Hax is driving, as a picture: read-only, refreshed, with the page's address. */
export function BrowserPane({ onClose }) {
  const [shot, setShot] = useState(null)
  const [error, setError] = useState(null)
  const [at, setAt] = useState(null)
  useEffect(() => {
    let live = true
    let timer = null
    const read = async () => {
      try {
        const r = await fetch('/haxjobs/browser', { headers: { accept: 'application/json' }, cache: 'no-store' })
        const b = await r.json().catch(() => null)
        if (!live) return
        if (b?.ok) { setShot(b); setError(null); setAt(new Date()) } else { setShot(null); setError(b?.error ?? 'The browser is not open.') }
      } catch (e) { if (live) setError(String(e?.message ?? e)) }
      finally { if (live) timer = setTimeout(read, 1600) }
    }
    read()
    return () => { live = false; clearTimeout(timer) }
  }, [])
  return (
    <aside className="hx-browser" aria-label="Hax's browser">
      <header className="hx-browser-head">
        <span className="hx-browser-title"><Icon name="aside" size={16} /> Hax&apos;s browser</span>
        <span className="grow" />
        <button className="hx-icon-btn" aria-label="Close the browser" onClick={onClose}>✕</button>
      </header>
      <div className="hx-browser-bar">
        <span className="ellipsis">{shot?.page?.url ?? error ?? 'Waiting for a page…'}</span>
        {shot?.page?.url ? <button className="link" onClick={() => globalThis.open?.(shot.page.url, '_blank', 'noopener')}>Open</button> : null}
      </div>
      <div className="hx-browser-body">
        {shot?.image ? <img src={shot.image} alt={`The page Hax is on: ${shot.page?.host ?? ''}`} /> : <p className="hx-browser-empty">{error ?? 'Hax has not opened a page yet.'}</p>}
      </div>
      <footer className="hx-browser-foot">{at ? `Updated ${at.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}` : 'Read only'}</footer>
    </aside>
  )
}

import React, { useEffect, useState } from 'react'
import { schemeOf } from './look.js'
import { loadMorning } from './live.js'
import { MORNING_OPEN_EVENT, shapeMorning } from './morning.js'
import CSS_MORNING from './morning.css'

const REFRESH_MS = 15000

function openForYou() {
  try { globalThis.dispatchEvent?.(new Event(MORNING_OPEN_EVENT)) } catch {}
}

/**
 * Plan 032 S3: one morning row in DSH's chat. The event carries only the morning's id; the row reads
 * GET /haxjobs/read?q=morning&id=<id> (live on mount, focus and a gentle interval) and draws only that read. A failed
 * refresh replaces the old data with the error, never leaving stale data on screen.
 */
export function MorningNode({ node, useTheme }) {
  const id = typeof node?.data?.id === 'string' ? node.data.id : ''
  const theme = schemeOf(useTheme)
  const [state, setState] = useState({ status: 'loading', data: null, error: null })
  const [didOpen, setDidOpen] = useState(false)

  useEffect(() => {
    setDidOpen(false)
    if (!id) {
      setState({ status: 'error', data: null, error: 'This morning has no day id.' })
      return undefined
    }
    let live = true
    setState({ status: 'loading', data: null, error: null })
    const load = async () => {
      try {
        const read = await loadMorning(id)
        if (!live) return
        if (read && typeof read === 'object' && typeof read.error === 'string' && read.error.trim()) {
          setState({ status: 'error', data: null, error: read.error.trim() })
          return
        }
        setState({ status: 'ready', data: shapeMorning(read), error: null })
      } catch (error) {
        if (live) setState({ status: 'error', data: null, error: String(error?.message ?? error) })
      }
    }
    load()
    const onFocus = () => { load() }
    const timer = setInterval(() => { load() }, REFRESH_MS)
    globalThis.addEventListener?.('focus', onFocus)
    return () => {
      live = false
      clearInterval(timer)
      globalThis.removeEventListener?.('focus', onFocus)
    }
  }, [id])

  const shaped = state.data
  const head = (
    <header className="hx-morning-head">
      <h3>Morning</h3>
      <time dateTime={id || undefined}>{id}{shaped?.when ? `, ${shaped.when}` : ''}</time>
    </header>
  )

  if (state.status === 'error') {
    return (
      <section className="hx-morning" data-theme={theme} aria-label="Morning">
        <style>{CSS_MORNING}</style>
        {head}
        <p className="hx-morning-error" role="alert">{state.error || 'The morning could not be read.'}</p>
      </section>
    )
  }
  if (state.status === 'loading' || !shaped) {
    return (
      <section className="hx-morning" data-theme={theme} aria-label="Morning">
        <style>{CSS_MORNING}</style>
        {head}
        <p className="hx-morning-note" role="status">Reading the morning…</p>
      </section>
    )
  }

  const needs = shaped.needs
  const counts = [
    ['Found', shaped.came_in.found],
    ['Worth it', shaped.came_in.worth_it],
    ['Put aside', shaped.came_in.put_aside],
  ]
  const standing = [
    ['Waiting', shaped.standing.waiting],
    ['Replied', shaped.standing.replied],
    ['To send', shaped.standing.to_send],
  ].filter(([, value]) => value !== null)

  return (
    <section className="hx-morning" data-theme={theme} aria-label="Morning">
      <style>{CSS_MORNING}</style>
      {head}
      {shaped.text ? <p className="hx-morning-text">{shaped.text}</p> : null}

      {shaped.came_in.has ? (
        <section className="hx-morning-sec" aria-label="Came in">
          <h4>Came in</h4>
          <dl className="hx-morning-counts">
            {counts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
          </dl>
          {shaped.came_in.replies.length ? (
            <ul className="hx-morning-list">
              {shaped.came_in.replies.map((reply, i) => (
                <li key={`${reply.app_id ?? 'reply'}-${i}`}>
                  {reply.kind_label ? <span className="hx-morning-kind">{reply.kind_label}</span> : null}
                  <span className="hx-morning-reply">{reply.text || reply.company}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      ) : null}

      {shaped.did.items.length ? (
        <section className="hx-morning-sec" aria-label="What I did">
          {shaped.did.long ? (
            <button type="button" className="hx-morning-fold" aria-expanded={didOpen} onClick={() => setDidOpen((v) => !v)}>
              <span className="hx-morning-fold-mark" aria-hidden="true">{didOpen ? '▾' : '▸'}</span>
              <span>{shaped.did.foldLabel}</span>
            </button>
          ) : <h4>{shaped.did.foldLabel}</h4>}
          {!shaped.did.long || didOpen ? (
            <ul className="hx-morning-list">
              {shaped.did.items.map((item, i) => (
                <li key={`did-${i}`}><span className="hx-morning-did-text">{item.text}</span></li>
              ))}
            </ul>
          ) : null}
        </section>
      ) : null}

      {needs.length ? (
        <section className="hx-morning-sec" aria-label="Needs you">
          <h4>Needs you</h4>
          <ul className="hx-morning-list">
            {needs.map((need) => (
              <li key={need.id} className={`hx-morning-need${need.settled ? ' is-settled' : ''}`}>
                <span className="hx-morning-need-title">{need.title}</span>
                {need.settled ? (
                  <span className="hx-morning-need-state">
                    {'Settled'}{need.settled_by ? ` by ${need.settled_by}` : ''}{need.settled_when ? `, ${need.settled_when}` : ''}
                  </span>
                ) : (
                  <button type="button" className="hx-morning-link" onClick={openForYou}>For you</button>
                )}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {standing.length ? (
        <section className="hx-morning-sec" aria-label="Standing">
          <h4>Standing</h4>
          <div className="hx-morning-standing">
            {standing.map(([label, value]) => (
              <span key={label}>{label} <strong>{value}</strong></span>
            ))}
          </div>
        </section>
      ) : null}

      {shaped.summary && shaped.summary !== shaped.text ? <p className="hx-morning-summary">{shaped.summary}</p> : null}
    </section>
  )
}

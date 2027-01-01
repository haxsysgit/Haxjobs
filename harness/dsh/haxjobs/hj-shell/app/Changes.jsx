// Plan 047: the What changed list under a turn (the drawing the owner picked, A): one row for each thing that really
// changed, each opening the thing itself. Plan 059 puts it in the Kimi record card with the real outcome and Recorded chip.
import React, { useState } from 'react'
import { pageStyle } from './page-style.js'
import { Icon } from './v3/icons.jsx'
import { goPlace, openJob, openPerson, setYouTab } from './v3/store.js'
import CSS from './changes.css'

const SHOWN = 5

function follow(go) {
  if (!go) return
  if (go.type === 'job') openJob(go.appId)
  else if (go.type === 'person') openPerson(go.id)
  else if (go.type === 'you') { setYouTab('model'); goPlace('hj-you') }
  else if (go.type === 'needs') { try { globalThis.dispatchEvent?.(new Event('haxjobs:open-needs')) } catch { /* ignore */ } }
  else if (go.type === 'place') goPlace(go.key)
}

export function ChangeList({ rows }) {
  const [all, setAll] = useState(false)
  const [closed, setClosed] = useState(false)
  if (!rows?.length || closed) return null
  pageStyle('hj-changes-css', CSS)
  const shown = all ? rows : rows.slice(0, SHOWN)
  return (
    <section className="hj-changes" aria-label="What changed in your search">
      <header>
        <div className="hj-changes-head">
          <div className="hj-changes-top"><span className="hj-changes-kind">Record<i aria-hidden="true">·</i>Hax</span><span className="hj-changes-status"><Icon name="check" size={12} />Recorded</span></div>
          <b className="hj-changes-title">{rows.length === 1 ? rows[0].title : 'What changed'}</b>
          {rows.length > 1 ? <span className="hj-changes-count">{rows.length} things changed</span> : null}
        </div>
        <span className="hj-changes-head-actions">
          <button type="button" onClick={() => goPlace('hj-desk')}>See all work</button>
          <button type="button" className="hj-changes-close" onClick={() => setClosed(true)} aria-label="Close this change summary"><Icon name="close" size={14} /></button>
        </span>
      </header>
      <ul>
        {shown.map((row) => (
          <li key={row.key}>
            <button type="button" className="hj-change" onClick={() => follow(row.go)} disabled={!row.go}>
              <Icon name={row.icon} size={15} />
              <span className="hj-change-what">
                <span className="hj-change-title">{row.title}</span>
                {row.detail ? <span className="hj-change-detail">{row.detail}</span> : null}
              </span>
              <span className={`hj-change-tag is-${row.tone}`}>{row.tag}</span>
            </button>
          </li>
        ))}
      </ul>
      {rows.length > SHOWN ? <button type="button" className="hj-changes-more" onClick={() => setAll((v) => !v)}>{all ? 'Show fewer' : `Show ${rows.length - SHOWN} more`}</button> : null}
    </section>
  )
}

// Plan 033 UI-5: one header for the You panes that open as libraries (Documents, Credentials, Connectors). The same
// eyebrow, title, one-line note and action position, so moving between tabs does not change the rhythm of the page.
import React from 'react'
import CSS_PANE from './pane.css'

export function PaneHeader({ eyebrow = 'Your folder', title, sub = '', action = null }) {
  return (
    <header className="pane-head">
      <style>{CSS_PANE}</style>
      <div className="pane-head-main">
        <div className="pane-eyebrow">{eyebrow}</div>
        <h2 className="pane-title">{title}</h2>
        {sub ? <p className="pane-sub">{sub}</p> : null}
      </div>
      {action ? <div className="pane-head-act">{action}</div> : null}
    </header>
  )
}

export default PaneHeader

// Plan 047: a teammate's message at the top of the turn it started (`conversation.chat.node`, key `turn-trigger`). It
// sits on the left like the rest of the team's words, so it never looks like something the person said.
import React from 'react'
import { pageStyle } from './page-style.js'
import { triggerView } from './team-mail.js'
import CSS_TEAM_MAIL from './team-mail.css'

export function TriggerNode({ node }) {
  const [open, setOpen] = React.useState(false)
  const view = triggerView(node?.data)
  pageStyle('hj-team-mail-css', CSS_TEAM_MAIL)
  if (!view) return null
  if (view.card) {
    return (
      <section className="hj-tmail" aria-label={view.head}>
        <p className="hj-tmail-head"><b>{view.head}</b>{view.about ? <span>{view.about}</span> : null}</p>
        <p className="hj-tmail-said">{view.said}</p>
      </section>
    )
  }
  if (!view.detail) return <p className="hj-tmail-line">{view.line}</p>
  return (
    <div className="hj-tmail-line">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>{view.line} {open ? '▴' : '▾'}</button>
      {open ? <p className="hj-tmail-detail">{view.detail}</p> : null}
    </div>
  )
}

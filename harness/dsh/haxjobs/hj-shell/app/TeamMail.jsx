// Plan 047: a teammate's message at the top of the turn it started (`conversation.chat.node`, key `turn-trigger`).
// Plan 059: the real team card. It shows the real sender, kind, role and words, and opens the agent's chat or the desk.
import React from 'react'
import { pageStyle } from './page-style.js'
import { triggerView } from './team-mail.js'
import { useV3, goPlace } from './v3/store.js'
import { Bot } from './Bot.jsx'
import { Mark } from './v3/icons.jsx'
import { agentPlace, calledName } from './agent-chats.js'
import CSS_TEAM_MAIL from './team-mail.css'

const STATE = { message: 'Message', given: 'Handover', offered: 'Offer' }

export function TriggerNode({ node }) {
  const [open, setOpen] = React.useState(false)
  const v3 = useV3()
  const view = triggerView(node?.data)
  pageStyle('hj-team-mail-css', CSS_TEAM_MAIL)
  if (!view) return null
  if (view.card) {
    const agents = Array.isArray(v3?.data?.team?.agents) ? v3.data.team.agents : []
    const agent = agents.find((a) => a && a.state !== 'removed' && calledName(a) === view.from)
    const isHax = String(view.from).toLowerCase() === 'hax'
    const openChat = () => {
      if (agent) goPlace(agentPlace(agent.id))
      else if (isHax) goPlace('hj-hax')
      else goPlace('hj-team')
    }
    const chatLabel = agent ? `Open ${calledName(agent)}'s chat` : isHax ? "Open Hax's chat" : 'Open Team'
    const saidLabel = view.what === 'given' ? 'What was handed over' : view.what === 'offered' ? 'What is offered' : 'What was said'
    const roleLine = agent ? [agent.role, agent.state === 'paused' ? 'Paused by you' : 'Active'].filter(Boolean).join(' · ') : isHax ? 'Your employment adviser' : 'Your team'
    return (
      <section className="hj-tmail" aria-label={view.head}>
        <p className="hj-tmail-top"><span>Teammate message<i aria-hidden="true">·</i>{view.from}</span><span className="hj-tmail-state">{STATE[view.what] ?? 'Message'}</span></p>
        <h3 className="hj-tmail-title">{view.head}</h3>
        <div className="hj-tmail-byline">{agent ? <Bot agent={agent} size={28} /> : <Mark size={28} />}<span><strong>{view.from}</strong>{roleLine ? <small>{roleLine}</small> : null}</span></div>
        <dl className="hj-tmail-handover">
          {view.about ? <div><dt>About</dt><dd>{view.about}</dd></div> : null}
          <div><dt>{saidLabel}</dt><dd>{view.said}</dd></div>
        </dl>
        <div className="hj-tmail-acts">
          <button type="button" onClick={openChat}>{chatLabel}</button>
          <button type="button" className="quiet" onClick={() => goPlace('hj-desk')}>Under the desk</button>
        </div>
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

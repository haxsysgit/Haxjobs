// Plan 047: an agent's face on the page. See bots.js for the drawing.
import React, { useMemo } from 'react'
import { botSvg, toneVars } from './bots.js'
import { calledName } from './agent-chats.js'
import { Mark } from './v3/icons.jsx'

/** Hax's own mark for Hax, a bot for anyone else. */
export function Bot({ agent, size = 28, mood = 'open' }) {
  const hax = !agent || agent.id === 'hax'
  const svg = useMemo(() => (hax ? '' : botSvg({ look: agent.look, tone: agent.tone, mood, size })), [hax, agent?.look, agent?.tone, mood, size])
  if (hax) return <Mark size={size} />
  return <span className={`hj-bot is-${mood}`} aria-hidden="true" style={{ display: 'inline-block', flex: 'none', width: size, height: size, lineHeight: 0 }} dangerouslySetInnerHTML={{ __html: svg }} />
}

/** The agent that has something: its bot, and its name where there is room. Nothing when Hax has it. */
export function Who({ agent, named = false }) {
  if (!agent) return null
  return <span className="who" style={toneVars(agent)} title={`${calledName(agent)} has this`}><Bot agent={agent} size={16} />{named ? <span>{calledName(agent)}</span> : <span className="who-sr">{calledName(agent)}</span>}</span>
}
/** A row in the agent's colour: a stripe down its left edge. */
export const whoRow = (agent) => (agent ? { 'data-who': agent.id, style: toneVars(agent) } : {})

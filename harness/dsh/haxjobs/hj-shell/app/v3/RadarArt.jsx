// UI-2, 16 December 2026: the For you hero's search radar. Concentric orbits around the Hax mark, a slow sweep and
// real tokens: the newest employer marks, People, Mail, Watch and Notifications, each a live count from the reads.
// Pure CSS/SVG motion; everything stops under prefers-reduced-motion.
import React from 'react'
import { Icon, Mark } from './icons.jsx'

const SLOTS = [
  { x: 13, y: 27 }, { x: 29, y: 14 }, { x: 80, y: 19 }, { x: 91, y: 51 },
  { x: 74, y: 73 }, { x: 24, y: 73 }, { x: 8, y: 55 },
]

function Token({ token, slot, index, onOpen }) {
  const label = token.type === 'role'
    ? `${token.label} · ${token.name}, ${token.note}`
    : `${token.note}: ${token.count}`
  return (
    <button type="button" className={`radar-token tone-${token.tone} type-${token.type}`}
      style={{ left: `${slot.x}%`, top: `${slot.y}%`, '--radar-i': index }}
      onClick={() => onOpen?.(token.link)}
      aria-label={label} title={label}>
      <span className="radar-token-mark" aria-hidden="true">
        {token.type === 'role' ? token.initials : <Icon name={token.icon} size={13} />}
      </span>
      {token.type === 'role' ? null : <span className="radar-token-count">{token.count}</span>}
      <span className="radar-tip" aria-hidden="true">{token.type === 'role' ? token.label : `${token.label} · ${token.count}`}</span>
    </button>
  )
}

export function RadarArt({ tokens = [], needsCount = 0, urgent = 0, onOpen, onNeeds, onNotifications }) {
  const visible = tokens.slice(0, SLOTS.length)
  return (
    <div className="hub-radar" role="group" aria-label="Your search in orbit">
      <svg className="radar-svg" viewBox="0 0 360 320" aria-hidden="true">
        <defs>
          <radialGradient id="radarHalo" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="var(--blue)" stopOpacity=".22" />
            <stop offset="58%" stopColor="var(--blue)" stopOpacity=".06" />
            <stop offset="100%" stopColor="var(--blue)" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="radarSweep" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="var(--blue)" stopOpacity=".34" />
            <stop offset="100%" stopColor="var(--blue)" stopOpacity="0" />
          </linearGradient>
        </defs>
        <circle cx="180" cy="160" r="150" fill="url(#radarHalo)" />
        <g className="radar-grid">
          <circle cx="180" cy="160" r="138" />
          <circle cx="180" cy="160" r="98" />
          <circle cx="180" cy="160" r="58" />
          <path d="M180 22v276M42 160h276" />
          <path d="M82 62l196 196M278 62L82 258" opacity=".55" />
        </g>
        <g className="radar-sweep" style={{ transformOrigin: '180px 160px' }}>
          <path d="M180 160 L180 22 A138 138 0 0 1 290.6 80.2 Z" fill="url(#radarSweep)" />
        </g>
        <g className="radar-sparkles">
          <circle cx="86" cy="88" r="2.2" />
          <circle cx="278" cy="110" r="1.8" />
          <circle cx="236" cy="246" r="2" />
          <circle cx="116" cy="236" r="1.6" />
          <circle cx="300" cy="174" r="1.5" />
        </g>
      </svg>
      <div className="radar-core" aria-hidden="true">
        <span className="radar-pulse" />
        <span className="radar-pulse delay" />
        <Mark size={56} />
      </div>
      {visible.map((token, i) => <Token key={token.id} token={token} slot={SLOTS[i]} index={i} onOpen={onOpen} />)}
      <div className="radar-readout">
        {needsCount > 0 ? (
          <button type="button" className="radar-readout-btn is-urgent" onClick={onNeeds}
            aria-label={`${needsCount} ${needsCount === 1 ? 'thing needs' : 'things need'} you${urgent ? `, ${urgent} urgent` : ''}. Open Needs you.`}>
            <span className="hub-dot-red" aria-hidden="true" />
            <b>{needsCount}</b>
            <span>{needsCount === 1 ? 'thing needs' : 'things need'} you</span>
            {urgent ? <em>{urgent} urgent</em> : null}
          </button>
        ) : (
          <button type="button" className="radar-readout-btn is-clear" onClick={onNotifications} aria-label="All clear. Open Notifications.">
            <span className="radar-clear-dot" aria-hidden="true" />
            <span>All clear</span>
          </button>
        )}
      </div>
    </div>
  )
}

export default RadarArt

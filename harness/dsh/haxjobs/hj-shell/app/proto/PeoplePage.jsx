import React from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { people } from '../data.js'

const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

/** The people Hax has found, by company; each company opens its thread. */
export function PeoplePage() {
  const nav = useNavigate()
  const byCo = Object.entries(people.reduce((m, p) => ((m[p.company] ??= []).push(p), m), {}))
  return (
    <div className="hx-list">
      <div className="hx-list-head"><h1>Network</h1><span className="hx-side-count">{people.length}</span></div>
      {byCo.map(([co, ps], i) => (
        <motion.button key={co} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03 }} className="hx-list-main hx-list-row" onClick={() => nav(`/p/${slug(co)}`)}>
          <span className="hx-tile">{co[0]}</span>
          <span className="hx-side-text">
            <span className="hx-side-line ellipsis">{co}</span>
            <span className="hx-side-sub ellipsis">{ps.map((p) => p.role).join(', ')}</span>
          </span>
          <span className="hx-side-meta">{ps.length}</span>
        </motion.button>
      ))}
    </div>
  )
}

import React from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { LinePage } from './LinePage.jsx'
import { ListPage } from './ListPage.jsx'
import { lines, lineOf, decisions } from '../data.js'
import { lists } from './threads.js'

/** Every role in one place. The lines of work the model says you fit are tabs here, with Saved and Bin after them. */
export function RolesPage() {
  const { tab } = useParams()
  const nav = useNavigate()
  const live = lines.filter((l) => l.roles.length || decisions.some((d) => lineOf(d.role) === l.id))
  const current = tab ?? live[0]?.id
  const tabs = [...live.map((l) => ({ id: l.id, name: l.name, n: l.roles.length })), { id: 'saved', name: 'Saved', n: lists.saved.rows.length, shelf: true }, { id: 'bin', name: 'Bin', n: lists.bin.rows.length, shelf: true }]
  return (
    <div className="hx-list">
      <div className="hx-list-head"><h1>Roles</h1></div>
      <div className="hx-tabs" role="tablist">
        {tabs.map((t) => (
          <button key={t.id} role="tab" aria-selected={current === t.id} className={`hx-tab ${current === t.id ? 'on' : ''} ${t.shelf ? 'shelf' : ''}`} onClick={() => nav(`/roles/${t.id}`)}>
            {current === t.id && <motion.span layoutId="roletab" className="hx-tab-pill" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />}
            <span style={{ position: 'relative' }}>{t.name} <span className="hx-side-count">{t.n}</span></span>
          </button>
        ))}
      </div>
      <AnimatePresence mode="wait">
        <motion.div key={current} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}>
          {current === 'saved' || current === 'bin' ? <ListPage id={current} bare /> : <LinePage id={current} bare />}
        </motion.div>
      </AnimatePresence>
    </div>
  )
}

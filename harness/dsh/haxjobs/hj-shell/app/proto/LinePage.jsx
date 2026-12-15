import React, { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { Card } from './Thread.jsx'
import { today } from './threads.js'
import { lines, lineOf, decisions, people } from '../data.js'

/** One line of work: what needs you in it, its roles newest first, and the people at those companies. */
export function LinePage({ id: given, bare }) {
  const { id: param } = useParams()
  const id = given ?? param
  const nav = useNavigate()
  const [all, setAll] = useState(false)
  const line = lines.find((l) => l.id === id)
  if (!line) return <div className="hx-list"><p className="hx-say">That line of work isn't here.</p></div>
  const cards = today.items.filter((it) => it.kind === 'card' && decisions.some((d) => d.id === it.id && lineOf(d.role) === id))
  const companies = new Set(line.roles.map((r) => r.company))
  const folk = [...new Set(people.filter((p) => companies.has(p.company)).map((p) => p.company))]
  const rows = all ? line.roles : line.roles.slice(0, 8)
  return (
    <div className={bare ? '' : 'hx-list'}>
      {!bare && <div className="hx-list-head"><h1>{line.name}</h1></div>}
      <div className="hx-stats">
        <span><b>{line.roles.length}</b> open roles</span>
        <span><b>{cards.length}</b> need you</span>
        <span><b>{folk.length}</b> {folk.length === 1 ? 'company' : 'companies'} with people</span>
      </div>
      {cards.length > 0 && <><div className="hx-time">Needs you</div>{cards.map((c) => <Card key={c.id} it={c} />)}</>}
      <div className="hx-time">Roles</div>
      {!line.roles.length && <p className="muted">Nothing open right now. Hax keeps looking.</p>}
      <AnimatePresence initial={false}>
        {rows.map((r, i) => (
          <motion.button key={r.app_id} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 8) * 0.02 }} className="hx-list-main hx-list-row" onClick={() => nav(`/t/${r.app_id}`)}>
            <span className="hx-tile">{r.company[0]}</span>
            <span className="hx-side-text">
              <span className="hx-side-line ellipsis">{r.company}</span>
              <span className="hx-side-sub ellipsis">{r.role}</span>
            </span>
            <span className="hx-side-meta">{new Date(r.first_seen_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</span>
          </motion.button>
        ))}
      </AnimatePresence>
      {line.roles.length > 8 && <button className="hx-side-more" style={{ paddingLeft: 10 }} onClick={() => setAll(!all)}>{all ? 'Fewer' : `Show all ${line.roles.length}`}</button>}
      {folk.length > 0 && <>
        <div className="hx-time">People</div>
        <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
          {folk.map((c) => <button key={c} className="btn small" onClick={() => nav(`/p/${c.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`)}>{c}</button>)}
        </div>
      </>}
    </div>
  )
}

import React, { useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { lists } from './threads.js'

const weekOf = (d) => {
  if (!d || Number.isNaN(Date.parse(d))) return 'Earlier'
  const days = Math.floor((Date.parse('2026-12-11') - Date.parse(d)) / 864e5)
  if (days < 7) return 'This week'
  if (days < 14) return 'Last week'
  return new Date(d).toLocaleDateString('en-GB', { month: 'long' })
}

/** A whole list behind the sidebar (Waiting to hear, Saved, Bin): search, grouped by when, one action per row. */
export function ListPage({ id: given, bare }) {
  const { id: param } = useParams()
  const id = given ?? param
  const nav = useNavigate()
  const list = lists[id]
  const [q, setQ] = useState('')
  const [gone, setGone] = useState({})
  const [toast, setToast] = useState(null)
  const rows = useMemo(() => (list?.rows ?? []).filter((r) => !gone[r.id] && (!q || `${r.title} ${r.sub}`.toLowerCase().includes(q.toLowerCase()))), [list, q, gone])
  if (!list) return <div className="hx-list"><p className="hx-say">That list isn't here.</p></div>
  const byWeek = [...rows].sort((a, b) => String(b.date ?? '').localeCompare(String(a.date ?? ''))).reduce((m, r) => ((m[weekOf(r.date)] ??= []).push(r), m), {})
  const act = (r) => {
    setGone({ ...gone, [r.id]: true })
    setToast({ r, text: `${r.title}: ${list.action === 'Bring back' ? 'brought back' : 'Hax is getting it ready'}` })
    setTimeout(() => setToast((t) => (t?.r === r ? null : t)), 3500)
  }
  return (
    <div className={bare ? '' : 'hx-list'}>
      <div className="hx-list-head">
        {!bare && <h1>{list.title}</h1>}
        <span className="hx-side-count">{rows.length}</span>
        <span className="grow" />
        <input className="hx-you-search" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} style={{ margin: 0, width: 220 }} />
      </div>
      {!rows.length && <p className="muted">{q ? 'Nothing matches.' : list.empty}</p>}
      {Object.entries(byWeek).map(([wk, rs]) => (
        <section key={wk}>
          <div className="hx-time">{wk}</div>
          <AnimatePresence initial={false}>
            {rs.map((r) => (
              <motion.div key={r.id} layout exit={{ opacity: 0, height: 0, x: 24 }} transition={{ duration: 0.2 }} className="hx-list-row">
                <button className="hx-list-main" onClick={() => nav(`/t/${r.id}`)}>
                  <span className="hx-tile">{r.title[0]}</span>
                  <span className="hx-side-text">
                    <span className="hx-side-line ellipsis">{r.title}</span>
                    <span className="hx-side-sub ellipsis">{r.sub}</span>
                  </span>
                  <span className="hx-side-meta">{r.track === 'hands' ? 'Hands-on' : 'Career'}</span>
                </button>
                {list.action && <button className="btn small" onClick={() => act(r)}>{list.action}</button>}
              </motion.div>
            ))}
          </AnimatePresence>
        </section>
      ))}
      <AnimatePresence>
        {toast && (
          <motion.div className="hx-toast" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 12 }}>
            <span className="grow">{toast.text}</span>
            <button className="link" onClick={() => { const { [toast.r.id]: _, ...rest } = gone; setGone(rest); setToast(null) }}>Undo</button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

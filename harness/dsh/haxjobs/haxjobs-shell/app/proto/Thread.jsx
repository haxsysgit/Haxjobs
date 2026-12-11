import React, { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { Icon } from './Icon.jsx'
import { HaxMark } from './HaxMark.jsx'

const enter = { initial: { opacity: 0, y: 8 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.22, ease: [0.2, 0.7, 0.2, 1] } }

/** One thread: Hax's turn as rows you open, a live row while it works, and cards that shrink to receipts. */
export function Thread({ thread, onSend, onCard }) {
  const [extra, setExtra] = useState([])
  const end = useRef()
  useEffect(() => { setExtra([]) }, [thread.id])
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }) }, [extra.length, thread.id, thread.items.length])
  const send = (text) => {
    if (onSend) { onSend(text); return }
    setExtra((x) => [...x, { kind: 'you', text, key: Date.now() }, { kind: 'live', title: 'Looking into it', steps: ['Reading what you said', 'Checking your record', 'Working on it'], done: 'On it. I will tell you here when it is done.', key: Date.now() + 1 }])
  }
  return (
    <div className="hx-thread">
      <div className="hx-col">
        {thread.items.map((it, n) => <Item key={`${thread.id}-${n}`} it={it} n={n} onAnswer={onCard} />)}
        {extra.map((it) => <Item key={it.key} it={it} n={0} />)}
        <div ref={end} style={{ height: 1 }} />
      </div>
      <Composer onSend={send} />
    </div>
  )
}

function Item({ it, n, onAnswer }) {
  const delay = { ...enter, transition: { ...enter.transition, delay: Math.min(n, 12) * 0.03 } }
  if (it.kind === 'say') return <motion.p {...delay} className="hx-say" data-tell>{it.text}</motion.p>
  if (it.kind === 'time') return <motion.div {...delay} className="hx-time">{it.text}</motion.div>
  if (it.kind === 'you') return <motion.div {...enter} className="hx-you"><span>{it.text}</span></motion.div>
  if (it.kind === 'action') return <motion.div {...delay}><Action it={it} /></motion.div>
  if (it.kind === 'live') return <motion.div {...delay}><Live it={it} /></motion.div>
  if (it.kind === 'card') return <motion.div {...delay}><Card it={it} onAnswer={onAnswer} /></motion.div>
  return null
}

function Action({ it }) {
  const [open, setOpen] = useState(false)
  const nav = useNavigate()
  return (
    <div className={`hx-action ${open ? 'open' : ''}`}>
      <button className="hx-action-head" onClick={() => setOpen(!open)} aria-expanded={open}>
        <Icon name={it.icon} />
        <span className="grow">{it.text}</span>
        <motion.span animate={{ rotate: open ? 90 : 0 }} transition={{ duration: 0.18 }} className="hx-chev"><Icon name="chev" /></motion.span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div key="body" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.22, ease: [0.2, 0.7, 0.2, 1] }} style={{ overflow: 'hidden' }}>
            <div className="hx-action-body" data-tell>
              {it.body.kind === 'note' && <p>{it.body.text}</p>}
              {it.body.kind === 'fields' && it.body.rows.map(([k, v]) => <div className="hx-field" key={k}><span>{k}</span><span>{v}</span></div>)}
              {it.body.kind === 'list' && it.body.rows.slice(0, 8).map((r, i) => (
                <motion.button key={r.id} initial={{ opacity: 0, x: -4 }} animate={{ opacity: r.quiet ? 0.5 : 1, x: 0 }} transition={{ delay: i * 0.025 }} className="hx-listrow" onClick={() => r.to && nav(r.to)}>
                  <span className="ellipsis" style={{ width: 170 }}>{r.title}</span><span className="grow ellipsis muted">{r.sub}</span>
                </motion.button>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

/** Hax working right now: the step changes in place; when it finishes the row becomes an ordinary done row. */
function Live({ it }) {
  const [i, setI] = useState(0)
  const done = i >= it.steps.length
  useEffect(() => {
    if (done) return
    const t = setTimeout(() => setI(i + 1), 1300)
    return () => clearTimeout(t)
  }, [i, done])
  if (done) return <Action it={{ icon: 'check', text: it.done, body: { kind: 'fields', rows: it.steps.slice(1).map((s) => [s, 'Done']) } }} />
  return (
    <div className="hx-live">
      <HaxMark size={22} state="working" />
      <span className="hx-live-title">{it.title}</span>
      <span className="hx-live-step">
        <AnimatePresence mode="wait">
          <motion.span className="hx-scan" key={i} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.16 }}>{it.steps[i]}</motion.span>
        </AnimatePresence>
      </span>
      <span className="hx-live-bar"><motion.span animate={{ width: `${((i + 1) / it.steps.length) * 100}%` }} transition={{ duration: 0.5 }} /></span>
    </div>
  )
}

export function Card({ it, onAnswer }) {
  const [said, setSaid] = useState(null)
  const nav = useNavigate()
  const time = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
  return (
    <AnimatePresence mode="popLayout" initial={false}>
      {said ? (
        <motion.div key="receipt" layout initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} className="hx-receipt">
          <Icon name="check" /><span className="grow">{it.title}: {said}</span><span className="muted">{time}</span>
          <button className="link" onClick={() => setSaid(null)}>Undo</button>
        </motion.div>
      ) : (
        <motion.div key="card" layout exit={{ opacity: 0, scale: 0.98, height: 0 }} transition={{ duration: 0.2 }} className="hx-card">
          <div className="row" style={{ marginBottom: 8 }}>
            <span className="dot" /><span className="label grow">{it.label}</span><span className="muted" style={{ fontSize: 13 }}>{it.when}</span>
          </div>
          <button className="hx-card-title" onClick={() => it.to && nav(it.to)} disabled={!it.to}>
            <span>{it.title}</span>{it.sub && <span className="muted">{it.sub}</span>}
          </button>
          <div className="row" style={{ gap: 8, marginTop: 14, flexWrap: 'wrap' }}>
            {it.answers.map((a, n) => (
              <motion.button whileTap={{ scale: 0.96 }} key={a} className={`btn small ${n === 0 ? 'primary' : n === it.answers.length - 1 ? 'quiet' : ''}`} onClick={() => { setSaid(a); onAnswer?.(it, a) }}>{a}</motion.button>
            ))}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

function Composer({ onSend }) {
  const [v, setV] = useState('')
  return (
    <form className="hx-composer" onSubmit={(e) => { e.preventDefault(); if (v.trim()) { onSend(v.trim()); setV('') } }}>
      <input value={v} onChange={(e) => setV(e.target.value)} placeholder="Tell Hax, or ask about anything" />
      <motion.button whileTap={{ scale: 0.92 }} className="hx-send" aria-label="Send" disabled={!v.trim()}><Icon name="up" /></motion.button>
    </form>
  )
}

import React, { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion, useMotionValue, useTransform, animate } from 'framer-motion'
import { Icon } from './Icon.jsx'
import { today, roleCards } from './threads.js'
import { lines } from '../data.js'
import { Markdown } from '../markdown.jsx'
import { continueLine, indentAt, outdentAt } from '../composer.js'

const enter = { initial: { opacity: 0, y: 8 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.22, ease: [0.2, 0.7, 0.2, 1] } }

/** One thread: Hax's turn as rows you open, a live row while it works, and cards that shrink to receipts. */
export function Thread({ thread, onSend, onCard, renderSlot }) {
  const [extra, setExtra] = useState([])
  const end = useRef()
  const col = useRef()
  useEffect(() => { setExtra([]) }, [thread.id])
  useEffect(() => { const c = col.current; if (c) c.scrollTop = c.scrollHeight }, [extra.length, thread.id, thread.items.length])
  const send = (text) => {
    if (onSend) { onSend(text); return }
    setExtra((x) => [...x, { kind: 'you', text, key: Date.now() }, { kind: 'live', title: 'Looking into it', steps: ['Reading your message'], key: Date.now() + 1 }])
  }
  return (
    <div className="hx-thread">
      <div className="hx-col" ref={col}>
        {thread.items.map((it, n) => <Item key={`${thread.id}-${n}`} it={it} n={n} onAnswer={onCard} onSend={send} activeDeck={n === thread.items.reduce((last, x, i) => (x.kind === 'view' && x.lang === 'deck' ? i : last), -1)} />)}
        {extra.map((it) => <Item key={it.key} it={it} n={0} />)}
        <div ref={end} style={{ height: 1 }} />
      </div>
      <Composer onSend={send} renderSlot={renderSlot} />
    </div>
  )
}

function Item({ it, n, onAnswer, onSend, activeDeck = true }) {
  const delay = { ...enter, transition: { ...enter.transition, delay: Math.min(n, 12) * 0.03 } }
  if (it.kind === 'say') return <motion.div {...delay} className="hx-say-wrap"><div className="hx-say" data-tell><Markdown text={it.text} /></div><MessageTools text={it.copyText} side="left" /></motion.div>
  if (it.kind === 'error') return <motion.div {...delay} className="hx-say hx-error" role="alert">{it.text}</motion.div>
  if (it.kind === 'time') return <motion.div {...delay} className="hx-time">{it.text}</motion.div>
  if (it.kind === 'you') return <motion.div {...enter} className="hx-you-wrap"><div className="hx-you"><span>{it.text}</span></div><MessageTools text={it.copyText} side="right" /></motion.div>
  if (it.kind === 'action') return <motion.div {...delay}><Action it={it} /></motion.div>
  if (it.kind === 'live') return <motion.div {...delay}><Live it={it} /></motion.div>
  if (it.kind === 'browser') return <motion.div {...delay}><BrowserView status={it.browser} /></motion.div>
  if (it.kind === 'view') return <motion.div {...delay}><FenceView it={it} onAnswer={onAnswer} onSend={onSend} active={activeDeck} /></motion.div>
  if (it.kind === 'deck') return <motion.div {...delay}><Deck cards={it.cards} onAnswer={onAnswer} /></motion.div>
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
              {it.body.kind === 'list' && it.body.rows.map((r, i) => <ToolRow key={r.id} row={r} nav={nav} delay={i * 0.02} />)}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

async function copyTextToClipboard(text) {
  try { await navigator.clipboard.writeText(text); return true } catch { /* fall back below */ }
  try {
    const box = document.createElement('textarea')
    box.value = text
    box.setAttribute('readonly', '')
    box.style.position = 'fixed'
    box.style.left = '-9999px'
    document.body.appendChild(box)
    box.select()
    const ok = document.execCommand('copy')
    box.remove()
    return ok
  } catch { return false }
}

function CopyButton({ text, label = 'Copy message' }) {
  const [done, setDone] = useState(false)
  const [failed, setFailed] = useState(false)
  const timer = useRef(null)
  if (!text) return null
  const copy = async () => {
    const ok = await copyTextToClipboard(String(text))
    setDone(ok)
    setFailed(!ok)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => { setDone(false); setFailed(false) }, 1600)
  }
  return (
    <button type="button" className={'hx-copy' + (done ? ' done' : '') + (failed ? ' failed' : '')} onClick={copy} aria-label={done ? 'Copied' : failed ? 'Could not copy' : label} title={done ? 'Copied' : failed ? 'Could not copy' : label}>
      <Icon name={done ? 'check' : 'copy'} size={14} />
    </button>
  )
}

function MessageTools({ text, side = 'left' }) {
  if (!text) return null
  return <div className={'hx-msg-tools ' + side}><CopyButton text={text} label={side === 'right' ? 'Copy your message' : 'Copy response'} /></div>
}

function ToolRow({ row, nav, delay = 0 }) {
  const [open, setOpen] = useState(false)
  const detail = String(row.detail ?? '').trim()
  return (
    <div className="hx-toolrow">
      <motion.button initial={{ opacity: 0, x: -4 }} animate={{ opacity: row.quiet ? 0.5 : 1, x: 0 }} transition={{ delay }} className="hx-listrow" onClick={() => detail ? setOpen(!open) : row.to && nav(row.to)}>
        <span className="ellipsis" style={{ width: 170 }}>{row.title}</span><span className="grow ellipsis muted">{row.sub}</span>
        {detail ? <span className={"hx-tool-chev" + (open ? " open" : "")}><Icon name="chev" /></span> : null}
      </motion.button>
      {open && detail ? <pre className="hx-tool-detail">{detail}</pre> : null}
    </div>
  )
}

/** Hax working right now: a spinning Hax, a real list of the steps this turn has taken, and a timer. */
function Live({ it }) {
  const [seconds, setSeconds] = useState(0)
  useEffect(() => {
    const t = setInterval(() => setSeconds((n) => n + 1), 1000)
    return () => clearInterval(t)
  }, [])
  const steps = (it.steps?.length ? it.steps : ['Reading your message']).slice(-6)
  return (
    <div className="hx-live">
      <div className="hx-live-mark" aria-hidden="true" />
      <div className="hx-live-copy">
        <div className="hx-live-head"><span className="hx-live-title">{it.title || 'Hax is working'}</span><span className="hx-live-time">{seconds}s</span></div>
        <div className="hx-live-steps">
          {steps.map((step, i) => {
            const last = i === steps.length - 1
            return <div key={`${step}-${i}`} className={`hx-live-step ${last ? 'now' : 'done'}`}><span className="hx-live-dot" /><span className="hx-live-word">{step}</span></div>
          })}
        </div>
      </div>
    </div>
  )
}


/** Today's Waiting for you cards as the prototype's deck: one card on top, the rest behind, swipe or press. */

/** What the extension is doing, as a compact view in Hax's turn: no picture, no second driver. */
export function BrowserView({ status }) {
  const [open, setOpen] = useState(status?.status === 'working' || status?.status === 'waiting' || status?.status === 'blocked' || status?.status === 'stopped')
  if (!status?.active) return null
  const label = status.status === 'working' ? 'Working' : status.status === 'waiting' ? 'Waiting for you' : status.status === 'blocked' ? 'Stopped' : status.status === 'stopped' ? 'Stopped by you' : 'Idle'
  const actions = [...(status.actions ?? [])].reverse().slice(0, 7)
  return (
    <div className={`hx-bview ${status.status}`}>
      <button type="button" className="hx-bview-head" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span className="dot" />
        <span className="hx-bview-title">Browser</span>
        <span className="hx-bview-host">{status.host || 'HaxJobs'}</span>
        <span className="grow" />
        <span className="hx-bview-state">{label}</span>
        <span className={`hx-chev${open ? ' open' : ''}`}><Icon name="chev" /></span>
      </button>
      <div className="hx-bview-now">{status.action?.label ?? 'No action yet'}{status.action?.detail ? <span className="muted"> · {status.action.detail}</span> : null}</div>
      {open ? (
        <div className="hx-bview-body">
          {status.page?.url ? <div className="hx-bview-page">{status.page.url}</div> : null}
          <div className="hx-bview-meta">
            <span>{status.human ? 'Human pace' : 'Fast pace'}</span>
            <span>{status.calls} calls</span>
            <span>{status.pages || 0} pages</span>
            {status.errors ? <span className="bad">{status.errors} errors</span> : null}
            {status.action?.ms != null ? <span>{status.action.ms}ms</span> : null}
          </div>
          <div className="hx-bview-actions">
            {actions.map((a, i) => (
              <div className="hx-bview-action" key={`${a.at}-${i}`}>
                <span className={`hx-bview-ok ${a.ok ? 'ok' : 'bad'}`} />
                <span className="hx-bview-action-label">{a.label}</span>
                {a.detail ? <span className="hx-bview-action-detail muted">{a.detail}</span> : null}
                <span className="grow" />
                <span className="muted">{a.ms != null ? `${a.ms}ms` : ''}</span>
                {a.error ? <span className="hx-bview-error">{a.error}</span> : null}
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  )
}

function FenceView({ it, onAnswer, onSend, active = true }) {
  const nav = useNavigate()
  const ids = String(it.code ?? '').split(/\s+/).filter((x) => /^\d{4}-\d{2}-\d{2}-/.test(x))
  if (it.lang === 'deck') {
    if (!active) return null
    // Only role cards go in the deck; a prompt such as the email reconnect card stays in the thread.
    const cards = (today.items ?? []).filter((x) => x.kind === 'card' && x.app_id)
    const chosen = !it.code || it.code === 'today' ? cards : cards.filter((x) => ids.includes(x.app_id) || ids.includes(x.id))
    return <Deck cards={chosen} onAnswer={onAnswer} />
  }
  if (it.lang === 'schedule') return null
  if (it.lang === 'role' || it.lang === 'roles') {
    const rows = roleCards(ids)
    if (!rows.length) return <pre className="hx-fence-code">{it.code}</pre>
    return <div className="hx-fence">{rows.map((r) => <button type="button" className="hx-fence-row" key={r.id} onClick={() => nav(r.to)}><span className="hx-fence-tile">{String(r.title || '?')[0]}</span><span className="hx-fence-main"><span className="hx-fence-title">{r.title}</span><span className="hx-fence-sub">{r.sub}</span></span><span className={`hx-fence-verdict ${String(r.verdict).toLowerCase()}`}>{r.verdict}</span></button>)}</div>
  }
  if (it.lang === 'choice') {
    const lines = String(it.code ?? '').split('\n').map((x) => x.trim()).filter(Boolean)
    const question = lines.find((x) => !x.startsWith('- ')) ?? ''
    const answers = lines.filter((x) => x.startsWith('- ')).map((x) => x.slice(2).trim())
    if (!answers.length) return <pre className="hx-fence-code">{it.code}</pre>
    return <div className="hx-fence hx-choice">{question ? <div className="hx-choice-q">{question}</div> : null}<div className="hx-choice-btns">{answers.map((a) => <button type="button" className="btn small" key={a} onClick={() => onSend?.(a)}>{a}</button>)}</div></div>
  }
  return <pre className="hx-fence-code">{it.code}</pre>
}

const DECK_KEY = 'haxjobs.deck.v2'
const dayKey = () => new Date().toISOString().slice(0, 10)
const readGone = () => {
  try { const all = JSON.parse(globalThis.localStorage?.getItem(DECK_KEY) ?? '{}'); return all[dayKey()] ?? {} } catch { return {} }
}
const writeGone = (gone) => {
  try { const all = JSON.parse(globalThis.localStorage?.getItem(DECK_KEY) ?? '{}'); all[dayKey()] = gone; globalThis.localStorage?.setItem(DECK_KEY, JSON.stringify(all)) } catch {}
}

export function Deck({ cards = [], onAnswer }) {
  const [gone, setGone] = useState(readGone)
  const [last, setLast] = useState(null)
  const left = cards.filter((c) => !gone[c.id])
  const answer = (it, choice) => {
    const next = { ...gone, [it.id]: true }
    setGone(next); writeGone(next)
    setLast({ it, label: choice?.label ?? String(choice) })
    onAnswer?.(it, choice)
  }
  return (
    <div className="hx-deck">
      <div className="dk">
        <AnimatePresence>
          {left.slice(0, 4).reverse().map((it, i, arr) => {
            const depth = arr.length - 1 - i
            return <DeckCard key={it.id} it={it} depth={depth} top={depth === 0} onAnswer={(choice) => answer(it, choice)} />
          })}
        </AnimatePresence>
        {!left.length && <div className="hx-deck-empty"><Icon name="check" /><span>That's all for now. I will bring the next one here.</span></div>}
      </div>
      <div className="hx-deck-foot">
        <span className="muted">{left.length ? `${left.length} waiting` : 'Waiting for you'}</span>
        <span className="grow" />
        {last ? <span className="hx-deck-receipt">{last.it.company ?? last.it.title ?? 'Card'}: {last.label}</span> : <span className="muted">Swipe right for the first answer, left for the second</span>}
      </div>
    </div>
  )
}

function DeckCard({ it, depth, top, onAnswer }) {
  const nav = useNavigate()
  const x = useMotionValue(0)
  const y = useMotionValue(0)
  const rotate = useTransform(x, [-240, 240], [-6, 6])
  const yes = useTransform(x, [30, 120], [0, 1])
  const no = useTransform(x, [-120, -30], [1, 0])
  const [peek, setPeek] = useState(false)
  const moved = useRef(false)
  const choices = (it.choices ?? it.answers ?? ['Open']).map((a) => (typeof a === 'string' ? { label: a } : a))
  const label = (a) => a?.label ?? String(a ?? '')
  const pick = (choice) => onAnswer?.(choice)
  useEffect(() => {
    if (!top) return undefined
    const k = (e) => { if (e.key === 'ArrowRight') pick(choices[0]); if (e.key === 'ArrowLeft') pick(choices[1] ?? choices[0]) }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  })
  return (
    <motion.div className="dk-slot" style={{ zIndex: 10 - depth, pointerEvents: top ? 'auto' : 'none' }}
      initial={{ scale: 0.94, opacity: 0, y: 16 }}
      animate={{ scale: 1 - depth * 0.035, opacity: 1 - depth * 0.14, y: depth * 10 }}
      transition={{ type: 'spring', stiffness: 380, damping: 32 }}>
      <motion.div className="dk-card" style={{ x, y, rotate }}
        drag={top} dragSnapToOrigin dragElastic={0.6}
        onDragStart={() => { moved.current = true }}
        onDragEnd={(e, info) => {
          if (info.offset.x > 110 || info.velocity.x > 600) pick(choices[0])
          else if (info.offset.x < -110 || info.velocity.x < -600) pick(choices[1] ?? choices[0])
          else animate(x, 0, { duration: 0.18 })
          setTimeout(() => { moved.current = false }, 50)
        }}
        onClick={() => { if (!moved.current && it.to) nav(it.to) }}
        onHoverStart={() => top && setPeek(true)} onHoverEnd={() => setPeek(false)}>
        <motion.span className="dk-tag yes" style={{ opacity: yes }}>{label(choices[0])}</motion.span>
        <motion.span className="dk-tag no" style={{ opacity: no }}>{label(choices[1] ?? choices[0])}</motion.span>
        <div className="row" style={{ marginBottom: 6 }}><span className="dot" /><span className="label grow">{it.label ?? 'Waiting for you'}</span><span className="muted" style={{ fontSize: 12, textAlign: 'right' }}>{it.posted_at || it.first_seen_at ? `Seen ${new Date(it.posted_at || it.first_seen_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}` : it.when}</span></div>
        <div className="dk-co">{it.company ?? it.title}{it.url ? <a className="dk-ext" href={it.url} target="_blank" rel="noreferrer noopener" onClick={(e) => e.stopPropagation()} aria-label="Open the advert"><Icon name="external" size={14} /></a> : null}</div>
        <div className="dk-role">{it.role ?? it.sub}</div>
        <div className="dk-meta">{it.score ? <span className="dk-score">{it.score}% fit</span> : null}{it.workplace ? <span>{it.workplace}</span> : null}{it.location ? <span>{it.location}</span> : null}{it.employment ? <span>{it.employment}</span> : null}{it.salary ? <span>{it.salary}</span> : null}{lines.find((l) => l.id === it.profile)?.name ? <span>{lines.find((l) => l.id === it.profile)?.name}</span> : null}</div>
        <AnimatePresence>
          {peek && (
            <motion.div className="dk-peek" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}>
              <div className="st-mini"><span>Why</span><span>{it.why || 'It matches work you have done'}</span></div>
            </motion.div>
          )}
        </AnimatePresence>
        <div className="dk-btns">
          {choices.slice(0, 2).map((choice, n) => <button key={label(choice)} className={`btn small ${n === 0 ? 'primary' : 'quiet'}`} onClick={(e) => { e.stopPropagation(); pick(choice) }}>{label(choice)}</button>)}
        </div>
      </motion.div>
    </motion.div>
  )
}

export function Card({ it, onAnswer }) {
  const [said, setSaid] = useState(null)
  const [failed, setFailed] = useState(null)
  const nav = useNavigate()
  const time = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
  const choices = (it.choices ?? it.answers ?? []).map((a) => (typeof a === 'string' ? { label: a } : a))
  const pick = (choice) => {
    const label = choice?.label ?? ''
    setFailed(null)
    setSaid(label)
    const out = onAnswer?.(it, choice)
    if (out && typeof out.then === 'function') {
      out.then((res) => {
        if (res?.ok === false) { setSaid(null); setFailed(res.error || 'That did not finish. Try again when you can.') }
      }).catch(() => { setSaid(null); setFailed('That did not finish. Try again when you can.') })
    }
  }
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
            {choices.map((choice, n) => (
              <motion.button whileTap={{ scale: 0.96 }} key={choice.label ?? n} className={`btn small ${n === 0 ? 'primary' : n === choices.length - 1 ? 'quiet' : ''}`} onClick={() => pick(choice)}>{choice.label}</motion.button>
            ))}
          </div>
          {failed ? <p className="hx-card-error" role="alert">{failed}</p> : null}
        </motion.div>
      )}
    </AnimatePresence>
  )
}

function ModelSeat({ renderSlot }) {
  if (!renderSlot) return null
  try { return <div className="hx-model-seat">{renderSlot('conversation.input.model', { locked: false })}</div> } catch { return null }
}

function Composer({ onSend, renderSlot }) {
  const [v, setV] = useState('')
  const ref = useRef(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = '0px'
    el.style.height = Math.min(180, Math.max(24, el.scrollHeight)) + 'px'
  }, [v])

  const send = () => {
    const text = v.trim()
    if (!text) return
    onSend(text)
    setV('')
  }

  const place = (next, caret) => {
    setV(next)
    requestAnimationFrame(() => {
      const el = ref.current
      el?.focus?.()
      el?.setSelectionRange?.(caret, caret)
    })
  }

  const onKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); return }
    if (e.key === 'Enter' && e.shiftKey) {
      e.preventDefault()
      const el = ref.current
      const caret = el?.selectionStart ?? v.length
      const next = continueLine(v, caret)
      place(next.text, next.caret)
      return
    }
    if (e.key === 'Tab') {
      e.preventDefault()
      const el = ref.current
      const start = el?.selectionStart ?? v.length
      const end = el?.selectionEnd ?? start
      if (e.shiftKey) {
        const next = outdentAt(v, start)
        place(next.text, next.caret)
      } else {
        const next = indentAt(v, start, end)
        requestAnimationFrame(() => {
          const box = ref.current
          box?.focus?.()
          box?.setSelectionRange?.(next.start, next.end)
        })
        setV(next.text)
      }
    }
  }

  return (
    <form className="hx-composer hx-composer-simple" onSubmit={(e) => { e.preventDefault(); send() }}>
      <div className="hx-composer-row">
        <textarea ref={ref} value={v} onChange={(e) => setV(e.target.value)} onKeyDown={onKeyDown} rows={1} placeholder="Tell Hax, or ask about anything" aria-label="Message Hax" />
        <motion.button whileTap={{ scale: 0.92 }} className="hx-send" aria-label="Send" disabled={!v.trim()}><Icon name="up" /></motion.button>
      </div>
      <div className="hx-composer-meta"><ModelSeat renderSlot={renderSlot} /></div>
    </form>
  )
}

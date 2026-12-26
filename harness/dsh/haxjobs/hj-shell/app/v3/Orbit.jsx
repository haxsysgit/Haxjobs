// The picture on For you: Hax, and every job an employer has now going round it (orbit.js says who and where). One clock
// moves everything, straight on the elements and one canvas, never through React, so it stays smooth. From time to time a
// soft wave of light leaves Hax and passes over the rings: Hax keeping an eye on them. Going near slows it all down and
// pointing at a job stops it, so nothing has to be chased. Under prefers-reduced-motion it is drawn once and stands still.
import React, { useEffect, useRef, useState } from 'react'
import { HaxMascot3D } from './HaxMascot3D.jsx'
import { BOX, RINGS, orbitKey, place } from './orbit.js'

const TURN = 2 * Math.PI
const ease = (from, to, speed, dt) => from + (to - from) * (1 - Math.exp(-speed * dt))
const settle = (t) => 1 - (1 - Math.min(1, Math.max(0, t))) ** 3
/** Seconds between waves, and for one wave to reach the outer ring. */
const WAVE_EVERY = 7.5, BUSY_EVERY = 4, WAVE_TAKES = 3.6
const NAMES = Object.keys(RINGS)

/** How strongly the wave lights a ring just now: it swells as the wave comes, and fades after it. */
const lit = (wave, ring) => (wave === null ? 0 : Math.exp(-(((wave - RINGS[ring].rx) / 26) ** 2)))

function trace(ctx, ring, out) {
  ctx.beginPath()
  for (let i = 0; i < 90; i++) { const p = place(ring, (i / 90) * TURN, out); if (i) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y) }
  ctx.closePath(); ctx.stroke()
}

function paint(ctx, scale, colours, { turned, wave, focus, shown, sent, bodies }) {
  ctx.setTransform(scale, 0, 0, scale, 0, 0)
  ctx.clearRect(0, 0, BOX.w, BOX.h)
  // The light Hax stands in.
  const pool = ctx.createRadialGradient(0, 0, 8, 0, 0, 118)
  pool.addColorStop(0, colours.blue); pool.addColorStop(1, colours.blue + '00')
  ctx.save(); ctx.translate(BOX.x, BOX.y + 14); ctx.scale(1, 0.64); ctx.globalAlpha = 0.2 * shown; ctx.fillStyle = pool
  ctx.beginPath(); ctx.arc(0, 0, 118, 0, TURN); ctx.fill(); ctx.restore()
  // The wave itself: a wide, very soft band that thins out as it goes.
  if (wave !== null) {
    const gone = Math.min(1, (wave - 46) / 190), out = wave / RINGS.sent.rx
    ctx.strokeStyle = colours.blue
    for (const [width, strength] of [[26, 0.05], [14, 0.07], [5, 0.09]]) {
      ctx.lineWidth = width; ctx.globalAlpha = strength * (1 - gone) ** 1.2 * shown
      trace(ctx, 'sent', out)
    }
  }
  // The rings: hardly there at the back, a little clearer at the front.
  for (const ring of NAMES) {
    const { ry } = RINGS[ring], strong = 0.5 + focus[ring] * 1.5 + lit(wave, ring) * 0.9
    const depth = ctx.createLinearGradient(0, BOX.y - ry, 0, BOX.y + ry)
    depth.addColorStop(0, `${colours.ink}1a`); depth.addColorStop(1, `${colours.ink}4d`)
    ctx.lineWidth = 1; ctx.strokeStyle = depth; ctx.globalAlpha = Math.min(1, strong) * shown
    trace(ctx, ring, 1)
  }
  // Applications still waiting.
  const up = lit(wave, 'sent')
  for (const s of sent) {
    const p = place('sent', s.angle + turned.sent, s.out + (1 - shown) * 0.16), size = s.size * (0.85 + p.near * 0.55) * (1 + up * 0.35 + focus.sent * 0.3)
    ctx.fillStyle = up > 0.25 || focus.sent > 0.4 ? colours.blue : colours.ink
    ctx.globalAlpha = Math.min(1, s.bright * (0.42 + p.near * 0.55) * (1 + up * 0.8 + focus.sent * 0.6)) * shown
    ctx.beginPath(); ctx.arc(p.x, p.y, size, 0, TURN); ctx.fill()
  }
  // A glow under each named job, brighter as the wave passes, and while its news is new.
  for (const b of bodies) {
    const glow = 0.12 + lit(wave, b.ring) * 0.4 + (b.fresh ? 0.22 : 0) + b.point * 0.25, r = 34 * b.size
    const g = ctx.createRadialGradient(b.x, b.y, 4, b.x, b.y, r)
    g.addColorStop(0, colours[b.ring]); g.addColorStop(1, colours[b.ring] + '00')
    ctx.globalAlpha = glow * b.shown; ctx.fillStyle = g
    ctx.beginPath(); ctx.arc(b.x, b.y, r, 0, TURN); ctx.fill()
  }
  ctx.globalAlpha = 1
}

export function Orbit({ orbit, busy = false, onJob, onTab, onHax }) {
  const box = useRef(null), canvas = useRef(null), els = useRef(new Map())
  const [pointed, setPointed] = useState(null), [ring, setRing] = useState(null)
  const live = useRef(null)
  live.current = { orbit, busy, pointed, ring }

  useEffect(() => {
    const el = canvas.current, holder = box.current, ctx = el?.getContext?.('2d')
    if (!ctx) return undefined
    const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')
    const turned = Object.fromEntries(NAMES.map((n) => [n, 0])), focus = Object.fromEntries(NAMES.map((n) => [n, 0]))
    const known = new Map() // each named job: where on its ring it stands, and how far it has come in
    let raf = 0, last = 0, clock = 0, since = 3, speed = 1, near = false, seen = true, scale = 1, colours = null, asked = -9
    const look = () => {
      // The canvas turns any colour it is given into #rrggbb, so a fade can end in the same colour with nothing of it left.
      const css = getComputedStyle(holder), v = (n) => { ctx.fillStyle = '#888888'; ctx.fillStyle = css.getPropertyValue(n).trim(); return String(ctx.fillStyle).slice(0, 7) }
      colours = { ink: v('--ink'), blue: v('--blue'), offer: v('--green'), talking: v('--blue') }
    }
    const fit = () => { scale = Math.max(1, (el.clientWidth / BOX.w) * Math.min(3, globalThis.devicePixelRatio || 1)); el.width = Math.round(BOX.w * scale); el.height = Math.round(BOX.h * scale) }
    const frame = (dt) => {
      const now = live.current, calm = still?.matches
      clock += dt
      if (clock - asked > 0.8) { asked = clock; look() }
      speed = ease(speed, now.pointed ? 0 : near || now.ring ? 0.25 : now.busy ? 1.7 : 1, 5, dt)
      for (const n of NAMES) { turned[n] = (turned[n] + (dt * speed * TURN) / RINGS[n].turn) % TURN; focus[n] = calm ? Number(now.ring === n) : ease(focus[n], now.ring === n ? 1 : 0, 8, dt) }
      since += dt
      if (since > (now.busy ? BUSY_EVERY : WAVE_EVERY)) since = 0
      const wave = calm || since > WAVE_TAKES ? null : 46 + settle(since / WAVE_TAKES) * 210
      const bodies = now.orbit.named.map((job, i) => {
        let k = known.get(job.id)
        if (!k) { k = { angle: job.angle, in: calm ? 1 : -0.12 * i, point: 0, x: 0, y: 0 }; known.set(job.id, k) }
        const way = ((job.angle - k.angle + 3 * Math.PI) % TURN + TURN) % TURN - Math.PI
        k.angle += calm ? way : way * (1 - Math.exp(-1.8 * dt))
        k.in = Math.min(1, k.in + dt / 1.3)
        k.point = calm ? Number(now.pointed === job.id) : ease(k.point, now.pointed === job.id ? 1 : 0, 10, dt)
        const come = settle(k.in), p = place(job.ring, k.angle + turned[job.ring] - (1 - come) * 0.7, 1 + (1 - come) * 0.3)
        const dim = now.ring && now.ring !== job.ring ? 0.35 : 1
        const size = (0.84 + p.near * 0.2) * (1 + k.point * 0.08), shown = come * dim * (0.72 + 0.28 * Math.max(p.near, k.point))
        const node = els.current.get(job.id)
        if (node) {
          const unit = holder.clientWidth / BOX.w
          node.style.transform = `translate3d(${(p.x * unit).toFixed(2)}px, ${(p.y * unit).toFixed(2)}px, 0) translate(-50%, -50%) scale(${size.toFixed(4)})`
          node.style.opacity = shown.toFixed(3)
          node.style.zIndex = k.point > 0.05 ? 6 : p.near > 0.5 ? 3 : 0
          node.style.setProperty('--side', `${Math.round(Math.min(0, BOX.w - 92 - p.x) + Math.max(0, 92 - p.x))}px`)
          node.dataset.low = String(p.y > BOX.y + 20)
        }
        return { ring: job.ring, fresh: job.fresh, x: p.x, y: p.y, size, shown, point: k.point }
      })
      for (const id of known.keys()) if (!now.orbit.named.some((j) => j.id === id)) known.delete(id)
      paint(ctx, scale, colours, { turned, wave, focus, shown: calm ? 1 : settle(clock / 1.4), sent: now.orbit.sent, bodies })
    }
    const tick = (at) => {
      raf = 0
      const dt = last ? Math.min(0.05, (at - last) / 1000) : 0.016
      last = at
      frame(dt)
      if (!still?.matches) wake()
    }
    const wake = () => { if (!raf && seen && !document.hidden) raf = requestAnimationFrame(tick) }
    const shownOrNot = () => { last = 0; wake() }
    const over = () => { near = true }, off = () => { near = false }
    look(); fit(); wake()
    const sized = typeof ResizeObserver === 'function' ? new ResizeObserver(() => { fit(); wake() }) : null
    sized?.observe(el)
    // Out of sight it does no work at all.
    const watch = typeof IntersectionObserver === 'function' ? new IntersectionObserver(([e]) => { seen = e.isIntersecting; shownOrNot() }) : null
    watch?.observe(holder)
    document.addEventListener('visibilitychange', shownOrNot)
    still?.addEventListener?.('change', shownOrNot)
    holder.addEventListener('pointerenter', over); holder.addEventListener('pointerleave', off)
    live.wake = wake
    return () => {
      cancelAnimationFrame(raf); sized?.disconnect(); watch?.disconnect(); live.wake = null
      document.removeEventListener('visibilitychange', shownOrNot); still?.removeEventListener?.('change', shownOrNot)
      holder.removeEventListener('pointerenter', over); holder.removeEventListener('pointerleave', off)
    }
  }, [])
  // Standing still, a change is drawn when it happens; moving, the next frame has it anyway.
  useEffect(() => { live.wake?.() }, [orbit, pointed, ring])

  const key = orbitKey(orbit)
  const point = (id) => ({ onPointerEnter: () => setPointed(id), onPointerLeave: () => setPointed((at) => (at === id ? null : at)), onFocus: () => setPointed(id), onBlur: () => setPointed((at) => (at === id ? null : at)) })
  return (
    <div className="orbit" ref={box} role="group" aria-label="The jobs employers have now. The closer to Hax, the closer to a job.">
      <canvas className="orbit-sky" ref={canvas} aria-hidden="true" />
      <div className="orbit-hax"><HaxMascot3D busy={busy} onOpen={onHax} label={onHax ? 'Hax, your job-search companion. Open the conversation.' : undefined} /></div>
      {orbit.named.map((job) => (
        <button key={job.id} type="button" className={`orbit-job is-${job.ring}${pointed === job.id ? ' is-on' : ''}`} style={{ opacity: 0 }}
          ref={(node) => { if (node) els.current.set(job.id, node); else els.current.delete(job.id) }}
          onClick={() => onJob?.(job.id)} {...point(job.id)} aria-label={`${job.name}${job.role ? `, ${job.role}` : ''}. ${job.says}. Open it.`}>
          <span className="orbit-mark" aria-hidden="true">{job.initials}</span>
          <span className="orbit-name" aria-hidden="true">{job.name}</span>
          <span className="orbit-card" aria-hidden="true"><b>{job.name}</b>{job.role ? <span>{job.role}</span> : null}<em>{job.says}</em></span>
        </button>
      ))}
      <div className="orbit-foot">
        {key.length ? (
          <>
            <div className="orbit-key">
              {key.map((k) => (
                <button key={k.ring} type="button" className={`orbit-key-item is-${k.ring}`} onClick={() => onTab?.(k.tab)} aria-label={`${k.count} ${k.word}. Open them in Jobs.`}
                  onPointerEnter={() => setRing(k.ring)} onPointerLeave={() => setRing(null)} onFocus={() => setRing(k.ring)} onBlur={() => setRing(null)}>
                  <i aria-hidden="true" /><b>{k.count}</b> {k.word}
                </button>
              ))}
            </div>
            <p>The closer to Hax, the closer to a job.</p>
          </>
        ) : orbit.known ? <p>Nothing sent yet. Each job you apply for will circle here.</p> : null}
      </div>
    </div>
  )
}

export default Orbit

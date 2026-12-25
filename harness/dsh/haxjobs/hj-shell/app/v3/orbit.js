// Plan 047 (owner, 23 December: "define what should appear in orbit, not just random things"). What circles Hax on For
// you is every job an employer has right now, and nothing else. How close it is says how close it is to a job: an offer
// on the inside, then the employers talking to the person, then each application still waiting, as one small speck. Mail,
// people, alerts and roles to look at have their own places. No React and no drawing here: this says who is on which ring
// and where a ring runs; Orbit.jsx moves it.

export const BOX = Object.freeze({ w: 460, h: 372, x: 230, y: 160 })
/** The rings lie flat and lean a little, like a plate seen from above its edge. `turn` is seconds for one time round. */
export const RINGS = Object.freeze({
  offer: Object.freeze({ rx: 106, ry: 63, turn: 80, from: 0.9, most: 3 }),
  talking: Object.freeze({ rx: 165, ry: 108, turn: 125, from: 2.4, most: 6 }),
  sent: Object.freeze({ rx: 207, ry: 137, turn: 210, from: 0, most: 160 }),
})
const LEAN = -0.1, cosLean = Math.cos(LEAN), sinLean = Math.sin(LEAN)

/** A point on a ring. `near` runs from 0 at the back, behind Hax, to 1 at the front. `out` widens the ring. */
export function place(ring, angle, out = 1) {
  const r = RINGS[ring], x = r.rx * out * Math.cos(angle), y = r.ry * out * Math.sin(angle)
  return { x: BOX.x + x * cosLean - y * sinLean, y: BOX.y + x * sinLean + y * cosLean, near: (Math.sin(angle) + 1) / 2 }
}

const words = (v) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '')
const SAYS = { offer: 'Made you an offer', interview: 'Wants to interview you', intro_call: 'Wants a call with you', screen: 'Wants a call with you', task: 'Sent you a task' }
const initials = (text) => { const w = text.replace(/[^\p{L}\p{N} ]/gu, ' ').trim().split(/\s+/).filter(Boolean); return (w.length > 1 ? w[0][0] + w[1][0] : (w[0] ?? '?').slice(0, 2)).toUpperCase() }
const DAY = 86400e3

/** A steady number from 0 to 1 for a job, so its speck keeps its own size and place from one visit to the next. */
export function own(id, salt = 0) {
  let h = 2166136261 ^ salt
  for (const c of String(id)) h = Math.imul(h ^ c.codePointAt(0), 16777619)
  h = Math.imul(h ^ (h >>> 15), 2246822507)
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296
}

/**
 * Who is in orbit, from the Team page's read of every job (team_day). `named` have a name and open their job; `sent` are
 * specks, brighter the more recently they went. `counts` are the true totals, also when a ring shows only its newest.
 */
export function orbitOf(read, { seen = 0, now = Date.now() } = {}) {
  const live = (Array.isArray(read?.jobs) ? read.jobs : []).filter((j) => j && j.app_id && j.group === 'wait' && j.stage >= 3)
  const ringOf = (j) => (j.stage < 4 ? 'sent' : j.reply === 'offer' ? 'offer' : 'talking')
  const on = (ring) => live.filter((j) => ringOf(j) === ring)
  const newest = (a, b) => String(b.at ?? '').localeCompare(String(a.at ?? '')) || a.app_id.localeCompare(b.app_id)
  const named = ['offer', 'talking'].flatMap((ring) => on(ring).sort(newest).slice(0, RINGS[ring].most)
    .sort((a, b) => a.app_id.localeCompare(b.app_id)) // a steady order, so news about one never moves the others
    .map((j, i, all) => {
      const name = words(j.company) || words(j.role) || 'A job'
      return { id: j.app_id, ring, name, role: words(j.company) ? words(j.role) : '', says: SAYS[j.reply] ?? 'Wrote back', initials: initials(name), fresh: seen > 0 && Date.parse(j.at) > seen, angle: RINGS[ring].from + (i * 2 * Math.PI) / all.length }
    }))
  const sent = on('sent').sort(newest)
  return {
    known: Array.isArray(read?.jobs), named,
    sent: sent.slice(0, RINGS.sent.most).map((j, i, all) => {
      const days = Math.max(0, (now - Date.parse(j.sent_at ?? j.at)) / DAY)
      return { id: j.app_id, angle: ((i + own(j.app_id) * 0.7) * 2 * Math.PI) / all.length, out: 0.97 + own(j.app_id, 7) * 0.06, size: 1.2 + own(j.app_id, 3) * 0.8, bright: Number.isFinite(days) ? Math.max(0.35, 1 - days / 45) : 0.35 }
    }),
    counts: { offer: on('offer').length, talking: on('talking').length, sent: sent.length },
  }
}

/** The line at the foot: how many are on each ring that has any, and the place each opens. */
export function orbitKey({ counts }) {
  return [['offer', counts.offer === 1 ? 'offer' : 'offers', 'back'], ['talking', 'talking to you', 'back'], ['sent', 'waiting', 'sent']]
    .filter(([ring]) => counts[ring] > 0).map(([ring, word, tab]) => ({ ring, count: counts[ring], word, tab }))
}

// Network's shaping (design E, chosen by the owner on 2026-12-15). Pure functions over shapeNetwork's output: one row per
// company the person applied to (or one Hax reached with no job linked), grouped by whose move it is, and the words a
// row and its detail say. NetworkE.jsx only arranges what this returns.
import { WAY_STEPS } from './network.js'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** "2026-11-23T18:59:29Z" or "2026-11-23" becomes "23 Nov"; anything else is empty. */
export function day(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''))
  return m ? `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]}` : ''
}

const daysBetween = (from, to) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000)

/** When a step is due, in words: "6 days late", "today", "tomorrow", "in 3 days". Empty without both dates. */
export function dueWords(due, today) {
  if (!due || !today) return ''
  const n = daysBetween(today, due)
  if (Number.isNaN(n)) return ''
  if (n < 0) return n === -1 ? '1 day late' : `${-n} days late`
  if (n === 0) return 'today'
  return n === 1 ? 'tomorrow' : `in ${n} days`
}

/** A job title from an app id the roles read does not know: "2026-11-17-brio-logic-ai-recruiter" at Brio Logic is "AI recruiter". */
export function titleFromAppId(appId, company) {
  let s = String(appId || '').replace(/^\d{4}-\d{2}-\d{2}-/, '')
  const slug = String(company || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  if (slug && s.startsWith(`${slug}-`)) s = s.slice(slug.length + 1)
  const words = s.split('-').filter(Boolean).map((w) => (/^(ai|ml|it|ui|ux|hr|bi|qa|llm)$/.test(w) ? w.toUpperCase() : w))
  if (!words.length) return ''
  const text = words.join(' ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}

export const SECTIONS = Object.freeze([
  Object.freeze({ key: 'talking', label: 'Talking' }),
  Object.freeze({ key: 'due', label: 'Hax owes a step' }),
  Object.freeze({ key: 'waiting', label: 'Waiting on them' }),
  Object.freeze({ key: 'start', label: 'Not reached yet' }),
  Object.freeze({ key: 'nojob', label: 'No job linked' }),
  Object.freeze({ key: 'closed', label: 'Closed' }),
])

const WAITING = new Set(['asked', 'requested', 'messaged'])

function makeRow({ id, appId, company, title, active, closed, agencies, events, today, way = null }) {
  const withDue = active.filter((p) => p.due).sort((a, b) => a.due.localeCompare(b.due))
  const focus = withDue[0] || active[0] || null
  const planDue = way?.state === 'open' && /^\d{4}-\d{2}-\d{2}$/.test(String(way?.plan?.next?.due ?? '')) ? way.plan.next.due : null
  const dueList = [withDue[0]?.due, planDue].filter(Boolean).sort()
  const due = dueList[0] || null
  let group = 'start'
  if (!active.length) group = 'closed'
  else if (active.some((p) => p.stageKey === 'talking')) group = 'talking'
  else if (due && due <= today) group = 'due'
  else if (active.some((p) => WAITING.has(p.stageKey))) group = 'waiting'
  if (way && way.state === 'binned') group = 'closed'
  else if (!active.length && !closed.length && way) group = 'start'
  return { id, appId, company, title, active, closed, agencies, events, focus, due, group, way }
}

/** One row per company with a job (its people, agencies and events), then one per company whose people serve no job. */
export function shapeCompanies(network, today) {
  const rows = []
  const placed = new Set()
  const placedJobs = new Set()
  const wayByApp = network?.waysById ?? Object.fromEntries((network?.ways || []).map((w) => [w.app_id, w]))
  for (const job of network?.jobs || []) {
    const active = job.people || []
    const closed = job.closedPeople || []
    if (!active.length && !closed.length) continue
    for (const p of [...active, ...closed]) placed.add(p.id)
    placedJobs.add(job.app_id)
    const company = job.company || active[0]?.company || closed[0]?.company || 'Unknown employer'
    const way = wayByApp[job.app_id] ?? null
    rows.push(makeRow({ id: job.app_id, appId: job.role ? job.app_id : null, company, title: job.role || titleFromAppId(job.app_id, company), active, closed, agencies: job.agencies || [], events: job.events || [], today, way }))
  }
  for (const way of network?.ways || []) {
    if (placedJobs.has(way.app_id)) continue
    const contacts = (network?.people || []).filter((p) => (p.appIds || []).includes(way.app_id))
    const active = contacts.filter((p) => p.stageKey !== 'closed')
    const closed = contacts.filter((p) => p.stageKey === 'closed')
    for (const p of contacts) placed.add(p.id)
    placedJobs.add(way.app_id)
    const company = way.company || active[0]?.company || closed[0]?.company || 'Unknown employer'
    const title = way.title || titleFromAppId(way.app_id, company)
    const row = makeRow({ id: way.app_id, appId: way.app_id, company, title, active, closed, agencies: [], events: [], today, way })
    if (way.state === 'binned') row.group = 'closed'
    else if (!active.length && !closed.length) row.group = 'start'
    rows.push(row)
  }
  const loose = new Map()
  for (const p of network?.people || []) {
    if (placed.has(p.id)) continue
    const name = p.company || 'Unknown employer'
    const key = name.toLowerCase()
    if (!loose.has(key)) loose.set(key, { company: name, people: [] })
    loose.get(key).people.push(p)
  }
  for (const { company, people } of loose.values()) {
    const row = makeRow({ id: `company:${company}`, appId: null, company, title: '', active: people.filter((p) => p.stageKey !== 'closed'), closed: people.filter((p) => p.stageKey === 'closed'), agencies: [], events: [], today })
    if (row.group !== 'closed') row.group = 'nojob'
    rows.push(row)
  }
  const order = Object.fromEntries(SECTIONS.map((s, i) => [s.key, i]))
  rows.sort((a, b) => order[a.group] - order[b.group] || (a.due || '9999').localeCompare(b.due || '9999') || a.company.localeCompare(b.company))
  return rows
}

const firstName = (p) => String(p?.name || '').split(/\s+/)[0] || p?.role || 'them'
const stageAt = (p, keys) => [...(p.history || [])].reverse().find((h) => keys.includes(h.stageKey))?.at

/** Where a company stands, in a few words, for its row. */
export function rowWord(row) {
  if (row.way?.state === 'binned') return 'Binned'
  if (row.group === 'closed') return 'Closed'
  if (row.way && !row.active.length) return 'Not reached yet'
  const p = row.focus
  if (!p) return ''
  if (row.active.some((x) => x.stageKey === 'talking')) return `Talking to ${firstName(row.active.find((x) => x.stageKey === 'talking'))}`
  if (p.stageKey === 'messaged') return 'Messaged, no reply'
  if (p.stageKey === 'asked' || p.stageKey === 'requested') return 'Asked to connect'
  return 'To reach'
}

/** The sentence at the top of a company and the next-step line under it. */
export function statusOf(row, today) {
  if (row.way?.state === 'binned') return { head: 'Binned. Bring it back when you want to.', sub: '', due: '', late: false }
  const p = row.focus
  if (!p) {
    if (row.way) {
      const next = row.way.next
      const dueDate = next?.due ?? row.way.due
      const when = dueDate ? dueWords(dueDate, today) : ''
      const late = Boolean(dueDate && today && dueDate < today)
      return {
        head: 'Not reached yet. Hax is finding the people behind the job.',
        sub: next?.action ? `Next step: ${next.action}.` : '',
        due: dueDate ? `Due ${day(dueDate)}${when ? `, ${when}` : ''}.` : '',
        late,
      }
    }
    return { head: 'Closed. Hax is not reaching anyone here now.', sub: '', due: '', late: false }
  }
  const who = p.name || p.role
  const on = (keys) => { const at = stageAt(p, keys); return at ? ` on ${day(at)}` : '' }
  let head
  if (p.stageKey === 'talking') head = `You are talking to ${who}.`
  else if (p.stageKey === 'messaged') head = `Hax messaged ${who}${on(['messaged'])}. No reply yet.`
  else if (p.stageKey === 'asked' || p.stageKey === 'requested') head = `Hax asked ${who} to connect${on(['asked', 'requested'])}. No answer yet.`
  else head = `Hax found ${who} and has not reached out yet.`
  const planNext = row.way?.plan?.next && typeof row.way.plan.next === 'object' ? row.way.plan.next : null
  const nextAction = planNext?.action || p.next?.action || ''
  const nextDue = /^\d{4}-\d{2}-\d{2}$/.test(String(planNext?.due ?? '')) ? planNext.due : p.due
  const sub = nextAction ? `Next step: ${nextAction}.` : ''
  const when = nextDue ? dueWords(nextDue, today) : ''
  const due = nextDue ? `Due ${day(nextDue)}${when ? `, ${when}` : ''}.` : ''
  return { head, sub, due, late: Boolean(nextDue && today && nextDue < today) }
}

/** The furthest of the five way-in steps any open contact at the company has reached (0 when none). */
export function wayStep(row) {
  const order = Object.fromEntries(WAY_STEPS.map((s, i) => [s.id, i + 1]))
  const best = Math.max(0, ...row.active.map((p) => order[p.wayStep] || 1))
  return best || (row.closed.length ? 1 : 0)
}

export { WAY_STEPS }

/** The top bar's line: "11 steps Hax owes · 0 talking". */
export function subline(rows) {
  const owed = rows.filter((r) => r.group === 'due').length
  const talking = rows.filter((r) => r.group === 'talking').length
  return [owed ? `${owed} ${owed === 1 ? 'step' : 'steps'} Hax owes` : '', `${talking} talking`].filter(Boolean).join(' · ')
}

/** A person's story under their row: how they were found, then each step once, with its day. */
export function personStory(person) {
  const seen = new Set()
  const steps = (person.history || []).filter((h) => h.stageKey !== 'reach' && (seen.has(h.stageLabel) ? false : (seen.add(h.stageLabel), true)))
  const found = person.foundViaLabel ? `Found through ${person.foundViaLabel.toLowerCase()}${person.foundOn ? ` on ${day(person.foundOn)}` : ''}.` : ''
  const after = steps.length ? `${steps.map((h) => `${h.stageLabel} ${day(h.at)}`.trim()).join(', ')}.` : ''
  return [found, after].filter(Boolean).join(' ')
}

/** Two-letter marks: "Checkout.com" is "CC", "Dan Mason" is "DM". */
export function initials(s) {
  return String(s || '?').replace(/[^A-Za-z0-9 ]/g, ' ').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?'
}

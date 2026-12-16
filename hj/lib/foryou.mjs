// Plan 032 S2: For you. One read for the person's Needs you and Updates, gathered from what already waits on them
// (today's consultations, agency calls due, public profiles due, mail reconnects) and from campaign/foryou.jsonl, where
// the sheet keeps its own state (put away, seen, dismissed, cleared) and Hax's updates. Read-only; writes go through
// foryouTell or the five instant ops in ops.mjs.
import { existsSync, readFileSync, appendFileSync, mkdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { today, whenLabel } from './today.mjs'
import { nextSteps } from './next.mjs'
import { liveChecksDue } from './surface.mjs'
import { mailAccounts } from './mail/index.mjs'
import { mailNeeds } from './mail/places.mjs'
import { withLock } from './lock.mjs'
import { overdueWayNeeds } from './wayin.mjs'
import { pendingAsk } from './checks.mjs'

export const FORYOU_FILE = 'campaign/foryou.jsonl'
const ROLE_ID = /^\d{4}-\d{2}-\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*$/
const PLACE = /^[a-z][a-z0-9-]{0,31}$/
const ID_MAX = 240
const IDS_MAX = 200
const TEXT_MAX = 500
const DAY = 864e5
const KIND_LABEL = Object.freeze({ yes: 'Approve', question: 'Answer', errand: 'Your task' })
const SURFACE_NAMES = Object.freeze({ linkedin: 'LinkedIn', reed: 'Reed', indeed: 'Indeed' })

export const foryouPath = (root) => join(root, ...FORYOU_FILE.split('/'))

const noMs = (d) => d.toISOString().replace(/\.\d{3}Z$/, 'Z')

/** Every JSON line in campaign/foryou.jsonl; a missing file is an empty list and a bad line is skipped. */
export function readForyouLines(root) {
  const file = foryouPath(root)
  if (!existsSync(file)) return []
  const out = []
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    if (!line.trim()) continue
    try {
      const value = JSON.parse(line)
      if (value && typeof value === 'object' && !Array.isArray(value)) out.push(value)
    } catch { /* a bad line is not an event */ }
  }
  return out
}

/** A valid id for a state event: text, at most 240 characters, no control characters or angle brackets. */
export function validateForyouId(id, what = 'id') {
  if (typeof id !== 'string' || !id.trim()) throw new Error(`hj: ${what} must be a nonempty string`)
  if (id.length > ID_MAX) throw new Error(`hj: ${what} is longer than ${ID_MAX} characters`)
  if (/[\u0000-\u001f\u007f<>]/.test(id)) throw new Error(`hj: ${what} must not contain control characters, < or >`)
  return id
}

/** A state id the sheet and the ops can always send: stable text, at most 240 chars, no control characters or < >. */
function safeId(raw) {
  let id = String(raw ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim()
  if (!id) id = 'item'
  if (id.length > ID_MAX) id = `${id.slice(0, ID_MAX - 12)}:${String(raw).length}`
  return id
}

/** Append complete lines to campaign/foryou.jsonl under its lock; a dry run writes nothing. */
export function appendForyouLines(root, lines, { dryRun = false } = {}) {
  if (!Array.isArray(lines) || !lines.length) return []
  if (dryRun) return lines
  const file = foryouPath(root)
  mkdirSync(dirname(file), { recursive: true })
  return withLock(file, () => {
    const text = existsSync(file) ? readFileSync(file, 'utf8') : ''
    const prefix = text && !text.endsWith('\n') ? '\n' : ''
    appendFileSync(file, prefix + lines.map((l) => JSON.stringify(l)).join('\n') + '\n', 'utf8')
    return lines
  })
}

/** Append one state line `{ ts, event, id, by }` (id may be null for updates/cleared). */
export function appendForyouEvent(root, { event, id, by, now = new Date(), dryRun = false } = {}) {
  return appendForyouLines(root, [{ ts: noMs(now), event, id: id ?? null, by }], { dryRun })
}

/** Append several state lines with the same time and caller, in one locked write (seen_foryou). */
export function appendForyouEvents(root, { events = [], by, now = new Date(), dryRun = false } = {}) {
  const ts = noMs(now)
  const lines = events.map((e) => ({ ts, event: e.event, id: e.id ?? null, by }))
  return appendForyouLines(root, lines, { dryRun })
}

const timeMs = (value) => {
  if (typeof value !== 'string' || !value) return NaN
  return Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(value) || value.length <= 10 ? (value.length <= 10 ? `${value}T00:00:00Z` : value) : `${value}Z`)
}

/** A date as ISO in UTC, or null when it is absent or unreadable. A day alone means the end of that day (as next.mjs). */
export function isoDue(value) {
  if (!value) return null
  const raw = String(value)
  const ms = timeMs(/^\d{4}-\d{2}-\d{2}$/.test(raw) ? `${raw}T23:59:00Z` : raw)
  if (!Number.isFinite(ms)) return null
  return noMs(new Date(ms))
}

const hhmm = (ts) => {
  const ms = timeMs(String(ts ?? ''))
  return Number.isFinite(ms) ? new Date(ms).toISOString().slice(11, 16) : String(ts ?? '').slice(11, 16)
}

/** The state kept in campaign/foryou.jsonl: put away, seen, dismissed updates and the last clearing time. */
export function foryouState(root) {
  const putAway = new Map()
  const seen = new Set()
  const dismissed = new Set()
  // Plan 033 S2: every clear is stacked and can be undone, so a later clear does not hide an earlier undo target.
  const clears = []
  for (const e of readForyouLines(root)) {
    const id = typeof e.id === 'string' ? e.id : null
    if (e.event === 'item/put_away' && id) putAway.set(id, true)
    else if (e.event === 'item/brought_back' && id) putAway.set(id, false)
    else if (e.event === 'item/seen' && id) seen.add(id)
    else if (e.event === 'item/unseen' && id) seen.delete(id)
    else if (e.event === 'update/dismissed' && id) dismissed.add(id)
    else if (e.event === 'update/restored' && id) dismissed.delete(id)
    else if (e.event === 'updates/cleared' && e.ts) clears.push({ ts: String(e.ts), ms: timeMs(String(e.ts)) })
    else if (e.event === 'updates/uncleared') clears.pop()
  }
  const top = clears.length ? clears[clears.length - 1] : null
  const cleared = top ? top.ts : null
  const clearedMs = top ? top.ms : -Infinity
  return { putAway, seen, dismissed, cleared, clearedMs }
}

import { readTrackProposals } from './tracks.mjs'

const answerOf = (a) => ({
  label: a?.label ?? '',
  reply: a?.reply ?? null,
  primary: a?.primary === true,
  ...(a?.op ? { op: a.op } : {}),
  ...(a?.open ? { open: a.open } : {}),
})
const answersOf = (list) => (Array.isArray(list) ? list.map(answerOf) : [])

const goOf = (appId, place = null) => {
  if (appId) return { place: place ?? 'job', app_id: appId }
  if (place) return { place }
  return null
}

const kindOfToday = (c) => {
  if (c.kind === 'go_ahead') return 'yes'
  if (c.kind === 'tell_me') return 'question'
  return 'errand'
}

const surfaceLabel = (surface) => {
  const key = String(surface ?? '').toLowerCase()
  if (SURFACE_NAMES[key]) return SURFACE_NAMES[key]
  return key.replace(/[-_]+/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase())
}

/** The final shape of one need, with urgency, group and sheet state decided. */
function finishNeed(raw, { now, state }) {
  const nowMs = now.getTime()
  const due = raw.due ?? null
  const dueMs = due ? timeMs(due) : NaN
  const when = raw.eventPast && Number.isFinite(dueMs)
    ? `Was ${new Date(dueMs).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'Europe/London' })}`
    : raw.when ?? (due ? whenLabel(due, now) : null)
  const within24 = !raw.eventPast && Number.isFinite(dueMs) && dueMs <= nowMs + DAY
  let urgent = false
  let urgent_why = null
  if (within24) {
    urgent = true
    if (dueMs < nowMs) urgent_why = when ?? whenLabel(due, now) ?? 'Overdue'
    else urgent_why = when ? `Due ${when}` : 'Due within 24 hours'
  } else if (raw.urgentReplyKind) {
    urgent = true
    urgent_why = raw.urgentReplyKind === 'offer' ? 'Offer not answered'
      : raw.urgentReplyKind === 'intro_call' ? 'Intro call invitation not answered' : 'Interview invitation not answered'
  } else if (raw.urgentHint) {
    urgent = true
    urgent_why = raw.urgentWhyHint ?? 'Marked urgent'
  }
  const group = urgent || within24 ? 'now' : Number.isFinite(dueMs) && dueMs <= nowMs + 7 * DAY ? 'week' : 'later'
  const kind = raw.kind
  const id = raw.id
  return {
    id,
    kind,
    kind_label: KIND_LABEL[kind] ?? KIND_LABEL.errand,
    urgent,
    urgent_why,
    title: raw.title ?? id,
    work: raw.work ?? raw.title ?? id,
    app_id: raw.app_id ?? null,
    say: raw.say ?? null,
    full: raw.full && raw.full !== raw.say ? raw.full : null,
    more: raw.more ?? null,
    meanwhile: raw.meanwhile ?? null,
    due,
    when,
    group,
    answers: answersOf(raw.answers),
    reply_hint: raw.reply_hint ?? null,
    new: !state.seen.has(id),
    put_away: state.putAway.get(id) === true,
    go: raw.go ?? null,
    ...(raw.mail ? { mail: raw.mail } : {}),
  }
}

const urgentReplyOfToday = (c) => {
  if (c.kind === 'get_ready') return /^intro call\b/i.test(String(c.title ?? '')) ? 'intro_call' : 'interview'
  if (c.kind === 'your_turn' && /^an offer\b/i.test(String(c.title ?? ''))) return 'offer'
  return null
}

/** The needs hj gathers from the campaign's own sources. */
function gatherNeeds(root, { now, state }) {
  const raw = []
  // Two owner actions can name the same role (today ids them both action:<app_id>); For you needs one stable id each.
  const used = new Set()
  const uniqueId = (base, title) => {
    const clean = safeId(base)
    if (!used.has(clean)) { used.add(clean); return clean }
    const slug = String(title ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'item'
    let id = safeId(`${clean}:${slug}`)
    let n = 2
    while (used.has(id)) id = safeId(`${clean}:${slug}:${n++}`)
    used.add(id)
    return id
  }
  // Dated errands and waits: today's consultations and the rest under "more".
  const t = today(root, { now })
  for (const c of [...(t.consultations ?? []), ...(t.more ?? [])]) {
    const app_id = c.app_id && c.app_id !== 'none' ? c.app_id : null
    raw.push({
      id: uniqueId(String(c.id), c.title),
      kind: kindOfToday(c),
      title: c.title,
      work: c.title,
      app_id,
      say: c.why ?? c.title ?? null,
      full: c.detail ?? null,
      more: null,
      meanwhile: null,
      due: isoDue(c.due),
      when: c.when ?? null,
      answers: c.answers ?? [],
      reply_hint: null,
      go: goOf(app_id, null),
      urgentReplyKind: urgentReplyOfToday(c),
      urgentHint: c.urgent === true,
      urgentWhyHint: c.urgent_why ?? null,
      eventPast: c.event_past === true,
    })
  }
  // Agency branches due a call this week.
  const next = nextSteps(root, { now })
  for (const a of next.agencies ?? []) {
    const work = [a.agency, a.branch].filter(Boolean).join(' ').trim() || String(a.id)
    raw.push({
      id: uniqueId(`agency:${a.id}`, work),
      kind: 'errand',
      title: `Call ${work}`,
      work,
      app_id: null,
      say: a.reason ?? null,
      more: null,
      meanwhile: null,
      due: null,
      when: null,
      answers: [{ label: "I've called", reply: `I've called ${work}.`, primary: true }],
      reply_hint: null,
      go: null,
    })
  }
  // Public profiles due a monthly check.
  let surfaces = []
  try { surfaces = liveChecksDue(root, { now }).filter((x) => x.due) } catch { surfaces = [] }
  for (const x of surfaces) {
    const label = surfaceLabel(x.surface)
    const work = `${label} profile`
    const days = x.days_since
    const say = days === null || days === undefined
      ? `You have not checked your ${work} against what you applied yet.`
      : `It has been ${days} ${days === 1 ? 'day' : 'days'} since you checked your ${work} against what you applied.`
    raw.push({
      id: uniqueId(`surface:${x.surface}`, label),
      kind: 'errand',
      title: `Check your ${work}`,
      work,
      app_id: null,
      say,
      more: null,
      meanwhile: null,
      due: null,
      when: null,
      answers: [{ label: "I've checked it", reply: `I've checked my ${work}.`, primary: true }],
      reply_hint: null,
      go: null,
    })
  }
  // Plan 033 S5: a proposed track is a yes/no need: Agree adds it to the model and starts its track agent; Not now
  // leaves it out, with the proposal kept for reopen. Agreed, declined and removed tracks are not needs.
  // Plan 033 check-new-jobs: finds waiting for the person's go-ahead when Find and check jobs is Ask first.
  let asked = null
  try { asked = pendingAsk(root) } catch { asked = null }
  if (asked && asked.count > 0) {
    const count = asked.count
    raw.push({
      id: uniqueId('checks:pending', 'new jobs to check'),
      kind: 'yes',
      title: `${count} new job${count === 1 ? '' : 's'} to check`,
      work: `${count} new job${count === 1 ? '' : 's'} from the watch`,
      app_id: null,
      say: `You set Hax to ask before it checks new jobs from the watch. When you say so, Hax checks each one against your record and rules.`,
      more: 'One or two run at a time. Jobs that are clearly out are put aside without a model run.',
      meanwhile: null,
      due: null,
      when: null,
      answers: [{ label: 'Check them', reply: 'Check the new jobs from the watch.', primary: true, op: { name: 'checks_start' } }],
      reply_hint: null,
      go: { place: 'jobs', tab: 'new' },
    })
  }
  let trackDoc = []
  try { trackDoc = readTrackProposals(root).proposals } catch { trackDoc = [] }
  for (const p of trackDoc) {
    if (p.state !== 'proposed') continue
    const branches = Array.isArray(p.branches) && p.branches.length ? ` Branches: ${p.branches.join(', ')}.` : ''
    raw.push({
      id: uniqueId(`track:${p.id}`, p.name),
      kind: 'yes',
      title: `Agree to the ${p.name} track?`,
      work: `${p.name} track`,
      app_id: null,
      say: `A new track and its track agent start only when you say yes.${branches}`,
      more: p.why ? `Hax's reason: ${p.why}` : null,
      meanwhile: 'Not now leaves it out; you can reopen it later from your tracks.',
      due: null,
      when: null,
      answers: [
        { label: 'Agree', reply: `Agree to the ${p.name} track.`, primary: true, op: { name: 'track_agree', id: p.id } },
        { label: 'Not now', reply: 'Not now.', op: { name: 'track_decline', id: p.id } },
      ],
      reply_hint: null,
      go: { place: 'team' },
    })
  }
  // Email accounts that need the person to sign in again.
  let accounts = []
  try { accounts = mailAccounts(root).accounts ?? [] } catch { accounts = [] }
  for (const a of accounts) {
    if (!a?.needs_reconnect) continue
    raw.push({
      id: uniqueId(`mail:${a.label}`, 'Reconnect your email'),
      kind: 'errand',
      title: 'Reconnect your email',
      work: `Your email (${a.label})`,
      app_id: null,
      say: a.reconnect_reason ?? 'You need to sign in again.',
      more: null,
      meanwhile: null,
      due: null,
      when: null,
      answers: [{ label: 'Reconnect', reply: 'Reconnect my email.', primary: true, op: { name: 'mail_connect' } }],
      reply_hint: null,
      go: null,
    })
  }
  // Plan 011.5 M3: mail that asks something of the person and is not in the timeline yet (an interview, an intro
  // call or an offer to answer, a task and its deadline). Logged mail already shows through today's consultations.
  let fromMail = []
  try { fromMail = mailNeeds(root, { now }) } catch { fromMail = [] }
  for (const m of fromMail) raw.push({ ...m, id: uniqueId(m.id, m.title) })
  // Plan 034 S4: overdue way-in steps the agent cannot take (email, event, post or comment) become needs here.
  let wayNeeds = []
  try { wayNeeds = overdueWayNeeds(root, { now }) } catch { wayNeeds = [] }
  for (const w of wayNeeds) raw.push({ ...w, id: uniqueId(w.id, w.title) })
  return raw.map((r) => finishNeed(r, { now, state }))
}

/** The active updates in campaign/foryou.jsonl, newest first. */
function gatherUpdates(root, { state }) {
  const out = []
  const counts = new Map()
  for (const e of readForyouLines(root)) {
    if (e.event !== 'update/added') continue
    const ts = String(e.ts ?? '')
    const n = (counts.get(ts) ?? 0) + 1
    counts.set(ts, n)
    const id = typeof e.id === 'string' && e.id ? e.id : `update:${ts}:${n}`
    if (state.dismissed.has(id)) continue
    if (state.cleared !== null) {
      const ms = timeMs(ts)
      const cleared = state.cleared
      const beforeOrAt = Number.isFinite(ms) && Number.isFinite(state.clearedMs) ? ms <= state.clearedMs : ts <= cleared
      if (beforeOrAt) continue
    }
    out.push({
      id,
      at: ts,
      when: hhmm(ts),
      by: typeof e.by === 'string' && e.by ? e.by : 'hax',
      text: e.text ?? '',
      go: goOf(e.app_id ?? null, e.place ?? null),
      read: state.seen.has(id),
    })
  }
  out.sort((a, b) => {
    const ta = timeMs(a.at), tb = timeMs(b.at)
    const byTime = Number.isFinite(ta) && Number.isFinite(tb) ? tb - ta : String(b.at).localeCompare(String(a.at))
    if (byTime) return byTime
    return String(b.id).localeCompare(String(a.id))
  })
  return out
}

/** For you, in one read: `{ at, needs, updates, counts }`. Read-only. */
export function foryou(root, { now = new Date() } = {}) {
  const state = foryouState(root)
  const needs = gatherNeeds(root, { now, state })
  const time = (n) => { const ms = timeMs(n.due); return Number.isFinite(ms) ? ms : Infinity }
  needs.sort((a, b) => (Number(b.urgent) - Number(a.urgent)) || (time(a) - time(b)) || String(a.id).localeCompare(String(b.id)))
  const updates = gatherUpdates(root, { state })
  const counts = {
    needs: needs.filter((n) => !n.put_away).length,
    urgent: needs.filter((n) => !n.put_away && n.urgent).length,
    put_away: needs.filter((n) => n.put_away).length,
    updates: updates.length,
    updates_unread: updates.filter((u) => !u.read).length,
  }
  return { at: noMs(now), needs, updates, counts }
}

/** Hax tells the person something: one update/added line in campaign/foryou.jsonl. */
export function foryouTell(root, { text, app_id = null, place = null, dryRun = false, now = new Date() } = {}) {
  if (typeof text !== 'string') throw new Error('foryou tell: text is required')
  const clean = text.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim()
  if (!clean) throw new Error('foryou tell: text must not be empty')
  if (clean.length > TEXT_MAX) throw new Error(`foryou tell: text must be at most ${TEXT_MAX} characters`)
  const appId = app_id === null || app_id === undefined || app_id === '' ? null : String(app_id)
  if (appId !== null && !ROLE_ID.test(appId)) throw new Error(`foryou tell: app_id "${appId}" is not a role id (YYYY-MM-DD-company-role)`)
  const placeSlug = place === null || place === undefined || place === '' ? null : String(place)
  if (placeSlug !== null && !PLACE.test(placeSlug)) throw new Error('foryou tell: place must be a simple slug (lower-case letters, digits and hyphens)')
  const ts = noMs(now)
  const make = (lines) => {
    const seq = lines.filter((l) => l.event === 'update/added' && l.ts === ts).length + 1
    const used = new Set(lines.map((l) => l.id).filter((x) => typeof x === 'string'))
    let n = seq
    while (used.has(`update:${ts}:${n}`)) n++
    const id = `update:${ts}:${n}`
    return { ts, event: 'update/added', id, by: 'hax', text: clean, ...(appId ? { app_id: appId } : {}), ...(placeSlug ? { place: placeSlug } : {}) }
  }
  let line
  if (dryRun) line = make(readForyouLines(root))
  else {
    // The lock lives beside the file, so the folder must exist before withLock creates it.
    mkdirSync(dirname(foryouPath(root)), { recursive: true })
    line = withLock(foryouPath(root), () => {
      const found = make(readForyouLines(root))
      const file = foryouPath(root)
      const existing = existsSync(file) ? readFileSync(file, 'utf8') : ''
      appendFileSync(file, (existing && !existing.endsWith('\n') ? '\n' : '') + JSON.stringify(found) + '\n', 'utf8')
      return found
    })
  }
  return {
    said: `Added an update: ${clean}`,
    id: line.id,
    at: line.ts,
    when: hhmm(line.ts),
    by: 'hax',
    text: clean,
    go: goOf(line.app_id ?? null, line.place ?? null),
    file: FORYOU_FILE,
    dry_run: dryRun,
    wrote: !dryRun,
  }
}

export function asForyouText(r) {
  const c = r.counts
  const lines = [`For you, ${r.at}: ${c.needs} need${c.needs === 1 ? '' : 's'} you${c.urgent ? `, ${c.urgent} urgent` : ''}${c.put_away ? `, ${c.put_away} put away` : ''}; ${c.updates} update${c.updates === 1 ? '' : 's'} (${c.updates_unread} unread).`]
  if (!r.needs.length) lines.push('Nothing needs you.')
  for (const n of r.needs) {
    const bits = [n.put_away ? '[put away]' : null, n.urgent ? '[urgent]' : null, `${n.kind_label}`, n.title, n.work && n.work !== n.title ? `- ${n.work}` : null, n.when ? `(${n.when})` : null].filter(Boolean).join(' ')
    lines.push(`  ${bits}${n.urgent_why ? `: ${n.urgent_why}` : ''}`)
  }
  if (r.updates.length) {
    lines.push(`Updates (${r.updates.length}):`)
    for (const u of r.updates) lines.push(`  ${u.read ? ' ' : '*'} ${u.when} ${u.by}: ${u.text}`)
  }
  return lines.join('\n')
}

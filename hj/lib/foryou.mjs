// Plan 033 Needs you: one read for the notification board. Every item comes from the one contract in
// hj/lib/foryou-post.mjs (source, needs_you, kind, title, say, answers, reply_hint, go, done, at). Needs are gathered
// from the campaign's sources on each read; notes are written once through postForyouNote; All also shows the
// person's recent activity (the timeline, the watch, finished checks) and needs finished on the board. Read state
// (read, put away, done) lives in campaign/foryou.jsonl. Read-only; writes go through foryouTell or the ops in ops.mjs.
import { existsSync, readFileSync, appendFileSync, mkdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { today, whenLabel } from './today.mjs'
import { nextSteps } from './next.mjs'
import { liveChecksDue } from './surface.mjs'
import { mailAccounts } from './mail/index.mjs'
import { mailNeeds } from './mail/places.mjs'
import { withLock } from './lock.mjs'
import { overdueWayNeeds } from './wayin.mjs'
import { pendingAsk, readChecks } from './checks.mjs'
import { readTimeline, effective } from './timeline.mjs'
import { paths } from './root.mjs'
import { showContacts } from './contact.mjs'
import { readTrackProposals as awaitTrackProposals } from './tracks.mjs'
import {
  FORYOU_SOURCES, FORYOU_FILE as POST_FILE, FORYOU_KINDS, FORYOU_DONE,
  sourceOf, sourceOfId, validateForyouItem, validateForyouGo, postForyouNote, foryouGoOf,
} from './foryou-post.mjs'

export const FORYOU_FILE = POST_FILE
export { FORYOU_SOURCES, sourceOf, sourceOfId, validateForyouItem, validateForyouGo }
const ROLE_ID = /^\d{4}-\d{2}-\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*$/
const PLACE = /^[a-z][a-z0-9-]{0,31}$/
const ID_MAX = 240
const IDS_MAX = 200
const TEXT_MAX = 500
const DAY = 864e5
const HISTORY_DAYS = 30
const KIND_LABEL = Object.freeze({ yes: 'Approve', question: 'Answer', errand: 'Your task', note: 'Note' })
const SURFACE_NAMES = Object.freeze({ linkedin: 'LinkedIn', reed: 'Reed', indeed: 'Indeed' })
const REPLY_KINDS = Object.freeze({
  interview: 'Interview invitation', intro_call: 'Intro call invitation', screen: 'Intro call invitation',
  offer: 'Offer', rejection: 'Rejection', task: 'Task', reply: 'Reply',
})

export const foryouPath = (root) => join(root, ...FORYOU_FILE.split('/'))

const noMs = (d) => d.toISOString().replace(/\.\d{3}Z$/, 'Z')
const clean = (value, max = TEXT_MAX) => String(value ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max)
const httpUrl = (value) => {
  if (typeof value !== 'string' || !value.trim()) return null
  try { const u = new URL(value.trim()); return /^https?:$/.test(u.protocol) ? u.href : null } catch { return null }
}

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
export function appendForyouEvent(root, { event, id, by, now = new Date(), dryRun = false, extra = null } = {}) {
  return appendForyouLines(root, [{ ts: noMs(now), event, id: id ?? null, by, ...(extra && typeof extra === 'object' ? extra : {}) }], { dryRun })
}

/** Append several state lines with the same time and caller, in one locked write (seen_foryou). */
export function appendForyouEvents(root, { events = [], by, now = new Date(), dryRun = false } = {}) {
  const ts = noMs(now)
  const lines = events.map((e) => ({ ts, event: e.event, id: e.id ?? null, by, ...(e.extra && typeof e.extra === 'object' ? e.extra : {}) }))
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

/** The state kept in campaign/foryou.jsonl: read/unread, put away, dismissed updates, clears, done, and the baseline. */
export function foryouState(root) {
  const putAway = new Map()
  const seen = new Set()
  const unseen = new Set()
  const dismissed = new Set()
  const done = new Map()
  // Plan 033 S2: every clear is stacked and can be undone, so a later clear does not hide an earlier undo target.
  const clears = []
  let baselineMs = null
  for (const e of readForyouLines(root)) {
    const id = typeof e.id === 'string' ? e.id : null
    const ms = timeMs(String(e.ts ?? ''))
    if (Number.isFinite(ms) && (baselineMs === null || ms < baselineMs)) baselineMs = ms
    if (e.event === 'item/put_away' && id) putAway.set(id, true)
    else if (e.event === 'item/brought_back' && id) putAway.set(id, false)
    else if (e.event === 'item/seen' && id) { seen.add(id); unseen.delete(id) }
    else if (e.event === 'item/unseen' && id) { seen.delete(id); unseen.add(id) }
    else if (e.event === 'update/dismissed' && id) dismissed.add(id)
    else if (e.event === 'update/restored' && id) dismissed.delete(id)
    else if (e.event === 'item/done' && id) done.set(id, {
      ts: typeof e.ts === 'string' ? e.ts : noMs(new Date()),
      title: typeof e.title === 'string' && e.title.trim() ? e.title.trim() : id,
      source: typeof e.source === 'string' ? e.source : null,
      go: e.go && typeof e.go === 'object' ? e.go : null,
      by: typeof e.by === 'string' ? e.by : null,
    })
    else if (e.event === 'item/undone' && id) done.delete(id)
    else if (e.event === 'updates/cleared' && e.ts) clears.push({ ts: String(e.ts), ms: timeMs(String(e.ts)) })
    else if (e.event === 'updates/uncleared') clears.pop()
  }
  const top = clears.length ? clears[clears.length - 1] : null
  const cleared = top ? top.ts : null
  const clearedMs = top ? top.ms : -Infinity
  return { putAway, seen, unseen, dismissed, done, cleared, clearedMs, baselineMs }
}

const answerOf = (a) => ({
  label: a?.label ?? '',
  reply: a?.reply ?? null,
  primary: a?.primary === true,
  ...(a?.op ? { op: a.op } : {}),
  ...(a?.open ? { open: a.open } : {}),
})
const answersOf = (list) => (Array.isArray(list) ? list.map(answerOf) : [])

const goJob = (appId) => ({ place: 'job', app_id: appId })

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

const explicitRead = (id, state, fallback) => {
  if (state.unseen.has(id)) return false
  if (state.seen.has(id)) return true
  return fallback
}
const historyRead = (at, state) => {
  if (state.baselineMs === null) return true
  const ms = timeMs(at)
  return !Number.isFinite(ms) || ms <= state.baselineMs
}

/** The final shape of one need, with source, contract fields, urgency, group and sheet state decided. */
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
  const source = raw.source
  const read = explicitRead(id, state, false)
  const title = String(raw.title ?? id)
  const answerList = answersOf(raw.answers)
  const go = raw.go
  const item = {
    id,
    source,
    needs_you: true,
    kind,
    kind_label: KIND_LABEL[kind] ?? KIND_LABEL.errand,
    urgent,
    urgent_why,
    title,
    say: raw.say === null || raw.say === undefined ? '' : String(raw.say),
    work: raw.work ?? title,
    app_id: raw.app_id ?? null,
    full: raw.full && raw.full !== raw.say ? raw.full : null,
    more: raw.more ?? null,
    meanwhile: raw.meanwhile ?? null,
    due,
    when,
    group,
    at: typeof raw.at === 'string' && raw.at ? raw.at : noMs(now),
    answers: answerList,
    reply_hint: raw.reply_hint ?? null,
    go,
    done: raw.done ?? 'answered',
    new: !read,
    read,
    put_away: state.putAway.get(id) === true,
    ...(raw.mail ? { mail: raw.mail } : {}),
  }
  return validateForyouItem(item)
}

const urgentReplyOfToday = (c) => {
  if (c.kind === 'get_ready') return /^intro call\b/i.test(String(c.title ?? '')) ? 'intro_call' : 'interview'
  if (c.kind === 'your_turn' && /^an offer\b/i.test(String(c.title ?? ''))) return 'offer'
  return null
}

const defaultGoForSource = (source) => {
  if (source === 'today' || source === 'action') return { place: 'jobs' }
  if (source === 'agency' || source === 'wayin') return { place: 'people' }
  if (source === 'surface') return { place: 'you' }
  if (source === 'track') return { place: 'team' }
  if (source === 'checks' || source === 'watch') return { place: 'jobs', tab: 'new' }
  return { place: 'search' }
}

const safeGo = (go, fallback) => {
  try { return validateForyouGo(go) } catch { return fallback }
}

/** One note-like item for All (an update, an activity event, or a done need). */
function tellItem(raw, { now, state, history = false, finished = false }) {
  finished = finished === true || raw.finished === true
  const at = typeof raw.at === 'string' && raw.at ? raw.at : noMs(now)
  const id = safeId(raw.id)
  const source = raw.source
  const fallbackRead = finished ? true : (history ? historyRead(at, state) : false)
  const read = explicitRead(id, state, fallbackRead)
  const item = {
    id,
    source,
    needs_you: false,
    kind: 'note',
    kind_label: KIND_LABEL.note,
    urgent: false,
    urgent_why: null,
    title: String(raw.title ?? id),
    say: raw.say === null || raw.say === undefined ? '' : String(raw.say),
    work: raw.work ?? null,
    app_id: raw.app_id ?? null,
    full: null,
    more: null,
    meanwhile: null,
    due: raw.due ?? null,
    when: raw.when ?? hhmm(at),
    group: 'later',
    answers: [],
    reply_hint: null,
    go: safeGo(raw.go, defaultGoForSource(source)),
    done: finished ? 'answered' : (raw.done ?? 'read'),
    at,
    new: !read,
    read,
    put_away: false,
    ...(finished ? { finished: true } : {}),
    ...(raw.by ? { by: raw.by } : {}),
    ...(raw.text !== undefined ? { text: raw.text } : {}),
  }
  return validateForyouItem(item)
}

/** The needs hj gathers from the campaign's own sources, each through the contract's source registry. */
function gatherNeeds(root, { now, state }) {
  const raw = []
  // Two owner actions can name the same role (today ids them both action:<app_id>); Needs you needs one stable id each.
  const used = new Set()
  const uniqueId = (base, title) => {
    const cleanId = safeId(base)
    if (!used.has(cleanId)) { used.add(cleanId); return cleanId }
    const slug = String(title ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'item'
    const prefix = cleanId.includes(':') ? `${cleanId}` : cleanId
    let id = safeId(`${prefix}:${slug}`)
    let n = 2
    while (used.has(id)) id = safeId(`${prefix}:${slug}:${n++}`)
    used.add(id)
    return id
  }
  const push = (item) => {
    if (state.done.has(item.id)) return
    raw.push(item)
  }
  // Dated errands and waits: today's consultations and the rest under "more".
  const t = today(root, { now })
  for (const c of [...(t.consultations ?? []), ...(t.more ?? [])]) {
    const app_id = c.app_id && c.app_id !== 'none' ? c.app_id : null
    const isAction = String(c.id).startsWith('action:')
    const source = isAction ? 'action' : 'today'
    const baseId = isAction ? String(c.id) : `today:${String(c.id)}`
    const link = httpUrl(c.link)
    const go = app_id ? goJob(app_id) : link ? { place: 'link', url: link } : defaultGoForSource(source)
    push({
      id: uniqueId(baseId, c.title),
      source,
      kind: kindOfToday(c),
      title: c.title,
      work: c.title,
      app_id,
      say: c.why ?? c.title ?? '',
      full: c.detail ?? null,
      more: null,
      meanwhile: null,
      due: isoDue(c.due),
      when: c.when ?? null,
      at: null,
      answers: c.answers ?? [],
      reply_hint: null,
      go,
      done: 'answered',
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
    push({
      id: uniqueId(`agency:${a.id}`, work),
      source: 'agency',
      kind: 'errand',
      title: `Call ${work}`,
      work,
      app_id: null,
      say: a.reason ?? '',
      more: null,
      meanwhile: null,
      due: null,
      when: null,
      answers: [{ label: "I've called", reply: `I've called ${work}.`, primary: true }],
      reply_hint: null,
      go: { place: 'people' },
      done: 'answered',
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
    push({
      id: uniqueId(`surface:${x.surface}`, label),
      source: 'surface',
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
      go: { place: 'you' },
      done: 'answered',
    })
  }
  // Finds waiting for the person's go-ahead when Find and check jobs is Ask first.
  let asked = null
  try { asked = pendingAsk(root) } catch { asked = null }
  if (asked && asked.count > 0) {
    const count = asked.count
    push({
      id: uniqueId('checks:pending', 'new jobs to check'),
      source: 'checks',
      kind: 'yes',
      title: `${count} new job${count === 1 ? '' : 's'} to check`,
      work: `${count} new job${count === 1 ? '' : 's'} from the watch`,
      app_id: null,
      say: 'You set Hax to ask before it checks new jobs from the watch. When you say so, Hax checks each one against your record and rules.',
      more: 'One or two run at a time. Jobs that are clearly out are put aside without a model run.',
      meanwhile: null,
      due: null,
      when: null,
      answers: [{ label: 'Check them', reply: 'Check the new jobs from the watch.', primary: true, op: { name: 'checks_start' } }],
      reply_hint: null,
      go: { place: 'jobs', tab: 'new' },
      done: 'answered',
    })
  }
  // A proposed track is a yes/no need: Agree adds it to the model and starts its track agent; Not now leaves it out.
  let trackDoc = []
  try { trackDoc = (awaitTrackProposals(root)).proposals } catch { trackDoc = [] }
  for (const p of trackDoc) {
    if (p.state !== 'proposed') continue
    const branches = Array.isArray(p.branches) && p.branches.length ? ` Branches: ${p.branches.join(', ')}.` : ''
    const proposedAt = /^\d{4}-\d{2}-\d{2}$/.test(String(p.proposed_on ?? '')) ? `${p.proposed_on}T00:00:00Z` : null
    push({
      id: uniqueId(`track:${p.id}`, p.name),
      source: 'track',
      kind: 'yes',
      title: `Agree to the ${p.name} track?`,
      work: `${p.name} track`,
      app_id: null,
      say: `A new track and its track agent start only when you say yes.${branches}`,
      more: p.why ? `Hax's reason: ${p.why}` : null,
      meanwhile: 'Not now leaves it out; you can reopen it later from your tracks.',
      due: null,
      when: null,
      at: proposedAt,
      answers: [
        { label: 'Agree', reply: `Agree to the ${p.name} track.`, primary: true, op: { name: 'track_agree', id: p.id } },
        { label: 'Not now', reply: 'Not now.', op: { name: 'track_decline', id: p.id } },
      ],
      reply_hint: null,
      go: { place: 'team' },
      done: 'answered',
    })
  }
  // Email accounts that need the person to sign in again.
  let accounts = []
  try { accounts = mailAccounts(root).accounts ?? [] } catch { accounts = [] }
  for (const a of accounts) {
    if (!a?.needs_reconnect) continue
    push({
      id: uniqueId(`mail:${a.label}`, 'Reconnect your email'),
      source: 'mail',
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
      go: { place: 'you', tab: 'settings' },
      done: 'answered',
    })
  }
  // Mail that asks something of the person and is not in the timeline yet.
  let fromMail = []
  try { fromMail = mailNeeds(root, { now }) } catch { fromMail = [] }
  for (const m of fromMail) {
    const openUrl = (m.answers ?? []).map((a) => httpUrl(a?.open)).find(Boolean)
    const go = safeGo(m.go, openUrl ? { place: 'link', url: openUrl } : { place: 'search' })
    push({ ...m, id: uniqueId(m.id, m.title), source: 'mail', go, done: 'answered' })
  }
  // Overdue way-in steps the agent cannot take (email, event, post or comment) become needs here.
  let wayNeeds = []
  try { wayNeeds = overdueWayNeeds(root, { now }) } catch { wayNeeds = [] }
  for (const w of wayNeeds) push({ ...w, id: uniqueId(w.id, w.title), source: 'wayin', go: safeGo(w.go, goJob(w.app_id)), done: 'answered' })
  return raw.map((r) => finishNeed(r, { now, state }))
}


/** The active notes in campaign/foryou.jsonl (Hax's and way-in updates), newest first. */
function gatherUpdates(root, { now, state }) {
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
    const text = clean(e.text ?? '')
    if (!text) continue
    const lineSource = typeof e.source === 'string' && sourceOf(e.source) ? e.source : (sourceOfId(id)?.id ?? 'hax')
    let fallbackGo = defaultGoForSource('hax')
    try { fallbackGo = foryouGoOf({ app_id: e.app_id ?? null, place: e.place ?? null }) } catch { fallbackGo = defaultGoForSource('hax') }
    const go = safeGo(e.go, fallbackGo)
    try {
      const item = tellItem({
        id, source: lineSource, title: typeof e.title === 'string' && e.title.trim() ? e.title : text, say: text,
        text, go, at: ts, when: hhmm(ts), by: typeof e.by === 'string' && e.by ? e.by : 'hax', app_id: e.app_id ?? null,
      }, { now, state, history: false })
      out.push(item)
    } catch { /* an old line the contract cannot read is left out */ }
  }
  out.sort((a, b) => {
    const ta = timeMs(a.at), tb = timeMs(b.at)
    const byTime = Number.isFinite(ta) && Number.isFinite(tb) ? tb - ta : String(b.at).localeCompare(String(a.at))
    if (byTime) return byTime
    return String(b.id).localeCompare(String(a.id))
  })
  return out
}

const roleBook = (events) => {
  const roles = new Map()
  for (const e of events) {
    if (!e || typeof e.app_id !== 'string') continue
    const cur = roles.get(e.app_id) ?? {}
    const company = typeof e.company === 'string' && e.company.trim() ? e.company.trim() : cur.company
    const role = typeof e.role === 'string' && e.role.trim() ? e.role.trim() : cur.role
    roles.set(e.app_id, { company: company ?? null, role: role ?? null })
  }
  return roles
}

const personName = (id, contactMap) => {
  const c = contactMap.get(id)
  return clean(c?.name || c?.role || id || 'Someone', 120)
}
const personLine = (id, contactMap) => {
  const c = contactMap.get(id)
  if (!c) return ''
  return [c.role, c.company].filter(Boolean).join(' at ')
}

/** Recent campaign activity the person would want to hear about, in words, each leading to its job or person. */
function gatherActivity(root, { now, state }) {
  const out = []
  if (!root) return out
  const nowMs = now.getTime()
  const since = nowMs - HISTORY_DAYS * DAY
  const inWindow = (at) => { const ms = timeMs(at); return Number.isFinite(ms) && ms >= since && ms <= nowMs + DAY }
  let contacts = []
  try { contacts = showContacts(root).contacts ?? [] } catch { contacts = [] }
  const contactMap = new Map(contacts.map((c) => [c.id, c]))
  // The timeline: replies, interviews, applications, outcomes, connected contacts, referrals and leads.
  let events = []
  try { events = effective(readTimeline(paths(root).timeline).events) } catch { events = [] }
  const roles = roleBook(events)
  const nameOfRole = (appId, e = null) => {
    const r = roles.get(appId) ?? {}
    const company = (typeof e?.company === 'string' && e.company.trim()) || r.company
    const role = (typeof e?.role === 'string' && e.role.trim()) || r.role
    return { company, role, label: [company, role].filter(Boolean).join(', ') || appId || 'a role' }
  }
  const add = (raw) => {
    try {
      // UI-1, 16 December: the Notifications feed clears and dismisses timeline activity like updates. A dismissed
      // id stays hidden; a clear hides everything up to its time, and updates_restore brings it back.
      const id = typeof raw?.id === 'string' ? raw.id : ''
      if (id && state.dismissed?.has(id)) return
      if (state.cleared !== null && state.cleared !== undefined) {
        const at = timeMs(raw?.at)
        const beforeOrAt = Number.isFinite(at) && Number.isFinite(state.clearedMs) ? at <= state.clearedMs : String(raw?.at ?? '') <= String(state.cleared)
        if (beforeOrAt) return
      }
      out.push(tellItem(raw, { now, state, history: true }))
    } catch { /* an unreadable event is left out */ }
  }
  for (const e of events) {
    if (!e || typeof e.ts !== 'string' || !inWindow(e.ts)) continue
    const appId = typeof e.app_id === 'string' && e.app_id ? e.app_id : null
    const contactId = typeof e.contact_id === 'string' && e.contact_id ? e.contact_id : null
    const isContactOnly = Boolean(contactId && (!appId || appId === contactId))
    if (e.event === 'application/submitted') {
      const { label, company, role } = nameOfRole(appId, e)
      const when = e.submitted_at ?? e.ts.slice(0, 10)
      add({
        id: `application:${e.ts}:${appId ?? 'role'}:submitted`, source: 'application', at: e.ts,
        title: `Applied to ${label}`,
        say: `${company && role ? `${role} at ${company}` : label}, sent ${when}${e.source ? ` via ${e.source}` : ''}.`,
        app_id: appId, go: appId ? goJob(appId) : defaultGoForSource('application'),
      })
    } else if (e.event === 'response/received') {
      const kind = e.kind === 'screen' ? 'intro_call' : e.kind
      if (!REPLY_KINDS[kind]) continue
      const who = isContactOnly ? personName(contactId, contactMap) : nameOfRole(appId, e).company || nameOfRole(appId, e).label
      const role = nameOfRole(appId, e).role
      const title = `${REPLY_KINDS[kind]} from ${who}`
      add({
        id: `reply:${e.ts}:${appId ?? contactId ?? 'role'}:${kind}`, source: 'reply', at: e.ts,
        title, say: role ? `For ${role}.` : (isContactOnly ? personLine(contactId, contactMap) : ''),
        app_id: appId, go: isContactOnly ? { place: 'people', person_id: contactId } : appId ? goJob(appId) : defaultGoForSource('reply'),
      })
    } else if (e.event === 'interview/scheduled') {
      const { company, role, label } = nameOfRole(appId, e)
      add({
        id: `reply:${e.ts}:${appId ?? 'role'}:interview`, source: 'reply', at: e.ts,
        title: `Interview scheduled with ${company ?? label}`,
        say: `${role ? `${role}: ` : ''}${String(e.stage ?? 'interview').replace(/_/g, ' ')} on ${e.date ?? 'a date to confirm'}.`,
        app_id: appId, go: appId ? goJob(appId) : defaultGoForSource('reply'),
      })
    } else if (e.event === 'outcome/recorded') {
      const { label, company } = nameOfRole(appId, e)
      const outcome = String(e.outcome ?? 'updated')
      add({
        id: `application:${e.ts}:${appId ?? 'role'}:outcome`, source: 'application', at: e.ts,
        title: `Outcome for ${company ?? label}: ${outcome}`,
        say: e.reason ? clean(e.reason, 240) : `Recorded on ${e.ts.slice(0, 10)}.`,
        app_id: appId, go: appId ? goJob(appId) : defaultGoForSource('application'),
      })
    } else if (e.event === 'contact/connected') {
      const id = contactId ?? appId
      if (!id) continue
      const who = personName(id, contactMap)
      const line = personLine(id, contactMap)
      add({
        id: `contact:${e.ts}:${id}:connected`, source: 'contact', at: e.ts,
        title: `Connected with ${who}`, say: line ? `${line}.` : 'Now connected.', app_id: id,
        go: { place: 'people', person_id: id },
      })
    } else if (e.event === 'referral/received') {
      const who = contactId ? personName(contactId, contactMap) : 'A contact'
      const { company, role, label } = nameOfRole(appId, e)
      const go = isContactOnly || !appId ? (contactId ? { place: 'people', person_id: contactId } : defaultGoForSource('contact')) : goJob(appId)
      add({
        id: `contact:${e.ts}:${appId ?? contactId ?? 'ref'}:referral`, source: 'contact', at: e.ts,
        title: `Referral from ${who}`,
        say: [company || label, role].filter(Boolean).join(', ') + (e.received_at ? ` on ${e.received_at}.` : '.'),
        app_id: appId ?? null, go,
      })
    } else if (e.event === 'lead/received') {
      const label = [e.company, e.role].filter(Boolean).join(', ') || 'a new role'
      add({
        id: `application:${e.ts}:${appId ?? 'lead'}:lead`, source: 'application', at: e.ts,
        title: `A lead came in: ${label}`,
        say: e.received_at ? `Received on ${e.received_at}.` : 'A recruiter wrote first.',
        app_id: appId, go: appId ? goJob(appId) : defaultGoForSource('application'),
      })
    }
  }
  // The watch's looks and finished checks.
  let checks = { looks: [] }
  try { checks = readChecks(root) } catch { checks = { looks: [] } }
  const finished = new Map()
  for (const look of checks.looks ?? []) {
    const lookAt = typeof look.at === 'string' ? look.at : null
    if (lookAt && inWindow(lookAt) && Number(look.found) > 0) {
      const n = Number(look.found)
      add({
        id: `watch:${look.id}`, source: 'watch', at: lookAt,
        title: `The watch found ${n} new job${n === 1 ? '' : 's'}`,
        say: `Looked ${look.day ?? lookAt.slice(0, 10)}${look.run ? ` (${look.run})` : ''} and found ${n} new job${n === 1 ? '' : 's'} to look at.`,
        go: { place: 'jobs', tab: 'new' },
      })
    }
    for (const item of look.items ?? []) {
      if (!item || (item.state !== 'checked' && item.state !== 'failed')) continue
      const at = typeof item.ended_at === 'string' && item.ended_at ? item.ended_at : lookAt
      if (!at || !inWindow(at)) continue
      const prev = finished.get(item.app_id)
      if (prev && timeMs(prev.at) > timeMs(at)) continue
      const word = item.state === 'failed' ? 'could not be checked'
        : item.verdict === 'APPLY' ? 'worth applying'
          : item.verdict === 'MAYBE' ? 'worth a look'
            : item.verdict === 'SKIP' || /not for you/i.test(String(item.outcome ?? '')) ? 'not for you'
              : 'checked'
      const label = [item.company, item.role].filter(Boolean).join(', ') || item.app_id
      finished.set(item.app_id, {
        id: `checks:${item.app_id}`, source: 'checks', at,
        title: `Checked ${label}: ${word}`,
        say: item.reason ? clean(item.reason, 240) : 'Hax checked it against your record and rules.',
        app_id: item.app_id, go: item.app_id ? goJob(item.app_id) : { place: 'jobs', tab: 'new' },
      })
    }
  }
  for (const raw of finished.values()) add(raw)
  // Needs the person finished on the board, kept in campaign/foryou.jsonl as item/done lines.
  for (const [id, d] of state.done) {
    const source = (d.source && sourceOf(d.source)) ? d.source : (sourceOfId(id)?.id ?? null)
    if (!source) continue
    const go = safeGo(d.go, defaultGoForSource(source))
    const text = String(d.title ?? id).replace(/^Done:\s*/i, '')
    add({
      id, source, at: d.ts, title: `Done: ${text}`, say: 'You finished this. It no longer waits on you.',
      go, finished: true, text: `Done: ${text}`,
    })
  }
  return out
}

/** Needs you, in one read: `{ at, needs, updates, items, sources, counts }`. Read-only. */
export function foryou(root, { now = new Date() } = {}) {
  const state = foryouState(root)
  const needs = gatherNeeds(root, { now, state })
  const time = (n) => { const ms = timeMs(n.due); return Number.isFinite(ms) ? ms : Infinity }
  needs.sort((a, b) => (Number(b.urgent) - Number(a.urgent)) || (time(a) - time(b)) || String(a.id).localeCompare(String(b.id)))
  const updates = gatherUpdates(root, { now, state })
  const activity = gatherActivity(root, { now, state })
  const byId = new Map()
  for (const item of [...needs, ...updates, ...activity]) byId.set(item.id, item)
  const items = [...byId.values()].sort((a, b) => {
    const ta = timeMs(a.at), tb = timeMs(b.at)
    const byTime = Number.isFinite(ta) && Number.isFinite(tb) ? tb - ta : String(b.at).localeCompare(String(a.at))
    if (byTime) return byTime
    return String(b.id).localeCompare(String(a.id))
  })
  const active = needs.filter((n) => !n.put_away)
  const counts = {
    needs: active.length,
    urgent: active.filter((n) => n.urgent).length,
    put_away: needs.filter((n) => n.put_away).length,
    updates: updates.length,
    updates_unread: updates.filter((u) => !u.read).length,
    unread: items.filter((i) => i.read !== true && i.finished !== true).length,
    all: items.length,
    done: items.filter((i) => i.finished === true).length,
  }
  return { at: noMs(now), needs, updates, items, sources: FORYOU_SOURCES, counts }
}

/** Hax tells the person something: one note on the board through the one post function, with Hax's source. */
export function foryouTell(root, { text, title = null, app_id = null, place = null, go = null, dryRun = false, now = new Date() } = {}) {
  const out = postForyouNote(root, { source: 'hax', text, title, app_id, place, go, now, dryRun })
  const line = out.line
  return {
    said: `Added a note: ${out.clean}`,
    id: line.id,
    source: out.source,
    at: line.ts,
    when: hhmm(line.ts),
    by: 'hax',
    text: out.clean,
    ...(out.cleanTitle ? { title: out.cleanTitle } : {}),
    go: out.target,
    file: FORYOU_FILE,
    dry_run: dryRun,
    wrote: !dryRun,
  }
}

export function asForyouText(r) {
  const c = r.counts
  const lines = [`Needs you, ${r.at}: ${c.needs} need${c.needs === 1 ? '' : 's'} you${c.urgent ? `, ${c.urgent} urgent` : ''}${c.put_away ? `, ${c.put_away} put away` : ''}; ${c.updates} update${c.updates === 1 ? '' : 's'} (${c.updates_unread} unread), ${c.unread ?? 0} unread in all.`]
  if (!r.needs.length) lines.push('Nothing needs you.')
  for (const n of r.needs) {
    const bits = [n.put_away ? '[put away]' : null, n.urgent ? '[urgent]' : null, `${n.kind_label}`, n.title, n.work && n.work !== n.title ? `- ${n.work}` : null, n.when ? `(${n.when})` : null].filter(Boolean).join(' ')
    lines.push(`  ${bits}${n.urgent_why ? `: ${n.urgent_why}` : ''}`)
  }
  if (r.updates.length) {
    lines.push(`Updates (${r.updates.length}):`)
    for (const u of r.updates) lines.push(`  ${u.read ? ' ' : '*'} ${u.when} ${u.by}: ${u.say}`)
  }
  return lines.join('\n')
}

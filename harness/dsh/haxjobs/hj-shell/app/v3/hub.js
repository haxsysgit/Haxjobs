// Plan 033 stream B: the For you hub's pure shaping. The hub read, For you, watch, jobs, the job people, events and
// mail go in; the opening line's sentences and links, the folded inbox rows, the unread split and the ruled lines
// come out. No React, no DOM, no CSS, no network: tested through the client's shape in the VM loader.
import { shapeForyou } from '../foryou.js'
import { jobRef, updateRef } from './ask.js'
import { dateFormat } from '../when.js'

export const HUB_PER_PAGE = 12
export const HUB_FOLD_MS = 60 * 60 * 1000
export const SEEN_PREFIX = 'haxjobs.hub.seen.'
export const LOCALE = 'en-GB'
export const ZONE = 'Europe/London'

const clean = (value) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '')
const asList = (value) => (Array.isArray(value) ? value : [])
const msOf = (value) => {
  if (value instanceof Date) return value.getTime()
  if (typeof value === 'number') return value
  const ms = Date.parse(String(value ?? ''))
  return Number.isFinite(ms) ? ms : Date.now()
}
const isoOf = (value) => { const ms = typeof value === 'string' ? Date.parse(value) : msOf(value); return Number.isFinite(ms) ? ms : null }
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

const DAY_MS = 864e5
/** Looking is Hax's work, not news: boards read, and jobs checked and found wrong for the person. */
const isLooking = (i) => i?.kind === 'watch' || (i?.kind === 'scored' && /^skip$/i.test(clean(i.words))) || (i?.kind === 'binned' && /72 hours/i.test(clean(i.words)))

/**
 * What the person wants to hear about: employers, applications, jobs worth a look. All of Hax's looking in the last week is
 * one sentence with its true counts, instead of a row for every board read and every job that was not right.
 */
export function searchNews(items, now = Date.now()) {
  const list = asList(items).filter((i) => i && typeof i === 'object')
  const week = list.filter((i) => { const at = isoOf(i.at); return at !== null && msOf(now) - at < 7 * DAY_MS })
  const found = week.filter((i) => i.kind === 'watch').reduce((n, i) => n + (Number(i.found) || 0), 0)
  const checked = week.filter((i) => i.kind === 'scored')
  const kept = checked.filter((i) => !isLooking(i)).length
  const parts = [found ? `found ${found} new ${found === 1 ? 'job' : 'jobs'}` : '', checked.length ? `checked ${checked.length}` : ''].filter(Boolean)
  const verdict = !checked.length ? '' : kept ? ` ${kept} ${kept === 1 ? 'is' : 'are'} worth a look.` : checked.length === 1 ? ' It was not right for you.' : ' None of those were right for you.'
  // One job is one row: its newest news, not every step it took to get there.
  const told = new Map()
  for (const i of list) {
    if (isLooking(i) || !i.app_id) continue
    const last = told.get(i.app_id)
    if (!last || (isoOf(i.at) ?? 0) > (isoOf(last.at) ?? 0)) told.set(i.app_id, i)
  }
  return { news: list.filter((i) => !isLooking(i) && (!i.app_id || told.get(i.app_id) === i)), looking: parts.length ? `This week Hax ${parts.join(' and ')}.${verdict}` : '' }
}

/** The localStorage key for one person's last visit to the hub. */
export function seenKey(personId) { return `${SEEN_PREFIX}${personId || 'person'}` }

/** The last visit's time in milliseconds, 0 when none is stored or storage is off. */
export function readSeen(personId, storage = null) {
  try {
    const store = storage ?? globalThis.localStorage
    const raw = store?.getItem?.(seenKey(personId))
    const n = Number(raw)
    return Number.isFinite(n) && n > 0 ? n : 0
  } catch { return 0 }
}

/** Store the visit time; returns it. */
export function writeSeen(personId, at, storage = null) {
  const ms = msOf(at)
  try {
    const store = storage ?? globalThis.localStorage
    store?.setItem?.(seenKey(personId), String(ms))
  } catch { /* storage may be off */ }
  return ms
}

function zoneParts(ms) {
  const date = new Date(ms)
  if (Number.isNaN(date.getTime())) return null
  try {
    const parts = dateFormat('en-CA', {
      timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'long',
    }).formatToParts(date)
    const p = Object.fromEntries(parts.map((x) => [x.type, x.value]))
    return { y: Number(p.year), m: Number(p.month), d: Number(p.day), h: Number(p.hour), minute: Number(p.minute), weekday: p.weekday }
  } catch { return null }
}

function dayKey(ms) {
  const p = zoneParts(ms)
  if (p) return `${p.y}-${String(p.m).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`
  const d = new Date(ms)
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`
}

function dayNumber(key) {
  const [y, m, d] = String(key).split('-').map(Number)
  if (!y || !m || !d) return NaN
  return Math.round(Date.UTC(y, m - 1, d) / 86400000)
}

function daysBetween(fromKey, toKey) {
  const a = dayNumber(fromKey), b = dayNumber(toKey)
  return Number.isFinite(a) && Number.isFinite(b) ? b - a : null
}

/** "09:41" in London. */
export function timeLabel(ms) {
  const p = zoneParts(ms)
  if (p) return `${String(p.h).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}`
  const d = new Date(ms)
  return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`
}

function dateLabel(ms) {
  const p = zoneParts(ms)
  if (p) return `${p.d} ${MONTHS[p.m - 1] ?? ''}`.trim()
  const d = new Date(ms)
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()] ?? ''}`.trim()
}

function weekdayLabel(ms) {
  const p = zoneParts(ms)
  if (p && WEEKDAYS.includes(p.weekday)) return p.weekday
  const d = new Date(ms)
  return WEEKDAYS[d.getUTCDay()] ?? ''
}

/** The day heading for a row: Today, Yesterday, a weekday in the last week, else the date. */
export function dayLabel(at, now = Date.now()) {
  const ms = isoOf(at)
  if (ms === null) return ''
  const diff = daysBetween(dayKey(ms), dayKey(msOf(now)))
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Yesterday'
  if (diff !== null && diff > 1 && diff < 7) return weekdayLabel(ms)
  return dateLabel(ms)
}

/** The last visit in words, for the inbox heading: "Tuesday 19:40". */
export function lastSeenLabel(lastSeen, now = Date.now()) {
  const last = Number(lastSeen)
  if (!Number.isFinite(last) || last <= 0) return 'First look'
  const diff = daysBetween(dayKey(last), dayKey(msOf(now)))
  const time = timeLabel(last)
  if (diff === 0) return `Today ${time}`
  if (diff === 1) return `Yesterday ${time}`
  if (diff !== null && diff > 1 && diff < 7) return `${weekdayLabel(last)} ${time}`
  return `${dateLabel(last)} ${time}`
}

/** The period after "since you looked": this morning, yesterday, Tuesday, 9 December. */
export function periodLabel(lastSeen, now = Date.now()) {
  const last = Number(lastSeen)
  if (!Number.isFinite(last) || last <= 0) return ''
  const diff = daysBetween(dayKey(last), dayKey(msOf(now)))
  if (diff === 0) {
    const p = zoneParts(last)
    const h = p ? p.h : new Date(last).getUTCHours()
    if (h < 12) return 'this morning'
    if (h < 18) return 'this afternoon'
    return 'this evening'
  }
  if (diff === 1) return 'yesterday'
  if (diff !== null && diff > 1 && diff < 7) return weekdayLabel(last)
  return dateLabel(last)
}

const pretty = (value) => {
  const s = clean(value)
  if (!s) return ''
  if (s === 'APPLY') return 'worth applying'
  if (s === 'MAYBE') return 'worth a look'
  if (s === 'SKIP') return 'not for you'
  return s.replace(/[_-]+/g, ' ').replace(/\b[a-z]/g, (c) => c.toUpperCase())
}
const verdictWords = (words) => {
  const s = clean(words).toUpperCase()
  if (s === 'APPLY') return 'worth applying'
  if (s === 'MAYBE') return 'worth a look'
  if (s === 'SKIP') return 'not for you'
  return clean(words).toLowerCase()
}

export function jobLabel(item) {
  const company = clean(item?.company)
  const role = clean(item?.role)
  if (company && role) return `${company}, ${role}`
  return role || company || clean(item?.app_id) || ''
}

export function personLabel(item) {
  const name = clean(item?.name)
  const company = clean(item?.company)
  if (name && company) return `${name} at ${company}`
  return name || company || clean(item?.role) || ''
}

function singleTitle(item) {
  const kind = item?.kind
  if (kind === 'watch') return 'The watch'
  if (kind === 'contact_found' || kind === 'outreach') return personLabel(item) || jobLabel(item) || 'A person'
  if ((kind === 'reply' || kind === 'interview' || kind === 'offer') && item?.contact_id && (clean(item?.name) || !item?.app_id)) {
    return personLabel(item) || jobLabel(item) || 'A person'
  }
  return jobLabel(item) || personLabel(item) || 'A role'
}

const OUTREACH_WORD = { connection_request: 'connection request', message: 'message', email: 'email', comment: 'comment', linkedin: 'message' }
function singleDetail(item) {
  const kind = item?.kind
  const words = clean(item?.words)
  switch (kind) {
    case 'scored': return `checked: ${verdictWords(words)}`
    case 'staged': return 'packed, waiting for your go-ahead'
    case 'submitted': return 'sent'
    case 'rejection': return 'said no'
    case 'reply': {
      if (words === 'reply') return 'replied to your message'
      if (words === 'acknowledged') return 'acknowledged your application'
      if (words === 'task') return 'sent you a task'
      if (words === 'intro_call' || words === 'screen') return 'asked for an intro call'
      if (words === 'interview') return 'asked you to an interview'
      if (words === 'offer') return 'made an offer'
      if (words === 'no_response') return 'no reply yet'
      return words ? `replied: ${pretty(words)}` : 'replied'
    }
    case 'interview': {
      if (!words || words === 'interview') return 'asked you to an interview'
      if (words === 'intro_call' || words === 'screen') return 'asked for an intro call'
      return `interview: ${pretty(words)}`
    }
    case 'offer': return 'made an offer'
    case 'contact_found': return words ? `found: ${pretty(words)}` : 'found'
    case 'outreach': return words ? `sent a ${OUTREACH_WORD[words] || pretty(words).toLowerCase()}` : 'reached out'
    case 'binned': return 'put aside'
    case 'saved': return words === 'mid_fill' ? 'saved mid-fill' : 'saved to come back to'
    case 'watch': return words || 'looked at the boards'
    default: return words || ''
  }
}

const unique = (list) => [...new Set(list.filter(Boolean))]

function namesOf(items, kind) {
  const list = unique(items.map((item) => (['contact_found', 'outreach'].includes(kind) || (item.contact_id && !item.app_id && kind !== 'rejection'))
    ? personLabel(item) : jobLabel(item)))
  if (list.length <= 3) return list.join(', ')
  return `${list.slice(0, 3).join(', ')} and ${list.length - 3} more`
}

/** One folded row's words: the bold name or count, the lighter what-happened, the actor and the time. */
export function rowView(row) {
  const items = asList(row?.items)
  const kind = row?.kind
  const count = Number(row?.count) || items.length || 1
  const latest = row?.latest ?? items[0] ?? row ?? {}
  let title
  let detail
  if (count > 1) {
    switch (kind) {
      case 'rejection': {
        title = `${count} employers said no`
        const companies = unique(items.map((i) => clean(i.company) || jobLabel(i))).filter(Boolean)
        detail = companies.length <= 3 ? companies.join(', ') : `${companies.slice(0, 3).join(', ')} and ${companies.length - 3} more`
        break
      }
      case 'watch':
        title = 'The watch'
        detail = `${count} looks: ${singleDetail(latest)}`
        break
      case 'scored': title = `${count} roles checked`; detail = namesOf(items, kind); break
      case 'staged': title = `${count} roles packed`; detail = namesOf(items, kind); break
      case 'submitted': title = `${count} applications sent`; detail = namesOf(items, kind); break
      case 'reply': title = `${count} replies`; detail = namesOf(items, kind); break
      case 'interview': title = `${count} interviews`; detail = namesOf(items, kind); break
      case 'offer': title = `${count} offers`; detail = namesOf(items, kind); break
      case 'contact_found': title = `${count} people found`; detail = namesOf(items, kind); break
      case 'outreach': title = `${count} people reached`; detail = namesOf(items, kind); break
      case 'binned': title = `${count} roles put aside`; detail = namesOf(items, kind); break
      case 'saved': title = `${count} roles saved`; detail = namesOf(items, kind); break
      default: title = `${count} changes`; detail = namesOf(items, kind)
    }
  } else {
    title = singleTitle(latest)
    detail = singleDetail(latest)
  }
  // One hiring can have older postings: say when a line came from one, so it never reads as the current application.
  if (asList(row?.items).some((item) => item?.earlier === true) && detail) {
    detail = `${detail} (${count > 1 ? 'earlier applications included' : 'earlier application'})`
  }
  return {
    title, detail,
    actor: clean(row?.actor ?? latest.actor),
    time: timeLabel(isoOf(row?.at ?? latest.at) ?? Date.now()),
    at: row?.at ?? latest.at,
    atMs: row?.atMs ?? isoOf(row?.at ?? latest.at) ?? 0,
    count,
    kind,
  }
}

/** Fold several of the same kind by the same actor within the hour into one row. Newest first. */
export function foldItems(items, { windowMs = HUB_FOLD_MS } = {}) {
  const list = asList(items)
    .filter((i) => i && typeof i === 'object' && typeof i.at === 'string')
    .map((i) => ({ ...i, atMs: isoOf(i.at) }))
    .filter((i) => i.atMs !== null)
    .sort((a, b) => b.atMs - a.atMs || String(a.kind).localeCompare(String(b.kind)) || String(a.company ?? '').localeCompare(String(b.company ?? '')))
  const groups = []
  for (const item of list) {
    const last = groups[groups.length - 1]
    if (last && last.kind === item.kind && last.actor === item.actor && last.atMs - item.atMs <= windowMs) {
      last.items.push(item)
      last.count = last.items.length
      continue
    }
    groups.push({
      id: `${item.kind}:${item.at}:${groups.length}`,
      kind: item.kind, actor: item.actor, at: item.at, atMs: item.atMs,
      items: [item], count: 1, latest: item,
      app_id: item.app_id ?? null, contact_id: item.contact_id ?? null,
      company: item.company ?? null, role: item.role ?? null, name: item.name ?? null,
    })
  }
  return groups
}

/** Rows newer than the last visit, and the ones already seen. */
export function splitByLastSeen(rows, lastSeen) {
  const cut = Number.isFinite(Number(lastSeen)) ? Number(lastSeen) : 0
  const fresh = []
  const seen = []
  for (const row of asList(rows)) {
    if (Number(row?.atMs) > cut) fresh.push(row)
    else seen.push(row)
  }
  return { fresh, seen }
}

/** The inbox blocks to draw, limited to `limit` rows: day headings, the unread divider and rows with their view. */
export function inboxBlocks(rows, { lastSeen = 0, now = Date.now(), limit = HUB_PER_PAGE } = {}) {
  const all = asList(rows)
  // A first look marks the last day as new, the same window the opening line speaks of.
  if (!(Number(lastSeen) > 0)) lastSeen = msOf(now) - 864e5
  const cap = Number.isFinite(Number(limit)) && Number(limit) > 0 ? Math.trunc(Number(limit)) : HUB_PER_PAGE
  const sliced = all.slice(0, cap)
  const cut = Number.isFinite(Number(lastSeen)) ? Number(lastSeen) : 0
  const hasFresh = all.some((r) => Number(r?.atMs) > cut)
  const hasSeen = all.some((r) => Number(r?.atMs) <= cut)
  const blocks = []
  let lastDay = null
  let divider = false
  for (const row of sliced) {
    const fresh = Number(row.atMs) > cut
    if (!divider && hasFresh && hasSeen && !fresh) {
      blocks.push({ type: 'divider', label: 'what you had already seen' })
      divider = true
    }
    const day = dayLabel(row.at, now)
    if (day && day !== lastDay) {
      blocks.push({ type: 'day', label: day })
      lastDay = day
    }
    blocks.push({ type: 'row', row, view: rowView(row), fresh })
  }
  return { blocks, total: all.length, shown: sliced.length, hasMore: all.length > sliced.length }
}

/** Where an inbox row opens: A job, Network, the Watch sheet, Under the desk, or Jobs on a stage. */
export function rowDestination(row) {
  const kind = row?.kind
  const items = asList(row?.items)
  const latest = row?.latest ?? items[0] ?? row ?? {}
  const count = Number(row?.count) || items.length || 1
  if (kind === 'watch') return { type: 'watch' }
  if (latest.session_id || kind === 'run') return { type: 'desk', sessionId: latest.session_id ?? null }
  if (count > 1) {
    if (kind === 'rejection') return { type: 'jobs', tab: 'back' }
    if (kind === 'contact_found' || kind === 'outreach') return { type: 'network' }
    if (kind === 'staged') return { type: 'jobs', tab: 'ready' }
    if (kind === 'scored') return { type: 'jobs', tab: 'decide' }
    if (kind === 'submitted') return { type: 'jobs', tab: 'sent' }
    if (kind === 'reply' || kind === 'interview' || kind === 'offer') return { type: 'jobs', tab: 'back' }
    if (kind === 'binned') return { type: 'jobs', tab: 'aside' }
    if (kind === 'saved') return { type: 'jobs', tab: 'later' }
  }
  if (kind === 'contact_found' || kind === 'outreach') return { type: 'network' }
  if (latest.contact_id && kind !== 'rejection' && (!latest.app_id || ['reply', 'interview', 'offer'].includes(kind))) {
    return { type: 'network' }
  }
  if (latest.app_id) return { type: 'job', appId: latest.app_id }
  if (latest.contact_id) return { type: 'network' }
  if (kind === 'rejection') return { type: 'jobs', tab: 'back' }
  if (kind === 'staged') return { type: 'jobs', tab: 'ready' }
  if (kind === 'submitted') return { type: 'jobs', tab: 'sent' }
  return { type: 'jobs', tab: 'decide' }
}

/** Where a Track team row on the hub opens, the same as Track team's own row. */
export function teamDestination(row, { leadId = null, haxRuns = [], leadBusy = false } = {}) {
  const runs = asList(haxRuns).filter((r) => r && r.id)
  if (row?.kind === 'hax') {
    if (!leadBusy && runs.length === 1) return { type: 'desk', sessionId: runs[0].id }
    if (!leadBusy && runs.length > 1) return { type: 'desk', sessionId: null }
    if (!leadBusy && row.state === 'listening' && asList(row.work).length) return { type: 'deskwork', trackId: 'hax' }
    return { type: 'hax' }
  }
  if (row?.kind === 'track') {
    if (row.state !== 'working' && row.state !== 'waiting' && asList(row.work).length) return { type: 'deskwork', trackId: row.tagId ?? row.id ?? null }
    if (row.sessionId) return { type: 'desk', sessionId: row.sessionId }
    return { type: 'desk', sessionId: null }
  }
  return { type: 'hax' }
}

const seg = (text, link = null) => (link ? { text, link } : { text })
const jobLink = (appId) => (appId ? { type: 'job', appId } : null)
const jobsLink = (tab) => ({ type: 'jobs', tab })
const watchLink = () => ({ type: 'watch' })
const networkLink = (tab = null) => (tab ? { type: 'network', tab } : { type: 'network' })
const needsLink = () => ({ type: 'needs' })
const connectorLink = () => ({ type: 'you', tab: 'connectors', connector: 'gmail' })
const joinSegments = (segments) => segments.map((s) => s.text).join('')

function capitalizeSegments(segments) {
  if (!segments.length) return segments
  const first = segments[0]
  const text = String(first.text ?? '')
  if (!text) return segments
  const changed = text[0].toUpperCase() + text.slice(1)
  return [{ ...first, text: changed }, ...segments.slice(1)]
}

function lowerLead(segments) {
  if (!segments.length) return segments
  const first = segments[0]
  const text = String(first.text ?? '')
  if (!text || first.link) return segments
  if (/^Hax\b/.test(text)) return segments
  const changed = text[0].toLowerCase() + text.slice(1)
  return [{ ...first, text: changed }, ...segments.slice(1)]
}

function sentenceWithPrefix(prefix, segments) {
  const body = prefix ? lowerLead(segments) : capitalizeSegments(segments)
  return prefix ? [seg(prefix), ...body] : body
}

function watchSentence(watch, errors) {
  if (errors?.watch) return { kind: 'failed', segments: [seg('Could not read the watch.')] }
  if (!watch || watch.in_use === false) return null
  const next = clean(watch.next_run_when) || (watch.next_run ? timeLabel(isoOf(watch.next_run) ?? Date.now()) : '')
  if (next) return { kind: 'next', segments: [seg(`The watch looks again ${/^\d/.test(next) ? `at ${next}` : `on ${next.replace(' ', ' at ')}`}.`)] }
  return { kind: 'none', segments: [seg('The watch has no next look set.')] }
}

function needsSentence(needs, urgent, errors) {
  if (errors?.foryou) return null
  const count = asList(needs).length
  if (!count) return null
  if (count === 1) {
    const title = clean(needs[0]?.title || needs[0]?.say || needs[0]?.work) || 'it'
    return [seg('One thing needs you: '), seg(title, needsLink()), seg('.')]
  }
  return [seg(`${count} things need you`), urgent ? seg(`, ${urgent} urgent`) : seg(''), seg('.')].filter((s) => s.text)
}

function linkForRow(row) {
  const dest = rowDestination(row)
  if (dest.type === 'job') return jobLink(dest.appId)
  if (dest.type === 'jobs') return jobsLink(dest.tab)
  if (dest.type === 'watch') return watchLink()
  if (dest.type === 'network') return networkLink()
  if (dest.type === 'desk') return { type: 'desk', sessionId: dest.sessionId ?? null }
  if (dest.type === 'hax') return { type: 'hax' }
  return null
}

/**
 * The opening line: two or three short sentences from what changed since the last visit and what waits on the person.
 * Every thing named is a link. Pure templates, never free text.
 */
export function openingLine({ hub = null, errors = {}, loaded = true, foryou = null, watch = null, lastSeen = 0, now = Date.now() } = {}) {
  const nowMs = msOf(now)
  // A first look (no visit stored) speaks of the last day, as the morning report did, not of the whole fortnight.
  const firstLook = !(Number(lastSeen) > 0)
  const last = firstLook ? nowMs - 864e5 : Number(lastSeen)
  const shapedForyou = errors?.foryou ? null : shapeForyou(foryou)
  const needs = shapedForyou ? shapedForyou.needsActive : []
  const urgent = shapedForyou ? shapedForyou.counts.urgent : 0
  const finish = (state, sentences) => {
    const kept = sentences.filter((s) => Array.isArray(s) && s.length).map((s) => s.filter((x) => x && x.text)).filter((s) => s.length)
    return { state, sentences: kept, text: kept.map(joinSegments).join(' ') }
  }
  if (loaded === false && !hub) {
    return finish('loading', [[seg('Reading what changed since you looked…')]])
  }
  if (errors?.hub || !hub) {
    const sentences = [[seg('Could not read what changed since you looked.')]]
    const watchLine = watchSentence(watch, errors)
    if (watchLine) sentences.push(watchLine.segments)
    const waiting = needsSentence(needs, urgent, errors)
    if (waiting) sentences.push(waiting)
    return finish('failed', sentences.slice(0, 3))
  }
  const rows = foldItems(hub?.items ?? [])
  const { fresh } = splitByLastSeen(rows, last)
  const period = periodLabel(last, nowMs)
  const prefix = firstLook ? 'In the last day, ' : `Since ${period}, `
  if (!fresh.length) {
    const first = firstLook ? 'Nothing new in the last day.' : `Nothing new since you looked ${period}.`
    const sentences = [[seg(first)]]
    const watchLine = watchSentence(watch, errors)
    if (watchLine) sentences.push(watchLine.segments)
    const waiting = needsSentence(needs, urgent, errors)
    if (waiting) sentences.push(waiting)
    return finish('quiet', sentences.slice(0, 3))
  }
  const total = fresh.reduce((n, row) => n + (Number(row.count) || 1), 0)
  if (total === 1) {
    const row = fresh[0]
    const item = row.latest ?? row
    const title = singleTitle(item)
    const detail = singleDetail(item)
    const link = linkForRow(row)
    const kind = row.kind
    let sentence
    if (kind === 'watch') {
      const linkText = prefix ? 'the watch' : 'The watch'
      sentence = sentenceWithPrefix(prefix, [seg(linkText, link), seg(` ${detail}.`)])
    } else if (kind === 'scored') {
      sentence = sentenceWithPrefix(prefix, [seg('The team checked '), seg(title, link), seg(`: ${verdictWords(item.words)}.`)])
    } else if (kind === 'staged') {
      sentence = sentenceWithPrefix(prefix, [seg(title, link), seg(' is packed and waiting for your go-ahead.')])
    } else if (kind === 'submitted') {
      sentence = sentenceWithPrefix(prefix, [seg(title, link), seg(' was sent.')])
    } else if (kind === 'rejection') {
      sentence = sentenceWithPrefix(prefix, [seg(title, link), seg(' said no.')])
    } else if (kind === 'contact_found') {
      sentence = sentenceWithPrefix(prefix, [seg('Hax found '), seg(title, link), seg('.')])
    } else if (kind === 'outreach') {
      sentence = sentenceWithPrefix(prefix, [seg('Hax '), seg(detail, link), seg(` to ${title}.`)])
    } else if (kind === 'reply' || kind === 'interview' || kind === 'offer' || kind === 'binned' || kind === 'saved') {
      sentence = sentenceWithPrefix(prefix, [seg(title, link), seg(` ${detail}.`)])
    } else {
      sentence = sentenceWithPrefix(prefix, [seg(title), seg(detail ? ` ${detail}.` : '.')])
    }
    const sentences = [sentence]
    const waiting = needsSentence(needs, urgent, errors)
    if (waiting) sentences.push(waiting)
    return finish('changed', sentences)
  }
  // Many changes: clause templates, folded by kind and actor. At most three clauses, the ones that matter most to the
  // person first (an offer, an interview, a reply, a pack waiting on them), so the opening stays two short sentences.
  const ofKind = (kind) => fresh.filter((r) => r.kind === kind)
  const sum = (list) => list.reduce((n, r) => n + (Number(r.count) || 1), 0)
  const allItems = (list) => list.flatMap((r) => asList(r.items))
  const ranked = []
  const add = (rank, clause) => ranked.push({ rank, clause })
  const offerCount = sum(ofKind('offer'))
  if (offerCount) add(1, [seg(`${offerCount} ${offerCount === 1 ? 'offer' : 'offers'}`, jobsLink('back')), seg(offerCount === 1 ? ' came in' : ' came in')])
  const interviewCount = sum(ofKind('interview'))
  if (interviewCount) add(2, [seg(`${interviewCount} ${interviewCount === 1 ? 'interview' : 'interviews'}`, jobsLink('back')), seg(' to prepare for')])
  const replies = sum(ofKind('reply'))
  if (replies) add(3, [seg(`${replies} ${replies === 1 ? 'employer' : 'employers'} wrote back`, jobsLink('back'))])
  const stagedRows = ofKind('staged')
  if (stagedRows.length) {
    const n = sum(stagedRows)
    if (n === 1 && stagedRows.length === 1) {
      const item = stagedRows[0].latest ?? allItems(stagedRows)[0]
      add(4, [seg(jobLabel(item), jobLink(item.app_id)), seg(' is packed and waiting for your go-ahead')])
    } else {
      add(4, [seg(`${n} roles are packed`, jobsLink('ready')), seg(' and waiting for your go-ahead')])
    }
  }
  const rejections = ofKind('rejection')
  const rejectionCount = sum(rejections)
  const mail = fresh.some((r) => String(r.actor ?? '').includes('from your mail'))
  if (rejectionCount) {
    const lead = mail ? [seg('Hax read your mail and ')] : []
    const names = unique(allItems(rejections).map((i) => clean(i.company) || jobLabel(i))).filter(Boolean)
    const text = `${rejectionCount} ${rejectionCount === 1 ? 'employer' : 'employers'} said no`
    add(5, rejectionCount === 1 && names.length === 1
      ? [...lead, seg(names[0], jobLink(rejections[0].latest?.app_id ?? null)), seg(' said no')]
      : [...lead, seg(text, jobsLink('back'))])
  }
  const submitted = sum(ofKind('submitted'))
  if (submitted) add(6, [seg(`${submitted} ${submitted === 1 ? 'application went' : 'applications went'} out`, jobsLink('sent'))])
  const scoredRows = ofKind('scored')
  if (scoredRows.length) {
    const n = sum(scoredRows)
    add(7, [seg('the team checked '), seg(`${n} ${n === 1 ? 'role' : 'roles'}`, jobsLink('decide'))])
  }
  const contactCount = sum(ofKind('contact_found'))
  if (contactCount) add(8, [seg('Hax found '), seg(`${contactCount} ${contactCount === 1 ? 'person' : 'people'}`, networkLink()), seg(' worth reaching')])
  const outreachCount = sum(ofKind('outreach'))
  if (outreachCount) add(9, [seg('Hax wrote to '), seg(`${outreachCount} ${outreachCount === 1 ? 'person' : 'people'}`, networkLink())])
  const watches = ofKind('watch')
  if (watches.length) {
    const latest = watches[0].latest ?? {}
    const found = watches.reduce((n, r) => n + asList(r.items).reduce((m, i) => m + (Number(i.found) || 0), 0), 0)
    add(10, [seg('the watch', watchLink()), seg(found ? ` found ${found} new ${found === 1 ? 'role' : 'roles'}` : ' found nothing new')])
    void latest
  }
  if (mail && !rejectionCount) add(11, [seg('Hax read your mail')])
  ranked.sort((a, b) => a.rank - b.rank)
  const clauses = ranked.slice(0, 3).map((r) => r.clause)
  if (!clauses.length) clauses.push([seg(`${total} changes`)])
  const sentences = []
  const firstClause = prefix ? sentenceWithPrefix(prefix, clauses[0]) : capitalizeSegments(clauses[0])
  sentences.push([...firstClause, seg('.')])
  // Each further clause is its own short sentence: "and ... and ..." reads as a list, not as Hax talking.
  for (const clause of clauses.slice(1)) sentences.push([...capitalizeSegments(clause), seg('.')])
  const waiting = needsSentence(needs, urgent, errors)
  if (waiting) {
    if (sentences.length < 3) sentences.push(waiting)
    else sentences[2] = [...sentences[2].slice(0, -1), seg(' '), ...waiting]
  }
  return finish('changed', sentences.slice(0, 3))
}

function mailLine(mail, errors) {
  if (errors?.mail || !mail || typeof mail !== 'object') return { error: true, segments: [seg('Could not read Mail.')] }
  const accounts = asList(mail.accounts).filter((a) => a && typeof a === 'object')
  if (accounts.some((a) => a.needs_reconnect === true)) {
    const lastRead = accounts.filter((a) => typeof a.synced_at === 'string' && a.synced_at).map((a) => isoOf(a.synced_at)).filter((n) => Number.isFinite(n)).sort((a, b) => b - a)[0]
    const when = lastRead === undefined ? '' : ` · Hax last read it ${dayKey(lastRead) === dayKey(Date.now()) ? 'at ' + timeLabel(lastRead) : dateLabel(lastRead)}`
    return { error: false, segments: [seg(`Sign-in needed${when}`, connectorLink())] }
  }
  const connected = accounts.filter((a) => a.needs_reconnect !== true && (a.connected === true || a.password_set === true))
  if (!connected.length) return { error: false, segments: [seg('Not connected', connectorLink()), seg(' · Connect Gmail', connectorLink())] }
  const synced = connected.map((a) => isoOf(a.synced_at)).filter((n) => n !== null).sort((a, b) => b - a)[0]
  if (synced === undefined) return { error: false, segments: [seg('Connected · not read yet', connectorLink())] }
  const p = zoneParts(synced)
  const when = p ? `${p.d} ${MONTHS[p.m - 1]} ${timeLabel(synced)}` : `${dateLabel(synced)} ${timeLabel(synced)}`
  return { error: false, segments: [seg(`Connected · last read ${when}`, connectorLink())] }
}

/**
 * The ruled "Where things stand" lines. Each line has a label on the left and linked text on the right; a failed
 * read says "Could not read ..." on its own line, never a zero.
 */
export function shapeStanding({ jobs = null, wayin = null, events = null, mail = null, watch = null, tracks = null, errors = {}, now = Date.now() } = {}) {
  const nowMs = msOf(now)
  const lines = []
  // Jobs: new to look at, getting ready, sent, heard back, each opening Jobs on that stage.
  if (errors?.jobs || !jobs || !Array.isArray(jobs.tabs)) {
    lines.push({ key: 'jobs', label: 'Jobs', error: true, segments: [seg('Could not read Jobs.')] })
  } else {
    const count = (id) => {
      const tab = jobs.tabs.find((t) => t && t.id === id)
      const n = Number(tab?.count)
      return Number.isFinite(n) ? n : 0
    }
    const newToLook = count('new') + count('worth')
    lines.push({
      key: 'jobs', label: 'Jobs', error: false,
      segments: [
        seg(`${newToLook} new to look at`, jobsLink('decide')), seg(' · '),
        seg(`${count('ready')} getting ready`, jobsLink('ready')), seg(' · '),
        seg(`${count('sent')} sent`, jobsLink('sent')), seg(' · '),
        seg(`${count('back')} ${count('back') === 1 ? 'reply' : 'replies'}`, jobsLink('back')),
      ],
    })
  }
  // People: talking with you, follow-ups overdue, opening Network.
  if (errors?.wayin || !wayin || !Array.isArray(wayin.ways)) {
    lines.push({ key: 'people', label: 'People', error: true, segments: [seg('Could not read People.')] })
  } else {
    const ways = wayin.ways.filter((w) => w && typeof w === 'object' && w.state !== 'binned' && w.state !== 'closed')
    const talking = ways.filter((w) => w.talking === true).length
    const overdue = ways.filter((w) => w.overdue === true).length
    lines.push({
      key: 'people', label: 'People', error: false,
      segments: [
        seg(`${talking} talking with you`, networkLink()), seg(' · '),
        seg(`${overdue} ${overdue === 1 ? 'follow-up' : 'follow-ups'} overdue`, networkLink()),
      ],
    })
  }
  // Events: the next events in the coming two weeks, or the quiet empty line; opens Network.
  if (errors?.events || !events || !Array.isArray(events.events)) {
    lines.push({ key: 'events', label: 'Events', error: true, segments: [seg('Could not read Events.')] })
  } else {
    const today = dayKey(nowMs)
    const end = new Date((dayNumber(today) + 14) * 86400000).toISOString().slice(0, 10)
    const soon = events.events.filter((e) => e && typeof e.date === 'string' && e.date >= today && e.date <= end)
    if (!soon.length) {
      lines.push({ key: 'events', label: 'Events', error: false, segments: [seg('Nothing found for the next two weeks', networkLink('events'))] })
    } else {
      const next = soon.slice(0, 2).map((e) => `${clean(e.name)}${e.date ? ` (${dateLabel(isoOf(`${e.date}T12:00:00Z`) ?? nowMs)})` : ''}`)
      const text = soon.length === 1 ? next[0] : `${soon.length} in the next two weeks: ${next.join(', ')}${soon.length > 2 ? ` and ${soon.length - 2} more` : ''}`
      lines.push({ key: 'events', label: 'Events', error: false, segments: [seg(text, networkLink('events'))] })
    }
  }
  // Mail: connected and last read, or Sign-in needed.
  const mailRead = mailLine(mail, errors)
  lines.push({ key: 'mail', label: 'Mail', error: mailRead.error, segments: mailRead.segments })
  // The watch: last look, what it found, next look; opens the Watch sheet.
  if (watch?.in_use === false && !errors?.watch) { /* their plan looks at no job boards, so there is no line for it */ } else if (errors?.watch || !watch || typeof watch !== 'object') {
    lines.push({ key: 'watch', label: 'The watch', error: true, segments: [seg('Could not read the watch.')] })
  } else {
    const last = watch.last_run ? (watch.last_day === dayKey(nowMs) ? (watch.last_run_when || 'today') : [dateLabel(isoOf(`${watch.last_day ?? ''}T12:00:00Z`) ?? nowMs), watch.last_run_when].filter(Boolean).join(' ')) : ''
    const lastText = last ? `Last look ${last}` : 'Not looked yet'
    const found = Number(watch.last_found)
    const foundText = Number.isFinite(found) ? (found > 0 ? `found ${found} new` : 'found nothing new') : ''
    const nextText = watch.next_run_when ? `next look ${watch.next_run_when}` : (watch.next_run ? `next look ${timeLabel(isoOf(watch.next_run) ?? nowMs)}` : 'no next look set')
    lines.push({
      key: 'watch', label: 'The watch', error: false,
      segments: [seg([lastText, foundText, nextText].filter(Boolean).join(' · '), watchLink())],
    })
  }
  if (errors?.tracks) lines.push({ key: 'tracks', label: 'Track agents', error: true, segments: [seg('Could not read Tracks.')] })
  return lines
}

/** The selectable reference for a hub row or a standing line, using the existing ref builders. */
export function rowRef(row) {
  const latest = row?.latest ?? asList(row?.items)[0] ?? row ?? {}
  if (latest.app_id) return jobRef(latest.app_id)
  if (latest.contact_id) return updateRef(`hub:${latest.contact_id}`)
  if (latest.kind === 'watch') return updateRef(`hub-watch:${latest.at ?? ''}`)
  return updateRef(`hub:${row?.kind ?? 'item'}:${row?.at ?? ''}`)
}

export function lineRef(key) { return updateRef(`hub-line:${key}`) }

/** What the Ask Hax button on a row sends: the refs, a label, the quote and stay (a side question). */
export function askDetail(row, view = null) {
  const v = view ?? rowView(row)
  const label = `For you · ${v.title || 'Inbox'}`
  const quote = [v.title, v.detail].filter(Boolean).join(' ') || label
  return { refs: [{ ref: rowRef(row), label }], label, quote, stay: true }
}

// Plan 033: Needs you's pure parts. shapeForyou keeps the legacy fields Today and the old pages read and adds
// `board`, the shaped two views of the notification board: Needs you grouped Now / This week / Later, All grouped by
// day newest first, source-group filters and counts. The board's read-state choices live in the browser's storage,
// never in the search's data.

import { dateFormat } from './when.js'
export const FOLD_STORAGE_KEY = 'haxjobs.foryou.fold.v1'
export const POPPED_STORAGE_KEY = 'haxjobs.foryou.popped.v1'
export const NEEDS_VIEW_KEY = 'haxjobs.needs.view.v1'
export const ALL_ROWS_LIMIT = 60

const DAY = 864e5
const GROUPS = ['jobs', 'replies', 'people', 'Hax', 'you']
const GROUP_WORD = Object.freeze({ jobs: 'Jobs', replies: 'Replies', people: 'People', Hax: 'Hax', you: 'You' })
const SOURCE_WORD = Object.freeze({
  action: 'Today', today: 'Today', agency: 'Agencies', surface: 'Profiles', watch: 'The watch', checks: 'Checks',
  track: 'Tracks', mail: 'Mail', reply: 'Replies', application: 'Jobs', contact: 'People', wayin: 'Way in',
  question: 'Hax', hax: 'Hax',
})

const asList = (value) => (Array.isArray(value) ? value : [])
const timeOf = (value) => {
  if (typeof value !== 'string' || !value.trim()) return null
  const time = Date.parse(value)
  return Number.isFinite(time) ? time : null
}
const londonDayKey = (date) => {
  try {
    return dateFormat('en-CA', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date)
  } catch {
    return date.toISOString().slice(0, 10)
  }
}
const londonTime = (date) => {
  try {
    return dateFormat('en-GB', { timeZone: 'Europe/London', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(date)
  } catch {
    return date.toISOString().slice(11, 16)
  }
}
const dayLabel = (key, nowKey) => {
  const nowDate = new Date(`${nowKey}T12:00:00Z`)
  const yesterday = londonDayKey(new Date(nowDate.getTime() - DAY))
  if (key === nowKey) return 'Today'
  if (key === yesterday) return 'Yesterday'
  const date = new Date(`${key}T12:00:00Z`)
  if (Number.isNaN(date.getTime())) return key
  return dateFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(date)
}

/** Needs order: urgent first, then due ascending with no due last, then id. */
export function compareNeeds(a, b) {
  const au = a?.urgent === true ? 0 : 1
  const bu = b?.urgent === true ? 0 : 1
  if (au !== bu) return au - bu
  const ad = timeOf(a?.due)
  const bd = timeOf(b?.due)
  if (ad !== null && bd !== null && ad !== bd) return ad - bd
  if (ad !== null && bd === null) return -1
  if (ad === null && bd !== null) return 1
  return String(a?.id ?? '').localeCompare(String(b?.id ?? ''))
}

/** Updates order: newest first, keeping the read's order for items whose time is absent or equal. */
export function compareUpdates(a, b) {
  const at = timeOf(a?.at)
  const bt = timeOf(b?.at)
  if (at !== null && bt !== null) return bt - at
  if (at !== null) return -1
  if (bt !== null) return 1
  return 0
}

const sourceMetaOf = (item, sources) => {
  const row = item && typeof item.source === 'string' ? sources?.[item.source] : null
  const id = item?.source || 'today'
  return {
    id,
    word: row?.word || SOURCE_WORD[id] || id,
    icon: row?.icon || 'today',
    group: GROUPS.includes(row?.group) ? row.group : 'jobs',
  }
}

const needGroupOf = (need, now) => {
  if (need?.urgent === true) return 'now'
  const due = timeOf(need?.due)
  if (due !== null) {
    const left = due - now.getTime()
    if (left <= DAY) return 'now'
    if (left <= 7 * DAY) return 'week'
    return 'later'
  }
  return ['now', 'week', 'later'].includes(need?.group) ? need.group : 'later'
}

const fallbackItems = (read) => {
  const needs = asList(read?.needs)
  const updates = asList(read?.updates)
  const items = []
  for (const n of needs) {
    if (!n || typeof n !== 'object' || typeof n.id !== 'string' || !n.id) continue
    items.push({ ...n, source: n.source || (String(n.id).includes(':') ? String(n.id).split(':')[0] : 'today'), needs_you: true, kind: n.kind || 'errand', done: n.done || 'answered' })
  }
  for (const u of updates) {
    if (!u || typeof u !== 'object' || typeof u.id !== 'string' || !u.id) continue
    const source = u.source || (String(u.id).startsWith('update:') ? 'hax' : String(u.id).split(':')[0])
    items.push({
      ...u,
      source,
      needs_you: false,
      kind: 'note',
      title: u.title || u.text || u.say || 'A note',
      say: u.say ?? u.text ?? '',
      text: u.text ?? u.say ?? '',
      answers: [],
      reply_hint: null,
      done: u.done || 'read',
      at: u.at || '',
      go: u.go || { place: 'search' },
    })
  }
  return items
}

/** Shape the board's rows for both views: source icons, waiting/done/note state, grouping by day and source group. */
export function shapeBoard(read, { items = null, sources = null, now = new Date() } = {}) {
  const src = read && typeof read === 'object' && !Array.isArray(read) ? read : {}
  const registry = sources && typeof sources === 'object' ? sources : (src.sources && typeof src.sources === 'object' ? src.sources : {})
  const allItems = asList(items ?? (Array.isArray(src.items) ? src.items : fallbackItems(src)))
  const nowMs = now && typeof now.getTime === 'function' ? now.getTime() : (now ? Date.parse(String(now)) : NaN)
  const nowDate = Number.isFinite(nowMs) ? new Date(nowMs) : new Date()
  const nowKey = londonDayKey(nowDate)
  const rows = allItems
    .filter((item) => item && typeof item === 'object' && typeof item.id === 'string' && item.id)
    .map((item) => {
      const source = sourceMetaOf(item, registry)
      const finished = item.finished === true
      const waiting = item.needs_you === true && !finished
      const atMs = timeOf(item.at)
      const time = Number.isFinite(atMs) ? londonTime(new Date(atMs)) : (typeof item.when === 'string' ? item.when : '')
      return { ...item, source_id: item.source, source_meta: source, source_word: source.word, source_icon: source.icon, group: source.group, finished, waiting, time }
    })
    .sort((a, b) => {
      const ta = timeOf(a.at) ?? -Infinity
      const tb = timeOf(b.at) ?? -Infinity
      if (ta !== tb) return tb - ta
      return String(b.id).localeCompare(String(a.id))
    })
  const needsActive = rows.filter((r) => r.waiting && r.put_away !== true).sort(compareNeeds)
  const needsPutAway = rows.filter((r) => r.needs_you === true && !r.finished && r.put_away === true).sort(compareNeeds)
  const needsGroups = {
    now: needsActive.filter((r) => needGroupOf(r, nowDate) === 'now'),
    week: needsActive.filter((r) => needGroupOf(r, nowDate) === 'week'),
    later: needsActive.filter((r) => needGroupOf(r, nowDate) === 'later'),
  }
  const days = []
  const dayByKey = new Map()
  for (const row of rows) {
    const ms = timeOf(row.at)
    const key = Number.isFinite(ms) ? londonDayKey(new Date(ms)) : 'unknown'
    let day = dayByKey.get(key)
    if (!day) {
      day = { key, label: key === 'unknown' ? 'Earlier' : dayLabel(key, nowKey), rows: [] }
      dayByKey.set(key, day)
      days.push(day)
    }
    day.rows.push(row)
  }
  const groupCounts = new Map(GROUPS.map((g) => [g, 0]))
  for (const row of rows) groupCounts.set(row.group, (groupCounts.get(row.group) || 0) + 1)
  const filters = [{ id: 'everything', label: 'Everything', group: null, count: rows.length }]
  for (const g of GROUPS) {
    const count = groupCounts.get(g) || 0
    if (count > 0) filters.push({ id: g, label: GROUP_WORD[g], group: g, count })
  }
  const unread = rows.filter((r) => r.read !== true && r.finished !== true).length
  const done = rows.filter((r) => r.finished === true).length
  return {
    sources: registry,
    items: rows,
    needsActive,
    needsPutAway,
    needsGroups,
    days,
    filters,
    unread,
    done,
    total: rows.length,
  }
}

/** Shape one `foryou` read for the sheet, the header and Today, with safe empty defaults. */
export function shapeForyou(read, options = {}) {
  const source = read && typeof read === 'object' && !Array.isArray(read) ? read : {}
  const items = Array.isArray(source.items) ? source.items : fallbackItems(source)
  const needs = (Array.isArray(source.needs) ? source.needs : items.filter((i) => i && i.needs_you === true && i.finished !== true))
    .filter((n) => n && typeof n === 'object' && typeof n.id === 'string' && n.id)
    .slice().sort(compareNeeds)
  const needsActive = needs.filter((n) => n.put_away !== true)
  const needsPutAway = needs.filter((n) => n.put_away === true)
  const updates = (Array.isArray(source.updates) ? source.updates : items.filter((u) => u && u.needs_you === false && (u.source === 'hax' || u.source === 'wayin')))
    .filter((u) => u && typeof u === 'object' && typeof u.id === 'string' && u.id)
    .slice().sort(compareUpdates)
  const urgent = needsActive.filter((n) => n.urgent === true).length
  const unreadUpdates = updates.filter((u) => u.read !== true).length
  const board = shapeBoard({ ...source, items }, { items, sources: source.sources, now: options.now })
  const counts = {
    needs: needsActive.length,
    urgent,
    put_away: needsPutAway.length,
    updates: updates.length,
    updates_unread: unreadUpdates,
    unread: board.unread,
    all: board.total,
    done: board.done,
  }
  return { needsActive, needsPutAway, updates, counts, urgent, unread: unreadUpdates, board }
}

/**
 * UI-1, 16 December 2026: Notifications are the general feed behind the bell, separate from Needs you. A waiting
 * need (needs_you true, not finished) belongs to the temporary Needs you sidebar and never appears here; everything
 * else (watch runs, checks, replies, applications, contacts, finished needs, Hax notes) is a notification with its own
 * unread count and source filters.
 */
export function shapeNotifications(read, options = {}) {
  // The header, the bell, the page frame and the hub all ask for the same list; it is worked out once a minute per read.
  if (options.now !== undefined || !read || typeof read !== 'object') return shapeNotificationList(read, options)
  const minute = Math.floor(Date.now() / 60000), have = shapedReads.get(read)
  if (have?.minute === minute) return have.shape
  const shape = shapeNotificationList(read, options)
  shapedReads.set(read, { minute, shape })
  return shape
}
const shapedReads = new WeakMap()
function shapeNotificationList(read, options) {
  const source = read && typeof read === 'object' && !Array.isArray(read) ? read : {}
  const full = shapeForyou(read, options)
  const items = full.board.items.filter((row) => row && row.waiting !== true)
  const board = shapeBoard({ ...source, items }, { items, sources: source.sources, now: options.now })
  const unread = board.items.filter((row) => row.read !== true && row.finished !== true).length
  return {
    ...full,
    notificationBoard: board,
    notificationCounts: { total: board.total, unread, done: board.done },
  }
}

/** The session and call a Needs you question id names, or null. */
export function parseQuestionId(id) {
  if (typeof id !== 'string' || !id.startsWith('question:')) return null
  const rest = id.slice('question:'.length)
  const at = rest.indexOf(':')
  if (at <= 0 || at === rest.length - 1) return null
  const sessionId = rest.slice(0, at)
  const callId = rest.slice(at + 1)
  return sessionId && callId ? { sessionId, callId } : null
}

/** Every id the old sheet marks seen when it opens: new needs in the list and unread updates. */
export function unseenIds(shape) {
  const ids = []
  for (const need of asList(shape?.needsActive)) {
    if (need?.new === true && typeof need.id === 'string' && need.id && need.read !== true) ids.push(need.id)
  }
  for (const update of asList(shape?.updates)) {
    if (update?.read !== true && typeof update.id === 'string' && update.id) ids.push(update.id)
  }
  return [...new Set(ids)]
}

/** An answer that is a sentence opening ("About ...: ") fills the reply box instead of being sent as it stands. */
export function isPrefixReply(reply) {
  return typeof reply === 'string' && reply.length > 0 && /[:\s]$/.test(reply)
}

/** Where an item's `go` points in the app, or null when it names nowhere. */
export function goPath(go) {
  if (!go || typeof go !== 'object') return null
  if (typeof go.path === 'string' && go.path) return go.path
  const place = typeof go.place === 'string' ? go.place : ''
  const appId = typeof go.app_id === 'string' && go.app_id ? go.app_id : null
  if (place === 'job') return appId ? `/t/${encodeURIComponent(appId)}` : '/roles'
  if (place === 'jobs') return typeof go.tab === 'string' && go.tab ? `/roles/${encodeURIComponent(go.tab)}` : '/roles'
  if (place === 'paths') return typeof go.path_id === 'string' && go.path_id ? `/line/${encodeURIComponent(go.path_id)}` : '/paths'
  if (place === 'people') return typeof go.person_id === 'string' && go.person_id ? `/p/${encodeURIComponent(go.person_id)}` : '/people'
  if (place === 'looks') return '/looks'
  if (place === 'work') return '/work'
  if (place === 'you') return '/you'
  if (place === 'brief') return '/brief'
  if (place === 'search') return '/'
  if (place === 'link') return typeof go.url === 'string' && go.url ? go.url : null
  if (appId) return `/t/${encodeURIComponent(appId)}`
  if (place) return `/${encodeURIComponent(place)}`
  return null
}

/** Where an item's `go` points inside the v3 app, or an outside link; null when it names nowhere. */
export function updateDestination(item) {
  const go = item && typeof item === 'object' ? item.go : null
  if (!go || typeof go !== 'object') return null
  const appId = typeof go.app_id === 'string' && go.app_id ? go.app_id : null
  if (go.place === 'job') return appId ? { type: 'job', appId } : null
  if (go.place === 'jobs') return { type: 'place', key: 'hj-jobs', tab: typeof go.tab === 'string' && go.tab ? go.tab : null }
  if (go.place === 'people') return { type: 'place', key: 'hj-people', ...(typeof go.person_id === 'string' && go.person_id ? { personId: go.person_id } : {}) }
  if (go.place === 'you') return { type: 'place', key: 'hj-you', youTab: typeof go.tab === 'string' && go.tab ? go.tab : null }
  if (go.place === 'work') return { type: 'place', key: 'hj-desk' }
  if (go.place === 'team') return { type: 'place', key: 'hj-team' }
  if (go.place === 'search') return { type: 'place', key: 'hj-hax' }
  if (go.place === 'link' && typeof go.url === 'string' && /^https?:\/\//i.test(go.url)) return { type: 'link', url: go.url }
  if (appId) return { type: 'job', appId }
  return null
}

/** The words for the "Open ..." foot button, named for where the item leads. */
export function goLabel(go) {
  if (!go || typeof go !== 'object') return 'Open'
  if (go.place === 'job') return 'Open the job'
  if (go.place === 'jobs') return 'Open Jobs'
  if (go.place === 'team') return 'Open Team'
  if (go.place === 'people') return typeof go.person_id === 'string' && go.person_id ? 'Open the person' : 'Open Network'
  if (go.place === 'work') return 'Open Under the desk'
  if (go.place === 'you') return 'Open You'
  if (go.place === 'search') return 'Open Hax'
  if (go.place === 'link') {
    if (typeof go.label === 'string' && go.label) return go.label
    const url = String(go.url ?? '')
    if (/mail\.google\.com/i.test(url)) return 'Open in Gmail'
    return 'Open the link'
  }
  return 'Open'
}

/** The short label a finished need keeps on All: Agree to the Data track? -> Agreed to the Data track. */
export function doneTitleFor(need, answer = null) {
  const raw = String(need?.title ?? need?.work ?? need?.id ?? '').trim()
  if (!raw) return 'Done'
  const agree = /^Agree to the (.+?)\??$/i.exec(raw)
  if (agree && answer?.label === 'Agree') return `Agreed to the ${agree[1]}`
  const check = /^Check your (.+?)\??$/i.exec(raw)
  if (check && /checked/i.test(String(answer?.label ?? ''))) return `Checked your ${check[1]}`
  const call = /^Call (.+?)\??$/i.exec(raw)
  if (call && /called/i.test(String(answer?.label ?? ''))) return `Called ${call[1]}`
  if (/new jobs? to check$/i.test(raw)) return 'Checked the new jobs'
  return raw.replace(/\?$/, '')
}

/** Whether a read still lists this need as waiting (so the board can record it done when it has gone). */
export function needStillWaiting(read, id) {
  const list = Array.isArray(read?.needs) ? read.needs : []
  const hit = list.find((n) => n && n.id === id)
  if (!hit) return false
  if (hit.put_away === true) return true
  return true
}

function resolveStorage(storage) {
  if (storage !== undefined) return storage
  try { return globalThis.localStorage ?? null } catch { return null }
}

/** The two old folds, remembered per browser profile; both start open. */
export function loadFolds(storage) {
  const fallback = { needs: true, updates: true }
  try {
    const raw = resolveStorage(storage)?.getItem?.(FOLD_STORAGE_KEY)
    if (!raw) return fallback
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return fallback
    return { needs: parsed.needs !== false, updates: parsed.updates !== false }
  } catch { return fallback }
}

export function saveFolds(storage, folds) {
  const next = { needs: folds?.needs !== false, updates: folds?.updates !== false }
  try { resolveStorage(storage)?.setItem?.(FOLD_STORAGE_KEY, JSON.stringify(next)) } catch {}
  return next
}

/** The remembered Needs you / All choice, per browser; Needs you by default. */
export function loadNeedsView(storage) {
  try {
    const raw = resolveStorage(storage)?.getItem?.(NEEDS_VIEW_KEY)
    return raw === 'all' ? 'all' : 'needs'
  } catch { return 'needs' }
}

export function saveNeedsView(storage, view) {
  const next = view === 'all' ? 'all' : 'needs'
  try { resolveStorage(storage)?.setItem?.(NEEDS_VIEW_KEY, next) } catch {}
  return next
}

/** Ids of urgent items that have already popped up once. */
export function loadPopped(storage) {
  try {
    const raw = resolveStorage(storage)?.getItem?.(POPPED_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string' && x).slice(-200) : []
  } catch { return [] }
}

export function savePopped(storage, ids) {
  const clean = [...new Set(asList(ids).filter((x) => typeof x === 'string' && x))].slice(-200)
  try { resolveStorage(storage)?.setItem?.(POPPED_STORAGE_KEY, JSON.stringify(clean)) } catch {}
  return clean
}

export function markPopped(storage, id, ids = null) {
  if (typeof id !== 'string' || !id) return Array.isArray(ids) ? ids : loadPopped(storage)
  const current = Array.isArray(ids) ? ids : loadPopped(storage)
  return savePopped(storage, [...current.filter((x) => x !== id), id])
}

/** The one urgent, new need that may pop up now, or null; never while the sheet is open. */
export function urgentPopup(shape, popped = [], sheetOpen = false) {
  if (sheetOpen) return null
  const seen = popped instanceof Set ? popped : new Set(asList(popped))
  return asList(shape?.needsActive).find((n) => n && n.urgent === true && n.new === true
    && typeof n.id === 'string' && !seen.has(n.id)) ?? null
}

export const popupOnce = urgentPopup

/** A short answer ("Tomorrow", "Later") says which need it answers, so Hax is never left guessing what it is about. */
export function replyWithContext(need, text) {
  const t = String(text ?? '').trim()
  const title = String(need?.title ?? '').trim()
  if (!t || !title || t.length > 40 || t.toLowerCase().includes(title.toLowerCase().slice(0, 24))) return t
  return `${t.replace(/[.:]+$/, '')}: ${title}`
}

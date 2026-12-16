// Plan 032 S2: For you's pure parts. The read is shaped for drawing here, and the folds and the once-only pop-up ids
// are kept in the browser's own storage, never in the search's data.

export const FOLD_STORAGE_KEY = 'haxjobs.foryou.fold.v1'
export const POPPED_STORAGE_KEY = 'haxjobs.foryou.popped.v1'

const asList = (value) => (Array.isArray(value) ? value : [])
const timeOf = (value) => {
  if (typeof value !== 'string' || !value.trim()) return null
  const time = Date.parse(value)
  return Number.isFinite(time) ? time : null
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

/** Shape one `foryou` read for the sheet and the header, with safe empty defaults. */
export function shapeForyou(read) {
  const source = read && typeof read === 'object' && !Array.isArray(read) ? read : {}
  const needs = asList(source.needs).filter((n) => n && typeof n === 'object' && typeof n.id === 'string' && n.id)
    .slice().sort(compareNeeds)
  const needsActive = needs.filter((n) => n.put_away !== true)
  const needsPutAway = needs.filter((n) => n.put_away === true)
  const updates = asList(source.updates).filter((u) => u && typeof u === 'object' && typeof u.id === 'string' && u.id)
    .slice().sort(compareUpdates)
  const urgent = needsActive.filter((n) => n.urgent === true).length
  const unread = updates.filter((u) => u.read !== true).length
  const counts = {
    needs: needsActive.length,
    urgent,
    put_away: needsPutAway.length,
    updates: updates.length,
    updates_unread: unread,
  }
  return { needsActive, needsPutAway, updates, counts, urgent, unread }
}

/** The session and call a For you question id names, or null. */
export function parseQuestionId(id) {
  if (typeof id !== 'string' || !id.startsWith('question:')) return null
  const rest = id.slice('question:'.length)
  const at = rest.indexOf(':')
  if (at <= 0 || at === rest.length - 1) return null
  const sessionId = rest.slice(0, at)
  const callId = rest.slice(at + 1)
  return sessionId && callId ? { sessionId, callId } : null
}

/** Every id the sheet should mark seen when it opens: new needs in the list, and unread updates. A put-away need is
 * not on screen, so opening the sheet does not end its new state. */
export function unseenIds(shape) {
  const ids = []
  for (const need of asList(shape?.needsActive)) {
    if (need?.new === true && typeof need.id === 'string' && need.id) ids.push(need.id)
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
  if (appId) return `/t/${encodeURIComponent(appId)}`
  if (place) return `/${encodeURIComponent(place)}`
  return null
}

/** Where an update's `go` points inside the v3 app, or null when it names nowhere. */
export function updateDestination(update) {
  const go = update && typeof update === 'object' ? update.go : null
  if (!go || typeof go !== 'object') return null
  const appId = typeof go.app_id === 'string' && go.app_id ? go.app_id : null
  if (go.place === 'job') return appId ? { type: 'job', appId } : null
  if (go.place === 'jobs') return { type: 'place', key: 'hj-jobs', tab: typeof go.tab === 'string' && go.tab ? go.tab : null }
  if (go.place === 'people') return { type: 'place', key: 'hj-people' }
  if (go.place === 'you') return { type: 'place', key: 'hj-you' }
  if (go.place === 'work') return { type: 'place', key: 'hj-desk' }
  if (go.place === 'team') return { type: 'place', key: 'hj-team' }
  if (go.place === 'search') return { type: 'place', key: 'hj-hax' }
  if (appId) return { type: 'job', appId }
  return null
}

function resolveStorage(storage) {
  if (storage !== undefined) return storage
  try { return globalThis.localStorage ?? null } catch { return null }
}

/** The two folds, remembered per browser profile; both start open. */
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

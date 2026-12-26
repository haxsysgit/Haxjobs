// Plan 033 stream B: the For you hub's data. The inbox is the person's timeline and watch runs, shaped as dated hub
// items with who did them: a job's track agent when an agent did the work on a job that has a track, Hax otherwise, and
// "Hax, from your mail" for anything read from mail. Events the owner did and strategy notes are left out; a corrected
// event uses its correction. Read-only and tolerant of a missing timeline, watch folder or contact book.
import { paths } from './root.mjs'
import { readTimeline, effective, jobFamilies } from './timeline.mjs'
import { readTracks } from './tracks.mjs'
import { loadProfiles, profileOf } from './profile.mjs'
import { trackForRole, careerSentJob } from './wayin.mjs'
import { inboxDayList, readWatchInbox } from './watchinbox.mjs'
import { nextPlanned } from './boarduse.mjs'
import { showContacts } from './contact.mjs'

export const HUB_DAYS = 14
export const HUB_LIMIT = 200
export const HUB_MAIL_ACTOR = 'Hax, from your mail'

const DAY = 864e5
const clean = (v) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '')
const cleanOrNull = (v) => clean(v) || null
const clip = (v, max = 200) => { const s = clean(v); return s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s }
const noMs = (d) => (d instanceof Date ? d : new Date(d)).toISOString().replace(/\.\d{3}Z$/, 'Z')
const roleId = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(v) ? v : null)

/** The people known by id, for a contact item's name, role and company. */
function contactBook(root) {
  try {
    const list = showContacts(root).contacts
    return new Map(list.filter((c) => c && c.id).map((c) => [c.id, c]))
  } catch { return new Map() }
}

/** The timeline event kinds the hub speaks as items, with the words the event carries. */
export function itemOfEvent(e) {
  if (!e || typeof e !== 'object' || e.by === 'owner' || e.event === 'strategy/observed') return null
  const words = (value) => cleanOrNull(value)
  switch (e.event) {
    case 'role/scored': return { kind: 'scored', words: words(e.verdict) }
    case 'application/staged': return { kind: 'staged', words: 'staged' }
    case 'application/submitted': return { kind: 'submitted', words: 'submitted' }
    case 'response/received': {
      const k = clean(e.kind)
      if (k === 'rejection') return { kind: 'rejection', words: k }
      if (k === 'offer') return { kind: 'offer', words: k }
      if (k === 'interview' || k === 'intro_call' || k === 'screen') return { kind: 'interview', words: k }
      return { kind: 'reply', words: k || 'reply' }
    }
    case 'interview/scheduled': return { kind: 'interview', words: words(e.stage) ?? 'interview' }
    case 'outcome/recorded': {
      const o = clean(e.outcome)
      if (['offer', 'accepted', 'declined'].includes(o)) return { kind: 'offer', words: o }
      if (o === 'rejection') return { kind: 'rejection', words: o }
      return null
    }
    case 'contact/found': return { kind: 'contact_found', words: words(e.kind) }
    case 'outreach/sent': return { kind: 'outreach', words: words(e.kind) ?? words(e.channel) }
    case 'hold/set': return { kind: 'binned', words: words(e.reason) ? clip(e.reason, 160) : null }
    case 'role/saved': return { kind: 'saved', words: words(e.kind) }
    default: return null
  }
}

/** The watch run's words: "looked at 192 boards, nothing new". */
export function watchWords(record) {
  const read = record && typeof record.read === 'object' ? record.read : {}
  const boards = Number(read.boards) || 0
  const sites = Number(read.sites) || 0
  const notices = Number(read.notices) || 0
  let looked = 'looked at the boards'
  if (boards > 0) looked = `looked at ${boards} board${boards === 1 ? '' : 's'}`
  else if (sites > 0) looked = `looked at ${sites} careers site${sites === 1 ? '' : 's'}`
  else if (notices > 0) looked = `looked at ${notices} notice quer${notices === 1 ? 'y' : 'ies'}`
  const found = watchFound(record)
  return `${looked}, ${found > 0 ? `found ${found} new role${found === 1 ? '' : 's'}` : 'nothing new'}`
}

/** How many roles in a watch inbox record are new (not already in the timeline). */
export function watchFound(record) {
  const roles = Array.isArray(record?.roles) ? record.roles : []
  return roles.filter((r) => !/^already in the timeline/.test(String(r?.note ?? ''))).length
}

/** The track agent name for a job, using the same track assignment way show uses, or null when it has no track. */
function trackActorOf({ root, events, now, tracks, profiles, meta }) {
  if (!meta) return null
  let track = null
  if (meta.staged || meta.submitted) {
    try {
      const job = careerSentJob(root, meta.appId, { now, events, profiles, tracks })
      if (job?.track) track = job.track
    } catch { /* fall back to the track match below */ }
  }
  if (!track) {
    let profile = meta.profile
    if (!profile && profiles) {
      try { profile = profileOf(profiles, { profile: null, track: meta.track, role: meta.role }).profile ?? null } catch { profile = null }
    }
    try { track = trackForRole(tracks, { track: meta.track, profile, role: meta.role, profiles }) } catch { track = null }
  }
  const name = clean(track?.name)
  return name ? `${name} agent` : null
}

function jobMeta(events) {
  const by = new Map()
  for (const e of effective(events)) {
    if (!e || typeof e !== 'object' || !e.app_id) continue
    const meta = by.get(e.app_id) ?? { appId: e.app_id, company: null, role: null, track: null, profile: null, staged: false, submitted: false }
    if (!meta.company && clean(e.company)) meta.company = clean(e.company)
    if (!meta.role && clean(e.role)) meta.role = clean(e.role)
    if (e.event === 'role/scored' || e.event === 'application/staged' || e.event === 'application/submitted') {
      if (clean(e.company)) meta.company = clean(e.company)
      if (clean(e.role)) meta.role = clean(e.role)
    }
    if (e.event === 'role/scored') {
      if (clean(e.track)) meta.track = clean(e.track)
      if (clean(e.profile)) meta.profile = clean(e.profile)
    }
    if (e.event === 'application/staged') {
      if (clean(e.track)) meta.track = clean(e.track)
      if (clean(e.profile)) meta.profile = clean(e.profile)
      meta.staged = true
    }
    if (e.event === 'application/submitted') meta.submitted = true
    by.set(e.app_id, meta)
  }
  return by
}

/**
 * The recent hub items: timeline events of the last `days` days (at most `limit`), newest first, plus the watch runs of
 * those days. `now` is injectable for tests.
 */
export function readHub(root, { now = new Date(), days = HUB_DAYS, limit = HUB_LIMIT } = {}) {
  const at = now instanceof Date ? now : new Date(now)
  const nowMs = at.getTime()
  const cutoff = nowMs - Math.max(0, Number(days) || HUB_DAYS) * DAY
  const timeline = (() => { try { return readTimeline(paths(root).timeline).events } catch { return [] } })()
  const events = effective(timeline)
  // One hiring is one job: an event on an earlier application opens the newest one; its own role and company stay,
  // because the event did happen on that posting.
  const headOf = jobFamilies(events).headOf
  const meta = jobMeta(events)
  const contacts = contactBook(root)
  const tracks = (() => { try { return readTracks(root, { now: at }).tracks } catch { return [] } })()
  let profiles = null
  try { profiles = loadProfiles(root) } catch { profiles = null }
  const actorFor = (e, appId) => {
    if (e.source === 'mail') return HUB_MAIL_ACTOR
    if (e.by === 'owner') return 'Hax'
    return (appId && trackActorOf({ root, events, now: at, tracks, profiles, meta: meta.get(appId) })) || 'Hax'
  }
  const items = []
  for (const e of events) {
    const mapped = itemOfEvent(e)
    if (!mapped || typeof e.ts !== 'string') continue
    // A reply belongs to when it came, not when it was typed into the timeline (the same rule as roleStates).
    const arrived = e.event === 'response/received' && typeof e.arrived_at === 'string' && Number.isFinite(Date.parse(e.arrived_at)) ? e.arrived_at : null
    const at = arrived ?? e.ts
    const ms = Date.parse(at)
    if (!Number.isFinite(ms) || ms < cutoff || ms > nowMs) continue
    const contactId = cleanOrNull(e.contact_id) ?? (e.event === 'contact/found' ? cleanOrNull(e.app_id) : null)
    const rawApp = roleId(e.app_id)
    const appId = rawApp && rawApp !== contactId ? rawApp : null
    const headApp = appId ? (headOf.get(appId) ?? appId) : null
    const contact = contactId ? contacts.get(contactId) ?? null : null
    const job = appId ? meta.get(appId) ?? null : null
    const company = cleanOrNull(e.company) ?? cleanOrNull(contact?.company) ?? cleanOrNull(job?.company)
    const role = cleanOrNull(e.role) ?? cleanOrNull(contact?.role) ?? cleanOrNull(job?.role)
    const name = cleanOrNull(e.name) ?? cleanOrNull(contact?.name)
    items.push({
      at, kind: mapped.kind, words: mapped.words ?? null,
      app_id: headApp, source_app_id: appId, earlier: Boolean(headApp && appId && headApp !== appId), contact_id: contactId,
      company, role, name,
      actor: actorFor(e, appId),
    })
  }
  // The watch runs of the same days, as `hj watch` reads them.
  let watchDays = []
  try { watchDays = inboxDayList(root) } catch { watchDays = [] }
  for (const day of watchDays) {
    let record = null
    try { record = readWatchInbox(root, { day }) } catch { record = null }
    if (!record) continue
    const stamp = clean(record.at) || `${day}T00:00:00Z`
    const ms = Date.parse(stamp)
    if (!Number.isFinite(ms) || ms < cutoff || ms > nowMs) continue
    // A look that read no board, site or notice and found nothing did not look at anything, so it is not news.
    if (!['boards', 'sites', 'notices'].some((k) => Number(record.read?.[k]) > 0) && !record.roles?.length) continue
    items.push({
      at: noMs(stamp), kind: 'watch', words: watchWords(record),
      app_id: null, contact_id: null, company: null, role: null, name: null, actor: 'Hax',
      day: record.day ?? day, run: record.run ?? null,
      boards: Number(record.read?.boards) || 0, sites: Number(record.read?.sites) || 0,
      notices: Number(record.read?.notices) || 0, found: watchFound(record),
    })
  }
  items.sort((a, b) => Date.parse(b.at) - Date.parse(a.at) || String(a.kind).localeCompare(String(b.kind)) || String(a.company ?? '').localeCompare(String(b.company ?? '')) || String(a.role ?? '').localeCompare(String(b.role ?? '')))
  const cap = Number.isFinite(Number(limit)) && Number(limit) > 0 ? Math.trunc(Number(limit)) : HUB_LIMIT
  return { at: noMs(at), days: Math.max(0, Number(days) || HUB_DAYS), items: items.slice(0, cap), plan: (() => { try { return nextPlanned(root, { now: at }) } catch { return { agreed: [], next: [] } } })() }
}

export function asHubText(read) {
  const items = Array.isArray(read?.items) ? read.items : []
  const lines = [`Hub, ${read?.at ?? ''}: ${items.length} item${items.length === 1 ? '' : 's'} in the last ${read?.days ?? HUB_DAYS} days.`]
  for (const it of items) {
    const who = [it.company, it.role].filter(Boolean).join(', ') || it.name || (it.kind === 'watch' ? 'The watch' : it.app_id || it.contact_id || '')
    const what = it.kind === 'watch' ? it.words : [it.kind, it.words].filter(Boolean).join(': ')
    lines.push(`  ${it.at}  ${who}  ${what}  (${it.actor})`)
  }
  return lines.join('\n')
}

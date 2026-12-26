// Plan 033 S6: the watch tower as the app shows it, and the 08:00/20:00 schedule the app runs itself. Read-only:
// files under campaign/watch (sources, sweep boards, careers sites, notices, recon, inbox, schedule state) are read;
// the actual sweep is the host's job (runWatchSweep in hj-data) and writes through that tool.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { paths } from './root.mjs'
import { readWatchInbox, inboxDayList } from './watchinbox.mjs'
import { withLock } from './lock.mjs'
import { readRecipes, readRecipeChanges } from './watchrecipes.mjs'
import { watchHealth } from './watchhealth.mjs'
import { zoneFor } from './place.mjs'

export const WATCH_SCHEDULE_FILE = 'campaign/watch/app-schedule.json'
export const WATCH_SCHEDULE_SCHEMA = 'hax.watch-schedule/1'
const noMs = (d) => d.toISOString().replace(/\.\d{3}Z$/, 'Z')
const pad = (n) => String(n).padStart(2, '0')
const cleanSlots = (hours) => { const list = Array.isArray(hours) ? hours.map(Number).filter((h) => Number.isInteger(h) && h >= 0 && h <= 23) : []; return list.length ? [...new Set(list)].sort((a, b) => a - b) : [8, 20] }
const readJson = (file) => { try { return JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, '')) } catch { return null } }

export function zoneParts(zone, date = new Date()) {
  const f = new Intl.DateTimeFormat('en-GB', { timeZone: zone || 'UTC', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
  const p = Object.fromEntries(f.formatToParts(date).map((x) => [x.type, x.value]))
  return { year: Number(p.year), month: Number(p.month), day: Number(p.day), hour: Number(p.hour), minute: Number(p.minute) }
}
const dayOf = (zone, date) => { const p = zoneParts(zone, date); return `${p.year}-${pad(p.month)}-${pad(p.day)}` }
export function zoneToUtc(zone, year, month, day, hour, minute) {
  const guess = Date.UTC(year, month - 1, day, hour, minute, 0)
  const offAt = (date) => { const p = zoneParts(zone, date); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, 0) - date.getTime() }
  let utc = guess - offAt(new Date(guess))
  utc = guess - offAt(new Date(utc))
  return new Date(utc)
}

/** The next watch run in the person's zone at their saved hours, strictly after now. */
export function nextWatchRun(now = new Date(), hours = [8, 20], zone = 'UTC') {
  const slots = cleanSlots(hours)
  const t = zoneParts(zone, now)
  for (const addDays of [0, 1]) {
    const d = new Date(Date.UTC(t.year, t.month - 1, t.day + addDays))
    const y = d.getUTCFullYear(), m = d.getUTCMonth() + 1, day = d.getUTCDate()
    for (const hour of slots) {
      const at = zoneToUtc(zone, y, m, day, hour, 0)
      if (at.getTime() > now.getTime()) return { iso: noMs(at), when: `${pad(hour)}:00` }
    }
  }
  return null
}

/**
 * Which scheduled watch is due at this instant, or null. The app's timer ticks often; a slot is the person's day and
 * hour (08 or 20), and the first few minutes of that hour count so a late start still runs it once.
 */
export function watchSlotDue(now = new Date(), lastSlot = null, hours = [8, 20], zone = 'UTC') {
  const p = zoneParts(zone, now)
  if (!cleanSlots(hours).includes(p.hour) || p.minute > 4) return null
  const slot = `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}`
  if (slot === lastSlot) return null
  return { slot, hour: p.hour, day: `${p.year}-${pad(p.month)}-${pad(p.day)}`, at: noMs(now) }
}

export function readScheduleState(root) {
  const doc = readJson(join(paths(root).root, WATCH_SCHEDULE_FILE))
  if (!doc || typeof doc !== 'object') return { schema: WATCH_SCHEDULE_SCHEMA, last_slot: null, last_at: null, last_ok: null, found: null, morning_id: null }
  return {
    schema: WATCH_SCHEDULE_SCHEMA,
    last_slot: typeof doc.last_slot === 'string' ? doc.last_slot : null,
    last_at: typeof doc.last_at === 'string' ? doc.last_at : null,
    last_ok: typeof doc.last_ok === 'boolean' ? doc.last_ok : null,
    found: typeof doc.found === 'number' && Number.isFinite(doc.found) ? doc.found : null,
    morning_id: typeof doc.morning_id === 'string' ? doc.morning_id : null,
  }
}

export function writeScheduleState(root, state) {
  const file = join(paths(root).root, WATCH_SCHEDULE_FILE)
  mkdirSync(dirname(file), { recursive: true })
  withLock(file, () => {
    const temp = `${file}.${process.pid}.tmp`
    writeFileSync(temp, JSON.stringify({ schema: WATCH_SCHEDULE_SCHEMA, ...state }, null, 2) + '\n')
    renameSync(temp, file)
  })
}

/** How much the watch is configured to read: boards and sweep boards, sites, notices, recon questions. */
export function watchSources(root) {
  const dir = join(paths(root).root, 'campaign', 'watch')
  const sources = readJson(join(dir, 'sources.json')) ?? {}
  const boardsDoc = readJson(join(dir, 'boards.json')) ?? {}
  const boards = boardsDoc.boards && typeof boardsDoc.boards === 'object' && !Array.isArray(boardsDoc.boards)
    ? Object.values(boardsDoc.boards).reduce((n, list) => n + (Array.isArray(list) ? list.length : 0), 0)
    : 0
  const sitesDoc = readJson(join(dir, 'careers-sites.json')) ?? {}
  const notices = readJson(join(dir, 'notices.json')) ?? {}
  const recon = readJson(join(dir, 'recon.json')) ?? {}
  const sweep = readJson(join(dir, 'sweep.json')) ?? {}
  return {
    companies: Array.isArray(sources.companies) ? sources.companies.length : 0,
    sweep_boards: boards,
    sweep_systems: Array.isArray(sweep.systems) ? sweep.systems : [],
    sweep_keywords: Array.isArray(sweep.workable_search?.keywords) ? sweep.workable_search.keywords.length : 0,
    sites: Array.isArray(sitesDoc.sites) ? sitesDoc.sites.length : 0,
    notices_queries: Array.isArray(notices.queries) ? notices.queries.length : 0,
    recon_questions: Array.isArray(recon.questions) ? recon.questions.length : 0,
  }
}

/** The watch read for the Watch tower sheet: schedule, next/last look, today's inbox, configuration and state. */
export function readWatchState(root, { now = new Date(), auto = false, hours = [8, 20] } = {}) {
  const slots = cleanSlots(hours)
  const zone = zoneFor(root)
  let last = null
  try { last = readWatchInbox(root) } catch { last = null }
  let today = null
  const day = dayOf(zone, now)
  try { today = readWatchInbox(root, { day }) } catch { today = null }
  const days = (() => { try { return inboxDayList(root) } catch { return [] } })()
  const next = nextWatchRun(now, slots, zone)
  const state = readScheduleState(root)
  const sources = watchSources(root)
  const read = { boards: last?.read?.boards ?? 0, sites: last?.read?.sites ?? 0, notices: last?.read?.notices ?? 0 }
  let recipeList = []
  try { recipeList = readRecipes(root) } catch { recipeList = [] }
  let changes = []
  try { changes = readRecipeChanges(root) } catch { changes = [] }
  let health = null
  try { health = watchHealth(root, { now }) } catch { health = null }
  const freshOf = (rec) => (rec?.roles ?? []).filter((r) => !/^already in the timeline/.test(String(r.note ?? ''))).length
  return {
    at: noMs(now),
    schedule: { times: slots.map((h) => `${pad(h)}:00`), zone, doc: 'campaign/watch/watch-tower.md', auto: auto === true },
    next_run: next?.iso ?? null,
    next_run_when: next?.when ?? null,
    last_run: last?.at ?? null,
    last_run_when: last?.at ? clockIn(zone, last.at) : null,
    last_day: last?.day ?? null,
    last_found: freshOf(last),
    last_matching: last?.roles?.length ?? 0,
    read,
    today: { day, record: today ? { at: today.at, run: today.run, read: today.read, found: freshOf(today), matching: today.roles.length, dropped: today.dropped.length } : null },
    inbox_days: days.length,
    latest_inbox_day: days.at(-1) ?? null,
    configured: sources.companies > 0,
    sources,
    health,
    recipes: { count: recipeList.length, list: recipeList.map((r) => ({ id: r.id, version: r.version, title: r.title, purpose: r.purpose, sources: r.sources.length, searches: r.searches.length, updated_at: r.updated_at })), changes: changes.slice(-10).reverse().map((c) => ({ id: c.id, at: c.at, recipe_id: c.recipe_id, version: c.version, summary: c.summary, undoable: c.undoable !== false })) },
    schedule_state: state,
    files: {
      steps: 'campaign/watch/watch-tower.md',
      sources: 'campaign/watch/sources.json',
      sweep: 'campaign/watch/sweep.json',
      sites: 'campaign/watch/careers-sites.json',
      notices: 'campaign/watch/notices.json',
      recon: 'campaign/watch/recon.json',
      inbox: 'campaign/watch/inbox/',
      schedule: WATCH_SCHEDULE_FILE,
    },
  }
}

function clockIn(zone, value) {
  const d = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(d.getTime())) return null
  const p = zoneParts(zone, d)
  return `${pad(p.hour)}:${pad(p.minute)}`
}

/** The scheduled hour that also writes the day list: the first look, the last one, or none, as Settings says. */
export function digestHour(user) {
  const hours = user?.watch?.hours ?? [8, 20]
  const digest = user?.notifications?.digest ?? 'morning'
  return digest === 'off' ? null : digest === 'evening' ? hours.at(-1) : hours[0]
}

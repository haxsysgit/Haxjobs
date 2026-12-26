// Plan 033 check-new-jobs: what Hax does after a watch look. New finds in To decide can be checked without the person
// pressing Check it, as the "Find and check jobs" setting allows (always, ask first or never). This module plans a
// look in code: finds clearly out by the posting gates, rule 29 platforms or the hands-on gates are put aside without
// a model run; the rest queue for the check runner, up to a small per-look limit. The state lives in
// campaign/watch/checks.json so the Jobs read, For you, Hax's report and the host runner all see the same facts.
import { failWords } from './check-words.mjs'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { paths, modelRevision } from './root.mjs'
import { withLock } from './lock.mjs'
import { append } from './timeline.mjs'
import { postingGates, rightToWorkDates } from './gates.mjs'
import { get } from './model.mjs'
import { readWatchInbox, inboxDayList, urlKey } from './watchinbox.mjs'
import { readJobs, inboxAppId } from './jobs.mjs'
import { readPermissions } from './permissions.mjs'
import { loadProfiles, route, gate } from './profile.mjs'
import { teamTracks } from './jobteam.mjs'
import { zoneFor } from './place.mjs'
import { dayIn } from './place-format.mjs'
import { readUserSettings } from './user-settings.mjs'
import { trackForRole, rule29Platform } from './wayin.mjs'
import { readAutomation } from './automation.mjs'

export const CHECKS_FILE = 'campaign/watch/checks.json'
export const CHECKS_SCHEMA = 'hax.watch-checks/1'
/** Model checks allowed for one watch look, from the person's settings; null until Setup or Settings sets it. */
export function checksPerLook(root) {
  const n = readUserSettings(root).watch?.checks_per_look
  return Number.isInteger(n) ? n : null
}
/** Checks that may run at the same time; the rest wait their turn, one or two at a time, never a burst. */
export const CHECK_CONCURRENCY = 2
const LOOKS_KEPT = 60

const clean = (v) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '')
const noMs = (d) => d.toISOString().replace(/\.\d{3}Z$/, 'Z')
const pad = (n) => String(n).padStart(2, '0')
const text = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null)
const normalize = (v) => String(v ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '')

const checksDayOf = (root, now = new Date()) => dayIn(zoneFor(root), now)

const checksFile = (root) => join(paths(root).root, CHECKS_FILE)
const readJson = (file) => { try { return JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, '')) } catch { return null } }

function normaliseItem(raw) {
  if (!raw || typeof raw !== 'object' || typeof raw.app_id !== 'string' || !raw.app_id) return null
  return {
    app_id: raw.app_id,
    company: text(raw.company),
    role: text(raw.role),
    url: text(raw.url),
    place: text(raw.place),
    pay: raw.pay ?? null,
    hours: raw.hours ?? null,
    note: typeof raw.note === 'string' ? raw.note : '',
    path: text(raw.path),
    path_name: text(raw.path_name),
    found_on: text(raw.found_on),
    track: raw.track && typeof raw.track === 'object' && typeof raw.track.id === 'string' ? raw.track : null,
    agent: text(raw.agent) || 'hax',
    decision: text(raw.decision) || 'leave',
    state: text(raw.state) || 'left',
    cheap: raw.cheap === true,
    reason: text(raw.reason),
    verdict: text(raw.verdict),
    outcome: text(raw.outcome),
    sessionId: text(raw.sessionId),
    started_at: text(raw.started_at),
    ended_at: text(raw.ended_at),
    ...(text(raw.carried_from) ? { carried_from: text(raw.carried_from) } : {}),
  }
}

function normaliseLook(raw) {
  if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string' || !raw.id) return null
  return {
    id: raw.id,
    day: text(raw.day),
    at: text(raw.at),
    run: text(raw.run) || 'watch',
    mode: ['always', 'ask', 'never'].includes(raw.mode) ? raw.mode : 'always',
    limit: Number.isFinite(Number(raw.limit)) ? Number(raw.limit) : null,
    found: Number.isFinite(Number(raw.found)) ? Number(raw.found) : 0,
    items: (Array.isArray(raw.items) ? raw.items : []).map(normaliseItem).filter(Boolean),
    ...(text(raw.ask_started_at) ? { ask_started_at: text(raw.ask_started_at) } : {}),
  }
}

/** The checks state, tolerant of a missing or unreadable file. */
export function readChecks(root) {
  const doc = readJson(checksFile(root))
  const looks = (Array.isArray(doc?.looks) ? doc.looks : []).map(normaliseLook).filter(Boolean)
  return { schema: CHECKS_SCHEMA, looks }
}

function writeChecks(root, state, { dryRun = false } = {}) {
  if (dryRun) return
  const file = checksFile(root)
  mkdirSync(dirname(file), { recursive: true })
  const kept = Array.isArray(state.looks) ? state.looks.slice(-LOOKS_KEPT) : []
  withLock(file, () => {
    const temp = `${file}.${process.pid}.tmp`
    writeFileSync(temp, JSON.stringify({ schema: CHECKS_SCHEMA, looks: kept }, null, 2) + '\n')
    renameSync(temp, file)
  })
  state.looks = kept
}

/** The key a watch inbox role is recognised by: its URL, else its company and role. */
export function inboxKey(role) {
  const key = urlKey(role?.url)
  if (key) return `url:${key}`
  return `cr:${normalize(role?.company)}|${normalize(role?.role)}`
}

/** Every inbox role key written before a look, so the look's own additions can be told apart from older finds. */
export function inboxKeys(root, { day = null } = {}) {
  const out = new Set()
  let days = []
  try { days = day ? [day] : inboxDayList(root) } catch { days = [] }
  for (const d of days) {
    try {
      const rec = readWatchInbox(root, { day: d })
      for (const role of rec?.roles ?? []) out.add(inboxKey(role))
    } catch { /* an unreadable day adds no keys */ }
  }
  return out
}

function hourlyRateOf(pay) {
  if (typeof pay === 'number' && Number.isFinite(pay) && pay > 0 && pay < 200) return pay
  const s = clean(String(pay ?? ''))
  if (!s) return null
  if (/^\d+(?:\.\d+)?$/.test(s)) { const n = Number(s); return n > 0 && n < 200 ? n : null }
  const m = /[£$€¥]\s*(\d+(?:\.\d+)?)/.exec(s)
  if (!m) return null
  if (!/hour|hr|p\/h|a week|per week/i.test(s)) return null
  if (/year|annual|annum/i.test(s)) return null
  const n = Number(m[1])
  return Number.isFinite(n) && n > 0 ? n : null
}

function hoursOf(hours) {
  if (typeof hours === 'number' && Number.isFinite(hours) && hours > 0) return hours
  const s = clean(String(hours ?? ''))
  if (!s) return null
  if (/^\d+(?:\.\d+)?(?:\s*-\s*\d+(?:\.\d+)?)?$/.test(s)) return s.replace(/\s+/g, '')
  return null
}

const GATE_REASON = Object.freeze({
  clearance: 'Not for you: it asks for security clearance, which your right-to-work record does not meet.',
  right_to_work: 'Not for you: it asks for permanent or unrestricted right to work that your record does not meet.',
  nationality: 'Not for you: it asks for a British national or citizen, which your right-to-work record does not show.',
  graduate_route: 'Not for you: it will not accept the Graduate route, or it runs past your right to work.',
  duration: 'Not for you: its term does not fit your right-to-work record.',
  time_remaining: 'Not for you: it asks for more time left on your right to work than your record shows.',
  sponsorship: 'Not for you: it offers no sponsorship, and your record says you need it.',
})

/**
 * Whether code can clearly rule a find out before any model run: a rule 29 AI-training platform, the posting gates
 * (right to work, clearance, residence, nationality, term) from the text the watch kept, or a hands-on gate the
 * inbox already gives the facts for (hours and hourly pay). Returns null when the assess chain should decide.
 */
export function cheapOutOf(root, candidate, { now = new Date() } = {}) {
  const company = clean(candidate?.company)
  const role = clean(candidate?.role)
  const url = text(candidate?.url)
  if (rule29Platform({ company, url, config: readAutomation(root).rule29 })) {
    return {
      kind: 'rule29',
      reason: `Not for you: ${company || 'this employer'} is an AI-training gig platform, which your rules leave out.`,
    }
  }
  const pieces = [role, company, clean(candidate?.place), clean(candidate?.note?.replace(/^KNOCKOUT\?\s*/i, ''))]
  if (candidate?.app_id) {
    const saved = join(paths(root).applications, candidate.app_id, 'posting.md')
    if (existsSync(saved)) { try { pieces.push(readFileSync(saved, 'utf8')) } catch { /* unreadable saved posting */ } }
  }
  const posts = postingGates(pieces.filter(Boolean).join('\n'), rightToWorkDates((path) => get(root, path), now.toISOString().slice(0, 10)))
  if (posts.verdict === 'fail') {
    const first = posts.gates.find((g) => g.result === 'fail') ?? posts.gates[0]
    return { kind: 'posting_gate', gate: first?.gate ?? null, reason: GATE_REASON[first?.gate] ?? 'Not for you: the posting fails a right to work gate.' }
  }
  let profiles = null
  try { profiles = loadProfiles(root) } catch { profiles = null }
  const hours = hoursOf(candidate?.hours)
  const rate = hourlyRateOf(candidate?.pay)
  if (profiles && role && hours && rate !== null) {
    try {
      const picked = route(profiles, { title: role }).pick
      const profile = profiles.profiles.find((p) => p.id === picked)
      if (profile?.kind === 'hands_on') {
        const out = gate(root, picked, { hours, rate })
        if (out.verdict === 'fail') {
          const failed = out.gates.find((g) => g.result === 'fail')
          if (failed) return { kind: 'profile_gate', gate: failed.gate, reason: `Not for you: ${failed.detail}; your line is ${failed.rule}.` }
        }
      }
    } catch { /* facts too thin for the hands-on gate: the check decides */ }
  }
  return null
}

function holdInboxRole(root, item, { reason, by, model, now, dryRun = false }) {
  const p = paths(root)
  const line = {
    ts: noMs(now), event: 'hold/set', app_id: item.app_id,
    campaign_id: p.campaign?.id ?? null, model_revision: modelRevision(root), by, model, reason,
    ...(item.company ? { company: item.company } : {}),
    ...(item.role ? { role: item.role } : {}),
    ...(item.url ? { url: item.url } : {}),
    ...(item.found_on ? { first_seen_at: item.found_on } : {}),
  }
  return append(p.timeline, line, { dryRun, campaignId: p.campaign?.id })
}

function trackOf(tracks, row, profiles) {
  const hit = trackForRole(tracks, { profile: row?.path ?? null, role: row?.role ?? '', company: row?.company ?? '', url: row?.url ?? '', profiles })
  if (!hit) return null
  const full = tracks.find((t) => t.id === hit.id)
  if (!full) return null
  return {
    id: full.id, name: clean(full.name) || full.id, agent: clean(full.agent) || `hax-track-${full.id}`,
    aim: clean(full.aim) || 'Next', branches: Array.isArray(full.branches) ? full.branches : [],
  }
}

function candidateFromItem(item) {
  return {
    appId: item.app_id, company: item.company, role: item.role, url: item.url,
    place: item.place, pay: item.pay, hours: item.hours, note: item.note, path: item.path, path_name: item.path_name,
    found_on: item.found_on, track: item.track, agent: item.agent, carried: true,
  }
}

function blankCounts(day = null) {
  return {
    ...(day ? { day } : {}),
    found: 0, checked: 0, worth_applying: 0, worth_a_look: 0, not_for_you: 0, failed: 0,
    put_aside_cheap: 0, left: 0, queued: 0, running: 0, waiting_ask: 0,
  }
}

function addToCounts(counts, item) {
  if (item.state === 'checked') {
    counts.checked += 1
    if (item.verdict === 'APPLY') counts.worth_applying += 1
    else if (item.verdict === 'MAYBE') counts.worth_a_look += 1
    else if (item.verdict === 'SKIP' || item.outcome === 'not for you') counts.not_for_you += 1
  } else if (item.state === 'failed') {
    counts.failed += 1
    // The plain reason the most recent failure gave, for the report line.
    counts.failed_why = failWords(item.reason)
  }
  else if (item.state === 'aside' && item.cheap) counts.put_aside_cheap += 1
  else if (item.state === 'queued') counts.queued += 1
  else if (item.state === 'running') counts.running += 1
  else if (item.state === 'waiting_ask') counts.waiting_ask += 1
  else if (item.state === 'left') counts.left += 1
}

function countsOfLook(look) {
  const counts = blankCounts(look?.day ?? null)
  counts.found = Number.isFinite(Number(look?.found)) ? Number(look.found) : 0
  for (const item of look?.items ?? []) addToCounts(counts, item)
  return counts
}

/** The checks summary the watch read, Jobs rows and Hax's report share. Read-only. */
export function readChecksSummary(root, { now = new Date() } = {}) {
  const state = readChecks(root)
  const day = checksDayOf(root, now)
  const active = {}
  const pending = new Set()
  const today = blankCounts(day)
  let lastLook = null
  for (const look of state.looks) {
    if ((look.items ?? []).length) lastLook = look
    if (look.day === day) {
      today.found += Number.isFinite(Number(look.found)) ? Number(look.found) : 0
      for (const item of look.items ?? []) addToCounts(today, item)
    }
    for (const item of look.items ?? []) {
      if (item.state === 'queued' || item.state === 'running') {
        active[item.app_id] = {
          state: item.state, look_id: look.id, at: item.started_at ?? look.at,
          company: item.company, role: item.role, agent: item.agent, track: item.track?.name ?? null,
          sessionId: item.sessionId ?? null,
        }
      }
      if (item.state === 'waiting_ask') pending.add(item.app_id)
    }
  }
  const lastBase = lastLook ? countsOfLook(lastLook) : null
  return {
    limit: checksPerLook(root),
    concurrency: CHECK_CONCURRENCY,
    active,
    active_count: Object.keys(active).length,
    pending_ask: pending.size ? { count: pending.size, ids: [...pending] } : null,
    last: lastLook ? { look_id: lastLook.id, at: lastLook.at, ...lastBase } : null,
    today: today.found || Object.values(today).some((v) => typeof v === 'number' && v > 0) ? today : null,
  }
}

/** The finds waiting for the person's go-ahead (permission Ask first), or { count: 0, ids: [] }. */
export function pendingAsk(root) {
  const state = readChecks(root)
  const ids = []
  const seen = new Set()
  for (const look of state.looks) {
    for (const item of look.items ?? []) {
      if (item.state !== 'waiting_ask' || seen.has(item.app_id)) continue
      seen.add(item.app_id)
      ids.push(item.app_id)
    }
  }
  return { count: ids.length, ids }
}

/**
 * Plan the checks for one watch look. New inbox roles (not in beforeKeys, not already in the timeline) that are in
 * Jobs To decide become this look's finds. The person's setting decides: always puts aside what code can rule out and
 * queues up to the person's checks-per-look number; ask marks them waiting for the For you need; never leaves them alone.
 */
export function planChecksForLook(root, {
  day = null, run = 'watch', now = new Date(), beforeKeys = null,
  permissions = null, tracks = null, profiles = null,
  by = 'agent', model = 'haxjobs-app', dryRun = false,
} = {}) {
  const at = now instanceof Date ? now : new Date(now)
  const lookDay = day ?? checksDayOf(root, at)
  const perms = permissions ?? readPermissions(root, { now: at })
  const mode = perms?.values?.find ?? 'always'
  const limit = checksPerLook(root)
  const state = readChecks(root)
  const before = beforeKeys === null || beforeKeys === undefined ? null : beforeKeys instanceof Set ? beforeKeys : new Set(beforeKeys)
  let activeTracks = tracks
  if (!activeTracks) { activeTracks = teamTracks(root, { now: at }) }
  let loadedProfiles = profiles
  if (loadedProfiles === undefined) { try { loadedProfiles = loadProfiles(root) } catch { loadedProfiles = null } }

  // Pending asks from earlier looks: a new setting takes effect at this look.
  const carried = []
  let dirty = false
  if (mode !== 'ask') {
    for (const look of state.looks) {
      for (const item of look.items ?? []) {
        if (item.state !== 'waiting_ask') continue
        if (mode === 'always') {
          item.state = 'moved'
          item.decision = 'carried'
          carried.push({ ...candidateFromItem(item), carried_from: look.id })
          dirty = true
        } else {
          item.state = 'left'
          item.decision = 'none'
          item.reason = 'Hax will not check new jobs (Find and check jobs is Never).'
          dirty = true
        }
      }
    }
  }

  let rec = null
  try { rec = readWatchInbox(root, { day: lookDay }) } catch { rec = null }
  let rows = []
  try { rows = readJobs(root, { tab: 'new', now: at }).rows } catch { rows = [] }
  const rowsById = new Map(rows.map((r) => [r.app_id, r]))
  const fresh = []
  const seenFresh = new Set()
  for (const role of rec?.roles ?? []) {
    const key = inboxKey(role)
    if (before && before.has(key)) continue
    if (/^already in the timeline/i.test(String(role.note ?? ''))) continue
    let appId = text(role.app_id)
    if (!appId) {
      try { appId = inboxAppId(lookDay, role.company ?? '', role.role ?? '') } catch { appId = null }
    }
    if (!appId || seenFresh.has(appId)) continue
    const row = rowsById.get(appId) ?? (role.url ? rows.find((r) => r.url && urlKey(r.url) === urlKey(role.url)) : null)
    if (!row) continue
    seenFresh.add(appId)
    const track = trackOf(activeTracks, row, loadedProfiles)
    fresh.push({
      appId: row.app_id,
      company: row.company ?? role.company ?? null,
      role: row.role ?? role.role ?? null,
      url: row.url ?? role.url ?? null,
      place: row.place ?? role.place ?? null,
      pay: row.pay ?? role.pay ?? null,
      hours: role.hours ?? null,
      note: typeof role.note === 'string' ? role.note : '',
      path: row.path ?? null, path_name: row.path_name ?? null,
      found_on: row.found?.on ?? lookDay,
      track, agent: track?.agent ?? 'hax', carried: false,
    })
  }

  const items = []
  const queued = []
  const aside = []
  let left = 0
  let ask = 0

  const addItem = (c, values) => {
    const item = {
      app_id: c.appId, company: c.company, role: c.role, url: c.url, place: c.place, pay: c.pay,
      note: c.note ?? '', path: c.path, path_name: c.path_name, found_on: c.found_on,
      hours: c.hours ?? null,
      track: c.track ?? null, agent: c.agent ?? c.track?.agent ?? 'hax',
      decision: 'leave', state: 'left', cheap: false, reason: null, verdict: null, outcome: null,
      sessionId: null, started_at: null, ended_at: null,
      ...(c.carried_from ? { carried_from: c.carried_from } : {}),
      ...values,
    }
    items.push(item)
    return item
  }

  if (mode === 'always') {
    let checking = 0
    const included = new Set()
    for (const c of [...carried, ...fresh]) {
      if (included.has(c.appId)) continue
      included.add(c.appId)
      const cheap = cheapOutOf(root, c, { now: at })
      if (cheap) {
        const item = addItem(c, { decision: 'aside', state: 'aside', cheap: true, reason: cheap.reason })
        if (!dryRun) holdInboxRole(root, item, { reason: cheap.reason, by, model, now: at })
        aside.push(item.app_id)
      } else if (limit !== null && checking < limit) {
        checking += 1
        const item = addItem(c, { decision: 'check', state: 'queued' })
        queued.push(item.app_id)
      } else {
        addItem(c, { decision: 'leave', state: 'left', reason: limit === null ? 'No number of checks per look is set; the person sets it in Setup or Settings.' : 'Over this look\'s limit of checks.' })
        left += 1
      }
    }
  } else if (mode === 'ask') {
    for (const c of fresh) {
      addItem(c, { decision: 'ask', state: 'waiting_ask' })
      ask += 1
    }
  } else {
    for (const c of fresh) {
      addItem(c, { decision: 'none', state: 'left', reason: 'Hax will not check new jobs (Find and check jobs is Never).' })
      left += 1
    }
  }

  let look = null
  if (items.length) {
    let id = noMs(at)
    if (state.looks.some((l) => l.id === id)) {
      let n = 2
      while (state.looks.some((l) => l.id === `${id}-${n}`)) n += 1
      id = `${id}-${n}`
    }
    look = { id, day: lookDay, at: noMs(at), run, mode, limit, found: fresh.length, items }
    state.looks = [...state.looks, look]
    dirty = true
  }
  if (dirty) writeChecks(root, state, { dryRun })
  return { look, mode, found: fresh.length, queued, aside, left, ask, carried: carried.length }
}

/**
 * The person pressed Check them on the For you need: every find waiting for a go-ahead is now handled as Always
 * would, with no per-look limit (the person asked for these), cheap outs first. Writes the state; the host runner
 * starts the queued checks.
 */
export function startPendingChecks(root, { now = new Date(), by = 'owner', model = 'haxjobs-app', dryRun = false } = {}) {
  const at = now instanceof Date ? now : new Date(now)
  const state = readChecks(root)
  const pending = []
  for (const look of state.looks) {
    for (const item of look.items ?? []) if (item.state === 'waiting_ask') pending.push({ look, item })
  }
  if (!pending.length) throw new Error('checks_start: there are no new jobs waiting to be checked')
  const queued = []
  const aside = []
  for (const { look, item } of pending) {
    const cheap = cheapOutOf(root, item, { now: at })
    if (cheap) {
      item.decision = 'aside'
      item.state = 'aside'
      item.cheap = true
      item.reason = cheap.reason
      if (!dryRun) holdInboxRole(root, item, { reason: cheap.reason, by, model, now: at })
      aside.push(item.app_id)
    } else {
      item.decision = 'check'
      item.state = 'queued'
      item.cheap = false
      queued.push(item.app_id)
    }
    look.ask_started_at = noMs(at)
  }
  writeChecks(root, state, { dryRun })
  const parts = []
  if (queued.length) parts.push(`Checking ${queued.length} new job${queued.length === 1 ? '' : 's'}`)
  if (aside.length) parts.push(`${queued.length ? 'putting' : 'Put'} ${aside.length} aside before a check`)
  return {
    said: parts.join(' and ') + '.', queued, aside, app_ids: pending.map(({ item }) => item.app_id),
    file: CHECKS_FILE,
  }
}

/** A queued check has a session now. */
export function markCheckRunning(root, { lookId, appId, sessionId, now = new Date() } = {}) {
  const state = readChecks(root)
  const look = state.looks.find((l) => l.id === lookId)
  const item = look?.items?.find((it) => it.app_id === appId)
  if (!item) return null
  item.state = 'running'
  item.sessionId = sessionId ?? null
  item.started_at = noMs(now)
  writeChecks(root, state)
  return item
}

/** A check session ended: record what the chain decided, or that it could not be checked. */
export function finishCheck(root, { lookId, appId, verdict = null, outcome = null, reason = null, now = new Date() } = {}) {
  const state = readChecks(root)
  const look = state.looks.find((l) => l.id === lookId)
  const item = look?.items?.find((it) => it.app_id === appId)
  if (!item) return null
  const failed = outcome === 'could not be checked' || (!verdict && !outcome)
  item.state = failed ? 'failed' : 'checked'
  item.verdict = verdict
  item.outcome = failed ? 'could not be checked' : outcome
  item.reason = reason ?? item.reason ?? null
  item.ended_at = noMs(now)
  writeChecks(root, state)
  return item
}

/** Every queued or running check item, oldest look first. */
export function activeCheckItems(root) {
  const state = readChecks(root)
  const out = []
  for (const look of state.looks) {
    for (const item of look.items ?? []) if (item.state === 'queued' || item.state === 'running') out.push({ lookId: look.id, look, item })
  }
  return out
}

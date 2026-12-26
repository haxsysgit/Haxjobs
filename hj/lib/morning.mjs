// Plan 032 S3: the morning. `hj morning build [--at <ISO>]` writes campaign/mornings/<YYYY-MM-DD>.json,
// the message as it was written at that hour; `hj morning [--json] [--id <day>]` reads it back with its
// needs re-checked against current data, so a thing settled since shows as settled while the stored
// message stays exactly as written. Read-only except for the one morning file (and nothing on a dry run).
//
// Data sources, all reused:
//   - person's first name, standing counts and the last day's report: today(root, { now: at }) (report, standing)
//   - came_in.replies and did: the timeline within the report's 24 hours, companies looked up from roleStates
//   - needs, urgent_at_build, summary: foryou(root, { now: at }), active needs only (put away ones left out)
//   - live state on read: foryou(root, { now: read now }); a stored need still present is open, missing is settled
//
// Settled evidence, in this order (deterministic for the stored morning and the data):
//   1. for an action: need, a matching ticked owner action first ("you", and the stable word "since the morning":
//      owner-actions carries the deadline, not the time it was ticked); only with no ticked match do timeline/foryou
//      lines below count;
//   2. a settling timeline line for the need's role after the build: only events that actually change or settle the
//      role (application/staged, application/submitted, response/received, interview/scheduled, outcome/recorded,
//      hold/set, hold/lifted, role/saved, role/unsaved; role/scored, role/traced, strategy/observed and
//      timeline/corrected are not settlement). By owner -> "you", otherwise "hax"; time HH:MM, or "15 Dec 09:40"
//      when another day;
//   3. the latest settlement line in campaign/foryou.jsonl for that id after the build (put away/brought back/seen and
//      updates do not settle a need);
//   4. for an agency need, the latest call dated/ts after the build (a date with no time is the end of its UTC day,
//      as next.mjs and foryou read date-only values; earlier calls are not evidence); a surface need's latest
//      matching check line after the build;
//   5. otherwise "you" and the stable fallback "since the morning": the morning needs are things waiting on the
//      person, and no record says otherwise.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { display, paths } from './root.mjs'
import { zoneFor } from './place.mjs'
import { effective, joinedEvents, readTimeline, roleStates } from './timeline.mjs'
import { readWatchInbox } from './watchinbox.mjs'
import { inboxAppId } from './jobs.mjs'
import { today, shortTitle } from './today.mjs'
import { foryou, readForyouLines } from './foryou.mjs'
import { acceptedOfferIds } from './needs-state.mjs'
import { loadAgencies } from './agency.mjs'

export const MORNING_DIR = 'campaign/mornings'
export const SETTLED_WITHOUT_TIME = 'since the morning'
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const NON_SETTLING_FORYOU = new Set(['item/put_away', 'item/brought_back', 'item/seen', 'update/added', 'update/dismissed', 'updates/cleared'])
const ROLE_SETTLING_EVENTS = new Set([
  'application/staged', 'application/submitted', 'response/received', 'interview/scheduled', 'outcome/recorded',
  'hold/set', 'hold/lifted', 'role/saved', 'role/unsaved',
])
const REPLY_LABELS = Object.freeze({
  interview: 'Interview', intro_call: 'Intro call', screen: 'Intro call', task: 'Task', offer: 'Offer',
  rejection: 'Rejection', acknowledged: 'Acknowledged', no_response: 'No response', reply: 'Reply',
})
const URGENT_WORDS = { 2: 'Two', 3: 'Three', 4: 'Four', 5: 'Five', 6: 'Six', 7: 'Seven', 8: 'Eight', 9: 'Nine', 10: 'Ten' }

const noMs = (d) => d.toISOString().replace(/\.\d{3}Z$/, 'Z')

export const morningPath = (root, id) => join(root, ...MORNING_DIR.split('/'), `${id}.json`)

/** True when `id` is a real UTC day written YYYY-MM-DD. */
export function isMorningId(id) {
  if (typeof id !== 'string') return false
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(id)
  if (!m) return false
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3])
  if (mo < 1 || mo > 12) return false
  if (y < 100) return false
  return d >= 1 && d <= new Date(Date.UTC(y, mo, 0)).getUTCDate()
}

/** Parses --at into a UTC Date. No zone means UTC (like the timeline), so a build is the same everywhere. */
export function parseMorningAt(value, { now = new Date() } = {}) {
  if (value === undefined || value === null) return new Date(now.getTime())
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) throw new Error('morning build: --at is not a valid date')
    return new Date(value.getTime())
  }
  if (typeof value !== 'string') throw new Error('morning build: --at must be an ISO time such as 2026-12-14T08:00:00Z')
  const s = value.trim()
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|[+-]\d{2}:?\d{2})?)?$/.exec(s)
  if (!m) throw new Error(`morning build: --at "${value}" is not an ISO time such as 2026-12-14T08:00:00Z`)
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3])
  if (mo < 1 || mo > 12) throw new Error(`morning build: --at "${value}" is not a real date`)
  if (d < 1 || d > new Date(Date.UTC(y, mo, 0)).getUTCDate()) throw new Error(`morning build: --at "${value}" is not a real date`)
  const h = m[4] === undefined ? 0 : Number(m[4])
  const mi = m[5] === undefined ? 0 : Number(m[5])
  const sec = m[6] === undefined ? 0 : Number(m[6])
  if (h > 23 || mi > 59 || sec > 59) throw new Error(`morning build: --at "${value}" is not a real time`)
  const ms = m[7] === undefined ? 0 : Number(m[7].padEnd(3, '0'))
  let time = Date.UTC(y, mo - 1, d, h, mi, sec, ms)
  if (m[8] && m[8] !== 'Z') {
    const sign = m[8][0] === '-' ? -1 : 1
    const digits = m[8].slice(1).replace(':', '')
    const oh = Number(digits.slice(0, 2)), om = Number(digits.slice(2, 4))
    if (oh > 23 || om > 59) throw new Error(`morning build: --at "${value}" has a bad time zone`)
    time -= sign * (oh * 60 + om) * 60000
  }
  if (!Number.isFinite(time)) throw new Error(`morning build: --at "${value}" is not a valid time`)
  return new Date(time)
}

const clockWord = (ts, morningId) => {
  if (typeof ts !== 'string' || !ts) return SETTLED_WITHOUT_TIME
  const ms = Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(ts) ? `${ts}T00:00:00Z` : ts)
  if (!Number.isFinite(ms)) return SETTLED_WITHOUT_TIME
  const d = new Date(ms)
  const iso = d.toISOString()
  const hhmm = iso.slice(11, 16)
  if (iso.slice(0, 10) === morningId) return hhmm
  return `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1]} ${hhmm}`
}

const dayWord = (value) => {
  if (typeof value !== 'string') return SETTLED_WITHOUT_TIME
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value)
  if (!m) return SETTLED_WITHOUT_TIME
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])))
  if (Number.isNaN(d.getTime())) return SETTLED_WITHOUT_TIME
  return `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]}`
}

const isHaxBy = (by) => ['hax', 'agent', 'claude'].includes(String(by ?? '').toLowerCase())

/** The calendar day and clock in the person's zone, where the watch tower and the morning run. */
function dayClock(zone, date) {
  const f = new Intl.DateTimeFormat('en-GB', { timeZone: zone || 'UTC', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
  const p = Object.fromEntries(f.formatToParts(date).map((x) => [x.type, x.value]))
  return { day: `${p.year}-${p.month}-${p.day}`, when: `${p.hour}:${p.minute}` }
}

function morningText(person, urgent) {
  const first = person || 'there'
  if (!urgent) return `Morning, ${first}. Nothing is urgent today.`
  if (urgent === 1) return `Morning, ${first}. One thing is urgent today; it's at the top of Needs you.`
  return `Morning, ${first}. ${URGENT_WORDS[urgent] ?? String(urgent)} things are urgent today; they're at the top of Needs you.`
}

function morningSummary(urgentNeeds) {
  if (!urgentNeeds.length) return 'Nothing urgent today'
  return `${urgentNeeds.length} urgent: ${urgentNeeds.map((n) => n.title).join(', ')}`
}

const replyLabel = (kind) => REPLY_LABELS[kind] ?? String(kind ?? 'reply').replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())

const onDay = (value) => {
  if (!value) return ''
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(String(value))
  if (!m) return ''
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])))
  if (Number.isNaN(d.getTime())) return ''
  return ` on ${WEEKDAYS[d.getUTCDay()]}${m[4] ? ` at ${m[4]}:${m[5]}` : ''}`
}

function replyText(company, kind, event) {
  const on = onDay(event?.deadline ?? event?.date ?? null)
  if (kind === 'interview') return `${company} asked you to an interview${on}`
  if (kind === 'intro_call' || kind === 'screen') return `${company} asked you to an intro call${on}`
  if (kind === 'task') return `${company} sent you a task${on}`
  if (kind === 'offer') return `${company} made you an offer${on}`
  if (kind === 'rejection') return `${company} said no this time`
  if (kind === 'acknowledged') return `${company} acknowledged your application`
  if (kind === 'no_response') return `${company} has not replied`
  if (kind === 'reply') return `${company} replied`
  return `${company} replied: ${String(kind ?? 'response').replace(/[_-]+/g, ' ')}`
}

const joinNames = (names) => {
  if (names.length <= 1) return names[0] ?? ''
  if (names.length === 2) return `${names[0]} and ${names[1]}`
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

function uniqueCompanies(events, roles) {
  const seen = new Set()
  const out = []
  for (const e of events) {
    const name = e.company ?? roles.get(e.app_id)?.company ?? e.app_id
    if (!seen.has(name)) { seen.add(name); out.push(name) }
  }
  return out
}

function didItems(recent, roles) {
  const out = []
  const nameOf = (e) => e.company ?? roles.get(e.app_id)?.company ?? e.app_id
  const staged = recent.filter((e) => e.event === 'application/staged')
  if (staged.length) out.push({ text: `Packed ${joinNames(uniqueCompanies(staged, roles))}`, go: { place: 'jobs', tab: 'ready' } })
  const submitted = recent.filter((e) => e.event === 'application/submitted')
  if (submitted.length) out.push({ text: `Sent ${joinNames(uniqueCompanies(submitted, roles))}`, go: { place: 'jobs', tab: 'sent' } })
  for (const e of recent.filter((x) => x.event === 'interview/scheduled')) {
    out.push({ text: `Scheduled an interview with ${nameOf(e)}`, go: { place: 'job', app_id: e.app_id } })
  }
  for (const e of recent.filter((x) => x.event === 'outcome/recorded')) {
    out.push({ text: `Recorded the outcome for ${nameOf(e)}${e.outcome ? ` (${e.outcome})` : ''}`, go: { place: 'job', app_id: e.app_id } })
  }
  return out
}

/** Build the morning for the day of `at` (default now); writes only campaign/mornings/<day>.json unless dryRun. */
export function buildMorning(root, { at = undefined, now = new Date(), dryRun = false } = {}) {
  const builtAt = parseMorningAt(at, { now })
  const atIso = noMs(builtAt)
  // Plan 033 S6: the morning id and its clock are the person's day, the same day the app requests and the watch
  // tower's inbox uses; the stored `at` stays UTC.
  const clock = dayClock(zoneFor(root), builtAt)
  const id = clock.day
  const when = clock.when

  const p = paths(root)
  const { events } = readTimeline(p.timeline)
  // One hiring is one job: a morning tells the newest application and its carried history once.
  const liveEvents = joinedEvents(events)
  const states = roleStates(events, builtAt, { joined: true })
  const roles = new Map((Array.isArray(states) ? states : Object.values(states)).map((r) => [r.app_id, r]))
  const day = today(root, { now: builtAt })
  const rep = day.report
  const since = rep.since
  const recent = liveEvents.filter((e) => String(e.ts ?? '') >= since)

  const replies = recent.filter((e) => e.event === 'response/received').map((e) => {
    const company = e.company ?? roles.get(e.app_id)?.company ?? e.app_id
    const kind = e.kind ?? 'reply'
    return { app_id: e.app_id, company, kind, kind_label: replyLabel(kind), text: replyText(company, kind, e) }
  })
  // Plan 033 S6: roles the watch found in today's inbox are "came in" too, even before anyone scores them; a role
  // already in the timeline (the watch marks it "already in the timeline") or scored today is counted once.
  let watchNew = 0
  try {
    const rec = readWatchInbox(root, { day: id })
    watchNew = (rec?.roles ?? []).filter((r) => {
      if (/^already in the timeline/.test(String(r.note ?? ''))) return false
      try { return !roles.has(inboxAppId(id, r.company ?? '', r.role ?? '')) } catch { return true }
    }).length
  } catch { watchNew = 0 }
  const came_in = {
    found: rep.roles.found + watchNew,
    // worth_it is APPLY and put_aside is SKIP; MAYBE is counted in found and in neither bucket.
    worth_it: rep.roles.fit.length,
    put_aside: rep.roles.passed,
    replies,
  }
  const did = didItems(recent, roles)

  const fy = foryou(root, { now: builtAt })
  const accepted = acceptedOfferIds(root)
  const active = fy.needs.filter((n) => !n.put_away && !n.snoozed && !(n.app_id && accepted.has(n.app_id)))
  const needs = active.map((n) => ({ id: n.id, title: n.title, job_state: n.job_state ?? null }))
  const urgentNeeds = active.filter((n) => n.urgent)
  const urgent_at_build = urgentNeeds.length
  const standing = {
    waiting: day.standing?.waiting ?? 0,
    replied: day.standing?.replied ?? 0,
    to_send: day.standing?.to_send ?? 0,
  }
  const first = day.person ?? (String(p.person?.full_name ?? '').split(' ')[0] || 'there')
  const text = morningText(first, urgent_at_build)
  const summary = morningSummary(urgentNeeds)

  const stored = {
    id, at: atIso, when,
    text,
    urgent_at_build,
    came_in,
    did,
    needs,
    standing,
    summary,
  }
  const file = morningPath(root, id)
  const shown = display(root, file)
  if (!dryRun) {
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, JSON.stringify(stored, null, 2) + '\n', 'utf8')
  }
  return { id, at: atIso, when, file: shown, dry_run: Boolean(dryRun), wrote: !dryRun }
}

const ROLE_ID = /^\d{4}-\d{2}-\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*$/
function appIdOfNeed(id) {
  if (typeof id !== 'string') return null
  if (ROLE_ID.test(id)) return id
  const m = /^(?:action|today):(\d{4}-\d{2}-\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*)(?::|$)/.exec(id)
  return m ? m[1] : null
}

function tickedOwnerActions(text) {
  const out = []
  for (const line of String(text ?? '').split(/\r?\n/)) {
    const hit = line.match(/^- \[[xX]\] (.+)$/)
    if (!hit) continue
    const [deadline = '', app_id = '', what = '', link = ''] = hit[1].split(' | ').map((s) => s.trim())
    out.push({ deadline, app_id, what, link, title: shortTitle(what.replace(/^Ready to send:\s*/i, '')) })
  }
  return out
}

function settlementContext(root, stored) {
  const p = paths(root)
  const events = effective(readTimeline(p.timeline).events)
  const foryouLines = readForyouLines(root)
  let ownerText = ''
  try { if (p.ownerActions && existsSync(p.ownerActions)) ownerText = readFileSync(p.ownerActions, 'utf8') } catch { ownerText = '' }
  return { root, p, stored, events, foryouLines, ownerText, ticked: tickedOwnerActions(ownerText) }
}

function surfaceChecks(root, stored, surface) {
  const file = join(root, 'campaign', 'surfaces', 'checks.jsonl')
  if (!existsSync(file)) return null
  let latest = null
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    if (!line.trim()) continue
    let c
    try { c = JSON.parse(line) } catch { continue }
    if (!c || c.surface !== surface) continue
    if (!(String(c.at ?? '') > stored.at)) continue
    if (!latest || String(c.at) >= String(latest.at)) latest = c
  }
  return latest
}

function settlementEvidence(ctx, snap) {
  const stored = ctx.stored
  const appId = appIdOfNeed(snap.id)
  // An action need was settled by the owner ticking its line, even when other lines for the role moved on after.
  if (snap.id.startsWith('action:')) {
    const match = ctx.ticked.find((t) => t.title === snap.title && (!appId || !t.app_id || t.app_id === appId))
      ?? (appId ? ctx.ticked.find((t) => t.app_id === appId) : null)
    if (match) return { by: 'you', when: SETTLED_WITHOUT_TIME }
  }
  if (appId) {
    let last = null
    for (const e of ctx.events) {
      if (e.app_id !== appId) continue
      if (!ROLE_SETTLING_EVENTS.has(e.event)) continue
      if (!(String(e.ts ?? '') > stored.at)) continue
      if (!last || String(e.ts) >= String(last.ts)) last = e
    }
    if (last) return { by: last.by === 'owner' ? 'you' : 'hax', when: clockWord(last.ts, stored.id) }
  }
  let fl = null
  for (const e of ctx.foryouLines) {
    if (e.id !== snap.id || NON_SETTLING_FORYOU.has(e.event)) continue
    if (!(String(e.ts ?? '') > stored.at)) continue
    if (!fl || String(e.ts) >= String(fl.ts)) fl = e
  }
  if (fl) return { by: isHaxBy(fl.by) ? 'hax' : 'you', when: clockWord(fl.ts, stored.id) }
  if (snap.id.startsWith('agency:')) {
    try {
      const branch = loadAgencies(ctx.root).branches.find((b) => b.id === snap.id.slice('agency:'.length))
      const storedMs = Date.parse(stored.at)
      const calls = (branch?.calls ?? []).map((c) => {
        const value = c?.ts ?? c?.at ?? c?.date ?? null
        let ms = NaN
        if (typeof value === 'string' && value) {
          ms = /^\d{4}-\d{2}-\d{2}$/.test(value) ? Date.parse(`${value}T23:59:00Z`)
            : Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(value) ? value : `${value}Z`)
        }
        return { call: c, value, ms }
      }).filter((x) => Number.isFinite(x.ms) && Number.isFinite(storedMs) && x.ms > storedMs)
        .sort((a, b) => a.ms - b.ms)
      const last = calls.at(-1)
      if (last) {
        const hasTime = typeof last.value === 'string' && !/^\d{4}-\d{2}-\d{2}$/.test(last.value)
        return { by: 'you', when: hasTime ? clockWord(last.value, stored.id) : dayWord(last.call?.date ?? last.value) }
      }
    } catch { /* an unreadable agencies file is no evidence */ }
  }
  if (snap.id.startsWith('surface:')) {
    const check = surfaceChecks(ctx.root, stored, snap.id.slice('surface:'.length))
    if (check) {
      const by = check.by === 'owner' || check.model === 'owner' ? 'you' : 'hax'
      return { by, when: clockWord(check.at, stored.id) }
    }
  }
  return { by: 'you', when: SETTLED_WITHOUT_TIME }
}

/** Read a built morning, with its needs re-checked against current data. Read-only. */
export function readMorning(root, { id = null, now = new Date() } = {}) {
  const day = id === null || id === undefined ? dayClock(zoneFor(root), now).day : id
  if (!isMorningId(day)) throw new Error(`morning id "${day}" is not a day such as 2026-12-14`)
  const file = morningPath(root, day)
  const shown = display(root, file)
  if (!existsSync(file)) throw new Error(`no morning for ${day}: ${shown} is not there; build it with hj morning build`)
  let stored
  try { stored = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, '')) } catch (err) { throw new Error(`morning ${day} is unreadable: ${err.message}`) }
  if (!stored || typeof stored !== 'object' || Array.isArray(stored)) throw new Error(`morning ${day} is not a JSON object`)
  if (typeof stored.id !== 'string' || typeof stored.at !== 'string' || typeof stored.when !== 'string' || typeof stored.text !== 'string' || !Array.isArray(stored.needs)) {
    throw new Error(`morning ${day} is not a morning record`)
  }
  const live = new Map(foryou(root, { now }).needs.map((n) => [n.id, n]))
  // Plan 042 S1: prefer the live job state for a stored need; fall back to the state saved at build time.
  const jobStateOf = (id, raw) => live.get(id)?.job_state ?? (raw && typeof raw.job_state === 'string' ? raw.job_state : null)
  const ctx = settlementContext(root, stored)
  const needs = stored.needs.map((raw) => {
    const needId = typeof raw?.id === 'string' ? raw.id : String(raw?.id ?? '')
    const title = typeof raw?.title === 'string' ? raw.title : needId
    if (live.has(needId)) return { id: needId, title, state: 'open', job_state: jobStateOf(needId, raw) }
    const ev = settlementEvidence(ctx, { id: needId, title })
    return { id: needId, title, state: 'settled', settled_by: ev.by, settled_when: ev.when, job_state: jobStateOf(needId, raw) }
  })
  return {
    id: stored.id,
    at: stored.at,
    when: stored.when,
    text: stored.text,
    urgent_at_build: stored.urgent_at_build,
    came_in: stored.came_in,
    did: stored.did,
    needs,
    standing: stored.standing,
    summary: stored.summary,
  }
}

export function asMorningText(r) {
  const lines = [`${r.id} ${r.when} - ${r.text}`]
  const c = r.came_in ?? {}
  lines.push(`Came in: ${c.found ?? 0} found, ${c.worth_it ?? 0} worth it, ${c.put_aside ?? 0} put aside, ${(c.replies ?? []).length} repl${(c.replies ?? []).length === 1 ? 'y' : 'ies'}.`)
  for (const rep of c.replies ?? []) lines.push(`  - ${rep.kind_label}: ${rep.text} (${rep.company})`)
  if ((r.did ?? []).length) {
    lines.push('Did:')
    for (const d of r.did) lines.push(`  - ${d.text}`)
  } else lines.push('Did: nothing.')
  if ((r.needs ?? []).length) {
    lines.push('Needs:')
    for (const n of r.needs) lines.push(n.state === 'settled' ? `  - ${n.title} (settled by ${n.settled_by}, ${n.settled_when})` : `  - ${n.title} (open)`)
  } else lines.push('Needs: none.')
  const s = r.standing ?? {}
  lines.push(`Standing: ${s.waiting ?? 0} waiting, ${s.replied ?? 0} replied, ${s.to_send ?? 0} to send.`)
  lines.push(`Summary: ${r.summary}`)
  return lines.join('\n')
}

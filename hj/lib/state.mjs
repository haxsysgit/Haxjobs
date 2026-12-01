// State between sessions (Plan 007 slice 5): `hj brief` is one short call that returns what a
// session needs first, and `hj handoff` writes state/handoff.json at the end, which the next
// brief shows. Both read the person and every path from hax.person.json; no name is in code.
//
// The brief is deliberately short: every list is capped and says how many it left out, and a
// test keeps it under a fixed size on a large campaign. It never submits, sends or writes.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { display, modelRevision, paths } from './root.mjs'
import { readTimeline, status, effective, roleStates } from './timeline.mjs'
import { usable } from './model.mjs'
import { readFill } from './fill.mjs'
import { listSaved } from './save.mjs'
import { liveChecksDue } from './surface.mjs'
import { checkMap } from './repomap.mjs'
import { loadAccounts, readCursor, listRecords } from './mail/store.mjs'
import { mailPropose } from './mail/index.mjs'

export const HANDOFF_SCHEMA = 'hax.handoff/1'
export const CAP = { roles: 5, inbox: 3, questions: 5, outcomes: 3, midFill: 3, saved: 5 }

export const handoffPath = (root) => join(root, 'state', 'handoff.json')

/** The last handoff, or null. A broken file throws so the brief can say it is unreadable. */
export function readHandoff(root) {
  const file = handoffPath(root)
  if (!existsSync(file)) return null
  const raw = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error(`${display(root, file)} is not a JSON object`)
  return raw
}

const isText = (v) => typeof v === 'string' && v.trim() !== ''
const cleanList = (list) => (Array.isArray(list) ? list.filter(isText).map((s) => s.trim()) : [])

/**
 * Writes state/handoff.json. `doing` and `next` are required; questions and files are
 * optional lists. Returns { file, record }; with dryRun it returns the record and writes
 * nothing (rehearsals, Plan 005.5).
 */
export function handoff(root, { doing, next, questions = [], files = [], now = new Date(), dryRun = false } = {}) {
  if (!isText(doing)) throw new Error('handoff: doing is required: what were you working on?')
  if (!isText(next)) throw new Error('handoff: next is required: what is the next step?')
  const person = paths(root)
  const record = {
    schema: HANDOFF_SCHEMA,
    ts: now.toISOString().replace(/\.\d{3}Z$/, 'Z'),
    person: person.person.id,
    campaign: person.campaign.id,
    model_revision: modelRevision(root),
    doing: doing.trim(),
    next: next.trim(),
    open_questions: cleanList(questions),
    files_touched: cleanList(files),
    by: 'agent',
  }
  const file = handoffPath(root)
  if (!dryRun) {
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, JSON.stringify(record, null, 2) + '\n')
  }
  return { file: display(root, file), record, dry_run: dryRun ? true : undefined }
}

/** The inbox lines for today: the watch tower writes "- [ ] company: role | place | age | url". */
export function inboxFor(root, now = new Date()) {
  const person = paths(root)
  const file = join(person.watchInbox, `${now.toISOString().slice(0, 10)}.md`)
  if (!existsSync(file)) return { path: display(root, file), exists: false, count: 0, roles: [], roles_total: 0 }
  const roles = []
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const hit = line.match(/^- \[ \] (.+?)(?: \||$)/)
    if (hit) roles.push(hit[1].trim())
  }
  return { path: display(root, file), exists: true, count: roles.length, roles: roles.slice(0, CAP.inbox), roles_total: roles.length }
}

/**
 * Roles whose fill record is newer than their latest timeline event (Plan 008 slice 4): a form was
 * filled and nothing has moved on since, so the next session says so instead of starting blind.
 * A sent or closed role is finished, not half-filled. An unreadable record is reported, never
 * fatal: a brief that cannot be read is worse than one with a warning.
 */
function midFillFor(root, events) {
  const dir = paths(root).applications
  if (!existsSync(dir)) return { rows: [], errors: [], total: 0 }
  const latest = new Map()
  for (const e of events) if (!latest.has(e.app_id) || e.ts >= latest.get(e.app_id).ts) latest.set(e.app_id, e)
  const rows = [], errors = []
  for (const name of readdirSync(dir)) {
    if (!existsSync(join(dir, name, 'fill.json'))) continue
    let record
    try { record = readFill(root, name) } catch (err) { errors.push(err.message); continue }
    const last = latest.get(name)
    if (last && ['application/submitted', 'outcome/recorded'].includes(last.event)) continue
    const filled = record.filled_at ?? ''
    if (last && !(filled > last.ts)) continue
    rows.push({ app_id: name, filled_at: filled || null, timeline_event: last?.event ?? null, timeline_ts: last?.ts ?? null })
  }
  rows.sort((a, b) => ((a.filled_at ?? '') < (b.filled_at ?? '') ? 1 : -1))
  return { rows, errors, total: rows.length }
}

/** Bullet lines under "## Questions for owner" in the in-flight role folders. */
function questionsFromFiles(applications, appIds) {
  const out = []
  for (const app of appIds) {
    for (const name of ['answers.md', 'cover.md', 'outreach.md', 'fit.md']) {
      const file = join(applications, app, name)
      if (!existsSync(file)) continue
      const lines = readFileSync(file, 'utf8').split(/\r?\n/)
      const start = lines.findIndex((l) => /^## Questions for owner/.test(l))
      if (start < 0) continue
      for (const line of lines.slice(start + 1)) {
        if (/^#{1,6} /.test(line)) break
        const hit = line.match(/^\s*[-*]\s+(.+)$/)
        if (hit) out.push({ app_id: app, text: hit[1].trim() })
      }
    }
  }
  return out
}

/** Open owner actions: "- [ ] <deadline> | <app_id> | <what> | <link> | source: ...". */
export function ownerActionsFor(root) {
  const file = paths(root).ownerActions
  if (!existsSync(file)) return { path: display(root, file), exists: false, items: [], total: 0 }
  const items = []
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const hit = line.match(/^- \[ \] (.+)$/)
    if (!hit) continue
    const [deadline = '', app_id = '', what = '', link = '', source = ''] = hit[1].split(' | ').map((s) => s.trim())
    items.push({ deadline, app_id, what, link, source })
  }
  // Soonest first; the deadline format (YYYY-MM-DD HH:mm) sorts as text.
  items.sort((a, b) => a.deadline.localeCompare(b.deadline))
  return { path: display(root, file), exists: true, items: items.slice(0, 3), total: items.length }
}

const RECENT = new Set(['response/received', 'interview/scheduled', 'outcome/recorded'])

const DUE_KINDS = new Set(['task', 'intro_call', 'interview', 'offer'])
const REPLY = new Set(['acknowledged', 'task', 'intro_call', 'interview', 'rejection', 'offer'])

/**
 * Plan 011 slice 7: what mail says needs the owner, first in the briefing. Tasks and invitations with a deadline
 * still ahead (or passed in the last two days), soonest first and those within 48 hours marked; messages waiting for a
 * decision; and when each inbox was last read, flagged when more than a day ago (stale context). Counts and labels
 * only: no subject or address from mail.
 */
export function mailFor(root, events, now = new Date()) {
  const p = paths(root)
  let accounts = []
  try { accounts = loadAccounts(p.mail) } catch (err) { return { configured: false, error: err.message, due: [], to_decide: 0, to_approve: 0, accounts: [] } }
  const today = now.toISOString().slice(0, 10)
  const twoDaysAgo = new Date(now.getTime() - 2 * 864e5).toISOString().slice(0, 10)
  const soon = new Date(now.getTime() + 2 * 864e5).toISOString().slice(0, 10)
  const latestByApp = new Map()
  for (const e of events) if (!latestByApp.has(e.app_id) || e.ts >= latestByApp.get(e.app_id).ts) latestByApp.set(e.app_id, e)
  const due = events
    .filter((e) => e.event === 'response/received' && DUE_KINDS.has(e.kind) && e.deadline && String(e.deadline).slice(0, 10) >= twoDaysAgo)
    .filter((e) => !['outcome/recorded'].includes(latestByApp.get(e.app_id)?.event))
    .map((e) => ({ app_id: e.app_id, kind: e.kind, deadline: String(e.deadline).slice(0, 10), within_48h: String(e.deadline).slice(0, 10) <= soon, passed: String(e.deadline).slice(0, 10) < today }))
    .sort((a, b) => a.deadline.localeCompare(b.deadline))
  let toDecide = 0
  for (const r of listRecords(p.mail)) {
    const k = r.recognised?.kind, m = r.match?.status
    if (k === 'unknown' || (r.recognised?.suspicious && String(r.recognised?.decided_by ?? 'rule:').startsWith('rule:')) || (REPLY.has(k) && m && !['matched', 'confirmed'].includes(m))) toDecide++
  }
  // Matched replies the live read was not sure enough to write: they wait for the owner's yes.
  let toApprove = 0
  try { toApprove = mailPropose(root, { model: 'brief', write: false, now }).events.length } catch { toApprove = 0 }
  return {
    configured: accounts.length > 0,
    due,
    to_decide: toDecide,
    to_approve: toApprove,
    accounts: accounts.map((a) => {
      const at = readCursor(p.mail, a.label)?.synced_at ?? null
      return { label: a.label, synced_at: at, stale: !at || now.getTime() - Date.parse(at) > 864e5 }
    }),
  }
}

/** One short briefing object. `now` is injectable so the tests are deterministic. */
export function brief(root, { now = new Date() } = {}) {
  const person = paths(root)
  const model = usable(root)
  const events = effective(readTimeline(person.timeline).events)
  const s = status(events, now)
  const inFlight = [...s.overdue, ...s.open]
  let last = null, handoffError = null
  try { last = readHandoff(root) } catch (err) { handoffError = err.message }

  const seenQuestions = new Set()
  const questions = []
  const addQuestion = (q) => {
    const key = `${q.app_id}\u0000${q.text}`
    if (seenQuestions.has(key)) return
    seenQuestions.add(key)
    if (questions.length < CAP.questions) questions.push(q)
  }
  for (const text of last?.open_questions ?? []) addQuestion({ app_id: 'handoff', text })
  for (const q of questionsFromFiles(person.applications, inFlight.map((r) => r.app_id))) addQuestion(q)

  const since = now.getTime() - 14 * 864e5
  const recent = events
    .filter((e) => RECENT.has(e.event) && Date.parse(e.ts) >= since)
    .sort((a, b) => (a.ts < b.ts ? -1 : a.ts > b.ts ? 1 : 0))
  // One line per role, its latest event: a rejection logged as a response and then an
  // outcome is not two outcomes (review R22).
  const latestOutcome = new Map()
  for (const e of recent) latestOutcome.set(e.app_id, { ts: e.ts, event: e.event, app_id: e.app_id, detail: e.kind ?? e.outcome ?? e.stage ?? '' })
  const outcomes = [...latestOutcome.values()].slice(-CAP.outcomes).reverse()

  const savedRows = listSaved(root, { now })
  const savedSet = new Set(savedRows.map((x) => x.id))
  const midAll = midFillFor(root, events)
  // A half-filled form the owner saved is shown once, under Saved; the mid-fill line keeps the ones nobody saved.
  const mid = { ...midAll, rows: midAll.rows.filter((m) => !savedSet.has(m.app_id)) }
  mid.total = mid.rows.length
  const latest = new Map()
  for (const e of events) if (!latest.has(e.app_id) || e.ts >= latest.get(e.app_id).ts) latest.set(e.app_id, e)
  const active = [...latest.values()].filter((e) => e.event !== 'application/submitted' && e.event !== 'outcome/recorded').length

  return {
    at: now.toISOString().replace(/\.\d{3}Z$/, 'Z'),
    person: { ...person.person },
    campaign: { ...person.campaign },
    model_revision: model.revision,
    usable_values: model.items.length,
    in_flight: active,
    roles: roleCounts(roleStates(readTimeline(person.timeline).events, now)),
    others_in_flight: Math.max(0, active - s.overdue.length - s.open.length - s.held.length - s.saved.length),
    held: s.held.length,
    overdue: s.overdue,
    open: s.open,
    saved: savedRows.slice(0, CAP.saved),
    saved_total: savedRows.length,
    mid_fill: mid.rows.slice(0, CAP.midFill),
    mid_fill_total: mid.total,
    fill_errors: mid.errors,
    inbox: inboxFor(root, now),
    questions,
    questions_total: seenQuestions.size,
    outcomes,
    outcomes_total: latestOutcome.size,
    owner_actions: ownerActionsFor(root),
    mail: mailFor(root, events, now),
    handoff: last,
    handoff_error: handoffError,
    live_checks: (() => { try { return liveChecksDue(root, { now }).filter((x) => x.due) } catch { return [] } })(),
    // The repo map that keeps itself true (2026-12-01): drift is named at the start of a session, not found by a reader.
    repo_map: (() => { try { const c = checkMap(root); return c.ok ? null : { problems: c.problems.length, first: c.problems[0] } } catch { return null } })(),
  }
}

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`
// Plan 012.6: every role in one plain state, counted (review R21 asked for this in 2026-11; "100 in other states" said nothing).
function roleCounts(rows) {
  const c = { total: rows.length, to_send: 0, overdue: 0, waiting: 0, replied: 0, skipped: 0, closed: 0, held: 0, saved: 0, other: 0 }
  for (const r of rows) { c[r.state]++; if (r.overdue) c.overdue++ }
  return c
}
const rolesLine = (c) => `Roles: ${c.total} in the timeline: ${c.to_send} to send${c.overdue ? ` (${c.overdue} past the 72-hour deadline)` : ''}, ${c.waiting} sent and waiting for a reply, ${c.replied} with a reply, ${c.skipped} skipped, ${c.closed} closed${c.held ? `, ${c.held} on hold` : ''}${c.saved ? `, ${c.saved} saved` : ''}${c.other ? `, ${c.other} leads or outreach with no score` : ''}.`
const capLine = (shown, total, what) => (total > shown ? `    (+${total - shown} more ${what})` : null)

/** The briefing as short plain text. */
export function asBriefText(r) {
  const groups = []
  if (r.overdue.length) groups.push(`${r.overdue.length} past the 72-hour deadline`)
  if (r.open.length) groups.push(`${r.open.length} still open`)
  if (r.others_in_flight) groups.push(`${r.others_in_flight} in other states (SKIP, submitted and waiting, or a reply already logged)`)
  const lines = [
    `Hax briefing, ${r.at}`,
    `Person: ${r.person.full_name} (${r.person.id}), campaign ${r.campaign.id}. Model revision ${r.model_revision}, ${plural(r.usable_values, 'usable value', 'usable values')}.`,
    r.roles ? rolesLine(r.roles) : `Roles in flight: ${r.in_flight}${groups.length ? `, ${groups.join(', ')}` : ''}.`,
  ]
  if (r.mail?.due?.length) {
    // Deadlines from mail go first (Plan 011): a task or an invitation missed costs the role.
    lines.splice(2, 0, 'Due from mail:', ...r.mail.due.map((d) => `  ${d.within_48h ? '!! ' : ''}${d.deadline}  ${d.app_id}  ${d.kind}${d.passed ? ' (deadline passed)' : ''}`))
  }
  if (r.overdue.length) {
    lines.push('  Past the deadline:')
    for (const row of r.overdue.slice(0, CAP.roles)) lines.push(`    ${row.app_id}  ${row.verdict} ${row.score}  due ${row.due}`)
    const more = capLine(Math.min(r.overdue.length, CAP.roles), r.overdue.length, 'roles')
    if (more) lines.push(more)
  }
  if (r.open.length) {
    lines.push('  Still open:')
    for (const row of r.open.slice(0, CAP.roles)) lines.push(`    ${row.app_id}  ${row.verdict} ${row.score}  due ${row.due}`)
    const more = capLine(Math.min(r.open.length, CAP.roles), r.open.length, 'roles')
    if (more) lines.push(more)
  }
  if (!r.overdue.length && !r.open.length) lines.push('  Nothing to send.')
  if (r.saved_total) {
    lines.push(`Saved for later: ${r.saved_total} (hj save list).`)
    for (const x of r.saved) lines.push(`  - ${x.id}  ${x.kind === 'mid_fill' ? 'half filled' : 'apply later'}${x.by_date ? `, come back by ${x.by_date}` : ''}: ${x.reason}. Next: ${x.step}`)
    const moreSaved = capLine(r.saved.length, r.saved_total, 'saved')
    if (moreSaved) lines.push(moreSaved)
  }
  if (r.mid_fill_total) {
    lines.push(`Left mid-fill before a restart: ${r.mid_fill_total} (hj save <app_id> keeps one to continue later).`)
    for (const m of r.mid_fill) {
      const when = m.filled_at ? `form recorded ${m.filled_at}` : 'form recorded at an unknown time'
      lines.push(`  - ${m.app_id}: ${when}${m.timeline_event ? `, last timeline event ${m.timeline_event}` : ''}`)
    }
    const moreMid = capLine(r.mid_fill.length, r.mid_fill_total, 'mid-fill')
    if (moreMid) lines.push(moreMid)
  }
  if (r.fill_errors.length) lines.push(`Fill records unreadable: ${r.fill_errors.length} (${r.fill_errors[0]}).`)
  lines.push(r.inbox.exists
    ? `Inbox today: ${r.inbox.path}, ${plural(r.inbox.count, 'new role', 'new roles')}.`
    : `Inbox today: none at ${r.inbox.path}.`)
  for (const role of r.inbox.roles) lines.push(`  - ${role}`)
  const inboxMore = capLine(r.inbox.roles.length, r.inbox.roles_total, 'in the inbox')
  if (inboxMore) lines.push(inboxMore)
  if (r.questions.length) {
    lines.push(`Questions waiting for the person: ${r.questions_total}${r.questions_total > r.questions.length ? ` (first ${r.questions.length})` : ''}.`)
    for (const q of r.questions) lines.push(`  - ${q.app_id === 'handoff' ? 'handoff' : q.app_id}: ${q.text}`)
  } else {
    lines.push('Questions waiting for the person: none.')
  }
  if (r.owner_actions.total) {
    lines.push(`Owner actions open: ${r.owner_actions.total}.`)
    for (const a of r.owner_actions.items) {
      lines.push(`  - ${a.deadline}${a.app_id ? `  ${a.app_id}` : ''}: ${a.what}${a.link ? ` (${a.link})` : ''}`)
    }
    const more = capLine(r.owner_actions.items.length, r.owner_actions.total, 'owner actions')
    if (more) lines.push(more)
  } else {
    lines.push('Owner actions open: none.')
  }
  if (r.outcomes.length) {
    lines.push(`Recent outcomes (last 14 days): ${r.outcomes_total}.`)
    for (const o of r.outcomes) lines.push(`  - ${o.ts.slice(0, 10)} ${o.event} ${o.app_id}${o.detail ? `: ${o.detail}` : ''}`)
    const more = capLine(r.outcomes.length, r.outcomes_total, 'outcomes')
    if (more) lines.push(more)
  } else {
    lines.push('Recent outcomes (last 14 days): none.')
  }
  if (r.mail) {
    if (r.mail.error) lines.push(`Mail: ${r.mail.error}`)
    else if (!r.mail.configured) lines.push('Mail: not set up yet (deliverables/011-mail-for-hax/setup.md).')
    else {
      const reads = r.mail.accounts.map((a) => `${a.label} ${a.synced_at ?? 'never'}${a.stale ? ' (STALE, run hj mail sync)' : ''}`).join('; ')
      lines.push(`Mail: last read ${reads}. ${r.mail.to_decide ? `${plural(r.mail.to_decide, 'message waits', 'messages wait')} for a decision (hj mail review).` : 'Nothing waits for a decision.'}${r.mail.to_approve ? ` ${plural(r.mail.to_approve, 'timeline line waits', 'timeline lines wait')} for the owner's yes (hj mail propose).` : ''}`)
    }
  }
  if (r.repo_map) lines.push(`Repo map drifted (${r.repo_map.problems}): ${r.repo_map.first}. Run hj map check.`)
  if (r.live_checks?.length) lines.push(`Live profile checks due: ${r.live_checks.map((x) => `${x.surface} ${x.last_checked ? `${x.days_since} days ago` : 'never checked'}`).join('; ')} (hj surface check <surface> --live <file>).`)
  if (r.handoff_error) lines.push(`Last handoff: unreadable (${r.handoff_error}).`)
  else if (!r.handoff) lines.push('Last handoff: none yet; the next session starts fresh.')
  else {
    lines.push(`Last handoff: ${r.handoff.ts}${r.handoff.model ? ` by ${r.handoff.model}` : ''}`)
    lines.push(`  Doing: ${r.handoff.doing}`)
    lines.push(`  Next: ${r.handoff.next}`)
    if (r.handoff.open_questions?.length) lines.push(`  Open questions: ${r.handoff.open_questions.join(' | ')}`)
    if (r.handoff.files_touched?.length) lines.push(`  Files touched: ${r.handoff.files_touched.join(', ')}`)
  }
  return lines.join('\n')
}

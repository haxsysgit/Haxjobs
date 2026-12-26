// hj next (Plan 012.6 slice 5): what waits, most urgent first, so a session on any model starts from the step instead
// of working it out from files. One job: name each waiting item, why, and the tool that handles it. The detail (an
// agency's phone and script, the route to a hiring manager, how to check a profile) stays with that tool (owner,
// 2026-12-01: "not 1 tool doing a billion thing"). Read-only.
//   nextSteps(root, { now }) -> { at, steps: [{ app_id, state, step, rank, due }], inbox: { path, unscored }, counts }
import { discardedOf } from './prep-discard.mjs'
import { existsSync, readFileSync } from 'node:fs'
import { snoozedNeedIds, acceptedOfferIds } from './needs-state.mjs'
import { join } from 'node:path'
import { paths, display } from './root.mjs'
import { readTimeline, roleStates } from './timeline.mjs'
import { readFill } from './fill.mjs'
import { showContacts, contactIdsOf } from './contact.mjs'
import { loadProfiles, profileOf } from './profile.mjs'
import { peopleWork } from './peoplework.mjs'
import { savedStep } from './save.mjs'
import { traceGate } from './trace.mjs'
import { liveChecksDue } from './surface.mjs'
import { loadAgencies, dueCalls } from './agency.mjs'
import { where as onboardingWhere } from './onboard.mjs'
import { modellingDue } from './modelling.mjs'
import { readUserSettings } from './user-settings.mjs'

const DAY = 864e5
const STALE_DAYS = 7 // a reply with no deadline and nothing since: a loose end
const SOON = { task: 'a task', interview: 'an interview', intro_call: 'an intro call', screen: 'an intro call', offer: 'an offer', hiring_manager: 'an interview', technical: 'an interview', final: 'an interview', other: 'an interview' }

// A date with no zone is read as UTC, like the rest of the timeline.
const whenOf = (d) => Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(d) || d.length <= 10 ? (d.length <= 10 ? `${d}T23:59:00Z` : d) : `${d}Z`)

function stepOf(root, r, now, linked, wantsPeople, gate = null, waitDays = null) {
  const dir = join(paths(root).applications, r.app_id)
  const due = r.due ? r.due.slice(0, 16).replace('T', ' ') + ' UTC' : 'no deadline'
  // Plan 013 S3b, widened by 013.5 I: every live APPLY role of an office profile with nobody linked to it is missing its
  // hiring manager, sent or not. Plan 048: the agreed strategy says whether people are part of it; with none, a hands-on
  // role gets no outreach (Plan 013.5 A4). A line with no profile or track is read by its title.
  const live = r.state === 'to_send' || r.state === 'waiting'
  // The route to one is the contact tool's (hj contact route), so the step only names it.
  const find = live && r.verdict === 'APPLY' && !linked.has(r.app_id) && wantsPeople(r) ? `; no hiring manager linked: hj contact route ${r.app_id}` : ''
  if (r.state === 'replied') {
    const k = r.reply?.kind ?? r.reply?.stage ?? r.reply?.event
    const by = r.reply?.deadline ?? r.reply?.date ?? r.interview_at
    // No deadline and nothing logged for a week: whatever it was has moved on without the timeline (the Fast Stream
    // case, 2026-11-20). Close it with what happened rather than present it as live.
    const quiet = Math.floor((now - Date.parse(r.latest.ts)) / DAY)
    // A date that has passed is no longer a deadline: the interview or the task is done, and the role waits for what
  // comes of it (an old interview still sat first in Waiting for you).
    if (by && whenOf(by) < now.getTime()) return { rank: 5, due: null, step: `${(SOON[k] ?? k).replace(/^an? /, 'the ')} was on ${by}: waiting for the employer; log outcome/recorded, or the next event, when it comes` }
    if (!by && quiet >= STALE_DAYS) return { rank: 5, due: null, step: `reply (${SOON[k] ?? k}) and nothing logged for ${quiet} days: ask the owner what happened and log outcome/recorded, or the next event` }
    return { rank: by ? 0 : 1, due: by ?? null, step: `reply: ${SOON[k] ?? k}${by ? `, by ${by}` : ''}. Prepare it with the owner (the reply's mail has the details)` }
  }
  if (r.state === 'to_send') {
    // Plan 014 S5: a role found outside the employer's own system is traced before anything is built on it, and
    // traced again before Submit when its open trace is over a day old.
    if (gate?.required && !gate.ok) {
      const cmd = `hj source posting ${r.app_id} --traced-to <the employer's posting> --write`
      const why = gate.status === 'none' ? 'the role was scored plausible and has not been traced'
        : `the employer's own posting is ${gate.status}${gate.changes ? ` (${gate.changes})` : ''}`
      return { rank: r.overdue ? 2 : 3, due: r.due, step: `${r.staged ? 'trace again before Submit' : 'trace it'}: ${why}; ${cmd}` }
    }
    if (gate?.required && gate.ok && gate.stale && r.staged) {
      return { rank: r.overdue ? 2 : 3, due: r.due, step: `trace again before Submit: the open trace is more than a day old; hj source posting ${r.app_id} --traced-to <the employer's posting> --write` }
    }
    let fill = null
    try { fill = readFill(root, r.app_id) } catch { /* an unreadable record is the brief's warning */ }
    if (fill) return { rank: r.overdue ? 2 : 3, due: r.due, step: `form filled ${String(fill.filled_at).slice(0, 16)}; Submit when the owner names it (hj refill ${r.app_id} if the page was lost). Due ${due}${find}` }
    if (r.overdue) return { rank: 2, due: r.due, step: `past the 72-hour deadline (${due}): send it if the owner names it, or score it again${find}` }
    if (existsSync(join(dir, 'send'))) return { rank: 4, due: r.due, step: `packed; waiting for the owner to name it for sending. Due ${due}${find}` }
    const dropped = discardedOf(root, r.app_id)
    if (dropped) return { rank: 5, due: r.due, step: `the person discarded ${dropped.paper ? 'a paper' : 'what was prepared'} on ${dropped.at.slice(0, 10)}: get it ready again only when they ask. Due ${due}${find}` }
    return { rank: 3, due: r.due, step: `${r.verdict}: draft and pack it (draft skill, then hj pack ${r.app_id}). Due ${due}${find}` }
  }
  // Plan 013.5 G: a saved role is shown in its own section, with what to do when the owner comes back to it.
  if (r.state === 'saved') {
    const by = r.saved.by_date
    return { rank: 7, due: by, step: `saved ${r.saved.kind === 'mid_fill' ? 'half filled' : 'to apply later'}${by ? `, come back by ${by}` : ''}: ${savedStep(r.app_id, r.saved, r)}` }
  }
  if (r.state === 'waiting') {
    const days = Math.floor((now - Date.parse(String(r.sent_at).slice(0, 10) + 'T00:00:00Z')) / DAY)
    if (waitDays !== null && days >= waitDays) return { rank: 5, due: null, step: `no reply in ${days} days: a follow-up if there is a named contact, else log outcome/recorded ghosted${find}` }
    return { rank: find ? 5 : 6, due: null, step: `sent ${days} day${days === 1 ? '' : 's'} ago, waiting for a reply (hj mail live picks it up)${find}` }
  }
  return null
}

/** Today's inbox roles with no timeline line yet (by URL), each counted once. */
function unscoredInbox(root, events, now) {
  const file = join(paths(root).watchInbox, `${now.toISOString().slice(0, 10)}.md`)
  if (!existsSync(file)) return { path: display(root, file), exists: false, unscored: 0 }
  const known = new Set(events.map((e) => e.url).filter(Boolean))
  const roles = new Map() // url -> the inbox line, first seen
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    if (!/^- \[ \]/.test(line) || /already in the timeline/.test(line)) continue
    const url = line.match(/(https?:\/\/\S+)\s*$/)?.[1]
    if (url && !known.has(url) && !roles.has(url)) roles.set(url, { url, line: line.replace(/^- \[ \] /, '') })
  }
  return { path: display(root, file), exists: true, unscored: roles.size, roles: [...roles.values()] }
}

export function nextSteps(root, { now = new Date() } = {}) {
  const { events } = readTimeline(paths(root).timeline)
  const rows = roleStates(events, now, { contactIds: contactIdsOf(root), joined: true })
  const steps = []
  let linked = new Set()
  try { linked = new Set(showContacts(root).contacts.flatMap((p) => p.apps ?? [])) } catch { /* unreadable people: no hiring-manager steps */ }
  let profiles = null
  try { profiles = loadProfiles(root) } catch { /* no profiles file, or a broken one: no hiring-manager steps */ }
  const wantsPeople = (r) => {
    if (!profiles) return false
    const { profile, kind } = profileOf(profiles, r)
    return peopleWork(root, { appId: r.app_id, profile, track: r.track, profiles }) ?? kind === 'office'
  }
  const waitDays = readUserSettings(root).waiting?.reply_days ?? null
  for (const r of rows) {
    const s = stepOf(root, r, now, linked, wantsPeople, traceGate(events, r.app_id, { now }), waitDays)
    if (s) steps.push({ app_id: r.app_id, state: r.state, ...s })
  }
  steps.sort((a, b) => a.rank - b.rank || String(a.due ?? '~').localeCompare(String(b.due ?? '~')) || a.app_id.localeCompare(b.app_id))
  // Plan 042 S5: a snoozed need and an accepted offer leave Next and Brief too, the same as they leave Today and Needs you.
  const snoozed = snoozedNeedIds(root, now)
  const accepted = acceptedOfferIds(root)
  const keptSteps = steps.filter((s) => {
    if (accepted.has(s.app_id) && /\boffer\b/i.test(String(s.step ?? ''))) return false
    const ids = [s.app_id, `today:${s.app_id}`, `action:${s.app_id}`]
    return !ids.some((id) => snoozed.has(id))
  })
  steps.length = 0
  steps.push(...keptSteps)
  const counts = {}
  for (const r of rows) counts[r.state] = (counts[r.state] ?? 0) + 1
  // Plan 013.5 H: a public profile not checked against its last pack for a month.
  let surfaces = []
  try { surfaces = liveChecksDue(root, { now }).filter((x) => x.due) } catch { /* a broken live-check file: no step */ }
  // Plan 014 S2: the agency branches due a call this week. A missing or broken file leaves the section out; it never
  // stops the role steps.
  let agencies = []
  let agencyError = null
  // Only what is due and why; the phone and the script are hj agency show's.
  try { agencies = dueCalls(loadAgencies(root), { now, events }).map(({ id, agency, branch, reason }) => ({ id, agency, branch, reason })) } catch (err) { agencyError = String(err.message).split('\n')[0] }
  // A careers-site read can put a hundred roles in the inbox: the JSON carries the first ROLES_CAP, and the inbox file
  // holds them all, so one call never floods the agent's context.
  const inbox = unscoredInbox(root, events, now)
  if ((inbox.roles ?? []).length > ROLES_CAP) { inbox.roles_more = inbox.roles.length - ROLES_CAP; inbox.roles = inbox.roles.slice(0, ROLES_CAP) }
  surfaces = surfaces.map(({ surface, last_checked, days_since }) => ({ surface, last_checked, days_since }))
  // Plan 021: a person folder in its first session has one step, and it comes before anything else.
  // Plan 025: the modelling plan is named when it is due, before the role steps.
  let modelling = null
  try { modelling = modellingDue(root, { now }) } catch { modelling = null }
  return { at: now.toISOString().replace(/\.\d{3}Z$/, 'Z'), onboarding: onboardingWhere(root), modelling, steps, inbox, counts, surfaces, agencies, agency_error: agencyError, waiting_days: waitDays }
}

/**
 * The steps due in the next 48 hours, for the brief: an employer's reply with a deadline first (an interview, a task),
 * then roles whose 72 hours run out, each group soonest first (an interview can sit behind roles with a deadline).
 */
export function urgentSteps(r, now = new Date()) {
  const soon = now.getTime() + 48 * 3600e3
  return r.steps.filter((s) => s.state !== 'saved' && s.due && whenOf(s.due) >= now.getTime() && whenOf(s.due) <= soon)
    .sort((a, b) => (a.state === 'replied' ? 0 : 1) - (b.state === 'replied' ? 0 : 1) || whenOf(a.due) - whenOf(b.due))
    .map(({ app_id, step, due }) => ({ app_id, step, due }))
}

/**
 * What an agent is handed (the MCP tool and --json): the steps to act on and the saved roles in full; the roles sent and
 * quietly waiting under the person's follow-up day are counted, since there is nothing to do for them (39,000 characters before, 2026-12-01).
 */
export function forAgent(r) {
  const quiet = r.steps.filter((s) => s.state !== 'saved' && s.rank >= 6)
  return { ...r, steps: r.steps.filter((s) => s.state === 'saved' || s.rank < 6), waiting_quiet: quiet.length }
}

const CAP = 12
const ROLES_CAP = 20
/** The steps as short text: the urgent ones in full, the waiting ones counted. */
export function asNextText(r) {
  const lines = [`Next steps, ${r.at}`]
  if (r.onboarding) lines.push(`- onboarding: ${r.onboarding.step} (${r.onboarding.tool}); question ${r.onboarding.questions_asked} of about ${r.onboarding.of_about}`)
  if (r.modelling?.due) lines.push(`- the modelling plan is due: ${r.modelling.reasons[0].message}; run the modelling skill, then hj modelling show`)
  else if (r.modelling?.plan && r.modelling.plan.agreed !== 'person') lines.push('- the modelling plan is not agreed yet: ask the person before acting unwatched')
  if (r.inbox.unscored) lines.push(`- ${r.inbox.unscored} role${r.inbox.unscored === 1 ? '' : 's'} in today's inbox not scored yet: fit each one (${r.inbox.path}; hj next --json lists them)`)
  const saved = r.steps.filter((s) => s.state === 'saved')
  const act = r.steps.filter((s) => s.state !== 'saved' && s.rank < 6), wait = r.steps.filter((s) => s.state !== 'saved' && s.rank >= 6)
  for (const s of act.slice(0, CAP)) lines.push(`- ${s.app_id}: ${s.step}`)
  if (act.length > CAP) lines.push(`  (+${act.length - CAP} more; --json lists them all)`)
  if (wait.length) lines.push(`- ${wait.length} sent and waiting for a reply${Number.isInteger(r.waiting_days) ? `, under ${r.waiting_days} days` : ''}`)
  if (saved.length) {
    // Only the saved roles with a come-back date are named; the rest, and every reason, are hj save list's.
    const dated = saved.filter((s) => s.due)
    lines.push(`Saved (${saved.length}), kept to come back to${dated.length ? `, ${dated.length} with a date` : ''}: hj save list`)
    for (const s of dated.slice(0, CAP)) lines.push(`- ${s.app_id}: ${s.step}`)
  }
  if ((r.agencies ?? []).length) {
    lines.push(`Agency calls due (${r.agencies.length}):`)
    for (const a of r.agencies.slice(0, CAP)) lines.push(`- ${a.agency} ${a.branch}: ${a.reason}; hj agency show ${a.id}`)
    if (r.agencies.length > CAP) lines.push(`  (+${r.agencies.length - CAP} more; --json lists them all)`)
  }
  if (r.agency_error) lines.push(`- agency calls not read: ${r.agency_error}`)
  if (r.counts.held) lines.push(`- ${r.counts.held} in the bin, left out (hj bin list)`)
  for (const x of r.surfaces ?? []) lines.push(`- check the live ${x.surface} profile against its last pack (${x.last_checked ? `last checked ${x.days_since} days ago` : 'never checked'}): hj surface due`)
  if (lines.length === 1) lines.push('- nothing waits: run the watch tower for new roles')
  return lines.join('\n')
}

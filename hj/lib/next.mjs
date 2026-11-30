// hj next (Plan 012.6 slice 5): each role's next step, from the timeline and the role folders, most urgent first, so
// a session on any model starts from the step instead of working it out from files.
//   nextSteps(root, { now }) -> { at, steps: [{ app_id, state, step, rank, due }], inbox: { path, unscored }, counts }
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { paths, display } from './root.mjs'
import { readTimeline, roleStates } from './timeline.mjs'
import { readFill } from './fill.mjs'
import { showContacts } from './contact.mjs'
import { loadProfiles, profileOf } from './profile.mjs'
import { savedStep } from './save.mjs'
import { normaliseName } from './source.mjs'
import { traceGate } from './trace.mjs'
import { liveChecksDue } from './surface.mjs'
import { loadAgencies, dueCalls } from './agency.mjs'

const DAY = 864e5
const STALE_DAYS = 7 // a reply with no deadline and nothing since: a loose end
const WAIT_DAYS = 14 // no reply after this long: time for a follow-up, or log ghosted
const SOON = { task: 'a task', interview: 'an interview', intro_call: 'an intro call', screen: 'an intro call', offer: 'an offer', hiring_manager: 'an interview', technical: 'an interview', final: 'an interview', other: 'an interview' }

// Plan 013.5 I (013 S3b): the company route to a hiring manager. With the employer's LinkedIn company id in its site
// record, the people search opens straight on the company; without it, the company page gives the id.
function companyRoute(r, employers) {
  const want = normaliseName(r.company)
  const e = want ? employers.find((x) => normaliseName(x.name) === want) : null
  const add = `then hj contact add --kind hiring_manager --found-via company_people --app ${r.app_id}`
  if (e?.linkedin_company_id) return `no hiring manager linked: find one by the company route (skill site-linkedin-people), people at https://www.linkedin.com/search/results/people/?currentCompany=%5B%22${e.linkedin_company_id}%22%5D with a team word, ${add}`
  if (e?.linkedin) return `no hiring manager linked: find one by the company route (skill site-linkedin-people) from ${e.linkedin}; its "Search more employees" link gives the company id, keep it with hj site set "${e.name}" linkedin_company_id=<id>, ${add}`
  return `no hiring manager linked: find one by the company route (skill site-linkedin-people), ${add}`
}

// A date with no zone is read as UTC, like the rest of the timeline.
const whenOf = (d) => Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(d) || d.length <= 10 ? (d.length <= 10 ? `${d}T23:59:00Z` : d) : `${d}Z`)

function stepOf(root, r, now, linked, kindOf, employers, gate = null) {
  const dir = join(paths(root).applications, r.app_id)
  const due = r.due ? r.due.slice(0, 16).replace('T', ' ') + ' UTC' : 'no deadline'
  // Plan 013 S3b, widened by 013.5 I: every live APPLY role of an office profile with nobody linked to it is missing its
  // hiring manager, sent or not. Plan 013.5 A4: a hands-on role gets no outreach; a line with no profile or track is read
  // by its title.
  const live = r.state === 'to_send' || r.state === 'waiting'
  const find = live && r.verdict === 'APPLY' && kindOf(r) === 'office' && !linked.has(r.app_id) ? `; ${companyRoute(r, employers)}` : ''
  if (r.state === 'replied') {
    const k = r.reply?.kind ?? r.reply?.stage ?? r.reply?.event
    const by = r.reply?.deadline ?? r.reply?.date ?? r.interview_at
    // No deadline and nothing logged for a week: whatever it was has moved on without the timeline (the Fast Stream
    // case, 2026-11-20). Close it with what happened rather than present it as live.
    const quiet = Math.floor((now - Date.parse(r.latest.ts)) / DAY)
    // A date that has passed is no longer a deadline: the interview or the task is done, and the role waits for what
    // comes of it (Mitie, 2026-11-30: a 26 November interview still sat first in Waiting for you).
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
    return { rank: 3, due: r.due, step: `${r.verdict}: draft and pack it (draft skill, then hj pack ${r.app_id}). Due ${due}${find}` }
  }
  // Plan 013.5 G: a saved role is shown in its own section, with what to do when the owner comes back to it.
  if (r.state === 'saved') {
    const by = r.saved.by_date
    return { rank: 7, due: by, step: `saved ${r.saved.kind === 'mid_fill' ? 'half filled' : 'to apply later'} (${r.saved.reason})${by ? `, come back by ${by}` : ''}: ${savedStep(r.app_id, r.saved, r)}` }
  }
  if (r.state === 'waiting') {
    const days = Math.floor((now - Date.parse(String(r.sent_at).slice(0, 10) + 'T00:00:00Z')) / DAY)
    if (days >= WAIT_DAYS) return { rank: 5, due: null, step: `no reply in ${days} days: a follow-up if there is a named contact, else log outcome/recorded ghosted${find}` }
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
  const rows = roleStates(events, now)
  const steps = []
  let linked = new Set()
  try { linked = new Set(showContacts(root).contacts.flatMap((p) => p.apps ?? [])) } catch { /* unreadable people: no hiring-manager steps */ }
  let profiles = null
  try { profiles = loadProfiles(root) } catch { /* no profiles file, or a broken one: no hiring-manager steps */ }
  const kindOf = (r) => (profiles ? profileOf(profiles, r).kind : null)
  let employers = []
  try { employers = JSON.parse(readFileSync(join(paths(root).sites ?? join(root, 'campaign', 'sites'), 'employers.json'), 'utf8')).employers ?? [] } catch { /* no site records: the step without the company id */ }
  for (const r of rows) {
    const s = stepOf(root, r, now, linked, kindOf, employers, traceGate(events, r.app_id, { now }))
    if (s) steps.push({ app_id: r.app_id, state: r.state, ...s })
  }
  steps.sort((a, b) => a.rank - b.rank || String(a.due ?? '~').localeCompare(String(b.due ?? '~')) || a.app_id.localeCompare(b.app_id))
  const counts = {}
  for (const r of rows) counts[r.state] = (counts[r.state] ?? 0) + 1
  // Plan 013.5 H: a public profile not checked against its last pack for a month.
  let surfaces = []
  try { surfaces = liveChecksDue(root, { now }).filter((x) => x.due) } catch { /* a broken live-check file: no step */ }
  // Plan 014 S2: the agency branches due a call this week. A missing or broken file leaves the section out; it never
  // stops the role steps.
  let agencies = []
  let agencyError = null
  try { agencies = dueCalls(loadAgencies(root), { now, events }) } catch (err) { agencyError = String(err.message).split('\n')[0] }
  return { at: now.toISOString().replace(/\.\d{3}Z$/, 'Z'), steps, inbox: unscoredInbox(root, events, now), counts, surfaces, agencies, agency_error: agencyError }
}

const CAP = 12
/** The steps as short text: the urgent ones in full, the waiting ones counted. */
export function asNextText(r) {
  const lines = [`Next steps, ${r.at}`]
  if (r.inbox.unscored) lines.push(`- ${r.inbox.unscored} role${r.inbox.unscored === 1 ? '' : 's'} in today's inbox not scored yet (${r.inbox.path}): fit each one`)
  for (const x of (r.inbox.roles ?? []).slice(0, CAP)) lines.push(`    ${x.line}`)
  if ((r.inbox.roles ?? []).length > CAP) lines.push(`    (+${r.inbox.roles.length - CAP} more; --json lists them all)`)
  const saved = r.steps.filter((s) => s.state === 'saved')
  const act = r.steps.filter((s) => s.state !== 'saved' && s.rank < 6), wait = r.steps.filter((s) => s.state !== 'saved' && s.rank >= 6)
  for (const s of act.slice(0, CAP)) lines.push(`- ${s.app_id}: ${s.step}`)
  if (act.length > CAP) lines.push(`  (+${act.length - CAP} more; --json lists them all)`)
  if (wait.length) lines.push(`- ${wait.length} sent and waiting for a reply, under ${WAIT_DAYS} days`)
  if (saved.length) {
    lines.push(`Saved (${saved.length}), kept to come back to (hj save list):`)
    for (const s of saved.slice(0, CAP)) lines.push(`- ${s.app_id}: ${s.step}`)
    if (saved.length > CAP) lines.push(`  (+${saved.length - CAP} more; hj save list shows them all)`)
  }
  if ((r.agencies ?? []).length) {
    lines.push(`Agency calls due (${r.agencies.length}):`)
    for (const a of r.agencies.slice(0, CAP)) {
      lines.push(`- ${a.agency} ${a.branch}: ${a.phone}. ${a.reason}`)
      for (const line of a.script.split('\n')) lines.push(`    ${line}`)
    }
    if (r.agencies.length > CAP) lines.push(`  (+${r.agencies.length - CAP} more; --json lists them all)`)
  }
  if (r.agency_error) lines.push(`- agency calls not read: ${r.agency_error}`)
  if (r.counts.held) lines.push(`- ${r.counts.held} on hold, left out (hj hold list)`)
  for (const x of r.surfaces ?? []) lines.push(`- check the live ${x.surface} profile against its last pack (${x.last_checked ? `last checked ${x.days_since} days ago` : 'never checked'}): read ${x.url} into a file, then hj surface check ${x.surface} --live <file>`)
  if (lines.length === 1) lines.push('- nothing waits: run the watch tower for new roles')
  return lines.join('\n')
}

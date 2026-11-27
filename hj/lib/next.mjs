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

const DAY = 864e5
const STALE_DAYS = 7 // a reply with no deadline and nothing since: a loose end
const WAIT_DAYS = 14 // no reply after this long: time for a follow-up, or log ghosted
const SOON = { task: 'a task', interview: 'an interview', intro_call: 'an intro call', screen: 'an intro call', offer: 'an offer' }

function stepOf(root, r, now, linked, kindOf) {
  const dir = join(paths(root).applications, r.app_id)
  const due = r.due ? r.due.slice(0, 16).replace('T', ' ') + ' UTC' : 'no deadline'
  if (r.state === 'replied') {
    const k = r.reply?.kind ?? r.reply?.stage ?? r.reply?.event
    const by = r.reply?.deadline ?? r.reply?.date
    // No deadline and nothing logged for a week: whatever it was has moved on without the timeline (the Fast Stream
    // case, 2026-11-20). Close it with what happened rather than present it as live.
    const quiet = Math.floor((now - Date.parse(r.latest.ts)) / DAY)
    if (!by && quiet >= STALE_DAYS) return { rank: 5, due: null, step: `reply (${SOON[k] ?? k}) and nothing logged for ${quiet} days: ask the owner what happened and log outcome/recorded, or the next event` }
    return { rank: by ? 0 : 1, due: by ?? null, step: `reply: ${SOON[k] ?? k}${by ? `, by ${by}` : ''}. Prepare it with the owner (the reply's mail has the details)` }
  }
  if (r.state === 'to_send') {
    let fill = null
    try { fill = readFill(root, r.app_id) } catch { /* an unreadable record is the brief's warning */ }
    if (fill) return { rank: r.overdue ? 2 : 3, due: r.due, step: `form filled ${String(fill.filled_at).slice(0, 16)}; Submit when the owner names it (hj refill ${r.app_id} if the page was lost). Due ${due}` }
    if (r.overdue) return { rank: 2, due: r.due, step: `past the 72-hour deadline (${due}): send it if the owner names it, or score it again` }
    if (existsSync(join(dir, 'send'))) return { rank: 4, due: r.due, step: `packed; waiting for the owner to name it for sending. Due ${due}` }
    return { rank: 3, due: r.due, step: `${r.verdict}: draft and pack it (draft skill, then hj pack ${r.app_id}). Due ${due}` }
  }
  // Plan 013.5 G: a saved role is shown in its own section, with what to do when the owner comes back to it.
  if (r.state === 'saved') {
    const by = r.saved.by_date
    return { rank: 7, due: by, step: `saved ${r.saved.kind === 'mid_fill' ? 'half filled' : 'to apply later'} (${r.saved.reason})${by ? `, come back by ${by}` : ''}: ${savedStep(r.app_id, r.saved, r)}` }
  }
  if (r.state === 'waiting') {
    const days = Math.floor((now - Date.parse(String(r.sent_at).slice(0, 10) + 'T00:00:00Z')) / DAY)
    // Plan 013 S3b: a sent APPLY role with nobody linked to it is missing its hiring manager. Plan 013.5 A4: only an
    // office profile has one (a hands-on role gets no outreach); a line with no profile or track is read by its title.
    const find = r.verdict === 'APPLY' && kindOf(r) === 'office' && !linked.has(r.app_id)
      ? `; no hiring manager linked: find one by the company route (skill site-linkedin-people), then hj contact add --kind hiring_manager --found-via company_people --app ${r.app_id}`
      : ''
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
  for (const r of rows) {
    const s = stepOf(root, r, now, linked, kindOf)
    if (s) steps.push({ app_id: r.app_id, state: r.state, ...s })
  }
  steps.sort((a, b) => a.rank - b.rank || String(a.due ?? '~').localeCompare(String(b.due ?? '~')) || a.app_id.localeCompare(b.app_id))
  const counts = {}
  for (const r of rows) counts[r.state] = (counts[r.state] ?? 0) + 1
  return { at: now.toISOString().replace(/\.\d{3}Z$/, 'Z'), steps, inbox: unscoredInbox(root, events, now), counts }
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
  if (r.counts.held) lines.push(`- ${r.counts.held} on hold, left out (hj hold list)`)
  if (lines.length === 1) lines.push('- nothing waits: run the watch tower for new roles')
  return lines.join('\n')
}

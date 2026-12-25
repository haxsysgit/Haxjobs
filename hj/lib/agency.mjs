// Plan 014 S2: agency branches as records (Plan 014 Part C). An agency fills contracted and temporary roles that are
// often never advertised, and a consultant who knows the person puts them forward. One branch is one record in
// campaign/network/agencies.json: its desks, the number and email checked on the agency's own page, the registration,
// every call and the roles it put the person forward for. `hj next` names the branches due a call, with a short script.
//   loadAgencies(root)                     the file, checked, with the person for the script
//   checkAgencies(data)                    every problem with the file, as sentences
//   addBranch(root, fields)                one branch, refused when its id is already there
//   recordCall(root, id, call)             one call appended; earlier calls are never rewritten
//   setRegistration(root, id, fields)      the registration: status, account, step, documents asked
//   dueCalls(data, { now })                the branches due a call this week, with the reason and the script
import { freshness } from './freshness.mjs'
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { paths, display } from './root.mjs'
import { readTimeline } from './timeline.mjs'
import { withLock } from './lock.mjs'

export const SCHEMA = 'hax.agencies/1'
export const DESKS = ['catering', 'cleaning', 'industrial', 'office', 'education', 'facilities']
export const STATUSES = ['none', 'started', 'registered']
const BRANCH_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const APP_ID = /^\d{4}-\d{2}-\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*$/
// Plan 047 (owner, 21 December: "looks hard coded, i dont need to call anything"): call reminders are the person's own
// choice. They come only when their agencies file turns them on with `reminders`, and the gaps are theirs to set; these
// are the gaps used when they turn reminders on without saying.
const CALL_AFTER_WORKING_DAYS = 10
const REPLY_AFTER_WORKING_DAYS = 5
const reminderGaps = (data) => {
  const r = data?.reminders
  if (!r || r.on !== true) return null
  return { call: Number.isInteger(r.call_after_working_days) ? r.call_after_working_days : CALL_AFTER_WORKING_DAYS, reply: Number.isInteger(r.reply_after_working_days) ? r.reply_after_working_days : REPLY_AFTER_WORKING_DAYS }
}
const QUESTIONS = 'Which contracts are you recruiting for now? Is there work that is not advertised? What do you need from me to put me forward this week?'

const isText = (v) => typeof v === 'string' && v.trim() !== ''
const clean = (v) => (isText(v) ? v.trim() : null)
const slug = (s) => String(s ?? '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
const dayOf = (d) => d.toISOString().slice(0, 10)
const asDate = (v) => (v instanceof Date ? new Date(v.getTime()) : new Date(v))
const atMidnight = (d) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()))

/** A real calendar day, YYYY-MM-DD: 2026-02-30 is refused, not rolled into March. */
export function isDate(v) {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false
  const d = new Date(`${v}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v
}

/** A list from an array or a comma list; null becomes an empty list. */
export function listOf(v) {
  if (v === undefined || v === null || v === '') return []
  return (Array.isArray(v) ? v : String(v).split(',')).map((x) => String(x).trim()).filter(Boolean)
}

/** The next working day n times on: Monday to Friday, weekends never count. */
export function addWorkingDays(date, n) {
  const x = atMidnight(asDate(date))
  let left = n
  while (left > 0) {
    x.setUTCDate(x.getUTCDate() + 1)
    const w = x.getUTCDay()
    if (w !== 0 && w !== 6) left--
  }
  return x
}

/** Working days from one date to another, both ends read as UTC days; a weekend adds nothing. */
export function workingDaysBetween(from, to) {
  const a = atMidnight(asDate(from)), b = atMidnight(asDate(to))
  let n = 0
  while (a < b) {
    a.setUTCDate(a.getUTCDate() + 1)
    const w = a.getUTCDay()
    if (w !== 0 && w !== 6) n++
  }
  return n
}

export function agenciesPath(root) {
  const p = paths(root)
  return join(p.network ?? join(root, 'campaign', 'network'), 'agencies.json')
}

const readJson = (f) => JSON.parse(readFileSync(f, 'utf8').replace(/^﻿/, ''))
const writeJson = (f, v) => { mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, JSON.stringify(v, null, 2) + '\n') }

function registrationOf(x) {
  const r = x ?? {}
  return {
    status: r.status,
    account: r.account === undefined ? null : r.account,
    step: r.step === undefined ? null : r.step,
    documents_asked: listOf(r.documents_asked),
  }
}

/** Every problem with an agencies file, as sentences; an empty list means it can be trusted. */
export function checkAgencies(data) {
  const out = []
  if (!data || typeof data !== 'object' || Array.isArray(data)) return ['is not a JSON object']
  if (data.schema !== SCHEMA) out.push(`schema must be "${SCHEMA}", got ${JSON.stringify(data.schema)}`)
  if (!Array.isArray(data.branches)) return [...out, 'branches must be a list']
  if (data.reminders !== undefined) {
    const r = data.reminders
    if (!r || typeof r !== 'object' || Array.isArray(r) || typeof r.on !== 'boolean') out.push('reminders must be { on: true or false, call_after_working_days?, reply_after_working_days? }')
    else for (const k of ['call_after_working_days', 'reply_after_working_days']) if (r[k] !== undefined && !(Number.isInteger(r[k]) && r[k] >= 1 && r[k] <= 60)) out.push(`reminders.${k} must be a whole number of working days from 1 to 60`)
  }
  const seen = new Set()
  for (const [i, b] of data.branches.entries()) {
    const at = isText(b?.id) ? `branch ${b.id}` : `branch ${i + 1}`
    if (!isText(b?.id) || !BRANCH_ID.test(b.id)) out.push(`${at}: id must be lower case words joined by hyphens (for example blue-arrow-lewisham)`)
    else if (seen.has(b.id)) out.push(`${at}: the id is used more than once`)
    else seen.add(b.id)
    if (!isText(b?.agency)) out.push(`${at}: needs the agency`)
    if (!isText(b?.branch)) out.push(`${at}: needs the branch`)
    if (isText(b?.agency) && isText(b?.branch) && isText(b?.id) && b.id !== `${slug(b.agency)}-${slug(b.branch)}`) {
      out.push(`${at}: id must be <agency>-<branch>, here ${slug(b.agency)}-${slug(b.branch)}`)
    }
    const desks = b?.desks
    if (!Array.isArray(desks)) out.push(`${at}: desks must be a list`)
    else for (const d of desks) if (!DESKS.includes(d)) out.push(`${at}: desk "${d}" is not one of ${DESKS.join(', ')}`)
    if (!isText(b?.phone)) out.push(`${at}: phone is required (the branch's number, read on the agency's own page)`)
    if (b?.email !== null && b?.email !== undefined && !isText(b.email)) out.push(`${at}: email must be text or null`)
    if (!isDate(b?.checked_at)) out.push(`${at}: checked_at must be a real date, YYYY-MM-DD`)
    if (b?.checked_url !== null && b?.checked_url !== undefined && !isText(b.checked_url)) out.push(`${at}: checked_url must be text or null`)
    const reg = b?.registration
    if (!reg || typeof reg !== 'object' || Array.isArray(reg)) out.push(`${at}: registration is required`)
    else {
      if (!STATUSES.includes(reg.status)) out.push(`${at}: registration.status must be one of ${STATUSES.join(', ')}`)
      if (reg.account !== null && reg.account !== undefined && !isText(reg.account)) out.push(`${at}: registration.account must be text or null`)
      if (reg.step !== null && reg.step !== undefined && !isText(reg.step)) out.push(`${at}: registration.step must be text or null`)
      if (!Array.isArray(reg.documents_asked) || !reg.documents_asked.every(isText)) out.push(`${at}: registration.documents_asked must be a list of text`)
    }
    if (!Array.isArray(b?.calls)) out.push(`${at}: calls must be a list`)
    else for (const [j, c] of b.calls.entries()) {
      const where = `${at}, call ${j + 1}`
      if (!isDate(c?.date)) out.push(`${where}: date must be a real date, YYYY-MM-DD`)
      if (c?.answered_by !== null && c?.answered_by !== undefined && !isText(c.answered_by)) out.push(`${where}: answered_by must be text or null`)
      if (!isText(c?.said)) out.push(`${where}: said is required (what was said)`)
      if (c?.next_step !== null && c?.next_step !== undefined && !isText(c.next_step)) out.push(`${where}: next_step must be text or null`)
    }
    if (!Array.isArray(b?.put_forward)) out.push(`${at}: put_forward must be a list of app_ids`)
    else for (const id of b.put_forward) if (!APP_ID.test(String(id))) out.push(`${at}: put_forward "${id}" is not an app_id (YYYY-MM-DD-company-role)`)
  }
  return out
}

/** When they can start, in their own words, unless it is due to be asked again. */
function startsOf(root) {
  try { return freshness(root).find((f) => f.path === 'person/availability.earliest_start' && !f.check)?.value ?? null } catch { return null }
}

/** The agencies file, checked; throws with every problem named. A missing file is an empty list. */
export function loadAgencies(root) {
  const file = agenciesPath(root)
  const shown = display(root, file)
  const person = { ...paths(root).person, starts: startsOf(root) }
  if (!existsSync(file)) return { file: shown, path: file, schema: SCHEMA, branches: [], person, root }
  let data
  try { data = readJson(file) } catch (err) { throw new Error(`hj agency: ${shown} is not valid JSON: ${err.message}`) }
  const problems = checkAgencies(data)
  if (problems.length) throw new Error(`hj agency: ${shown} has ${problems.length} problem(s):\n- ${problems.join('\n- ')}`)
  return { file: shown, path: file, schema: data.schema, reminders: data.reminders ?? null, branches: data.branches, person, root }
}

/** The raw file for a write, and its problems before the change. */
function forWrite(root) {
  const file = agenciesPath(root)
  if (!existsSync(file)) return { file, data: { schema: SCHEMA, branches: [] } }
  let data
  try { data = readJson(file) } catch (err) { throw new Error(`hj agency: ${display(root, file)} is not valid JSON: ${err.message}`) }
  const problems = checkAgencies(data)
  if (problems.length) throw new Error(`hj agency: ${display(root, file)} has ${problems.length} problem(s); fix them first:\n- ${problems.join('\n- ')}`)
  return { file, data }
}

function finish(root, file, data, dryRun) {
  const problems = checkAgencies(data)
  if (problems.length) throw new Error(`hj agency: refused, the record check objects:\n- ${problems.join('\n- ')}`)
  if (!dryRun) writeJson(file, data)
  return { file: display(root, file), dry_run: dryRun }
}

function locked(root, file, run, dryRun) {
  if (dryRun) return run()
  mkdirSync(dirname(file), { recursive: true })
  return withLock(file, run)
}

/**
 * Adds one branch. Options: agency, branch, phone, email, desks (list or comma list), checkedUrl, checkedAt,
 * putForward (app_ids, list or comma list), registration ({status, account, step, documents_asked}), id, now, dryRun.
 */
export function addBranch(root, { agency, branch, phone, email = null, desks = [], checkedUrl = null, checkedAt = null, putForward = [], registration = null, id = null, now = new Date(), dryRun = false } = {}) {
  for (const [k, v] of Object.entries({ agency, branch, phone })) if (!isText(v)) throw new Error(`hj agency add: --${k} is required`)
  const run = () => {
    const { file, data } = forWrite(root)
    const wanted = id ?? `${slug(agency)}-${slug(branch)}`
    if (data.branches.some((b) => b.id === wanted)) throw new Error(`hj agency add: ${wanted} is already in ${display(root, file)}`)
    const rec = {
      id: wanted,
      agency: agency.trim(),
      branch: branch.trim(),
      desks: listOf(desks),
      phone: phone.trim(),
      email: clean(email),
      checked_at: checkedAt ?? dayOf(asDate(now)),
      checked_url: clean(checkedUrl),
      registration: registration ? registrationOf(registration) : { status: 'none', account: null, step: null, documents_asked: [] },
      calls: [],
      put_forward: listOf(putForward),
    }
    data.branches.push(rec)
    return { ...finish(root, file, data, dryRun), id: wanted, branch: rec }
  }
  return locked(root, agenciesPath(root), run, dryRun)
}

/** Appends one call to a branch: { date, answered_by, said, next_step }. Earlier calls are left as written. */
export function recordCall(root, id, { date = null, answeredBy = null, answered_by = null, said, nextStep = null, next_step = null, now = new Date(), dryRun = false } = {}) {
  if (!isText(id)) throw new Error('hj agency call: name the branch id')
  if (!isText(said)) throw new Error('hj agency call: --said is required (what was said)')
  const call = { date: date ?? dayOf(asDate(now)), answered_by: answered_by ?? answeredBy ?? null, said: said.trim(), next_step: next_step ?? nextStep ?? null }
  const run = () => {
    const { file, data } = forWrite(root)
    const b = data.branches.find((x) => x.id === id)
    if (!b) throw new Error(`hj agency call: no branch "${id}" in ${display(root, file)}`)
    b.calls.push(call)
    return { ...finish(root, file, data, dryRun), id, call, calls: b.calls }
  }
  return locked(root, agenciesPath(root), run, dryRun)
}

/** Changes a branch's registration; fields left out are kept. documents_asked is a list or comma list. */
export function setRegistration(root, id, { status, account, step, documentsAsked = undefined, documents_asked = undefined, dryRun = false } = {}) {
  if (!isText(id)) throw new Error('hj agency register: name the branch id')
  const run = () => {
    const { file, data } = forWrite(root)
    const b = data.branches.find((x) => x.id === id)
    if (!b) throw new Error(`hj agency register: no branch "${id}" in ${display(root, file)}`)
    const from = registrationOf(b.registration)
    b.registration = {
      status: status ?? from.status,
      account: account === undefined ? from.account : account,
      step: step === undefined ? from.step : step,
      documents_asked: documents_asked !== undefined ? listOf(documents_asked) : documentsAsked !== undefined ? listOf(documentsAsked) : from.documents_asked,
    }
    return { ...finish(root, file, data, dryRun), id, registration: b.registration }
  }
  return locked(root, agenciesPath(root), run, dryRun)
}

/**
 * Plan 047: turn call reminders on or off, with the person's own gaps. Off is the default for everyone; only the
 * person's word turns them on.
 */
export function setReminders(root, { on, callAfter = undefined, replyAfter = undefined, dryRun = false } = {}) {
  if (typeof on !== 'boolean') throw new Error('hj agency reminders: say --on or --off')
  const run = () => {
    const { file, data } = forWrite(root)
    const from = data.reminders && typeof data.reminders === 'object' ? data.reminders : {}
    const next = { on }
    const call = callAfter !== undefined ? Number(callAfter) : from.call_after_working_days
    const reply = replyAfter !== undefined ? Number(replyAfter) : from.reply_after_working_days
    if (call !== undefined) next.call_after_working_days = call
    if (reply !== undefined) next.reply_after_working_days = reply
    data.reminders = next
    const problems = checkAgencies(data)
    if (problems.length) throw new Error(`hj agency reminders: ${problems.join('; ')}`)
    return { ...finish(root, file, data, dryRun), reminders: next }
  }
  return locked(root, agenciesPath(root), run, dryRun)
}

/** The two-line script from the record: who he is and how he is registered, then the three questions. */
export function branchScript(b, person = {}) {
  const name = isText(person.full_name) ? person.full_name : isText(person.name) ? person.name : null
  const hi = name ? `Hi, it's ${name}.` : 'Hi.'
  const where = `${b.agency}${isText(b.branch) ? ` ${b.branch}` : ''}`
  const r = registrationOf(b.registration)
  let how
  if (r.status === 'registered') how = `I'm already registered with ${where}${r.account ? ` under ${r.account}` : ''}${r.step ? ` (${r.step})` : ''}.`
  else if (r.status === 'started') how = `I've started registering with ${where}${r.account ? ` under ${r.account}` : ''}${r.step ? `, ${r.step}` : ''}.`
  else how = `I'm not registered with ${where} yet.`
  const work = b.desks?.length ? `I'm looking for ${b.desks.join(', ')} work` : 'I\'m looking for work'
  // Only what they have said themselves: a start day they never gave is not put in their mouth.
  const starts = isText(person.starts) ? `\nWhen I can start: ${person.starts[0].toLowerCase()}${person.starts.slice(1).replace(/\.$/, '')}.` : ''
  return `${hi} ${how} ${work}.${starts}\n${QUESTIONS}`
}

/**
 * The branches due a call now, only when the person turned call reminders on (`reminders.on`), most useful first by id: one registered (or started) with no call in the last ten working
 * days, or a role in put_forward with no reply other than an acknowledgement five working days after its application/submitted. Returns
 * [{ id, agency, branch, phone, reason, script }]; `data` is loadAgencies(root) or the same shape.
 */
export function dueCalls(data, { now = new Date(), events = null } = {}) {
  const gaps = reminderGaps(data)
  if (!gaps) return []
  const at = asDate(now)
  let evs = events
  if (!evs && data?.root) evs = readTimeline(paths(data.root).timeline).events
  evs ??= []
  const out = []
  for (const b of data?.branches ?? []) {
    const reasons = []
    const reg = registrationOf(b.registration)
    if (reg.status === 'registered' || reg.status === 'started') {
      const last = [...(b.calls ?? [])].sort((x, y) => String(x.date).localeCompare(String(y.date))).at(-1)
      const how = reg.status === 'registered' ? 'registered' : 'registration started'
      if (!last) reasons.push(`${how} and no call recorded: ring this week`)
      else {
        const days = workingDaysBetween(last.date, at)
        if (days >= gaps.call) reasons.push(`${how}, last call ${last.date}: ${days} working days ago, you asked for a call every ${gaps.call}`)
      }
    }
    for (const app of b.put_forward ?? []) {
      const submitted = evs.filter((e) => e.app_id === app && e.event === 'application/submitted').sort((x, y) => String(x.ts).localeCompare(String(y.ts))).at(-1)
      if (!submitted) continue
      // an automatic acknowledgement is not word from the consultant; any other reply is
      if (evs.some((e) => e.app_id === app && e.event === 'response/received' && !['acknowledged', 'no_response'].includes(e.kind) && String(e.ts) >= String(submitted.ts))) continue
      const sent = isDate(submitted.submitted_at) ? submitted.submitted_at : String(submitted.ts).slice(0, 10)
      const due = addWorkingDays(sent, gaps.reply)
      if (atMidnight(at) >= due) reasons.push(`put forward for ${app}, sent ${sent}: no reply ${gaps.reply} working days later`)
    }
    if (!reasons.length) continue
    out.push({ id: b.id, agency: b.agency, branch: b.branch, phone: b.phone, reason: reasons.join('; '), script: branchScript(b, data.person ?? {}) })
  }
  return out.sort((a, b) => a.id.localeCompare(b.id))
}

const REG_WORD = (r) => (r.status === 'registered' ? 'registered' : r.status === 'started' ? `registering${r.step ? ` (${r.step})` : ''}` : 'not registered')
const lastCall = (b) => [...(b.calls ?? [])].sort((x, y) => String(x.date).localeCompare(String(y.date))).at(-1)

export const asAgencyList = (data) => (data.branches.length
  ? data.branches.map((b) => {
    const last = lastCall(b)
    return `${b.id.padEnd(24)} ${b.agency} ${b.branch}  ${b.phone}  ${b.desks.join(', ') || '-'}  ${REG_WORD(b.registration)}, ${b.calls.length} call${b.calls.length === 1 ? '' : 's'}${last ? `, last ${last.date}` : ''}`
  }).join('\n')
  : 'no agency branches')

export function asAgencyShow(b, person = {}) {
  const r = registrationOf(b.registration)
  const lines = [
    `${b.id}  ${b.agency} ${b.branch}`,
    `phone: ${b.phone}${b.email ? `, email: ${b.email}` : ''}`,
    `desks: ${b.desks.join(', ') || '-'}`,
    `checked: ${b.checked_at}${b.checked_url ? `, ${b.checked_url}` : ''}`,
    `registration: ${r.status}${r.account ? `, account ${r.account}` : ''}${r.step ? `, ${r.step}` : ''}${r.documents_asked.length ? `; documents asked for: ${r.documents_asked.join(', ')}` : ''}`,
    `put forward: ${b.put_forward.length ? b.put_forward.join(', ') : '-'}`,
  ]
  if (b.calls.length) {
    lines.push(`calls (${b.calls.length}):`)
    for (const c of b.calls) lines.push(`  ${c.date}  ${c.answered_by ?? 'answered by unknown'}: ${c.said}${c.next_step ? `; next: ${c.next_step}` : ''}`)
  } else lines.push('calls: none')
  lines.push('script:', ...branchScript(b, person).split('\n').map((l) => `  ${l}`))
  return lines.join('\n')
}

export const asAgencyDue = (due) => (due.length
  ? due.map((d) => `${d.agency} ${d.branch} (${d.id})\n  ${d.phone}\n  ${d.reason}\n  ${d.script.split('\n').join('\n  ')}`).join('\n\n')
  : 'no agency calls due')

// hj refill (Plan 008 slice 3): read the fill record, check the role and the page, and print
// the field list to type back, in order, stopping on the review page.
//
// A node command has no browser. So this module does the reading, the guarding and the page
// check, and the plan it returns is what the agent fills from with the browser tools: one
// record, one page, one list. It never types, never writes, never submits, and never borrows a
// value from another role or from the answer bank.
import { paths } from './root.mjs'
import { readTimeline, effective } from './timeline.mjs'
import { readFill } from './fill.mjs'

const isText = (v) => typeof v === 'string' && v.trim() !== ''

/** The latest timeline event for a role: ties go to the later line, as hj timeline status does. */
function latestEvent(events, appId) {
  let last = null
  for (const e of events) {
    if (e.app_id !== appId) continue
    if (!last || e.ts >= last.ts) last = e
  }
  return last
}

/**
 * The refill plan for one role, or a refusal. Every value comes from the record as written; a
 * field with no value is kept empty and named in `blanks`.
 */
export function planRefill(root, appId) {
  if (!isText(appId)) throw new Error('refill: app_id is required: which role is this refill for?')
  const app = appId.trim()
  const record = readFill(root, app)
  if (!record) throw new Error(`refill: no fill record for ${app}; make one with hj fill record once the form is filled`)
  if (!isText(record.app_id)) throw new Error('refill: the record has no app_id, so it cannot be checked against the role; nothing filled')
  if (record.app_id !== app) throw new Error(`refill: the record is for ${record.app_id}, not ${app}; nothing filled`)
  if (!isText(record.url)) throw new Error('refill: the record has no url, so there is no page to open; nothing filled')

  const events = effective(readTimeline(paths(root).timeline).events)
  const latest = latestEvent(events, app)
  if (latest?.event === 'application/submitted') {
    throw new Error(`refill: ${app} was already submitted on ${latest.ts.slice(0, 10)}; a refill fills a form still open`)
  }

  const fields = (Array.isArray(record.fields) ? record.fields : [])
    .filter((f) => f && isText(f.label))
    .map((f) => ({ label: f.label.trim(), value: typeof f.value === 'string' ? f.value : '' }))
  const blanks = fields.filter((f) => f.value.trim() === '').map((f) => f.label)

  return {
    app_id: app,
    url: record.url.trim(),
    page_title: isText(record.page_title) ? record.page_title.trim() : null,
    site: isText(record.site) ? record.site.trim() : null,
    skill: isText(record.skill) ? record.skill.trim() : null,
    skill_version: isText(record.skill_version) ? record.skill_version.trim() : null,
    filled_at: record.filled_at ?? null,
    timeline_event: record.timeline_event ?? record.ledger_event /* fill records written before 2026-11-15 stay as written */ ?? (latest ? { event: latest.event, ts: latest.ts } : null),
    fields,
    blanks,
    count: fields.length,
  }
}

/** A page address as it is compared: no query, no fragment, no trailing slash, lower-case host. */
export function pageKey(url) {
  const text = String(url ?? '').trim()
  try {
    const u = new URL(text)
    const path = u.pathname.replace(/\/+$/, '')
    return `${u.protocol}//${u.host.toLowerCase()}${path}`.toLowerCase()
  } catch {
    return text.replace(/[?#].*$/, '').replace(/\/+$/, '').toLowerCase()
  }
}

const flat = (s) => String(s ?? '').replace(/\s+/g, ' ').trim().toLowerCase()

/**
 * Checks the page the agent is on against the record: the URL always, the title when the record
 * has one. Returns every check with both values, so a mismatch names what the record expects.
 */
export function verifyPage(plan, { url, title } = {}) {
  const checks = [{
    name: 'url',
    recorded: plan.url,
    seen: String(url ?? '').trim(),
    ok: pageKey(plan.url) === pageKey(url),
  }]
  if (isText(plan.page_title)) {
    checks.push({ name: 'title', recorded: plan.page_title, seen: String(title ?? '').trim(), ok: flat(plan.page_title) === flat(title) })
  }
  return { ok: checks.every((c) => c.ok), checks }
}

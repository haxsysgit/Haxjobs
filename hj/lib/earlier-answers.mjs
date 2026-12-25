// The owner, 23 December 2026: "i want hax to improve with every use". What went into a form on one site answers the same
// question on that site next time. Only the site's own words, from forms filled in the last 120 days.
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { paths } from './root.mjs'
import { readFill } from './fill.mjs'
import { acceptedOfferIds } from './offers.mjs'
import { effective, readTimeline } from './timeline.mjs'
import { labelOf } from '../sites/adapter.mjs'

const DAY = 86400e3
const MAY_CHANGE = /\b(currently|previously|ever (worked|been employed)|notice|start date|available|availability|salary|expected|expectation)\b/i
const MONTH = 30 * DAY
const PER_JOB = /\b(cv|resume|curriculum vitae)\b/i
export const labelKey = (s) => labelOf(s).toLowerCase()
// Many employers share one address on these systems. There the employer is the first part of the path; on a job board
// it cannot be told from the address, so only the same application counts.
const SHARED = /(^|\.)(ashbyhq\.com|lever\.co|greenhouse\.io|workable\.com|smartrecruiters\.com)$/
const BOARD = /(^|\.)(indeed\.[a-z.]+|linkedin\.com|reed\.co\.uk|totaljobs\.com|cv-library\.co\.uk)$/
export function employerSite(url, appId) {
  let u
  try { u = new URL(String(url)) } catch { return '' }
  const host = u.host.toLowerCase()
  if (BOARD.test(host)) return `${host}#${appId}`
  return SHARED.test(host) ? `${host}/${u.pathname.split('/')[1]?.toLowerCase() ?? ''}` : host
}

/**
 * A lookup over earlier forms for this employer on this site, newest first: (field) => { value, from, on, vouched } or null.
 * `vouched`: that form was sent, or the answer came from the person's answer bank.
 */
export function earlierAnswers(root, { appId, url, profileOf = () => null, bank = null, model = null, now = new Date() } = {}) {
  const dir = paths(root).applications, seen = new Map()
  const here = employerSite(url, appId)
  if (!here || !existsSync(dir)) return () => null
  let accepted = []
  try { accepted = [...acceptedOfferIds(root)] } catch { /* no answers recorded */ }
  let sent = new Set()
  try { sent = new Set(effective(readTimeline(paths(root).timeline).events).filter((e) => e.event === 'application/submitted').map((e) => e.app_id)) } catch { /* nothing sent */ }
  const records = []
  for (const id of readdirSync(dir)) {
    let r = null
    try { r = readFill(root, id) } catch { continue }
    if (r && employerSite(r.url, id) === here && now - Date.parse(r.filled_at) < 120 * DAY) records.push({ id, r })
  }
  // A job taken with this employer changes "do you work for us"; those answers are asked afresh.
  const taken = records.some(({ id }) => accepted.includes(id))
  const mine = profileOf(appId)
  // The record keeps the day of every change to a fact. A form filled before its fact changed no longer speaks for them.
  const factOf = new Map((bank?.entries ?? []).map((e) => [e.id, e.answer_from]))
  const near = (a, b) => a === b || a.startsWith(`${b}.`) || b.startsWith(`${a}.`) || a.startsWith(`${b}#`) || b.startsWith(`${a}#`)
  const changedSince = (day, match) => (model?.changes ?? []).some((c) => String(c.date) >= day && (c.paths ?? []).some((p) => match(String(p))))
  for (const { id, r } of records.sort((a, b) => String(b.r.filled_at).localeCompare(String(a.r.filled_at)))) {
    const same = id === appId || (mine !== null && profileOf(id) === mine)
    for (const f of r.fields ?? []) {
      const key = labelKey(f.label), value = String(f.value ?? '').trim()
      if (!key || !value || seen.has(key)) continue
      const day = String(r.filled_at).slice(0, 10), fact = f.bank ? factOf.get(f.bank) : null
      const old = (MAY_CHANGE.test(key) && (taken || now - Date.parse(r.filled_at) > MONTH))
        || (typeof fact === 'string' && fact.includes('/') && changedSince(day, (p) => near(p, fact)))
      // The newest form decides: an answer gone stale there is asked again, never looked for in an older form.
      if (old) { seen.set(key, null); continue }
      seen.set(key, { value, from: id, on: String(r.filled_at).slice(0, 10), same, dated: changedSince(day, (p) => p.startsWith('experience/')), vouched: sent.has(id) || Boolean(f.bank) })
    }
  }
  return (field) => {
    const hit = seen.get(labelKey(field.label))
    // Boxes are declarations. A CV or a written statement belongs to one kind of work.
    if (!hit || field.kind === 'checkbox' || field.kind === 'file') return null
    if ((field.kind === 'textarea' || PER_JOB.test(field.label)) && !hit.same) return null
    // Their work has changed since this was written.
    if (field.kind === 'textarea' && hit.dated) return null
    return { value: hit.value, from: hit.from, on: hit.on, vouched: hit.vouched }
  }
}

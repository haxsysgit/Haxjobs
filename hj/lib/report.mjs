// Plan 011 slice 8: the feedback numbers. How the sent applications did, grouped by what the campaign chose for
// them (kind and profile from Plan 013.5, track, treatment, source, CV version), so the next choice follows what worked. Read-only; corrections
// applied. A reply that only acknowledges is counted apart from a real one.
import { effective } from './timeline.mjs'

/**
 * The base CV a variant was cut from. Lines staged before 2026-11-16 wrote how the CV was tailored into cv_variant
 * ("t_ai-base reordered toward backend", "t_ai (makers-ai-coach)"), which split one CV into many rows; the base is
 * the part that names a CV in the CV folder.
 */
// The base CVs were named after the old tracks until 2026-11-26 (t_analyst.md); they are named after their profiles now
// (analysis.md). Old lines keep the old id, so the report reads both as the same CV.
export const OLD_CV = { 't_ai-base': 'ai-agents', t_ai: 'ai-agents', t_backend: 'software', t_data_analyst: 'data-analysis', t_analyst: 'analysis', t_support: 'support', t_operations: 'hands-on' }
export const baseVariant = (v) => {
  if (v == null) return v
  const s = String(v)
  const old = Object.keys(OLD_CV).sort((a, b) => b.length - a.length).find((k) => s === k || s.startsWith(k + ' ') || s.startsWith(k + '-') || s.startsWith(k + '('))
  return old ? OLD_CV[old] : s
}

export const POSITIVE = new Set(['intro_call', 'screen', 'interview', 'task', 'offer'])
const DAY = 864e5
const dayOf = (s) => Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(s) ? `${s}T00:00:00Z` : s)

/** One row per sent application: what was chosen, and what came back. */
export function sentRows(events, { profileOf = null } = {}) {
  const by = new Map()
  for (const e of effective(events)) {
    const r = by.get(e.app_id) ?? { app_id: e.app_id, replies: [] }
    if (e.event === 'role/scored') { r.track ??= e.track; r.profile = e.profile ?? r.profile; r.role ??= e.role; r.source_verdict = e.source_verdict ?? r.source_verdict; r.city = e.city ?? r.city }
    if (e.event === 'application/staged') { r.track = e.track ?? r.track; r.profile = e.profile ?? r.profile; r.cv_variant = baseVariant(e.cv_variant) }
    if (e.event === 'application/submitted') Object.assign(r, { sent: true, sent_at: e.submitted_at ?? e.ts.slice(0, 10), treatment: e.treatment, source: e.source })
    if (e.event === 'response/received') r.replies.push({ kind: e.kind, at: e.received_at ?? e.ts.slice(0, 10) })
    if (e.event === 'interview/scheduled') r.replies.push({ kind: 'interview', at: e.ts.slice(0, 10) })
    if (e.event === 'outcome/recorded') r.outcome = e.outcome
    by.set(e.app_id, r)
  }
  return [...by.values()].filter((r) => r.sent).map((r) => {
    const real = r.replies.filter((x) => x.kind !== 'acknowledged' && x.kind !== 'no_response').sort((a, b) => (a.at < b.at ? -1 : 1))
    const first = real[0]
    // Plan 013.5 A4: the employment profile and its kind, read from the line, its track or its title
    const p = profileOf ? profileOf({ profile: r.profile ?? null, track: r.track ?? null, role: r.role ?? '' }) : { profile: null, kind: null }
    return {
      app_id: r.app_id, kind: p.kind ?? 'unknown', profile: p.profile ?? 'unknown', track: r.track ?? 'unknown', treatment: r.treatment ?? 'unknown', source: r.source ?? 'unknown', cv_variant: r.cv_variant ?? 'unknown',
      // Plan 012: the posting check and the place, from the role/scored line; roles scored before 2026-11-16 have neither
      source_verdict: r.source_verdict ?? 'not checked', city: r.city ?? 'not recorded',
      sent_at: r.sent_at, acknowledged: r.replies.some((x) => x.kind === 'acknowledged'), replied: Boolean(first),
      positive: r.replies.some((x) => POSITIVE.has(x.kind)) || r.outcome === 'offer',
      rejected: r.replies.some((x) => x.kind === 'rejection') || r.outcome === 'rejection',
      // a reply dated before the send date is an old line's quirk (RWA, 2026-11-01): left out of the median
      days_to_reply: first && dayOf(first.at) >= dayOf(r.sent_at) ? Math.round((dayOf(first.at) - dayOf(r.sent_at)) / DAY) : null,
    }
  })
}

const median = (xs) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 }
const pct = (n, d) => (d ? Math.round((100 * n) / d) : 0)

function summarise(rows) {
  const sent = rows.length
  const replied = rows.filter((r) => r.replied).length
  const positive = rows.filter((r) => r.positive).length
  return { sent, acknowledged: rows.filter((r) => r.acknowledged).length, replied, positive, rejected: rows.filter((r) => r.rejected).length,
    silent: rows.filter((r) => !r.replied && !r.acknowledged).length, positive_rate: pct(positive, sent), reply_rate: pct(replied, sent),
    median_days_to_reply: median(rows.map((r) => r.days_to_reply).filter((x) => x !== null)) }
}

/** The report: the whole campaign, then each grouping. */
export function report(events, { profileOf = null } = {}) {
  const rows = sentRows(events, { profileOf })
  const groups = {}
  for (const key of [...(profileOf ? ['kind', 'profile'] : []), 'track', 'treatment', 'source', 'cv_variant', 'source_verdict', 'city']) {
    const g = new Map()
    for (const r of rows) g.set(r[key], [...(g.get(r[key]) ?? []), r])
    groups[key] = [...g.entries()].map(([value, rs]) => ({ value, ...summarise(rs) })).sort((a, b) => b.sent - a.sent)
  }
  return { all: summarise(rows), groups, target_positive_rate: 15 }
}

export function asReportText(r) {
  const row = (label, s) => `  ${label.padEnd(28)} sent ${String(s.sent).padStart(3)}  ack ${String(s.acknowledged).padStart(3)}  replied ${String(s.replied).padStart(3)}  positive ${String(s.positive).padStart(3)} (${s.positive_rate}%)  rejected ${String(s.rejected).padStart(3)}  silent ${String(s.silent).padStart(3)}  median days ${s.median_days_to_reply ?? '-'}`
  const lines = ['Sent applications and what came back (positive: a call, task, interview or offer).', row('all', r.all),
    `  target positive rate ${r.target_positive_rate}% (targeting §8)`]
  for (const [key, list] of Object.entries(r.groups)) { lines.push(`By ${key}:`); for (const g of list) lines.push(row(String(g.value), g)) }
  if (r.all.silent > r.all.sent / 2) lines.push('More than half have nothing recorded: read mail first (hj mail sync, review, propose), or these numbers mislead.')
  return lines.join('\n')
}

// Plan 011 slice 8: the feedback numbers. How the sent applications did, grouped by what the campaign chose for
// them (kind and profile from Plan 013.5, track, treatment, source, CV version), so the next choice follows what worked. Read-only; corrections
// applied. A reply that only acknowledges is counted apart from a real one.
import { readdirSync, readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { effective } from './timeline.mjs'

// Plan 015 A: how a role was found. A role/scored line names it from 2026-11-27 (found_via); an older line is read from
// where the send went and the inbox file that named the role: a job board's own name, a watch-tower inbox (a date, from
// the feeds) or an employer's own inbox file (<employer>-<date>.md, a traversal of its careers site). Anything else is
// "not recorded", never a guess.
export const BOARDS = new Set(['indeed', 'linkedin', 'reed', 'totaljobs', 'glassdoor', 'cv-library'])
export function foundViaOf({ found_via = null, source = null, url = null } = {}, inbox = null) {
  if (found_via) return found_via
  if (source && BOARDS.has(String(source).toLowerCase())) return `board:${String(source).toLowerCase()}`
  const hit = url && inbox ? inbox.get(url) : null
  // Plan 015 Part B: an inbox line written by the sweep says how the role was found itself
  if (hit && typeof hit === 'object' && hit.found_via) return hit.found_via
  const file = hit && typeof hit === 'object' ? hit.file : hit
  if (file) {
    const m = /^(?:([a-z0-9][a-z0-9_-]*?)-)?\d{4}-\d{2}-\d{2}\.md$/.exec(file)
    if (m?.[1]) return `traverse:${m[1]}`
    if (m && source) return `feed:${source}`
  }
  return 'not recorded'
}

/** Every url in the inbox files, mapped to the first file (by its date) that named it, or to { file, found_via } when its line says how it was found. */
export function inboxIndex(dir) {
  const idx = new Map()
  if (!existsSync(dir)) return idx
  const dated = (f) => (/(\d{4}-\d{2}-\d{2})\.md$/.exec(f)?.[1] ?? '9999') + f
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.md')).sort((a, b) => (dated(a) < dated(b) ? -1 : 1))) {
    for (const line of readFileSync(join(dir, f), 'utf8').split('\n')) {
      const via = /\| found via ([a-z]+(?::[a-z0-9][a-z0-9_.-]*)?) \|/.exec(line)?.[1] ?? null
      for (const u of line.match(/https?:\/\/[^\s|)<>]+/g) ?? []) if (!idx.has(u)) idx.set(u, via ? { file: f, found_via: via } : f)
    }
  }
  return idx
}

/**
 * The base CV a variant was cut from. Old lines wrote an old track id and some words about the tailoring
 * ("t_old-base reordered toward backend"), which split one CV into many rows; the base is the CV file in the person's
 * folder. The old track names come from the person's profiles (`from_tracks` and `cv`), never a fixed map in code.
 */
const sameWord = (a, b) => a === b || a.startsWith(b) || b.startsWith(a) || (a.length >= 4 && b.length >= 4 && a.slice(0, 4) === b.slice(0, 4))
function cvForTrack(track, cvs, profileId) {
  if (cvs.length === 1) return cvs[0]
  const tokens = String(track).toLowerCase().replace(/^t_/, '').split(/[^a-z0-9]+/).filter(Boolean)
  const score = (cv) => {
    const words = String(cv).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean)
    return tokens.reduce((n, token) => n + (words.some((word) => sameWord(word, token)) ? 1 : 0), 0)
  }
  const ranked = cvs.map((cv) => ({ cv, score: score(cv) })).sort((a, b) => b.score - a.score)
  if (ranked[0].score > ranked[1].score) return ranked[0].cv
  return cvs.includes(profileId) ? profileId : cvs[0]
}

/** Old track id -> base CV name, from the person's profiles. */
export function cvBaseAliases(loaded) {
  const out = {}
  for (const profile of Array.isArray(loaded?.profiles) ? loaded.profiles : []) {
    const cvs = (Array.isArray(profile?.cv) ? profile.cv : []).map((file) => String(file).replace(/\.md$/i, '')).filter(Boolean)
    if (!cvs.length) continue
    for (const track of Array.isArray(profile?.from_tracks) ? profile.from_tracks : []) {
      if (typeof track !== 'string' || !track) continue
      out[track] = cvForTrack(track, cvs, String(profile.id ?? ''))
    }
  }
  return out
}

export const baseVariant = (v, aliases = null) => {
  if (v == null) return v
  const s = String(v)
  if (!aliases || typeof aliases !== 'object') return s
  const old = Object.keys(aliases).sort((a, b) => b.length - a.length).find((k) => s === k || s.startsWith(k + ' ') || s.startsWith(k + '-') || s.startsWith(k + '(') || s.startsWith(k + '_'))
  return old ? aliases[old] : s
}

export const POSITIVE = new Set(['intro_call', 'screen', 'interview', 'task', 'offer'])
const DAY = 864e5
const dayOf = (s) => Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(s) ? `${s}T00:00:00Z` : s)
const scoreBand = (n) => n === null || n === undefined ? 'unknown' : n >= 70 ? '70+' : n >= 60 ? '60-69' : n >= 45 ? '45-59' : 'under 45'
const weekOf = (date) => {
  const d = new Date(`${date}T00:00:00Z`)
  if (Number.isNaN(d.getTime())) return 'unknown'
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7))
  return d.toISOString().slice(0, 10)
}

/** One row per sent application: what was chosen, and what came back. */
export function sentRows(events, { profileOf = null, inbox = null, roleInfo = null, cvAliases = null } = {}) {
  const by = new Map()
  for (const e of effective(events)) {
    const r = by.get(e.app_id) ?? { app_id: e.app_id, replies: [] }
    if (e.event === 'role/scored') { r.track ??= e.track; r.profile = e.profile ?? r.profile; r.role ??= e.role; r.source_verdict = e.source_verdict ?? r.source_verdict; r.city = e.city ?? r.city; r.found_via = e.found_via ?? r.found_via; r.url ??= e.url; r.class = e.class ?? r.class; r.score = e.score ?? r.score }
    if (e.event === 'application/staged') { r.track = e.track ?? r.track; r.profile = e.profile ?? r.profile; r.cv_variant = baseVariant(e.cv_variant, cvAliases) }
    if (e.event === 'application/submitted') Object.assign(r, { sent: true, sent_at: e.submitted_at ?? e.ts.slice(0, 10), treatment: e.treatment, source: e.source })
    if (e.event === 'response/received') r.replies.push({ kind: e.kind, at: e.received_at ?? e.ts.slice(0, 10) })
    if (e.event === 'interview/scheduled') r.replies.push({ kind: 'interview', at: e.ts.slice(0, 10) })
    if (e.event === 'outcome/recorded') r.outcome = e.outcome
    by.set(e.app_id, r)
  }
  return [...by.values()].filter((r) => r.sent).map((r) => {
    const extra = roleInfo ? roleInfo(r.app_id) ?? {} : {}
    const real = r.replies.filter((x) => x.kind !== 'acknowledged' && x.kind !== 'no_response').sort((a, b) => (a.at < b.at ? -1 : 1))
    const first = real[0]
    // Plan 013.5 A4: the employment profile and its kind, read from the line, its track or its title
    const p = profileOf ? profileOf({ profile: r.profile ?? null, track: r.track ?? null, role: r.role ?? '' }) : { profile: null, kind: null }
    return {
      app_id: r.app_id, kind: p.kind ?? 'unknown', profile: p.profile ?? 'unknown', track: r.track ?? 'unknown', treatment: r.treatment ?? 'unknown', source: r.source ?? 'unknown', cv_variant: r.cv_variant ?? 'unknown',
      class: r.class ?? extra.class ?? 'unknown', score: r.score ?? extra.score ?? null, score_band: scoreBand(r.score ?? extra.score),
      lead_detail: extra.lead_detail ?? 'unknown', piece_route: extra.piece_route ?? 'unknown', reader_verdict: extra.reader_verdict ?? 'unknown', cv_order: extra.cv_order ?? 'unknown',
      // Plan 012: the posting check and the place, from the role/scored line; roles scored before 2026-11-16 have neither
      source_verdict: r.source_verdict ?? 'not checked', city: r.city ?? 'not recorded',
      found_via: foundViaOf({ found_via: r.found_via, source: r.source, url: r.url }, inbox),
      sent_at: r.sent_at, week: weekOf(r.sent_at), acknowledged: r.replies.some((x) => x.kind === 'acknowledged'), replied: Boolean(first),
      positive: r.replies.some((x) => POSITIVE.has(x.kind)) || ['offer', 'accepted', 'declined'].includes(r.outcome),
      interviewed: r.replies.some((x) => x.kind === 'interview'),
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
  return { sent, acknowledged: rows.filter((r) => r.acknowledged).length, replied, positive, interviews: rows.filter((r) => r.interviewed).length, rejected: rows.filter((r) => r.rejected).length,
    silent: rows.filter((r) => !r.replied && !r.acknowledged).length, positive_rate: pct(positive, sent), reply_rate: pct(replied, sent),
    median_days_to_reply: median(rows.map((r) => r.days_to_reply).filter((x) => x !== null)) }
}

// Plan 014 S1: a way in with this many sends and no positive reply is put to the owner to keep or drop.
export const KEEP_OR_DROP_MIN = 8

/** The report: the whole campaign, then each grouping. */
export function report(events, { profileOf = null, inbox = null, roleInfo = null, cvAliases = null } = {}) {
  const rows = sentRows(events, { profileOf, inbox, roleInfo, cvAliases }).map((r) => ({ ...r, kind_found_via: `${r.kind} / ${r.found_via}` }))
  const groups = {}
  for (const key of [...(profileOf ? ['kind', 'profile'] : []), 'class', 'score_band', 'track', 'treatment', 'source', 'cv_variant', 'source_verdict', 'city', 'found_via', 'lead_detail', 'piece_route', 'reader_verdict', 'cv_order', ...(profileOf ? ['kind_found_via'] : [])]) {
    const g = new Map()
    for (const r of rows) g.set(r[key], [...(g.get(r[key]) ?? []), r])
    groups[key] = [...g.entries()].map(([value, rs]) => ({ value, ...summarise(rs) })).sort((a, b) => b.sent - a.sent)
  }
  // hands-on and career ways in are judged apart, since a hands-on reply says nothing about a career source
  const keep_or_drop = groups[profileOf ? 'kind_found_via' : 'found_via']
    .filter((g) => !String(g.value).includes('not recorded') && g.sent >= KEEP_OR_DROP_MIN && g.positive === 0)
  // Plan 015 C7: per week, replies by the lead detail, the piece route, the reader's verdict and the CV order.
  const C7 = ['lead_detail', 'piece_route', 'reader_verdict', 'cv_order']
  const weeks = new Map()
  for (const row of rows) weeks.set(row.week, [...(weeks.get(row.week) ?? []), row])
  const weekly = [...weeks.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1)).map(([week, rs]) => ({
    week, all: summarise(rs),
    groups: Object.fromEntries(C7.map((key) => { const g = new Map(); for (const r of rs) g.set(r[key], [...(g.get(r[key]) ?? []), r]); return [key, [...g.entries()].map(([value, list]) => ({ value, ...summarise(list) }))] })),
  }))
  return { all: summarise(rows), groups, weekly, keep_or_drop, target_positive_rate: 15 }
}

const LABEL = { found_via: 'how it was found', kind_found_via: 'kind of work and how it was found', score_band: 'score band', lead_detail: 'lead detail', piece_route: 'piece route', reader_verdict: 'reader verdict', cv_order: 'CV order' }

export function asReportText(r) {
  const row = (label, s) => `  ${label.padEnd(34)} sent ${String(s.sent).padStart(3)}  ack ${String(s.acknowledged).padStart(3)}  replied ${String(s.replied).padStart(3)}  positive ${String(s.positive).padStart(3)} (${s.positive_rate}%)  interviews ${String(s.interviews).padStart(3)}  rejected ${String(s.rejected).padStart(3)}  silent ${String(s.silent).padStart(3)}  median days ${s.median_days_to_reply ?? '-'}`
  const lines = ['Sent applications and what came back (positive: a call, task, interview or offer).', row('all', r.all),
    `  target positive rate ${r.target_positive_rate}% (targeting §8)`]
  for (const [key, list] of Object.entries(r.groups)) { lines.push(`By ${LABEL[key] ?? key}:`); for (const g of list) lines.push(row(String(g.value), g)) }
  if (r.weekly?.length) {
    lines.push('By week (the week the application was sent):')
    for (const w of r.weekly) {
      lines.push(`  week of ${w.week}`, row('all', w.all))
      for (const [key, list] of Object.entries(w.groups)) { lines.push(`  by ${LABEL[key] ?? key}:`); for (const g of list) lines.push('  ' + row(String(g.value), g)) }
    }
  }
  if (r.keep_or_drop?.length) lines.push(`Keep or drop (${KEEP_OR_DROP_MIN} or more sent, no positive reply; the owner decides): ${r.keep_or_drop.map((g) => `${g.value} (${g.sent} sent)`).join(', ')}`)
  if (r.all.silent > r.all.sent / 2) lines.push('More than half have nothing recorded: read mail first (hj mail sync, review, propose), or these numbers mislead.')
  return lines.join('\n')
}

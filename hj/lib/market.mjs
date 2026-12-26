// The campaign's own numbers for the market voice (Plan 025 reworked, from the read's slice 2): what the person's
// search has seen, scored, applied for and heard back, by employment profile and role title. Read-only.
import { existsSync } from 'node:fs'
import { display, paths } from './root.mjs'
import { loadProfiles, profileOf } from './profile.mjs'
import { POSITIVE, inboxIndex, sentRows, cvBaseAliases } from './report.mjs'
import { effective, readTimeline } from './timeline.mjs'

const normUrl = (u) => String(u ?? '').split(/[?#]/)[0].replace(/\/+$/, '').toLowerCase()
const median = (xs) => {
  if (!xs.length) return null
  const s = [...xs].sort((a, b) => a - b)
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}
const pct = (n, d) => (d ? Math.round((100 * n) / d) : 0)

function outcomeSummary(rows) {
  const sent = rows.length
  const replied = rows.filter((r) => r.replied).length
  const positive = rows.filter((r) => r.positive).length
  return {
    sent,
    acknowledged: rows.filter((r) => r.acknowledged).length,
    replied,
    positive,
    interviews: rows.filter((r) => r.interviewed).length,
    rejected: rows.filter((r) => r.rejected).length,
    silent: rows.filter((r) => !r.replied && !r.acknowledged).length,
    positive_rate: pct(positive, sent),
    reply_rate: pct(replied, sent),
    median_days_to_reply: median(rows.map((r) => r.days_to_reply).filter((x) => x !== null)),
  }
}

/**
 * What the person's own campaign already knows, for the market voice (Plan 025 reworked): the roles it has seen
 * and scored, the applications it sent, and what came back, by employment profile and by role title. The timeline is
 * the source; `hj report`'s reading of it gives the outcomes. Read-only.
 */
export function marketData(root, { now = new Date() } = {}) {
  const p = paths(root)
  const { events } = readTimeline(p.timeline)
  const eff = effective(events)
  let profiles = null
  if (p.profiles && existsSync(p.profiles)) {
    try { profiles = loadProfiles(root) } catch { profiles = null }
  }
  const contacts = new Set(eff.filter((e) => e.event === 'contact/found' && e.app_id).map((e) => e.app_id))
  const urls = new Set()
  const byApp = new Map()
  for (const e of eff) {
    if (e.url) urls.add(normUrl(e.url))
    if (!e.app_id || contacts.has(e.app_id)) continue
    const r = byApp.get(e.app_id) ?? { app_id: e.app_id, scored: false, applied: false, acknowledged: false, rejected: false, positive: false, replies: [], role: null, profile: null, track: null, verdict: null }
    if (e.event === 'role/scored') {
      r.scored = true
      r.role ??= e.role ?? null
      r.profile = e.profile ?? r.profile
      r.track ??= e.track ?? null
      r.verdict = e.verdict ?? r.verdict
      r.url ??= e.url ?? null
    }
    if (e.event === 'application/staged') {
      r.role ??= e.role ?? null
      r.profile = e.profile ?? r.profile
      r.track ??= e.track ?? null
    }
    if (e.event === 'application/submitted') { r.applied = true; r.role ??= e.role ?? null }
    if (e.event === 'response/received') {
      if (e.kind === 'acknowledged') r.acknowledged = true
      else if (e.kind !== 'no_response') r.replies.push(e.kind)
      if (e.kind === 'rejection') r.rejected = true
      if (POSITIVE.has(e.kind)) r.positive = true
    }
    if (e.event === 'interview/scheduled') { r.replies.push('interview'); r.positive = true }
    if (e.event === 'outcome/recorded') {
      if (e.outcome === 'rejection') r.rejected = true
      if (['offer', 'accepted', 'declined'].includes(e.outcome)) r.positive = true
    }
    byApp.set(e.app_id, r)
  }

  const rows = new Map()
  const titles = new Map()
  for (const r of byApp.values()) {
    if (!r.scored) continue
    const pr = profiles ? profileOf(profiles, { profile: r.profile, track: r.track, role: r.role ?? '' }) : { profile: r.profile ?? null, kind: null }
    const key = pr.profile ?? 'unknown'
    const row = rows.get(key) ?? { profile: key, kind: pr.kind ?? null, scored: 0, applied: 0, acknowledged: 0, replies: 0, positive: 0, rejections: 0, verdicts: { APPLY: 0, MAYBE: 0, SKIP: 0 } }
    row.scored++
    if (r.verdict) row.verdicts[r.verdict] = (row.verdicts[r.verdict] ?? 0) + 1
    if (r.applied) row.applied++
    if (r.acknowledged) row.acknowledged++
    if (r.replies.length) row.replies++
    if (r.positive) row.positive++
    if (r.rejected) row.rejections++
    rows.set(key, row)

    const title = r.role ?? 'not recorded'
    const t = titles.get(title) ?? { title, scored: 0, applied: 0, acknowledged: 0, replies: 0, positive: 0, rejections: 0, verdicts: { APPLY: 0, MAYBE: 0, SKIP: 0 } }
    t.scored++
    if (r.verdict) t.verdicts[r.verdict] = (t.verdicts[r.verdict] ?? 0) + 1
    if (r.applied) t.applied++
    if (r.acknowledged) t.acknowledged++
    if (r.replies.length) t.replies++
    if (r.positive) t.positive++
    if (r.rejected) t.rejections++
    titles.set(title, t)
  }

  // `hj report`'s numbers, per profile: what was sent and what came back.
  const inbox = inboxIndex(p.watchInbox)
  const sent = profiles ? sentRows(eff, { profileOf: (x) => profileOf(profiles, x), inbox, cvAliases: cvBaseAliases(profiles) }) : []
  const sentByProfile = new Map()
  for (const r of sent) {
    const key = r.profile ?? 'unknown'
    sentByProfile.set(key, [...(sentByProfile.get(key) ?? []), r])
  }
  const order = profiles ? profiles.profiles.map((x) => x.id) : []
  const profileRows = order.map((id) => rows.get(id) ?? { profile: id, kind: profiles.profiles.find((x) => x.id === id)?.kind ?? null, scored: 0, applied: 0, acknowledged: 0, replies: 0, positive: 0, rejections: 0, verdicts: { APPLY: 0, MAYBE: 0, SKIP: 0 } })
  if (rows.has('unknown')) profileRows.push(rows.get('unknown'))
  for (const row of profileRows) row.outcomes = outcomeSummary(sentByProfile.get(row.profile) ?? [])
  const titleRows = [...titles.values()].sort((a, b) => b.scored - a.scored || a.title.localeCompare(b.title))

  const apps = [...byApp.values()]
  const verdicts = { APPLY: 0, MAYBE: 0, SKIP: 0 }
  for (const r of apps) if (r.scored && r.verdict) verdicts[r.verdict] = (verdicts[r.verdict] ?? 0) + 1
  const inboxNew = [...inbox.keys()].filter((u) => !urls.has(normUrl(u)))
  const seen = new Set([...urls, ...inboxNew.map(normUrl)])
  return {
    schema: 'haxjobs.market/1',
    as_of: new Date(now).toISOString(),
    totals: {
      events: eff.length,
      seen: seen.size,
      scored: apps.filter((r) => r.scored).length,
      applied: apps.filter((r) => r.applied).length,
      replies: apps.filter((r) => r.replies.length).length,
      positive: apps.filter((r) => r.positive).length,
      rejections: apps.filter((r) => r.rejected).length,
      acknowledged: apps.filter((r) => r.acknowledged).length,
      inbox: inbox.size,
      inbox_new: inboxNew.length,
      verdicts,
    },
    profiles: profileRows,
    titles: titleRows,
    titles_total: titleRows.length,
    sources: {
      timeline: display(root, p.timeline),
      inbox: display(root, p.watchInbox),
      report: 'hj report',
    },
    note: profiles ? null : 'the person has no profiles file yet, so there are no profile rows',
  }
}

/** The market data as short text: the totals first, then each profile, then the titles seen most. */
export function asMarketText(r) {
  const t = r.totals
  const L = [`The campaign's own numbers, ${r.as_of}`]
  L.push(`${t.events} timeline lines. Seen ${t.seen} roles (${t.inbox_new} in the inbox, not scored yet); scored ${t.scored}; applied ${t.applied}; ${t.replies} replied (${t.positive} positive, ${t.rejections} rejected, ${t.acknowledged} acknowledged).`)
  L.push(`Verdicts: APPLY ${t.verdicts.APPLY}, MAYBE ${t.verdicts.MAYBE}, SKIP ${t.verdicts.SKIP}.`)
  if (r.profiles.length) {
    L.push('By profile:')
    for (const x of r.profiles) L.push(`  ${x.profile.padEnd(12)} scored ${String(x.scored).padStart(4)}  applied ${String(x.applied).padStart(4)}  replies ${String(x.replies).padStart(3)}  positive ${String(x.positive).padStart(3)}  rejected ${String(x.rejections).padStart(3)}  sent ${String(x.outcomes.sent).padStart(4)}  median days ${x.outcomes.median_days_to_reply ?? '-'}`)
  } else L.push('No profiles file yet: the titles and totals below are all this person has.')
  L.push(`Titles seen most (${Math.min(12, r.titles.length)} of ${r.titles_total}):`)
  for (const x of r.titles.slice(0, 12)) L.push(`  ${x.title}: ${x.scored} scored, ${x.applied} applied, ${x.replies} replied, ${x.positive} positive, ${x.rejections} rejected`)
  return L.join('\n')
}


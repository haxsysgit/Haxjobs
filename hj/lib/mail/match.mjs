// Plan 011 slice 5: stage 4 of the mail pipeline. Link a message to the one application it is about, or say it
// cannot. One clear match is linked; two close ones, or none, go to the owner's questions. Never a guess.
import { effective } from '../timeline.mjs'

const STOP = new Set(['the', 'and', 'for', 'with', 'of', 'in', 'at', 'to', 'a', 'an', 'role', 'london', 'remote', 'hybrid', 'uk', 'engineer', 'engineering', 'senior', 'junior', 'graduate', 'program', 'programme', 'scheme', 'client'])
const JOB_BOARDS = ['indeed.com', 'linkedin.com', 'totaljobs.com', 'reed.co.uk', 'glassdoor.com', 'cv-library.co.uk']
const REPLY_TO_SENT = new Set(['acknowledged', 'task', 'intro_call', 'interview', 'rejection', 'offer'])
const compact = (s) => (s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '')
const words = (s) => (s ?? '').toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 3 && !STOP.has(w))

/** Names a company goes by: the name before any bracket, and a short name inside one ("LexisNexis Risk Solutions (RELX)"). */
export function companyNames(company) {
  const names = new Set()
  const main = (company ?? '').split('(')[0].replace(/\b(?:ltd|limited|plc|group|inc|llc|the|uk)\b/gi, '').trim()
  if (main) names.add(main.toLowerCase())
  const inner = (company ?? '').match(/\(([^)]+)\)/)?.[1]
  if (inner && !/client/i.test(inner)) names.add(inner.toLowerCase())
  for (const n of [...names]) if (/\.com$/.test(n)) names.add(n.replace(/\.com$/, ''))
  return [...names].filter((n) => compact(n).length >= 3)
}

/** What a posting URL says: the careers system, the board and the job id. */
export function postingKeys(url) {
  const out = { host: '', board: null, job: null }
  let u
  try { u = new URL(url) } catch { return out }
  out.host = u.hostname.toLowerCase()
  const parts = u.pathname.split('/').filter(Boolean)
  if (/ashbyhq\.com$|lever\.co$/.test(out.host)) { out.board = parts[0]?.toLowerCase() ?? null; out.job = parts[1] ?? null }
  else if (/greenhouse\.io$/.test(out.host)) { out.board = parts[0]?.toLowerCase() ?? null; out.job = parts[2] ?? null }
  else if (/myworkdayjobs\.com$/.test(out.host)) { out.board = out.host.split('.')[0]; out.job = u.pathname.match(/_(R[\w-]+?)(?:-\d+)?$/)?.[1] ?? null }
  else if (/pinpointhq\.com$/.test(out.host)) { out.board = out.host.split('.')[0]; out.job = parts.at(-1) ?? null }
  else out.job = null
  return out
}

/**
 * The employer's job number: the one an app_id ends with (five or more digits, or letters then four or more, "va2895";
 * a year is not one), else an Eploy posting URL's /vacancies/<number>/ (OCS 69077).
 */
export function jobNumber(app_id, url) {
  const last = (app_id ?? '').split('-').at(-1)?.toLowerCase() ?? ''
  if (/^\d{5,}$/.test(last) || /^[a-z]{1,3}\d{4,}$/.test(last)) return last
  return (url ?? '').match(/\/vacancies\/(\d{5,})\//)?.[1] ?? null
}

/**
 * The applications a message could be about: every role with a scored or later line, as the timeline stands. Each one
 * carries when it was sent (`sent_ts`: the submitted line's `submitted_time`, else the fill record's time from
 * `filledAt` when it is within the hour before that line, else the line's own time) and the replies already logged
 * (`replies`, kind and message id), so roles of one title at one employer can be told apart (Bidvest Noonan, 2026-11-20).
 */
export function applications(events, { filledAt = {} } = {}) {
  const apps = new Map()
  for (const e of effective(events)) {
    const a = apps.get(e.app_id) ?? { app_id: e.app_id, first_ts: e.ts, submitted: false, sent_ts: null, replies: [] }
    if (e.event === 'role/scored' || e.event === 'application/staged') Object.assign(a, { company: e.company ?? a.company, role: e.role ?? a.role, url: e.url ?? a.url })
    if (e.event === 'application/submitted') {
      a.submitted = true
      const filled = filledAt[e.app_id]
      const nearFill = filled && filled <= e.ts && Date.parse(e.ts) - Date.parse(filled) <= 36e5
      a.sent_ts = e.submitted_time ?? (nearFill ? filled : e.ts)
    }
    if (e.event === 'response/received') a.replies.push({ kind: e.kind, message_id: e.message_id ?? null })
    if (e.event === 'outcome/recorded') a.replies.push({ kind: 'closed', message_id: e.message_id ?? null })
    if (e.ts < a.first_ts) a.first_ts = e.ts
    apps.set(e.app_id, a)
  }
  return [...apps.values()].filter((a) => a.company)
}

/** Scores one application against one message, with the reasons. */
export function score(record, app) {
  const reasons = []
  let points = 0
  const domain = record.from?.domain ?? ''
  const head = `${record.from?.name ?? ''} ${record.subject ?? ''}`.toLowerCase()
  const body = (record.text ?? '').toLowerCase()
  const links = (record.links ?? []).map((l) => l.toLowerCase())
  const keys = postingKeys(app.url)
  if (keys.job && links.some((l) => l.includes(keys.job.toLowerCase()))) { points += 10; reasons.push('the job id is in a link') }
  // The employer's own job number (Mitie 106910 in the app_id, OCS 69077 in the posting URL, Anabas VA2895): in the subject or
  // the text as a whole token it names the role outright (Mitie interview reply, 2026-11-24, left ambiguous without it).
  const ref = jobNumber(app.app_id, app.url)
  if (ref && !(keys.job && links.some((l) => l.includes(keys.job.toLowerCase())))) {
    const token = new RegExp(`(?<![a-z0-9])${ref}(?![a-z0-9])`)
    if (token.test(head) || token.test(body)) { points += 10; reasons.push('the job number is in the message') }
  }
  if (keys.board && links.some((l) => l.includes(`/${keys.board}/`) || l.includes(`${keys.board}.`))) { points += 3; reasons.push('the careers board is in a link') }
  const names = companyNames(app.company)
  const label = domain.split('.').slice(-3).find((x) => x.length > 3 && !['mail', 'email', 'co', 'com'].includes(x)) ?? ''
  if (names.some((n) => (compact(n).length >= 4 && compact(domain).includes(compact(n))) || (compact(n).length >= 3 && label.startsWith(compact(n))))) { points += 6; reasons.push('sent from the company\'s domain') }
  if (names.some((n) => head.includes(n))) { points += 5; reasons.push('the company is named in the sender or subject') }
  else if (names.some((n) => body.includes(n))) { points += 3; reasons.push('the company is named in the text') }
  // A job board that passes the employer's mail on (Indeed, LinkedIn): the same board as the posting counts a little.
  const board = JOB_BOARDS.find((b) => keys.host === b || keys.host.endsWith(`.${b}`))
  if (board && (domain === board || domain.endsWith(`.${board}`))) { points += 2; reasons.push('sent through the job board the role came from') }
  const roleWords = words(app.role)
  // Punctuation differs between a posting and its mail ("Engineer - London" against "Engineer – London"). The whole
  // title counts even when every word in it is short or common ("AI Engineer", found 2026-11-16).
  const plain = (x) => ` ${x.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()} `
  if ((app.role ?? '').length > 6 && plain(`${head} ${body}`).includes(plain(app.role ?? ''))) { points += 4; reasons.push('the role title is in the message') }
  else if (roleWords.length >= 2) {
    const inHead = roleWords.filter((w) => head.includes(w)).length / roleWords.length
    const inAll = roleWords.filter((w) => head.includes(w) || body.includes(w)).length / roleWords.length
    // One telling word ("product") is too little to tell two roles apart (real mail, 2026-11-16).
    if (inHead >= 0.6 || inAll >= 0.8) { points += 3; reasons.push('most of the role title\'s words are in the message') }
    else if (inAll >= 0.4) { points += 1; reasons.push('some of the role title\'s words are in the message') }
  }
  return { app_id: app.app_id, points, reasons }
}

const CLOSES = ['rejection', 'offer', 'closed']
const SAME_STAGE = new Set(['offer', 'interview', 'intro_call', 'task'])
const ACK_BEFORE = 30 * 6e4, ACK_AFTER = 2 * 6e4

/**
 * Roles that tie on the message alone (one title at one employer, the message naming none of them) are told apart by
 * what the timeline knows (owner, 2026-11-26: "this is a problem that comes up mostly when i apply to many similar
 * roles, find a way to hadle it"). An acknowledgement goes to the role sent closest to it, in the 30 minutes before
 * (2 minutes after, for a log written just after the click), not yet acknowledged, when that role is clearly the closest.
 * Any other reply goes to the one tied role still open. Otherwise nothing is guessed.
 */
function tieBreak(record, tied, apps) {
  const byId = new Map(apps.map((a) => [a.app_id, a]))
  const mid = record.message_id ?? `record:${record.id}`
  const had = (s, kinds) => (byId.get(s.app_id)?.replies ?? []).some((x) => kinds.includes(x.kind) && x.message_id !== mid)
  const open = tied.filter((s) => !had(s, CLOSES))
  const kind = record.recognised?.kind
  if (kind === 'acknowledged') {
    const t = Date.parse(record.date)
    const pool = open.filter((s) => !had(s, ['acknowledged']))
      .map((s) => ({ s, sent: Date.parse(byId.get(s.app_id)?.sent_ts ?? '') }))
      .filter((x) => x.sent >= t - ACK_BEFORE && x.sent <= t + ACK_AFTER)
      .map((x) => ({ ...x, d: Math.abs(x.sent - t) })).sort((a, b) => a.d - b.d)
    if (pool.length && (pool.length === 1 || pool[0].d * 2 < pool[1].d)) {
      const secs = Math.round((t - pool[0].sent) / 1e3)
      const when = secs >= 0 ? `sent ${secs < 120 ? `${secs} seconds` : `${Math.round(secs / 60)} minutes`} before the message` : `sent ${-secs} seconds after the message (the log follows the click)`
      return { pick: pool[0].s, how: 'sent_time', reason: `${when}, the closest of ${tied.length} like it not yet acknowledged` }
    }
    return { open }
  }
  if (REPLY_TO_SENT.has(kind) && open.length === 1) return { pick: open[0], how: 'only_open', reason: `the only one of ${tied.length} like it still open`, open }
  // A follow-up to a stage one tied role is already at (an offer's expiry reminder, a second interview message, a task
  // reminder) goes to that role (Mitie's offer reminder, 2026-12-06, was read as 13 open roles and not the one offered).
  if (SAME_STAGE.has(kind)) {
    const atStage = tied.filter((s) => had(s, [kind]))
    if (atStage.length === 1) return { pick: atStage[0], how: 'same_stage', reason: `the only one of ${tied.length} like it already at ${kind === 'intro_call' ? 'intro call' : kind}`, open }
  }
  return { open }
}

/**
 * Links a recognised record to an application. Noise is skipped. Only roles first seen before the message (with a
 * day's grace) are candidates. Returns { status: matched | ambiguous | none | skipped, app_id, points, candidates }; when
 * roles tie, `among` names every one of them still open, `group` the employer when they are all at one, and a match
 * made by telling them apart names its `tie_break`.
 */
export function match(record, apps) {
  const kind = record.recognised?.kind
  if (kind === 'noise' || kind === 'about_you') return { status: 'skipped', app_id: null, points: 0, candidates: [] }
  const before = new Date(Date.parse(record.date) + 864e5).toISOString()
  // A reply is about an application that was sent; a role only scored has nobody to reply (Lendable, 2026-11-16).
  const sentOnly = REPLY_TO_SENT.has(kind)
  const scored = apps.filter((a) => a.first_ts <= before && (!sentOnly || a.submitted)).map((a) => score(record, a)).filter((s) => s.points > 0)
    .sort((a, b) => b.points - a.points)
  const [best, next] = scored
  const candidates = scored.slice(0, 3)
  if (!best || best.points < 5) return { status: 'none', app_id: null, points: best?.points ?? 0, candidates }
  if (next && best.points - next.points < 3) {
    const tied = scored.filter((s) => best.points - s.points < 3)
    const t = tieBreak(record, tied, apps)
    const among = (t.open ?? tied).map((s) => s.app_id)
    if (t.pick) return { status: 'matched', app_id: t.pick.app_id, points: t.pick.points, reasons: [...t.pick.reasons, t.reason], tie_break: t.how, among: tied.map((s) => s.app_id), candidates }
    const companies = new Set(tied.map((s) => apps.find((a) => a.app_id === s.app_id)?.company))
    return { status: 'ambiguous', app_id: null, points: best.points, candidates, among, ...(companies.size === 1 ? { group: [...companies][0] } : {}) }
  }
  return { status: 'matched', app_id: best.app_id, points: best.points, reasons: best.reasons, candidates }
}

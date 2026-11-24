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

/** The applications a message could be about: every role with a scored or later line, as the timeline stands. */
export function applications(events) {
  const apps = new Map()
  for (const e of effective(events)) {
    const a = apps.get(e.app_id) ?? { app_id: e.app_id, first_ts: e.ts, submitted: false }
    if (e.event === 'role/scored' || e.event === 'application/staged') Object.assign(a, { company: e.company ?? a.company, role: e.role ?? a.role, url: e.url ?? a.url })
    if (e.event === 'application/submitted') a.submitted = true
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

/**
 * Links a recognised record to an application. Noise is skipped. Only roles first seen before the message (with a
 * day's grace) are candidates. Returns { status: matched | ambiguous | none | skipped, app_id, points, candidates }.
 */
export function match(record, apps) {
  const kind = record.recognised?.kind
  if (kind === 'noise') return { status: 'skipped', app_id: null, points: 0, candidates: [] }
  const before = new Date(Date.parse(record.date) + 864e5).toISOString()
  // A reply is about an application that was sent; a role only scored has nobody to reply (Lendable, 2026-11-16).
  const sentOnly = REPLY_TO_SENT.has(kind)
  const scored = apps.filter((a) => a.first_ts <= before && (!sentOnly || a.submitted)).map((a) => score(record, a)).filter((s) => s.points > 0)
    .sort((a, b) => b.points - a.points)
  const [best, next] = scored
  const candidates = scored.slice(0, 3)
  if (!best || best.points < 5) return { status: 'none', app_id: null, points: best?.points ?? 0, candidates }
  if (next && best.points - next.points < 3) return { status: 'ambiguous', app_id: null, points: best.points, candidates }
  return { status: 'matched', app_id: best.app_id, points: best.points, reasons: best.reasons, candidates }
}

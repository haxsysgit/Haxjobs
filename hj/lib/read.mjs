// Plan 025 slice 1: the read, Hax's understanding of the person and the route it recommends.
//
// The read is data in the person's folder (read.json), versioned by that folder's own git history.
// It is written only through `hj read set` and agreed only through `hj read agree`; every write is a
// new revision. Every sentence about the person names the model path it rests on, the search names
// the person's own employment profiles, and the claims the person rules forbid in outgoing text
// (the word "visa", a date, an em dash) are refused before anything is written.
//
//   readShow(root)                the read, or null
//   readSet(root, read, opts)     validate and write the next revision; dryRun writes nothing
//   readAgree(root, opts)         the person's agreement, and the corrections it keeps
//   diffRead(before, after)       the field paths that changed between two revisions
//   asReadText(read)              the read as short text, for the CLI and the screen
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { display, paths } from './root.mjs'
import { loadModel } from './model.mjs'
import { loadProfiles, profileOf } from './profile.mjs'
import { mayGoOut, resolve } from '../model/lib/objects.mjs'
import { commitAll } from './git.mjs'
import { withLock } from './lock.mjs'
import { effective, readTimeline } from './timeline.mjs'
import { POSITIVE, inboxIndex, sentRows } from './report.mjs'
import { state as onboardingState } from './onboard.mjs'

export const FILE = 'read.json'
export const SCHEMA = 'haxjobs.read/1'
export const ROLES = ['person', 'market', 'route']
export const KEYS = ['schema', 'revision', 'written', 'model_revision', 'headline', 'situation', 'needs_now', 'route', 'search', 'would_change', 'voices', 'agreed']
const CLAIM_KEYS = ['text', 'cites', 'inferred']
const ROUTE_KEYS = ['step', 'aim', 'why', 'evidence', 'until', 'inferred']
const SEARCH_KEYS = ['profiles', 'titles', 'places']
const VOICE_KEYS = ['person', 'market', 'route', 'raised', 'missing']
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const isText = (v) => typeof v === 'string' && v.trim() !== ''
const textList = (v) => Array.isArray(v) && v.every(isText)

export const file = (root) => join(root, FILE)
const iso = (now) => new Date(now).toISOString()

/** The read as it stands, or null when none has been written. Throws on a file that cannot be trusted. */
export function readShow(root) {
  const f = file(root)
  if (!existsSync(f)) return null
  let raw
  try {
    raw = JSON.parse(readFileSync(f, 'utf8').replace(/^\uFEFF/, ''))
  } catch (err) {
    throw new Error(`hj: ${display(root, f)} is not valid JSON (${err.message})`)
  }
  if (!isObj(raw)) throw new Error(`hj: ${display(root, f)} must hold a JSON object`)
  if (raw.schema !== SCHEMA) throw new Error(`hj: ${display(root, f)} is not a read (schema must be "${SCHEMA}", got ${JSON.stringify(raw.schema)})`)
  if (!Number.isInteger(raw.revision) || raw.revision < 1) throw new Error(`hj: ${display(root, f)} has no whole-number revision`)
  return raw
}

/** Every problem with one read, each naming the item to fix; an empty list means it may be written. */
export function checkRead(read, { model, profiles = null, rules = null } = {}) {
  const p = []
  if (!isObj(read)) return ['the read must be a JSON object']
  for (const k of Object.keys(read)) if (!KEYS.includes(k)) p.push(`the read has "${k}"; it may have ${KEYS.join(', ')}`)
  if (read.schema !== SCHEMA) p.push(`schema must be "${SCHEMA}", got ${JSON.stringify(read.schema)}`)
  if (!Number.isInteger(read.revision) || read.revision < 1) p.push('revision must be a whole number from 1')
  if (typeof read.written !== 'string' || !ISO.test(read.written)) p.push('written must be a UTC time like 2026-12-12T09:00:00.000Z')
  if (read.model_revision !== undefined && !Number.isInteger(read.model_revision)) p.push('model_revision must be the model revision the read rests on, a whole number')
  if (!isText(read.headline)) p.push('headline must be one sentence, never empty')
  else if (read.headline.length > 400) p.push('headline is longer than 400 characters; it is one sentence')
  else if (read.headline.includes('\n')) p.push('headline must be one line')

  const claims = (name, { needsCite = true } = {}) => {
    if (!Array.isArray(read[name])) { p.push(`${name} must be a list`); return }
    for (const [i, x] of read[name].entries()) {
      const at = `${name}[${i}]`
      if (!isObj(x)) { p.push(`${at} must be an object with text, cites and maybe inferred`); continue }
      for (const k of Object.keys(x)) if (!CLAIM_KEYS.includes(k)) p.push(`${at} has "${k}"; it may have ${CLAIM_KEYS.join(', ')}`)
      if (!isText(x.text)) p.push(`${at}.text must be a sentence`)
      if (x.inferred !== undefined && typeof x.inferred !== 'boolean') p.push(`${at}.inferred must be true or false`)
      if (!Array.isArray(x.cites) || x.cites.some((c) => !isText(c))) { p.push(`${at}.cites must be a list of model paths`); continue }
      // Claim rules (AGENTS.md): a statement about the person names the model path it rests on; an inference says so.
      if (needsCite && !x.cites.length && x.inferred !== true) p.push(`${at}.cites is empty: a statement about the person names its model path, or is marked inferred`)
      for (const cite of x.cites) {
        // A decision in the person's own pack (rules.md) is cited by its number: rules/28.
        const rule = /^rules\/(\d+(?:\.\d+)?)$/.exec(cite)
        if (rule) {
          if (!rules) p.push(`${at}.cites names ${cite}, and the person's rules cannot be read`)
          else if (!rules.has(rule[1])) p.push(`${at}.cites names ${cite}, which is not a numbered decision in the person's rules`)
          continue
        }
        if (!model) { p.push(`${at}.cites named ${cite}, and the model cannot be read`); continue }
        const r = resolve(model, cite)
        if (!r.ok) { p.push(`${at}.cites names ${cite}: ${r.error}`); continue }
        const no = mayGoOut(r.meta)
        if (no) p.push(`${at}.cites names ${cite}, which ${no}, so the read cannot rest a sentence on it`)
        else if (r.meta.usage === 'form_only') p.push(`${at}.cites names ${cite}, which is form_only, so the read cannot rest a sentence on it`)
      }
    }
  }
  claims('situation')
  claims('needs_now')

  if (!Array.isArray(read.route) || read.route.length === 0) p.push('route must be a list of at least one step')
  else for (const [i, x] of read.route.entries()) {
    const at = `route[${i}]`
    if (!isObj(x)) { p.push(`${at} must be an object with step, aim, why, evidence and maybe until`); continue }
    for (const k of Object.keys(x)) if (!ROUTE_KEYS.includes(k)) p.push(`${at} has "${k}"; it may have ${ROUTE_KEYS.join(', ')}`)
    if (x.step !== i + 1) p.push(`${at}.step must be ${i + 1} (the steps are numbered in order)`)
    if (!isText(x.aim)) p.push(`${at}.aim must be the role or move the step aims at`)
    if (!isText(x.why)) p.push(`${at}.why must say why this step`)
    if (!Array.isArray(x.evidence) || x.evidence.some((e) => !isText(e))) p.push(`${at}.evidence must be a list of the evidence it rests on`)
    if (x.until !== undefined && x.until !== null && !isText(x.until)) p.push(`${at}.until must be text such as "first offer or 6 weeks"`)
    if (x.inferred !== undefined && typeof x.inferred !== 'boolean') p.push(`${at}.inferred must be true or false`)
  }

  if (!isObj(read.search)) p.push(`search must be an object with ${SEARCH_KEYS.join(', ')}`)
  else {
    for (const k of Object.keys(read.search)) if (!SEARCH_KEYS.includes(k)) p.push(`search has "${k}"; it may have ${SEARCH_KEYS.join(', ')}`)
    for (const k of SEARCH_KEYS) if (!textList(read.search[k] ?? [])) p.push(`search.${k} must be a list of words`)
    const wanted = Array.isArray(read.search.profiles) ? read.search.profiles : []
    if (wanted.length) {
      if (!profiles) p.push(`search.profiles names ${wanted.join(', ')}, but the person has no profiles file yet; keep the profiles empty until their direction is set`)
      else {
        const known = profiles.profiles.map((x) => x.id)
        for (const id of wanted) if (!known.includes(id)) p.push(`search.profiles names ${id}, which is not in the person's profiles (${known.join(', ')})`)
      }
    }
  }

  if (!textList(read.would_change ?? [])) p.push('would_change must be a list of sentences')
  if (read.voices !== undefined) {
    if (!isObj(read.voices)) p.push('voices must be an object with person, market, route, raised and maybe missing')
    else {
      for (const k of Object.keys(read.voices)) if (!VOICE_KEYS.includes(k)) p.push(`voices has "${k}"; it may have ${VOICE_KEYS.join(', ')}`)
      for (const role of ROLES) if (read.voices[role] !== null && read.voices[role] !== undefined && !isText(read.voices[role])) p.push(`voices.${role} must be a summary or null`)
      if (!textList(read.voices.raised ?? [])) p.push('voices.raised must be a list of sentences')
      if (read.voices.missing !== undefined && !(Array.isArray(read.voices.missing) && read.voices.missing.every((x) => ROLES.includes(x)))) p.push(`voices.missing must name roles from ${ROLES.join(', ')}`)
    }
  }
  if (read.agreed !== undefined) {
    if (!isObj(read.agreed)) p.push('agreed must be an object with by, at and corrections')
    else {
      if (read.agreed.by !== null && read.agreed.by !== 'person') p.push('agreed.by must be "person" or null')
      if (read.agreed.at !== null && (typeof read.agreed.at !== 'string' || !ISO.test(read.agreed.at))) p.push('agreed.at must be a UTC time or null')
      if (!textList(read.agreed.corrections ?? [])) p.push('agreed.corrections must be a list of the person\'s words')
    }
  }

  // The read is internal, but the person sees it: nothing their rules forbid in outgoing text.
  const shown = readTextStrings(read)
  for (const [at, text] of shown) {
    if (/\bvisa\b/i.test(text)) p.push(`${at} says "visa": the read never carries that word (person rules, Right to work)`)
    if (/\b(?:19|20)\d{2}\b/.test(text)) p.push(`${at} names a year: no dates in prose (person rules, Voice)`)
    if (text.includes('—')) p.push(`${at} has an em dash: house style has none`)
  }
  return p
}

/** Every string the person reads, with where it is, for the text checks. */
function readTextStrings(read) {
  const out = [['headline', read.headline ?? '']]
  for (const name of ['situation', 'needs_now']) for (const [i, x] of (Array.isArray(read[name]) ? read[name].entries() : [])) out.push([`${name}[${i}].text`, x?.text ?? ''])
  for (const [i, x] of (Array.isArray(read.route) ? read.route.entries() : [])) {
    out.push([`route[${i}].aim`, x?.aim ?? ''], [`route[${i}].why`, x?.why ?? ''])
    if (x?.until) out.push([`route[${i}].until`, String(x.until)])
  }
  for (const [i, t] of (Array.isArray(read.would_change) ? read.would_change.entries() : [])) out.push([`would_change[${i}]`, t])
  if (isObj(read.voices)) {
    for (const role of ROLES) if (typeof read.voices[role] === 'string') out.push([`voices.${role}`, read.voices[role]])
    for (const [i, t] of (Array.isArray(read.voices.raised) ? read.voices.raised.entries() : [])) out.push([`voices.raised[${i}]`, t])
  }
  return out
}

/** The field paths that changed between two revisions; ['first read'] when there was none before. */
export function diffRead(before, after) {
  if (!before) return ['first read']
  const out = []
  const walk = (at, a, b) => {
    if (JSON.stringify(a) === JSON.stringify(b)) return
    if (isObj(a) && isObj(b)) {
      for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) walk(`${at}.${k}`, a[k], b[k])
      return
    }
    if (Array.isArray(a) && Array.isArray(b)) {
      for (let i = 0; i < Math.max(a.length, b.length); i++) walk(`${at}[${i}]`, a[i], b[i])
      return
    }
    out.push(at)
  }
  for (const k of ['headline', 'situation', 'needs_now', 'route', 'search', 'would_change', 'voices', 'agreed']) walk(k, before[k], after[k])
  return out
}

function profilesFor(root) {
  const f = paths(root).profiles
  return f && existsSync(f) ? loadProfiles(root) : null
}

function writeRead(root, read) {
  const f = file(root)
  withLock(f, () => {
    const tmp = `${f}.tmp`
    writeFileSync(tmp, `${JSON.stringify(read, null, 2)}\n`)
    renameSync(tmp, f)
  })
  return f
}

/** The numbered standing decisions in the person's rules file ("28. **...**"), as a set of their numbers. */
export function rulesFor(root) {
  try {
    const p = paths(root).personRules
    if (!p) return null
    const file = p.startsWith('/') ? p : join(root, p)
    if (!existsSync(file)) return null
    return new Set([...readFileSync(file, 'utf8').matchAll(/^(\d+(?:\.\d+)?)\. \*\*/gm)].map((m) => m[1]))
  } catch { return null }
}

/**
 * Writes the next revision of the read. The caller supplies what the person sees; `revision`, `written`
 * and `agreed` are the read's own (a new revision is never agreed until the person says so).
 * Returns { ok, revision, written, read, changed, file, commit }.
 */
export function readSet(root, read, { by = null, model = null, reason = null, dryRun = false, now = new Date() } = {}) {
  if (!['agent', 'owner'].includes(by)) throw new Error('read: by must be "agent" or "owner"')
  if (!isText(model)) throw new Error('read: model must name the agent model (for example deepseek-flash)')
  if (!isObj(read)) throw new Error('read: the read must be a JSON object')
  for (const k of Object.keys(read)) if (!KEYS.includes(k)) throw new Error(`read: the read has "${k}"; it may have ${KEYS.join(', ')}`)
  if (read.schema !== undefined && read.schema !== SCHEMA) throw new Error(`read: schema must be "${SCHEMA}", got ${JSON.stringify(read.schema)}`)
  const before = readShow(root)
  const modelData = loadModel(root)
  const profiles = profilesFor(root)
  const out = {
    schema: SCHEMA,
    revision: (before?.revision ?? 0) + 1,
    written: iso(now),
    model_revision: modelData.revision,
    headline: typeof read?.headline === 'string' ? read.headline.trim() : read?.headline,
    situation: read?.situation ?? [],
    needs_now: read?.needs_now ?? [],
    route: read?.route ?? [],
    search: {
      profiles: read?.search?.profiles ?? [],
      titles: read?.search?.titles ?? [],
      places: read?.search?.places ?? [],
    },
    would_change: read?.would_change ?? [],
    voices: read?.voices ?? { person: null, market: null, route: null, raised: [] },
    agreed: { by: null, at: null, corrections: [] },
  }
  // A supplied revision or written time is the read's own, not the caller's: a stale file must not walk it back.
  if (read?.revision !== undefined && read.revision !== out.revision) {
    // Only a mismatch in the past is a mistake; a caller that echoes the next revision is fine.
    if (!(Number.isInteger(read.revision) && read.revision <= out.revision)) throw new Error(`read: revision is the read's own; the next one is ${out.revision}`)
  }
  const problems = checkRead(out, { model: modelData, profiles, rules: rulesFor(root) })
  if (problems.length) throw new Error(`read: ${problems.length} problem(s):\n- ${problems.join('\n- ')}`)
  const changed = diffRead(before, out)
  if (dryRun) return { ok: true, dry_run: true, revision: out.revision, written: out.written, read: out, changed, file: display(root, file(root)), commit: null, reason }
  writeRead(root, out)
  const commit = commitAll(root, 'read set', `r${out.revision}`)
  return { ok: true, revision: out.revision, written: out.written, read: out, changed, file: display(root, file(root)), commit, reason }
}

/**
 * The person's agreement to the read as it stands, with the corrections in their own words.
 * A new revision: everything Hax does afterwards follows an agreed read.
 */
export function readAgree(root, { corrections = [], model = null, reason = null, dryRun = false, now = new Date() } = {}) {
  const before = readShow(root)
  if (!before) throw new Error('read: there is no read to agree yet; Hax writes one with hj read set')
  if (!Array.isArray(corrections) || corrections.some((c) => !isText(c))) throw new Error('read agree: corrections must be the person\'s words, one sentence each')
  const at = iso(now)
  const out = {
    ...before,
    revision: before.revision + 1,
    written: at,
    agreed: { by: 'person', at, corrections: corrections.map((c) => c.trim()) },
  }
  const changed = diffRead(before, out)
  if (dryRun) return { ok: true, dry_run: true, revision: out.revision, read: out, changed, file: display(root, file(root)), commit: null, reason }
  writeRead(root, out)
  const commit = commitAll(root, 'read agree', `r${out.revision}`)
  return { ok: true, revision: out.revision, read: out, changed, file: display(root, file(root)), commit, reason }
}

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
 * What the person's own campaign already knows, for the market subagent (Plan 025 slice 2): the roles it has seen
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
      if (e.outcome === 'offer') r.positive = true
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
  const sent = profiles ? sentRows(eff, { profileOf: (x) => profileOf(profiles, x), inbox }) : []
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
    schema: 'haxjobs.read.market/1',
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

/**
 * Merge the three subagents' drafts into one read (Plan 025 slice 3). Pure: it reads the drafts and writes nothing.
 * Each draft is { role, ok, summary, raised, ... }; the person adds headline, situation, needs_now and would_change,
 * the market adds evidence, and the route adds route, search and would_change. A draft that failed, timed out or was
 * never supplied is named in `missing`, and the read is made from the others. A route step with no evidence of its
 * own takes the market's, marked as such. Returns { read, raised, missing }.
 */
export function mergeVoices(drafts = {}) {
  const input = isObj(drafts) ? drafts : {}
  const missing = ROLES.filter((role) => !isObj(input[role]) || input[role].ok === false || Boolean(input[role].error))
  const draft = (role) => (missing.includes(role) ? {} : input[role])
  const person = draft('person'), market = draft('market'), route = draft('route')

  const raised = []
  for (const role of ROLES) for (const x of draft(role).raised ?? []) if (isText(x)) raised.push(`${role}: ${x}`)

  const would = []
  for (const role of ROLES) for (const x of draft(role).would_change ?? []) if (isText(x)) would.push(x)

  const marketEvidence = [...(market.evidence ?? [])].filter(isText)
    .map((x) => (/^(?:market|person|timeline|model|source):/.test(x) ? x : `market: ${x}`))
  const steps = (Array.isArray(route.route) ? route.route : []).map((step, i) => {
    const evidence = Array.isArray(step?.evidence) ? step.evidence.filter(isText) : []
    return { ...step, step: i + 1, evidence: evidence.length ? evidence : marketEvidence.slice(0, 3) }
  })

  const summary = (role) => {
    const x = draft(role)
    if (isText(x.summary)) return x.summary.trim()
    if (isText(x.headline)) return x.headline.trim()
    return null
  }
  const voices = {
    person: summary('person'),
    market: summary('market'),
    route: summary('route'),
    raised,
    ...(missing.length ? { missing } : {}),
  }
  const read = {
    schema: SCHEMA,
    headline: String(person.headline ?? route.headline ?? market.headline ?? '').trim(),
    situation: Array.isArray(person.situation) ? person.situation : [],
    needs_now: Array.isArray(person.needs_now) ? person.needs_now : [],
    route: steps,
    search: isObj(route.search) ? { profiles: route.search.profiles ?? [], titles: route.search.titles ?? [], places: route.search.places ?? [] } : { profiles: [], titles: [], places: [] },
    would_change: [...new Set(would)],
    voices,
    agreed: { by: null, at: null, corrections: [] },
  }
  return { read, raised, missing }
}

/** The merged read as short text: the three voices, the route, what was raised, and what is missing. */
export function asMergedText({ read, raised = [], missing = [] }) {
  const L = ['Merged read from the three voices; nothing written.', `Headline: ${read.headline || '(none yet)'}`, 'Route:']
  if (!read.route.length) L.push('  (no route yet: the route voice is missing or gave none)')
  for (const s of read.route) {
    L.push(`${s.step}. ${s.aim}${s.until ? ` (until ${s.until})` : ''}`)
    L.push(`   why: ${s.why}`)
    if (s.evidence?.length) L.push(`   evidence: ${s.evidence.join('; ')}`)
  }
  for (const role of ROLES) L.push(`${role}: ${read.voices[role] ?? 'missing'}`)
  if (missing.length) L.push(`Missing voices: ${missing.join(', ')}`)
  if (raised.length) { L.push('Raised outside their roles:'); for (const x of raised) L.push(`- ${x}`) }
  L.push('Review it, settle any disagreement, then write it: hj read set --file <read.json> --model <id>.')
  return L.join('\n')
}

export const DUE_SUBMITTED = 10
export const DUE_REJECTIONS = 5

/**
 * Whether the read is out of date, and why (Plan 025 slice 4): after onboarding finishes with no read, after 10 new
 * applications since the last revision, after 5 rejections in the same employment profile, when the person changes a
 * preference, or when they ask. Read-only; `hj brief` and `hj next` name it.
 */
export function readDue(root, { now = new Date(), asked = false } = {}) {
  const read = readShow(root)
  const onboard = onboardingState(root)
  const reasons = []
  if (!read && onboard === 'done') reasons.push({ kind: 'no_read', message: 'the first session is done and there is no read yet' })
  if (read) {
    const since = Date.parse(read.written)
    if (!Number.isFinite(since)) throw new Error('read: written is not a time')
    const p = paths(root)
    const eff = effective(readTimeline(p.timeline).events)
    const submitted = eff.filter((e) => e.event === 'application/submitted' && Date.parse(e.ts) > since)
    if (submitted.length >= DUE_SUBMITTED) {
      reasons.push({ kind: 'submitted', count: submitted.length, message: `${submitted.length} applications sent since the last read` })
    }

    // A rejection counted once per role, in the employment profile the role was scored under.
    const lineByApp = new Map()
    for (const e of eff) if (e.event === 'role/scored' || e.event === 'application/staged') lineByApp.set(e.app_id, e)
    let profiles = null
    try { profiles = profilesFor(root) } catch { profiles = null }
    const profileOfApp = (app) => {
      const line = lineByApp.get(app)
      if (!profiles || !line) return profiles ? 'unknown' : null
      return profileOf(profiles, { profile: line.profile ?? null, track: line.track ?? null, role: line.role ?? '' }).profile ?? 'unknown'
    }
    const rejected = new Map()
    for (const e of eff) {
      const isRejection = (e.event === 'response/received' && e.kind === 'rejection') || (e.event === 'outcome/recorded' && e.outcome === 'rejection')
      if (!isRejection || !(Date.parse(e.ts) > since)) continue
      const key = profileOfApp(e.app_id) ?? 'unknown'
      rejected.set(key, (rejected.get(key) ?? new Set()).add(e.app_id))
    }
    for (const [profile, apps] of rejected) {
      if (apps.size >= DUE_REJECTIONS) reasons.push({ kind: 'rejections', profile, count: apps.size, message: `${apps.size} rejections in ${profile} since the last read` })
    }

    // A preference the person changed after the read. The read names the model revision it rests on; a read written
    // before that field existed falls back to a change dated after its day (the model's own log is whole days).
    const changes = join(p.modelSources, 'CHANGES.jsonl')
    if (existsSync(changes)) {
      const day = read.written.slice(0, 10)
      const changed = []
      for (const line of readFileSync(changes, 'utf8').split('\n')) {
        if (!line.trim()) continue
        let c
        try { c = JSON.parse(line) } catch { continue }
        if (!Array.isArray(c.paths)) continue
        const after = Number.isInteger(read.model_revision) ? Number.isInteger(c.revision) && c.revision > read.model_revision : typeof c.date === 'string' && c.date > day
        if (!after) continue
        for (const path of c.paths) if (String(path).startsWith('preference/')) changed.push(path)
      }
      if (changed.length) {
        const unique = [...new Set(changed)]
        reasons.push({ kind: 'preference', paths: unique, message: `the person changed a preference (${unique.join(', ')}) since the last read` })
      }
    }
  }
  if (asked) reasons.push({ kind: 'asked', message: 'the person asked for the read' })
  return {
    due: reasons.length > 0,
    at: new Date(now).toISOString(),
    read: read ? { revision: read.revision, written: read.written, agreed: read.agreed?.by ?? null } : null,
    onboarding: onboard,
    reasons,
  }
}

/** The due answer as short text, for the CLI and the brief. */
export function asDueText(r) {
  if (!r.due) return `The read is not due.${r.read ? ` Revision ${r.read.revision}, written ${r.read.written}${r.read.agreed === 'person' ? ', agreed by the person' : ', not agreed yet'}.` : ''}`
  return ['The read is due:', ...r.reasons.map((x) => `- ${x.message}`)].join('\n')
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

/** The read as short text, for a person to read on screen and for the CLI. */
export function asReadText(r) {  if (!r) return 'No read yet: Hax writes one with the understand skill, then hj read set.'
  const L = [`Read r${r.revision}, written ${r.written}${r.model_revision !== undefined ? `, from model revision ${r.model_revision}` : ''}`, `Headline: ${r.headline}`]
  if (r.situation.length) { L.push('Situation:'); for (const x of r.situation) L.push(`- ${x.text}${x.cites.length ? ` [${x.cites.join(', ')}]` : x.inferred ? ' [inferred]' : ''}`) }
  if (r.needs_now.length) { L.push('Needs now:'); for (const x of r.needs_now) L.push(`- ${x.text}${x.inferred ? ' [inferred]' : ''}`) }
  L.push('Route:')
  for (const s of r.route) {
    L.push(`${s.step}. ${s.aim}${s.until ? ` (until ${s.until})` : ''}`)
    L.push(`   why: ${s.why}`)
    if (s.evidence.length) L.push(`   evidence: ${s.evidence.join('; ')}`)
  }
  const s = r.search
  L.push(`Search: profiles ${s.profiles.join(', ') || 'none yet'}; titles ${s.titles.join(', ') || 'none yet'}; places ${s.places.join(', ') || 'none yet'}`)
  if (r.would_change.length) { L.push('Would change the read:'); for (const x of r.would_change) L.push(`- ${x}`) }
  if (r.voices) {
    L.push(`Voices: person ${r.voices.person ?? 'missing'}; market ${r.voices.market ?? 'missing'}; route ${r.voices.route ?? 'missing'}`)
    if (r.voices.missing?.length) L.push(`Missing voices: ${r.voices.missing.join(', ')}`)
    if (r.voices.raised?.length) { L.push('Raised outside their role:'); for (const x of r.voices.raised) L.push(`- ${x}`) }
  }
  L.push(r.agreed.by ? `Agreed by the person, ${r.agreed.at}${r.agreed.corrections.length ? `; corrections: ${r.agreed.corrections.join(' | ')}` : ''}` : 'Not agreed yet: the person reads it and agrees or corrects it.')
  return L.join('\n')
}

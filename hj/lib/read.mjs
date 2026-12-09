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
import { loadProfiles } from './profile.mjs'
import { mayGoOut, resolve } from '../model/lib/objects.mjs'
import { commitAll } from './git.mjs'
import { withLock } from './lock.mjs'

export const FILE = 'read.json'
export const SCHEMA = 'haxjobs.read/1'
export const ROLES = ['person', 'market', 'route']
export const KEYS = ['schema', 'revision', 'written', 'headline', 'situation', 'needs_now', 'route', 'search', 'would_change', 'voices', 'agreed']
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
export function checkRead(read, { model, profiles = null } = {}) {
  const p = []
  if (!isObj(read)) return ['the read must be a JSON object']
  for (const k of Object.keys(read)) if (!KEYS.includes(k)) p.push(`the read has "${k}"; it may have ${KEYS.join(', ')}`)
  if (read.schema !== SCHEMA) p.push(`schema must be "${SCHEMA}", got ${JSON.stringify(read.schema)}`)
  if (!Number.isInteger(read.revision) || read.revision < 1) p.push('revision must be a whole number from 1')
  if (typeof read.written !== 'string' || !ISO.test(read.written)) p.push('written must be a UTC time like 2026-12-12T09:00:00.000Z')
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
      // needs_now may say what the person needs now without a model path (Plan 025's own shape, cites: []).
      if (needsCite && !x.cites.length && x.inferred !== true) p.push(`${at}.cites is empty: a statement about the person names its model path, or is marked inferred`)
      for (const cite of x.cites) {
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
  claims('needs_now', { needsCite: false })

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
  const problems = checkRead(out, { model: modelData, profiles })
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

/** The read as short text, for a person to read on screen and for the CLI. */
export function asReadText(r) {
  if (!r) return 'No read yet: Hax writes one with the understand skill, then hj read set.'
  const L = [`Read r${r.revision}, written ${r.written}`, `Headline: ${r.headline}`]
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

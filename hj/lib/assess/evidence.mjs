// Plan 015 slice 8: the bridge, the person's evidence against the role's requirements and duties.
//
// The agent matches each requirement and duty to the person's model paths. Code checks every text is one of the facts',
// every cite exists and may go out, the floor reading, and computes each profile's coverage; the profile route only breaks
// a tie. Plan 037 S0: a certain class picks the pool kind, while an uncertain, gig or scam class follows a clear route
// pick and otherwise considers both pools; a profile whose kind contradicts a clear route pick is refused. fit.json is
// written from the record, in the shape the draft skill reads today.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { CODE_ROOT } from '../code.mjs'
import { paths } from '../root.mjs'
import { loadProfiles, route } from '../profile.mjs'
import { loadModel } from '../model.mjs'
import { resolve, mayGoOut } from '../../model/lib/objects.mjs'
import { withLock } from '../lock.mjs'
import { writeRecord, readChain, requireStep } from './records.mjs'
import { normalise } from './facts.mjs'

const FLOOR = JSON.parse(readFileSync(join(CODE_ROOT, 'hj', 'data', 'assess', 'floor.json'), 'utf8'))
const STATES = new Set(['met', 'partial', 'missing'])

/** The evidence input, as the tool shows it. */
export const EVIDENCE_INPUT = Object.freeze({
  type: 'object', required: ['requirements'],
  properties: { requirements: {
    type: 'array', description: 'One list with an entry for every requirement and then every duty in the facts, each once. Duties go in this list too',
    items: { type: 'object', required: ['text'], properties: {
      text: { type: 'string', description: 'The same words as in the facts' },
      state: { description: 'Needed for a requirement', oneOf: [{ type: 'string', enum: [...STATES] }, { type: 'null' }] },
      cites: { type: ['array', 'null'], description: 'Where the record shows it, such as achievement/reporting#reports. Needed for met and partial', items: { type: 'string' } },
      missing: { type: ['string', 'null'], description: 'What is not there, in a sentence. Needed for partial and missing' },
      floor: { type: ['boolean', 'null'], description: 'True for a basic everyone who applies would have' },
    } },
  } },
})
const wordRe = (w) => new RegExp('(?:^|[^a-z])' + String(w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![a-z])', 'i')

function skillWords(model) {
  const out = []
  for (const [id, o] of Object.entries(model.objects ?? {})) {
    if (!id.startsWith('skill/')) continue
    for (const w of [o.values?.name, ...(o.values?.aliases ?? [])].filter(Boolean)) out.push(normalise(w))
  }
  return out
}

/** True when a requirement names a floor phrase and no model skill or technical word. */
export function isFloor(text, model, skills = skillWords(model)) {
  const t = normalise(text)
  if (!FLOOR.phrases.some((p) => t.includes(normalise(p)))) return false
  if (skills.some((s) => s && wordRe(s).test(t))) return false
  if (FLOOR.technical.some((p) => wordRe(normalise(p)).test(t))) return false
  return true
}

function ownerOf(r) {
  if (r.kind === 'detail') return r.object?.values?.of ?? r.id
  return r.id
}

function themesOf(r) {
  const out = []
  if (r.kind === 'detail') { for (const t of r.value?.themes ?? []) if (!out.includes(t)) out.push(t) }
  else for (const d of r.object?.values?.details ?? []) for (const t of d?.themes ?? []) if (!out.includes(t)) out.push(t)
  return out
}

function expected(facts) {
  return [
    ...(facts.requirements ?? []).map((x) => ({ ...x, kind: 'requirement' })),
    ...(facts.duties ?? []).map((x) => ({ ...x, kind: 'duty' })),
  ]
}

// Plan 037 S0: the profile kind the evidence considers. A certain class fixes the kind: career reads the office
// profiles, operator and hands-on read the hands-on ones. The other classes (uncertain, gig, scam) carry no kind, so a
// clear route pick decides; otherwise both pools are considered and coverage decides, with the route ranking and office
// first breaking ties. A profile whose kind contradicts a clear route pick is never written to evidence.
const CLASS_KIND = Object.freeze({ career: 'office', operator: 'hands_on', 'hands-on': 'hands_on' })
const KIND_WORD = Object.freeze({ office: 'office', hands_on: 'hands-on' })
// A route pick is clear when it is not a close call, has at least a full title match behind it (TITLE_EXACT = 6 in
// profile.mjs), and the routed kind scores at least twice the best score of the other kind. On the saved roles this
// marks the two clear disagreements (Anabas cleaning 12 against software 2.5; Humanoid operator 33 against office 6.5)
// and leaves the close or weak ones alone (Mitie 4-3, Lilt 11-9.5, Prolific 8.5-7.5, Serco 3.5-3, Staffline 6-3.5).
const CLEAR_MIN_SCORE = 6
const CLEAR_RATIO = 2

/**
 * The route's pick with its kind and how clearly the routed kind leads across both pools: { ...route, pickKind,
 * pickScore, kindScores, otherKind, otherScore, clear }.
 */
export function routeKind(loaded, { title = '', text = '' } = {}) {
  const r = route(loaded, { title, text })
  const kindOf = (id) => loaded.profiles.find((p) => p.id === id)?.kind ?? null
  const pickKind = r.pick ? kindOf(r.pick) : null
  const kindScores = { office: 0, hands_on: 0 }
  for (const x of r.ranked) if (x.kind in kindScores) kindScores[x.kind] = Math.max(kindScores[x.kind], x.score)
  const pickScore = pickKind ? kindScores[pickKind] : 0
  const otherKind = pickKind === 'office' ? 'hands_on' : pickKind === 'hands_on' ? 'office' : null
  const otherScore = otherKind ? kindScores[otherKind] : 0
  const clear = Boolean(pickKind && !r.close && pickScore >= CLEAR_MIN_SCORE && otherScore * CLEAR_RATIO <= pickScore)
  return { ...r, pickKind, pickScore, kindScores, otherKind, otherScore, clear }
}

/** The pool kind for a class and a route: a certain class fixes it, otherwise a clear route pick does; null is both pools. */
export function poolKindFor(cls, routed) {
  if (Object.hasOwn(CLASS_KIND, cls)) return CLASS_KIND[cls]
  return routed?.clear ? routed.pickKind : null
}

/**
 * A clear route pick of one kind against a profile of the other, as details, or null when there is no clear
 * disagreement. The profile's current kind in the profiles file wins; the evidence record's kind is the fallback
 * when the profile id is no longer listed.
 */
export function kindMismatch(routed, { profile = null, kind = null } = {}, loaded = null) {
  if (!routed?.clear || !routed.pickKind) return null
  const known = loaded?.profiles?.find((p) => p.id === profile)?.kind ?? (kind === 'office' || kind === 'hands_on' ? kind : null)
  if (!known || known === routed.pickKind) return null
  return {
    route_pick: routed.pick, route_kind: routed.pickKind, route_score: routed.pickScore,
    other_kind: routed.otherKind, other_score: routed.otherScore,
    profile, profile_kind: known,
  }
}

/** One sentence naming a clear route-kind disagreement. */
export function mismatchText(m) {
  return `the route clearly picks ${m.route_pick} (${KIND_WORD[m.route_kind] ?? m.route_kind}, score ${m.route_score} against ${m.other_score} for the best ${KIND_WORD[m.other_kind] ?? m.other_kind} profile), but the profile is ${m.profile} (${KIND_WORD[m.profile_kind] ?? m.profile_kind})`
}

/** The profile whose lead_with the cite belongs to: an object, a field or a detail's owner. */
function belongs(cite, profile, model) {
  const r = resolve(model, cite)
  if (!r.ok) return false
  const owner = ownerOf(r)
  return (profile.lead_with ?? []).some((l) => owner === l || owner.startsWith(l + '.') || owner.startsWith(l + '#'))
}

function coverageFor(entries, profile, model) {
  let sum = 0
  for (const e of entries) {
    if (e.floor || e.state === 'missing') continue
    if (!e.cites?.some((c) => belongs(c, profile, model))) continue
    sum += e.state === 'met' ? 1 : e.state === 'partial' ? 0.5 : 0
  }
  return sum
}

/** Checks the evidence input and builds the record data. Returns { problems, data }. */
export function checkEvidence(root, appId, input) {
  const problems = []
  const role = join(paths(root).applications, appId)
  const facts = JSON.parse(readFileSync(join(role, 'assess', 'facts.json'), 'utf8')).data
  const cls = JSON.parse(readFileSync(join(role, 'assess', 'class.json'), 'utf8')).data.class
  const profiles = loadProfiles(root)
  const model = loadModel(root)
  const skills = skillWords(model)
  const list = Array.isArray(input?.requirements) ? input.requirements : null
  if (!list) return { problems: ['evidence: the input needs a "requirements" list, covering every requirement and duty'], data: null }
  const want = expected(facts)
  if (list.length !== want.length) problems.push('evidence: the input has ' + list.length + ' entries for ' + want.length + ' requirements and duties')
  const seen = new Set()
  for (const [i, x] of list.entries()) {
    if (typeof x?.text !== 'string' || !x.text.trim()) { problems.push('evidence[' + i + '].text is required'); continue }
    const key = normalise(x.text)
    if (seen.has(key)) problems.push('evidence[' + i + '] is the same text as an earlier entry: "' + x.text.slice(0, 80) + '"')
    seen.add(key)
    if (!want.some((w) => normalise(w.text) === key)) problems.push('evidence[' + i + '] adds a text that is not one of the facts: "' + x.text.slice(0, 80) + '"')
    for (const c of Array.isArray(x.cites) ? x.cites : []) {
      const r = resolve(model, c)
      if (!r.ok) { problems.push('evidence[' + i + '] cites ' + c + ', which ' + r.error); continue }
      const no = mayGoOut(r.meta)
      if (no) problems.push('evidence[' + i + '] cites ' + c + ', which ' + no)
    }
  }
  for (const w of want) if (!seen.has(normalise(w.text))) problems.push('evidence is missing "' + w.text.slice(0, 100) + '" (' + w.kind + ')')

  const merged = []
  const floorDisagreements = []
  for (const w of want) {
    const found = list.find((x) => normalise(x?.text ?? '') === normalise(w.text))
    if (!found) continue
    const floorAgent = w.kind === 'requirement' && found.floor === true
    const floorCode = w.kind === 'requirement' ? isFloor(w.text, model, skills) : false
    if (w.kind === 'requirement' && floorAgent !== floorCode) floorDisagreements.push({ text: w.text, agent: floorAgent, code: floorCode })
    const cites = Array.isArray(found.cites) ? found.cites : []
    const state = w.kind === 'requirement' ? found.state : found.state ?? null
    const missing = found.missing ?? null
    if (w.kind === 'requirement') {
      if (!STATES.has(state)) problems.push('evidence for "' + w.text.slice(0, 80) + '" needs state met, partial or missing')
      if (state === 'met' && !cites.length) problems.push('evidence for "' + w.text.slice(0, 80) + '" is met with no cite')
      if (state === 'partial' && (!cites.length || !missing || !String(missing).trim())) problems.push('evidence for "' + w.text.slice(0, 80) + '" is partial and needs a cite and a missing sentence')
      if (state === 'missing' && (!missing || !String(missing).trim())) problems.push('evidence for "' + w.text.slice(0, 80) + '" is missing and needs a missing sentence')
    }
    const themes = []
    for (const c of cites) { const r = resolve(model, c); if (r.ok) for (const t of themesOf(r)) if (!themes.includes(t)) themes.push(t) }
    merged.push({ ...w, floor: floorAgent || floorCode, floor_agent: floorAgent, floor_code: floorCode, state, cites, missing, themes, not_floor: w.kind === 'duty' || !(floorAgent || floorCode) })
  }
  if (problems.length) return { problems, data: null }

  const postingText = readFileSync(join(role, 'posting.md'), 'utf8')
  const routed = routeKind(profiles, { title: facts.title, text: postingText })
  const poolKind = poolKindFor(cls, routed)
  const pool = poolKind ? profiles.profiles.filter((p) => p.kind === poolKind) : profiles.profiles
  if (!pool.length) return { problems: ['evidence: no ' + (poolKind ? poolKind + ' ' : '') + 'profile is kept'], data: null }
  const reqs = merged.filter((x) => x.kind === 'requirement' && !x.floor)
  const coverage = {}
  for (const p of pool) coverage[p.id] = reqs.length ? Math.round((coverageFor(reqs, p, model) / reqs.length) * 1000) / 1000 : 0
  const best = Math.max(...Object.values(coverage))
  const close = pool.filter((p) => best - coverage[p.id] <= 0.05)
  const rank = (id) => { const i = routed.ranked.findIndex((x) => x.id === id); return i < 0 ? 999 : i }
  const officeFirst = (p) => (p.kind === 'office' ? 0 : 1)
  // Plan 037: a clear route pick wins the profile when its evidence coverage is competitive (within one or two
  // requirements of the best). Coverage alone picked analysis for an AI Solution Engineer role whose title route was
  // clearly ai-agents (15 vs 7), leaving the title and seniority part at zero for the wrong family.
  const ROUTE_COVERAGE_SLACK = 0.15
  const routedPick = routed.pick ? pool.find((p) => p.id === routed.pick) : null
  const preferRoute = routedPick && !routed.close && best - coverage[routedPick.id] <= ROUTE_COVERAGE_SLACK ? routedPick : null
  const pick = preferRoute ?? [...close].sort((a, b) => rank(a.id) - rank(b.id) || (poolKind ? 0 : officeFirst(a) - officeFirst(b)) || a.id.localeCompare(b.id))[0]
  const mismatch = kindMismatch(routed, { profile: pick.id, kind: pick.kind }, profiles)
  if (mismatch) {
    return {
      problems: ['evidence: ' + mismatchText(mismatch) + '. The class and the route disagree; re-read the duty labels (facts and second) and the profile words before evidence is written'],
      data: null,
    }
  }
  return {
    problems: [],
    data: {
      class: cls, kind: pick.kind, profile: pick.id, coverage, close: close.map((p) => p.id),
      requirements: merged.filter((x) => x.kind === 'requirement'),
      duties: merged.filter((x) => x.kind === 'duty'),
      floor_disagreements: floorDisagreements,
    },
  }
}

function fitFrom(data, appId) {
  return {
    app_id: appId,
    verdict: null,
    score: null,
    profile: data.profile,
    kind: data.kind,
    from: 'assess/evidence.json (Plan 015); the score comes from hj assess score',
    requirements: data.requirements.map((x) => ({ text: x.text, themes: x.themes, cites: x.cites, state: x.state, gap: x.missing })),
  }
}

/** Checks the evidence, writes evidence.json and fit.json, after facts, class and gates. */
export function saveEvidence(root, appId, input, { by = 'agent', model = null, dryRun = false } = {}) {
  const chain = readChain(root, appId)
  for (const step of ['facts', 'class', 'gates']) requireStep(chain, step)
  const r = checkEvidence(root, appId, input)
  if (r.problems.length) throw new Error('evidence: the input was refused, nothing written:\n- ' + r.problems.join('\n- '))
  const rec = writeRecord(root, appId, 'evidence', r.data, { by, model, dryRun })
  const fitFile = join(paths(root).applications, appId, 'fit.json')
  if (!dryRun) withLock(fitFile, () => writeFileSync(fitFile, JSON.stringify(fitFrom(r.data, appId), null, 2) + '\n'))
  return { ...rec, data: r.data, fit: fitFile }
}

export function asEvidenceText(r) {
  const d = r.data
  const lines = [r.dry_run ? 'dry run: would write evidence.json; nothing written' : 'wrote ' + r.file + ': profile ' + d.profile + ' (' + d.kind + ')', '  coverage: ' + Object.entries(d.coverage).map(([id, c]) => id + ' ' + c).join(', ')]
  for (const q of d.floor_disagreements) lines.push('  floor disagreement: ' + q.text + ' (agent ' + q.agent + ', code ' + q.code + ')')
  return lines.join('\n')
}

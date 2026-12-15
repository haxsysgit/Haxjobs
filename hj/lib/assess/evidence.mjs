// Plan 015 slice 8: the bridge, the person's evidence against the role's requirements and duties.
//
// The agent matches each requirement and duty to the person's model paths. Code checks every text is one of the facts',
// every cite exists and may go out, the floor reading, and computes each profile's coverage; the profile route only breaks
// a tie. fit.json is written from the record, in the shape the draft skill reads today.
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

  const kind = cls === 'operator' || cls === 'hands-on' ? 'hands_on' : 'office'
  const pool = profiles.profiles.filter((p) => p.kind === kind)
  if (!pool.length) return { problems: ['evidence: no ' + kind + ' profile is kept'], data: null }
  const reqs = merged.filter((x) => x.kind === 'requirement' && !x.floor)
  const coverage = {}
  for (const p of pool) coverage[p.id] = reqs.length ? Math.round((coverageFor(reqs, p, model) / reqs.length) * 1000) / 1000 : 0
  const best = Math.max(...Object.values(coverage))
  const close = pool.filter((p) => best - coverage[p.id] <= 0.05)
  const ranked = route(profiles, { title: facts.title, text: readFileSync(join(role, 'posting.md'), 'utf8') }).ranked.map((x) => x.id)
  const rank = (id) => { const i = ranked.indexOf(id); return i < 0 ? 999 : i }
  const pick = [...close].sort((a, b) => rank(a.id) - rank(b.id) || a.id.localeCompare(b.id))[0]
  return {
    problems: [],
    data: {
      class: cls, kind, profile: pick.id, coverage, close: close.map((p) => p.id),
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

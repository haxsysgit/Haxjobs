// Plan 025 reworked: modelling is how Hax builds and improves the applicant model with a chosen team.
//
// The record is small (model/modelling.json): the blocks the audit names and the action chosen for each, the voices
// selected for this run and what each contributed, the route as testable hypotheses, the search derived from the model,
// the open gaps and the person's agreement. It holds no situation or needs-now narrative: the model is the source and
// the audit says what it still needs.
//
//   modellingShow(root)            the plan, or null
//   modellingSet(root, plan)       validate and write the next revision; a new revision is not agreed
//   modellingAgree(root, opts)     the person's agreement, keeping their corrections
//   modellingCheck(root, opts)     the plan against the model and the audit; --for-action also needs agreement
//   asModellingText(plan)          the plan as short text
import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { display, paths } from './root.mjs'
import { loadModel } from './model.mjs'
import { loadProfiles, profileOf } from './profile.mjs'
import { modelAudit } from './modelaudit.mjs'
import { effective, readTimeline } from './timeline.mjs'
import { POSITIVE } from './report.mjs'
import { view as elicitationView } from './elicitation.mjs'
import { mayGoOut, resolve } from '../model/lib/objects.mjs'
import { commitAll } from './git.mjs'
import { withLock } from './lock.mjs'

export const FILE = 'modelling.json'
export const SCHEMA = 'haxjobs.modelling/1'
export const VOICES = ['evidence', 'market', 'route', 'credentials', 'constraints']
export const BLOCKS = ['identity', 'eligibility', 'preferences', 'evidence', 'direction', 'gaps', 'proof']
export const ACTIONS = ['fill', 'ask', 'research', 'gap', 'skip', 'none']
export const STATUS = ['testing', 'kept', 'failed', 'done']
export const EXPECT_KINDS = ['positive', 'interview', 'offer']
const KEYS = ['schema', 'revision', 'written', 'model_revision', 'headline', 'blocks', 'voices', 'route', 'search', 'gaps', 'would_change', 'proposed_rules', 'agreed']
const BLOCK_KEYS = ['block', 'state', 'action', 'target', 'why']
const VOICE_KEYS = ['selected', 'why', 'contributions', 'missing', 'raised', 'skipped']
const ROUTE_KEYS = ['step', 'aim', 'profile', 'from', 'why', 'expect', 'review_at', 'status']
const EXPECT_KEYS = ['kind', 'at_least', 'of', 'days']
const SEARCH_KEYS = ['profiles', 'titles', 'places']
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/
const DATE = /^\d{4}-\d{2}-\d{2}$/
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const isText = (v) => typeof v === 'string' && v.trim() !== ''
const textList = (v) => Array.isArray(v) && v.every(isText)

export const file = (root) => join(paths(root).modelSources, FILE)
const iso = (now) => new Date(now).toISOString()

/** The modelling plan, or null. Throws on a file that cannot be trusted. */
export function modellingShow(root) {
  const f = file(root)
  if (!existsSync(f)) return null
  let raw
  try { raw = JSON.parse(readFileSync(f, 'utf8').replace(/^\uFEFF/, '')) } catch (err) { throw new Error(`hj: ${display(root, f)} is not valid JSON (${err.message})`) }
  if (!isObj(raw) || raw.schema !== SCHEMA) throw new Error(`hj: ${display(root, f)} is not a modelling plan (schema "${SCHEMA}")`)
  return raw
}

/** Every human string the person reads, for the rules no outgoing text may break. */
function shown(plan) {
  const out = [['headline', plan.headline ?? '']]
  for (const [i, b] of (plan.blocks ?? []).entries()) { out.push([`blocks[${i}].target`, b?.target ?? ''], [`blocks[${i}].why`, b?.why ?? '']) }
  for (const role of plan.voices?.selected ?? []) { out.push([`voices.why.${role}`, plan.voices?.why?.[role] ?? ''], [`voices.contributions.${role}`, plan.voices?.contributions?.[role] ?? '']) }
  for (const [i, r] of (plan.route ?? []).entries()) { out.push([`route[${i}].aim`, r?.aim ?? ''], [`route[${i}].why`, r?.why ?? '']) }
  for (const [i, x] of (plan.would_change ?? []).entries()) out.push([`would_change[${i}]`, x])
  return out
}

// A sentence that makes a new SKIP rule ("... is a SKIP"). A voice may propose one, but only in proposed_rules, where the
// person answers it; anywhere else it would read as a rule already in force (owner, 2026-12-09: "they can write skip
// rules but i have to review them, so they discuss it with me").
const SKIP_RULE = /\b(?:is|are|becomes?|should be|counts? as)\s+(?:a\s+)?SKIP\b/i
const RULE_KEYS = ['text', 'why', 'raised_by', 'answer', 'words']

function textProblems(plan) {
  const p = []
  const places = [...shown(plan), ...(plan.voices?.raised ?? []).map((x, i) => [`voices.raised[${i}]`, x])]
  for (const [at, text] of places) if (typeof text === 'string' && SKIP_RULE.test(text)) p.push(`${at} makes a SKIP rule; a voice proposes it in proposed_rules, for the person to review`)
  for (const [at, text] of shown(plan)) {
    if (/\bvisa\b/i.test(text)) p.push(`${at} says "visa"; the plan never carries that word`)
    if (/\b(?:19|20)\d{2}\b/.test(text)) p.push(`${at} names a year; no dates in prose`)
    if (text.includes('—')) p.push(`${at} has an em dash; house style has none`)
  }
  return p
}

/** The numbered standing decisions in the person's rules file ("26. **...**"), or null when it cannot be read. */
function rulesOf(root) {
  try {
    const p = paths(root).personRules
    if (!p) return null
    const f = p.startsWith('/') ? p : join(root, p)
    if (!existsSync(f)) return null
    return new Set([...readFileSync(f, 'utf8').matchAll(/^(\d+(?:\.\d+)?)\. \*\*/gm)].map((m) => m[1]))
  } catch { return null }
}

/**
 * Why a route ground cannot be used, or null when it can. A market or timeline fact is the voice's own reading; a
 * profile must be one of the person's; a rule must be a numbered decision in their rules; a model path must resolve
 * to a value that is true of the person now (not history only, unresolved or unknown).
 */
function groundProblem(model, s, { profiles = null, rules = null } = {}) {
  if (!isText(s)) return 'is empty'
  if (s.startsWith('market:') || s.startsWith('timeline:')) return null
  if (s.startsWith('profile:')) {
    const id = s.slice(8).trim()
    return profiles && profiles.profiles.some((x) => x.id === id) ? null : "is not one of the person's profiles"
  }
  if (s.startsWith('rules:')) {
    const n = s.slice(6).trim()
    return rules && rules.has(n) ? null : "is not a numbered decision in the person's rules"
  }
  const r = resolve(model, s)
  if (!r.ok) return 'is neither a model path nor a market, timeline, rules or profile fact'
  const no = mayGoOut(r.meta)
  return no ? `is a value that ${no}, so a route cannot rest on it` : null
}

/** Every problem with one modelling plan against the model and the audit; an empty list means it may be written. */
export function checkModelling(root, plan, { model = null, profiles = null, audit = null } = {}) {
  const p = []
  const rules = rulesOf(root)
  if (!isObj(plan)) return ['the modelling plan must be a JSON object']
  for (const k of Object.keys(plan)) if (!KEYS.includes(k)) p.push(`the plan has "${k}"; it may have ${KEYS.join(', ')}`)
  if (plan.schema !== SCHEMA) p.push(`schema must be "${SCHEMA}"`)
  if (!Number.isInteger(plan.revision) || plan.revision < 1) p.push('revision must be a whole number from 1')
  if (typeof plan.written !== 'string' || !ISO.test(plan.written)) p.push('written must be a UTC time')
  if (!Number.isInteger(plan.model_revision)) p.push('model_revision must be a whole number')
  if (!isText(plan.headline)) p.push('headline must be one sentence')
  else if (plan.headline.includes('\n')) p.push('headline must be one line')

  const a = audit ?? modelAudit(root)
  if (!a.ok) return [...p, ...a.problems.map((x) => `the model cannot be audited: ${x}`)]
  const byBlock = new Map((Array.isArray(plan.blocks) ? plan.blocks : []).map((b) => [b?.block, b]))
  if (!Array.isArray(plan.blocks) || plan.blocks.length !== BLOCKS.length) p.push(`blocks must name all seven blocks: ${BLOCKS.join(', ')}`)
  for (const [i, want] of a.blocks.entries()) {
    const at = `blocks[${i}]`
    const b = byBlock.get(want.block)
    if (!isObj(b)) { p.push(`${at}: ${want.block} is missing from the plan`); continue }
    for (const k of Object.keys(b)) if (!BLOCK_KEYS.includes(k)) p.push(`${at} has "${k}"; it may have ${BLOCK_KEYS.join(', ')}`)
    if (b.block !== want.block) p.push(`${at}.block must be ${want.block}`)
    if (b.state !== want.state) p.push(`${at}.state is "${b.state}", the audit says "${want.state}"; recompute the plan with the current model`)
    if (!ACTIONS.includes(b.action)) p.push(`${at}.action must be one of ${ACTIONS.join(', ')}`)
    else if (want.state !== 'rich' && b.action === 'none') p.push(`${at}.action is none, and the ${want.block} block is ${want.state}; choose fill, ask, research, gap or skip`)
    else if (b.action === 'skip' && !isText(b.why)) p.push(`${at}.why is required when the action is skip`)
    else if (b.action !== 'none' && !isText(b.why) && b.action !== 'skip') p.push(`${at}.why must say why this action`)
    if (b.target !== undefined && !isText(b.target)) p.push(`${at}.target must be text`)
  }
  for (const b of Array.isArray(plan.blocks) ? plan.blocks : []) if (b?.block && !BLOCKS.includes(b.block)) p.push(`blocks names "${b.block}", which is not one of ${BLOCKS.join(', ')}`)

  const voices = plan.voices
  if (!isObj(voices)) p.push('voices must be an object with selected, why, contributions, missing and raised')
  else {
    for (const k of Object.keys(voices)) if (!VOICE_KEYS.includes(k)) p.push(`voices has "${k}"; it may have ${VOICE_KEYS.join(', ')}`)
    const selected = Array.isArray(voices.selected) ? voices.selected : []
    if (!Array.isArray(voices.selected)) p.push('voices.selected must be a list')
    else {
      if (selected.length < 2 || selected.length > 5) p.push('voices.selected must name 2 to 5 voices')
      if (new Set(selected).size !== selected.length) p.push('voices.selected names a voice twice')
      for (const role of selected) {
        if (!VOICES.includes(role)) p.push(`voices.selected names "${role}", which is not one of ${VOICES.join(', ')}`)
        if (!isText(voices.why?.[role])) p.push(`voices.why.${role} must say why this voice was chosen`)
      }
    }
    if (!isObj(voices.why)) p.push('voices.why must be an object')
    if (!isObj(voices.contributions)) p.push('voices.contributions must be an object')
    const missing = Array.isArray(voices.missing) ? voices.missing : []
    if (!Array.isArray(voices.missing)) p.push('voices.missing must be a list')
    for (const role of missing) if (!selected.includes(role)) p.push(`voices.missing names ${role}, which was not selected`)
    for (const role of selected) {
      if (missing.includes(role)) continue
      if (!isText(voices.contributions?.[role])) p.push(`voices.contributions.${role} is empty; a selected voice must contribute`)
    }
    if (voices.skipped !== undefined) {
      if (!isObj(voices.skipped)) p.push('voices.skipped must be an object of roles and reasons')
      else for (const [role, reason] of Object.entries(voices.skipped)) {
        if (!VOICES.includes(role)) p.push(`voices.skipped names "${role}", which is not one of ${VOICES.join(', ')}`)
        if (selected.includes(role)) p.push(`voices.skipped names ${role}, which was selected`)
        if (!isText(reason)) p.push(`voices.skipped.${role} must say why`)
      }
    }
    if (!textList(voices.raised ?? [])) p.push('voices.raised must be a list of sentences')
  }

  if (!Array.isArray(plan.route)) p.push('route must be a list (it may be empty when the direction is empty)')
  else for (const [i, r] of plan.route.entries()) {
    const at = `route[${i}]`
    if (!isObj(r)) { p.push(`${at} must be an object`); continue }
    for (const k of Object.keys(r)) if (!ROUTE_KEYS.includes(k)) p.push(`${at} has "${k}"; it may have ${ROUTE_KEYS.join(', ')}`)
    if (r.step !== i + 1) p.push(`${at}.step must be ${i + 1}`)
    if (!isText(r.aim)) p.push(`${at}.aim must say the move`)
    if (!isText(r.why)) p.push(`${at}.why must say why this step`)
    if (r.profile !== undefined && r.profile !== null && !(profiles ? profiles.profiles.some((x) => x.id === r.profile) : false)) p.push(`${at}.profile "${r.profile}" is not in the person's profiles`)
    if (!Array.isArray(r.from) || !r.from.length || r.from.some((x) => !isText(x))) p.push(`${at}.from must list the model paths, profiles or market facts it rests on`)
    else for (const x of r.from) { const why = groundProblem(model, x, { profiles, rules }); if (why) p.push(`${at}.from names ${x}, which ${why}`) }
    if (!isObj(r.expect)) p.push(`${at}.expect must be an object with kind, at_least, of and days`)
    else {
      for (const k of Object.keys(r.expect)) if (!EXPECT_KEYS.includes(k)) p.push(`${at}.expect has "${k}"; it may have ${EXPECT_KEYS.join(', ')}`)
      if (!EXPECT_KINDS.includes(r.expect.kind)) p.push(`${at}.expect.kind must be one of ${EXPECT_KINDS.join(', ')}`)
      for (const k of ['at_least', 'of', 'days']) if (!Number.isInteger(r.expect[k]) || r.expect[k] < 1) p.push(`${at}.expect.${k} must be a whole number from 1`)
      if (Number.isInteger(r.expect.at_least) && Number.isInteger(r.expect.of) && r.expect.at_least > r.expect.of) p.push(`${at}.expect.at_least cannot be more than of`)
    }
    if (typeof r.review_at !== 'string' || !DATE.test(r.review_at)) p.push(`${at}.review_at must be a date like 2027-01-20`)
    if (!STATUS.includes(r.status)) p.push(`${at}.status must be one of ${STATUS.join(', ')}`)
  }

  if (!isObj(plan.search)) p.push('search must be an object with profiles, titles and places')
  else {
    for (const k of Object.keys(plan.search)) if (!SEARCH_KEYS.includes(k)) p.push(`search has "${k}"; it may have ${SEARCH_KEYS.join(', ')}`)
    for (const k of SEARCH_KEYS) if (!textList(plan.search[k] ?? [])) p.push(`search.${k} must be a list of words`)
    if (profiles) for (const id of plan.search.profiles ?? []) if (!profiles.profiles.some((x) => x.id === id)) p.push(`search.profiles names "${id}", which is not in the person's profiles`)
  }
  if (!textList(plan.gaps ?? [])) p.push('gaps must be a list of gap ids')
  else if (model) for (const id of plan.gaps ?? []) if (!model.objects?.[id] || !id.startsWith('gap/')) p.push(`gaps names ${id}, which is not a gap in the model`)
  if (!textList(plan.would_change ?? [])) p.push('would_change must be a list of sentences')
  if (plan.proposed_rules !== undefined) {
    if (!Array.isArray(plan.proposed_rules)) p.push('proposed_rules must be a list')
    else for (const [i, r] of plan.proposed_rules.entries()) {
      const at = `proposed_rules[${i}]`
      if (!isObj(r)) { p.push(`${at} must be an object with text, why and raised_by`); continue }
      for (const k of Object.keys(r)) if (!RULE_KEYS.includes(k)) p.push(`${at} has "${k}"; it may have ${RULE_KEYS.join(', ')}`)
      if (!isText(r.text)) p.push(`${at}.text must state the rule`)
      if (!isText(r.why)) p.push(`${at}.why must say why the voice proposes it`)
      if (!isText(r.raised_by)) p.push(`${at}.raised_by must name the voice, or hax`)
      if (![null, undefined, 'yes', 'no'].includes(r.answer)) p.push(`${at}.answer must be yes, no or not answered yet`)
    }
  }
  if (plan.agreed !== undefined) {
    if (!isObj(plan.agreed)) p.push('agreed must be an object with by, at and corrections')
    else {
      if (plan.agreed.by !== null && plan.agreed.by !== 'person') p.push('agreed.by must be "person" or null')
      if (plan.agreed.at !== null && (typeof plan.agreed.at !== 'string' || !ISO.test(plan.agreed.at))) p.push('agreed.at must be a UTC time or null')
      if (!textList(plan.agreed.corrections ?? [])) p.push('agreed.corrections must be a list of the person\'s words')
    }
  }
  p.push(...textProblems(plan))
  return p
}

function profilesFor(root) {
  const f = paths(root).profiles
  return f && existsSync(f) ? loadProfiles(root) : null
}

function writePlan(root, plan) {
  const f = file(root)
  withLock(f, () => {
    const tmp = `${f}.tmp`
    writeFileSync(tmp, `${JSON.stringify(plan, null, 2)}\n`)
    renameSync(tmp, f)
  })
}

/** Writes the next revision of the modelling plan. A new revision is never agreed until the person says so. */
export function modellingSet(root, plan, { by = null, model = null, reason = null, dryRun = false, now = new Date() } = {}) {
  if (!['agent', 'owner'].includes(by)) throw new Error('modelling: by must be "agent" or "owner"')
  if (!isText(model)) throw new Error('modelling: model must name the agent model (for example deepseek-flash)')
  if (!isObj(plan)) throw new Error('modelling: the plan must be a JSON object')
  const before = modellingShow(root)
  const modelData = loadModel(root)
  const audit = modelAudit(root)
  const out = {
    schema: SCHEMA,
    revision: (before?.revision ?? 0) + 1,
    written: iso(now),
    model_revision: modelData.revision,
    headline: typeof plan.headline === 'string' ? plan.headline.trim() : plan.headline,
    blocks: plan.blocks ?? [],
    voices: plan.voices ?? { selected: [], why: {}, contributions: {}, missing: [], raised: [] },
    route: plan.route ?? [],
    search: { profiles: plan.search?.profiles ?? [], titles: plan.search?.titles ?? [], places: plan.search?.places ?? [] },
    gaps: plan.gaps ?? [],
    would_change: plan.would_change ?? [],
    // A rule the person already answered keeps its answer, so the same rule is never asked twice.
    proposed_rules: (plan.proposed_rules ?? []).map((r) => {
      const was = (before?.proposed_rules ?? []).find((x) => isObj(r) && isText(r.text) && x.text.trim().toLowerCase() === r.text.trim().toLowerCase())
      return isObj(r) ? { text: r.text?.trim?.() ?? r.text, why: r.why, raised_by: r.raised_by, answer: was?.answer ?? null, words: was?.words ?? null } : r
    }),
    agreed: { by: null, at: null, corrections: [] },
  }
  const problems = checkModelling(root, out, { model: modelData, profiles: profilesFor(root), audit })
  if (problems.length) throw new Error(`modelling: ${problems.length} problem(s):\n- ${problems.join('\n- ')}`)
  if (dryRun) return { ok: true, dry_run: true, revision: out.revision, written: out.written, plan: out, file: display(root, file(root)), reason }
  writePlan(root, out)
  const commit = commitAll(root, 'modelling set', `r${out.revision}`)
  return { ok: true, revision: out.revision, written: out.written, plan: out, file: display(root, file(root)), commit, reason }
}

/** The person's agreement to the plan as it stands, with their corrections. A new revision. */
export function modellingAgree(root, { corrections = [], rules = [], model = null, reason = null, dryRun = false, now = new Date(), partial = false } = {}) {
  const before = modellingShow(root)
  if (!before) throw new Error('modelling: there is no plan to agree yet; Hax writes one with hj modelling set')
  if (!Array.isArray(corrections) || corrections.some((c) => !isText(c))) throw new Error('modelling agree: corrections must be the person\'s words, one sentence each')
  // The person's answer to each proposed SKIP rule: yes puts it to Hax to write into their rules in their words; no drops it.
  const proposed = (before.proposed_rules ?? []).map((r) => ({ ...r }))
  for (const a of Array.isArray(rules) ? rules : []) {
    const r = proposed[a?.index]
    if (!r) throw new Error(`modelling agree: there is no proposed rule ${a?.index}`)
    if (!['yes', 'no'].includes(a.answer)) throw new Error('modelling agree: a rule\'s answer is yes or no')
    r.answer = a.answer
    r.words = isText(a.words) ? a.words.trim() : null
  }
  const open = proposed.map((r, i) => (r.answer ? null : `${i}: ${r.text}`)).filter(Boolean)
  if (open.length && !partial) throw new Error(`modelling agree: the person answers each proposed rule first; still open: ${open.join('; ')}`)
  const at = iso(now)
  // Plan 029 Part A slice 3: agreement is per rule. A partial answer is written, and the plan is not agreed until every
  // proposed rule has an answer.
  const agreed = open.length ? { by: null, at: null, corrections: [] } : { by: 'person', at, corrections: corrections.map((c) => c.trim()) }
  const out = { ...before, revision: before.revision + 1, written: at, proposed_rules: proposed, agreed }
  if (dryRun) return { ok: true, dry_run: true, revision: out.revision, plan: out, file: display(root, file(root)), reason }
  writePlan(root, out)
  const commit = commitAll(root, 'modelling agree', `r${out.revision}`)
  return { ok: true, revision: out.revision, plan: out, file: display(root, file(root)), commit, reason }
}

/**
 * The plan against the current model and audit. `forAction` also requires the person's agreement and a plan written
 * from the current model revision, so unwatched action cannot rest on an unagreed or stale plan.
 */
export function modellingCheck(root, { forAction = false } = {}) {
  const plan = modellingShow(root)
  if (!plan) return { ok: false, problems: ['there is no modelling plan; run the modelling skill or hj modelling set'], plan: null, audit: null }
  const model = loadModel(root)
  const audit = modelAudit(root)
  const problems = checkModelling(root, plan, { model, profiles: profilesFor(root), audit })
  if (plan.model_revision !== model.revision && !problems.some((x) => x.includes('model_revision'))) problems.push(`the plan rests on model revision ${plan.model_revision}, the model is at ${model.revision}; write the plan again`)
  if (forAction) {
    if (plan.agreed?.by !== 'person') problems.push('the person has not agreed this plan, so Hax cannot act on it unwatched')
    if (plan.model_revision !== model.revision) problems.push('the plan is stale against the current model')
  }
  return { ok: problems.length === 0, problems, warnings: [], plan, audit }
}


/** Which voices this audit needs: two to five, chosen from the block states, never a fixed team. */
export function selectVoices(audit) {
  if (!audit?.ok) throw new Error('modelling: the audit must be sound before voices are chosen')
  const state = Object.fromEntries(audit.blocks.map((b) => [b.block, b.state]))
  const profiles = audit.summary?.profiles ?? 0
  const gapKinds = audit.summary?.gap_kinds ?? []
  const selected = []
  const why = {}
  const add = (role, reason) => { if (!selected.includes(role)) { selected.push(role); why[role] = reason } }
  if (state.identity !== 'rich' || state.evidence !== 'rich') {
    add('evidence', `the ${state.identity !== 'rich' ? 'identity' : 'evidence'} block is ${state.identity !== 'rich' ? state.identity : state.evidence}`)
  }
  add('market', 'the model holds no market evidence, and the route needs it')
  if (profiles >= 2 || (state.direction === 'rich' && state.evidence === 'rich')) {
    add('route', profiles >= 2 ? `the person has ${profiles} employment profiles to order` : 'the aim needs a bridge from the evidence')
  }
  if (profiles >= 1 && gapKinds.includes('capability_to_develop')) add('credentials', 'the gaps name a capability or qualification to develop')
  if (selected.length < 2) {
    if (!selected.includes('route')) add('route', 'a second voice to test the direction')
    else if (!selected.includes('evidence')) add('evidence', 'a second voice to check the facts')
    else add('market', 'a second voice for the market')
  }
  const skipped = {}
  for (const role of VOICES) {
    if (selected.includes(role)) continue
    skipped[role] = role === 'constraints' ? 'constraints are questions to the person, not a subagent'
      : role === 'credentials' ? 'no capability gap and a profile'
        : role === 'route' ? 'the direction is not ready for a route'
          : role === 'evidence' ? 'the evidence block is rich'
            : 'not selected by the rules'
  }
  return { selected, why, skipped }
}

/** The plan the audit and the selection rules propose, before Hax fills the contributions and the route. */
export function proposePlan(root, { now = new Date() } = {}) {
  const audit = modelAudit(root, { now })
  if (!audit.ok) throw new Error(`modelling plan: the model cannot be audited:\n- ${audit.problems.join('\n- ')}`)
  const model = loadModel(root)
  let profiles = []
  try { profiles = loadProfiles(root).profiles } catch { profiles = [] }
  const selection = selectVoices(audit)
  const blocks = audit.blocks.map((b) => ({
    block: b.block,
    state: b.state,
    action: b.state === 'rich' ? 'none' : b.action,
    ...(b.state === 'rich' ? {} : { why: `fill the ${b.block} block from the material` }),
  }))
  const places = model.objects?.['preference/location']?.values?.places ?? []
  const gapIds = Object.keys(model.objects ?? {}).filter((id) => id.startsWith('gap/')).slice(0, 10)
  const route = []
  const review = new Date(now.getTime() + 42 * 864e5).toISOString().slice(0, 10)
  if (profiles.length) {
    const p = profiles[0]
    const from = [`profile:${p.id}`]
    if (places.length) from.push('preference/location.places')
    route.push({
      step: 1,
      aim: p.covers?.[0] ?? p.name,
      profile: p.id,
      from,
      why: `The first profile is ${p.name}, and its evidence is what a route can start from.`,
      expect: { kind: 'positive', at_least: 1, of: 10, days: 42 },
      review_at: review,
      status: 'testing',
    })
  }
  const titles = [...new Set(profiles.flatMap((p) => p.covers ?? []))].slice(0, 8)
  return {
    plan: {
      schema: SCHEMA,
      headline: profiles.length ? `A plan that starts with ${profiles[0].name}` : 'A first plan while the model is built',
      blocks,
      voices: { ...selection, contributions: {}, missing: [], raised: [] },
      route,
      search: { profiles: profiles.map((p) => p.id), titles, places },
      gaps: gapIds,
      would_change: [],
    },
    audit,
  }
}

/** The voice contributions, merged for the plan: selected voices, their texts, the failed ones and anything raised. */
export function mergeVoices(drafts = {}, selection = null) {
  const selected = Array.isArray(selection?.selected) ? selection.selected : VOICES.filter((role) => drafts?.[role])
  const why = selection?.why ?? {}
  const contributions = {}
  const missing = []
  const raised = []
  for (const role of selected) {
    const d = drafts?.[role]
    if (!isObj(d) || d.ok === false || d.error) { missing.push(role); continue }
    const text = isText(d.contribution) ? d.contribution : isText(d.summary) ? d.summary : ''
    if (text) contributions[role] = text.trim()
    else missing.push(role)
    for (const x of d.raised ?? []) if (isText(x)) raised.push(`${role}: ${x}`)
  }
  return { selected, why, contributions, missing, raised, ...(selection?.skipped ? { skipped: selection.skipped } : {}) }
}

/** The proposal as short text, before the voices run. */
export function asPlanText({ plan, audit }) {
  const L = [`Modelling plan proposed from the audit (revision ${audit.revision}); nothing written.`, `Headline: ${plan.headline}`, 'Blocks:']
  for (const b of plan.blocks) L.push(`- ${b.block}: ${b.state}; ${b.action}${b.why ? ` (${b.why})` : ''}`)
  L.push(`Voices (${plan.voices.selected.join(', ')}):`)
  for (const role of plan.voices.selected) L.push(`- ${role}: ${plan.voices.why[role] ?? 'chosen by the rules'}`)
  for (const [role, reason] of Object.entries(plan.voices.skipped ?? {})) L.push(`- ${role}: not this run, ${reason}`)
  if (plan.route.length) {
    L.push('Route:')
    for (const s of plan.route) L.push(`${s.step}. ${s.aim} (${s.profile}) expect ${s.expect.at_least} ${s.expect.kind} from ${s.expect.of} in ${s.expect.days} days; review ${s.review_at}`)
  } else L.push('Route: none yet; the direction is empty.')
  L.push(`Search: profiles ${plan.search.profiles.join(', ') || 'none'}; titles ${plan.search.titles.join(', ') || 'none'}; places ${plan.search.places.join(', ') || 'none'}`)
  if (plan.gaps.length) L.push(`Open gaps: ${plan.gaps.join(', ')}`)
  L.push('Run the selected voices, merge their contributions, fill the route and the contributions, then hj modelling set. The person agrees it afterwards.')
  return L.join('\n')
}


/**
 * Whether the plan needs work (Plan 025 reworked slice 3): no plan after the first session, a model revision the plan
 * does not rest on, a route step whose expectation failed (applications counted for its profile since the plan was
 * written), a review date that passed, a step marked failed, or the person asking. Read-only.
 */
export function modellingDue(root, { now = new Date(), asked = false } = {}) {
  const plan = modellingShow(root)
  const discovered = elicitationView(root)
  const reasons = []
  if (!plan && discovered.ready) reasons.push({ kind: 'no_plan', message: 'a first strategy exists and there is no modelling plan' })
  if (plan) {
    let current = null
    try { current = loadModel(root).revision } catch { current = null }
    if (current !== null && plan.model_revision !== current) reasons.push({ kind: 'model_changed', message: `the plan rests on model revision ${plan.model_revision}; the model is at ${current}` })
    const p = paths(root)
    const events = effective(readTimeline(p.timeline).events)
    let profiles = null
    try { profiles = loadProfiles(root) } catch { profiles = null }
    const lineByApp = new Map()
    for (const e of events) if (e.event === 'role/scored' || e.event === 'application/staged') lineByApp.set(e.app_id, e)
    const profileOfApp = (app) => {
      const line = lineByApp.get(app)
      if (!line) return null
      if (!profiles) return line.profile ?? null
      return profileOf(profiles, { profile: line.profile ?? null, track: line.track ?? null, role: line.role ?? '' }).profile ?? null
    }
    const since = Date.parse(plan.written)
    const submitted = events.filter((e) => e.event === 'application/submitted' && Date.parse(e.ts) > since)
    const positive = new Set()
    for (const e of events) {
      if (!(Date.parse(e.ts) > since)) continue
      if ((e.event === 'response/received' && POSITIVE.has(e.kind)) || e.event === 'interview/scheduled' || (e.event === 'outcome/recorded' && ['offer', 'accepted', 'declined'].includes(e.outcome))) positive.add(e.app_id)
    }
    const today = new Date(now).toISOString().slice(0, 10)
    for (const step of plan.route ?? []) {
      if (step.status === 'failed') { reasons.push({ kind: 'step_failed', step: step.step, message: `route step ${step.step} is marked failed` }); continue }
      if (step.status !== 'testing') continue
      const mine = (app) => !step.profile || profileOfApp(app) === step.profile
      const applied = submitted.filter((e) => mine(e.app_id))
      const positives = [...positive].filter(mine)
      if (applied.length >= step.expect.of && positives.length < step.expect.at_least) {
        reasons.push({ kind: 'expectation_failed', step: step.step, message: `route step ${step.step}: ${applied.length} applied and ${positives.length} ${step.expect.kind}, against ${step.expect.at_least} from ${step.expect.of}` })
      } else if (typeof step.review_at === 'string' && step.review_at < today) {
        reasons.push({ kind: 'review_due', step: step.step, message: `route step ${step.step}: its review was due ${step.review_at}, with ${applied.length} of ${step.expect.of} applied` })
      }
    }
  }
  if (asked) reasons.push({ kind: 'asked', message: 'the person asked for the plan' })
  return {
    due: reasons.length > 0,
    at: new Date(now).toISOString(),
    plan: plan ? { revision: plan.revision, written: plan.written, model_revision: plan.model_revision, agreed: plan.agreed?.by ?? null } : null,
    elicitation_ready: discovered.ready,
    reasons,
  }
}

/** The due answer as short text. */
export function asModellingDueText(r) {
  if (!r.due) {
    if (!r.plan) return 'The modelling plan is not due: there is no plan yet and no first strategy.'
    return `The modelling plan is not due. Revision ${r.plan.revision}, written ${r.plan.written}${r.plan.agreed === 'person' ? ', agreed by the person' : ', not agreed yet'}.`
  }
  return ['The modelling plan is due:', ...r.reasons.map((x) => `- ${x.message}`)].join('\n')
}

/** The plan as short text. */
export function asModellingText(plan) {
  if (!plan) return 'No modelling plan yet: Hax builds one from the model audit with the modelling skill.'
  const L = [`Modelling plan r${plan.revision}, written ${plan.written}, from model revision ${plan.model_revision}`, `Headline: ${plan.headline}`]
  L.push('Blocks:')
  for (const b of plan.blocks) L.push(`- ${b.block}: ${b.state}; ${b.action}${b.target ? ` ${b.target}` : ''}${b.why ? ` (${b.why})` : ''}`)
  const v = plan.voices
  L.push(`Voices (${v.selected.join(', ')}): ${v.selected.map((role) => `${role} ${v.missing.includes(role) ? 'missing' : v.contributions[role] ?? 'no contribution'}`).join('; ')}`)
  if (v.raised?.length) { L.push('Raised:'); for (const x of v.raised) L.push(`- ${x}`) }
  if (plan.route.length) {
    L.push('Route:')
    for (const s of plan.route) {
      L.push(`${s.step}. ${s.aim}${s.profile ? ` (${s.profile})` : ''} [${s.status}]`)
      L.push(`   why: ${s.why}`)
      L.push(`   from: ${s.from.join('; ')}`)
      L.push(`   expect: ${s.expect.at_least} ${s.expect.kind} from ${s.expect.of} in ${s.expect.days} days; review ${s.review_at}`)
    }
  } else L.push('Route: none yet: the direction is empty.')
  const s = plan.search
  L.push(`Search: profiles ${s.profiles.join(', ') || 'none yet'}; titles ${s.titles.join(', ') || 'none yet'}; places ${s.places.join(', ') || 'none yet'}`)
  if (plan.gaps.length) L.push(`Open gaps: ${plan.gaps.join(', ')}`)
  if (plan.would_change.length) { L.push('Would change the plan:'); for (const x of plan.would_change) L.push(`- ${x}`) }
  L.push(plan.agreed?.by === 'person' ? `Agreed by the person, ${plan.agreed.at}${plan.agreed.corrections.length ? `; corrections: ${plan.agreed.corrections.join(' | ')}` : ''}` : 'Not agreed yet: the person reads the plan and agrees or corrects it.')
  return L.join('\n')
}

// Plan 037: the researched job-search strategy library and job search paths ("way ins").
// Strategies are versioned, evidence-backed playbooks (how people actually get hired in a role family/sector/route).
// Research notes are append-only evidence. A path is a strategy applied to one job: steps, actors, channels, optional
// contacts, blockers, outcome. Nothing here submits or contacts anyone; track agents execute paths elsewhere.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { paths } from './root.mjs'
import { withLock } from './lock.mjs'

export const STRATEGY_SCHEMA = 'hax.strategies/1'
export const PATH_SCHEMA = 'hax.path/1'
export const RESEARCH_SCHEMA = 'hax.research/1'
export const STRATEGY_FILE = 'campaign/strategies.json'
export const RESEARCH_FILE = 'campaign/research.jsonl'
export const PATHS_DIR = 'campaign/paths'
export const WAY_MIGRATION_FILE = 'campaign/paths/_migration.json'
export const WAY_MIGRATION_SCHEMA = 'hax.wayin-migration/1'
export const STRATEGY_STATUS = Object.freeze(['draft', 'active', 'retired'])
export const PEOPLE_POLICY = Object.freeze(['none', 'optional', 'core'])
export const STEP_STATUS = Object.freeze(['pending', 'agent', 'waiting_owner', 'done', 'blocked', 'skipped'])
export const STEP_ACTORS = Object.freeze(['agent', 'hax', 'owner'])
export const CONFIDENCE = Object.freeze(['low', 'medium', 'high'])
export const STRATEGY_ID = /^[a-z0-9][a-z0-9-]{1,63}$/
export const APP_ID = /^\d{4}-\d{2}-\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*$/
const DATE = /^\d{4}-\d{2}-\d{2}$/
const TS = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/
const clean = (v) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '')
const noMs = (d) => d.toISOString().replace(/\.\d{3}Z$/, 'Z')
const day = (d) => d.toISOString().slice(0, 10)
const readJson = (file, fallback) => { try { return JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, '')) } catch { return fallback } }
const writeJsonFile = (file, data, dryRun) => { if (dryRun) return; mkdirSync(dirname(file), { recursive: true }); withLock(file, () => writeFileSync(file, JSON.stringify(data, null, 2) + '\n')) }
const strList = (v) => (Array.isArray(v) ? v.map(clean).filter(Boolean) : [])
const validHttp = (v) => { try { const u = new URL(String(v ?? '').trim()); return u.protocol === 'http:' || u.protocol === 'https:' } catch { return false } }
const strategyDocPath = (root) => join(paths(root).root, STRATEGY_FILE)
const researchPath = (root) => join(paths(root).root, RESEARCH_FILE)
const pathFile = (root, appId) => join(paths(root).root, PATHS_DIR, `${appId}.json`)

/* ------------------------------- validation ------------------------------- */

function normaliseChannel(x, i) {
  if (typeof x === 'string') return { id: `c${i + 1}`, label: clean(x), description: null, tools: [], effort: null, expected_response: null }
  if (!x || typeof x !== 'object') return null
  return {
    id: clean(x.id) || `c${i + 1}`, label: clean(x.label ?? x.name ?? x.channel), description: clean(x.description ?? x.how) || null,
    tools: strList(x.tools), effort: clean(x.effort) || null, expected_response: clean(x.expected_response ?? x.response) || null,
  }
}
function normaliseStep(x, i) {
  if (!x || typeof x !== 'object') return null
  return {
    id: clean(x.id) || `s${i + 1}`, label: clean(x.label ?? x.step ?? x.action), actor: clean(x.actor) || 'agent',
    action: clean(x.action ?? x.detail ?? x.label) || null, tool: clean(x.tool) || null, channel: clean(x.channel) || null,
    depends_on: strList(x.depends_on), approval: clean(x.approval) || null, when: clean(x.when) || null,
    status: 'pending', due: null, note: null, done_at: null,
  }
}
function normaliseEvidence(x) {
  if (!x || typeof x !== 'object') return null
  return {
    title: clean(x.title) || null, url: clean(x.url) || null, publisher: clean(x.publisher) || null, date: clean(x.date) || null,
    claim: clean(x.claim) || null, confidence: CONFIDENCE.includes(clean(x.confidence)) ? clean(x.confidence) : 'medium',
  }
}

/** Problems with a strategy draft or stored strategy; empty means valid. */
export function validateStrategy(s) {
  const p = []
  if (!s || typeof s !== 'object') return ['strategy must be an object']
  if (!STRATEGY_ID.test(String(s.id ?? ''))) p.push('id must be a lower-case strategy id (letters, digits, hyphens)')
  if (!clean(s.title)) p.push('title is required')
  if (!clean(s.track)) p.push('track is required')
  if (!STRATEGY_STATUS.includes(s.status)) p.push(`status must be one of ${STRATEGY_STATUS.join(', ')}`)
  if (!clean(s.thesis)) p.push('thesis is required (how people actually get hired here)')
  if (!Number.isInteger(s.version) || s.version < 1) p.push('version must be a whole number from 1')
  if (!PEOPLE_POLICY.includes(s.people_policy)) p.push(`people_policy must be one of ${PEOPLE_POLICY.join(', ')}`)
  if (!clean(s.reviewed_at)) p.push('reviewed_at is required (the day the strategy was last researched)')
  else if (!DATE.test(s.reviewed_at)) p.push('reviewed_at must be YYYY-MM-DD')
  if (!Array.isArray(s.channels) || s.channels.length === 0) p.push('at least one channel is required')
  else for (const [i, c] of s.channels.entries()) if (!clean(c?.label)) p.push(`channel ${i + 1} needs a label`)
  if (!Array.isArray(s.steps) || s.steps.length === 0) p.push('at least one step is required')
  else {
    const ids = new Set()
    for (const [i, x] of s.steps.entries()) {
      if (!clean(x?.id)) p.push(`step ${i + 1} needs an id`)
      else if (ids.has(x.id)) p.push(`duplicate step id ${x.id}`)
      else ids.add(x.id)
      if (!clean(x?.label)) p.push(`step ${i + 1} needs a label`)
      if (!STEP_ACTORS.includes(x?.actor)) p.push(`step ${x?.id || i + 1}: actor must be one of ${STEP_ACTORS.join(', ')}`)
    }
    for (const x of s.steps) for (const d of x.depends_on ?? []) if (!ids.has(d)) p.push(`step ${x.id} depends on unknown step ${d}`)
  }
  if (!Array.isArray(s.evidence) || s.evidence.length === 0) p.push('at least one evidence source is required')
  else for (const [i, e] of s.evidence.entries()) {
    if (!clean(e?.title)) p.push(`evidence ${i + 1} needs a title`)
    if (!validHttp(e?.url)) p.push(`evidence ${i + 1} needs an http(s) URL`)
    if (!clean(e?.claim)) p.push(`evidence ${i + 1} needs the claim it supports`)
  }
  if (s.artefacts !== undefined && !Array.isArray(s.artefacts)) p.push('artefacts must be a list')
  if (s.eligibility !== undefined && !Array.isArray(s.eligibility)) p.push('eligibility must be a list')
  if (s.outcome_measures !== undefined && !Array.isArray(s.outcome_measures)) p.push('outcome_measures must be a list')
  if (s.history !== undefined && !Array.isArray(s.history)) p.push('history must be a list')
  return p
}

function shapeStrategy(input, { id = null, version = 1, status = 'draft', history = [], now }) {
  const base = {
    schema: 'hax.strategy/1', id: clean(input.id ?? id), version, status, title: clean(input.title), track: clean(input.track),
    scope: {
      profiles: strList(input.scope?.profiles ?? input.profiles), role_families: strList(input.scope?.role_families ?? input.role_families),
      sectors: strList(input.scope?.sectors ?? input.sectors), regions: strList(input.scope?.regions ?? input.regions),
      keywords: strList(input.scope?.keywords ?? input.keywords),
    },
    thesis: clean(input.thesis), channels: (Array.isArray(input.channels) ? input.channels : []).map(normaliseChannel).filter(Boolean),
    steps: (Array.isArray(input.steps) ? input.steps : []).map(normaliseStep).filter(Boolean),
    people_policy: clean(input.people_policy) || 'none', artefacts: strList(input.artefacts), eligibility: strList(input.eligibility),
    evidence: (Array.isArray(input.evidence) ? input.evidence : []).map(normaliseEvidence).filter(Boolean),
    follow_up: clean(input.follow_up) || null, outcome_measures: strList(input.outcome_measures),
    reviewed_at: clean(input.reviewed_at) || day(now), review_by: clean(input.review_by) || null,
    owner_approved_by: clean(input.owner_approved_by) || null, owner_approved_at: clean(input.owner_approved_at) || null,
    notes: clean(input.notes) || null, history: Array.isArray(history) ? history : [], updated_at: noMs(now),
  }
  return base
}

/* ------------------------------- strategies ------------------------------- */

export function readStrategies(root) {
  const raw = readJson(strategyDocPath(root), null)
  const doc = raw && Array.isArray(raw.strategies) ? raw : { schema: STRATEGY_SCHEMA, revision: 0, updated_at: null, strategies: [] }
  return { schema: STRATEGY_SCHEMA, revision: Number.isInteger(doc.revision) ? doc.revision : 0, updated_at: doc.updated_at ?? null, strategies: doc.strategies }
}

export function showStrategy(root, id) {
  const s = readStrategies(root).strategies.find((x) => x.id === clean(id))
  if (!s) throw new Error(`strategy: ${id} is not in the strategy library (hj strategy list)`)
  return s
}

function saveStrategies(root, doc, dryRun) {
  const out = { schema: STRATEGY_SCHEMA, revision: (Number(doc.revision) || 0) + 1, updated_at: noMs(new Date()), strategies: doc.strategies }
  writeJsonFile(strategyDocPath(root), out, dryRun)
  return out
}

/** Add a researched strategy as a draft (version 1). Hax proposes/updates; activate to let track agents use it. */
export function proposeStrategy(root, input = {}, { now = new Date(), dryRun = false, by = 'agent', model = null } = {}) {
  const doc = readStrategies(root)
  if (doc.strategies.some((x) => x.id === clean(input.id))) throw new Error(`strategy: ${clean(input.id)} already exists; update it instead of proposing it again`)
  const s = shapeStrategy(input, { version: 1, status: STRATEGY_STATUS.includes(input.status) ? input.status : 'draft', now })
  s.proposed_by = by; s.proposed_model = model
  const problems = validateStrategy(s)
  if (problems.length) throw new Error('strategy: refused, nothing written:\n- ' + problems.join('\n- '))
  const saved = saveStrategies(root, { ...doc, strategies: [...doc.strategies, s] }, dryRun)
  return { said: `Added strategy ${s.id} v${s.version} (${s.status})`, strategy: s, revision: saved.revision, ...(dryRun ? { dry_run: true } : {}) }
}

/** Change a strategy: bumps version and keeps the previous version in history. */
export function updateStrategy(root, id, patch = {}, { now = new Date(), dryRun = false, by = 'agent', model = null, why = null } = {}) {
  const doc = readStrategies(root)
  const idx = doc.strategies.findIndex((x) => x.id === clean(id))
  if (idx < 0) throw new Error(`strategy: ${id} is not in the strategy library`)
  const old = doc.strategies[idx]
  const merged = { ...old, ...patch, id: old.id, version: old.version + 1, history: [...(old.history ?? []), { version: old.version, status: old.status, updated_at: old.updated_at, changed_by: by, changed_model: model, why: why ?? null, snapshot: old }] }
  const s = shapeStrategy(merged, { id: old.id, version: merged.version, status: patch.status ?? old.status, history: merged.history, now })
  s.proposed_by = old.proposed_by ?? by; s.proposed_model = old.proposed_model ?? model; s.updated_by = by; s.updated_model = model; s.update_why = why ?? null
  if (patch.status === undefined) s.status = old.status
  const problems = validateStrategy(s)
  if (problems.length) throw new Error('strategy: update refused, nothing written:\n- ' + problems.join('\n- '))
  const strategies = doc.strategies.map((x, i) => (i === idx ? s : x))
  const saved = saveStrategies(root, { ...doc, strategies }, dryRun)
  return { said: `Updated strategy ${s.id} to v${s.version} (${s.status})`, strategy: s, revision: saved.revision, ...(dryRun ? { dry_run: true } : {}) }
}

/** Activate a strategy for track agents; by owner records the owner's approval words. */
export function activateStrategy(root, id, { by = 'agent', model = null, words = null, now = new Date(), dryRun = false } = {}) {
  const doc = readStrategies(root); const old = doc.strategies.find((x) => x.id === clean(id))
  if (!old) throw new Error(`strategy: ${id} is not in the strategy library`)
  if (old.status === 'retired') throw new Error(`strategy: ${id} is retired; propose a new version instead of reactivating it`)
  const s = { ...old, status: 'active', updated_at: noMs(now), ...(by === 'owner' ? { owner_approved_by: 'owner', owner_approved_at: noMs(now), owner_words: clean(words) || null } : { activated_by: by, activated_model: model ?? null, activated_at: noMs(now) }) }
  const problems = validateStrategy(s)
  if (problems.length) throw new Error('strategy: activation refused:\n- ' + problems.join('\n- '))
  const saved = saveStrategies(root, { ...doc, strategies: doc.strategies.map((x) => (x.id === s.id ? s : x)) }, dryRun)
  return { said: `Activated strategy ${s.id} v${s.version}`, strategy: s, revision: saved.revision, ...(dryRun ? { dry_run: true } : {}) }
}

export function retireStrategy(root, id, { by = 'agent', model = null, why = null, now = new Date(), dryRun = false } = {}) {
  const doc = readStrategies(root); const old = doc.strategies.find((x) => x.id === clean(id))
  if (!old) throw new Error(`strategy: ${id} is not in the strategy library`)
  const s = { ...old, status: 'retired', updated_at: noMs(now), retired_by: by, retired_model: model ?? null, retired_why: clean(why) || null }
  const saved = saveStrategies(root, { ...doc, strategies: doc.strategies.map((x) => (x.id === s.id ? s : x)) }, dryRun)
  return { said: `Retired strategy ${s.id}`, strategy: s, revision: saved.revision, ...(dryRun ? { dry_run: true } : {}) }
}

/** The active strategy that best fits a job/track: track match first, then scope profile/keywords/job title. */
export function selectStrategy(root, { track = null, profile = null, role = '', company = '' } = {}) {
  const list = readStrategies(root).strategies.filter((s) => s.status === 'active')
  if (!list.length) return null
  const norm = (v) => String(v ?? '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()
  const roleNorm = norm(role); const companyNorm = norm(company); const context = `${roleNorm} ${companyNorm}`.trim()
  let best = null
  for (const s of list) {
    let score = 0
    if (track && s.track === clean(track)) score += 400
    const sc = s.scope ?? {}
    if (profile && (sc.profiles ?? []).includes(clean(profile))) score += 80
    for (const k of sc.keywords ?? []) { const n = norm(k); if (n.length >= 3 && context.includes(n)) score += 20 + n.length }
    for (const k of sc.role_families ?? []) { const n = norm(k); if (n.length >= 3 && roleNorm.includes(n)) score += 20 + n.length }
    if (score > 0 && (!best || score > best.score || (score === best.score && String(s.id).localeCompare(String(best.strategy.id)) < 0))) best = { score, strategy: s }
  }
  return best?.strategy ?? null
}

/* ------------------------------- research notes ------------------------------- */

export function readResearch(root) {
  const file = researchPath(root)
  if (!existsSync(file)) return { schema: RESEARCH_SCHEMA, notes: [] }
  const notes = []
  const bad = []
  for (const [i, line] of readFileSync(file, 'utf8').split('\n').entries()) {
    if (!line.trim()) continue
    try { notes.push(JSON.parse(line)) } catch { bad.push(i + 1) }
  }
  return { schema: RESEARCH_SCHEMA, notes, ...(bad.length ? { bad_lines: bad } : {}) }
}

/** Append one research note (question, findings, sources); evidence for strategies. Append-only. */
export function addResearch(root, input = {}, { now = new Date(), dryRun = false, by = 'agent', model = null } = {}) {
  const p = []
  if (!clean(input.track)) p.push('track is required')
  if (!clean(input.question)) p.push('question is required')
  if (!clean(input.findings)) p.push('findings is required')
  if (!CONFIDENCE.includes(clean(input.confidence) || 'medium')) p.push(`confidence must be one of ${CONFIDENCE.join(', ')}`)
  const sources = (Array.isArray(input.sources) ? input.sources : []).map((x) => ({ title: clean(x?.title), url: clean(x?.url), publisher: clean(x?.publisher) || null, date: clean(x?.date) || null }))
  if (!sources.length) p.push('at least one source is required')
  for (const [i, s] of sources.entries()) {
    if (!s.title) p.push(`source ${i + 1} needs a title`)
    if (!validHttp(s.url)) p.push(`source ${i + 1} needs an http(s) URL`)
  }
  if (p.length) throw new Error('research: refused, nothing written:\n- ' + p.join('\n- '))
  const rec = {
    schema: RESEARCH_SCHEMA, ts: noMs(now), by, model: model ?? null, track: clean(input.track), question: clean(input.question),
    findings: clean(input.findings), sources, confidence: clean(input.confidence) || 'medium', strategy_ids: strList(input.strategy_ids), caveats: clean(input.caveats) || null,
  }
  if (!dryRun) {
    const file = researchPath(root); mkdirSync(dirname(file), { recursive: true })
    withLock(file, () => { const was = existsSync(file) ? readFileSync(file, 'utf8') : ''; writeFileSync(file, was.replace(/\n*$/, (m) => (m ? '\n' : '')) + JSON.stringify(rec) + '\n') })
  }
  return { said: `Added research note on ${rec.track}: ${rec.question.slice(0, 80)}`, note: rec, ...(dryRun ? { dry_run: true } : {}) }
}

/* ------------------------------- job search paths ------------------------------- */

export function readPaths(root) {
  const dir = join(paths(root).root, PATHS_DIR)
  const list = []
  if (existsSync(dir)) for (const name of readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
    const x = readJson(join(dir, name), null); if (x && x.app_id) list.push(x)
  }
  return { schema: PATH_SCHEMA, paths: list }
}

export function readPath(root, appId) {
  if (!APP_ID.test(String(appId ?? ''))) throw new Error(`path: "${appId}" is not an app_id`)
  const x = readJson(pathFile(root, appId), null)
  return x && x.app_id ? x : null
}

export function showPath(root, appId) {
  const x = readPath(root, appId)
  if (!x) throw new Error(`path: ${appId} has no job search path yet (hj path create ${appId} --strategy <id>)`)
  return x
}

/** Create the path for a job from a strategy (idempotent): its steps start pending, its contacts empty. */
export function createPath(root, appId, { strategy = null, track = null, ownerAgent = null, contacts = [], migratedFrom = null, notes = [], now = new Date(), dryRun = false } = {}) {
  if (!APP_ID.test(String(appId ?? ''))) throw new Error(`path: "${appId}" is not an app_id`)
  const existing = readPath(root, appId)
  if (existing) return { said: `Path for ${appId} already exists (${existing.strategy_id ?? 'no strategy'})`, path: existing, existed: true }
  let strat = null
  if (strategy) {
    strat = typeof strategy === 'string' ? readStrategies(root).strategies.find((x) => x.id === clean(strategy)) : strategy
    if (!strat) throw new Error(`path: strategy ${strategy} is not in the library`)
    if (strat.status !== 'active') throw new Error(`path: strategy ${strat.id} is ${strat.status}; activate it before creating paths`)
  }
  const steps = (strat?.steps ?? []).map((s) => ({
    id: s.id, label: s.label, actor: s.actor ?? 'agent', action: s.action ?? null, tool: s.tool ?? null, channel: s.channel ?? null,
    depends_on: s.depends_on ?? [], approval: s.approval ?? null, when: s.when ?? null, status: 'pending', due: null, note: null, done_at: null,
  }))
  const rec = {
    schema: PATH_SCHEMA, app_id: appId, track: clean(track ?? strat?.track) || null, strategy_id: strat?.id ?? null, strategy_version: strat?.version ?? null,
    owner_agent: clean(ownerAgent) || (track ? `hax-track-${clean(track)}` : 'hax'), state: 'open', steps, contacts: Array.isArray(contacts) ? contacts : [],
    blockers: [], outcome: null, next_action: steps.find((s) => s.status === 'pending')?.label ?? null,
    notes: Array.isArray(notes) ? notes : [], ...(migratedFrom ? { migrated_from: migratedFrom } : {}), created_at: noMs(now), updated_at: noMs(now),
  }
  writeJsonFile(pathFile(root, appId), rec, dryRun)
  return { said: `Created the path for ${appId} from ${strat ? `${strat.id} v${strat.version}` : 'no strategy'} (${steps.length} step${steps.length === 1 ? '' : 's'})`, path: rec, ...(dryRun ? { dry_run: true } : {}) }
}

function savePath(root, rec, dryRun, now) {
  rec.updated_at = noMs(now)
  rec.next_action = rec.steps?.find((s) => s.status !== 'done' && s.status !== 'skipped')?.label ?? null
  writeJsonFile(pathFile(root, rec.app_id), rec, dryRun)
}

/** Update one step of a job's path. */
export function updatePathStep(root, appId, stepId, { status, note = null, due = null, by = 'agent', model = null, now = new Date(), dryRun = false } = {}) {
  if (!STEP_STATUS.includes(status)) throw new Error(`path: status must be one of ${STEP_STATUS.join(', ')}`)
  const rec = showPath(root, appId)
  const step = rec.steps.find((s) => s.id === clean(stepId))
  if (!step) throw new Error(`path: ${appId} has no step ${stepId} (${rec.steps.map((s) => s.id).join(', ')})`)
  step.status = status
  if (note !== null) step.note = clean(note)
  if (due !== null) step.due = clean(due) || null
  if (status === 'done') step.done_at = noMs(now)
  step.last_by = by; step.last_model = model ?? null
  const blockers = rec.steps.filter((s) => s.status === 'waiting_owner' || s.status === 'blocked').map((s) => ({ step: s.id, label: s.label, status: s.status, note: s.note ?? null }))
  rec.blockers = blockers
  savePath(root, rec, dryRun, now)
  return { said: `Path ${appId}: ${step.label} is ${status}${note ? ` (${clean(note)})` : ''}`, path: rec, ...(dryRun ? { dry_run: true } : {}) }
}

/** Record the job's outcome and close the path. */
export function setPathOutcome(root, appId, { outcome, note = null, by = 'agent', model = null, now = new Date(), dryRun = false } = {}) {
  if (!clean(outcome)) throw new Error('path outcome: outcome is required (e.g. submitted, rejected, offer, withdrawn, no_response, not_applied)')
  const rec = showPath(root, appId)
  rec.outcome = { status: clean(outcome), note: clean(note) || null, at: noMs(now), by, model: model ?? null }
  rec.state = ['withdrawn', 'rejected', 'offer', 'closed', 'not_applied', 'no_response'].includes(clean(outcome)) ? 'closed' : rec.state
  savePath(root, rec, dryRun, now)
  return { said: `Path ${appId}: outcome recorded as ${rec.outcome.status}`, path: rec, ...(dryRun ? { dry_run: true } : {}) }
}

/** Reassign a job's path to the owning track agent (e.g. Hax -> hax-track-<id> after a track is agreed). */
export function updatePathOwner(root, appId, ownerAgent, { now = new Date(), dryRun = false } = {}) {
  const rec = showPath(root, appId)
  rec.owner_agent = clean(ownerAgent) || 'hax'
  if (rec.track && rec.owner_agent === 'hax') rec.track = rec.track
  rec.notes = [...(rec.notes ?? []), { at: noMs(now), note: `Owner set to ${rec.owner_agent}` }]
  savePath(root, rec, dryRun, now)
  return rec
}

/** The record of the one-time migration from the old generic way-ins to strategy paths (legacy allowlist). */
export function readWayMigration(root) {
  const x = readJson(join(paths(root).root, WAY_MIGRATION_FILE), null)
  if (!x || !Array.isArray(x.app_ids)) return { schema: WAY_MIGRATION_SCHEMA, migrated_at: null, app_ids: [], counts: null }
  return { schema: WAY_MIGRATION_SCHEMA, migrated_at: x.migrated_at ?? null, app_ids: x.app_ids.map(clean).filter(Boolean), counts: x.counts ?? null }
}

export function writeWayMigration(root, rec, { dryRun = false } = {}) {
  const out = { schema: WAY_MIGRATION_SCHEMA, migrated_at: rec.migrated_at ?? null, app_ids: [...new Set((rec.app_ids ?? []).map(clean).filter(Boolean))], counts: rec.counts ?? null }
  writeJsonFile(join(paths(root).root, WAY_MIGRATION_FILE), out, dryRun)
  return out
}

export function asStrategyText(s) {
  const L = [`${s.id} v${s.version} [${s.status}] — ${s.title}`, `Track: ${s.track} · people policy: ${s.people_policy} · reviewed ${s.reviewed_at}`, '', s.thesis, '', 'Channels:']
  for (const c of s.channels) L.push(`- ${c.label}${c.description ? `: ${c.description}` : ''}${c.effort ? ` (${c.effort})` : ''}`)
  L.push('', 'Steps:')
  for (const x of s.steps) L.push(`- ${x.id}: ${x.label} [actor ${x.actor}${x.tool ? `, ${x.tool}` : ''}${x.approval ? `, approval: ${x.approval}` : ''}]`)
  L.push('', 'Evidence:')
  for (const e of s.evidence) L.push(`- ${e.title}${e.publisher ? ` (${e.publisher})` : ''}${e.date ? `, ${e.date}` : ''}: ${e.claim} — ${e.url}`)
  if (s.eligibility?.length) L.push('', 'Eligibility: ' + s.eligibility.join('; '))
  if (s.artefacts?.length) L.push('', 'Artefacts: ' + s.artefacts.join('; '))
  return L.join('\n')
}

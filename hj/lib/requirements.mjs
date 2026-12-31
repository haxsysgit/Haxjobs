// Plan 058 slice 1: what HaxJobs works out for a person before running a step.
//
// A requirement is a condition that belongs to an ability, a strategy or a step. It is not a stage between them. The
// person's real state decides whether it is present, missing or a gate at the action. A missing or untrustworthy state
// is missing, never satisfied. No secret value leaves this module.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { basename, join } from 'node:path'
import { resolve as resolveModel } from '../model/lib/objects.mjs'
import { APPROVAL_TYPES, readApprovals } from './approvals.mjs'
import { CONNECTION_LABEL, connectionStatus } from './connections.mjs'
import { credentialList, defaultBankPath, hostMatches, normalizeHost, readBank } from './cred.mjs'
import { abilityOf } from './ladder.mjs'
import { loadModel } from './model.mjs'
import { PERMISSION_ROWS, readPermissions } from './permissions.mjs'
import { paths } from './root.mjs'
import { readRecipes } from './watchrecipes.mjs'

export const REQUIREMENT_KINDS = Object.freeze(['connection', 'login', 'document', 'fact', 'permission', 'approval', 'source', 'limit', 'local'])
export const REQUIREMENT_STATES = Object.freeze(['present', 'missing', 'gate'])
export const REQUIREMENT_STATUSES = REQUIREMENT_STATES

const LIMITS = Object.freeze(['hours_per_week', 'tokens_per_week', 'runs_for_days'])
const LOCALS = Object.freeze(['person-folder', 'model', 'app'])
const PROOFS = Object.freeze(['record', 'look', 'mail', 'file', 'person'])
const EVIDENCE_TYPES = new Set(['experience', 'education', 'project', 'skill', 'achievement'])
const APPROVAL_WORDS = Object.freeze({
  submit: 'send an application',
  declaration: 'sign a declaration',
  sign_in: 'sign in',
  mail_action: 'act on mail',
  standing_rule: 'set a standing rule',
  signup: 'create an account',
  code_share: 'share a code',
  reset: 'reset an account',
  send: 'send a message',
})
const LIMIT_LABELS = Object.freeze({
  hours_per_week: 'Weekly time limit',
  tokens_per_week: 'Weekly model budget',
  runs_for_days: 'Days the plan may run',
})
const LIMIT_UNITS = Object.freeze({ hours_per_week: 'hours a week', tokens_per_week: 'tokens a week', runs_for_days: 'days' })
const LOCAL_LABELS = Object.freeze({ 'person-folder': 'Person folder', model: 'Person record file', app: 'App code' })
const FACT_LABELS = Object.freeze({ 'person/right-to-work': 'Right to work', 'preference/location': 'Where you can work' })

const fail = (message) => { throw new Error(`requirement: ${message}`) }
const plain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const text = (value, where, max = 300) => {
  if (typeof value !== 'string' || !value.trim()) fail(`${where} is needed`)
  if (value.trim().length > max) fail(`${where} must be ${max} letters or fewer`)
  return value.trim()
}
const known = (value, keys, where) => {
  if (!plain(value)) fail(`${where} must be an object`)
  for (const key of Object.keys(value)) if (!keys.includes(key)) fail(`${where} has an unknown field "${key}"`)
  return value
}

export function requirementKey(req) { return `${req.kind}:${req.ref}` }

/** One requirement as data. A bare "browser" or "mail" is the older ability shorthand. */
export function validateRequirement(raw, where = 'a requirement') {
  if (typeof raw === 'string' && CONNECTION_LABEL[raw]) return { kind: 'connection', ref: raw }
  known(raw, ['kind', 'ref', 'label', 'why'], where)
  if (!REQUIREMENT_KINDS.includes(raw.kind)) fail(`${where} kind must be one of ${REQUIREMENT_KINDS.join(', ')}`)
  let ref = text(raw.ref, `${where} ref`)
  if (raw.kind === 'connection' && !CONNECTION_LABEL[ref]) fail(`${where} connection must be browser or mail`)
  if (raw.kind === 'login') {
    const host = normalizeHost(ref)
    if (!host) fail(`${where} login must name a web host, such as jobs.example.com`)
    ref = host
  }
  if (raw.kind === 'document' && ref !== 'cv' && !(basename(ref) === ref && /\.md$/i.test(ref))) fail(`${where} document must be "cv" or a .md file name in the CV folder`)
  if (raw.kind === 'fact' && ref !== 'basics' && !/^[a-z-]+\/[a-z0-9-]+(?:\.[a-z_]+)?$/.test(ref)) fail(`${where} fact must be "basics" or a model path such as person/right-to-work`)
  if (raw.kind === 'permission' && !PERMISSION_ROWS.some((row) => row.id === ref)) fail(`${where} permission is not one of the permission rows`)
  if (raw.kind === 'approval' && !APPROVAL_TYPES.includes(ref)) fail(`${where} approval must be one of ${APPROVAL_TYPES.join(', ')}`)
  if (raw.kind === 'source' && ref !== '*' && !/^[a-z0-9][a-z0-9-]*$/.test(ref)) fail(`${where} source must be "*" or a saved recipe id`)
  if (raw.kind === 'limit' && !LIMITS.includes(ref)) fail(`${where} limit must be one of ${LIMITS.join(', ')}`)
  if (raw.kind === 'local' && !LOCALS.includes(ref)) fail(`${where} local part must be one of ${LOCALS.join(', ')}`)
  return {
    kind: raw.kind, ref,
    ...(raw.label !== undefined ? { label: text(raw.label, `${where} label`, 160) } : {}),
    ...(raw.why !== undefined ? { why: text(raw.why, `${where} why`, 400) } : {}),
  }
}

export function validateRequirements(value, where = 'requirements') {
  if (value === undefined || value === null) return []
  if (!Array.isArray(value) || value.length > 50) fail(`${where} must be a list of 50 or fewer`)
  return value.map((item, i) => validateRequirement(item, `${where} ${i + 1}`))
}

/** What is incomplete in an ability's contract, or an empty list when it is whole. */
export function contractProblems(ability) {
  if (!plain(ability)) return ['it is not an object']
  const problems = []
  for (const key of ['id', 'label', 'does']) if (typeof ability[key] !== 'string' || !ability[key].trim()) problems.push(`it has no ${key}`)
  if (typeof ability.sends !== 'boolean') problems.push('it does not say whether it sends')
  if (!Array.isArray(ability.tools)) problems.push('it has no tools list')
  if (!Array.isArray(ability.needs)) problems.push('it has no needs list')
  else {
    try { validateRequirements(ability.needs, `ability ${ability.id ?? ''} needs`.trim()) } catch (error) { problems.push(error.message) }
  }
  if (!Array.isArray(ability.proves) || !ability.proves.length) problems.push('it has no proof kinds')
  else if (ability.proves.some((kind) => !PROOFS.includes(kind))) problems.push('its proof kinds must be record, look, mail, file or person')
  if (typeof ability.records !== 'string' || !ability.records.trim()) problems.push('it does not say what it records')
  return problems
}

const permissionRow = (id) => PERMISSION_ROWS.find((row) => row.id === id) ?? null

export function requirementLabel(req) {
  if (req.label) return req.label
  if (req.kind === 'connection') return CONNECTION_LABEL[req.ref] ?? req.ref
  if (req.kind === 'login') return `Saved login for ${req.ref}`
  if (req.kind === 'document') return req.ref === 'cv' ? 'A base CV' : `Base CV: ${req.ref}`
  if (req.kind === 'fact') return req.ref === 'basics' ? 'Enough of your record' : `Person record: ${FACT_LABELS[req.ref] ?? req.ref}`
  if (req.kind === 'permission') return `Permission: ${permissionRow(req.ref)?.label ?? req.ref}`
  if (req.kind === 'approval') return `Owner approval: ${APPROVAL_WORDS[req.ref] ?? req.ref}`
  if (req.kind === 'source') return req.ref === '*' ? 'Saved watch recipe' : `Watch recipe: ${req.ref}`
  if (req.kind === 'limit') return LIMIT_LABELS[req.ref] ?? req.ref
  if (req.kind === 'local') return LOCAL_LABELS[req.ref] ?? req.ref
  return req.ref
}

function missingBasics(root) {
  const model = loadModel(root)
  const objects = Object.keys(model.objects ?? {})
  const has = (test) => objects.some(test)
  let profiles = 0
  try {
    const file = paths(root).profiles
    if (existsSync(file)) {
      const doc = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))
      if (Array.isArray(doc.profiles)) profiles = doc.profiles.length
    }
  } catch { profiles = 0 }
  return [
    ...(has((path) => EVIDENCE_TYPES.has(path.split('/')[0])) ? [] : ['what they have done or learnt']),
    ...(profiles || has((path) => path.startsWith('track/')) ? [] : ['what work they want']),
    ...(has((path) => path === 'preference/location') ? [] : ['where they can work and how far they will travel']),
    ...(has((path) => path === 'person/right-to-work') ? [] : ['their right to work']),
  ]
}

function cvsIn(root) {
  const dir = paths(root).cvDir
  if (!existsSync(dir)) return []
  return readdirSync(dir).filter((name) => name.endsWith('.md') && !/^readme\.md?$/i.test(name)).filter((name) => {
    try { return statSync(join(dir, name)).isFile() && statSync(join(dir, name)).size > 0 } catch { return false }
  })
}

function requirementState(root, req, options = {}) {
  const { strategy = null, now = new Date(), env = process.env, browserPath = null, browserToken = undefined, bankFile = null } = options
  const present = (detail = '') => ({ state: 'present', detail, action: null })
  const missing = (detail, action) => ({ state: 'missing', detail, action })
  const gate = (detail) => ({ state: 'gate', detail, action: null })

  if (req.kind === 'connection') {
    const status = connectionStatus(root, { env, browserPath, browserToken })
    const c = status[req.ref]
    if (c?.connected) return present(`${c.label} is connected.`)
    return missing(c?.help || `Connect ${CONNECTION_LABEL[req.ref] ?? req.ref}, then check again.`, c?.help || `Connect ${CONNECTION_LABEL[req.ref] ?? req.ref}, then check again.`)
  }
  if (req.kind === 'login') {
    const bank = readBank(bankFile ?? defaultBankPath())
    const found = credentialList(bank).some((entry) => hostMatches(req.ref, entry.hosts))
    if (found) return present('A saved login for this site is available.')
    return missing(`No saved login for ${req.ref} yet.`, `Add a saved login for ${req.ref}, then check again.`)
  }
  if (req.kind === 'document') {
    const files = cvsIn(root)
    if (req.ref === 'cv') return files.length ? present('A base CV is in your folder.') : missing('No base CV is in your folder yet.', 'Add a base CV on You, then check again.')
    return files.includes(req.ref) ? present(`${req.ref} is in your folder.`) : missing(`${req.ref} is not in your CV folder yet.`, `Add ${req.ref} as a base CV on You, then check again.`)
  }
  if (req.kind === 'fact') {
    if (req.ref === 'basics') {
      const missingFacts = missingBasics(root)
      return missingFacts.length ? missing(`Still to ask: ${missingFacts.join('; ')}.`, 'Answer Hax on You, then check again.') : present('Enough of your record is filled in.')
    }
    const model = loadModel(root)
    return resolveModel(model, req.ref).ok ? present('This fact is in your record.') : missing('This fact is not in your record yet.', 'Add it on You or ask Hax, then check again.')
  }
  if (req.kind === 'permission') {
    const perm = readPermissions(root, { now })
    if (perm.closed || perm.valid === false) return missing('Your permission settings cannot be trusted, so every tool is closed.', 'Check Settings > Permissions, then try again.')
    const row = perm.rows.find((x) => x.id === req.ref)
    if (!row) return missing('That permission row is not available.', 'Check Settings > Permissions, then try again.')
    if (row.value === 'never') return missing(row.say, `Change "${row.label}" in Settings if this work should run.`)
    if (row.value === 'always') return present(row.say)
    return gate(`${row.label}: ${row.say}`)
  }
  if (req.kind === 'approval') {
    const ledger = readApprovals(root, { now })
    if (ledger.valid === false) return missing('The approval record cannot be trusted, so nothing can be sent.', 'Check the owner approval record, then try again.')
    return gate('You say yes to each one at the moment it is about to happen. A plan cannot do that for you.')
  }
  if (req.kind === 'source') {
    const recipes = readRecipes(root)
    if (req.ref === '*') return recipes.length ? present('A saved watch recipe is ready.') : missing('No saved watch recipe yet.', 'Save a watch recipe in Search and watch, then check again.')
    return recipes.some((r) => r.id === req.ref) ? present(`The watch recipe ${req.ref} is ready.`) : missing(`The watch recipe ${req.ref} is not saved.`, `Save or restore the watch recipe ${req.ref} in Search and watch, then check again.`)
  }
  if (req.kind === 'limit') {
    const value = strategy?.limits?.[req.ref]
    if (value === null || value === undefined || !Number.isFinite(value)) return missing(`No ${String(LIMIT_LABELS[req.ref] ?? req.ref).toLowerCase()} is set on this plan.`, 'Set this limit in the plan or tell Hax, then check again.')
    return present(`Set to ${value} ${LIMIT_UNITS[req.ref] ?? ''}.`.trim())
  }
  if (req.kind === 'local') {
    if (req.ref === 'person-folder') {
      const doc = JSON.parse(readFileSync(join(root, 'hax.person.json'), 'utf8'))
      return doc?.schema === 'hax.person/1' && doc?.person?.id ? present('The person folder can be read.') : missing('The person folder is not complete.', 'Set up the person folder again.')
    }
    if (req.ref === 'model') {
      loadModel(root)
      return present('The person record file can be read.')
    }
    const packageFile = join(import.meta.dirname, '..', '..', 'harness', 'dsh', 'haxjobs', 'package.json')
    const pkg = JSON.parse(readFileSync(packageFile, 'utf8'))
    return pkg?.name ? present('The app code is present.') : missing('The app code is not complete.', 'Reinstall or repair the HaxJobs app.')
  }
  return missing('This requirement cannot be checked.', 'Check the plan and try again.')
}

/** Resolve one requirement against the person's current state. A broken check is missing, never satisfied. */
export function resolveRequirement(root, req, options = {}) {
  const label = requirementLabel(req)
  const base = { ...req, key: requirementKey(req), label }
  try {
    return { ...base, ...requirementState(root, req, options) }
  } catch {
    return { ...base, state: 'missing', detail: 'This requirement cannot be checked right now.', action: 'Check the person folder and the app, then try again.' }
  }
}

/**
 * Every requirement a strategy and its steps declare, with the ability's own needs and any source recipe each step
 * names. Route-level requirements are part of every step. Requirements are deduplicated by kind and ref so the card
 * does not repeat the same need.
 */
export function resolveStrategyRequirements(root, strategy, options = {}) {
  const context = { ...options, strategy }
  const resolved = new Map()
  const order = []
  const add = (raw, from) => {
    let req
    try { req = validateRequirement(raw, 'a strategy requirement') } catch {
      const key = `invalid:${order.length}`
      const item = { key, kind: 'local', ref: 'invalid', label: 'A requirement in this plan cannot be read', state: 'missing', detail: 'The plan has a requirement that cannot be read.', action: 'Ask Hax to change the plan, then check again.', from: [from] }
      resolved.set(key, item); order.push(key)
      return key
    }
    const key = requirementKey(req)
    if (!resolved.has(key)) {
      resolved.set(key, { ...resolveRequirement(root, req, context), from: [from] })
      order.push(key)
    } else {
      const item = resolved.get(key)
      if (!item.from.includes(from)) item.from.push(from)
    }
    return key
  }

  const strategyKeys = (strategy.requirements ?? []).map((raw) => add(raw, 'strategy'))
  const steps = {}
  for (const part of strategy.parts ?? []) {
    for (const step of part.steps ?? []) {
      const keys = [...strategyKeys]
      for (const raw of step.requirements ?? []) keys.push(add(raw, `step:${step.id}`))
      const ability = step.ability ? abilityOf(step.ability) : null
      if (ability) for (const raw of ability.needs ?? []) keys.push(add(raw, `ability:${step.ability}`))
      for (const recipe of step.recipes ?? []) keys.push(add({ kind: 'source', ref: recipe }, `recipe:${recipe}`))
      const unique = [...new Set(keys)]
      steps[step.id] = {
        requirements: unique.map((key) => resolved.get(key)),
        blocked: unique.some((key) => resolved.get(key).state === 'missing'),
      }
    }
  }
  const requirements = order.map((key) => resolved.get(key))
  return {
    requirements,
    missing: requirements.filter((r) => r.state === 'missing'),
    gates: requirements.filter((r) => r.state === 'gate'),
    steps,
  }
}

/** The requirements of one ability on its own, for a run the person directly commanded and no strategy step covers. */
export function resolveAbilityRequirements(root, abilityId, options = {}) {
  const ability = abilityOf(abilityId)
  if (!ability) return { requirements: [], missing: [], gates: [], problems: [`HaxJobs has no ability "${abilityId}"`] }
  const problems = contractProblems(ability)
  let list = []
  try {
    list = validateRequirements(ability.needs ?? [], `ability ${abilityId} needs`).map((req) => resolveRequirement(root, req, options))
  } catch (error) {
    return { requirements: [], missing: [], gates: [], problems: [...problems, error.message] }
  }
  const seen = new Set()
  const resolved = list.filter((req) => { if (seen.has(req.key)) return false; seen.add(req.key); return true })
  return { requirements: resolved, missing: resolved.filter((r) => r.state === 'missing'), gates: resolved.filter((r) => r.state === 'gate'), problems }
}

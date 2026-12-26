// Plan 053b slices 6 and 7: the comparison rule, written and hashed before a batch or a watch begins. A rule says
// exactly what would count as a drop or a rollback. The hash of the rule is kept with the change or watch, so the rule
// that judges a result must be the same rule that was registered before the result was seen.
import { createHash } from 'node:crypto'
import { cleanInt, cleanText } from './store.mjs'

export const RULE_SCHEMA = 'haxjobs.creator.rule/1'
export const TRIAL_MODE = 'trial'
export const WATCH_MODE = 'watch'
export const TRIAL_ALLOW = Object.freeze({ answer_fall: 0, first_call_fall: 0, refusal_rise: 0, target_faults_more: 0 })
export const WATCH_TOLERANCE = Object.freeze({ target_faults: 0, refusals: 0, unfinished: 0, new_recurring_faults: 0, corrections: 0 })
const TOP_KEYS = new Set(['schema', 'mode', 'about', 'target', 'allow', 'tolerance', 'tolerance_by', 'hash'])
const TRIAL_ABOUT = 'Accuracy first: keep a change only when no known answer falls, no run after is unfinished or has an invalid record, no case is peeked at or fixture written, first calls do not fall, the target fault happens less often, and refused calls do not rise.'
const WATCH_ABOUT = 'Strict by default: roll back when the next twenty real Hax runs are worse than the twenty before. The target fault, refused calls, unfinished runs and errors, new recurring faults and person corrections must not rise. The owner may allow a small tolerance, which is recorded in the rule.'

const bad = (message) => { throw new Error(`creator rule: ${message}`) }
const isPlain = (value) => value !== null && typeof value === 'object' && !Array.isArray(value) && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null)

/** A stable copy of a value: object keys sorted, so two equal rules always hash the same. */
export function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical)
  if (isPlain(value)) return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonical(value[key])]))
  return value
}

/** The hash of a rule, leaving out its own hash field. */
export function ruleHash(rule) {
  if (!isPlain(rule)) bad('a rule must be an object')
  const { hash: _hash, ...rest } = rule
  return createHash('sha256').update(JSON.stringify(canonical(rest))).digest('hex')
}

/** A target fault: the tool and the safe reason words that runs.mjs records. */
export function cleanTarget(target, field = 'target') {
  if (!isPlain(target)) bad(`${field} must name a fault, with tool and why`)
  const tool = cleanText(target.tool, { field: `${field}.tool`, max: 80 })
  const why = cleanText(target.why, { field: `${field}.why`, max: 200 })
  return { tool, why }
}

/** The rule for one trial comparison (slice 6). It is always accuracy first: every allowance is nought. */
export function trialRule({ target } = {}) {
  if (!target) bad('a trial rule needs the target fault it is trying to fix')
  return {
    schema: RULE_SCHEMA,
    mode: TRIAL_MODE,
    about: TRIAL_ABOUT,
    target: cleanTarget(target),
    allow: { ...TRIAL_ALLOW },
  }
}

/**
 * The rule for watching a kept change (slice 7). Everything starts strict. The owner may allow a tolerance of a small
 * number of worse runs; a tolerance above nought needs `by: 'owner'`, so Hax cannot loosen its own rule.
 */
export function watchRule({ target = null, tolerance = {}, by = null } = {}) {
  if (!isPlain(tolerance)) bad('tolerance must be an object')
  for (const key of Object.keys(tolerance)) if (!Object.hasOwn(WATCH_TOLERANCE, key)) bad(`tolerance.${key} is not one of ${Object.keys(WATCH_TOLERANCE).join(', ')}`)
  const filled = {}
  let loosened = false
  for (const key of Object.keys(WATCH_TOLERANCE)) {
    const value = cleanInt(tolerance[key] ?? 0, { field: `tolerance.${key}`, min: 0, max: 20 })
    filled[key] = value
    if (value > 0) loosened = true
  }
  if (loosened && by !== 'owner') bad('only the owner can set a tolerance above nought')
  return {
    schema: RULE_SCHEMA,
    mode: WATCH_MODE,
    about: WATCH_ABOUT,
    target: target === null || target === undefined ? null : cleanTarget(target),
    tolerance: filled,
    ...(loosened ? { tolerance_by: 'owner' } : {}),
  }
}

/** Checks a rule and its own hash, if it has one. Returns the rule unchanged. */
export function checkRule(rule, expectedMode = null) {
  if (!isPlain(rule)) bad('a rule must be an object')
  if (rule.schema !== RULE_SCHEMA) bad(`a rule needs schema "${RULE_SCHEMA}"`)
  if (rule.mode !== TRIAL_MODE && rule.mode !== WATCH_MODE) bad(`a rule needs mode "${TRIAL_MODE}" or "${WATCH_MODE}"`)
  if (expectedMode && rule.mode !== expectedMode) bad(`this needs a ${expectedMode} rule, not a ${rule.mode} rule`)
  for (const key of Object.keys(rule)) if (!TOP_KEYS.has(key)) bad(`a rule has no "${key}" field`)
  if (rule.about !== undefined && typeof rule.about !== 'string') bad('about must be words')
  if (rule.target !== null && rule.target !== undefined) cleanTarget(rule.target)
  else if (rule.mode === TRIAL_MODE) bad('a trial rule needs a target fault')
  if (rule.mode === TRIAL_MODE) {
    if (!isPlain(rule.allow)) bad('a trial rule needs an allow block')
    const keys = Object.keys(rule.allow)
    for (const key of keys) if (!Object.hasOwn(TRIAL_ALLOW, key)) bad(`allow.${key} is not one of ${Object.keys(TRIAL_ALLOW).join(', ')}`)
    for (const key of Object.keys(TRIAL_ALLOW)) if (rule.allow[key] !== 0) bad(`a trial rule is always accuracy first, so allow.${key} must be 0`)
    if (rule.tolerance !== undefined || rule.tolerance_by !== undefined) bad('a trial rule has no tolerance; tolerance belongs to a watch rule')
  }
  if (rule.mode === WATCH_MODE) {
    if (rule.allow !== undefined) bad('a watch rule has no allow block; it uses tolerance')
    if (!isPlain(rule.tolerance)) bad('a watch rule needs a tolerance block')
    for (const key of Object.keys(rule.tolerance)) if (!Object.hasOwn(WATCH_TOLERANCE, key)) bad(`tolerance.${key} is not one of ${Object.keys(WATCH_TOLERANCE).join(', ')}`)
    for (const key of Object.keys(WATCH_TOLERANCE)) cleanInt(rule.tolerance[key] ?? 0, { field: `tolerance.${key}`, min: 0, max: 20 })
    const loosened = Object.keys(WATCH_TOLERANCE).some((key) => (rule.tolerance[key] ?? 0) > 0)
    if (loosened && rule.tolerance_by !== 'owner') bad('a tolerance above nought must be set by the owner')
  }
  if (rule.hash !== undefined) {
    if (typeof rule.hash !== 'string' || rule.hash !== ruleHash(rule)) bad('the rule has changed since it was registered; a pre-registered rule cannot be swapped after the results are seen')
  }
  return rule
}

/** Copies a rule with its hash attached. Registering a rule is computing and keeping this hash before any batch runs. */
export function registerRule(rule, expectedMode = null) {
  checkRule(rule, expectedMode)
  return { ...rule, hash: ruleHash(rule) }
}

export const withRuleHash = registerRule

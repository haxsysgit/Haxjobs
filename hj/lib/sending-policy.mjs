// Plan 042 S10: the first-month rule and automatic sending. This never sends or submits anything. It answers one question
// for a proposed agent submit/send: may this exact action go ahead? Safe by default: in the first month, for other role
// kinds, without an explicit live switch, or without every check, the answer is no. Live switching is an owner gate.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { FIRST_MONTH_DAYS, firstMonth as firstMonthOf, readiness as readinessOf, readRecords } from './learning.mjs'
import { ownerEntries, ownerRegisterFile, recordOwner } from './owner-register.mjs'
import { labelledContract } from './assess/gates.mjs'
import { readPermissions } from './permissions.mjs'
import { submitFrozen } from './freeze.mjs'
import { paths } from './root.mjs'

export const SENDING_ACTIONS = Object.freeze(['submit', 'send'])
export const EARNED_ROLE_KINDS = Object.freeze(['agency', 'temporary'])
export const POLICY_SCHEMA = 'hax.sendingPolicy/1'

const clean = (v) => (typeof v === 'string' ? v.trim() : '')
const roleKindOf = (value) => {
  const kind = clean(value).toLowerCase()
  if (!kind) return 'other'
  return kind === 'agency' || kind === 'temporary' ? kind : 'other'
}
const truthy = (v) => v === true || v === 'always' || v === 'earned' || v === 'allow'

/**
 * Decide whether an agent may submit or send for one role. `action` is 'submit' or 'send'.
 * `liveEnabled` is the owner's live switch for automatic sending; default false.
 * `personAllows` is the person's own permission for this kind/site; `modelPrecise` says the model covers that site's
 * form; `hostApproval` says the host approval path was met for this exact action; `frozen` says submit/send is frozen.
 * `history` may carry a readiness object (for tests); otherwise readiness is read from the learning records.
 * `firstMonth` may carry a firstMonth object; otherwise it is read from the learning records.
 */
export function evaluateSendingPolicy(root, {
  action,
  roleType,
  site,
  form = null,
  now = new Date(),
  liveEnabled = false,
  personAllows = false,
  modelPrecise = false,
  hostApproval = false,
  frozen = null,
  history = null,
  firstMonth = null,
} = {}) {
  const reasons = []
  const actor = clean(action)
  if (!SENDING_ACTIONS.includes(actor)) throw new Error('sending policy: action must be submit or send')
  const kind = roleKindOf(roleType)
  let isFrozen = frozen
  if (isFrozen === null || isFrozen === undefined) { try { isFrozen = submitFrozen(root) } catch { isFrozen = true } }
  const checks = { first_month: false, role_kind: false, live_switch: liveEnabled === true, permission: truthy(personAllows), model: truthy(modelPrecise), history: false, host_approval: truthy(hostApproval), freeze: !truthy(isFrozen) }

  let month = firstMonth
  if (!month) {
    try { month = firstMonthOf(root, { now }) } catch (error) { reasons.push(`The first-month rule could not be read (${String(error?.message ?? error)}), so agent ${actor} stays off.`); month = { in_first_month: true, agent_submit_blocked: true, agent_send_blocked: true } }
  }
  const blockedByMonth = month?.in_first_month === true || (actor === 'submit' ? month?.agent_submit_blocked === true : month?.agent_send_blocked === true)
  checks.first_month = !blockedByMonth
  if (blockedByMonth) reasons.push('The person is still in their first month, so agents do not submit or send. Sign-in and account creation are not affected.')

  checks.role_kind = EARNED_ROLE_KINDS.includes(kind)
  if (!checks.role_kind) reasons.push('Only agency and temporary roles may be sent or submitted by an agent. This role stays owner-named and owner-approved.')

  if (!checks.live_switch) reasons.push('Automatic sending is not switched on for the live search. Only the owner can switch it on.')

  if (!checks.permission) reasons.push('The person\'s permission does not allow this kind of agent send on this site.')

  if (!checks.model) reasons.push('The model is not precise enough for this site or form yet.')

  let ready = false
  try {
    // History is about how cleanly this form on this site has gone, whatever kind of role it was for.
    const h = history ?? readinessOf(root, { site: clean(site) || undefined, form: form ?? undefined, now })
    ready = h?.ready === true
    if (!ready) reasons.push('The recorded history for this site and form is not clean enough yet.')
    else if (h?.evidence_only === true) reasons.push('History is clean enough, but it is evidence only; the other checks still apply.')
  } catch (error) { reasons.push(`The recorded history could not be read (${String(error?.message ?? error)}), so sending stays off.`) }
  checks.history = ready

  if (!checks.host_approval) reasons.push('The host approval path for this exact action has not been met.')

  if (!checks.freeze) reasons.push('Submits and sends are frozen right now.')

  const allowed = Object.values(checks).every(Boolean)
  if (allowed) reasons.push(`Automatic sending allows this ${actor} for a ${kind} role on ${clean(site) || 'this site'}.`)
  return {
    schema: POLICY_SCHEMA,
    at: (now instanceof Date ? now : new Date(now)).toISOString().replace(/\.\d{3}Z$/, 'Z'),
    action: actor,
    role_kind: kind,
    site: clean(site) || null,
    allowed,
    live_enabled: checks.live_switch,
    checks,
    reasons,
    note: 'Policy only. A live send or submit still needs its host approval and every other rule; this never sends by itself.',
  }
}

/** Plain one-line summary for a policy result. */
export function policySummary(result) {
  if (!result || typeof result !== 'object') return 'No sending policy result.'
  return `Agent ${result.action ?? 'send'} for a ${result.role_kind ?? 'role'} role: ${result.allowed ? 'allowed' : 'not allowed'}.`
}


const APP_ID = /^\d{4}-\d{2}-\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*$/
const flat = (v) => String(v ?? '').replace(/\s+/g, ' ').trim().toLowerCase()

/**
 * Plan 042 S10: the role kind for one role, from the advert facts the assess step recorded and checked against the
 * saved advert. `agency` when the facts say so with words that are in the advert; `temporary` when the advert's own
 * contract words say temp or temporary. Anything else, including a fixed-term or unstated contract, is `other`.
 */
export function roleKindFor(root, appId) {
  try {
    if (!APP_ID.test(String(appId))) return 'other'
    const role = join(paths(root).applications, String(appId))
    const file = join(role, 'assess', 'facts.json')
    const posting = join(role, 'posting.md')
    if (!existsSync(file) || !existsSync(posting)) return 'other'
    const contract = JSON.parse(readFileSync(file, 'utf8')).data?.contract ?? {}
    const advert = readFileSync(posting, 'utf8')
    const quoted = flat(contract.quote) && flat(advert).includes(flat(contract.quote)) ? flat(contract.quote) : ''
    if (contract.value === 'agency' && quoted) return 'agency'
    if (/\btemp(?:orary)?\b/.test(`${quoted} ${flat(labelledContract(advert))}`)) return 'temporary'
  } catch { /* unreadable record: other */ }
  return 'other'
}


/**
 * One fill or send on one site, kept in the owner's register so automatic sending never rests on a file Hax can write.
 * Only the app's own form tool calls this, after the step really happened.
 */
export function recordSendingHistory(root, { kind, site, form = 'application', ok = true, mismatches = 0 }, { now = new Date() } = {}) {
  if (!clean(site) || (kind !== 'fill_result' && kind !== 'submission')) return false
  return recordOwner(root, 'sending_history', clean(site), { kind, form, ok: ok === true, mismatches }, { now })
}

const historyOf = (root) => ownerEntries(root, 'sending_history').map((line) => ({ ...line.value, site: line.key, at: line.at }))

/**
 * Locked (owner, 22 December 2026): every application needs the person's yes, so this always says no. It is kept, and
 * tested with `unlocked`, for when that is looked at again.
 * The submit-path decision for automatic sending. The owner's Settings switch is the standing permission and host
 * approval path for eligible agency and temporary roles; every other check still applies: first month, clean recorded
 * history for that site, no freeze, the role kind from the advert's facts, the browser and prepare permissions, and a
 * fill the model covered completely (`answeredByHax` and `uncovered` describe this fill). Off by default. When this
 * says no, the normal owner-named submit card is used.
 */
export function automaticSubmitDecision(root, { appId, site = '', host = '', answeredByHax = 0, uncovered = 0, now = new Date(), unlocked = false } = {}) {
  const enabled = unlocked === true
  if (!enabled) return { schema: POLICY_SCHEMA, enabled, allowed: false, role_kind: 'other', checks: {}, reasons: ["Every application needs the person's yes."] }
  const where = clean(host) || clean(site)
  const permissions = readPermissions(root, { now })
  const personAllows = !permissions.closed && permissions.values.browser !== 'never' && permissions.values.prepare !== 'never'
  const nowDate = now instanceof Date ? now : new Date(now)

  // In a real person folder the history, and the age of that history, come from the owner's register alone, plus any
  // refusals or corrections in the person's records (those can only count against).
  let history = null
  let month = null
  if (ownerRegisterFile(root)) {
    const kept = historyOf(root)
    const against = readRecords(root).records.filter((r) => r.kind === 'refusal' || r.kind === 'correction')
    history = readinessOf(root, { site: where, form: 'application', records: [...kept, ...against], now })
    const oldest = Math.min(...kept.map((r) => Date.parse(r.at)).filter(Number.isFinite))
    const recorded = firstMonthOf(root, { now })
    if (!Number.isFinite(oldest) || nowDate.getTime() - oldest < FIRST_MONTH_DAYS * 24 * 60 * 60 * 1000) month = { in_first_month: true, agent_submit_blocked: true, agent_send_blocked: true }
    else month = recorded
  }

  const policy = evaluateSendingPolicy(root, {
    action: 'submit', roleType: roleKindFor(root, appId), site: where, form: 'application', now,
    liveEnabled: true, hostApproval: enabled, personAllows, history, firstMonth: month,
    modelPrecise: Number(answeredByHax) === 0 && Number(uncovered) === 0,
  })
  return { ...policy, enabled }
}

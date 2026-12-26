// Plan 053b slice 6: one change record at a time. A change starts as `trying`, while code compares old and new on
// the same cases. If the judge keeps it, it waits on the person's card (`waiting`), and only one change may wait. If
// the judge drops it, the record stays with the reason (`dropped`). The card's answer settles a waiting record as
// `accepted` or `declined`. The app's approvals and screens call these functions later; this module touches neither.
//
// A record holds the fault, the cause, one logical change in words, the hash of the diff (never the diff itself), the
// test that proves the change, and the pre-registered comparison rule with its hash. Everything is an append-only
// event under <app home>/creator/events.jsonl, outside the person's folder.
import {
  cleanHash, cleanSlug, cleanText, nowIso, readEvents, resolveStore, transactEvents,
} from './store.mjs'
import { checkRule, cleanTarget, registerRule, ruleHash } from './rules.mjs'

export const CHANGE_SCHEMA = 'haxjobs.creator.change/1'
export const CHANGE_STATUSES = Object.freeze(['trying', 'waiting', 'dropped', 'accepted', 'declined', 'withdrawn'])
const ACTIVE = new Set(['trying', 'waiting'])
const OUTCOMES = Object.freeze(['accepted', 'declined', 'withdrawn'])
const bad = (message) => { throw new Error(`creator: ${message}`) }
const isPlain = (value) => value !== null && typeof value === 'object' && !Array.isArray(value) && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null)

function cleanFault(fault) {
  const target = cleanTarget(fault, 'fault')
  return { tool: target.tool, why: target.why }
}

function cleanTest(test) {
  if (typeof test === 'string') return cleanText(test, { field: 'test', max: 500 })
  if (!isPlain(test)) bad('test must be words, or an object with name, command, result and passed')
  const out = {}
  for (const key of Object.keys(test)) if (!['name', 'command', 'result', 'passed'].includes(key)) bad(`test has no "${key}" field; use name, command, result and passed`)
  if (test.name !== undefined) out.name = cleanText(test.name, { field: 'test.name', max: 120 })
  if (test.command !== undefined) out.command = cleanText(test.command, { field: 'test.command', max: 240 })
  if (test.result !== undefined) out.result = cleanText(test.result, { field: 'test.result', max: 240 })
  if (test.passed !== undefined) {
    if (typeof test.passed !== 'boolean') bad('test.passed must be true or false')
    out.passed = test.passed
  }
  if (!Object.keys(out).length) bad('test must not be empty')
  return out
}

function cleanReasons(reasons) {
  if (!Array.isArray(reasons)) bad('reasons must be a list')
  return reasons.map((entry, n) => {
    if (typeof entry === 'string') return { code: 'dropped', says: cleanText(entry, { field: `reasons[${n}]`, max: 300 }) }
    if (!isPlain(entry)) bad(`reasons[${n}] must be words or an object with code and says`)
    const code = entry.code === undefined ? 'dropped' : cleanSlug(entry.code, `reasons[${n}].code`, 40)
    const says = cleanText(entry.says, { field: `reasons[${n}].says`, max: 300 })
    return { code, says }
  })
}

function foldChanges(events) {
  const changes = new Map()
  for (const event of events) {
    if (!event.type.startsWith('change_')) continue
    if (typeof event.id !== 'string' || !event.id) bad(`change event ${event.type} has no change id`)
    if (event.type === 'change_created') {
      if (changes.has(event.id)) bad(`change ${event.id} was created twice`)
      const rule = checkRule(event.rule, 'trial')
      if (event.rule_hash !== ruleHash(rule)) bad(`change ${event.id} has a rule that does not match its registered hash`)
      changes.set(event.id, {
        schema: CHANGE_SCHEMA, id: event.id, status: 'trying', fault: event.fault, cause: event.cause, change: event.change,
        diff_hash: event.diff_hash, test: event.test, rule, rule_hash: event.rule_hash,
        created_at: event.at, updated_at: event.at, metrics: null, reason: null, reasons: [], resolved_at: null,
      })
      continue
    }
    const change = changes.get(event.id)
    if (!change) bad(`change event ${event.type} names change ${event.id}, which was never created`)
    if (event.type === 'change_kept') {
      if (change.status !== 'trying') bad(`change ${event.id} was kept after it was ${change.status}`)
      if (event.rule_hash !== change.rule_hash) bad(`change ${event.id} was kept against a different rule than it registered`)
      change.status = 'waiting'
      change.metrics = event.metrics ?? null
      change.kept_at = event.at
      change.updated_at = event.at
      continue
    }
    if (event.type === 'change_dropped') {
      if (change.status !== 'trying') bad(`change ${event.id} was dropped after it was ${change.status}`)
      if (event.rule_hash !== change.rule_hash) bad(`change ${event.id} was dropped against a different rule than it registered`)
      change.status = 'dropped'
      change.reason = event.reason
      change.reasons = event.reasons ?? []
      change.metrics = event.metrics ?? null
      change.dropped_at = event.at
      change.updated_at = event.at
      continue
    }
    if (event.type === 'change_resolved') {
      if (change.status !== 'waiting') bad(`change ${event.id} was answered after it was ${change.status}`)
      if (!OUTCOMES.includes(event.outcome)) bad(`change ${event.id} has an unknown answer "${String(event.outcome)}"`)
      change.status = event.outcome
      if (event.reason !== undefined) change.reason = event.reason
      change.resolved_at = event.at
      change.updated_at = event.at
      continue
    }
    bad(`unknown change event ${event.type}`)
  }
  return [...changes.values()]
}

/** Every change record, oldest first. */
export function readChanges(store) {
  return foldChanges(readEvents(store))
}

export const listChanges = readChanges

/** The change that is being tried or waiting on the person, or null. */
export function currentChange(store) {
  const active = readChanges(store).filter((change) => ACTIVE.has(change.status))
  if (active.length > 1) {
    if (active.some((change) => change.status === 'waiting')) bad('more than one change is waiting for the person; the record is not in a state this version can continue')
    bad('more than one change is being tried at once; the record is not in a state this version can continue')
  }
  return active[0] ?? null
}

export const activeChange = currentChange

function checkRuleMatch(change, rule) {
  if (rule === null || rule === undefined) return
  checkRule(rule, 'trial')
  if (ruleHash(rule) !== change.rule_hash) bad(`the comparison rule does not match the rule registered with change ${change.id}; a pre-registered rule cannot be swapped after the batch`)
}

/**
 * Opens one change. Refuses when a change is already being tried or waiting on the person.
 * Returns the stored change record.
 */
export function createChange(store, { fault, cause, change, diff_hash, test, rule, id = null, now = new Date() } = {}) {
  const opened = resolveStore(store)
  const cleanFaultRow = cleanFault(fault)
  const cleanCause = cleanText(cause, { field: 'cause', max: 240 })
  const cleanChange = cleanText(change, { field: 'change', max: 500 })
  const cleanDiff = cleanHash(diff_hash, 'diff_hash')
  const cleanTestRow = cleanTest(test)
  if (!rule) bad('a change needs its pre-registered comparison rule')
  const registered = registerRule(rule, 'trial')
  const givenId = id === null || id === undefined ? null : cleanSlug(id, 'id', 64)
  const at = nowIso(now)
  return transactEvents(opened, ({ events, append }) => {
    const changes = foldChanges(events)
    const open = changes.filter((change) => ACTIVE.has(change.status))
    if (open.length) {
      const one = open[0]
      bad(one.status === 'waiting'
        ? `change ${one.id} is waiting for the person's answer; only one change may wait at a time`
        : `change ${one.id} is still being tried; finish or drop it before starting another`)
    }
    let changeId = givenId
    if (changeId === null) {
      let n = changes.length + 1
      while (changes.some((row) => row.id === `change-${n}`)) n += 1
      changeId = `change-${n}`
    } else if (changes.some((row) => row.id === changeId)) {
      bad(`change ${changeId} already exists`)
    }
    const added = append({
      type: 'change_created', at, id: changeId, fault: cleanFaultRow, cause: cleanCause, change: cleanChange,
      diff_hash: cleanDiff, test: cleanTestRow, rule: registered, rule_hash: registered.hash,
    })
    return foldChanges([...events, added]).find((row) => row.id === changeId)
  }, { now })
}

/**
 * Keeps a trying change: it becomes the one waiting change and goes on the person's card. The rule used must be the
 * one registered when the change was opened.
 */
export function keepChange(store, { id, rule = null, metrics = null, now = new Date() } = {}) {
  const opened = resolveStore(store)
  if (typeof id !== 'string' || !id.trim()) bad('keep needs the change id')
  const at = nowIso(now)
  return transactEvents(opened, ({ events, append }) => {
    const changes = foldChanges(events)
    const change = changes.find((row) => row.id === id)
    if (!change) bad(`there is no change ${id}`)
    if (change.status !== 'trying') bad(`change ${id} is ${change.status}, so it cannot be kept`)
    checkRuleMatch(change, rule)
    if (changes.some((row) => row.id !== id && row.status === 'waiting')) bad('another change is already waiting for the person; only one change may wait at a time')
    const added = append({ type: 'change_kept', at, id, metrics: metrics ?? null, rule_hash: change.rule_hash })
    return foldChanges([...events, added]).find((row) => row.id === id)
  }, { now })
}

/**
 * Drops a trying change and keeps why. `reason` is the short line shown in the record; `reasons` keeps each reason
 * code and sentence from the judge. At least one of them is needed.
 */
export function dropChange(store, { id, reason = null, reasons = [], metrics = null, rule = null, now = new Date() } = {}) {
  const opened = resolveStore(store)
  if (typeof id !== 'string' || !id.trim()) bad('drop needs the change id')
  const cleanReasonRows = cleanReasons(reasons)
  let cleanReason
  if (reason !== null && reason !== undefined) cleanReason = cleanText(reason, { field: 'reason', max: 500 })
  else {
    const joined = cleanReasonRows.map((entry) => entry.says).join('; ')
    if (!joined) bad('a dropped change needs a reason, so the record says why it was dropped')
    cleanReason = cleanText(joined.slice(0, 500), { field: 'reason', max: 500 })
  }
  const at = nowIso(now)
  return transactEvents(opened, ({ events, append }) => {
    const changes = foldChanges(events)
    const change = changes.find((row) => row.id === id)
    if (!change) bad(`there is no change ${id}`)
    if (change.status !== 'trying') bad(`change ${id} is ${change.status}, so it cannot be dropped`)
    checkRuleMatch(change, rule)
    const added = append({ type: 'change_dropped', at, id, reason: cleanReason, reasons: cleanReasonRows, metrics: metrics ?? null, rule_hash: change.rule_hash })
    return foldChanges([...events, added]).find((row) => row.id === id)
  }, { now })
}

/** Settles the one waiting change when the person answers their card, or when Hax withdraws it. */
export function settleWaiting(store, { id, outcome, reason = null, now = new Date() } = {}) {
  const opened = resolveStore(store)
  if (typeof id !== 'string' || !id.trim()) bad('settle needs the change id')
  if (!OUTCOMES.includes(outcome)) bad(`outcome must be one of ${OUTCOMES.join(', ')}`)
  const cleanReason = reason === null || reason === undefined ? null : cleanText(reason, { field: 'reason', max: 300 })
  const at = nowIso(now)
  return transactEvents(opened, ({ events, append }) => {
    const changes = foldChanges(events)
    const change = changes.find((row) => row.id === id)
    if (!change) bad(`there is no change ${id}`)
    if (change.status !== 'waiting') bad(`change ${id} is ${change.status}, so it is not waiting for an answer`)
    const added = append({ type: 'change_resolved', at, id, outcome, ...(cleanReason === null ? {} : { reason: cleanReason }) })
    return foldChanges([...events, added]).find((row) => row.id === id)
  }, { now })
}

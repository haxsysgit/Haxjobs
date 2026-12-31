// Plan 053b slice 7: watch the next twenty real Hax runs against the twenty before, and put the old version back
// when the kept change turns out worse. The watch is taken from a snapshot record: the twenty before, their metrics
// and their cursor, written once when the watch starts in <app home>/creator/events.jsonl. Later runs are compared
// with that snapshot, never with a fresh reading of the before period.
//
// Rollback is code-owned and injectable: it checks the watched version is still current, refuses while busy, calls
// release.mjs useVersion(from, { how: 'watch', ... }) without `knowing` (so a newer record shape is never bypassed),
// tells the person in plain words through postForyouNote (or an injected notifier), and records `rolled_back`. It is
// not wired to run by itself yet; the lead decides the live wiring after review.
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { postForyouNote } from '../foryou-post.mjs'
import { openPerson } from '../home.mjs'
import { leaseShow as modelLeaseShow, leaseExpired as modelLeaseExpired } from '../modellease.mjs'
import { leaseShow as dataLeaseShow, leaseExpired as dataLeaseExpired } from '../data/lease.mjs'
import { readQueue } from '../wakequeue.mjs'
import {
  cleanAmount, cleanError, cleanInt, cleanSlug, cleanText, isoOf, nowIso, readEvents, resolveStore, transactEvents,
} from './store.mjs'
import { checkRule, cleanTarget, registerRule, ruleHash } from './rules.mjs'

export const WATCH_SCHEMA = 'haxjobs.creator.watch/1'
export const WATCH_RUNS = 20
const bad = (message) => { throw new Error(`creator: ${message}`) }
const releaseUnavailable = (name) => () => { throw new Error(`creator: ${name} is not available in this build; the app supplies the release step`) }
const isPlain = (value) => value !== null && typeof value === 'object' && !Array.isArray(value) && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null)
const short = (value, max = 160) => String(value ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max)
const dayOf = (iso) => String(iso).slice(0, 10)

function countCorrections(value, field = 'corrections') {
  if (value === undefined || value === null) return 0
  if (Array.isArray(value)) return value.length
  return cleanInt(value, { field, min: 0 })
}

/** One run from the run record (hj/lib/runs.mjs), kept to safe fields: no chat text, no page text, no secrets. */
export function compactRun(raw, index = 0) {
  if (!isPlain(raw)) bad(`run ${index + 1} must be an object`)
  const run = {
    who: raw.who === undefined ? 'hax' : cleanText(raw.who, { field: `run ${index + 1} who`, max: 40 }),
    at: isoOf(raw.at, `run ${index + 1} at`),
    chat: cleanText(raw.chat ?? raw.chat_id ?? `chat-${index + 1}`, { field: `run ${index + 1} chat`, max: 120 }),
    ended: raw.ended === undefined ? 'completed' : cleanText(raw.ended, { field: `run ${index + 1} ended`, max: 60 }),
    refused: cleanInt(raw.refused ?? 0, { field: `run ${index + 1} refused`, min: 0 }),
    same_again: cleanInt(raw.same_again ?? 0, { field: `run ${index + 1} same_again`, min: 0 }),
  }
  if (raw.steps !== undefined) run.steps = cleanInt(raw.steps, { field: `run ${index + 1} steps`, min: 0 })
  if (raw.calls !== undefined) run.calls = cleanInt(raw.calls, { field: `run ${index + 1} calls`, min: 0 })
  if (raw.retries !== undefined) run.retries = cleanInt(raw.retries, { field: `run ${index + 1} retries`, min: 0 })
  if (raw.minutes !== undefined) run.minutes = cleanAmount(raw.minutes, `run ${index + 1} minutes`)
  if (raw.hax !== undefined && raw.hax !== null) run.hax = cleanText(raw.hax, { field: `run ${index + 1} hax`, max: 80 })
  if (raw.faults !== undefined) {
    if (!Array.isArray(raw.faults)) bad(`run ${index + 1} faults must be a list`)
    if (raw.faults.length > 50) bad(`run ${index + 1} has more than 50 faults`)
    run.faults = raw.faults.map((fault, n) => {
      if (!isPlain(fault)) bad(`run ${index + 1} fault ${n + 1} must be an object`)
      return {
        tool: cleanText(fault.tool, { field: `run ${index + 1} fault ${n + 1} tool`, max: 80 }),
        why: cleanText(fault.why, { field: `run ${index + 1} fault ${n + 1} why`, max: 160 }),
        ...(fault.at !== undefined ? { at: isoOf(fault.at, `run ${index + 1} fault ${n + 1} at`) } : {}),
      }
    })
  } else run.faults = []
  return run
}

function normaliseRuns(runs) {
  if (!Array.isArray(runs)) bad('runs must be a list')
  return runs.map((raw, index) => compactRun(raw, index))
}

const orderRuns = (a, b) => a.at.localeCompare(b.at) || a.chat.localeCompare(b.chat) || a._index - b._index
const withIndex = (runs) => runs.map((run, index) => ({ ...run, _index: index }))
const stripIndex = (run) => { const { _index, ...rest } = run; return rest }

/** Faults that came back in these runs: two days, or three times in one day, worst first (the runs.mjs rule). */
export function recurringFaultsOf(runs) {
  const rows = normaliseRuns(runs).filter((run) => run.who === 'hax')
  const seen = new Map()
  for (const run of rows) {
    for (const fault of run.faults) {
      const key = `${fault.tool} | ${fault.why}`
      const found = seen.get(key) ?? { tool: fault.tool, why: fault.why, at: [], chats: new Set() }
      found.at.push(fault.at ?? run.at)
      found.chats.add(run.chat)
      seen.set(key, found)
    }
  }
  return [...seen.values()].map((found) => {
    const times = found.at.length
    const days = new Set(found.at.map(dayOf)).size
    return {
      tool: found.tool, why: found.why, key: `${found.tool} | ${found.why}`, times, days,
      first: dayOf(found.at.reduce((a, b) => (a < b ? a : b))), last: dayOf(found.at.reduce((a, b) => (a > b ? a : b))),
    }
  }).filter((fault) => fault.days >= 2 || fault.times >= 3)
    .sort((a, b) => b.days - a.days || b.times - a.times || a.tool.localeCompare(b.tool) || a.why.localeCompare(b.why))
}

/** Counts and rates for a cohort of real Hax runs. Other rows (track agents, helpers) are ignored. */
export function cohortMetrics(runs, { target = null, corrections = 0 } = {}) {
  const rows = normaliseRuns(runs).filter((run) => run.who === 'hax')
  const wanted = target === null || target === undefined ? null : cleanTarget(target)
  let targetFaults = 0, targetFaultRuns = 0, faultsTotal = 0, refusals = 0, unfinished = 0, errors = 0, repeats = 0, repeatRuns = 0
  const ended = {}
  for (const run of rows) {
    faultsTotal += run.faults.length
    const hits = wanted ? run.faults.filter((fault) => fault.tool === wanted.tool && fault.why === wanted.why).length : 0
    targetFaults += hits
    if (hits) targetFaultRuns += 1
    refusals += run.refused
    if (run.ended !== 'completed') unfinished += 1
    if (run.ended === 'error') errors += 1
    repeats += run.same_again
    if (run.same_again > 0) repeatRuns += 1
    ended[run.ended] = (ended[run.ended] ?? 0) + 1
  }
  const recurring = recurringFaultsOf(rows)
  return {
    runs: rows.length,
    chats: new Set(rows.map((run) => run.chat)).size,
    ended,
    unfinished,
    errors,
    refusals,
    target_faults: targetFaults,
    target_fault_runs: targetFaultRuns,
    faults_total: faultsTotal,
    repeats,
    repeat_runs: repeatRuns,
    recurring_faults: recurring,
    recurring_keys: recurring.map((fault) => fault.key),
    corrections: countCorrections(corrections),
  }
}

/** Metrics for the twenty before and the twenty after. */
export function watchMetrics(beforeRuns, afterRuns, { target = null, beforeCorrections = 0, afterCorrections = 0 } = {}) {
  const before = cohortMetrics(beforeRuns, { target, corrections: beforeCorrections })
  const after = cohortMetrics(afterRuns, { target, corrections: afterCorrections })
  return { before, after, delta: deltaOf(before, after) }
}

function deltaOf(before, after, newRecurring = null) {
  return {
    runs: after.runs - before.runs,
    target_faults: after.target_faults - before.target_faults,
    refusals: after.refusals - before.refusals,
    unfinished: after.unfinished - before.unfinished,
    errors: after.errors - before.errors,
    new_recurring_faults: newRecurring === null ? null : newRecurring,
    corrections: after.corrections - before.corrections,
    repeats: after.repeats - before.repeats,
  }
}

/** The last twenty real Hax runs at or before `now`, with the cursor where the watch begins. */
export function selectBeforeCohort(runs, { now = new Date(), count = WATCH_RUNS } = {}) {
  const nowMs = Date.parse(isoOf(now, 'now'))
  const rows = withIndex(normaliseRuns(runs).filter((run) => run.who === 'hax' && Date.parse(run.at) <= nowMs)).sort(orderRuns).map(stripIndex)
  const before = rows.slice(-count)
  const last = before.at(-1) ?? null
  return { before, cursor: last ? { at: last.at, chat: last.chat } : null, available: rows.length, count }
}

/** The first twenty real Hax runs after the snapshot's cursor. Fewer than twenty means the watch waits. */
export function selectAfterCohort(runs, snapshot, { count = WATCH_RUNS } = {}) {
  if (!isPlain(snapshot) || !isPlain(snapshot.cursor)) bad('a watch snapshot needs a cursor')
  const { at, chat } = snapshot.cursor
  const after = withIndex(normaliseRuns(runs).filter((run) => run.who === 'hax'))
    .filter((run) => run.at > at || (run.at === at && run.chat > chat))
    .sort(orderRuns).slice(0, count).map(stripIndex)
  return { after, needed: count, have: after.length, waiting: after.length < count }
}

function foldWatches(events) {
  const watches = new Map()
  for (const event of events) {
    if (!['watch_started', 'watch_held', 'watch_skipped', 'rollback_deferred', 'rollback_refused', 'rolled_back'].includes(event.type)) continue
    if (event.type === 'watch_started') {
      const id = event.watch_id
      if (typeof id !== 'string' || !id) bad('a watch_started event has no watch id')
      if (watches.has(id)) bad(`watch ${id} was started twice`)
      const rule = checkRule(event.rule, 'watch')
      if (event.rule_hash !== ruleHash(rule)) bad(`watch ${id} has a rule that does not match its registered hash`)
      watches.set(id, {
        schema: WATCH_SCHEMA, id, status: 'watching', from: cleanInt(event.from, { field: 'from', min: 1 }), to: cleanInt(event.to, { field: 'to', min: 1 }),
        rule, rule_hash: event.rule_hash, target: event.target ?? rule.target ?? null, cursor: event.cursor, since: event.since,
        before: event.before, before_metrics: event.before_metrics, before_corrections: event.before_corrections ?? 0,
        started_at: event.at, deferred: [],
      })
      continue
    }
    const watch = watches.get(event.watch_id)
    if (!watch) bad(`event ${event.type} names watch ${String(event.watch_id)}, which was never started`)
    if (event.type === 'rollback_deferred') {
      if (watch.status !== 'watching') bad(`watch ${watch.id} was deferred after it was ${watch.status}`)
      watch.deferred.push({ at: event.at, reason: short(event.reason, 160) })
      continue
    }
    if (watch.status !== 'watching') bad(`event ${event.type} names watch ${watch.id}, which was already ${watch.status}`)
    if (event.type === 'watch_held') {
      watch.status = 'held'
      watch.held_at = event.at
      watch.metrics = event.metrics ?? null
      watch.reasons = event.reasons ?? []
      continue
    }
    if (event.type === 'watch_skipped') {
      watch.status = 'stale'
      watch.skipped_at = event.at
      watch.skip_reason = event.reason
      watch.current = event.current ?? null
      continue
    }
    if (event.type === 'rollback_refused') {
      watch.status = 'refused'
      watch.refused_at = event.at
      watch.code = event.code
      watch.error = event.error
      watch.notified = event.notified === true
      if (event.note_id) watch.note_id = event.note_id
      watch.metrics = event.metrics ?? null
      watch.reasons = event.reasons ?? []
      continue
    }
    if (event.type === 'rolled_back') {
      watch.status = 'rolled_back'
      watch.rolled_back_at = event.at
      watch.from_version = event.from
      watch.to_version = event.to
      watch.release = event.release ?? null
      watch.reasons = event.reasons ?? []
      watch.metrics = event.metrics ?? null
      watch.notified = event.notified === true
      if (event.note_id) watch.note_id = event.note_id
      if (event.notify_error) watch.notify_error = event.notify_error
    }
  }
  return [...watches.values()]
}

/** Every watch record, oldest first. */
export function readWatches(store) {
  return foldWatches(readEvents(store))
}

/** The one watch still watching, or null. */
export function activeWatch(store) {
  const active = readWatches(store).filter((watch) => watch.status === 'watching')
  if (active.length > 1) bad('more than one watch is still watching; the record is not in a state this version can continue')
  return active[0] ?? null
}

/**
 * Starts a watch from the last twenty real Hax runs at or before `now`. Refuses with fewer than twenty, or while
 * another watch is still active. `rule` is a watch rule (watchRule), registered and hashed in the snapshot.
 */
export function startWatch({ store, from, to, rule, runs, corrections = 0, now = new Date(), id = null } = {}) {
  const opened = resolveStore(store)
  const cleanFrom = cleanInt(from, { field: 'from', min: 1 })
  const cleanTo = cleanInt(to, { field: 'to', min: 1 })
  if (cleanFrom === cleanTo) bad('a watch needs the version to go back to and the version being watched to be different')
  const registered = registerRule(rule, 'watch')
  const selected = selectBeforeCohort(runs, { now })
  if (selected.before.length < selected.count) bad(`a watch needs ${selected.count} real Hax runs before it starts; there are ${selected.before.length}`)
  const beforeCorrections = countCorrections(corrections)
  const beforeMetrics = cohortMetrics(selected.before, { target: registered.target, corrections: beforeCorrections })
  const at = nowIso(now)
  return transactEvents(opened, ({ events, append }) => {
    const watches = foldWatches(events)
    const live = watches.filter((watch) => watch.status === 'watching')
    if (live.length) bad(`watch ${live[0].id} is still watching; finish it before starting another`)
    const givenId = id === null || id === undefined ? null : cleanSlug(id, 'id', 64)
    let watchId = givenId
    if (watchId === null) {
      let n = watches.length + 1
      while (watches.some((watch) => watch.id === `watch-${n}`)) n += 1
      watchId = `watch-${n}`
    } else if (watches.some((watch) => watch.id === watchId)) bad(`watch ${watchId} already exists`)
    const added = append({
      type: 'watch_started', at, watch_id: watchId, from: cleanFrom, to: cleanTo, rule: registered, rule_hash: registered.hash,
      target: registered.target, cursor: selected.cursor, since: at, before: selected.before, before_metrics: beforeMetrics,
      before_corrections: beforeCorrections,
    })
    return foldWatches([...events, added]).find((watch) => watch.id === watchId)
  }, { now })
}

function asMetrics(input, rule, side) {
  if (!isPlain(input) && !Array.isArray(input)) bad(`the ${side} metrics could not be read`)
  if (Array.isArray(input)) return cohortMetrics(input, { target: rule.target })
  if (Array.isArray(input.runs)) return cohortMetrics(input.runs, { target: rule.target, corrections: countCorrections(input.corrections ?? 0) })
  const metrics = {
    runs: cleanInt(input.runs ?? 0, { field: `${side}.runs`, min: 0 }),
    target_faults: cleanInt(input.target_faults ?? 0, { field: `${side}.target_faults`, min: 0 }),
    refusals: cleanInt(input.refusals ?? 0, { field: `${side}.refusals`, min: 0 }),
    unfinished: cleanInt(input.unfinished ?? 0, { field: `${side}.unfinished`, min: 0 }),
    errors: cleanInt(input.errors ?? 0, { field: `${side}.errors`, min: 0 }),
    corrections: countCorrections(input.corrections ?? 0, `${side}.corrections`),
    repeats: cleanInt(input.repeats ?? 0, { field: `${side}.repeats`, min: 0 }),
  }
  if (Array.isArray(input.recurring_keys)) metrics.recurring_keys = [...new Set(input.recurring_keys.map((key) => short(key, 200)))]
  else if (Array.isArray(input.recurring_faults)) metrics.recurring_keys = input.recurring_faults.map((fault) => (typeof fault === 'string' ? short(fault, 200) : `${short(fault.tool, 80)} | ${short(fault.why, 160)}`))
  if (Number.isInteger(input.new_recurring_faults) && input.new_recurring_faults >= 0) metrics._new_recurring_faults = input.new_recurring_faults
  return metrics
}

/**
 * The worse rule for a watch, run on already-measured cohorts (or on run rows, which are measured here). Every check
 * allows up to the tolerance registered by the owner; by default the tolerance is nought and any rise rolls back.
 */
export function decideWatch({ before, after, rule } = {}) {
  checkRule(rule, 'watch')
  const hash = ruleHash(rule)
  const beforeMetrics = asMetrics(before, rule, 'before')
  const afterMetrics = asMetrics(after, rule, 'after')
  const tolerance = (key) => cleanInt(rule.tolerance?.[key] ?? 0, { field: `tolerance.${key}`, min: 0, max: 20 })
  const reasons = []

  if (afterMetrics.target_faults > beforeMetrics.target_faults + tolerance('target_faults')) {
    reasons.push({ code: 'target_faults_rose', says: `the target fault happened ${afterMetrics.target_faults} times in the watched runs against ${beforeMetrics.target_faults} before`, before: beforeMetrics.target_faults, after: afterMetrics.target_faults })
  }
  if (afterMetrics.refusals > beforeMetrics.refusals + tolerance('refusals')) {
    reasons.push({ code: 'refusals_rose', says: `refused calls rose from ${beforeMetrics.refusals} before to ${afterMetrics.refusals} in the watched runs`, before: beforeMetrics.refusals, after: afterMetrics.refusals })
  }
  if (afterMetrics.unfinished > beforeMetrics.unfinished + tolerance('unfinished')) {
    reasons.push({ code: 'unfinished_rose', says: `${afterMetrics.unfinished} watched runs did not finish against ${beforeMetrics.unfinished} before`, before: beforeMetrics.unfinished, after: afterMetrics.unfinished })
  }
  if (afterMetrics.errors > beforeMetrics.errors + tolerance('unfinished')) {
    reasons.push({ code: 'errors_rose', says: `${afterMetrics.errors} watched runs ended in an error against ${beforeMetrics.errors} before`, before: beforeMetrics.errors, after: afterMetrics.errors })
  }

  let newRecurring
  if (afterMetrics.recurring_keys !== undefined || beforeMetrics.recurring_keys !== undefined) {
    const known = new Set(beforeMetrics.recurring_keys ?? [])
    newRecurring = (afterMetrics.recurring_keys ?? []).filter((key) => !known.has(key))
  } else {
    newRecurring = Array.from({ length: afterMetrics._new_recurring_faults ?? 0 }, (_, n) => `new recurring fault ${n + 1}`)
  }
  if (newRecurring.length > tolerance('new_recurring_faults')) {
    reasons.push({ code: 'new_recurring_faults', says: `${newRecurring.length} new recurring faults came back: ${newRecurring.slice(0, 3).join('; ')}`, faults: newRecurring.slice(0, 10) })
  }
  if (afterMetrics.corrections > beforeMetrics.corrections + tolerance('corrections')) {
    reasons.push({ code: 'corrections_rose', says: `the person corrected ${afterMetrics.corrections} things during the watch against ${beforeMetrics.corrections} before`, before: beforeMetrics.corrections, after: afterMetrics.corrections })
  }

  const delta = deltaOf(beforeMetrics, afterMetrics, newRecurring.length)
  return {
    decision: reasons.length ? 'rollback' : 'hold',
    worse: reasons.length > 0,
    reasons,
    metrics: { before: beforeMetrics, after: afterMetrics, delta },
    rule,
    rule_hash: hash,
  }
}

export const judgeWatch = decideWatch

/** Known signs that the app is busy: a lease on the campaign or model, or a wake actually running. */
export function appBusy({ appHome, personRoot = null, now = new Date() } = {}) {
  let root = personRoot
  if (!root) {
    try { root = openPerson(appHome)?.dir ?? null } catch (error) { return { busy: true, reason: `could not tell whether the app is busy: ${cleanError(error)}` } }
  }
  if (!root || !existsSync(join(root, 'hax.person.json'))) return { busy: false, reason: null }
  try {
    const dataLease = dataLeaseShow(root)
    if (dataLease && !dataLeaseExpired(dataLease, now)) return { busy: true, reason: `the campaign data is in use by ${short(dataLease.holder, 60)}` }
    const modelLease = modelLeaseShow(root)
    if (modelLease && !modelLeaseExpired(modelLease, now)) return { busy: true, reason: `the applicant model is in use by ${short(modelLease.holder, 60)}` }
    const running = readQueue(root, { state: 'running' }).filter((entry) => entry.lease_until && Date.parse(entry.lease_until) > now.getTime())
    if (running.length) return { busy: true, reason: 'a scheduled wake is still running' }
    return { busy: false, reason: null }
  } catch (error) {
    return { busy: true, reason: `could not tell whether the app is busy: ${cleanError(error)}` }
  }
}

function busyState(value, fallback = 'the app is busy') {
  if (value === true) return { busy: true, reason: fallback }
  if (!value) return { busy: false, reason: null }
  if (isPlain(value)) {
    const busy = value.busy === true || (value.busy === undefined && Boolean(value.reason))
    if (!busy) return { busy: false, reason: null }
    return { busy: true, reason: typeof value.reason === 'string' && value.reason.trim() ? short(value.reason, 160) : fallback }
  }
  return { busy: Boolean(value), reason: fallback }
}

const NOTIFY_GO = { place: 'you', tab: 'settings' }

function rollbackWords(watch, afterCount) {
  return {
    title: `HaxJobs went back to version ${watch.from}`,
    text: `HaxJobs tried version ${watch.to}, and its next ${afterCount} real runs went worse than the ${watch.before.length} before. HaxJobs has gone back to version ${watch.from}, so the change is not used from the next start. You do not need to do anything.`,
  }
}

function refusedWords(watch, code, errorText) {
  const why = code === 'records'
    ? `version ${watch.to} saved some records in a form version ${watch.from} cannot read`
    : `the change could not be made${errorText ? `: ${errorText}` : ''}`
  return {
    title: `HaxJobs could not go back to version ${watch.from} by itself`,
    text: `The change in version ${watch.to} looked worse, but ${why}. Version ${watch.to} is still in use.`,
  }
}

function defaultNotify(payload, { appHome, personRoot, now }) {
  let root = personRoot
  if (!root) {
    try { root = openPerson(appHome)?.dir ?? null } catch (error) { return { ok: false, error: cleanError(error) } }
  }
  if (!root) return { ok: false, error: 'no person is open, so the person could not be told' }
  try {
    const out = postForyouNote(root, { source: 'hax', title: payload.title, text: payload.text, go: payload.go, now })
    return { ok: true, id: out.line.id }
  } catch (error) {
    return { ok: false, error: cleanError(error) }
  }
}

function tell(person, payload, context) {
  try {
    if (person.notify) {
      const out = person.notify(payload, context)
      if (out === false) return { ok: false, id: null }
      return { ok: true, id: typeof out?.id === 'string' ? out.id : typeof out?.line?.id === 'string' ? out.line.id : null }
    }
    const out = defaultNotify(payload, context)
    return { ok: out.ok !== false, id: out.id ?? null, ...(out.ok === false ? { error: out.error ?? 'the person could not be told' } : {}) }
  } catch (error) {
    return { ok: false, error: cleanError(error) }
  }
}

/**
 * Looks at the next twenty real Hax runs after the snapshot. Fewer than twenty waits. When the watched version is
 * worse, the old version comes back unless it is busy or the watched version is no longer current. Returns one of:
 * none, waiting, held, stale, busy, rolled_back, refused.
 */
export function checkWatch({
  store, appHome = null, runs, corrections = 0, now = new Date(), busy = null, isBusy = null, personRoot = null,
  releaseOpts = {}, deps = {}, notify = null,
} = {}) {
  if (!store && !appHome) bad('checkWatch needs the creator store or an app home folder')
  const opened = resolveStore(store ?? appHome)
  const watch = activeWatch(opened)
  if (!watch) return { status: 'none', rolled_back: false }
  const selected = selectAfterCohort(runs, watch, { count: WATCH_RUNS })
  if (selected.waiting) return { status: 'waiting', rolled_back: false, needed: selected.needed, have: selected.have, watch }
  const afterCorrections = countCorrections(corrections)
  const afterMetrics = cohortMetrics(selected.after, { target: watch.target, corrections: afterCorrections })
  const decision = decideWatch({ before: watch.before_metrics, after: afterMetrics, rule: watch.rule })
  const at = nowIso(now)

  if (!decision.worse) {
    return transactEvents(opened, ({ events, append }) => {
      const added = append({ type: 'watch_held', at, watch_id: watch.id, metrics: decision.metrics, reasons: [] })
      return { status: 'held', rolled_back: false, decision, metrics: decision.metrics, watch: foldWatches([...events, added]).find((row) => row.id === watch.id) }
    }, { now })
  }

  const current = Number((deps.currentNumber ?? releaseUnavailable('currentNumber'))(releaseOpts)) || null
  if (current !== watch.to) {
    return transactEvents(opened, ({ events, append }) => {
      const added = append({ type: 'watch_skipped', at, watch_id: watch.id, reason: 'version_moved', current, watched: watch.to })
      return { status: 'stale', rolled_back: false, current, watched: watch.to, decision, metrics: decision.metrics, watch: foldWatches([...events, added]).find((row) => row.id === watch.id) }
    }, { now })
  }

  const busyCheck = typeof isBusy === 'function'
    ? busyState(isBusy({ now, appHome: opened.appHome, watch }))
    : busy !== null && busy !== undefined
      ? busyState(busy)
      : busyState(appBusy({ appHome: opened.appHome, personRoot: personRoot ?? opened.personRoot, now }))
  if (busyCheck.busy) {
    return transactEvents(opened, ({ events, append }) => {
      const added = append({ type: 'rollback_deferred', at, watch_id: watch.id, reason: busyCheck.reason })
      return { status: 'busy', rolled_back: false, reason: busyCheck.reason, decision, metrics: decision.metrics, watch: foldWatches([...events, added]).find((row) => row.id === watch.id) }
    }, { now })
  }

  const person = { notify: notify ?? deps.notify ?? null }
  const useVersion = deps.useVersion ?? releaseUnavailable('useVersion')
  let release
  try {
    // Never pass `knowing`: a newer record shape is the host's refusal to go back, and the watch does not overrule it.
    release = useVersion(watch.from, { ...releaseOpts, how: 'watch', appHome: opened.appHome, now })
  } catch (error) {
    const code = typeof error?.code === 'string' ? error.code : 'failed'
    const errorText = cleanError(error)
    const payload = { kind: 'rollback_refused', ...refusedWords(watch, code, errorText), go: NOTIFY_GO, watch_id: watch.id, from: watch.from, to: watch.to }
    const told = tell(person, payload, { appHome: opened.appHome, personRoot: personRoot ?? opened.personRoot, now })
    return transactEvents(opened, ({ events, append }) => {
      const added = append({
        type: 'rollback_refused', at, watch_id: watch.id, code, error: errorText, notified: told.ok,
        ...(told.id ? { note_id: told.id } : {}), ...(told.error ? { notify_error: told.error } : {}),
        metrics: decision.metrics, reasons: decision.reasons, rule_hash: watch.rule_hash,
      })
      return { status: 'refused', rolled_back: false, code, error: errorText, notified: told.ok, decision, metrics: decision.metrics, watch: foldWatches([...events, added]).find((row) => row.id === watch.id) }
    }, { now })
  }

  const payload = { kind: 'rolled_back', ...rollbackWords(watch, selected.after.length), go: NOTIFY_GO, watch_id: watch.id, from: watch.from, to: watch.to }
  const told = tell(person, payload, { appHome: opened.appHome, personRoot: personRoot ?? opened.personRoot, now })
  const releaseSummary = {
    how: 'watch', from: release?.from ?? watch.to, to: release?.to ?? watch.from,
    saved: Boolean(release?.saved), already: Boolean(release?.already), moved: Array.isArray(release?.moved) ? release.moved : [],
  }
  return transactEvents(opened, ({ events, append }) => {
    const added = append({
      type: 'rolled_back', at, watch_id: watch.id, from: releaseSummary.from, to: releaseSummary.to, release: releaseSummary,
      metrics: decision.metrics, reasons: decision.reasons, rule_hash: watch.rule_hash, notified: told.ok,
      ...(told.id ? { note_id: told.id } : {}), ...(told.error ? { notify_error: told.error } : {}),
    })
    return {
      status: 'rolled_back', rolled_back: true, from: releaseSummary.from, to: releaseSummary.to, watched: watch.to, restored: watch.from,
      release: releaseSummary, notified: told.ok, note_id: told.id ?? null, decision, metrics: decision.metrics,
      watch: foldWatches([...events, added]).find((row) => row.id === watch.id),
    }
  }, { now })
}

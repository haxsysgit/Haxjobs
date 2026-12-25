// Plan 042 S10: team measures. Pure functions that summarise Needs you items, watch source
// runs and saved wake queue entries from data passed in. They read no files, use no network
// and write nothing. Secrets and personal content stay out; only ids, kinds, states, counts
// and dates are reported.

const DAY_MS = 24 * 60 * 60 * 1000
const NEED_STATUSES = ['open', 'done', 'put_away', 'snoozed']
const NEED_OUTCOMES = ['done', 'dismissed', 'false_need']
const WAKE_STATES = ['pending', 'running', 'done', 'failed']

const isPlainObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)
const fail = (message) => { throw new Error(`team metrics: ${message}`) }
const round1 = (value) => Math.round(value * 10) / 10
const round4 = (value) => Math.round(value * 10000) / 10000
const isoNoMs = (date) => date.toISOString().replace(/\.\d{3}Z$/, 'Z')
const countOf = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

function toDate(value, where) {
  const date = value instanceof Date ? value : typeof value === 'string' && value.trim() ? new Date(value) : null
  if (!date || Number.isNaN(date.getTime())) fail(`${where} must be a real date and time like 2026-12-20T10:00:00Z`)
  return date
}

function nowTime(now) {
  if (now === undefined || now === null) return new Date()
  return toDate(now, 'now')
}

function readText(value, where, max = 200) {
  if (typeof value !== 'string' || !value.trim()) fail(`${where} must be a short piece of text`)
  const text = value.trim()
  if (text.length > max) fail(`${where} is too long; keep it to ${max} letters or fewer`)
  if (/[\u0000-\u001f\u007f]/.test(text)) fail(`${where} must not hold control characters`)
  return text
}

function readSetting(value, fallback, name) {
  const chosen = value === undefined || value === null ? fallback : value
  if (typeof chosen !== 'number' || !Number.isFinite(chosen) || chosen < 0) fail(`${name} must be a number from 0 up`)
  return chosen
}

function asCount(value, where, { allowText = false } = {}) {
  if (value === undefined || value === null) return 0
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value < 0) fail(`${where} must be a number from 0 up, a list or true/false`)
    return value
  }
  if (typeof value === 'boolean') return value ? 1 : 0
  if (Array.isArray(value)) return value.length
  if (allowText && typeof value === 'string') return value.trim() ? 1 : 0
  fail(`${where} must be a number from 0 up, a list or true/false`)
}

function asEmpty(value, where) {
  if (value === undefined || value === null) return false
  if (typeof value === 'boolean') return value
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value < 0) fail(`${where} must be true or false`)
    return value > 0
  }
  if (Array.isArray(value)) return value.length > 0
  fail(`${where} must be true or false`)
}

function asCoalesced(value, where) {
  if (value === undefined || value === null || value === false) return 0
  if (value === true) return 1
  if (typeof value === 'number') {
    if (!Number.isInteger(value) || value < 0) fail(`${where} must be true, false or a whole number from 0 up`)
    return value
  }
  if (Array.isArray(value)) return value.length
  fail(`${where} must be true, false or a whole number from 0 up`)
}

function daysText(days) {
  if (days === null || days === undefined) return 'an unknown number of days'
  if (days === 0) return 'less than a day'
  if (days === 1) return '1 day'
  return `${days} days`
}

function percentText(rate) {
  if (rate === null || rate === undefined) return 'not known'
  const percent = Math.round(rate * 1000) / 10
  return `${percent}%`
}

function durationText(ms) {
  if (!(ms > 0)) return '0 milliseconds'
  if (ms < 1000) return `${Math.round(ms)} milliseconds`
  const totalSeconds = Math.round(ms / 1000)
  if (totalSeconds < 60) return totalSeconds === 1 ? '1 second' : `${totalSeconds} seconds`
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  if (minutes < 60) {
    const minuteText = minutes === 1 ? '1 minute' : `${minutes} minutes`
    if (seconds === 0) return minuteText
    return `${minuteText} ${seconds === 1 ? '1 second' : `${seconds} seconds`}`
  }
  const hours = Math.floor(minutes / 60)
  const restMinutes = minutes % 60
  const hourText = hours === 1 ? '1 hour' : `${hours} hours`
  if (restMinutes === 0) return hourText
  return `${hourText} ${restMinutes === 1 ? '1 minute' : `${restMinutes} minutes`}`
}

function shortList(items, limit = 5) {
  if (items.length <= limit) return items.join(', ')
  return `${items.slice(0, limit).join(', ')}, and ${items.length - limit} more`
}

// Needs you: counts of owner decisions, Hax-owned work, open and stale items, false needs,
// put away and snoozed items. Age is counted in days from created_at to now for open items.
export function needsQuality(items, { now, staleDays = 7 } = {}) {
  if (!Array.isArray(items)) fail('needs items must be a list')
  const nowDate = nowTime(now)
  const nowMs = nowDate.getTime()
  const staleLimit = readSetting(staleDays, 7, 'staleDays')
  const staleMs = staleLimit * DAY_MS

  let total = 0
  let ownerDecision = 0
  let haxOwned = 0
  let open = 0
  let done = 0
  let staleCount = 0
  let falseNeeds = 0
  let putAway = 0
  let snoozed = 0
  let sumAgeDays = 0
  let oldestAgeDays = null
  let oldestOpenId = null
  const attention = []

  for (let i = 0; i < items.length; i += 1) {
    const item = items[i]
    const where = `needs item ${i + 1}`
    if (!isPlainObject(item)) fail(`${where} must be an object`)
    const id = readText(item.id, `${where} id`)
    const kind = readText(item.kind, `${where} kind`)
    if (item.source !== 'owner' && item.source !== 'hax') fail(`${where} "${id}" source must be owner or hax`)
    if (!NEED_STATUSES.includes(item.status)) fail(`${where} "${id}" status must be one of ${NEED_STATUSES.join(', ')}`)
    const outcome = item.outcome === undefined || item.outcome === null ? null : item.outcome
    if (outcome !== null && !NEED_OUTCOMES.includes(outcome)) {
      fail(`${where} "${id}" outcome must be one of ${NEED_OUTCOMES.join(', ')} or left out`)
    }
    const created = toDate(item.created_at, `${where} "${id}" created_at`)
    if (item.resolved_at !== undefined && item.resolved_at !== null) {
      toDate(item.resolved_at, `${where} "${id}" resolved_at`)
    }

    total += 1
    if (item.source === 'owner') ownerDecision += 1
    else haxOwned += 1
    if (item.status === 'open') open += 1
    else if (item.status === 'done') done += 1
    else if (item.status === 'put_away') putAway += 1
    else if (item.status === 'snoozed') snoozed += 1
    if (outcome === 'false_need') falseNeeds += 1

    let ageDays = null
    let isStale = false
    if (item.status === 'open') {
      const ageMs = Math.max(0, nowMs - created.getTime())
      ageDays = ageMs / DAY_MS
      sumAgeDays += ageDays
      if (oldestAgeDays === null || ageDays > oldestAgeDays) {
        oldestAgeDays = ageDays
        oldestOpenId = id
      }
      // Older than staleDays: exactly staleDays days is still on time, a moment more is stale.
      isStale = ageMs > staleMs
      if (isStale) staleCount += 1
    }

    if (isStale || item.source === 'hax') {
      const reason = isStale && item.source === 'hax' ? 'stale and Hax-owned' : isStale ? 'stale' : 'Hax-owned'
      attention.push({
        id,
        kind,
        source: item.source,
        status: item.status,
        age_days: ageDays === null ? null : round1(ageDays),
        stale: isStale,
        hax_owned: item.source === 'hax',
        reason,
      })
    }
  }

  return {
    total,
    owner_decision: ownerDecision,
    hax_owned: haxOwned,
    open,
    done,
    stale: staleCount,
    false_needs: falseNeeds,
    put_away: putAway,
    snoozed,
    average_age_days: open > 0 ? round1(sumAgeDays / open) : null,
    oldest_age_days: oldestAgeDays === null ? null : round1(oldestAgeDays),
    oldest_open_id: oldestOpenId,
    stale_days: staleLimit,
    as_of: isoNoMs(nowDate),
    attention,
    attention_count: attention.length,
  }
}

// Watch sources: totals, candidates by source type and source id, empty and error rates,
// the last success per source, and sources with no success in the last staleDays.
export function sourceHealth(runs, { now, staleDays = 14 } = {}) {
  if (!Array.isArray(runs)) fail('source runs must be a list')
  const nowDate = nowTime(now)
  const nowMs = nowDate.getTime()
  const staleLimit = readSetting(staleDays, 14, 'staleDays')
  const staleMs = staleLimit * DAY_MS

  const typeBuckets = new Map()
  const sourceBuckets = new Map()
  const recipeIds = new Set()
  let totalRuns = 0
  let successfulRuns = 0
  let emptyRuns = 0
  let runsWithErrors = 0
  let totalCandidates = 0
  let totalFound = 0
  let totalErrors = 0

  for (let i = 0; i < runs.length; i += 1) {
    const run = runs[i]
    const where = `source run ${i + 1}`
    if (!isPlainObject(run)) fail(`${where} must be an object`)
    const at = toDate(run.at, `${where} at`)
    const atIso = isoNoMs(at)
    const recipeId = readText(run.recipe_id, `${where} recipe_id`)
    const sourceId = readText(run.source_id, `${where} source_id`)
    const sourceType = readText(run.source_type, `${where} source_type`, 80)
    const isEmpty = asEmpty(run.empty, `${where} empty`)
    const found = asCount(run.found, `${where} found`)
    const candidates = asCount(run.candidates, `${where} candidates`)
    const errors = asCount(run.errors, `${where} errors`, { allowText: true })
    const success = !isEmpty && errors === 0

    totalRuns += 1
    if (success) successfulRuns += 1
    if (isEmpty) emptyRuns += 1
    if (errors > 0) runsWithErrors += 1
    totalCandidates += candidates
    totalFound += found
    totalErrors += errors
    recipeIds.add(recipeId)

    if (!typeBuckets.has(sourceType)) {
      typeBuckets.set(sourceType, {
        source_type: sourceType,
        runs: 0,
        candidates: 0,
        found: 0,
        errors: 0,
        empty_runs: 0,
        runs_with_errors: 0,
      })
    }
    const typeBucket = typeBuckets.get(sourceType)
    typeBucket.runs += 1
    typeBucket.candidates += candidates
    typeBucket.found += found
    typeBucket.errors += errors
    if (isEmpty) typeBucket.empty_runs += 1
    if (errors > 0) typeBucket.runs_with_errors += 1

    if (!sourceBuckets.has(sourceId)) {
      sourceBuckets.set(sourceId, {
        source_id: sourceId,
        source_type: sourceType,
        recipeIds: new Set(),
        runs: 0,
        candidates: 0,
        found: 0,
        errors: 0,
        empty_runs: 0,
        runs_with_errors: 0,
        last_run_ms: null,
        last_run_at: null,
        last_success_ms: null,
        last_success_at: null,
      })
    }
    const source = sourceBuckets.get(sourceId)
    source.recipeIds.add(recipeId)
    source.runs += 1
    source.candidates += candidates
    source.found += found
    source.errors += errors
    if (isEmpty) source.empty_runs += 1
    if (errors > 0) source.runs_with_errors += 1
    const atMs = at.getTime()
    if (source.last_run_ms === null || atMs > source.last_run_ms) {
      source.last_run_ms = atMs
      source.last_run_at = atIso
    }
    if (success && (source.last_success_ms === null || atMs > source.last_success_ms)) {
      source.last_success_ms = atMs
      source.last_success_at = atIso
    }
  }

  const bySourceType = {}
  for (const key of [...typeBuckets.keys()].sort()) bySourceType[key] = typeBuckets.get(key)

  const bySource = {}
  const lastSuccess = {}
  const staleSources = []
  for (const key of [...sourceBuckets.keys()].sort()) {
    const source = sourceBuckets.get(key)
    const lastMs = source.last_success_ms
    const daysSince = lastMs === null ? null : round1(Math.max(0, nowMs - lastMs) / DAY_MS)
    const isStale = lastMs === null ? true : nowMs - lastMs > staleMs
    const entry = {
      source_id: source.source_id,
      source_type: source.source_type,
      recipe_ids: [...source.recipeIds].sort(),
      runs: source.runs,
      candidates: source.candidates,
      found: source.found,
      errors: source.errors,
      empty_runs: source.empty_runs,
      runs_with_errors: source.runs_with_errors,
      last_run_at: source.last_run_at,
      last_success_at: source.last_success_at,
      days_since_success: daysSince,
      stale: isStale,
    }
    bySource[key] = entry
    lastSuccess[key] = source.last_success_at
    if (isStale) {
      staleSources.push({
        source_id: source.source_id,
        source_type: source.source_type,
        last_success_at: source.last_success_at,
        days_since_success: daysSince,
        runs: source.runs,
        candidates: source.candidates,
        reason: source.last_success_at === null
          ? 'No successful run has been recorded yet.'
          : `No successful run in the last ${countOf(staleLimit, 'day')}.`,
      })
    }
  }

  return {
    stale_days: staleLimit,
    as_of: isoNoMs(nowDate),
    totals: {
      runs: totalRuns,
      successful_runs: successfulRuns,
      empty_runs: emptyRuns,
      runs_with_errors: runsWithErrors,
      candidates: totalCandidates,
      found: totalFound,
      errors: totalErrors,
      sources: sourceBuckets.size,
      recipes: recipeIds.size,
      source_types: typeBuckets.size,
    },
    empty_rate: totalRuns > 0 ? round4(emptyRuns / totalRuns) : null,
    error_rate: totalRuns > 0 ? round4(runsWithErrors / totalRuns) : null,
    by_source_type: bySourceType,
    by_source: bySource,
    last_success: lastSuccess,
    stale_sources: staleSources,
  }
}

// Saved wakes: how many were due in the recent window, done, failed or still pending,
// done on time or caught up late, the longest delay, duplicate keys and coalesced catch-ups.
export function wakeCatchUp(wakes, { now, windowDays = 7 } = {}) {
  if (!Array.isArray(wakes)) fail('wakes must be a list')
  const nowDate = nowTime(now)
  const nowMs = nowDate.getTime()
  const window = readSetting(windowDays, 7, 'windowDays')
  const cutoffMs = nowMs - window * DAY_MS

  const entries = []
  for (let i = 0; i < wakes.length; i += 1) {
    const wake = wakes[i]
    const where = `wake ${i + 1}`
    if (!isPlainObject(wake)) fail(`${where} must be an object`)
    const id = readText(wake.id, `${where} id`)
    const kind = readText(wake.kind, `${where} kind`)
    if (!WAKE_STATES.includes(wake.state)) fail(`${where} "${id}" state must be one of ${WAKE_STATES.join(', ')}`)
    const due = toDate(wake.due_at, `${where} "${id}" due_at`)
    const started = wake.started_at === undefined || wake.started_at === null ? null : toDate(wake.started_at, `${where} "${id}" started_at`)
    const finished = wake.finished_at === undefined || wake.finished_at === null ? null : toDate(wake.finished_at, `${where} "${id}" finished_at`)
    const key = wake.idempotency_key === undefined || wake.idempotency_key === null
      ? id
      : readText(wake.idempotency_key, `${where} "${id}" idempotency_key`)
    const coalesced = asCoalesced(wake.coalesced, `${where} "${id}" coalesced`)
    entries.push({
      id,
      kind,
      state: wake.state,
      dueMs: due.getTime(),
      startedMs: started ? started.getTime() : null,
      finishedMs: finished ? finished.getTime() : null,
      key,
      coalesced,
    })
  }

  // A duplicate is the same key used by more than one saved wake anywhere in the list passed in.
  const keyCounts = new Map()
  for (const entry of entries) keyCounts.set(entry.key, (keyCounts.get(entry.key) ?? 0) + 1)
  const duplicates = [...keyCounts.entries()]
    .filter(([, count]) => count > 1)
    .map(([key, count]) => ({ key, count }))
    .sort((a, b) => a.key.localeCompare(b.key))

  let dueCount = 0
  let done = 0
  let failed = 0
  let pending = 0
  let running = 0
  let onTime = 0
  let caughtUp = 0
  let longestDelayMs = 0
  let missedSlots = 0

  for (const entry of entries) {
    if (entry.dueMs > nowMs || entry.dueMs < cutoffMs) continue
    dueCount += 1
    if (entry.state === 'done') done += 1
    else if (entry.state === 'failed') failed += 1
    else if (entry.state === 'pending') pending += 1
    else if (entry.state === 'running') running += 1

    const finishedOnTime = entry.state === 'done' && entry.finishedMs !== null && entry.finishedMs <= entry.dueMs
    if (finishedOnTime) onTime += 1
    if (entry.state === 'done' && entry.finishedMs !== null && entry.finishedMs > entry.dueMs) caughtUp += 1

    let delayMs = 0
    if (entry.finishedMs !== null) delayMs = Math.max(0, entry.finishedMs - entry.dueMs)
    else if (entry.startedMs !== null) delayMs = Math.max(0, entry.startedMs - entry.dueMs)
    else if (entry.state === 'pending' || entry.state === 'running') delayMs = Math.max(0, nowMs - entry.dueMs)
    if (delayMs > longestDelayMs) longestDelayMs = delayMs

    // Missed slots count only when a coalesced catch-up actually finished.
    if (entry.state === 'done' && entry.coalesced > 0) missedSlots += entry.coalesced
  }

  // Late means not done by the due time: caught-up, failed, pending or running past due.
  const late = dueCount - onTime

  return {
    window_days: window,
    window_from: isoNoMs(new Date(cutoffMs)),
    as_of: isoNoMs(nowDate),
    due: dueCount,
    done,
    failed,
    pending,
    running,
    on_time: onTime,
    caught_up: caughtUp,
    late,
    longest_delay_ms: longestDelayMs,
    missed_slots_caught_up: missedSlots,
    duplicates,
    duplicate_count: duplicates.length,
  }
}

function asNeedsSummary(value, now) {
  if (value === undefined || value === null) return null
  if (Array.isArray(value)) return needsQuality(value, { now })
  if (!isPlainObject(value)) fail('plainSummary needs must be a needs summary or a list of needs items')
  for (const key of ['total', 'owner_decision', 'hax_owned', 'open', 'stale', 'false_needs', 'put_away', 'snoozed']) {
    if (typeof value[key] !== 'number' || !Number.isFinite(value[key])) {
      fail(`plainSummary needs.${key} must be a number; pass the result of needsQuality`)
    }
  }
  for (const key of ['average_age_days', 'oldest_age_days']) {
    if (value[key] !== null && (typeof value[key] !== 'number' || !Number.isFinite(value[key]))) {
      fail(`plainSummary needs.${key} must be a number or null; pass the result of needsQuality`)
    }
  }
  if (!Array.isArray(value.attention)) fail('plainSummary needs.attention must be a list; pass the result of needsQuality')
  for (const item of value.attention) {
    if (!isPlainObject(item) || typeof item.id !== 'string' || !item.id) {
      fail('plainSummary needs.attention items need an id; pass the result of needsQuality')
    }
  }
  return value
}

function asSourcesSummary(value, now) {
  if (value === undefined || value === null) return null
  if (Array.isArray(value)) return sourceHealth(value, { now })
  if (!isPlainObject(value) || !isPlainObject(value.totals)) {
    fail('plainSummary sources must be a source summary or a list of source runs')
  }
  for (const key of ['runs', 'sources', 'candidates', 'empty_runs', 'runs_with_errors']) {
    if (typeof value.totals[key] !== 'number' || !Number.isFinite(value.totals[key])) {
      fail(`plainSummary sources.totals.${key} must be a number; pass the result of sourceHealth`)
    }
  }
  for (const key of ['empty_rate', 'error_rate']) {
    if (value[key] !== null && (typeof value[key] !== 'number' || !Number.isFinite(value[key]))) {
      fail(`plainSummary sources.${key} must be a number or null; pass the result of sourceHealth`)
    }
  }
  if (!Array.isArray(value.stale_sources)) fail('plainSummary sources.stale_sources must be a list; pass the result of sourceHealth')
  for (const source of value.stale_sources) {
    if (!isPlainObject(source) || typeof source.source_id !== 'string' || !source.source_id) {
      fail('plainSummary sources.stale_sources items need a source_id; pass the result of sourceHealth')
    }
  }
  return value
}

function asWakesSummary(value, now) {
  if (value === undefined || value === null) return null
  if (Array.isArray(value)) return wakeCatchUp(value, { now })
  if (!isPlainObject(value)) fail('plainSummary wakes must be a wake summary or a list of wakes')
  for (const key of ['due', 'done', 'failed', 'pending', 'running', 'on_time', 'caught_up', 'late', 'longest_delay_ms', 'missed_slots_caught_up', 'window_days']) {
    if (typeof value[key] !== 'number' || !Number.isFinite(value[key])) {
      fail(`plainSummary wakes.${key} must be a number; pass the result of wakeCatchUp`)
    }
  }
  if (!Array.isArray(value.duplicates)) fail('plainSummary wakes.duplicates must be a list; pass the result of wakeCatchUp')
  for (const item of value.duplicates) {
    if (!isPlainObject(item) || typeof item.key !== 'string' || typeof item.count !== 'number') {
      fail('plainSummary wakes.duplicates items need a key and count; pass the result of wakeCatchUp')
    }
  }
  return value
}

// Short plain sentences for the owner or lead, built from the three summaries above.
// Missing sections are left out; with no sections at all it says so.
export function plainSummary({ needs = null, sources = null, wakes = null, now = new Date() } = {}) {
  const sentences = []
  const needsData = asNeedsSummary(needs, now)
  const sourcesData = asSourcesSummary(sources, now)
  const wakesData = asWakesSummary(wakes, now)

  if (needsData) {
    if (needsData.total === 0) {
      sentences.push('Needs you has no items.')
    } else {
      sentences.push(`Needs you has ${countOf(needsData.total, 'item')}: ${countOf(needsData.owner_decision, 'owner decision')} and ${countOf(needsData.hax_owned, 'Hax-owned item')}, with ${needsData.open} open, ${needsData.stale} stale, ${countOf(needsData.false_needs, 'false need')}, ${needsData.put_away} put away and ${needsData.snoozed} snoozed.`)
      if (needsData.open > 0 && needsData.average_age_days !== null && needsData.oldest_age_days !== null) {
        sentences.push(`Open items are ${daysText(needsData.average_age_days)} old on average; the oldest is ${daysText(needsData.oldest_age_days)} old.`)
      }
      if (needsData.attention.length > 0) {
        const items = needsData.attention.map((item) => `${item.id} (${item.reason ?? (item.stale ? 'stale' : 'Hax-owned')})`)
        sentences.push(`Needs attention: ${shortList(items)}.`)
      }
    }
  }

  if (sourcesData) {
    const totals = sourcesData.totals
    if (totals.runs === 0) {
      sentences.push('The watch has no source runs yet.')
    } else {
      sentences.push(`Watch runs: ${countOf(totals.runs, 'run')} across ${countOf(totals.sources, 'source')}, with ${countOf(totals.candidates, 'candidate')}, ${totals.empty_runs} empty and ${totals.runs_with_errors} with errors. Empty rate ${percentText(sourcesData.empty_rate)}, error rate ${percentText(sourcesData.error_rate)}.`)
    }
    if (sourcesData.stale_sources.length > 0) {
      const ids = sourcesData.stale_sources.map((source) => source.source_id)
      const windowText = typeof sourcesData.stale_days === 'number' ? ` in the last ${countOf(sourcesData.stale_days, 'day')}` : ''
      sentences.push(`Stale sources (no recent success${windowText}): ${shortList(ids)}.`)
    }
  }

  if (wakesData) {
    const windowText = countOf(wakesData.window_days, 'day')
    if (wakesData.due === 0) {
      sentences.push(`No saved wakes were due in the last ${windowText}.`)
    } else {
      const runningText = wakesData.running > 0 ? ` and ${wakesData.running} running` : ''
      sentences.push(`Wake queue: ${countOf(wakesData.due, 'wake')} due in the last ${windowText}, ${wakesData.done} done (${wakesData.on_time} on time, ${wakesData.caught_up} caught up late), ${wakesData.failed} failed, ${wakesData.pending} pending${runningText}.`)
      if (wakesData.late > 0) sentences.push(`Wakes not done on time: ${wakesData.late}.`)
      if (wakesData.longest_delay_ms > 0) sentences.push(`The longest delay was ${durationText(wakesData.longest_delay_ms)}.`)
      if (wakesData.missed_slots_caught_up > 0) sentences.push(`Missed slots caught up: ${wakesData.missed_slots_caught_up}.`)
    }
    if (wakesData.duplicates.length > 0) {
      const entries = wakesData.duplicates.map((item) => `${item.key} (${item.count} times)`)
      sentences.push(`Duplicate wake keys: ${shortList(entries)}.`)
    }
  }

  if (sentences.length === 0) sentences.push('No team metrics were given.')
  return { sentences, text: sentences.join(' ') }
}

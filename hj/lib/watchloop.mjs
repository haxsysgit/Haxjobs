// Plan 042 slice S6 (foundation): the repeatable watch loop over saved recipes.
//
// One watch run loads the saved recipes (or given recipe objects), reads each recipe's sources through the
// readers with the caller's fetchText, turns the reader result into the recipe runner's input map, and runs
// the recipe through the saved rules. Failures are reported as plain errors, never thrown at the caller, and
// no page body, secret or URL query is copied into the result or its errors. A dry run writes nothing.
//
// runWatch(root, { fetchText, dryRun, now, by, model, recipes, reader, limits }) returns
//   { at, dry_run, recipes: [{ recipe_id, version, candidates, errors, read, stopped }], candidates, errors, counts }
// where recipes are in order, each recipe's candidates are its own safe candidates, and the top-level candidates
// are deduplicated across recipes by normalised URL in first-seen order.
//
// writeWatchInbox(root, candidates, { day, now, run, dryRun, read, dropped }) writes the day's watch inbox
// campaign/watch/inbox/<day>.json in the shape the old watch tower reads (roles, read, dropped), merging into an
// existing day file. It reads the timeline to mark roles already there in their note, and never edits the timeline.
import { existsSync, readFileSync } from 'node:fs'
import { paths } from './root.mjs'
import { readRecipes, validateRecipe, runRecipe, dryRunRecipe } from './watchrecipes.mjs'
import { readSources, toRecipeInput, DEFAULT_LIMIT, MAX_LIMIT } from './watchreaders.mjs'
import { isWatchDay, readWatchInbox, normaliseWatchRecord, mergeWatchInbox, urlKey } from './watchinbox.mjs'

export const MAX_ERRORS = 50
export const MAX_ERROR_LENGTH = 240
export const MAX_NOTE_LENGTH = 240
const MAX_LIMIT_CANDIDATES = 10000
const MAX_LIMIT_ERRORS = 1000

const plain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const clean = (v) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '')
const fail = (message) => { throw new Error(message) }

function stamp(now) {
  const d = now instanceof Date ? now : new Date(now)
  if (Number.isNaN(d.getTime())) fail('watch loop: the time given is not a real date')
  return d.toISOString().replace(/\.\d{3}Z$/, 'Z')
}

function dateOf(now) {
  const d = now instanceof Date ? now : new Date(now)
  if (Number.isNaN(d.getTime())) fail('watch loop: the time given is not a real date')
  return d
}

function londonDay(date) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date)
}

function londonHour(date) {
  return Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', hour: '2-digit', hourCycle: 'h23' }).format(date))
}

// Makes a value safe to show as a plain error or note: no link query or user name, no secret query value,
// no new lines, short and bounded. Empty values use the fallback.
function safeText(value, { fallback = 'the source could not be read', max = MAX_ERROR_LENGTH } = {}) {
  let text = typeof value === 'string' ? value : ''
  if (!text) return fallback
  text = text.replace(/[a-z][a-z0-9+.-]*:\/\/[^\s"'<>]+/gi, (link) => {
    try {
      const u = new URL(link)
      return `${u.origin}${u.pathname}`
    } catch {
      return 'a web address'
    }
  })
  text = text.replace(/([?&](?:token|access_token|api_key|apikey|key|secret|password|passwd|auth|authorization|sig|signature)=)[^&\s"'<>]+/gi, '$1removed')
  text = text.replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim()
  if (!text) return fallback
  if (text.length <= max) return text
  return `${text.slice(0, Math.max(0, max - 3)).trimEnd()}...`
}

function normaliseLimits(value) {
  if (value === undefined || value === null) return { maxCandidates: null, maxErrors: null, maxErrorSources: null }
  if (!plain(value)) fail('watch loop: limits must be an object')
  const pick = (keys, maxAllowed) => {
    for (const key of keys) {
      const raw = value[key]
      if (raw === undefined || raw === null) continue
      if (!Number.isInteger(raw) || raw < 1 || raw > maxAllowed) fail(`watch loop: limits.${key} must be a whole number from 1 to ${maxAllowed}`)
      return raw
    }
    return null
  }
  return {
    maxCandidates: pick(['max_total_candidates', 'max_candidates'], MAX_LIMIT_CANDIDATES),
    maxErrors: pick(['max_errors'], MAX_LIMIT_ERRORS),
    maxErrorSources: pick(['max_error_sources', 'max_source_errors'], MAX_LIMIT_ERRORS),
  }
}

const lowerLimit = (a, b) => (a === null ? b : b === null ? a : Math.min(a, b))

function mergeLimits(a, b) {
  return {
    maxCandidates: lowerLimit(a.maxCandidates, b.maxCandidates),
    maxErrors: lowerLimit(a.maxErrors, b.maxErrors),
    maxErrorSources: lowerLimit(a.maxErrorSources, b.maxErrorSources),
  }
}

// Lists from before saved boards; the script that read them was retired on 24 December 2026.
export const OLD_LISTS_MESSAGE = 'Your older list of employers is no longer read. Ask Hax to bring it across into saved boards.'
export const LOOK_FAILED_MESSAGE = 'The look could not read any job board. Check the internet connection.'

/** True when a look read nothing at all: something went wrong and not one source could be read. */
export function lookFailed(out) {
  return (out?.errors?.length ?? 0) > 0 && (out?.counts?.sources_ok ?? 0) === 0 && (out?.candidates?.length ?? 0) === 0
}

function zeroRead() {
  return { sources: 0, sources_ok: 0, pages: 0, items: 0, candidates: 0, duplicates: 0 }
}

function readCountsOf(raw) {
  const count = (v) => (Number.isInteger(v) && v >= 0 ? v : (Number.isFinite(Number(v)) && Number(v) >= 0 ? Math.trunc(Number(v)) : 0))
  return {
    sources: count(raw?.sources),
    sources_ok: count(raw?.sources_ok),
    pages: count(raw?.pages),
    items: count(raw?.items),
    candidates: count(raw?.candidates),
    duplicates: count(raw?.duplicates),
  }
}

/**
 * What the readers are asked for: the places, and how many jobs of each to look through before anything is filtered.
 * Boards written for a strategy look through the whole list, since a big employer's later jobs were never seen; a site
 * map still opens at most 50 pages. Boards saved before strategies keep the limit they ran with.
 */
export function readerAsk(recipe) {
  const whole = recipe.runs_for === 'strategy'
  return {
    sources: recipe.sources.map((source) => {
      const hints = { ...(whole && source.type === 'sitemap-jsonld' ? { max_pages: DEFAULT_LIMIT } : {}), ...(plain(source.hints) ? source.hints : {}) }
      return { type: source.type, id: source.id, location: source.location ?? null, ...(Object.keys(hints).length ? { hints } : {}) }
    }),
    // The filter picks from everything a place lists; max_results caps what is kept.
    limit: MAX_LIMIT,
  }
}

function watchCandidateOf(candidate, recipeId, version) {
  const evidence = plain(candidate?.evidence)
    ? {
        source_id: typeof candidate.evidence.source_id === 'string' ? candidate.evidence.source_id : null,
        search_id: typeof candidate.evidence.search_id === 'string' ? candidate.evidence.search_id : null,
        query: typeof candidate.evidence.query === 'string' ? candidate.evidence.query : null,
        place: typeof candidate.evidence.place === 'string' ? candidate.evidence.place : null,
        why: safeText(candidate.evidence.why, { fallback: '', max: 240 }),
      }
    : null
  const place = evidence && typeof evidence.place === 'string'
    ? evidence.place
    : (typeof candidate?.place === 'string' ? candidate.place : '')
  return {
    title: typeof candidate?.title === 'string' ? candidate.title : '',
    employer: typeof candidate?.employer === 'string' ? candidate.employer : '',
    url: typeof candidate?.url === 'string' ? candidate.url : '',
    place,
    source_id: typeof candidate?.source_id === 'string' ? candidate.source_id : (evidence?.source_id ?? ''),
    recipe_id: recipeId,
    recipe_version: version,
    evidence,
    note: '',
  }
}

function pushError(recipeErrors, allErrors, recipeId, sourceId, message, fallback) {
  const entry = {
    recipe_id: recipeId ?? null,
    source_id: sourceId ?? null,
    message: safeText(message, { fallback: fallback ?? 'the source could not be read' }),
  }
  if (recipeErrors.length < MAX_ERRORS) recipeErrors.push(entry)
  if (allErrors.length < MAX_ERRORS) allErrors.push(entry)
  return entry
}

function loadGivenRecipes(list) {
  if (!Array.isArray(list)) fail('watch loop: recipes must be a list of recipe objects, or null to use the saved recipes')
  return list.map((raw) => {
    const id = plain(raw) && typeof raw.id === 'string' ? raw.id : null
    try {
      const recipe = validateRecipe(raw, { label: id ?? undefined })
      return { recipe, id: recipe.id, version: recipe.version, error: null }
    } catch (err) {
      return {
        recipe: null,
        id,
        version: plain(raw) && Number.isInteger(raw.version) ? raw.version : null,
        error: safeText(err?.message, { fallback: 'the recipe is not valid' }),
      }
    }
  })
}

/**
 * Runs the watch loop over saved recipes, or over the recipe objects given in `recipes`.
 * Options: fetchText (injected; never a real fetch here), dryRun (default false; a dry run writes nothing),
 * now, by, model, recipes, reader (a readSources-like function; default readSources), limits or stopRules
 * (max_total_candidates or max_candidates, max_errors, max_error_sources).
 */
export async function runWatch(root, options = {}) {
  if (!plain(options)) fail('watch loop: options must be an object')
  const nowDate = dateOf(options.now === undefined ? new Date() : options.now)
  const at = stamp(nowDate)
  const dry = options.dryRun === true
  const by = options.by === undefined ? 'hax' : options.by
  const model = options.model === undefined ? null : options.model
  const recipes = options.recipes === undefined ? null : options.recipes
  const reader = options.reader === undefined ? null : options.reader
  const fetchText = options.fetchText === undefined ? null : options.fetchText
  if (reader !== null && typeof reader !== 'function') fail('watch loop: reader must be a function like readSources')
  if (reader === null && typeof fetchText !== 'function') fail('watch loop: give a fetchText function, for example from makeFetchText or makeSavedFetchText')
  const limits = mergeLimits(normaliseLimits(options.limits), normaliseLimits(options.stopRules))

  const allErrors = []
  let errorTotal = 0
  let loaded
  if (recipes !== null) {
    loaded = loadGivenRecipes(recipes)
  } else {
    try {
      loaded = readRecipes(root).map((recipe) => ({ recipe, id: recipe.id, version: recipe.version, error: null }))
    } catch {
      const message = 'the saved recipes could not be read'
      const entry = { recipe_id: null, source_id: null, message }
      allErrors.push(entry)
      errorTotal += 1
      return {
        at,
        dry_run: dry,
        recipes: [],
        candidates: [],
        errors: allErrors,
        counts: {
          recipes: 0,
          recipes_run: 0,
          recipes_skipped: 0,
          candidates: 0,
          duplicates: 0,
          dropped: 0,
          errors: allErrors.length,
          errors_truncated: 0,
          sources: 0,
          sources_ok: 0,
          pages: 0,
          items: 0,
          reader_candidates: 0,
          reader_duplicates: 0,
          capped: 0,
        },
      }
    }
  }

  const topCandidates = []
  const seenTop = new Set()
  const recipeResults = []
  const readTotals = zeroRead()
  let crossDuplicates = 0
  let recipeDropped = 0
  let errorSources = 0
  let recipesRun = 0
  let recipesSkipped = 0
  let cappedCandidates = 0

  const skipReason = () => {
    if (limits.maxCandidates !== null && topCandidates.length >= limits.maxCandidates) return `not run: reached the watch limit of ${limits.maxCandidates} total candidates`
    if (limits.maxErrors !== null && errorTotal >= limits.maxErrors) return `not run: reached the watch limit of ${limits.maxErrors} errors`
    if (limits.maxErrorSources !== null && errorSources >= limits.maxErrorSources) return `not run: reached the watch limit of ${limits.maxErrorSources} sources with errors`
    return null
  }

  for (const entry of loaded) {
    const recipeErrors = []
    const sourceErrorsSeen = new Set()
    const recordError = (sourceId, message, fallback) => {
      errorTotal += 1
      sourceErrorsSeen.add(sourceId ?? '')
      return pushError(recipeErrors, allErrors, entry.id, sourceId, message, fallback)
    }
    if (!entry.recipe) {
      recordError(null, entry.error || 'the recipe is not valid', 'the recipe is not valid')
      errorSources += sourceErrorsSeen.size
      recipesSkipped += 1
      recipeResults.push({
        recipe_id: entry.id,
        version: entry.version,
        candidates: [],
        errors: recipeErrors,
        read: zeroRead(),
        stopped: 'not run: the recipe is not valid',
      })
      continue
    }
    const recipe = entry.recipe
    const skip = skipReason()
    if (skip) {
      recipesSkipped += 1
      recipeResults.push({ recipe_id: recipe.id, version: recipe.version, candidates: [], errors: recipeErrors, read: zeroRead(), stopped: skip })
      continue
    }
    recipesRun += 1

    let readResult
    try {
      const { sources: readerSources, limit } = readerAsk(recipe)
      const readerOptions = { fetchText, limit }
      const readStopRules = {}
      if (limits.maxCandidates !== null) readStopRules.max_total_candidates = Math.max(1, limits.maxCandidates - topCandidates.length)
      if (limits.maxErrors !== null) readStopRules.max_errors = Math.max(1, limits.maxErrors - errorTotal)
      if (limits.maxErrorSources !== null) readStopRules.max_error_sources = Math.max(1, limits.maxErrorSources - errorSources)
      if (Object.keys(readStopRules).length) readerOptions.stopRules = readStopRules
      readResult = await (reader === null ? readSources : reader)(readerSources, readerOptions)
      if (!plain(readResult) || !Array.isArray(readResult.candidates) || !Array.isArray(readResult.errors)) {
        throw new Error('the reader result has the wrong shape')
      }
    } catch {
      recordError(null, `the reader failed for recipe "${recipe.id}"`)
      errorSources += sourceErrorsSeen.size
      recipeResults.push({
        recipe_id: recipe.id,
        version: recipe.version,
        candidates: [],
        errors: recipeErrors,
        read: zeroRead(),
        stopped: 'the reader failed',
      })
      continue
    }

    for (const rawError of readResult.errors) {
      const sourceId = plain(rawError) && typeof rawError.source_id === 'string' ? rawError.source_id : null
      const message = plain(rawError) && typeof rawError.message === 'string' ? rawError.message : 'the source could not be read'
      recordError(sourceId, message, 'the source could not be read')
    }
    const read = readCountsOf(readResult.read)
    read.candidates = readResult.candidates.length
    const readerStopped = typeof readResult.stopped === 'string' && readResult.stopped.trim()
      ? safeText(readResult.stopped, { fallback: '', max: 200 })
      : null

    let runResult
    let runFailed = false
    try {
      const input = toRecipeInput(readResult)
      runResult = dry
        ? await dryRunRecipe(root, recipe, { input })
        : await runRecipe(root, recipe, { input, now: nowDate, by, model, labels: options.labels })
      if (!plain(runResult) || !Array.isArray(runResult.candidates)) throw new Error('the recipe result has the wrong shape')
    } catch {
      runFailed = true
      recordError(null, `the recipe run failed for recipe "${recipe.id}"`)
    }

    readTotals.sources += read.sources
    readTotals.sources_ok += read.sources_ok
    readTotals.pages += read.pages
    readTotals.items += read.items
    readTotals.candidates += read.candidates
    readTotals.duplicates += read.duplicates
    errorSources += sourceErrorsSeen.size

    if (runFailed) {
      recipeResults.push({
        recipe_id: recipe.id,
        version: recipe.version,
        candidates: [],
        errors: recipeErrors,
        read,
        stopped: 'the recipe run failed',
      })
      continue
    }

    const recipeId = typeof runResult.recipe_id === 'string' && runResult.recipe_id ? runResult.recipe_id : recipe.id
    const version = Number.isInteger(runResult.recipe_version) ? runResult.recipe_version : recipe.version
    const recipeCandidates = runResult.candidates.map((candidate) => watchCandidateOf(candidate, recipeId, version))
    if (plain(runResult.counts) && Number.isInteger(runResult.counts.dropped) && runResult.counts.dropped >= 0) recipeDropped += runResult.counts.dropped
    let stopped = readerStopped
    if (!stopped && typeof runResult.stop_reason === 'string' && runResult.stop_reason !== 'finished all planned reads') {
      stopped = safeText(runResult.stop_reason, { fallback: '', max: 200 }) || null
    }

    for (const candidate of recipeCandidates) {
      if (limits.maxCandidates !== null && topCandidates.length >= limits.maxCandidates) {
        cappedCandidates += 1
        continue
      }
      const key = candidate.url
        ? urlKey(candidate.url)
        : `${candidate.employer.toLowerCase()}|${candidate.title.toLowerCase()}`
      if (seenTop.has(key)) {
        crossDuplicates += 1
        continue
      }
      seenTop.add(key)
      topCandidates.push(candidate)
    }

    recipeResults.push({ recipe_id: recipeId, version, candidates: recipeCandidates, errors: recipeErrors, read, stopped: stopped || null })
  }

  return {
    at,
    dry_run: dry,
    recipes: recipeResults,
    candidates: topCandidates,
    errors: allErrors,
    counts: {
      recipes: loaded.length,
      recipes_run: recipesRun,
      recipes_skipped: recipesSkipped,
      candidates: topCandidates.length,
      duplicates: crossDuplicates,
      dropped: recipeDropped,
      errors: allErrors.length,
      errors_truncated: Math.max(0, errorTotal - allErrors.length),
      sources: readTotals.sources,
      sources_ok: readTotals.sources_ok,
      pages: readTotals.pages,
      items: readTotals.items,
      reader_candidates: readTotals.candidates,
      reader_duplicates: readTotals.duplicates,
      capped: cappedCandidates,
    },
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Inbox writing.

function firstString(...values) {
  for (const value of values) {
    if (typeof value === 'string') {
      const text = clean(value)
      if (text) return text
    }
  }
  return ''
}

// A read-only lookup from a posting URL to the old watch note "already in the timeline: ...". The timeline is
// read, never edited. Both the old feed key and the normalised URL key are kept so a tracking parameter does
// not hide a role that is already in the timeline.
function timelineLookup(root) {
  let text = ''
  try {
    const file = paths(root).timeline
    if (existsSync(file)) text = readFileSync(file, 'utf8')
  } catch {
    return () => null
  }
  if (!text) return () => null
  const oldKey = (url) => String(url ?? '').trim().replace(/^https?:\/\//, '').replace(/\/vacancies\/(\d+)\/.*$/, '/vacancies/$1').replace(/\/$/, '')
  const normalKey = (url) => urlKey(String(url ?? '').trim())
  const byUrl = new Map()
  const state = new Map()
  for (const line of text.split('\n')) {
    if (!line.trim()) continue
    let event
    try { event = JSON.parse(line) } catch { continue }
    if (!plain(event)) continue
    if (typeof event.url === 'string' && event.url.trim() && typeof event.app_id === 'string' && event.app_id) {
      byUrl.set(oldKey(event.url), event.app_id)
      byUrl.set(normalKey(event.url), event.app_id)
    }
    if (typeof event.app_id === 'string' && event.app_id) {
      const was = state.get(event.app_id) || {}
      state.set(event.app_id, event.event === 'timeline/corrected'
        ? { ...was, ...(plain(event.set) ? event.set : {}) }
        : { ...was, event: event.event, ...(event.verdict ? { verdict: event.verdict } : {}) })
    }
  }
  return (url) => {
    if (typeof url !== 'string' || !url.trim()) return null
    const app = byUrl.get(oldKey(url)) ?? byUrl.get(normalKey(url))
    if (!app) return null
    const latest = state.get(app)
    const event = typeof latest?.event === 'string' ? latest.event : 'role'
    const verdict = typeof latest?.verdict === 'string' ? ` (${latest.verdict})` : ''
    return safeText(`already in the timeline: ${app}, ${event}${verdict}`, { fallback: 'already in the timeline', max: MAX_NOTE_LENGTH })
  }
}

function normaliseInboxRead(value, candidates) {
  const sourceIds = new Set()
  for (const candidate of candidates) {
    if (plain(candidate) && typeof candidate.source_id === 'string' && candidate.source_id) sourceIds.add(candidate.source_id)
  }
  if (value === undefined || value === null) return { boards: sourceIds.size, sites: 0, notices: 0 }
  if (!plain(value)) fail('watch loop: inbox read counts must be an object')
  const count = (raw, fallback) => {
    if (raw === undefined || raw === null) return fallback
    const n = Number(raw)
    if (!Number.isFinite(n) || n < 0) fail('watch loop: inbox read counts must be numbers of zero or more')
    return Math.trunc(n)
  }
  return { boards: count(value.boards, sourceIds.size), sites: count(value.sites, 0), notices: count(value.notices, 0) }
}

function normaliseInboxDropped(value) {
  if (value === undefined || value === null) return []
  if (!Array.isArray(value)) fail('watch loop: inbox dropped must be a list of { reason, count } entries')
  return value.map((raw, index) => {
    if (!plain(raw) || typeof raw.reason !== 'string' || !clean(raw.reason)) fail(`watch loop: inbox dropped entry ${index + 1} needs a reason`)
    const n = Number(raw.count === undefined ? 1 : raw.count)
    if (!Number.isFinite(n) || n < 0) fail(`watch loop: inbox dropped entry ${index + 1} count must be zero or more`)
    return { reason: safeText(raw.reason, { fallback: 'Other', max: 80 }), count: Math.trunc(n) }
  })
}

function inboxRolesFrom(root, candidates) {
  const timeline = timelineLookup(root)
  const seen = new Set()
  const roles = []
  for (const raw of candidates) {
    if (!plain(raw)) fail('watch loop: every candidate must be an object')
    const title = firstString(raw.title, raw.role)
    const company = firstString(raw.employer, raw.company)
    const url = typeof raw.url === 'string' ? raw.url.trim() : ''
    if (!title && !company && !url) continue
    const key = url ? `url:${urlKey(url)}` : `name:${company.toLowerCase()}|${title.toLowerCase()}`
    if (seen.has(key)) continue
    seen.add(key)
    const place = firstString(raw.place, raw.location) || null
    let note = typeof raw.note === 'string' ? safeText(raw.note, { fallback: '', max: MAX_NOTE_LENGTH }) : ''
    if (url) {
      const known = timeline(url)
      if (known) note = note ? `${known}; ${note}` : known
    }
    const sourceId = typeof raw.source_id === 'string' && raw.source_id ? raw.source_id : (typeof raw.source === 'string' && raw.source ? raw.source : '')
    const recipeId = typeof raw.recipe_id === 'string' && raw.recipe_id ? raw.recipe_id : ''
    const source = recipeId && sourceId ? `${recipeId}/${sourceId}` : (sourceId || recipeId || null)
    roles.push({
      app_id: null,
      company: company || null,
      role: title || null,
      url: url || null,
      place,
      pay: null,
      hours: null,
      first_look: 'fits',
      note,
      source,
    })
  }
  return roles
}

function inboxRoleKey(role) {
  if (role.url) return `url:${urlKey(role.url)}`
  return `name:${role.company ?? ''}|${role.role ?? ''}`
}

function previewInboxMerge(root, day, entry) {
  const existing = (() => {
    try { return readWatchInbox(root, { day }) } catch { return null }
  })() ?? normaliseWatchRecord({}, day)
  const add = normaliseWatchRecord({ ...entry, day }, day)
  const read = {
    boards: existing.read.boards + add.read.boards,
    sites: existing.read.sites + add.read.sites,
    notices: existing.read.notices + add.read.notices,
  }
  const roles = [...existing.roles]
  const seen = new Set(roles.map(inboxRoleKey))
  for (const role of add.roles) {
    const key = inboxRoleKey(role)
    if (seen.has(key)) continue
    seen.add(key)
    roles.push(role)
  }
  const dropped = existing.dropped.map((item) => ({ ...item }))
  for (const item of add.dropped) {
    const hit = dropped.find((other) => other.reason === item.reason)
    if (hit) hit.count += item.count
    else dropped.push({ ...item })
  }
  return {
    day,
    run: add.run ?? existing.run ?? null,
    at: add.at ?? existing.at ?? null,
    read,
    roles,
    dropped,
  }
}

/**
 * Writes the day's inbox JSON at campaign/watch/inbox/<day>.json, merging into the day if it already exists.
 * Roles come from candidates: title and employer become role and company, url, place, source and note are kept
 * short and plain, and roles already in the timeline are marked in their note (the timeline is only read).
 * Options: day (defaults to the Europe/London day of now), now, run (defaults to morning or evening by London
 * time), dryRun (default false; writes nothing), read counts and dropped entries (optional; read defaults to the
 * number of source ids in the candidates). Returns { day, run, at, dry_run, written, record }.
 */
export function writeWatchInbox(root, candidates, options = {}) {
  if (!plain(options)) fail('watch loop: writeWatchInbox options must be an object')
  if (!Array.isArray(candidates)) fail('watch loop: writeWatchInbox needs a list of candidates')
  const nowDate = dateOf(options.now === undefined ? new Date() : options.now)
  const at = stamp(nowDate)
  const dry = options.dryRun === true
  const day = options.day === undefined || options.day === null ? londonDay(nowDate) : options.day
  if (!isWatchDay(day)) fail(`watch loop: day must be a real day like 2026-12-20, got ${JSON.stringify(String(day).slice(0, 40))}`)
  const run = options.run === undefined || options.run === null
    ? (londonHour(nowDate) < 12 ? 'morning' : 'evening')
    : options.run
  if (typeof run !== 'string' || !run.trim() || run.trim().length > 40 || /[\r\n]/.test(run)) fail('watch loop: run must be one short line of text')
  const read = normaliseInboxRead(options.read, candidates)
  const dropped = normaliseInboxDropped(options.dropped)
  const roles = inboxRolesFrom(root, candidates)
  const entry = { day, run: run.trim(), at, read, roles, dropped }
  if (dry) {
    const record = previewInboxMerge(root, day, entry)
    return { day, run: entry.run, at, dry_run: true, written: false, record }
  }
  const record = mergeWatchInbox(root, entry, { now: nowDate })
  return { day, run: entry.run, at, dry_run: false, written: true, record }
}

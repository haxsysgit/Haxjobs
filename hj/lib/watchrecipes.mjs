// Plan 042 slice S6 (foundation): saved, versioned watch recipes that Hax writes and the watch runs.
//
// A recipe says where to look, what to search, what to keep, how much to spend, when to stop and why it exists.
// No job board, track, job family or time is built in: every one of those comes from the person's own recipe.
// The runner is pure and repeatable: the same recipe on the same input gives the same candidate list in the
// same order. It never goes to the network; the caller gives the page data or a fetcher.
//
// Files live in the person folder (paths(root).root):
//   campaign/watch/recipes/<id>.json      one saved recipe per file, holding its current version
//   campaign/watch/recipe-changes.jsonl   append-only plain change log, enough to undo each change
//   campaign/watch/recipe-runs.jsonl      append-only run log, written only for real runs, never for dry runs
//
// Changes are logged with before and after copies of the recipe, so an undo can put the earlier contents back.
// An undo is itself saved as a new version: recipe versions only ever go up, never back down, so no number is
// used twice. Links in recipes and evidence must not hold a username or password; page bodies are never stored
// in run records. A source may hold optional short hints for the public readers; secrets and links with a
// username or password are refused there too.
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import { urlKey } from './watchinbox.mjs'
import { dirname, join } from 'node:path'
import { paths } from './root.mjs'
import { withLock } from './lock.mjs'

export const RECIPE_SCHEMA = 'hax.watchrecipe/1'
export const RECIPE_CHANGE_SCHEMA = 'hax.recipe-change/1'
export const RECIPE_RUN_SCHEMA = 'hax.recipe-run/1'
export const RECIPES_DIR = 'campaign/watch/recipes'
export const RECIPE_CHANGES_FILE = 'campaign/watch/recipe-changes.jsonl'
export const RECIPE_RUNS_FILE = 'campaign/watch/recipe-runs.jsonl'

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const SOURCE_TYPE = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/
const READER_NAME = /^[a-z0-9][a-z0-9._-]*$/
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/
const ISO_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/
const RULE_FIELDS = ['title', 'employer', 'place', 'text', 'url', 'any']
const ROLE_ARRAYS = ['roles', 'jobs', 'items', 'results', 'postings', 'listings', 'opportunities']
const RECIPE_FIELDS = ['schema', 'id', 'version', 'title', 'purpose', 'sources', 'searches', 'filters', 'limits', 'stop_rules', 'evidence', 'runs_for', 'created_at', 'updated_at', 'by', 'model']
const OPTIONAL_FIELDS = ['runs_for']
const BODY_FIELDS = ['title', 'purpose', 'sources', 'searches', 'filters', 'limits', 'stop_rules', 'evidence', 'runs_for']
const HINT_KEY = /^[a-z][a-z0-9_]{0,39}$/
const MAX_HINTS = 20
const MAX_HINT_TEXT = 200
const SECRET_HINT_KEY = /(?:^|_)(?:password|passwd|pass|secret|token|apikey|api_key|authorization|auth|cookie|cookies|credential|credentials|private_key|access_key)(?:_|$)/
const SECRET_HINT_FLAT = ['password', 'passwd', 'secret', 'token', 'apikey', 'credential', 'credentials', 'privatekey', 'accesskey']
const SECRET_QUERY_PARAM = /[?&](?:token|access_token|api_key|apikey|secret|password|passwd|auth|authorization|key|sig|signature)=/i

const plain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const fail = (message) => { throw new Error(message) }
const cleanText = (v) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '')
const shortText = (v) => cleanText(String(v ?? '')).slice(0, 200)
const isSlug = (v, max = 64) => typeof v === 'string' && v.length <= max && SLUG.test(v)

function stamp(now) {
  const d = now instanceof Date ? now : new Date(now)
  if (Number.isNaN(d.getTime())) fail('watch recipe: the time given is not a real date')
  return d.toISOString()
}

function recipeLabel(input) {
  return plain(input) && typeof input.id === 'string' && input.id ? input.id : undefined
}

function rejectUnknown(value, allowed, where) {
  const extra = Object.keys(value).filter((k) => !allowed.includes(k))
  if (extra.length) fail(`${where}: unknown field${extra.length > 1 ? 's' : ''} ${extra.map((k) => `"${k}"`).join(', ')}`)
}

function webUrl(value, what) {
  if (typeof value !== 'string' || !value.trim()) fail(`${what} must be a web address starting http:// or https://`)
  const text = value.trim()
  if (/\s/.test(text)) fail(`${what} must not hold spaces`)
  let u
  try { u = new URL(text) } catch { fail(`${what} must be a web address starting http:// or https://`) }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') fail(`${what} must be a web address starting http:// or https://`)
  if (u.username || u.password) fail(`${what} must not hold a username or password`)
  return text
}

function dateOnly(value, what) {
  if (typeof value !== 'string' || !DATE_ONLY.test(value)) fail(`${what} must be a date written YYYY-MM-DD`)
  const d = new Date(`${value}T00:00:00Z`)
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== value) fail(`${what} must be a real date written YYYY-MM-DD`)
  return value
}

function isoTime(value, what) {
  if (typeof value !== 'string' || !ISO_TIME.test(value)) fail(`${what} must be a date and time written like 2026-12-20T10:00:00Z`)
  const d = new Date(value)
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== value.slice(0, 10)) fail(`${what} must be a real date and time written like 2026-12-20T10:00:00Z`)
  return value
}

function wordList(value, what) {
  if (value === undefined) return []
  if (!Array.isArray(value)) fail(`${what} must be a list of words or phrases`)
  return value.map((raw, i) => {
    if (typeof raw !== 'string') fail(`${what} item ${i + 1} must be text`)
    const text = cleanText(raw)
    if (!text) fail(`${what} item ${i + 1} must not be empty`)
    if (text.length > 120) fail(`${what} item ${i + 1} is too long; keep it to 120 letters or fewer`)
    return text
  })
}

function isSecretHintKey(key) {
  if (SECRET_HINT_KEY.test(key)) return true
  const flat = key.replace(/_/g, '')
  return SECRET_HINT_FLAT.some((word) => flat.includes(word))
}

function hasCredentialLink(text) {
  const tokens = text.match(/[a-z][a-z0-9+.-]*:\/\/[^\s"'<>]+/gi) || []
  for (const token of tokens) {
    const withoutScheme = token.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '')
    const authority = withoutScheme.split(/[/?#]/, 1)[0]
    if (authority.includes('@')) return true
    try {
      const u = new URL(token)
      if (u.username || u.password) return true
    } catch { /* not a link we can parse; the text check above already looked for a user name */ }
  }
  return false
}

// Source hints are short selector or field helpers for the public readers. They are plain primitives only, never
// objects of their own, links with a user name or password, URL query secrets or keys that name a secret.
function cleanSourceHints(rawHints, sourceId, bad) {
  if (!plain(rawHints)) bad(`source "${sourceId}" hints must be an object with short text, number or true/false values`)
  const keys = Object.keys(rawHints)
  if (keys.length > MAX_HINTS) bad(`source "${sourceId}" hints must hold ${MAX_HINTS} entries or fewer`)
  const out = {}
  for (const key of keys) {
    if (!HINT_KEY.test(key)) bad(`source "${sourceId}" hint key ${JSON.stringify(String(key).slice(0, 40))} must be lower-case letters, numbers and underscores, starting with a letter, up to 40 letters`)
    if (isSecretHintKey(key)) bad(`source "${sourceId}" hint "${key}" looks like a secret; hints must not hold secrets`)
    const value = rawHints[key]
    if (typeof value === 'string') {
      const text = value.trim()
      if (!text) bad(`source "${sourceId}" hint "${key}" must not be empty`)
      if (/[\r\n\t]/.test(text)) bad(`source "${sourceId}" hint "${key}" must be on one line`)
      if (text.length > MAX_HINT_TEXT) bad(`source "${sourceId}" hint "${key}" is too long; keep it to ${MAX_HINT_TEXT} letters or fewer`)
      if (hasCredentialLink(text) || SECRET_QUERY_PARAM.test(text)) bad(`source "${sourceId}" hint "${key}" must not hold a link with a username, password or secret`)
      out[key] = text
    } else if (typeof value === 'number') {
      if (!Number.isFinite(value)) bad(`source "${sourceId}" hint "${key}" must be a real number`)
      out[key] = value
    } else if (typeof value === 'boolean') {
      out[key] = value
    } else {
      bad(`source "${sourceId}" hint "${key}" must be a short piece of text, a number or true/false`)
    }
  }
  return out
}

function summaryLine(value, fallback) {
  if (value === undefined) return fallback
  if (typeof value !== 'string') fail('watch recipe change: the summary must be a short piece of plain text')
  const text = cleanText(value)
  if (!text) fail('watch recipe change: the summary must not be empty')
  if (text.length > 500) fail('watch recipe change: the summary is too long; keep it to 500 letters or fewer')
  return text
}

// Paths in the person folder. Only paths(root).root is used, so one person's recipes never touch another's.
export function recipesDir(root) { return join(paths(root).root, ...RECIPES_DIR.split('/')) }
export function recipeFile(root, id) {
  if (!isSlug(id)) fail('watch recipe: id must be lower-case letters, numbers and single hyphens, for example "spring-roles"')
  return join(recipesDir(root), `${id}.json`)
}
export function recipesChangesFile(root) { return join(paths(root).root, ...RECIPE_CHANGES_FILE.split('/')) }
export function recipesRunsFile(root) { return join(paths(root).root, ...RECIPE_RUNS_FILE.split('/')) }

function writeJsonFile(file, value) {
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, JSON.stringify(value, null, 2) + '\n')
}

/**
 * Checks one complete recipe and returns a clean copy. Unknown fields, wrong types, empty values and links with
 * a username or password are refused with plain words. Missing optional filter lists and stop rules take the
 * safe defaults shown here.
 */
export function validateRecipe(input, { label } = {}) {
  const where = label ? `watch recipe "${label}"` : 'watch recipe'
  const bad = (message) => fail(`${where}: ${message}`)
  if (!plain(input)) bad('must be a JSON object')
  rejectUnknown(input, RECIPE_FIELDS, where)
  const missing = RECIPE_FIELDS.filter((k) => input[k] === undefined && !OPTIONAL_FIELDS.includes(k))
  // Plan 048: one written for a strategy is read only when an agreed strategy asks for it, never by the general look.
  if (input.runs_for !== undefined && input.runs_for !== 'strategy') bad('runs_for may only be "strategy"')
  if (missing.length) bad(`is missing ${missing.map((k) => `"${k}"`).join(', ')}`)
  if (input.schema !== RECIPE_SCHEMA) bad(`schema must be "${RECIPE_SCHEMA}"`)
  if (!isSlug(input.id)) bad('id must be lower-case letters, numbers and single hyphens, for example "spring-roles"')
  if (!Number.isInteger(input.version) || input.version < 1) bad('version must be a whole number starting at 1')

  const title = cleanText(input.title)
  if (typeof input.title !== 'string' || !title) bad('title must be a short piece of text')
  if (title.length > 120) bad('title must be 120 letters or fewer')
  const purpose = cleanText(input.purpose)
  if (typeof input.purpose !== 'string' || !purpose) bad('purpose must say in plain words why this recipe exists')
  if (purpose.length > 600) bad('purpose must be 600 letters or fewer')

  const created_at = isoTime(input.created_at, 'created_at')
  const updated_at = isoTime(input.updated_at, 'updated_at')
  if (updated_at < created_at) bad('updated_at cannot be before created_at')
  const by = cleanText(input.by)
  if (!by) bad('by must say who wrote this recipe')
  if (by.length > 80) bad('by must be 80 letters or fewer')
  const model = cleanText(input.model)
  if (!model) bad('model must say which model wrote this recipe')
  if (model.length > 80) bad('model must be 80 letters or fewer')

  if (!Array.isArray(input.sources) || input.sources.length === 0) bad('sources must be a list with at least one source')
  if (input.sources.length > 20) bad('sources must list 20 or fewer sources')
  const sourceIds = new Set()
  const sources = input.sources.map((raw, i) => {
    const n = i + 1
    if (!plain(raw)) bad(`source ${n} must be an object`)
    rejectUnknown(raw, ['type', 'id', 'location', 'reader', 'hints'], `${where}: source ${n}`)
    if (typeof raw.type !== 'string' || raw.type.length > 40 || !SOURCE_TYPE.test(raw.type)) bad(`source ${n} needs a type: lower-case letters, numbers and hyphens, for example "page"`)
    if (!isSlug(raw.id)) bad(`source ${n} needs a stable id: lower-case letters, numbers and single hyphens`)
    if (sourceIds.has(raw.id)) bad(`source id "${raw.id}" is used more than once`)
    sourceIds.add(raw.id)
    const hasLocation = raw.location !== undefined && raw.location !== null
    const hasReader = raw.reader !== undefined && raw.reader !== null
    if (!hasLocation && !hasReader) bad(`source "${raw.id}" needs a location or a reader`)
    let location = null
    if (hasLocation) {
      if (typeof raw.location !== 'string') bad(`source "${raw.id}" location must be text`)
      location = raw.location.trim()
      if (!location) bad(`source "${raw.id}" location must not be empty`)
      if (location.length > 2000) bad(`source "${raw.id}" location is too long`)
      if (/[\r\n\t]/.test(location)) bad(`source "${raw.id}" location must be on one line`)
      if (/^[a-z][a-z0-9+.-]*:\/\//i.test(location) && !/^https?:\/\//i.test(location)) bad(`source "${raw.id}" location must be a web address starting http:// or https://, or a file path`)
      if (/^https?:\/\//i.test(location)) webUrl(location, `source "${raw.id}" location`)
    }
    let reader = null
    if (hasReader) {
      const name = typeof raw.reader === 'string' ? raw.reader.trim() : ''
      if (!name || name.length > 64 || !READER_NAME.test(name)) bad(`source "${raw.id}" reader must be a short lower-case name, for example "json-list"`)
      reader = name
    }
    const source = { type: raw.type, id: raw.id, location, reader }
    if (raw.hints !== undefined) source.hints = cleanSourceHints(raw.hints, raw.id, bad)
    return source
  })

  if (!Array.isArray(input.searches)) bad('searches must be a list; it can be empty when every source is read once')
  if (input.searches.length > 50) bad('searches must list 50 or fewer searches')
  const searchIds = new Set()
  const searches = input.searches.map((raw, i) => {
    const n = i + 1
    if (!plain(raw)) bad(`search ${n} must be an object`)
    rejectUnknown(raw, ['id', 'source', 'query', 'site'], `${where}: search ${n}`)
    if (!isSlug(raw.id)) bad(`search ${n} needs an id: lower-case letters, numbers and single hyphens`)
    if (searchIds.has(raw.id)) bad(`search id "${raw.id}" is used more than once`)
    searchIds.add(raw.id)
    if (typeof raw.source !== 'string' || !sourceIds.has(raw.source)) bad(`search "${raw.id}" must name a source from this recipe (${[...sourceIds].join(', ')})`)
    const hasQuery = raw.query !== undefined && raw.query !== null
    const hasSite = raw.site !== undefined && raw.site !== null
    if (!hasQuery && !hasSite) bad(`search "${raw.id}" needs a query or a site`)
    let query = null
    let site = null
    if (hasQuery) {
      if (typeof raw.query !== 'string') bad(`search "${raw.id}" query must be text`)
      query = cleanText(raw.query)
      if (!query) bad(`search "${raw.id}" query must not be empty`)
      if (query.length > 300) bad(`search "${raw.id}" query must be 300 letters or fewer`)
    }
    if (hasSite) {
      if (typeof raw.site !== 'string') bad(`search "${raw.id}" site must be text`)
      site = cleanText(raw.site)
      if (!site) bad(`search "${raw.id}" site must not be empty`)
      if (site.length > 300) bad(`search "${raw.id}" site must be 300 letters or fewer`)
      if (/[\r\n\t]/.test(site)) bad(`search "${raw.id}" site must be on one line`)
    }
    return { id: raw.id, source: raw.source, query, site }
  })

  if (!plain(input.filters)) bad('filters must be an object')
  rejectUnknown(input.filters, ['include_keywords', 'exclude_keywords', 'places', 'remote_except', 'rules', 'match'], `${where}: filters`)
  if (input.filters.match !== undefined && !['words', 'part'].includes(input.filters.match)) bad('filters.match must be "words" (whole words) or "part" (any part of a word)')
  const rawRules = input.filters.rules ?? []
  if (!Array.isArray(rawRules)) bad('filters.rules must be a list of simple rules')
  if (rawRules.length > 20) bad('filters.rules must list 20 or fewer rules')
  const rules = rawRules.map((raw, i) => {
    const n = i + 1
    if (!plain(raw)) bad(`filter rule ${n} must be an object`)
    rejectUnknown(raw, ['field', 'include', 'exclude', 'unless'], `${where}: filter rule ${n}`)
    if (!RULE_FIELDS.includes(raw.field)) bad(`filter rule ${n} field must be one of ${RULE_FIELDS.join(', ')}`)
    const include = wordList(raw.include, `filter rule ${n} include`)
    const exclude = wordList(raw.exclude, `filter rule ${n} exclude`)
    if (!include.length && !exclude.length) bad(`filter rule ${n} needs include words, exclude words, or both`)
    const unless = raw.unless === undefined ? [] : wordList(raw.unless, `filter rule ${n} unless`)
    if (unless.length && !exclude.length) bad(`filter rule ${n} "unless" keeps what the exclude words would leave out, so it needs exclude words`)
    return { field: raw.field, include, exclude, ...(unless.length ? { unless } : {}) }
  })
  const filters = {
    include_keywords: wordList(input.filters.include_keywords, 'filters.include_keywords'),
    exclude_keywords: wordList(input.filters.exclude_keywords, 'filters.exclude_keywords'),
    places: wordList(input.filters.places, 'filters.places'),
    ...(input.filters.remote_except !== undefined ? { remote_except: wordList(input.filters.remote_except, 'filters.remote_except') } : {}),
    rules,
    ...(input.filters.match ? { match: input.filters.match } : {}),
  }

  if (!plain(input.limits)) bad('limits must be an object')
  rejectUnknown(input.limits, ['max_results', 'search_budget'], `${where}: limits`)
  if (!Number.isInteger(input.limits.max_results) || input.limits.max_results < 1 || input.limits.max_results > 200) bad('limits.max_results must be a whole number from 1 to 200')
  if (!Number.isInteger(input.limits.search_budget) || input.limits.search_budget < 1 || input.limits.search_budget > 50) bad('limits.search_budget must be a whole number from 1 to 50')
  const limits = { max_results: input.limits.max_results, search_budget: input.limits.search_budget }

  if (!plain(input.stop_rules)) bad('stop_rules must be an object')
  rejectUnknown(input.stop_rules, ['max_empty_reads', 'stop_at_max_results'], `${where}: stop_rules`)
  const rawEmpty = input.stop_rules.max_empty_reads
  let maxEmptyReads = null
  if (rawEmpty !== undefined && rawEmpty !== null) {
    if (!Number.isInteger(rawEmpty) || rawEmpty < 1 || rawEmpty > 50) bad('stop_rules.max_empty_reads must be a whole number from 1 to 50, or null')
    maxEmptyReads = rawEmpty
  }
  let stopAtMax = true
  if (input.stop_rules.stop_at_max_results !== undefined) {
    if (typeof input.stop_rules.stop_at_max_results !== 'boolean') bad('stop_rules.stop_at_max_results must be true or false')
    stopAtMax = input.stop_rules.stop_at_max_results
  }
  const stop_rules = { max_empty_reads: maxEmptyReads, stop_at_max_results: stopAtMax }

  if (!Array.isArray(input.evidence) || input.evidence.length === 0) bad('evidence must be a list with at least one entry saying why this recipe exists')
  if (input.evidence.length > 20) bad('evidence must list 20 or fewer entries')
  const evidence = input.evidence.map((raw, i) => {
    const n = i + 1
    if (!plain(raw)) bad(`evidence ${n} must be an object`)
    rejectUnknown(raw, ['why', 'url', 'date', 'source_id'], `${where}: evidence ${n}`)
    const why = cleanText(raw.why)
    if (!why) bad(`evidence ${n} needs a plain sentence saying why this recipe exists`)
    if (why.length > 500) bad(`evidence ${n} why must be 500 letters or fewer`)
    const url = webUrl(raw.url, `evidence ${n} url`)
    const date = dateOnly(raw.date, `evidence ${n} date`)
    let source_id = null
    if (raw.source_id !== undefined && raw.source_id !== null) {
      if (typeof raw.source_id !== 'string' || !sourceIds.has(raw.source_id)) bad(`evidence ${n} source_id must name a source from this recipe`)
      source_id = raw.source_id
    }
    return { why, url, date, source_id }
  })

  return {
    schema: RECIPE_SCHEMA,
    id: input.id,
    version: input.version,
    title,
    purpose,
    sources,
    searches,
    filters,
    limits,
    stop_rules,
    evidence,
    ...(input.runs_for ? { runs_for: input.runs_for } : {}),
    created_at,
    updated_at,
    by,
    model,
  }
}

/** Reads all saved recipes, sorted by id. A missing recipes folder is an empty list. */
export function readRecipes(root) {
  const dir = recipesDir(root)
  if (!existsSync(dir)) return []
  const names = readdirSync(dir).filter((name) => name.endsWith('.json')).sort()
  for (const name of names) {
    if (!isSlug(name.slice(0, -5))) fail(`watch recipes: the file ${RECIPES_DIR}/${name} must be named with a lower-case recipe id`)
  }
  return names.map((name) => readRecipe(root, name.slice(0, -5))).filter(Boolean)
}

/**
 * Reads one saved recipe by id. Returns null when there is no such recipe; a broken or untrusted file throws
 * a plain error instead of being passed on.
 */
export function readRecipe(root, id) {
  if (!isSlug(id)) fail('watch recipe: id must be lower-case letters, numbers and single hyphens, for example "spring-roles"')
  const file = join(recipesDir(root), `${id}.json`)
  if (!existsSync(file)) return null
  let raw
  try {
    raw = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))
  } catch (err) {
    fail(`watch recipe "${id}": the file ${RECIPES_DIR}/${id}.json is not valid JSON (${shortText(err?.message ?? err)})`)
  }
  const recipe = validateRecipe(raw, { label: id })
  if (recipe.id !== id) fail(`watch recipe "${id}": the file ${RECIPES_DIR}/${id}.json holds the id "${recipe.id}"; the file name must match the id`)
  return recipe
}

function draftWho(by, model, draft, existing = null) {
  const who = cleanText(by ?? draft?.by ?? existing?.by)
  const which = cleanText(model ?? draft?.model ?? existing?.model)
  if (!who || !which) fail('watch recipe: say who is making the change (by) and which model wrote it (model)')
  return { by: who, model: which }
}

function draftTimes(draft, existing) {
  if (draft.created_at !== undefined) {
    isoTime(draft.created_at, 'created_at')
    if (existing && draft.created_at !== existing.created_at) fail(`watch recipe "${existing.id}": created_at cannot be changed`)
  }
  if (draft.updated_at !== undefined) isoTime(draft.updated_at, 'updated_at')
}

/**
 * Checks a recipe draft and says what would happen if it were saved, without writing anything. A new id gives
 * action "add"; an existing id gives action "update" with the fields that would change; no change gives action
 * "none". The proposed recipe is included.
 */
export function proposeRecipe(root, draft, { now = new Date(), by, model } = {}) {
  const where = 'watch recipe'
  if (!plain(draft)) fail(`${where}: a recipe draft must be a JSON object`)
  rejectUnknown(draft, RECIPE_FIELDS, where)
  if (!isSlug(draft.id)) fail(`${where}: id must be lower-case letters, numbers and single hyphens, for example "spring-roles"`)
  draftTimes(draft, null)
  const existing = readRecipe(root, draft.id)
  const at = stamp(now)
  if (!existing) {
    if (draft.schema !== undefined && draft.schema !== RECIPE_SCHEMA) fail(`${where}: schema must be "${RECIPE_SCHEMA}"`)
    if (draft.version !== undefined && draft.version !== 1) fail(`${where}: a new recipe starts at version 1`)
    const who = draftWho(by, model, draft)
    const record = buildRecord(draft, 1, draft.created_at ?? at, at, who)
    const clean = validateRecipe(record, { label: draft.id })
    return { action: 'add', id: clean.id, version: clean.version, recipe: clean, changes: [], summary: `Would add recipe "${clean.title}" as version ${clean.version}.` }
  }
  draftTimes(draft, existing)
  const who = draftWho(by, model, draft, existing)
  const next = buildRecord(draft, existing.version + 1, existing.created_at, at, who)
  const clean = validateRecipe(next, { label: existing.id })
  const changes = BODY_FIELDS
    .filter((field) => JSON.stringify(existing[field]) !== JSON.stringify(clean[field]))
    .map((field) => ({ field, before: existing[field], after: clean[field] }))
  if (!changes.length) return { action: 'none', id: clean.id, version: existing.version, recipe: existing, changes: [], summary: `No changes to recipe "${existing.title}".` }
  return {
    action: 'update',
    id: clean.id,
    version: clean.version,
    recipe: clean,
    changes,
    summary: `Would update recipe "${clean.title}" to version ${clean.version} (changed: ${changes.map((c) => c.field).join(', ')}).`,
  }
}

function buildRecord(draft, version, createdAt, updatedAt, who) {
  return {
    schema: RECIPE_SCHEMA,
    id: draft.id,
    version,
    title: draft.title,
    purpose: draft.purpose,
    sources: draft.sources,
    searches: draft.searches ?? [],
    filters: draft.filters ?? {},
    limits: draft.limits,
    stop_rules: draft.stop_rules ?? {},
    evidence: draft.evidence,
    ...(draft.runs_for !== undefined ? { runs_for: draft.runs_for } : {}),
    created_at: createdAt,
    updated_at: updatedAt,
    by: who.by,
    model: who.model,
  }
}

/** Saves a new recipe at version 1 and logs the add in plain words. Returns the saved recipe. */
export function addRecipe(root, draft, { now = new Date(), by, model, summary } = {}) {
  const where = 'watch recipe'
  if (!plain(draft)) fail(`${where}: a new recipe must be a JSON object`)
  rejectUnknown(draft, RECIPE_FIELDS, where)
  if (!isSlug(draft.id)) fail(`${where}: id must be lower-case letters, numbers and single hyphens, for example "spring-roles"`)
  draftTimes(draft, null)
  if (draft.schema !== undefined && draft.schema !== RECIPE_SCHEMA) fail(`${where}: schema must be "${RECIPE_SCHEMA}"`)
  if (draft.version !== undefined && draft.version !== 1) fail(`${where}: a new recipe starts at version 1`)
  const who = draftWho(by, model, draft)
  const at = stamp(now)
  const clean = validateRecipe(buildRecord(draft, 1, draft.created_at ?? at, at, who), { label: draft.id })
  const file = join(recipesDir(root), `${clean.id}.json`)
  mkdirSync(dirname(file), { recursive: true })
  return withLock(file, () => {
    if (existsSync(file)) {
      const current = readRecipe(root, clean.id)
      fail(`${where} "${clean.id}": a recipe with that id already exists (version ${current?.version ?? '?'}); use updateRecipe to change it`)
    }
    writeJsonFile(file, clean)
    appendChange(root, {
      at,
      recipe_id: clean.id,
      version: clean.version,
      action: 'add',
      by: who.by,
      model: who.model,
      summary: summaryLine(summary, `Added recipe "${clean.title}" (version ${clean.version}).`),
      before: null,
      after: clean,
      undoable: true,
    })
    return clean
  })
}

/**
 * Changes one existing recipe. `changes` holds the top-level fields to replace, for example { filters: {...} }.
 * Every update saves the next whole version number and logs before and after copies. Returns the new recipe.
 */
export function updateRecipe(root, id, changes, { now = new Date(), by, model, summary } = {}) {
  if (!isSlug(id)) fail('watch recipe: id must be lower-case letters, numbers and single hyphens, for example "spring-roles"')
  if (!plain(changes)) fail(`watch recipe "${id}": the changes must be an object holding the fields to replace`)
  const keys = Object.keys(changes)
  if (!keys.length) fail(`watch recipe "${id}": give at least one field to change`)
  const allowed = [...BODY_FIELDS, 'by', 'model', 'id']
  const extra = keys.filter((k) => !allowed.includes(k))
  if (extra.length) fail(`watch recipe "${id}": cannot change ${extra.map((k) => `"${k}"`).join(', ')}`)
  if (changes.id !== undefined && changes.id !== id) fail(`watch recipe "${id}": cannot change a recipe's id; make a new recipe instead`)
  const who = draftWho(by, model, changes)
  const at = stamp(now)
  const file = join(recipesDir(root), `${id}.json`)
  if (!existsSync(file)) fail(`watch recipe "${id}": no recipe with that id exists`)
  mkdirSync(dirname(file), { recursive: true })
  return withLock(file, () => {
    const current = readRecipe(root, id)
    if (!current) fail(`watch recipe "${id}": no recipe with that id exists`)
    const merged = { ...current }
    for (const key of keys) {
      if (key === 'by' || key === 'model' || key === 'id') continue
      merged[key] = changes[key]
    }
    const changedFields = BODY_FIELDS.filter((field) => JSON.stringify(current[field]) !== JSON.stringify(merged[field]))
    if (!changedFields.length) fail(`watch recipe "${id}": the update changed nothing; give at least one different value`)
    const next = validateRecipe({
      ...merged,
      schema: RECIPE_SCHEMA,
      id,
      version: current.version + 1,
      created_at: current.created_at,
      updated_at: at,
      by: who.by,
      model: who.model,
    }, { label: id })
    writeJsonFile(file, next)
    appendChange(root, {
      at,
      recipe_id: id,
      version: next.version,
      action: 'update',
      by: who.by,
      model: who.model,
      summary: summaryLine(summary, `Updated recipe "${next.title}" to version ${next.version} (changed: ${changedFields.join(', ')}).`),
      before: current,
      after: next,
      undoable: true,
    })
    return next
  })
}

/** Removes a saved recipe and logs the removal in plain words. Returns the recipe that was removed. */
export function removeRecipe(root, id, { now = new Date(), by, model, summary } = {}) {
  if (!isSlug(id)) fail('watch recipe: id must be lower-case letters, numbers and single hyphens, for example "spring-roles"')
  const who = draftWho(by, model, null)
  const at = stamp(now)
  const file = join(recipesDir(root), `${id}.json`)
  if (!existsSync(file)) fail(`watch recipe "${id}": no recipe with that id exists`)
  mkdirSync(dirname(file), { recursive: true })
  return withLock(file, () => {
    const current = readRecipe(root, id)
    if (!current) fail(`watch recipe "${id}": no recipe with that id exists`)
    unlinkSync(file)
    appendChange(root, {
      at,
      recipe_id: id,
      version: current.version,
      action: 'remove',
      by: who.by,
      model: who.model,
      summary: summaryLine(summary, `Removed recipe "${current.title}" (version ${current.version}).`),
      before: current,
      after: null,
      undoable: true,
    })
    return current
  })
}

/** Reads the plain change log, oldest first, optionally for one recipe id. */
export function readRecipeChanges(root, { recipeId } = {}) {
  return readJsonLines(recipesChangesFile(root), RECIPE_CHANGES_FILE, (entry, line) => {
    if (!plain(entry) || typeof entry.id !== 'string' || typeof entry.recipe_id !== 'string') fail(`watch recipe changes: line ${line} of ${RECIPE_CHANGES_FILE} is not a change entry`)
    return !recipeId || entry.recipe_id === recipeId
  })
}

function readJsonLines(file, shown, keep) {
  if (!existsSync(file)) return []
  const lines = readFileSync(file, 'utf8').split(/\r?\n/)
  const out = []
  lines.forEach((line, i) => {
    if (!line.trim()) return
    let entry
    try { entry = JSON.parse(line) } catch { fail(`watch recipes: line ${i + 1} of ${shown} is not valid JSON`) }
    if (keep(entry, i + 1)) out.push(entry)
  })
  return out
}

function appendChange(root, entry) {
  const file = recipesChangesFile(root)
  mkdirSync(dirname(file), { recursive: true })
  return withLock(file, () => {
    const existing = readRecipeChanges(root)
    const id = `change-${existing.length + 1}`
    const full = { schema: RECIPE_CHANGE_SCHEMA, id, ...entry }
    appendFileSync(file, JSON.stringify(full) + '\n')
    return full
  })
}

/**
 * Undoes one logged change, by putting the earlier recipe contents back or removing a recipe that was added.
 * Only the latest change for that recipe can be undone, so newer changes are never lost. An undo is saved as
 * a new version and logged; it cannot itself be undone. `changeId` is the id from readRecipeChanges.
 */
export function undoRecipeChange(root, changeId, { now = new Date(), by, model } = {}) {
  if (typeof changeId !== 'string' || !changeId.trim()) fail('watch recipe change: give the change id to undo, for example "change-2"')
  const who = draftWho(by, model, null)
  const at = stamp(now)
  const found = readRecipeChanges(root).find((entry) => entry.id === changeId)
  if (!found) fail(`watch recipe change "${changeId}": no change with that id exists`)
  if (!isSlug(found.recipe_id)) fail(`watch recipe change "${changeId}": the recipe id in the log is not a safe id`)
  const file = join(recipesDir(root), `${found.recipe_id}.json`)
  mkdirSync(dirname(file), { recursive: true })
  return withLock(file, () => {
    const changes = readRecipeChanges(root)
    const target = changes.find((entry) => entry.id === changeId)
    if (!target) fail(`watch recipe change "${changeId}": no change with that id exists`)
    if (target.action === 'undo') fail(`watch recipe change "${changeId}": this change is itself an undo and cannot be undone`)
    if (target.undoable !== true) fail(`watch recipe change "${changeId}": this change was marked as not undoable`)
    const undone = changes.find((entry) => entry.action === 'undo' && entry.undo_of === changeId)
    if (undone) fail(`watch recipe change "${changeId}": it was already undone by "${undone.id}"`)
    const forRecipe = changes.filter((entry) => entry.recipe_id === target.recipe_id)
    if (forRecipe.at(-1)?.id !== target.id) fail(`watch recipe "${target.recipe_id}": it has changed since "${changeId}"; undo the latest change first`)
    const id = target.recipe_id

    if (target.action === 'add') {
      if (!existsSync(file)) fail(`watch recipe "${id}": it is not there, so change "${changeId}" has nothing left to undo`)
      const current = readRecipe(root, id)
      if (!current) fail(`watch recipe "${id}": the file could not be read, so change "${changeId}" was not undone`)
      unlinkSync(file)
      const entry = appendChange(root, {
        at,
        recipe_id: id,
        version: current.version,
        action: 'undo',
        undo_of: changeId,
        by: who.by,
        model: who.model,
        summary: `Undid "${changeId}": removed recipe "${current.title}".`,
        before: current,
        after: null,
        undoable: false,
      })
      return { undone: changeId, recipe_id: id, action: 'add', restored: null, entry }
    }

    if (target.action === 'update') {
      if (!existsSync(file)) fail(`watch recipe "${id}": it is not there, so change "${changeId}" cannot be undone here`)
      const current = readRecipe(root, id)
      if (!current) fail(`watch recipe "${id}": the file could not be read, so change "${changeId}" was not undone`)
      if (!plain(target.before)) fail(`watch recipe change "${changeId}": it does not hold the earlier recipe, so it cannot be undone`)
      const restored = restoreEarlier(target.before, current.version + 1, current.created_at, at, who, id, changeId)
      writeJsonFile(file, restored)
      const entry = appendChange(root, {
        at,
        recipe_id: id,
        version: restored.version,
        action: 'undo',
        undo_of: changeId,
        by: who.by,
        model: who.model,
        summary: `Undid "${changeId}": restored recipe "${restored.title}" to its earlier contents as version ${restored.version}.`,
        before: current,
        after: restored,
        undoable: false,
      })
      return { undone: changeId, recipe_id: id, action: 'update', restored, entry }
    }

    if (target.action === 'remove') {
      if (existsSync(file)) fail(`watch recipe "${id}": a recipe with that id already exists, so change "${changeId}" cannot be undone here`)
      if (!plain(target.before)) fail(`watch recipe change "${changeId}": it does not hold the removed recipe, so it cannot be undone`)
      const restored = restoreEarlier(target.before, target.before.version + 1, target.before.created_at, at, who, id, changeId)
      writeJsonFile(file, restored)
      const entry = appendChange(root, {
        at,
        recipe_id: id,
        version: restored.version,
        action: 'undo',
        undo_of: changeId,
        by: who.by,
        model: who.model,
        summary: `Undid "${changeId}": brought back recipe "${restored.title}" as version ${restored.version}.`,
        before: null,
        after: restored,
        undoable: false,
      })
      return { undone: changeId, recipe_id: id, action: 'remove', restored, entry }
    }

    fail(`watch recipe change "${changeId}": it is not an add, update or remove, so it cannot be undone`)
  })
}

function restoreEarlier(earlier, version, createdAt, at, who, id, changeId) {
  let clean
  try {
    clean = validateRecipe({
      ...earlier,
      version,
      created_at: earlier.created_at ?? createdAt,
      updated_at: at,
      by: who.by,
      model: who.model,
    }, { label: id })
  } catch (err) {
    fail(`watch recipe "${id}": the earlier recipe cannot be restored because it is not valid (${err.message})`)
  }
  if (clean.id !== id) fail(`watch recipe change "${changeId}": the earlier recipe has the id "${clean.id}", not "${id}"`)
  return clean
}

// ---------------------------------------------------------------------------------------------------------------
// The runner.

function makeLookup(input) {
  if (input === undefined || input === null) return { kind: 'none', get: () => ({ present: false }) }
  if (input instanceof Map) {
    return { kind: 'snapshot', get: (_kind, id) => input.has(id) ? { present: true, payload: input.get(id) } : { present: false } }
  }
  if (!plain(input)) fail('recipe run: the input must be a map of source ids to page text or data, or an object with "sources" and "searches" maps')
  if (plain(input.sources) || plain(input.searches)) {
    const sources = plain(input.sources) ? input.sources : {}
    const searches = plain(input.searches) ? input.searches : {}
    return {
      kind: 'snapshot',
      get: (kind, id) => {
        if (kind === 'search' && Object.hasOwn(searches, id)) return { present: true, payload: searches[id] }
        if (Object.hasOwn(sources, id)) return { present: true, payload: sources[id] }
        return { present: false }
      },
    }
  }
  return { kind: 'snapshot', get: (_kind, id) => Object.hasOwn(input, id) ? { present: true, payload: input[id] } : { present: false } }
}

function lookupPayload(lookup, read) {
  if (lookup.kind === 'none') return { present: false }
  if (read.kind === 'search') {
    const bySearch = lookup.get('search', read.search_id)
    if (bySearch.present) return bySearch
  }
  return lookup.get('source', read.source_id)
}

function sourceInfo(source) {
  return source ? { type: source.type, id: source.id, location: source.location, reader: source.reader } : null
}

function publicRead(read, source) {
  return { kind: read.kind, search_id: read.search_id, source_id: read.source_id, query: read.query, site: read.site, source: sourceInfo(source) }
}

function initState(recipe) {
  const reads = recipe.searches.length
    ? recipe.searches.map((search) => ({ kind: 'search', search_id: search.id, source_id: search.source, query: search.query, site: search.site }))
    : recipe.sources.map((source) => ({ kind: 'source', search_id: null, source_id: source.id, query: null, site: null }))
  const planned = reads.slice(0, recipe.limits.search_budget)
  const overBudget = reads.slice(recipe.limits.search_budget)
  return {
    sources: new Map(recipe.sources.map((source) => [source.id, source])),
    planned,
    overBudget,
    records: [],
    candidates: [],
    dropped: [],
    duplicates: [],
    seen: new Map(),
    emptyRun: 0,
    stopReason: null,
  }
}

function addNotRun(state, read, message) {
  state.records.push({ source_id: read.source_id, search_id: read.search_id, query: read.query, site: read.site, status: 'not_run', message })
}

function noteEmptyRead(state, recipe) {
  state.emptyRun += 1
  const max = recipe.stop_rules.max_empty_reads
  if (max !== null && state.emptyRun >= max && !state.stopReason) state.stopReason = `${max} reads in a row came back empty or missing`
}

// Reads a source payload into raw role entries. Text pages hold one role per line as
// "title | employer | url | place | note"; JSON pages hold a list, or an object with a roles list.
function parseRoles(payload, source) {
  const entries = []
  const problems = []
  const add = (raw, where) => {
    if (!plain(raw)) { problems.push(`${where} is not a role object`); return }
    entries.push({ raw, where })
  }
  const fromText = (text) => {
    const lines = text.split(/\r?\n/)
    for (let i = 0; i < lines.length; i += 1) {
      let line = lines[i].trim()
      if (!line || line.startsWith('#')) continue
      line = line.replace(/^[-*+]\s+/, '').trim()
      if (!line) continue
      if (line.startsWith('{')) {
        try { add(JSON.parse(line), `line ${i + 1}`); continue } catch { problems.push(`line ${i + 1} looks like broken JSON`); continue }
      }
      const fields = line.split('|').map((part) => part.trim())
      if (fields.length < 3 || !fields[0] || !fields[1] || !fields[2]) { problems.push(`line ${i + 1} is not in the form title | employer | url`); continue }
      const raw = { title: fields[0], employer: fields[1], url: fields[2] }
      if (fields.length >= 4 && fields[3]) raw.place = fields[3]
      if (fields.length >= 5) raw.text = fields.slice(4).join(' | ')
      add(raw, `line ${i + 1}`)
    }
  }
  const looksLikeRole = (value) => (typeof value.title === 'string' || typeof value.role === 'string' || typeof value.name === 'string') && (typeof value.url === 'string' || typeof value.link === 'string' || typeof value.href === 'string')
  const fromValue = (value, where) => {
    if (Array.isArray(value)) { value.forEach((item, i) => add(item, `${where} item ${i + 1}`)); return null }
    if (plain(value)) {
      if (typeof value.error === 'string' && value.error.trim()) return `source "${source.id}" reported an error`
      for (const key of ROLE_ARRAYS) {
        if (Array.isArray(value[key])) { value[key].forEach((item, i) => add(item, `${where} ${key} item ${i + 1}`)); return null }
      }
      if (typeof value.text === 'string') { fromText(value.text); return null }
      if (looksLikeRole(value)) { add(value, `${where} role`); return null }
      return null
    }
    return `source "${source.id}" gave an unexpected kind of input`
  }
  let error = null
  let emptyMessage = null
  if (typeof payload === 'string') {
    const text = payload.trim()
    if (!text) return { entries: [], problems, error: null, emptyMessage: `source "${source.id}" came back empty` }
    if (text.startsWith('{') || text.startsWith('[')) {
      let parsed
      try { parsed = JSON.parse(text) } catch { return { entries: [], problems, error: `the page text for source "${source.id}" looks like broken JSON`, emptyMessage: null } }
      error = fromValue(parsed, 'data')
    } else fromText(text)
  } else if (Array.isArray(payload) || plain(payload)) {
    error = fromValue(payload, 'data')
  } else {
    error = `source "${source.id}" gave an unexpected kind of input`
  }
  if (error) return { entries: [], problems, error, emptyMessage: null }
  if (!entries.length) emptyMessage = `source "${source.id}" came back with no roles`
  return { entries, problems, error: null, emptyMessage }
}

function textField(raw, keys, allowNamed = false) {
  for (const key of keys) {
    const value = raw[key]
    if (typeof value === 'string') {
      const text = cleanText(value)
      if (text) return text
    }
    if (allowNamed && plain(value) && typeof value.name === 'string') {
      const text = cleanText(value.name)
      if (text) return text
    }
  }
  return ''
}

function placeField(raw) {
  for (const key of ['place', 'places', 'location', 'locations', 'city']) {
    const value = raw[key]
    if (typeof value === 'string') {
      const text = cleanText(value)
      if (text) return text
    }
    if (Array.isArray(value)) {
      const parts = value.filter((item) => typeof item === 'string').map(cleanText).filter(Boolean)
      if (parts.length) return parts.join(', ')
    }
  }
  return null
}

function resolveUrl(raw, base) {
  if (typeof raw !== 'string') return null
  const text = raw.trim()
  if (!text || /\s/.test(text)) return null
  let full = text
  if (!/^https?:\/\//i.test(text)) {
    if (typeof base !== 'string' || !/^https?:\/\//i.test(base)) return null
    try { full = new URL(text, base).href } catch { return null }
  }
  try {
    const u = new URL(full)
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null
    return u.href
  } catch { return null }
}

function normaliseRole(entry, source) {
  const raw = entry.raw
  const title = textField(raw, ['title', 'role', 'job_title', 'jobTitle', 'position', 'name'])
  if (!title) return { problem: `${entry.where}: no title` }
  const employer = textField(raw, ['employer', 'company', 'organisation', 'organization', 'hiring_organisation', 'hiring_organization'], true)
  if (!employer) return { problem: `${entry.where}: no employer` }
  const url = resolveUrl(textField(raw, ['url', 'link', 'href', 'apply_url', 'applyUrl']), source?.location)
  if (!url) return { problem: `${entry.where}: no usable web address` }
  const place = placeField(raw)
  const text = textField(raw, ['description', 'summary', 'snippet', 'text', 'details', 'content'])
  return { role: { title, employer, url, place, text } }
}

function lower(value) { return String(value ?? '').toLowerCase() }
// Whole words, a plural allowed: "chef" keeps "chefs" and not "Chefchaouen". Boards saved before 23 December say nothing
// and match any part of a word, as they always did.
function finder(filters) {
  if (filters.match !== 'words') return (text, word) => text.includes(lower(word))
  return (text, word) => new RegExp(`(?<![\\p{L}\\p{N}])${lower(word).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')}(?:e?s)?(?![\\p{L}\\p{N}])`, 'u').test(text)
}
function searchableText(role) { return cleanText([role.title, role.employer, role.place ?? '', role.text].join(' ')).toLowerCase() }

function fieldValue(role, field, hay) {
  if (field === 'title') return lower(role.title)
  if (field === 'employer') return lower(role.employer)
  if (field === 'place') return lower(role.place ?? '')
  if (field === 'text') return hay
  if (field === 'url') return lower(role.url)
  return `${hay} ${lower(role.url)}`
}

// "Paris / Remote, EMEA": each part is a place of its own. A remote part counts unless it names somewhere the person cannot work.
function remotePart(placeText, except, has) {
  return placeText.split(/\s*[/;]\s*/).find((part) => /\b(remote|work from home|anywhere)\b/.test(part) && !except.some((word) => has(part, word))) ?? null
}

function filterRole(role, filters) {
  const hay = searchableText(role)
  const has = finder(filters)
  const matched = []
  if (filters.include_keywords.length) {
    const hit = filters.include_keywords.find((word) => has(hay, word))
    if (!hit) return { ok: false, reason: 'no include keyword was found' }
    matched.push(`include keyword "${hit}"`)
  }
  if (filters.exclude_keywords.length) {
    const hit = filters.exclude_keywords.find((word) => has(hay, word))
    if (hit) return { ok: false, reason: `matched exclude keyword "${hit}"` }
  }
  if (filters.places.length) {
    const placeText = lower(role.place ?? '')
    const hit = filters.places.find((place) => has(placeText, place)) ?? (filters.remote_except && remotePart(placeText, filters.remote_except, has))
    if (!hit) return { ok: false, reason: role.place ? `place "${role.place}" did not match the wanted places` : 'no place was given' }
    matched.push(`place "${hit}"`)
  }
  for (let i = 0; i < filters.rules.length; i += 1) {
    const rule = filters.rules[i]
    const value = fieldValue(role, rule.field, hay)
    if (rule.include.length) {
      const hit = rule.include.find((word) => has(value, word))
      if (!hit) return { ok: false, reason: `rule ${i + 1} on ${rule.field} found no include word` }
      matched.push(`rule ${i + 1} on ${rule.field} matched "${hit}"`)
    }
    if (rule.exclude.length) {
      const hit = rule.exclude.find((word) => has(value, word))
      if (hit && !rule.unless?.some((word) => has(value, word))) return { ok: false, reason: `rule ${i + 1} on ${rule.field} matched exclude word "${hit}"` }
    }
  }
  const why = matched.length ? `Matched ${matched.join(', ')}.` : 'No filters were set; listed on the source.'
  return { ok: true, why }
}



function makeCandidate(role, read, why) {
  return {
    title: role.title,
    employer: role.employer,
    url: role.url,
    source_id: read.source_id,
    evidence: {
      source_id: read.source_id,
      search_id: read.search_id,
      query: read.query,
      place: role.place,
      why,
    },
  }
}

function dropInfo(role, read) {
  return { title: role.title, employer: role.employer, url: role.url, ...(role.place ? { place: role.place } : {}), source_id: read.source_id, search_id: read.search_id }
}

function applyOutcome(state, recipe, read, outcome) {
  const source = state.sources.get(read.source_id)
  const base = { source_id: read.source_id, search_id: read.search_id, query: read.query, site: read.site }
  if (outcome.type === 'missing') {
    state.records.push({ ...base, status: 'missing', message: outcome.message })
    noteEmptyRead(state, recipe)
    return
  }
  if (outcome.type === 'failed') {
    state.records.push({ ...base, status: 'failed', message: outcome.message })
    noteEmptyRead(state, recipe)
    return
  }
  const parsed = parseRoles(outcome.payload, source)
  if (parsed.error) {
    state.records.push({ ...base, status: 'failed', message: parsed.error })
    noteEmptyRead(state, recipe)
    return
  }
  if (!parsed.entries.length) {
    const record = { ...base, status: 'empty', message: parsed.emptyMessage || `no roles could be read from source "${read.source_id}"` }
    if (parsed.problems.length) record.problems = parsed.problems.slice(0, 5)
    state.records.push(record)
    noteEmptyRead(state, recipe)
    return
  }
  const roles = []
  const problems = [...parsed.problems]
  for (const entry of parsed.entries) {
    const result = normaliseRole(entry, source)
    if (result.problem) problems.push(result.problem)
    else roles.push(result.role)
  }
  if (!roles.length) {
    const record = { ...base, status: 'empty', message: `no usable roles could be read from source "${read.source_id}"` }
    if (problems.length) record.problems = problems.slice(0, 5)
    state.records.push(record)
    noteEmptyRead(state, recipe)
    return
  }
  let kept = 0
  let limitHit = false
  for (const role of roles) {
    if (state.candidates.length >= recipe.limits.max_results) {
      if (recipe.stop_rules.stop_at_max_results) { limitHit = true; break }
      state.dropped.push({ ...dropInfo(role, read), reason: `over the limit of ${recipe.limits.max_results} results` })
      continue
    }
    const verdict = filterRole(role, recipe.filters)
    if (!verdict.ok) {
      state.dropped.push({ ...dropInfo(role, read), reason: verdict.reason })
      continue
    }
    const key = urlKey(role.url) ?? `${String(role.employer ?? '').toLowerCase()}|${String(role.title ?? '').toLowerCase()}`
    if (state.seen.has(key)) {
      state.duplicates.push({ ...dropInfo(role, read), kept_source_id: state.seen.get(key) })
      continue
    }
    state.seen.set(key, read.source_id)
    state.candidates.push(makeCandidate(role, read, verdict.why))
    kept += 1
  }
  const record = { ...base, status: 'read', roles: roles.length, kept }
  if (problems.length) record.problems = problems.slice(0, 5)
  state.records.push(record)
  state.emptyRun = 0
  if (limitHit || (recipe.stop_rules.stop_at_max_results && state.candidates.length >= recipe.limits.max_results)) {
    state.stopReason = `reached the limit of ${recipe.limits.max_results} results`
  }
}

function finishResult(state, recipe, inputKind) {
  const missing = state.records.filter((record) => record.status === 'missing')
  const empty = state.records.filter((record) => record.status === 'empty')
  const failed = state.records.filter((record) => record.status === 'failed')
  const notRun = state.records.filter((record) => record.status === 'not_run')
  let stopReason = state.stopReason
  if (!stopReason) {
    stopReason = state.overBudget.length
      ? `search budget of ${recipe.limits.search_budget} used up`
      : 'finished all planned reads'
  }
  return {
    recipe_id: recipe.id,
    recipe_version: recipe.version,
    recipe: { id: recipe.id, version: recipe.version, title: recipe.title },
    input_kind: inputKind,
    stop_reason: stopReason,
    candidates: state.candidates,
    reads: state.records,
    missing,
    empty,
    failed,
    not_run: notRun,
    dropped: state.dropped,
    duplicates: state.duplicates,
    counts: {
      candidates: state.candidates.length,
      reads: state.records.length,
      missing: missing.length,
      empty: empty.length,
      failed: failed.length,
      not_run: notRun.length,
      dropped: state.dropped.length,
      duplicates: state.duplicates.length,
    },
  }
}

/**
 * The pure runner: one recipe and one input snapshot in, the same candidate list out, with no files or network
 * touched. Input is a map keyed by source id (or search id for search-specific results), or an object holding
 * "sources" and "searches" maps. Fetchers are handled by runRecipeData, dryRunRecipe and runRecipe.
 */
export function runSnapshot(recipeInput, input) {
  const recipe = validateRecipe(recipeInput, { label: recipeLabel(recipeInput) })
  if (input === undefined || input === null) fail('recipe run: give the source data as a map keyed by source id, or an object with "sources" and "searches" maps')
  const lookup = makeLookup(input)
  const state = initState(recipe)
  for (const read of state.planned) {
    if (state.stopReason) { addNotRun(state, read, state.stopReason); continue }
    const found = lookupPayload(lookup, read)
    let outcome
    if (!found.present || found.payload === null || found.payload === undefined) {
      outcome = { type: 'missing', message: `no page or result was given for source "${read.source_id}"` }
    } else {
      outcome = { type: 'payload', payload: found.payload }
    }
    applyOutcome(state, recipe, read, outcome)
  }
  for (const read of state.overBudget) addNotRun(state, read, `over the search budget of ${recipe.limits.search_budget}`)
  return finishResult(state, recipe, 'snapshot')
}

/**
 * Runs a recipe with either an input snapshot or a fetcher (or both; the snapshot wins where it has an entry).
 * A fetcher is called as fetcher({ kind, search_id, source_id, query, site, source }, recipe) and returns page
 * text or data, or a promise of it. A thrown error is reported as a failed read, not thrown at the caller.
 */
export async function runRecipeData(recipeInput, { input, fetcher } = {}) {
  const recipe = validateRecipe(recipeInput, { label: recipeLabel(recipeInput) })
  if ((input === undefined || input === null) && typeof fetcher !== 'function') fail('recipe run: give the page data for each source as the input, or pass a fetcher function')
  const lookup = makeLookup(input)
  const state = initState(recipe)
  for (const read of state.planned) {
    if (state.stopReason) { addNotRun(state, read, state.stopReason); continue }
    const found = lookupPayload(lookup, read)
    let outcome
    if (found.present) {
      outcome = found.payload === null || found.payload === undefined
        ? { type: 'missing', message: `no page or result was given for source "${read.source_id}"` }
        : { type: 'payload', payload: found.payload }
    } else if (typeof fetcher === 'function') {
      try {
        const payload = await fetcher(publicRead(read, state.sources.get(read.source_id)), recipe)
        outcome = payload === null || payload === undefined
          ? { type: 'missing', message: `nothing was returned for source "${read.source_id}"` }
          : { type: 'payload', payload }
      } catch (err) {
        outcome = { type: 'failed', message: `the reader for source "${read.source_id}" failed: ${shortText(err?.message ?? err) || 'unknown error'}` }
      }
    } else {
      outcome = { type: 'missing', message: `no page or result was given for source "${read.source_id}"` }
    }
    applyOutcome(state, recipe, read, outcome)
  }
  for (const read of state.overBudget) addNotRun(state, read, `over the search budget of ${recipe.limits.search_budget}`)
  const inputKind = lookup.kind === 'snapshot' ? 'snapshot' : (typeof fetcher === 'function' ? 'fetcher' : 'none')
  return finishResult(state, recipe, inputKind)
}

function loadForRun(root, idOrRecipe) {
  if (plain(idOrRecipe)) return validateRecipe(idOrRecipe, { label: recipeLabel(idOrRecipe) })
  if (typeof idOrRecipe === 'string') {
    const recipe = readRecipe(root, idOrRecipe)
    if (!recipe) fail(`watch recipe "${idOrRecipe}": no recipe with that id exists`)
    return recipe
  }
  fail('recipe run: give a saved recipe id or a complete recipe object')
}

/**
 * Dry run: returns what would be found and why, including the recipe version used, and writes nothing.
 * `idOrRecipe` is a saved recipe id in the person folder, or a complete recipe object.
 */
export async function dryRunRecipe(root, idOrRecipe, { input, fetcher } = {}) {
  const recipe = loadForRun(root, idOrRecipe)
  const result = await runRecipeData(recipe, { input, fetcher })
  return { ...result, dry_run: true, recorded: false }
}

/**
 * Runs a saved recipe (or a complete recipe object) and appends one record to campaign/watch/recipe-runs.jsonl,
 * unless dryRun is true. Run records hold candidates, read states and counts only: never page bodies or secrets.
 */
export async function runRecipe(root, idOrRecipe, { input, fetcher, dryRun = false, now = new Date(), by, model, labels } = {}) {
  const recipe = loadForRun(root, idOrRecipe)
  const result = await runRecipeData(recipe, { input, fetcher })
  if (dryRun) return { ...result, dry_run: true, recorded: false }
  const at = stamp(now)
  const entry = {
    schema: RECIPE_RUN_SCHEMA,
    at,
    recipe_id: result.recipe_id,
    recipe_version: result.recipe_version,
    title: result.recipe.title,
    by: cleanText(by) || null,
    model: cleanText(model) || null,
    // Plan 048: which strategy asked for this run. A general look belongs to none.
    labels: labels ?? [{ strategy: null, outside: 'system' }],
    input_kind: result.input_kind,
    stop_reason: result.stop_reason,
    counts: result.counts,
    candidates: result.candidates,
    reads: result.reads,
    missing: result.missing,
    empty: result.empty,
    failed: result.failed,
    not_run: result.not_run,
    dropped: result.dropped,
    duplicates: result.duplicates,
  }
  const file = recipesRunsFile(root)
  mkdirSync(dirname(file), { recursive: true })
  withLock(file, () => appendFileSync(file, JSON.stringify(entry) + '\n'))
  return { ...result, dry_run: false, recorded: true }
}

/** Reads the run log, oldest first, optionally for one recipe id. */
export function readRecipeRuns(root, { recipeId } = {}) {
  return readJsonLines(recipesRunsFile(root), RECIPE_RUNS_FILE, (entry, line) => {
    if (!plain(entry) || typeof entry.recipe_id !== 'string' || typeof entry.recipe_version !== 'number') fail(`watch recipe runs: line ${line} of ${RECIPE_RUNS_FILE} is not a run record`)
    return !recipeId || entry.recipe_id === recipeId
  })
}

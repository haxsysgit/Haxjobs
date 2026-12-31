// Plan 048: a strategy is an agreed way to a job, kept as data: why it should work, who it fits, its steps in its own
// words, what proves each one, and what would show it is working. It holds no code and no approval. A step that sends
// can only be started by the person; the real gate stays at the sending tool. The older library in strategies.mjs is
// left as it is until what it runs has an agreed replacement here.
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { paths } from './root.mjs'
import { withLock } from './lock.mjs'
import { LADDER, abilityOf, abilityForTool, recordEvents } from './ladder.mjs'
import { readRecipes, readRecipeRuns } from './watchrecipes.mjs'
import { urlKey } from './watchinbox.mjs'
import { readStrategies as readOldStrategies } from './strategies.mjs'
import { contractProblems, validateRequirements } from './requirements.mjs'

export const STRATEGY_RECORD_SCHEMA = 'hax.strategy/3'
export const LEGACY_STRATEGY_SCHEMA = 'hax.strategy/2'
export const STRATEGY_DIR = 'campaign/strategies'
export const RECORD_STATUS = Object.freeze(['draft', 'agreed', 'paused', 'ended'])
export const PROOF_BY = Object.freeze(['record', 'look', 'mail', 'file', 'person'])
export const REASONS = Object.freeze(['research', 'own-results', 'trial'])
export const ACTORS = Object.freeze(['hax', 'agent', 'person'])
const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']
const ID = /^[a-z0-9][a-z0-9-]{1,63}$/
const DATE = /^\d{4}-\d{2}-\d{2}$/

const fail = (message) => { throw new Error(`strategy: ${message}`) }
const stamp = (d) => new Date(d).toISOString().replace(/\.\d{3}Z$/, 'Z')
const plain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)

function known(value, keys, where) {
  if (!plain(value)) fail(`${where} must be an object`)
  for (const key of Object.keys(value)) if (!keys.includes(key)) fail(`${where} has an unknown field "${key}"`)
  return value
}
function text(value, where, max = 600) {
  if (typeof value !== 'string' || !value.trim()) fail(`${where} is needed`)
  if (value.trim().length > max) fail(`${where} must be ${max} letters or fewer`)
  return value.trim()
}
const slug = (value, where) => (ID.test(String(value ?? '')) ? value : fail(`${where} must be lower-case letters, numbers and hyphens`))
const list = (value, where) => {
  if (value === undefined || value === null) return []
  if (!Array.isArray(value) || value.length > 50) fail(`${where} must be a list of 50 or fewer`)
  return value
}
const texts = (value, where) => list(value, where).map((v, i) => text(v, `${where} ${i + 1}`, 300))
const unique = (items, what) => { if (new Set(items.map((x) => x.id)).size !== items.length) fail(`two ${what} share an id`) }

function proofOf(raw, where) {
  if (!plain(raw)) fail(`${where} needs a proof: what shows it happened`)
  known(raw, ['by', 'as', 'event', 'where', 'not'], `${where} proof`)
  if (!PROOF_BY.includes(raw.by)) fail(`${where} proof must be by one of ${PROOF_BY.join(', ')}`)
  const out = { by: raw.by, ...(raw.as ? { as: slug(raw.as, `${where} proof name`) } : {}) }
  if (raw.by !== 'record') return out
  if (!recordEvents().includes(raw.event)) fail(`${where} proof by record names a timeline line, one of ${recordEvents().join(', ')}`)
  for (const key of ['where', 'not']) if (raw[key] !== undefined && !plain(raw[key])) fail(`${where} proof ${key} must be an object`)
  return { ...out, event: raw.event, ...(raw.where ? { where: raw.where } : {}), ...(raw.not ? { not: raw.not } : {}) }
}

function startOf(raw, where, events, dependsOn) {
  known(raw, ['on', 'days', 'at', 'event', 'unless'], `${where} starts`)
  if (raw.on === 'person') return { on: 'person' }
  if (raw.on === 'review') return { on: 'review' }
  if (raw.on === 'agreed') return { on: 'agreed' }
  const declared = (id) => (events.has(id) ? id : fail(`${where} names the event "${id}", which the strategy does not declare`))
  if (raw.on === 'event') return { on: 'event', event: declared(raw.event) }
  if (raw.on === 'wait') {
    if (!Number.isInteger(raw.days) || raw.days < 1 || raw.days > 365) fail(`${where} waits a whole number of days from 1 to 365`)
    if (!dependsOn.length) fail(`${where} waits, so it must depend on a step`)
    return { on: 'wait', days: raw.days, ...(raw.unless ? { unless: declared(raw.unless) } : {}) }
  }
  if (raw.on === 'time') {
    const days = texts(raw.days, `${where} days`)
    if (!days.length || days.some((d) => !DAYS.includes(d))) fail(`${where} needs days such as ${DAYS.join(', ')}`)
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(String(raw.at))) fail(`${where} needs a time such as 08:00`)
    return { on: 'time', days, at: raw.at }
  }
  return fail(`${where} must say what starts it: agreed, time, wait, event, review or person`)
}

function stepOf(raw, where, events, recipes) {
  known(raw, ['id', 'label', 'actor', 'starts', 'ability', 'recipes', 'done', 'sends', 'depends_on', 'choices', 'requirements'], where)
  slug(raw.id, `${where} id`)
  if (!ACTORS.includes(raw.actor)) fail(`${where} actor must be ${ACTORS.join(', ')}`)
  const dependsOn = texts(raw.depends_on, `${where} depends_on`)
  const starts = startOf(raw.starts ?? {}, where, events, dependsOn)
  const ability = raw.ability ? slug(raw.ability, `${where} ability`) : null
  const reads = texts(raw.recipes, `${where} recipes`)
  for (const id of reads) if (!recipes.has(id)) fail(`there is no saved recipe "${id}"`)
  let done = null
  if (raw.done) {
    known(raw.done, ['says', 'proof'], `${where} done`)
    done = { says: text(raw.done.says, `${where} done words`, 120), proof: proofOf(raw.done.proof, `${where} done`) }
  }
  const sends = raw.sends === true || abilityOf(ability)?.sends === true
  if (sends && starts.on !== 'person') fail(`${where} sends something, so it can only be started by the person`)
  if (sends && raw.actor !== 'person' && done && done.proof.by !== 'record') fail(`${where} is sent by HaxJobs, so only the sending tool's own record can show it was sent`)
  // A step that asks the person to choose names the answers, so their press says which one and not only that they chose.
  const choices = texts(raw.choices, `${where} choices`)
  if (choices.length) {
    if (raw.actor !== 'person' || done?.proof.by !== 'person') fail(`${where} has choices, so it is the person's step and its done proof is by person`)
    if (choices.length < 2 || choices.length > 4 || choices.some((c) => c.length > 60) || new Set(choices).size !== choices.length) fail(`${where} needs two to four different choices, each a few words`)
  }
  const requirements = validateRequirements(raw.requirements, `${where} requirements`)
  return { id: raw.id, label: text(raw.label, `${where} label`), actor: raw.actor, starts, ability, recipes: reads, requirements, done, sends, depends_on: dependsOn, ...(choices.length ? { choices } : {}) }
}

const FIELDS = ['schema', 'id', 'version', 'status', 'title', 'goal', 'tracks', 'why', 'fit', 'builds_on', 'missing_abilities', 'events', 'parts', 'signs', 'judge', 'limits', 'review', 'requirements', 'agreement', 'notes', 'from_old', 'created_at', 'updated_at', 'by', 'model']

/** Check a whole strategy's shape and return it as saved. A draft may still have gaps: see gapsOf. */
export function validateStrategyRecord(root, input) {
  known(input, FIELDS, 'the strategy')
  if (input.schema !== undefined && ![STRATEGY_RECORD_SCHEMA, LEGACY_STRATEGY_SCHEMA].includes(input.schema)) fail('schema must be hax.strategy/3')
  slug(input.id, 'id')
  if (!RECORD_STATUS.includes(input.status)) fail(`status must be one of ${RECORD_STATUS.join(', ')}`)
  if (!Number.isInteger(input.version) || input.version < 1) fail('version must be a whole number from 1')

  const why = known(input.why ?? {}, ['kind', 'says', 'confidence', 'sources', 'seen'], 'why')
  if (!REASONS.includes(why.kind)) fail(`why kind must be one of ${REASONS.join(', ')}`)
  const sources = list(why.sources, 'why sources').map((e, i) => {
    known(e, ['title', 'publisher', 'url', 'date', 'claim', 'confidence'], `source ${i + 1}`)
    if (!/^https?:\/\//i.test(String(e.url ?? ''))) fail(`source ${i + 1} needs a web address`)
    if (!DATE.test(String(e.date ?? ''))) fail(`source ${i + 1} needs a date as YYYY-MM-DD`)
    return { title: text(e.title, `source ${i + 1} title`), publisher: e.publisher ? String(e.publisher) : null, url: e.url, date: e.date, claim: text(e.claim, `source ${i + 1} claim`) }
  })
  const fit = known(input.fit ?? {}, ['relies_on', 'missing', 'not_when'], 'fit')
  const events = list(input.events, 'events').map((e, i) => {
    known(e, ['id', 'label', 'proof'], `event ${i + 1}`)
    return { id: slug(e.id, `event ${i + 1} id`), label: text(e.label, `event ${i + 1} label`, 160), proof: proofOf(e.proof, `event ${e.id}`) }
  })
  unique(events, 'events')
  const eventIds = new Set(events.map((e) => e.id))
  const recipes = new Set(readRecipes(root).map((r) => r.id))
  const parts = list(input.parts, 'parts').map((p, i) => {
    known(p, ['name', 'steps'], `part ${i + 1}`)
    return { name: text(p.name, `part ${i + 1} name`, 120), steps: list(p.steps, `part ${i + 1} steps`).map((s, j) => stepOf(s, `step ${s?.id ?? `${i + 1}.${j + 1}`}`, eventIds, recipes)) }
  })
  const requirements = validateRequirements(input.requirements, 'requirements')
  const steps = parts.flatMap((p) => p.steps)
  if (!steps.length) fail('at least one step is needed')
  unique(steps, 'steps')
  const ids = new Set(steps.map((s) => s.id))
  for (const s of steps) for (const d of s.depends_on) if (!ids.has(d)) fail(`step ${s.id} depends on an unknown step "${d}"`)

  const signs = list(input.signs, 'signs').map((s, i) => {
    known(s, ['id', 'label', 'rung', 'proof', 'expect'], `sign ${i + 1}`)
    if (s.rung !== undefined && s.rung !== null && !LADDER.includes(s.rung)) fail(`sign ${s.id} rung must be one of ${LADDER.join(', ')}, or left empty`)
    let expect = null
    if (s.expect) {
      known(s.expect, ['min', 'max', 'per'], `sign ${s.id} expect`)
      const { min, max, per } = s.expect
      if (!Number.isInteger(min) || !Number.isInteger(max) || min < 0 || max < min) fail(`sign ${s.id} expects a min and a max, with max not below min`)
      if (!['week', 'month'].includes(per)) fail(`sign ${s.id} expects per week or per month`)
      expect = { min, max, per }
    }
    return { id: slug(s.id, `sign ${i + 1} id`), label: text(s.label, `sign ${i + 1} label`, 160), rung: s.rung ?? null, proof: proofOf(s.proof, `sign ${s.id}`), expect }
  })
  unique(signs, 'signs')

  const buildsOn = texts(input.builds_on, 'builds_on')
  const seenOn = new Set()
  const walk = (id) => {
    if (id === input.id) fail('a strategy cannot build on itself')
    if (seenOn.has(id)) return
    seenOn.add(id)
    const other = readStrategy(root, id) ?? fail(`there is no strategy "${id}" to build on`)
    other.builds_on.forEach(walk)
  }
  buildsOn.forEach(walk)

  const judge = known(input.judge ?? {}, ['questions', 'gates'], 'judge')
  const limits = known(input.limits ?? {}, ['hours_per_week', 'tokens_per_week', 'runs_for_days'], 'limits')
  for (const [key, value] of Object.entries(limits)) if (value !== null && (!Number.isFinite(value) || value < 0)) fail(`limits ${key} must be a number from 0 up`)
  const review = known(input.review ?? {}, ['on', 'change_if', 'stop_if', 'checks'], 'review')
  if (review.on && !DATE.test(review.on)) fail('the review date must be YYYY-MM-DD')
  // Plan 048 slice 9: the rules the app can read for itself, in the strategy's own signs and steps.
  const countable = new Set([...signs.map((s) => s.id), ...steps.filter((s) => s.done).map((s) => s.id)])
  const counted = (id) => (countable.has(id) ? id : fail(`a review check counts "${id}", which is neither a sign nor a step with proof`))
  const whole = (n, what) => (Number.isInteger(n) && n >= 1 && n <= 1000 ? n : fail(`a review check ${what} is a whole number from 1`))
  const checks = list(review.checks, 'review checks').map((c) => {
    known(c, ['then', 'says', 'of', 'under', 'after'], 'a review check')
    if (!['change', 'stop'].includes(c.then)) fail('a review check says then change or stop')
    const after = known(c.after ?? {}, ['of', 'count', 'days'], 'a review check after')
    return { then: c.then, says: text(c.says, 'a review check words', 200), of: counted(c.of), under: whole(c.under, 'under'), after: after.days ? { days: whole(after.days, 'days') } : { of: counted(after.of), count: whole(after.count, 'count') } }
  })
  let from = null
  if (input.from_old) {
    known(input.from_old, ['id', 'version'], 'from_old')
    from = { id: String(input.from_old.id), version: Number(input.from_old.version) }
  }
  return {
    schema: STRATEGY_RECORD_SCHEMA, id: input.id, version: input.version, status: input.status,
    title: text(input.title, 'title', 160), goal: text(input.goal, 'goal', 300), tracks: texts(input.tracks, 'tracks'),
    why: { kind: why.kind, says: text(why.says, 'why', 1200), confidence: ['low', 'medium', 'high'].includes(why.confidence) ? why.confidence : 'low', sources, seen: texts(why.seen, 'why seen') },
    fit: { relies_on: texts(fit.relies_on, 'fit relies_on'), missing: texts(fit.missing, 'fit missing'), not_when: texts(fit.not_when, 'fit not_when') },
    builds_on: buildsOn,
    missing_abilities: list(input.missing_abilities, 'missing_abilities').map((m) => { known(m, ['id', 'why'], 'a missing ability'); return { id: slug(m.id, 'missing ability id'), why: text(m.why, 'why it is missing', 300) } }),
    events, parts, signs, requirements,
    judge: { questions: texts(judge.questions, 'judge questions'), gates: texts(judge.gates, 'judge gates') },
    limits, review: { on: review.on ?? null, change_if: texts(review.change_if, 'review change_if'), stop_if: texts(review.stop_if, 'review stop_if'), ...(checks.length ? { checks } : {}) },
    agreement: input.agreement ?? null, notes: texts(input.notes, 'notes'), from_old: from,
    created_at: input.created_at, updated_at: input.updated_at, by: text(input.by, 'by', 80), model: text(input.model, 'model', 80),
  }
}

export const stepsOf = (strategy) => strategy.parts.flatMap((p) => p.steps)

/** What still stops a strategy being agreed, against the five tests of what counts as one. Empty means ready. */
export function gapsOf(root, strategy, { joins = true } = {}) {
  const gaps = []
  if (strategy.why.kind === 'research' && !strategy.why.sources.length) gaps.push('its reason: research needs at least one dated source')
  if (strategy.why.kind === 'own-results' && !strategy.why.seen.length) gaps.push('its reason: say what has already worked for this person')
  if (!strategy.fit.relies_on.length) gaps.push('that it fits this person: name what it relies on in their record')
  const missing = new Set(strategy.missing_abilities.map((m) => m.id))
  const steps = stepsOf(strategy)
  const byId = new Map(steps.map((s) => [s.id, s]))
  for (const step of steps) {
    if (step.ability && !abilityOf(step.ability) && !missing.has(step.ability)) gaps.push(`that it can be done: HaxJobs has no ability "${step.ability}"; list it as missing`)
    if (step.ability && abilityOf(step.ability)) {
      const problems = contractProblems(abilityOf(step.ability))
      if (problems.length) gaps.push(`that it can be done: the ability "${step.ability}" has no complete contract (${problems.join('; ')})`)
    }
    if (step.ability === 'watch-boards' && step.starts.on === 'time' && !step.recipes.length) gaps.push(`that it can be done: "${step.label}" does not say which boards to read; save them (boards_save) and name them in the step's recipes`)
    if (!step.ability && step.actor !== 'person') gaps.push(`that it can be done: the step "${step.label}" names no ability`)
  }
  if (joins) {
    const readsBoards = steps.some((s) => s.starts.on === 'time' && s.recipes.length > 0)
    for (const event of strategy.events) {
      if (event.proof.by === 'look' && !readsBoards) gaps.push(`that it can be done: "${event.label}" can only be recorded by a saved board look, and this plan reads no saved boards; add a step that reads saved boards, or show it with a saved file`)
    }
    for (const step of steps) {
      if (step.actor !== 'person' && step.done?.proof.by === 'person') gaps.push(`that it can be done: "${step.label}" is Hax's or an agent's to do, so the person cannot be what shows it is done; show it with a saved file, a mail or a record, or give the step to the person`)
      for (const id of step.depends_on) {
        const dep = byId.get(id)
        if (dep && !dep.done) gaps.push(`that it can be done: "${step.label}" waits for "${dep.label}", which has no way to be marked done; give "${dep.label}" words and proof that show it is finished, or take it out of what "${step.label}" waits for`)
      }
    }
  }
  if (!strategy.signs.some((s) => s.rung)) gaps.push('how we could tell: add a sign that is a step on the way to a job')
  if (!strategy.review.on) gaps.push('how we could tell: set a review date')
  for (const id of strategy.builds_on) if (readStrategy(root, id)?.status !== 'agreed') gaps.push(`what it builds on: "${id}" is not agreed`)
  return gaps
}

const dirOf = (root) => join(paths(root).root, ...STRATEGY_DIR.split('/'))
const fileOf = (root, id) => join(dirOf(root), `${slug(id, 'id')}.json`)
const proposedFileOf = (root, id) => join(dirOf(root), 'proposed', `${slug(id, 'id')}.json`)
const changesFile = (root) => join(dirOf(root), 'changes.jsonl')

/**
 * A saved strategy before requirements were recorded still reads whole. The schema and empty requirement lists are
 * added in memory; no requirement is marked present. Old reviews keep their meaning because substance() ignores both
 * the schema label and empty requirement lists.
 */
export function upgradeStrategyRecord(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return raw
  if (raw.schema !== STRATEGY_RECORD_SCHEMA && raw.schema !== LEGACY_STRATEGY_SCHEMA && raw.schema !== undefined) return raw
  const missingTop = !Array.isArray(raw.requirements)
  const missingSteps = Array.isArray(raw.parts) && raw.parts.some((part) => Array.isArray(part.steps) && part.steps.some((step) => !Array.isArray(step.requirements)))
  if (raw.schema === STRATEGY_RECORD_SCHEMA && !missingTop && !missingSteps) return raw
  return {
    ...raw,
    schema: STRATEGY_RECORD_SCHEMA,
    requirements: missingTop ? [] : raw.requirements,
    ...(Array.isArray(raw.parts) && missingSteps
      ? { parts: raw.parts.map((part) => ({ ...part, steps: Array.isArray(part.steps) ? part.steps.map((step) => (Array.isArray(step.requirements) ? step : { ...step, requirements: [] })) : part.steps })) }
      : {}),
  }
}

export function readStrategy(root, id) {
  const file = fileOf(root, id)
  return existsSync(file) ? upgradeStrategyRecord(JSON.parse(readFileSync(file, 'utf8'))) : null
}
/** A change to a running strategy that is waiting for the person's Agree. The running record is left as it is. */
export function readProposed(root, id) {
  const file = proposedFileOf(root, id)
  return existsSync(file) ? upgradeStrategyRecord(JSON.parse(readFileSync(file, 'utf8'))) : null
}
function saveProposed(root, record) {
  const file = proposedFileOf(root, record.id)
  mkdirSync(dirname(file), { recursive: true })
  const temp = `${file}.${process.pid}.tmp`
  writeFileSync(temp, JSON.stringify(record, null, 2) + '\n')
  renameSync(temp, file)
}
/** Take away a waiting change: the person kept the plan as it is. */
export function dropProposed(root, id) {
  const file = proposedFileOf(root, id)
  if (!existsSync(file)) return null
  const record = JSON.parse(readFileSync(file, 'utf8'))
  unlinkSync(file)
  return record
}
export function readStrategyRecords(root) {
  let names = []
  try { names = readdirSync(dirOf(root)) } catch { return [] }
  return names.filter((n) => n.endsWith('.json')).sort().map((n) => readStrategy(root, n.slice(0, -5)))
}
export const agreedStrategies = (root) => readStrategyRecords(root).filter((s) => s.status === 'agreed')
export function readChanges(root) {
  if (!existsSync(changesFile(root))) return []
  return readFileSync(changesFile(root), 'utf8').split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l))
}
/** A strategy as it was at one version: a job started under it keeps following it. */
export function readStrategyVersion(root, id, version) {
  const current = readStrategy(root, id)
  if (current?.version === version) return current
  const proposed = readProposed(root, id)
  if (proposed?.version === version) return proposed
  const before = readChanges(root).filter((c) => c.strategy_id === id && c.before?.version === version).at(-1)?.before
  return before ? upgradeStrategyRecord(before) : null
}
/** When a strategy was last switched on. Nothing that happened before then starts a step. */
export function activeSince(root, id) {
  let since = null
  for (const c of readChanges(root).filter((x) => x.strategy_id === id).reverse()) {
    since = c.at
    if (c.before?.status !== 'agreed') break
  }
  return since
}

/** Every strategy whose own look found this address, first find first. The run says who asked for it. */
export const findsOf = (root, url) => (url ? findsByUrl(root).get(urlKey(url)) ?? [] : [])

/** The same for every address at once, so a long list of jobs reads the runs once. */
export function findsByUrl(root) {
  const out = new Map()
  for (const run of readRecipeRuns(root)) {
    const asked = (run.labels ?? []).filter((l) => l.strategy)
    if (!asked.length) continue
    for (const key of new Set((run.candidates ?? []).filter((c) => c.url).map((c) => urlKey(c.url)))) {
      const finds = out.get(key) ?? []
      for (const label of asked) if (!finds.some((f) => f.strategy === label.strategy)) finds.push({ strategy: label.strategy, step: label.step, recipe: run.recipe_id, at: run.at })
      out.set(key, finds)
    }
  }
  return out
}

/** Whether a strategy is for this line of work. It may name the line by its id or by its words. */
export const isFor = (strategy, track) => {
  const names = [track?.id, track?.name].filter(Boolean).map((t) => String(t).toLowerCase())
  return (strategy.tracks ?? []).some((t) => names.includes(t.toLowerCase()))
}
/** The agreed strategies for a line of work. While there is one, the older kind no longer runs that line. */
export const agreedFor = (root, track) => (track ? agreedStrategies(root).filter((s) => isFor(s, track)) : [])

/**
 * The agreed strategies a job comes under: the one asked for, else every one whose look found it, else the one moved
 * from the old strategy it was routed by. The first leads its next step. Strategies may read the same boards: when one of
 * them is for this job's line of work, the job is its, whichever look came first, so the other is not left idle. `joins`
 * is for a new job no look found (a lead, a link they sent): it follows the strategy for its line all the same.
 */
export function strategiesFor(root, { url = null, id = null, oldId = null, track = null, joins = false } = {}) {
  const agreed = agreedStrategies(root)
  const pin = (s) => ({ id: s.id, version: s.version })
  if (id) return [pin(agreed.find((s) => s.id === id) ?? fail(`there is no agreed strategy "${id}"`))]
  const finds = findsOf(root, url)
  const found = finds.map((f) => agreed.find((s) => s.id === f.strategy)).filter(Boolean)
  const theirs = found.length ? agreed.filter((s) => isFor(s, track) && (found.includes(s) || stepsOf(s).some((x) => (x.recipes ?? []).some((r) => finds.some((f) => f.recipe === r))))) : []
  if (theirs.length) return theirs.map(pin)
  if (found.length) return found.map(pin)
  const moved = oldId && agreed.find((s) => s.from_old?.id === oldId)
  if (moved) return [pin(moved)]
  return joins ? agreed.filter((s) => isFor(s, track)).map(pin) : []
}

function save(root, record) {
  const file = fileOf(root, record.id)
  mkdirSync(dirname(file), { recursive: true })
  const temp = `${file}.${process.pid}.tmp`
  writeFileSync(temp, JSON.stringify(record, null, 2) + '\n')
  renameSync(temp, file)
}
const logChange = (root, entry) => appendFileSync(changesFile(root), JSON.stringify({ id: `change-${readChanges(root).length + 1}`, ...entry }) + '\n')
/** Every write holds one lock, so the record and its log line stay together. */
function locked(root, fn) {
  mkdirSync(dirOf(root), { recursive: true })
  return withLock(changesFile(root), fn)
}

export function addStrategy(root, draft, { now = new Date(), by = 'hax', model = null, summary = null, dryRun = false } = {}) {
  const at = stamp(now)
  const record = validateStrategyRecord(root, { ...draft, status: 'draft', agreement: null, schema: STRATEGY_RECORD_SCHEMA, version: 1, created_at: at, updated_at: at, by, model })
  if (readStrategy(root, record.id)) fail(`"${record.id}" already exists; update it instead`)
  if (dryRun) return record
  return locked(root, () => {
    if (readStrategy(root, record.id)) fail(`"${record.id}" already exists; update it instead`)
    save(root, record)
    logChange(root, { at, strategy_id: record.id, version: 1, action: 'add', by, model, summary: summary ?? `Added strategy "${record.title}".`, before: null })
    return record
  })
}

/** One new version of a strategy. Called only inside the lock. */
function write(root, current, changes, { now, by, model, summary, action, dryRun }) {
  const at = stamp(now)
  // A person's own press has no model behind it: the record keeps the last model that wrote it, the log says none.
  const next = validateStrategyRecord(root, { ...current, ...changes, version: current.version + 1, updated_at: at, by, model: model ?? (by === 'person' ? current.model : null) })
  if (dryRun) return next
  save(root, next)
  logChange(root, { at, strategy_id: current.id, version: next.version, action, by, model, summary, before: current })
  return next
}
const mustRead = (root, id) => readStrategy(root, id) ?? fail(`there is no strategy "${id}"`)

export function updateStrategy(root, id, changes, { now = new Date(), by = 'hax', model = null, words = null, summary = null, dryRun = false } = {}) {
  if (!plain(changes)) fail('give the fields to change')
  for (const key of ['schema', 'id', 'version', 'status', 'agreement', 'created_at', 'updated_at', 'from_old']) if (changes[key] !== undefined) fail(`"${key}" cannot be changed this way`)
  return locked(root, () => {
    const current = mustRead(root, id)
    const agreed = current.status === 'agreed'
    // A change to a running plan waits beside it for the person's own Agree. Hax's words are not that yes.
    if (agreed && by !== 'person') {
      const waiting = readProposed(root, id)
      const at = stamp(now)
      const proposed = validateStrategyRecord(root, {
        ...current, ...changes, status: 'draft', agreement: null,
        version: Math.max(current.version, waiting?.version ?? 0) + 1,
        updated_at: at, by, model: model ?? current.model,
      })
      if (!dryRun) saveProposed(root, proposed)
      return proposed
    }
    // New words for a plan they paused or put aside are a new suggestion: the yes was to the old ones.
    if (by !== 'person' && ['paused', 'ended'].includes(current.status)) return write(root, current, { ...changes, status: 'draft', agreement: null }, { now, by, model, dryRun, action: 'update', summary: summary ?? `Suggested "${changes.title ?? current.title}" again in new words.` })
    if (agreed && !words?.trim()) fail(`"${id}" is agreed: give the person's words agreeing this change`)
    if (agreed && !dryRun) dropProposed(root, id)
    const agreement = agreed ? { words: words.trim(), at: stamp(now), by } : current.agreement
    return write(root, current, { ...changes, agreement }, { now, by, model, dryRun, action: 'update', summary: summary ?? `Updated strategy "${changes.title ?? current.title}".` })
  })
}

/** The person agreed a waiting change. The new version takes the place of the old plan, from today, and nothing else changes. */
export function agreeChange(root, id, { now = new Date(), by = 'person', model = null, words = null, dryRun = false } = {}) {
  return locked(root, () => {
    const waiting = readProposed(root, id) ?? fail(`"${id}" has no change waiting`)
    const current = mustRead(root, id)
    const gaps = gapsOf(root, waiting)
    if (gaps.length) fail(`"${id}" cannot take this change yet. Still needed: ${gaps.join('; ')}`)
    const at = stamp(now)
    const next = validateStrategyRecord(root, {
      ...waiting, status: 'agreed', version: waiting.version,
      agreement: { words: words?.trim() || 'Pressed "Agree" on the change.', at, by },
      updated_at: at, by, model: model ?? (by === 'person' ? current.model : null),
    })
    if (dryRun) return next
    save(root, next)
    logChange(root, { at, strategy_id: id, version: next.version, action: 'agree', by, model, summary: `Agreed the change to "${next.title}".`, before: current })
    dropProposed(root, id)
    return next
  })
}

/** The person agrees. Needs their words, and no gap left against what counts as a strategy. It approves no sending. */
export function agreeStrategy(root, id, { now = new Date(), by = 'hax', model = null, words = null, dryRun = false } = {}) {
  if (!words?.trim()) fail('agreeing needs the person\'s own words')
  return locked(root, () => {
    const current = mustRead(root, id)
    // A plan already agreed before these join checks keeps working; new drafts must join up.
    const gaps = gapsOf(root, current, { joins: current.status === 'draft' })
    if (gaps.length) fail(`"${id}" cannot be agreed yet. Still needed: ${gaps.join('; ')}`)
    return write(root, current, { status: 'agreed', agreement: { words: words.trim(), at: stamp(now), by } }, { now, by, model, dryRun, action: 'agree', summary: `Agreed strategy "${current.title}".` })
  })
}

/** Pause or end a strategy. Those built on it are paused too, never left half running. */
function stop(root, id, status, { now = new Date(), by = 'hax', model = null, why = null, words = null, dryRun = false } = {}) {
  return locked(root, () => {
    const current = mustRead(root, id)
    if (status === 'ended' && by !== 'person' && current.agreement && !words?.trim()) fail(`the person agreed "${id}", so ending it needs their own words. Pause it if it must stop now`)
    const strategy = write(root, current, { status }, { now, by, model, dryRun, action: status === 'ended' ? 'end' : 'pause', summary: `${status === 'ended' ? 'Ended' : 'Paused'} "${current.title}"${why ? `: ${why}` : '.'}` })
    if (!dryRun) dropProposed(root, id)
    const also = []
    const queue = [id]
    while (queue.length) {
      const base = queue.shift()
      for (const other of agreedStrategies(root)) {
        if (!other.builds_on.includes(base) || other.id === id || also.includes(other.id)) continue
        also.push(other.id); queue.push(other.id)
        write(root, other, { status: 'paused' }, { now, by, model, dryRun, action: 'pause', summary: `Paused "${other.title}" because "${base}" is ${base === id ? status : 'paused'}.` })
      }
    }
    return { strategy, also_paused: also }
  })
}
/** Whether the last thing to stop this was the person's own press. What they stopped, only they start again. */
export const stoppedByThem = (root, { id, status }) => ['paused', 'ended'].includes(status) && readChanges(root).filter((c) => c.strategy_id === id && ['pause', 'end', 'undo'].includes(c.action)).at(-1)?.by === 'person'
export const pauseStrategy = (root, id, options) => stop(root, id, 'paused', options)
export const endStrategy = (root, id, options) => stop(root, id, 'ended', options)

/** Put back what the latest change to a strategy replaced. An undo is itself logged and cannot be undone. */
export function undoChange(root, changeId, { now = new Date(), by = 'hax', model = null, dryRun = false } = {}) {
  return locked(root, () => {
    const changes = readChanges(root)
    const target = changes.find((c) => c.id === changeId) ?? fail(`there is no change "${changeId}"`)
    if (target.action === 'undo') fail('an undo cannot be undone')
    if (by !== 'person' && target.by === 'person') fail('the person did that themself, so only they can take it back')
    if (changes.filter((c) => c.strategy_id === target.strategy_id).at(-1).id !== changeId) fail('it has changed since then; undo the latest change first')
    const current = mustRead(root, target.strategy_id)
    if (dryRun) return target.before
    const at = stamp(now)
    let restored = null
    if (target.before) {
      restored = { ...target.before, version: current.version + 1, updated_at: at, by, model: model ?? target.before.model }
      save(root, restored)
    } else unlinkSync(fileOf(root, target.strategy_id))
    dropProposed(root, target.strategy_id)
    logChange(root, { at, strategy_id: target.strategy_id, version: restored?.version ?? current.version, action: 'undo', undo_of: changeId, by, model, summary: `Undid ${changeId}.`, before: current })
    return restored
  })
}

/** An old strategy as a draft. Nothing is guessed: every step waits for the person and no step is marked done. */
function fromOld(s) {
  const steps = s.steps.map((step) => {
    const ability = abilityForTool(step.tool)
    const sends = abilityOf(ability)?.sends === true || Boolean(step.approval) || /follow[ -]?up/i.test(step.label)
    return { id: ID.test(step.id) ? step.id : `step-${step.id}`, label: step.label, actor: step.actor === 'owner' ? 'person' : step.actor, ability, sends, starts: { on: 'person' }, depends_on: step.depends_on ?? [] }
  })
  return {
    id: s.id, title: s.title, goal: s.title, tracks: [s.track],
    why: { kind: 'research', says: s.thesis, confidence: 'low', sources: s.evidence.map((e) => ({ title: e.title, publisher: e.publisher ?? null, url: e.url, date: DATE.test(e.date ?? '') ? e.date : s.reviewed_at, claim: e.claim })) },
    parts: [{ name: 'Steps', steps }],
    judge: { questions: [], gates: s.eligibility ?? [] },
    review: { on: DATE.test(s.review_by ?? '') ? s.review_by : null },
    notes: (s.channels ?? []).map((c) => c.label.slice(0, 300)),
    from_old: { id: s.id, version: s.version },
  }
}

/** Make a draft from each old strategy that has none. The old record is left as it is. */
export function moveOld(root, { now = new Date(), by = 'hax', model = null, dryRun = false } = {}) {
  const moved = [], skipped = [], refused = []
  for (const s of readOldStrategies(root).strategies) {
    if (s.status === 'retired' || readStrategy(root, s.id)) { skipped.push(s.id); continue }
    try { moved.push(addStrategy(root, fromOld(s), { now, by, model, dryRun, summary: `Made from the old strategy "${s.title}".` })) } catch (error) { refused.push({ id: s.id, why: error.message }) }
  }
  return { dry_run: dryRun, moved, skipped, refused }
}

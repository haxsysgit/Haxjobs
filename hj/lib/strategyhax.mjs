// Plan 048 slice 6: what Hax may do with a strategy, and the checks it cannot talk its way past. A source counts only if
// the page was fetched and holds the words quoted from it; what a strategy relies on must be in the person's record; and
// a fresh reader must pass the exact version before Hax may record the person's yes. None of this approves sending.
import { searchFindings } from './searchfindings.mjs'
import { GAP_RULE, openGaps, unaskedGaps } from './gaps.mjs'
import { createHash } from 'node:crypto'
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { paths } from './root.mjs'
import { withLock } from './lock.mjs'
import { loadModel } from './model.mjs'
import { resolve } from '../model/lib/objects.mjs'
import { loadProfiles } from './profile.mjs'
import { fetchPage } from './watchfetch.mjs'
import { abilities, LADDER, LADDER_LABELS } from './ladder.mjs'
import { resolveStrategyRequirements } from './requirements.mjs'
import { attachProofToActiveRun } from './strategyrun.mjs'
import { addStrategy, agreeStrategy, gapsOf, isFor, readChanges, readProposed, readStrategy, readStrategyRecords, readStrategyVersion, updateStrategy, stepsOf, stoppedByThem } from './strategy.mjs'
import { readStrategies as readOldStrategies } from './strategies.mjs'
import { readTracks } from './tracks.mjs'
import { waitingImprovements } from './modelimprove.mjs'
import { strategyResults } from './strategyrecord.mjs'
import { readProofs, recordProof, toRecord } from './strategyproof.mjs'
import { waitingSteps } from './strategyclock.mjs'
import { lookBack, readLookBacks } from './strategyreview.mjs'

const SOURCES = 'campaign/strategies/sources.jsonl'
const REVIEWS = 'campaign/strategies/reviews.jsonl'
/** The parts of a record a strategy may rest on. Names and contact details are never among them. */
const FACT_TYPES = ['experience', 'education', 'project', 'skill', 'achievement', 'capability', 'gap', 'preference', 'track', 'view']
const EVIDENCE_TYPES = ['experience', 'education', 'project', 'skill', 'achievement']
/** What about the person themself can rule a route out. The rest of `person/` is names and contact details. */
const FACT_PATHS = ['person/right-to-work', 'person/availability']
const fail = (message) => { throw new Error(`strategy: ${message}`) }
const stamp = (d) => new Date(d).toISOString().replace(/\.\d{3}Z$/, 'Z')
const fileOf = (root, name) => join(paths(root).root, ...name.split('/'))
const lines = (root, name) => (existsSync(fileOf(root, name)) ? readFileSync(fileOf(root, name), 'utf8').split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l)) : [])
function append(root, name, entry) {
  const file = fileOf(root, name)
  mkdirSync(dirname(file), { recursive: true })
  withLock(file, () => appendFileSync(file, JSON.stringify(entry) + '\n'))
  return entry
}

const ENTITIES = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&#x27;': "'", '&nbsp;': ' ', '&rsquo;': "'", '&lsquo;': "'", '&ldquo;': '"', '&rdquo;': '"', '&ndash;': '-', '&mdash;': '-' }
/** A page's words only, so a quote is matched against what a reader would see. */
export function pageWords(text) {
  return String(text)
    .replace(/<(script|style|noscript)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ')
    .replace(/&[#a-z0-9]+;/gi, (e) => ENTITIES[e.toLowerCase()] ?? ' ')
    .replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2013\u2014]/g, '-')
    .replace(/\s+/g, ' ').replace(/ ([.,;:!?])/g, '$1').trim().toLowerCase()
}

/** Read a page and keep it as a source only if it holds the words quoted from it. */
export async function saveSource(root, { url, quote, claim, title, date, publisher = null } = {}, { now = new Date(), by = 'hax', model = null, fetchText = null, dryRun = false } = {}) {
  if (!/^https?:\/\//i.test(String(url ?? ''))) fail('a source needs a web address')
  if (pageWords(quote ?? '').split(' ').length < 5) fail('give a quote of at least five words, copied from the page')
  for (const [key, value] of Object.entries({ claim, title })) if (!String(value ?? '').trim()) fail(`a source needs its ${key}`)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date ?? ''))) fail('a source needs a date as YYYY-MM-DD: the page\'s own, or today if it gives none')
  let page
  try { page = await (fetchText ?? ((address) => fetchPage(address)))(url) } catch (error) { fail(`${url} could not be read (${String(error?.message ?? error).slice(0, 120)}); use another source`) }
  if (!pageWords(page).includes(pageWords(quote))) fail(`those words are not on that page; copy them exactly from ${url}`)
  const entry = { at: stamp(now), url, quote: String(quote).trim(), claim: String(claim).trim(), title: String(title).trim(), date, publisher, by, model }
  return dryRun ? entry : append(root, SOURCES, entry)
}

export function factsOf(root) {
  const model = loadModel(root)
  const gaps = new Map(openGaps(root).map((g) => [g.path, g.said_by_them]))
  return Object.entries(model?.objects ?? {}).filter(([id]) => FACT_TYPES.includes(id.split('/')[0]) || FACT_PATHS.includes(id)).map(([path, object]) => ({ path, values: object.values ?? object, ...(gaps.has(path) ? { said_by_them: gaps.get(path) } : {}) }))
}

/** What is still to ask before any route can be chosen: what they have done, what they want, where, and whether they may. */
export function askFirst(root) {
  const paths = factsOf(root).map((f) => f.path)
  const has = (test) => paths.some(test)
  let profiles = 0
  try { profiles = loadProfiles(root).profiles.length } catch { profiles = 0 }
  return [
    ...(has((p) => EVIDENCE_TYPES.includes(p.split('/')[0])) ? [] : ['what they have done or learnt']),
    ...(profiles || has((p) => p.startsWith('track/')) ? [] : ['what work they want']),
    ...(has((p) => p === 'preference/location') ? [] : ['where they can work and how far they will travel']),
    ...(has((p) => p === 'person/right-to-work') ? [] : ['their right to work']),
  ]
}

const withoutEmptyRequirements = (item) => {
  if (!item || !Array.isArray(item.requirements) || item.requirements.length) return item
  const { requirements, ...rest } = item
  return rest
}
/** What a reader judged: everything but whether it is switched on, who wrote it last, the schema label, empty requirement lists and the days and times in it. */
function substance({ schema, version, status, agreement, created_at, updated_at, by, model, requirements, review, parts, ...rest }) {
  const steps = parts.map((p) => ({ ...p, steps: p.steps.map((x) => {
    const clean = withoutEmptyRequirements(x)
    return clean.starts.on === 'time' ? { ...clean, starts: { on: 'time' } } : clean
  }) }))
  return JSON.stringify({ ...rest, ...(requirements?.length ? { requirements } : {}), review: { ...review, on: null }, parts: steps })
}
const substanceSha = (text) => createHash('sha256').update(text).digest('hex')
/** The latest reading that still holds: a pause, an undo or a new time changes nothing a reader judged. */
export function reviewOf(root, strategy) {
  const now = substance(strategy)
  const sha = substanceSha(now)
  return lines(root, REVIEWS).filter((r) => {
    if (r.id !== strategy.id) return false
    // A newer reading carries the print of the words it read, so a replaced change cannot inherit an older pass.
    if (r.sha) return r.sha === sha
    const read = readStrategyVersion(root, r.id, r.version)
    return read !== null && substance(read) === now
  }).at(-1) ?? null
}

/** Everything still missing before a yes, apart from the fresh reader: the record's own gaps and the evidence behind it. */
export function checksOf(root, strategy) {
  const missing = gapsOf(root, strategy, { joins: strategy.status === 'draft' })
  const read = new Set(lines(root, SOURCES).map((s) => s.url))
  for (const s of strategy.why.sources) if (!read.has(s.url)) missing.push(`its reason: ${s.url} has not been read and saved (strategy_source)`)
  const model = loadModel(root)
  for (const relies of strategy.fit.relies_on) {
    const path = relies.split(':')[0].trim()
    if (!/^[a-z-]+\/[a-z0-9-]+$/.test(path) || !resolve(model, path).ok) missing.push(`that it fits this person: "${relies}" must start with a model path that exists, such as project/name: what it gives`)
  }
  if (strategy.status === 'draft') for (const g of unaskedGaps(root, strategy)) missing.push(`their word on "${g.what}" (${g.path}): an agent worked that out and nobody has asked them. Ask what they have done with it (model_improve, about "${g.path}.what"), then write the plan from the answer`)
  return missing
}
/** A strategy rests on the record, so what Hax wants to improve in it is settled with the person first. */
function askedFirst(root) {
  const n = waitingImprovements(root)
  return n ? [`${n} improvement${n === 1 ? '' : 's'} to their record not yet settled with the person (model_diagnose shows them; ask, then model_improve_answer)`] : []
}
const stillNeeded = (root, strategy) => [...checksOf(root, strategy), ...askedFirst(root), ...(reviewOf(root, strategy)?.verdict === 'pass' ? [] : ['a fresh reader has not passed this version (strategy_review)'])]

/** How to put a strategy in front of the person. In the app it is a card with its own Agree button. */
export function showHow(id, missing, change = false) {
  if (missing.length) return change ? 'Not ready for their yes: settle what is still needed first, then show them the change.' : 'Not ready for their yes: settle what is still needed first, then show it to them.'
  const block = `\`\`\`strategy\n${id}\n\`\`\``
  if (process.env.HAX_IN_APP === '1') {
    return change
      ? `A change to their plan is waiting for their Agree. Say in a sentence or two what would change and why, then this block exactly, then stop:\n\n${block}`
      : `It is ready for the person. Say in a sentence or two why it suits them, then this block exactly, then stop:\n\n${block}`
  }
  return change
    ? 'The change is ready for the person. Tell them what would change and why, on one screen, and wait for their own Agree. The plan as it is carries on until they do.'
    : 'It is ready for the person. Tell them what it is and why, on one screen, then stop and wait for their yes.'
}

/** Add a draft, or update the one with this id. A thin record gets questions first, not a strategy. */
export function saveStrategy(root, draft, { now = new Date(), by = 'hax', model = null, words: yes = null, dryRun = false } = {}) {
  if (!draft || typeof draft !== 'object') fail('give the strategy')
  const ask = askFirst(root)
  if (ask.length) fail(`ask the person first, and improve their record with them (model_diagnose), then write the strategy. Still to ask: ${ask.join('; ')}`)
  const options = { now, by, model, dryRun }
  const current = draft.id ? readStrategy(root, draft.id) : null
  const change = current?.status === 'agreed'
  let strategy
  if (!current) strategy = addStrategy(root, draft, options)
  else {
    const { id, status, version, schema, agreement, created_at, updated_at, from_old, by: _by, model: _model, ...changes } = draft
    strategy = updateStrategy(root, id, changes, { ...options, words: yes })
  }
  const missing = stillNeeded(root, strategy)
  return { strategy, still_needed: missing, holds_up: holdsUp(strategy), then: showHow(strategy.id, missing, change) }
}

/**
 * A step the person does once for the whole plan holds up everything that waits on it, however few jobs it was meant for.
 * On 24 December a choice about 4 jobs in 17 would have stopped them all, and nobody was told in words.
 */
export function holdsUp(strategy) {
  const steps = stepsOf(strategy), at = (id) => steps.find((s) => s.id === id)
  const once = (step, seen = []) => !['event', 'time'].includes(step.starts.on) && step.depends_on.every((id) => seen.includes(id) || once(at(id), [...seen, step.id]))
  return steps.filter((s) => s.actor === 'person' && s.done && once(s)).flatMap((s) => {
    const held = steps.filter((x) => x.depends_on.includes(s.id) && x.actor !== 'person' && !['agreed', 'review'].includes(x.starts.on))
    return held.length ? [`Until the person has done "${s.label}", none of these happen for anything: ${held.map((x) => `"${x.label}"`).join(', ')}. That is every job, not only some. If only some should wait, take it out of depends_on and say which ones in the step's own label.`] : []
  })
}

/** The waiting change when there is one, else the strategy itself. */
const forReading = (root, id) => readProposed(root, id) ?? readStrategy(root, id)
/** What a fresh reader is given: the record and the strategy, and nothing of how it was written. */
export function reviewBrief(root, id) {
  const strategy = forReading(root, id) ?? fail(`there is no strategy "${id}"`)
  return {
    ask: [
      'You did not write this. Read the person\'s record, then the strategy.',
      'Put a different person in this one\'s place. If nothing important would change, fail it: it is not a strategy for this person.',
      'Fail it if it relies on a hard fact the record does not hold, or misses something in the record that rules it out.',
      `${GAP_RULE} Fail it if it has them learn, or leaves jobs out over, something they were never asked about or that their work shows they already do.`,
      'Fail it if a step could not really be done, or if its signs would not show whether it is working.',
      'Answer pass or fail with one or two plain sentences saying why.',
      `Save that answer yourself before you reply: strategy_review with id "${id}", your verdict, those sentences as notes, and reader "<your model>, fresh context". An answer that is only said is lost, and the person cannot agree.`,
    ],
    holds_up: holdsUp(strategy),
    person: factsOf(root),
    strategy: { id: strategy.id, version: strategy.version, title: strategy.title, goal: strategy.goal, why: strategy.why, fit: strategy.fit, parts: strategy.parts, signs: strategy.signs, review: strategy.review },
  }
}

export function recordReview(root, id, { verdict, notes, reader } = {}, { now = new Date(), model = null, dryRun = false } = {}) {
  const strategy = forReading(root, id) ?? fail(`there is no strategy "${id}"`)
  if (!['pass', 'fail'].includes(verdict)) fail('the verdict is pass or fail')
  if (!String(notes ?? '').trim()) fail('the reader says why')
  if (!/fresh context/i.test(String(reader ?? ''))) fail('the reader must be a fresh one: "<model>, fresh context"')
  const entry = { at: stamp(now), id, version: strategy.version, sha: substanceSha(substance(strategy)), verdict, notes: String(notes).trim(), reader, model }
  if (dryRun) return entry
  append(root, REVIEWS, entry)
  return { ...entry, then: verdict === 'pass' ? showHow(id, stillNeeded(root, strategy), Boolean(readProposed(root, id))) : 'Change what the reader found, save it, and have a new reader read it.' }
}

/** Hax records the person's yes, once nothing is missing and a fresh reader has passed this version. A waiting change is never Hax's to agree. */
export function agreeFromHax(root, id, { inApp = false, ...options } = {}) {
  const proposed = readProposed(root, id)
  const strategy = proposed ?? readStrategy(root, id) ?? fail(`there is no strategy "${id}"`)
  const missing = stillNeeded(root, strategy)
  if (missing.length) fail(`"${id}" cannot be agreed yet. Still needed: ${missing.join('; ')}`)
  if (proposed) fail(`"${id}" has a change waiting for the person's own Agree; only they can put it in place, with Agree on the change`)
  if (options.by !== 'person') {
    const how = `Show them its card, which has the button, then stop:\n\n\`\`\`strategy\n${id}\n\`\`\``
    if (stoppedByThem(root, strategy)) fail(`the person stopped "${id}" themself, so only they can start it again. ${how}`)
    if (inApp) fail(`in the app their yes is the button on the card, never your word for it. ${how}`)
  }
  return agreeStrategy(root, id, options)
}

/** A page named as proof has to open. An address nobody opened proves nothing. */
export async function pageOpens(ref, fetchText = null) {
  if (!/^https?:\/\//i.test(String(ref ?? ''))) return
  try { await (fetchText ?? ((address) => fetchPage(address)))(ref) } catch (error) { fail(`${ref} could not be opened (${String(error?.message ?? error).slice(0, 120)}), so it shows nothing. Name a page that opens, or save what was done with paper_save and name that file`) }
}

/**
 * Hax records that a step is finished, or that something a step waits for has happened, with the file, page or mail that
 * shows it. What the person did is only ever their own press. Answers with what starts next and what still holds it up.
 */
export async function proveFromHax(root, { id, name, ref = null, about = null } = {}, { now = new Date(), model = null, dryRun = false, fetchText = null } = {}) {
  const strategy = readStrategy(root, id) ?? fail(`there is no strategy "${id}"`)
  if (strategy.status !== 'agreed') fail(`"${id}" is not running, so nothing is recorded under it`)
  const day = stamp(now).slice(0, 10)
  const already = readProofs(root).find((p) => p.name === name && p.ref === ref && (p.about ?? null) === about && p.at.startsWith(day) && p.labels.some((l) => l.strategy === id))
  if (!already) await pageOpens(ref, fetchText)
  const recorded = already ?? recordProof(root, { strategy: id, name, about, ref }, { now, by: 'hax', model, dryRun, inApp: true })
  if (dryRun) return { recorded, then: 'A rehearsal: nothing was recorded.' }
  if (recorded) attachProofToActiveRun(root, { proof: recorded, now })
  const kept = new Set(readProofs(root).filter((p) => (p.about ?? null) === about && p.labels.some((l) => l.strategy === id)).map((p) => p.name))
  const starting = waitingSteps(root, { now }).filter((d) => d.strategy === id && (d.about ?? null) === about).map((d) => d.label)
  const finished = stepsOf(strategy).filter((s) => s.done && (s.done.proof.as ?? s.id) === name)
  const holding = finished.flatMap((s) => toRecord(strategy, s.id)).filter((r) => r.starts && !kept.has(r.name))
  return {
    recorded,
    then: [
      ...holding.map((r) => `"${r.starts}" still waits for this: ${r.what}. If that is so, record it too, as "${r.name}".`),
      ...(starting.length ? [`The app starts this by itself in a moment, so do not do it now: ${starting.join('; ')}.`] : []),
      ...(holding.length || starting.length ? [] : ['Nothing else starts from this by itself. Do not tell the person that something is coming next unless the strategy says when.']),
    ].join('\n'),
  }
}

export function listForHax(root) {
  const records = readStrategyRecords(root)
  const moved = new Set(records.map((s) => s.id))
  let tracks = []
  try { tracks = readTracks(root).tracks } catch { tracks = [] }
  return {
    ask_first: askFirst(root),
    from_the_search: searchFindings(root),
    strategies: records.map((s) => {
      // What the last look back showed, so the next round of research starts from it.
      const learnt = readLookBacks(root, s.id).at(-1)?.learnt
      const proposed = readProposed(root, s.id)
      return { id: s.id, version: s.version, status: s.status, title: s.title, goal: s.goal, builds_on: s.builds_on, still_needed: proposed ? stillNeeded(root, proposed) : s.status === 'agreed' ? [] : stillNeeded(root, s), ...(proposed ? { proposed: { version: proposed.version, title: proposed.title } } : {}), ...(learnt ? { learnt } : {}) }
    }),
    // One an agreed strategy has taken over is history, not a second plan for the same work.
    older: readOldStrategies(root).strategies.filter((s) => !moved.has(s.id) && s.status !== 'retired' && !records.some((r) => r.status === 'agreed' && isFor(r, tracks.find((t) => t.id === s.track) ?? { id: s.track }))).map((s) => ({ id: s.id, title: s.title, track: s.track })),
  }
}

/** One strategy as Hax sees it: the record, its changes and counts, and how it is going. Null when there is none. */
export function showForHax(root, id, { now = new Date() } = {}) {
  const strategy = readStrategy(root, id)
  if (!strategy) return null
  const changes = readChanges(root).filter((c) => c.strategy_id === id)
  let lookingBack = null
  if (changes.some((c) => c.action === 'agree')) {
    const look = lookBack(root, id, { now })
    const quiet = look.verdict === 'too_early'
      ? 'Nothing to decide yet. Too early to tell is a real answer: do not call it failed. Say how lately each step was done (last), as nobody can have answered something sent yesterday.'
      : `Nothing to decide now${look.review_on ? `; the next look back is on ${look.review_on}` : ''}. Say what the counts show if they ask, and do not ask them to decide.`
    lookingBack = { ...look, then: look.open ? `The person is due to decide. Say what the counts show and what you suggest, then this block exactly, then stop. They decide on the card; change nothing first.\n\n\`\`\`strategy\n${id}\n\`\`\`` : quiet }
  }
  const waiting = readProposed(root, id)
  let proposed = null
  if (waiting) {
    const missing = stillNeeded(root, waiting)
    proposed = { strategy: waiting, still_needed: missing, then: showHow(id, missing, true) }
  }
  return {
    strategy,
    // One answer, never two: with a change waiting it is the change that needs something. On 24 December Hax twice read an
    // empty list here and told the person a change was ready when nobody's reading of it had been saved.
    still_needed: proposed ? proposed.still_needed : strategy.status === 'agreed' ? [] : checksOf(root, strategy),
    ...(proposed ? { then: proposed.then } : {}),
    ...(proposed ? { proposed } : {}),
    changes: changes.map(({ before, ...c }) => c),
    results: strategyResults(root, { id, now })[0],
    ...(lookingBack ? { look_back: lookingBack, past_look_backs: readLookBacks(root, id) } : {}),
  }
}

let kit = null
/** The shipped shapes, with the words a strategy is written in. */
export function starters() {
  kit ??= JSON.parse(readFileSync(new URL('../data/strategy-starters.json', import.meta.url), 'utf8'))
  // One home for the method: the skill file. It is handed over here because a model may never open a skill.
  const method = readFileSync(new URL('../../.agents/skills/strategy/SKILL.md', import.meta.url), 'utf8').replace(/^---[\s\S]*?---\s*/, '')
  return {
    method,
    ...kit,
    abilities: abilities().map(({ tools, ...a }) => a),
    ladder: LADDER.map((id) => ({ id, means: LADDER_LABELS[id] })),
    shape: {
      id: 'lower-case-with-hyphens', title: 'plain words', goal: 'the job wanted', tracks: ['track name'],
      why: { kind: 'research | own-results | trial', says: 'how people really get hired here', confidence: 'low | medium | high', sources: [{ title: '', url: '', date: 'YYYY-MM-DD', claim: '' }], seen: ['for own-results: what already worked'] },
      fit: { relies_on: ['model/path: what it gives'], missing: ['what is missing'], not_when: ['when it would not suit'] },
      builds_on: [], missing_abilities: [{ id: 'name', why: 'what HaxJobs cannot do yet' }],
      events: [{ id: 'name', label: 'something that happens', proof: { by: 'record | look | mail | file | person' } }],
      requirements: ['optional route needs, each as { kind, ref }: connection browser/mail; login a host; document cv or a CV file; fact basics or a model path; permission a row id; approval an approval type; source "*" or a recipe id; limit hours_per_week, tokens_per_week or runs_for_days; local person-folder, model or app'],
      parts: [{ name: 'a stage, in this strategy\'s own words', steps: [{ id: 'name', label: 'what is done', actor: 'hax | agent | person', ability: 'an ability id, or left out for the person', starts: { on: 'agreed (once, when they say yes) | time (days, at; repeats every week) | wait (days, unless) | event (event) | review | person' }, requirements: ['optional extra needs for this step, in the same shape as the route requirements'], done: { says: 'what done means', proof: { by: 'record (event) | mail | file | person' } }, sends: false, depends_on: [], choices: ['only for a step where the person picks: two to four short answers they press'] }] }],
      signs: [{ id: 'name', label: 'what would show it is working', rung: 'talk | interview | offer | job, or left out', proof: { by: 'person' }, expect: { min: 0, max: 5, per: 'week | month' } }],
      review: { on: 'YYYY-MM-DD', change_if: [], stop_if: [], checks: [{ then: 'change | stop', says: 'the rule in plain words', of: 'the id of a sign, or of a step that has done', under: 1, after: { of: 'another such id', count: 20 } }] }, notes: ['each route compared, and why the others were dropped'],
    },
  }
}

/** The few lines every chat is given, so work is tied to what the person agreed. */
const NOT_YET = 'Nothing in a strategy starts before they agree to it: no document, look or research for its steps.'
export function strategySummary(root, { inApp = false } = {}) {
  const records = readStrategyRecords(root)
  const agreed = records.filter((s) => s.status === 'agreed')
  const drafts = records.filter((s) => s.status === 'draft').length
  // A draft that is ready is named, so asking about it brings back its card and not a retelling.
  const ready = inApp ? records.filter((s) => s.status === 'draft' && !stillNeeded(root, s).length).map((s) => `"${s.title}" is not agreed yet and is ready for their yes. When it comes up, show its card (a \`\`\`strategy block holding ${s.id}); never ask for that yes with ask_user_question or wrap_up.`) : []
  const waiting = agreed.filter((s) => readProposed(root, s.id)).map((s) => `- ${s.id}: a change to "${s.title}" is waiting for their Agree. The plan as agreed carries on meanwhile; their press on "Change it" was not a yes to the new words.`)
  const missingRequirements = (s) => resolveStrategyRequirements(root, s).missing.map((r) => r.label)
  const waitingRequirements = agreed.map((s) => [s, missingRequirements(s)]).filter(([, names]) => names.length)
    .map(([s, names]) => `- ${s.id}: ${names.join(', ')} ${names.length === 1 ? 'is' : 'are'} not ready. Only steps that need them wait; do not tell the person that work ran or hand it back.`)
  if (!agreed.length) return `[HaxJobs strategies] No strategy is agreed yet${drafts ? ` (${drafts} draft${drafts === 1 ? '' : 's'} waiting to be talked through). ${NOT_YET}` : '.'} A strategy is an agreed way to get this person hired. When the work is about getting them a job, use the strategy skill to work one out with them.${ready.length ? ` ${ready.join(' ')}` : ''}`
  return ['[HaxJobs strategies] Agreed with this person. Say which one a piece of work belongs to; question work that belongs to none.', ...agreed.map((s) => `- ${s.id} v${s.version}: ${s.title} (${s.goal}); ${stepsOf(s).length} steps; review ${s.review.on}`), ...waiting, ...waitingRequirements, ...ready, ...(drafts ? [NOT_YET] : [])].join('\n')
}

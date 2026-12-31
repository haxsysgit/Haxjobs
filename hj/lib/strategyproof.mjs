// Plan 048: proof. A step is done, a sign is counted and an event has happened only when something says so that is not
// Hax's own word: a line a tool wrote, a look's result, a mail, a saved file or page, or the person's recorded words.
import { appendFileSync, existsSync, mkdirSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { paths } from './root.mjs'
import { withLock } from './lock.mjs'
import { urlKey } from './watchinbox.mjs'
import { readStrategy, stepsOf } from './strategy.mjs'
import { listRecords } from './mail/store.mjs'
import { activeRun } from './runcontext.mjs'

export const PROOF_SCHEMA = 'hax.proof/1'
export const PROOF_FILE = 'campaign/strategies/proofs.jsonl'
const RECORDED = ['mail', 'file', 'person']

const fail = (message) => { throw new Error(`proof: ${message}`) }
const stamp = (d) => new Date(d).toISOString().replace(/\.\d{3}Z$/, 'Z')
const fileOf = (root) => join(paths(root).root, ...PROOF_FILE.split('/'))

const allLines = (root) => (existsSync(fileOf(root)) ? readFileSync(fileOf(root), 'utf8').split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l)) : [])

/** Every proof that still stands: one the person took back counts for nothing. */
export function readProofs(root) {
  const lines = allLines(root)
  const back = new Set(lines.map((l) => l.takes_back).filter(Boolean))
  return lines.filter((l) => !l.takes_back && !back.has(l.id))
}

/** A mail named as proof must be one the app has read into this person's mail. */
const inMail = (root, ref) => listRecords(paths(root).mail).some((r) => r.id === ref || r.message_id === ref)

/** Everything in a strategy that can be proven, with the name its proof is kept under. */
export function provable(strategy) {
  const item = (kind, x, proof) => ({ kind, id: x.id, proof, name: proof.as ?? x.id, step: kind === 'step' ? x.id : null, ability: x.ability ?? null })
  return [
    ...stepsOf(strategy).filter((s) => s.done).map((s) => item('step', s, s.done.proof)),
    ...strategy.signs.map((s) => item('sign', s, s.proof)),
    ...strategy.events.map((e) => item('event', e, e.proof)),
  ]
}

/**
 * What Hax records once a step is finished, because no tool writes it: that it is done, and anything a later step is
 * waiting for. Each has the name it is recorded under, what it means, and the step it starts.
 */
export function toRecord(strategy, stepId) {
  const step = stepsOf(strategy).find((s) => s.id === stepId)
  if (!step) return []
  const out = new Map(), byHax = (proof) => ['file', 'mail'].includes(proof.by)
  if (step.done && byHax(step.done.proof)) out.set(step.done.proof.as ?? step.id, { what: step.done.says, starts: [] })
  for (const next of stepsOf(strategy)) {
    if (next.id === step.id || next.starts.on !== 'event' || next.starts.event === step.starts.event) continue
    if (next.depends_on.length && !next.depends_on.includes(step.id)) continue
    const event = strategy.events.find((e) => e.id === next.starts.event)
    if (!event || !byHax(event.proof)) continue
    const name = event.proof.as ?? event.id
    if (!out.has(name)) out.set(name, { what: event.label, starts: [] })
    out.get(name).starts.push(next.label)
  }
  return [...out].map(([name, { what, starts }]) => ({ name, what, ...(starts.length ? { starts: starts.join(', ') } : {}) }))
}

/** null when the ref is a saved file or page; 'own' for what the app writes for itself; 'missing' otherwise. */
function savedFile(root, ref) {
  if (/^https?:\/\//i.test(ref)) return null
  const base = realpathSync(paths(root).root)
  const file = resolve(base, ref)
  if (!existsSync(file) || !statSync(file).isFile()) return 'missing'
  const real = realpathSync(file)
  if (!real.startsWith(base + sep)) return 'missing'
  const rel = relative(base, real).split(sep).join('/')
  // The record, the plans, the logs and the settings say what HaxJobs holds, not that a paper was made.
  if (!rel.includes('/') || /^(?:worklog|logs|model|state|campaign\/strategies)\//.test(rel) || /^campaign\/[^/]+\.json$/.test(rel) || rel.endsWith('.jsonl')) return 'own'
  return null
}

/**
 * Record the one kind of proof a tool does not write itself: a mail, a saved file or page, or the person's words. In the
 * app (`inApp`) the person's words are only their own press, so Hax shows them the button instead.
 */
export function recordProof(root, { strategy: id, name, about = null, words = null, ref = null, choice = null } = {}, { now = new Date(), by = 'hax', model = null, dryRun = false, inApp = false } = {}) {
  const strategy = readStrategy(root, id) ?? fail(`there is no strategy "${id}"`)
  const named = provable(strategy).filter((x) => x.name === name)
  if (!named.length) fail(`"${id}" has nothing called "${name}"`)
  const item = named.find((x) => x.kind === 'step' && RECORDED.includes(x.proof.by)) ?? named.find((x) => RECORDED.includes(x.proof.by))
  if (!item) fail(`"${name}" is proven by the tool that does it; it cannot be written by hand`)
  if (item.proof.by === 'person' && inApp && by !== 'person') fail(`only the person can say they did this. Show them this block, which has the button for it:\n\n\`\`\`strategy\n${[strategy.id, name, about].filter(Boolean).join(':')}\n\`\`\``)
  if (item.proof.by === 'person' && !words?.trim()) fail(`"${name}" needs the person's own words`)
  if (item.proof.by === 'file' && ref) {
    const bad = savedFile(root, ref)
    if (bad === 'own') fail(`"${name}" names ${ref}, which is the app's own record, not a paper. Save the paper with paper_save and name that file`)
    if (bad) fail(`"${name}" needs a saved file in the person's folder, or a web page`)
  } else if (item.proof.by === 'file') fail(`"${name}" needs a saved file in the person's folder, or a web page`)
  if (item.proof.by === 'mail' && !ref?.trim()) fail(`"${name}" needs the mail message it came in`)
  if (item.proof.by === 'mail' && !inMail(root, ref.trim())) fail(`"${ref}" is not in their mail. Name the message the app read (its id or Message-ID), after reading new mail`)
  const active = activeFor(root, strategy, item)
  const entry = {
    schema: PROOF_SCHEMA, at: stamp(now), name, by_proof: item.proof.by, about, words: words?.trim() || null, ref: ref || null, ...(choice ? { choice } : {}), by, model,
    labels: [{ strategy: strategy.id, version: strategy.version, step: item.step, ability: item.ability, ...(active ? { run: active.run_id } : {}) }],
  }
  if (dryRun) return entry
  const file = fileOf(root)
  mkdirSync(dirname(file), { recursive: true })
  return withLock(file, () => {
    const saved = { id: `proof-${allLines(root).length + 1}`, ...entry }
    appendFileSync(file, JSON.stringify(saved) + '\n')
    return saved
  })
}

/** The host's active run when this proof is the step proof of that run. A sign or another step is not absorbed into it. */
function activeFor(root, strategy, item) {
  if (!item || item.kind !== 'step' || !item.step) return null
  try {
    const active = activeRun(root)
    if (!active || active.strategy !== strategy.id || active.version !== strategy.version || active.step !== item.step) return null
    return active
  } catch { return null }
}

/** Take a proof back, for a slip of the finger. The line stays; it just stops counting. */
export function takeBackProof(root, proofId, { now = new Date(), by = 'hax' } = {}) {
  return withLock(fileOf(root), () => {
    const proof = readProofs(root).find((p) => p.id === proofId) ?? fail(`there is no proof "${proofId}" to take back`)
    appendFileSync(fileOf(root), JSON.stringify({ schema: PROOF_SCHEMA, at: stamp(now), takes_back: proofId, by }) + '\n')
    return proof
  })
}

const matches = (line, test) => Object.entries(test).every(([k, v]) => [v].flat().includes(line[k]))
const under = (labels, id) => (labels ?? []).some((l) => l.strategy === id)

/**
 * Each time something in a strategy happened: when, and about what. `ctx` holds the proofs, timeline lines, look runs and
 * the subjects (with their lines and strategies) already read.
 */
export function occurrences(ctx, strategy, item) {
  const { proof } = item
  if (RECORDED.includes(proof.by)) {
    return ctx.proofs.filter((p) => p.name === (proof.as ?? item.id) && under(p.labels, strategy.id)).map((p) => ({ ts: p.at, about: p.about }))
  }
  if (proof.by === 'look') {
    const first = new Map()
    for (const run of ctx.runs) {
      if (!under(run.labels, strategy.id)) continue
      for (const c of run.candidates ?? []) if (c.url && !first.has(urlKey(c.url))) first.set(urlKey(c.url), run.at)
    }
    return [...first].map(([url, ts]) => ({ ts, about: url }))
  }
  const mine = new Set(ctx.subjects.filter((s) => s.strategies.some((x) => x.id === strategy.id)).flatMap((s) => s.lines))
  return ctx.lines
    .filter((l) => l.event === proof.event && (mine.has(l) || under(l.labels, strategy.id)))
    .filter((l) => (!proof.where || matches(l, proof.where)) && !(proof.not && matches(l, proof.not)))
    .map((l) => ({ ts: l.ts, about: l.app_id ?? l.contact_id ?? null }))
}

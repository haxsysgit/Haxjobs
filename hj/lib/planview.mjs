// Plan 048 slice 7: a strategy as the person sees it in the chat, in plain words, and what their own buttons may do to it.
// Nothing here reaches a model: the app's owner route is the only caller, so a press is the person's own yes. It never
// approves an application or a message.
import { agreedStrategies, activeSince, agreeChange, dropProposed, endStrategy, pauseStrategy, readChanges, readProposed, readStrategy, readStrategyRecords, stepsOf, undoChange, updateStrategy } from './strategy.mjs'
import { agreeFromHax, checksOf, reviewOf } from './strategyhax.mjs'
import { openGaps } from './gaps.mjs'
import { answer, canReopen, proposals, reopen, waitingImprovements } from './modelimprove.mjs'
import { occurrences, provable, readProofs, recordProof, takeBackProof } from './strategyproof.mjs'
import { strategyResults } from './strategyrecord.mjs'
import { CHOICE_WORDS, decideLookBack, lookBack } from './strategyreview.mjs'
import { readContext } from './jobsubjects.mjs'
import { DAY_ORDER as ORDER, daysWords } from './daywords.mjs'
import { readRecipe } from './watchrecipes.mjs'
import { connectionStatus, connectionsForAbilities } from './connections.mjs'
import { abilityOf } from './ladder.mjs'
import { resolveStrategyRequirements } from './requirements.mjs'
import { readRuns, summariseRuns } from './strategyrun.mjs'

const fail = (message) => { throw new Error(message) }
const lower = (text) => (/^[A-Z][a-z]|^A /.test(text) ? text[0].toLowerCase() + text.slice(1) : text)
const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`

export { daysWords }

/** What starts a step, as a person would say it. */
function whenWords(strategy, step) {
  const { starts } = step
  const event = (id) => lower(strategy.events.find((e) => e.id === id)?.label ?? id)
  if (starts.on === 'time') return `${daysWords(starts.days)} at ${starts.at}`
  if (starts.on === 'event') return `When ${event(starts.event)}`
  if (starts.on === 'review') return 'When we look at this again'
  if (starts.on === 'agreed') {
    const first = stepsOf(strategy).filter((s) => s.done && step.depends_on.includes(s.id)).at(-1)
    return first ? `Once, after: ${lower(first.label)}` : 'Once, when you agree'
  }
  if (starts.on === 'wait') {
    const after = stepsOf(strategy).find((s) => s.id === step.depends_on[0])
    return `${count(starts.days, 'day')} after: ${lower(after?.label ?? 'the step before')}${starts.unless ? `, unless ${event(starts.unless)}` : ''}`
  }
  return step.sends && step.actor !== 'person' ? 'Only after you say yes' : step.actor === 'person' ? 'When you are ready' : 'When you ask'
}

/** The parts that can change, each under a fixed name, so two versions can be laid side by side. */
function linesOf(strategy) {
  const out = { title: strategy.title, goal: strategy.goal, why: strategy.why.says, review: strategy.review.on ?? '' }
  for (const s of stepsOf(strategy)) { out[`step:${s.id}`] = s.label; out[`when:${s.id}`] = whenWords(strategy, s) }
  return out
}

/** What a step waits for, as the person reads it. One that cannot be marked done holds nothing up. */
const waitsFor = (strategy, step) => stepsOf(strategy).filter((s) => s.done && step.depends_on.includes(s.id)).map(({ id, label }) => ({ id, label }))
/** The connections this plan's abilities need, and which are missing for this person. */
function missingConnectionsOf(strategy, connections) {
  const used = stepsOf(strategy).map((step) => step.ability).filter(Boolean).map((id) => abilityOf(id)).filter(Boolean)
  return connectionsForAbilities(used).filter((id) => connections?.[id]?.connected !== true).map((id) => connections?.[id] || { id, label: id, help: '' })
}

/** The names of the boards a plan reads, once each. */
const boardsOf = (root, strategy) => [...new Set(stepsOf(strategy).flatMap((s) => s.recipes).map((id) => { try { return readRecipe(root, id)?.title ?? id } catch { return id } }))]

/** What stands between this strategy and a yes, and whose turn it is. Null when it is ready. */
function waitsOf(root, strategy) {
  const open = waitingImprovements(root)
  if (open) return { for: 'you', says: `Answer ${open === 1 ? 'the question' : `the ${open} questions`} about your record first. This rests on what it says.` }
  const base = strategy.builds_on.map((id) => readStrategy(root, id)).find((s) => s?.status !== 'agreed')
  if (base) return { for: 'you', says: `This builds on "${base.title}", which is not running.` }
  if (checksOf(root, strategy).length) return { for: 'hax', says: 'Hax still has something to finish before you can agree to this.' }
  const review = reviewOf(root, strategy)
  if (!review) return { for: 'hax', says: 'A second reader has not checked this wording yet.' }
  if (review.verdict !== 'pass') return { for: 'hax', says: `A second reader found a problem with it: ${review.notes}` }
  return null
}

/** The newest change, when the person could put back what was there before it. */
function undoOf(changes) {
  const last = changes.at(-1)
  return last?.before && last.action !== 'undo' ? { id: last.id, action: last.action } : null
}

/** A plan that ran was stopped; a suggestion never agreed was put aside. */
const saidOf = (c) => (c.action === 'end' && c.before?.agreement ? 'Stopped' : SAID[c.action] ?? 'Changed')
const SAID = { add: 'Hax suggested this', update: 'Changed', agree: 'You agreed', pause: 'Paused', end: 'Put aside', undo: 'Put back as it was' }

/** A look back in the person's words: what it brought, what it cost, and what Hax suggests. */
function lookWords(look) {
  const { days, model_tokens: tokens, your_hours: hours, run_actions: actions, owner_run_actions: ownerActions } = look.cost
  const cost = [`${count(days, 'day')} so far`, `Model use: ${tokens === null ? 'not recorded' : `${tokens.toLocaleString('en-GB')} tokens`}`, `Your time: ${hours === null ? 'not recorded' : count(hours, 'hour')}`]
  if (Number.isFinite(actions)) cost.push(`Recorded actions for this plan: ${actions}`)
  if (Number.isFinite(ownerActions)) cost.push(`Your own requests: ${ownerActions} recorded actions`)
  return {
    open: look.open, verdict: look.verdict, title: look.verdict_words, proposal: look.proposal, proposal_words: look.proposal_words,
    because: look.because[0], learnt: look.learnt,
    // What Hax suggests comes first.
    choices: [look.proposal, ...Object.keys(CHOICE_WORDS).filter((c) => c !== look.proposal)].map((c) => [c, CHOICE_WORDS[c]]),
    signs: look.signs.map(({ id, label, count: n, expected }) => ({ id, label, count: n, expected })),
    cost,
    shared: look.shared.map((x) => `${x.name} is also under ${x.with.join(' and ')}. It counts once.`),
    owner_runs: look.owner_runs ?? null,
  }
}

/** The name the person's press is recorded under, where only they can say it happened. */
const markOf = (item) => (item.proof.by === 'person' ? item.proof.as ?? item.id : null)

/** What they picked at a step that asks them to choose: the newest answer that still stands. */
const chosen = (ctx, s, step) => ctx.proofs.filter((p) => p.choice && p.name === (step.done.proof.as ?? step.id) && p.labels?.some((l) => l.strategy === s.id)).at(-1)?.choice ?? null

/** A change to a running plan, in the shape the card and the page need, with whether it is ready for their Agree. */
function proposedOf(root, s, now = new Date()) {
  const p = readProposed(root, s.id)
  if (!p) return null
  const waits = waitsOf(root, p)
  const reqs = resolveStrategyRequirements(root, p, { now })
  return {
    id: p.id, version: p.version, title: p.title, goal: p.goal, tracks: p.tracks, boards: boardsOf(root, p),
    why: { says: p.why.says, sure: p.why.confidence, trial: p.why.kind === 'trial', seen: p.why.seen, sources: p.why.sources.map(({ title, url, date, claim }) => ({ title, url, date, claim })) },
    relies: p.fit.relies_on.map((r) => r.split(':').slice(1).join(':').trim()).filter(Boolean),
    unsure: p.fit.missing, not_when: p.fit.not_when,
    requirements: reqs.requirements, missing_requirements: reqs.missing,
    parts: p.parts.map((part) => ({ name: part.name, steps: part.steps.map((x) => ({
      id: x.id, label: x.label, who: x.actor === 'person' ? 'you' : 'hax', when: whenWords(p, x), yes: x.sends && x.actor !== 'person', waits_for: waitsFor(p, x),
      requirements: reqs.steps[x.id]?.requirements ?? [], blocked: reqs.steps[x.id]?.blocked === true,
      ...(x.choices ? { choices: x.choices } : {}),
    })) })),
    signs: p.signs.map((x) => ({ id: x.id, label: x.label, rung: x.rung, expect: x.expect })),
    review: { on: p.review.on, change_if: p.review.change_if, stop_if: p.review.stop_if },
    lines: linesOf(p),
    ready: waits === null, waits,
  }
}

function strategyOf(root, s, { ctx, now, all, connections }) {
  const changes = all.filter((c) => c.strategy_id === s.id)
  const running = s.status === 'agreed' || s.status === 'paused'
  const reqs = s.status === 'ended' ? { requirements: [], missing: [], gates: [], steps: {} } : resolveStrategyRequirements(root, s, { now })
  const results = running ? strategyResults(root, { id: s.id, now })[0] : null
  const runs = running ? readRuns(root, { strategy: s.id }) : []
  const latestFor = (stepId, status = null) => [...runs].reverse().find((r) => r.step === stepId && (!status || r.status === status)) ?? null
  const blockedFor = (stepId) => (reqs.steps[stepId]?.blocked === true ? latestFor(stepId, 'blocked') : null)
  const waits = s.status === 'agreed' || s.status === 'ended' ? null : waitsOf(root, s)
  const today = now.toISOString().slice(0, 10)
  const look = s.status === 'agreed' && changes.some((c) => c.action === 'agree') ? lookWords(lookBack(root, s.id, { now, ctx, changes: all })) : null
  const proposed = s.status === 'agreed' ? proposedOf(root, s, now) : null
  return {
    id: s.id, version: s.version, status: s.status, title: s.title, goal: s.goal, tracks: s.tracks, boards: boardsOf(root, s),
    why: { says: s.why.says, sure: s.why.confidence, trial: s.why.kind === 'trial', seen: s.why.seen, sources: s.why.sources.map(({ title, url, date, claim }) => ({ title, url, date, claim })) },
    relies: s.fit.relies_on.map((r) => r.split(':').slice(1).join(':').trim()).filter(Boolean),
    unsure: s.fit.missing, not_when: s.fit.not_when,
    builds_on: s.builds_on.map((id) => readStrategy(root, id)?.title).filter(Boolean),
    cannot_yet: s.missing_abilities.map((m) => m.why),
    missing_connections: s.status === 'ended' ? [] : missingConnectionsOf(s, connections),
    requirements: reqs.requirements, missing_requirements: reqs.missing,
    parts: s.parts.map((p) => ({ name: p.name, steps: p.steps.map((x) => ({
      id: x.id, label: x.label, who: x.actor === 'person' ? 'you' : 'hax', when: whenWords(s, x), yes: x.sends && x.actor !== 'person', waits_for: waitsFor(s, x),
      requirements: reqs.steps[x.id]?.requirements ?? [], blocked: reqs.steps[x.id]?.blocked === true,
      run: latestFor(x.id) ? { id: latestFor(x.id).id, status: latestFor(x.id).status, outcome: latestFor(x.id).outcome?.says ?? null } : null,
      blocked_run: blockedFor(x.id) ? { id: blockedFor(x.id).id, says: blockedFor(x.id).outcome?.says ?? null, blocked_by: blockedFor(x.id).blocked_by ?? [] } : null,
      once: x.starts.on === 'agreed', time: x.starts.on === 'time' ? { days: x.starts.days, at: x.starts.at } : null,
      done: running && x.done ? { count: occurrences(ctx, s, { id: x.id, proof: x.done.proof }).length, says: x.done.says } : null,
      mark: running && x.done ? markOf({ id: x.id, proof: x.done.proof }) : null,
      ...(x.choices ? { choices: x.choices, chose: running ? chosen(ctx, s, x) : null } : {}),
    })) })),
    signs: s.signs.map((x) => ({ id: x.id, label: x.label, rung: x.rung, expect: x.expect, count: results?.signs.find((r) => r.id === x.id)?.count ?? null, mark: running ? markOf(x) : null })),
    look,
    review: { on: s.review.on, due: Boolean(s.review.on && s.review.on <= today), change_if: s.review.change_if, stop_if: s.review.stop_if },
    ready: s.status === 'draft' && waits === null, waits, proposed,
    since: s.status === 'agreed' ? activeSince(root, s.id) : null, suggested_at: s.created_at, agreed_at: s.agreement?.at ?? null,
    runs: results?.runs ?? null, owner_runs: results?.owner_runs ?? null, all_runs: results?.all_runs ?? null,
    undo: undoOf(changes), lines: linesOf(s),
    past: Object.fromEntries(changes.filter((c) => c.before).slice(-8).map((c) => [c.before.version, linesOf(c.before)])),
    changes: changes.slice(-12).reverse().map((c) => ({ id: c.id, at: c.at, says: c.by === 'person' || c.action !== 'update' ? saidOf(c) : 'Hax changed it' })),
  }
}

const shown = (value) => {
  if (value === null || value === undefined) return null
  if (typeof value !== 'object') return String(value)
  if (Array.isArray(value)) return value.map(shown).filter(Boolean).join(', ')
  return Object.values(value).map(shown).filter(Boolean).join('. ')
}
const questionOf = (p, guesses = new Set()) => ({
  // What an agent worked out is never shown to them as something they told us.
  guess: guesses.has(p.about.split('.')[0]),
  id: p.id, question: p.question, matters: p.matters, now: shown(p.now), better: shown(p.better),
  // Their own wording can go straight in only where one line of text is being replaced by another.
  can_say: typeof p.better === 'string' && p.about.includes('.'),
  answered: p.answered ? { decision: p.answered.decision, now: shown(p.answered.changed?.now), can_undo: canReopen(p) } : null,
})

/** Everything the cards and the page read. */
export function planView(root, { now = new Date() } = {}) {
  const records = readStrategyRecords(root)
  const ctx = records.length ? readContext(root, { now }) : null
  const all = readChanges(root)
  const guesses = new Set(openGaps(root).filter((g) => !g.said_by_them).map((g) => g.path))
  const connections = connectionStatus(root)
  const order = { agreed: 0, draft: 1, paused: 2, ended: 3 }
  const ownerRuns = readRuns(root, { source: 'owner' }).sort((a, b) => String(b.started_at ?? '').localeCompare(String(a.started_at ?? ''))).slice(0, 20)
  return {
    strategies: records.map((s) => strategyOf(root, s, { ctx, now, all, connections })).sort((a, b) => order[a.status] - order[b.status]),
    questions: proposals(root).slice(-40).map((p) => questionOf(p, guesses)),
    own_requests: ownerRuns.map((r) => ({
      id: r.id, request_id: r.owner_request?.id ?? null, role: r.subject?.id ?? null, kind: r.subject?.kind ?? null, action: r.owner_request?.action ?? null,
      status: r.status, outcome: r.outcome?.says ?? null, started_at: r.started_at, finished_at: r.finished_at,
      actions: r.actions?.length ?? 0, evidence: r.evidence?.length ?? 0, cost: r.cost ?? null,
      ...(r.subject?.kind === 'job' ? { name: r.subject?.name ?? null } : {}),
    })),
    own_request_counts: summariseRuns(readRuns(root, { source: 'owner' })),
  }
}

const about = (s) => `"${s.title}" (${s.id})`

/** One press by the person. Returns what to tell Hax so it can carry on, or null when there is nothing to say. */
export function planAct(root, body, { now = new Date() } = {}) {
  const by = { now, by: 'person', model: null }
  const { action, id } = body ?? {}
  if (action === 'answer') {
    const p = proposals(root).find((x) => x.id === id) ?? fail('that question is no longer there')
    const typed = String(body.words ?? '').trim()
    if (body.decision === 'changed' && (!typed || !questionOf(p).can_say)) fail('write how it should read first')
    const words = body.decision === 'changed' ? typed : body.decision === 'yes' ? `Pressed "Yes, that is right" for: ${shown(p.better)}` : 'Pressed "Leave it as it is".'
    answer(root, { id, decision: body.decision, words, value: typed || null }, by)
    if (waitingImprovements(root)) return { tell: null }
    const said = 'The person has answered the questions about their record on their cards, and the answers are saved. There are no questions left. Read model_diagnose for what they said'
    // Answering a question is not a yes to the strategy beside it (seen 23 December: Hax began the CV and the search).
    const drafts = readStrategyRecords(root).filter((x) => x.status === 'draft')
    if (drafts.length) return { tell: `${said}. ${drafts.map(about).join(' and ')} is not agreed: start none of its steps. If an answer changes it, change it and have it read again. Then say in one sentence whether anything changed, show its card and stop.` }
    return { tell: `${said}, then carry on with what you were working out for them.` }
  }
  if (action === 'unanswer') { reopen(root, id, by); return { tell: null } }

  const s = readStrategy(root, String(id ?? '')) ?? fail(`there is no strategy "${id}"`)
  // Saying something happened is true whatever the wording of the strategy now says, so no version is checked.
  if (action === 'did') {
    if (s.status !== 'agreed' && s.status !== 'paused') fail('nothing is counted until you agree to it')
    const item = provable(s).find((x) => x.name === body.name && x.proof.by === 'person') ?? fail('that is proven by the tool or file that does it, not by a press')
    const label = [...s.signs, ...stepsOf(s), ...s.events].find((x) => x.id === item.id)?.label ?? item.id
    const { choices = null } = stepsOf(s).find((x) => x.id === item.id) ?? {}
    if (choices && !choices.includes(body.choice)) fail('pick one of the answers')
    const choice = choices ? body.choice : null
    const proof = recordProof(root, { strategy: s.id, name: body.name, choice, about: typeof body.about === 'string' && body.about ? body.about : null, words: choice ? `Chose "${choice}" for: ${label}.` : `Pressed "I did this" for: ${label}.` }, by)
    return { tell: choice ? `The person chose "${choice}" for "${label}" in ${about(s)}. It is saved, so do not ask again or record it. Say in a sentence or two what that means for the plan and what you do about it. It is no yes to an application, a message or a change to the plan.` : null, proof: proof.id }
  }
  if (action === 'undid') {
    const proof = readProofs(root).find((x) => x.id === body.proof && x.by === 'person' && x.labels?.some((l) => l.strategy === s.id)) ?? fail('there is nothing to undo there')
    takeBackProof(root, proof.id, by)
    return { tell: null }
  }
  const waiting = readProposed(root, String(id ?? ''))
  const agreeingChange = action === 'agree' && s.status === 'agreed' && Boolean(waiting)
  const droppingChange = action === 'drop_change'
  if (droppingChange && !waiting) fail('there is no change waiting to turn down')
  const expecting = agreeingChange || droppingChange ? waiting.version : s.version
  if (body.version !== expecting) {
    if (agreeingChange && body.version === s.version) fail('the plan already running is not what you are agreeing to. Agree to the waiting change instead')
    fail('this has changed since you opened it. Read it again, then press once more')
  }
  if (droppingChange) {
    dropProposed(root, s.id)
    return { tell: `The person kept ${about(s)} as it is. The waiting change was not taken; carry on with the plan as agreed.` }
  }
  const wait = (verb) => { const w = waitsOf(root, s); if (w) fail(`You cannot ${verb} this yet. ${w.says}`) }
  if (action === 'decide') {
    const label = CHOICE_WORDS[body.choice] ?? fail('that is not something these buttons can do')
    const hours = body.hours === undefined || body.hours === null || body.hours === '' ? null : Number(body.hours)
    const out = decideLookBack(root, id, { ...by, choice: body.choice, hours, record: body.record !== false, words: `Pressed "${label}" on the look back.` })
    const also = out.also_paused.map((x) => readStrategy(root, x).title)
    const unkept = out.record_error ? { unkept: true } : {}
    const showed = `What it showed: ${out.learnt} ${out.because[0]}`
    if (body.choice === 'change') return { tell: `The person pressed "${label}" on the look back at ${about(s)}. ${showed} Work out a change from that, researching again if it needs it, have the new wording read, and show its card. Change nothing they have not seen.`, also, ...unkept }
    if (body.choice === 'end') return { tell: `The person pressed "${label}" on the look back at ${about(s)}, so it has stopped. Call it stopped, never paused. ${showed} Ask one short question about what to try next, and write no other strategy until they answer.`, also, ...unkept }
    return { tell: null, also, ...unkept }
  }
  if (action === 'agree') {
    if (agreeingChange) {
      const w = waitsOf(root, waiting)
      if (w) fail(`You cannot agree to this change yet. ${w.says}`)
      agreeChange(root, id, { ...by, words: `Pressed "Agree" on version ${waiting.version}.` })
      return { tell: `The person pressed Agree on the change to ${about(s)}. "${waiting.title}" is the plan now. In a sentence or two, tell them what changes and what you do first, then stop. The app wakes you when each step is due, so start none now.` }
    }
    if (s.status !== 'draft') fail('only a suggestion can be agreed')
    wait('agree to')
    agreeFromHax(root, id, { ...by, words: `Pressed "Agree" on version ${s.version}.` })
    return { tell: `The person pressed Agree on ${about(s)}. It is recorded, so do not call strategy_agree. In a sentence or two, tell them what you do first and when they will hear from you, then stop. The app wakes you when each step is due, so start none now.` }
  }
  if (action === 'resume') {
    if (s.status !== 'paused') fail('it is not paused')
    wait('start')
    agreeFromHax(root, id, { ...by, words: `Pressed "Start again" on version ${s.version}.` })
    return { tell: null }
  }
  if (action === 'pause') {
    if (s.status !== 'agreed') fail('it is not running')
    const { also_paused: also } = pauseStrategy(root, id, by)
    return { tell: waiting ? `The person paused ${about(s)}. The change that was waiting, "${waiting.title}", was put aside with it. Say so in one sentence and stop; offer the change again only if they start the plan again.` : null, also: also.map((x) => readStrategy(root, x).title) }
  }
  if (action === 'refuse') {
    if (s.status === 'agreed') fail('this is agreed and running; pause it first')
    endStrategy(root, id, { ...by, why: 'the person said it is not for them.' })
    return { tell: `The person pressed "Not for me" on ${about(s)}. It is put aside: it is not for them. Ask one short question about what was off, with a choice block if that helps. Do not write another strategy until they answer.` }
  }
  if (action === 'undo') {
    const change = readChanges(root).filter((c) => c.strategy_id === id).at(-1)
    if (!change || change.id !== body.change_id || !change.before) fail('there is nothing to undo there')
    const running = agreedStrategies(root).map((x) => x.id)
    if (change.before.status === 'agreed' && s.status !== 'agreed' && change.before.builds_on.some((b) => !running.includes(b))) wait('start')
    undoChange(root, change.id, by)
    return { tell: null }
  }
  if (s.status === 'agreed' && waiting && ['when', 'review_on'].includes(action)) fail('a change to this is waiting for you. Agree to it or keep the plan as it is, then move this')
  if (action === 'when') {
    const step = stepsOf(s).find((x) => x.id === body.step)
    if (step?.starts.on !== 'time') fail('that step has no set time to change')
    const days = ORDER.filter((d) => Array.isArray(body.days) && body.days.includes(d))
    if (!days.length) fail('pick at least one day')
    const at = String(body.at ?? '')
    const parts = s.parts.map((p) => ({ ...p, steps: p.steps.map((x) => (x.id === step.id ? { ...x, starts: { on: 'time', days, at } } : x)) }))
    updateStrategy(root, id, { parts }, { ...by, words: `Changed "${step.label}" to ${lower(daysWords(days))} at ${at}.` })
    return { tell: null }
  }
  if (action === 'review_on') {
    const on = String(body.on ?? '')
    if (!/^\d{4}-\d{2}-\d{2}$/.test(on) || on <= now.toISOString().slice(0, 10)) fail('pick a day later than today')
    updateStrategy(root, id, { review: { ...s.review, on } }, { ...by, words: `Changed the day we look again to ${on}.` })
    return { tell: null }
  }
  return fail('that is not something these buttons can do')
}

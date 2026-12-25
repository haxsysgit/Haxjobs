// hj answer: match a form question to the answer bank and say what to do with it. The bank is
// named by hax.person.json (paths.answer_bank, Plan 007 slice 3). Matching is by words, not
// meaning: the agent still judges, but starts from the recorded answer, its autonomy level
// and any pick rule for multiple-choice options.
//
// Plan 010: the bank names where an answer lives (answer_from, a model path) and how to give it (render); given
// the built model, answer() returns the value itself, or says to ask the owner when the model does not hold it.
import { readFileSync } from 'node:fs'
import { paths } from './root.mjs'
import { answerOf } from '../model/lib/bank.mjs'

export const loadBank = (root) => JSON.parse(readFileSync(paths(root).bank, 'utf8'))

const TODO = {
  agent_fills: 'fill it in without asking',
  agent_drafts: 'draft it from the model; the owner reads it before submitting',
  owner_confirms: 'prefill the recorded answer; the owner re-checks it on the form',
  owner_only: 'leave it blank for the owner',
}

const STOP = new Set(('a an the and or of to in on at for by with from as is are be been was were do does did you your yours ' +
  'we us our i me my it its this that these those will would can could should shall may might any have has had ' +
  'what which who whom when where why how please if e g eg etc not no yes').split(' '))
const stem = (w) => w.replace(/(?:ing|ed|es|s)$/, '').replace(/isation$/, 'ise').replace(/ization$/, 'ize')
export const words = (s) => new Set(String(s).toLowerCase().replace(/<[^>]*>/g, ' ').split(/[^a-z0-9:]+/)
  // A colon belongs to the form's punctuation at a word's edge ("Address 1:"), and to the word inside it ("2:1").
  .map((w) => w.replace(/^:+|:+$/g, '')).filter((w) => w && !STOP.has(w)).map(stem).filter(Boolean))

const dice = (a, b) => {
  if (!a.size || !b.size) return 0
  let n = 0
  for (const w of a) if (b.has(w)) n++
  return (2 * n) / (a.size + b.size)
}

export const MATCH = 0.5 // below this, no entry is used: draft from the model and ask

/** For a multiple-choice question, the option an entry's pick rule selects, or null. */
export function pickOption(entry, options = []) {
  for (const rule of entry?.choice_rules ?? []) {
    const hit = options.filter((o) => {
      const t = o.toLowerCase()
      return (rule.option_must_include ?? []).every((w) => t.includes(w.toLowerCase())) &&
        !(rule.option_must_not_include ?? []).some((w) => t.includes(w.toLowerCase()))
    })
    if (hit.length === 1) return hit[0]
  }
  return null
}

/** Ranks bank entries for a question (and its options, if any). Given the built model, resolves the answer. */
export function answer(bank, question, options = [], model = null) {
  const q = words(question)
  const qo = options.length ? words(`${question} ${options.join(' ')}`) : q
  const ranked = bank.entries.map((e) => {
    let best = 0, variant = null
    for (const v of e.wordings ?? []) {
      const s = Math.max(dice(q, words(v)), options.length ? dice(qo, words(v)) : 0)
      if (s > best) { best = s; variant = v }
    }
    // A pick rule that selects exactly one of the form's options is specific evidence.
    if (options.length && pickOption(e, options)) { best = Math.max(best, 0.9); variant = `${variant} (pick rule matched the options)` }
    return { e, score: Math.round(best * 1000) / 1000, variant }
  }).filter((r) => r.score > 0).sort((a, b) => b.score - a.score)

  const view = ({ e, score, variant }) => {
    const given = model ? answerOf(e, model) : null
    let todo = TODO[e.autonomy] ?? e.autonomy
    if (e.pending) todo = `ask the owner first: ${e.pending}`
    else if (given?.kind === 'owner' && e.autonomy !== 'owner_only') todo = given.why
    return {
      id: e.id, score, matched: variant, category: e.category, autonomy: e.autonomy, todo,
      answer_from: e.answer_from ?? null, rule: e.rule ?? null, pending: e.pending ?? null,
      // The value comes from the model, never from the bank; an owner_only entry gives none.
      answer: given?.kind === 'value' ? given.values : null,
      render: e.render ?? null, pick: options.length ? pickOption(e, options) : null, notes: e.notes ?? null,
      ...(given?.kind === 'draft' ? { sentences: given.sentences } : {}),
    }
  }
  const matches = ranked.slice(0, 3).map(view)
  const best = matches[0] && matches[0].score >= MATCH ? matches[0] : null
  return { question, options, best, matches }
}

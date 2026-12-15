// Plan 010 B4: the answer bank as a map (design.md section 9, with B3 breaks 5, 6 and 8). The bank holds how forms
// ask and where the answer lives; it holds no fact about the person. Each entry is one question.
//
//   checkBank(bank, model)        every problem with the bank (empty when sound)
//   answerOf(entry, model)        the value(s) an entry's answer_from names, or what to do instead
//   redact(value, model)          a given answer with the person's form-only values replaced by their paths
import { mayGoOut, resolve, formOnlyValues, scanForValues } from './objects.mjs'

export const QUESTION_ID = /^question\/[a-z0-9]+(?:-[a-z0-9]+)*$/
export const AUTONOMY = ['agent_fills', 'agent_drafts', 'owner_confirms', 'owner_only']
const ENTRY_KEYS = ['id', 'category', 'wordings', 'answer_type', 'answer_from', 'rule', 'pending', 'render', 'answer_sentences',
  'variants', 'choice_rules', 'autonomy', 'seen_in', 'occurrences', 'notes', 'outcomes', 'field', 'options_seen', 'pick']
const OLD_KEYS = { answer: 'the answer comes from the model: name it in answer_from, say how to give it in render',
  claim_ids: 'name model paths in answer_from or in answer_sentences[].cites', question_variants: 'call them wordings' }

const SPECIAL = ['rule', 'draft']
const fromList = (e) => (Array.isArray(e.answer_from) ? e.answer_from : typeof e.answer_from === 'string' && !SPECIAL.includes(e.answer_from) ? [e.answer_from] : [])
const sentences = (e) => [...(e.answer_sentences ?? []), ...(e.variants ?? []).flatMap((v) => v.answer_sentences ?? [])]
const norm = (s) => String(s).toLowerCase().replace(/\s+/g, ' ').trim()

export function checkBank(bank, model) {
  const p = []
  const seen = new Set()
  const wordingAt = new Map()
  const values = formOnlyValues(model)
  for (const e of bank.entries ?? []) {
    const id = e.id
    if (!QUESTION_ID.test(String(id))) p.push(`${id} does not fit question/<slug>`)
    if (seen.has(id)) p.push(`${id} appears twice`)
    seen.add(id)
    for (const k of Object.keys(e)) {
      if (OLD_KEYS[k]) p.push(`${id} has "${k}": ${OLD_KEYS[k]}`)
      else if (!ENTRY_KEYS.includes(k)) p.push(`${id} has "${k}", which a bank entry does not have`)
    }
    if (!Array.isArray(e.wordings) || !e.wordings.length) p.push(`${id} needs wordings (how forms ask it)`)
    for (const w of e.wordings ?? []) {
      const k = norm(w)
      if (wordingAt.has(k) && wordingAt.get(k) !== id) p.push(`${id} and ${wordingAt.get(k)} share the wording "${w}": one question, one entry`)
      wordingAt.set(k, id)
    }
    if (!AUTONOMY.includes(e.autonomy)) p.push(`${id}.autonomy must be one of ${AUTONOMY.join(', ')}`)
    const owners = e.autonomy === 'owner_only'
    if (!('answer_from' in e)) p.push(`${id} needs answer_from: a model path, a list of paths, "rule", "draft", or null with pending`)
    else if (e.answer_from === 'draft') { if (!sentences(e).length) p.push(`${id} is drafted, so it needs answer_sentences`) }
    else if (e.answer_from === 'rule') { if (!e.rule) p.push(`${id} answers by a rule, so it needs rule (which person rule or form rule)`) }
    else if (e.answer_from === null) { if (!e.pending && !owners) p.push(`${id} has no answer_from, so it needs pending (what the owner has not confirmed) or autonomy owner_only`) }
    else if (!fromList(e).length) p.push(`${id}.answer_from must be a model path, a list of paths, "rule" or null`)
    for (const path of fromList(e)) {
      const r = resolve(model, path)
      if (!r.ok) p.push(`${id}.answer_from: ${r.error}`)
      else if (!owners && r.meta.status !== 'unknown' && mayGoOut(r.meta)) p.push(`${id}.answer_from ${path} ${mayGoOut(r.meta)}, so no form may be given it`)
    }
    for (const s of sentences(e)) {
      if (!s.text) p.push(`${id} has an answer sentence with no text`)
      if (!Array.isArray(s.cites) || !s.cites.length) { if (!s.voice && !s.note) p.push(`${id}: "${String(s.text).slice(0, 40)}..." cites nothing`); continue }
      for (const path of s.cites) {
        const r = resolve(model, path)
        if (!r.ok) p.push(`${id} cites ${path}: ${r.error}`)
        else if (mayGoOut(r.meta)) p.push(`${id} cites ${path}, which ${mayGoOut(r.meta)}`)
      }
    }
    // The options a form offered are the form's words, not the person's ("Black / African / Caribbean").
    const hits = scanForValues(JSON.stringify(e, (k, v) => (k === 'options' || k === 'options_seen' ? undefined : v)), values)
    for (const h of hits) p.push(`${id} holds the value of ${h}; the bank names paths, never the person's values`)
  }
  return p
}

/** What an entry gives: the resolved values, the rule, or "ask the owner". */
export function answerOf(entry, model) {
  if (!entry) return { kind: 'none' }
  if (entry.autonomy === 'owner_only') return { kind: 'owner', why: 'owner_only: leave it for the owner' }
  if (entry.answer_from === 'rule') return { kind: 'rule', rule: entry.rule, render: entry.render ?? null }
  if (entry.answer_from === 'draft') return { kind: 'draft', why: 'draft it from answer_sentences; the owner reads it before submitting', sentences: entry.answer_sentences ?? [] }
  if (entry.answer_from === null || entry.answer_from === undefined) {
    return entry.pending ? { kind: 'owner', why: `ask the owner first: ${entry.pending}` } : { kind: 'draft', why: 'draft from the model' }
  }
  const values = {}
  const unknown = []
  for (const path of fromList(entry)) {
    const r = resolve(model, path)
    if (!r.ok) return { kind: 'error', why: r.error }
    if (r.meta.status === 'unknown' || r.value === null) unknown.push(path)
    else values[path] = r.value
  }
  // A null the owner has not set stops a real fill (B3 break 6): it is the owner's to answer.
  if (unknown.length && !Object.keys(values).length) return { kind: 'owner', why: `the model does not hold ${unknown.join(', ')}: ask the owner` }
  return { kind: 'value', values, unknown, render: entry.render ?? null }
}

/** A given answer with any of the person's form-only values replaced by the path that holds them. */
export function redact(value, model) {
  if (value === null || value === undefined) return value
  const text = typeof value === 'string' ? value : JSON.stringify(value)
  const hits = scanForValues(text, formOnlyValues(model))
  return hits.length ? `<${hits.join(' ')}>` : value
}

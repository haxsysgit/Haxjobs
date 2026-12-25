// Plan 033: selectable references and Ask Hax envelopes. Pure helpers only: no React, no DOM, no network.
// A ref names one record Hax can read: `<kind>:<id>` with an optional `#<facet>:<part>` (for example
// `job:2026-12-15-acme-data-analyst#check:gates`, `model:person/identity.full_name`, `run:<session>#step:2`).
// The app puts these on the content a person can select; the AskHax sheet sends the quote, the labels and the
// `[ref: ...]` lines to Hax, who reads the record through the matching tool before answering or acting.

export const REF_KINDS = Object.freeze(['job', 'need', 'update', 'model', 'rule', 'bank', 'track', 'run', 'permission', 'place'])

/** DOM attributes written by `refAttrs` and read by the selection capture. */
export const REF_ATTR = 'data-hj-ref'
export const REF_LABEL_ATTR = 'data-hj-label'
/** Marks UI that is never a selection target (the Ask Hax bar and sheet, and anything else that opts out). */
export const ASK_IGNORE_ATTR = 'data-hj-ask-ignore'

/** The quote is an excerpt: the record is read through the tool, never from the quote alone. */
export const MAX_QUOTE = 600
export const MAX_QUESTION = 1600
export const ANSWER_MAX = 4000
export const MAX_ENVELOPE_REFS = 20

const CONTROL = /[\u0000-\u001f\u007f]/
const UNSAFE_RAW = /[\s\u0000-\u001f\u007f<>]/

const encodePart = (value) => String(value ?? '').trim()
  .replace(/%/g, '%25')
  .replace(/#/g, '%23')
  .replace(/</g, '%3C')
  .replace(/>/g, '%3E')
  .replace(/[\s\u0000-\u001f\u007f]+/g, (match) => encodeURIComponent(match))

const decodePart = (value) => {
  try { return decodeURIComponent(value) } catch { return value }
}

const trimText = (value) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '')

/** One line of words for a label; cut on a sensible boundary with a single ellipsis. */
export function cleanLabel(value, max = 180) {
  const text = trimText(value)
  if (!text) return ''
  if (!Number.isFinite(max) || max <= 0 || text.length <= max) return text
  return `${text.slice(0, Math.max(1, max - 1)).trimEnd()}…`
}

/** A path or key-safe slug for refs built from a human label (`Place` -> `place`). */
export function slugKey(value, fallback = 'item') {
  const slug = String(value ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  return slug || fallback
}

/** Build a canonical ref from parts; returns '' when the kind or id is missing or unusable. */
export function buildRef(kind, id, facet = null, part = null) {
  if (!REF_KINDS.includes(kind)) return ''
  const safeId = encodePart(id)
  if (!safeId || CONTROL.test(safeId)) return ''
  let out = `${kind}:${safeId}`
  const safeFacet = facet == null ? '' : encodePart(facet)
  const safePart = part == null || part === '' ? '' : encodePart(part)
  if (safeFacet) out += `#${safeFacet}${safePart ? `:${safePart}` : ''}`
  else if (safePart) return ''
  return out
}

/** Parse a ref, or null when it is malformed or names an unknown kind. */
export function parseRef(value) {
  if (typeof value !== 'string') return null
  const raw = value.trim()
  if (!raw || UNSAFE_RAW.test(raw)) return null
  const colon = raw.indexOf(':')
  if (colon <= 0) return null
  const kind = raw.slice(0, colon)
  if (!REF_KINDS.includes(kind)) return null
  const rest = raw.slice(colon + 1)
  if (!rest) return null
  let idPart = rest
  let frag = ''
  const hash = rest.indexOf('#')
  if (hash >= 0) {
    idPart = rest.slice(0, hash)
    frag = rest.slice(hash + 1)
  }
  if (!idPart) return null
  let facet = ''
  let part = ''
  if (frag) {
    const fc = frag.indexOf(':')
    if (fc >= 0) {
      facet = frag.slice(0, fc)
      part = frag.slice(fc + 1)
    } else {
      facet = frag
    }
  }
  if (hash >= 0 && !facet) return null
  const id = decodePart(idPart)
  const fac = decodePart(facet)
  const par = decodePart(part)
  if (!id || CONTROL.test(id + fac + par) || /[<>]/.test(id + fac + par)) return null
  return Object.freeze({
    kind, id,
    facet: fac || null,
    part: par || null,
    raw: buildRef(kind, id, fac || null, par || null),
  })
}

/** A canonical ref string from a string or a parsed object. */
export function formatRef(value) {
  if (typeof value === 'string') return parseRef(value)?.raw ?? ''
  if (value && typeof value === 'object') return buildRef(value.kind, value.id, value.facet, value.part)
  return ''
}

export const jobRef = (appId, facet = null, part = null) => buildRef('job', appId, facet, part)
export const needRef = (id) => buildRef('need', id)
export const updateRef = (id) => buildRef('update', id)
export const modelRef = (path) => buildRef('model', path)
export const ruleRef = (id) => buildRef('rule', id)
export const bankRef = (id) => buildRef('bank', id)
export const trackRef = (id) => buildRef('track', id)
export const permissionRef = (id) => buildRef('permission', id)
export const placeRef = (id) => buildRef('place', id)
export const runRef = (sessionId, step = null) => (step == null || step === ''
  ? buildRef('run', sessionId)
  : buildRef('run', sessionId, 'step', String(step)))

const JOB_FACET = {
  check: (part) => (part ? `Check ${part}` : 'Check'),
  gate: (part) => (part ? `Gate ${part}` : 'Gate'),
  paper: (part) => (part ? `Paper ${part}` : 'Paper'),
  fact: (part) => (part ? `Fact ${part}` : 'Fact'),
  verdict: () => 'Verdict',
  reason: () => 'Why it fits',
  apply: () => 'Applying',
  story: () => 'History and runs',
}

/** A fallback human label when an element has no `data-hj-label`. */
export function describeRef(value) {
  const parsed = typeof value === 'string' ? parseRef(value) : value
  if (!parsed || !REF_KINDS.includes(parsed.kind)) return ''
  const { kind, id, facet, part } = parsed
  if (kind === 'job') {
    const tail = facet ? (JOB_FACET[facet] ? JOB_FACET[facet](part || '') : [facet, part].filter(Boolean).join(' ')) : ''
    return `A job · ${id}${tail ? ` · ${tail}` : ''}`
  }
  if (kind === 'need') return `For you · Need ${id}`
  if (kind === 'update') return `For you · Update ${id}`
  if (kind === 'model') return `You · Model ${id}`
  if (kind === 'rule') return `You · Person rule ${id}`
  if (kind === 'bank') return `You · Answer bank ${id}`
  if (kind === 'track') return `Team · Track ${id}`
  if (kind === 'permission') return `You · Permission ${id}`
  if (kind === 'place') return `The page ${id}`
  if (kind === 'run') {
    const tail = facet === 'step' ? ` · Step ${part || ''}`.trimEnd() : (facet ? ` · ${[facet, part].filter(Boolean).join(' ')}` : '')
    return `Under the desk · Run ${id}${tail}`
  }
  return ''
}

const RECORD = new Set(['model', 'rule', 'bank', 'permission'])
/**
 * What a side chat is about, from the first thing picked: a job, one thing waiting, or the page. Everything on You is one
 * subject, the person's record, so facts, rules and answers are talked over in one place.
 */
export function subjectOf(refs = []) {
  const found = (Array.isArray(refs) ? refs : []).map((item) => ({ item, parsed: parseRef(typeof item === 'string' ? item : item?.ref) })).filter((r) => r.parsed)
  const { item, parsed } = found.find((r) => r.parsed.kind !== 'place') ?? found[0] ?? {}
  if (!parsed) return null
  const { kind, id } = parsed
  if (RECORD.has(kind) || (kind === 'place' && id === 'you')) return { key: 'record', label: 'Your record' }
  const parts = (cleanLabel(typeof item === 'object' ? item?.label : '') || describeRef(parsed.raw)).split(' · ')
  const label = kind === 'job' ? parts[1] ?? parts[0] : parts.at(-1).replace(/^(?:Need|Update|Inbox): /, '')
  return { key: buildRef(kind, id), label: cleanLabel(label.replace(/[<>]/g, ''), 120) }
}

/** The attributes a selectable content element carries. Invalid refs add nothing. */
export function refAttrs(ref, label = '') {
  const parsed = parseRef(ref)
  if (!parsed) return {}
  const name = cleanLabel(label) || describeRef(parsed.raw)
  return { [REF_ATTR]: parsed.raw, [REF_LABEL_ATTR]: name }
}

/** Read the ref and label off one element (null when it carries no valid ref). */
export function refOfElement(el) {
  if (!el || typeof el.getAttribute !== 'function') return null
  const parsed = parseRef(el.getAttribute(REF_ATTR))
  if (!parsed) return null
  return {
    ref: parsed.raw,
    label: cleanLabel(el.getAttribute(REF_LABEL_ATTR)) || describeRef(parsed.raw),
  }
}

/**
 * Resolve selection refs from selected nodes, nearest ref first. `refOf(node)` returns `{ ref, label }`
 * (or a ref string) for the nearest `[data-hj-ref]` ancestor of that node. Duplicates keep their first
 * position and label. Pure so it can be tested without a DOM.
 */
export function nearestRefs(nodes, refOf) {
  const out = []
  const seen = new Set()
  for (const node of nodes ?? []) {
    const hit = typeof refOf === 'function' ? refOf(node) : null
    if (!hit) continue
    const raw = typeof hit === 'string' ? hit : hit.ref
    const parsed = parseRef(raw)
    if (!parsed || seen.has(parsed.raw)) continue
    seen.add(parsed.raw)
    const label = cleanLabel(typeof hit === 'object' ? hit.label : '') || describeRef(parsed.raw)
    out.push({ ref: parsed.raw, label })
  }
  return out
}

/** Trim a selection to a readable excerpt, keeping its line breaks. */
export function trimQuote(text, max = MAX_QUOTE) {
  const clean = String(text ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  if (!clean) return ''
  if (!Number.isFinite(max) || max <= 0 || clean.length <= max) return clean
  const cut = clean.slice(0, Math.max(1, max - 1)).replace(/\s+$/u, '')
  return `${cut}…`
}

/** Trim the person's question, keeping its line breaks (used by both the input and the envelope). */
export function trimQuestion(text, max = MAX_QUESTION) {
  const clean = String(text ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  if (!clean) return ''
  if (!Number.isFinite(max) || max <= 0 || clean.length <= max) return clean
  const cut = clean.slice(0, Math.max(1, max - 1)).replace(/\s+$/u, '')
  return `${cut}…`
}

/** One blockquote line per quote line; a blank line stays a bare `>`. */
export function quoteLines(text) {
  return String(text ?? '').split('\n').map((line) => (line ? `> ${line}` : '>')).join('\n')
}

/** The short context label shown in the sheet and in `[Quoted from ...]`. */
export function contextLabel(refs = []) {
  const labels = []
  for (const item of Array.isArray(refs) ? refs : []) {
    const parsed = parseRef(typeof item === 'string' ? item : item?.ref)
    const label = cleanLabel(typeof item === 'object' ? item?.label : '') || describeRef(parsed?.raw ?? '')
    if (label && !labels.includes(label)) labels.push(label)
  }
  if (!labels.length) return ''
  if (labels.length === 1) return labels[0]
  return `${labels[0]} (+${labels.length - 1} more)`
}

/** Pure selection gate: non-empty quote, at least one valid ref, not editable, inside our root. */
export function selectionSnapshot({ text = '', refs = [], editable = false, inRoot = true } = {}) {
  if (editable || !inRoot) return null
  const quote = trimQuote(text)
  if (!quote) return null
  const list = []
  for (const item of Array.isArray(refs) ? refs : []) {
    const raw = typeof item === 'string' ? item : item?.ref
    const parsed = parseRef(raw)
    if (!parsed || list.some((r) => r.ref === parsed.raw)) continue
    const label = cleanLabel(typeof item === 'object' ? item?.label : '') || describeRef(parsed.raw)
    list.push({ ref: parsed.raw, label })
  }
  if (!list.length) return null
  return { quote, refs: list }
}

/**
 * Build the readable message Hax receives. Shape:
 *
 *   [Quoted from A job · Acme, Analyst · Check: Place]
 *   > the selected words
 *   [ref: job:2026-12-15-acme-analyst#check:place]
 *
 *   The question
 *
 * It fits the answer route's 4000-character limit: the quote, ref list and question are trimmed to fit.
 */
export function formatAskEnvelope({ quote = '', refs = [], question = '', context = '', max = ANSWER_MAX } = {}) {
  const cleanQuote = trimQuote(quote)
  const cleanQuestion = trimQuestion(question)
  if (!cleanQuote || !cleanQuestion) return ''
  const list = []
  for (const item of Array.isArray(refs) ? refs : []) {
    const raw = typeof item === 'string' ? item : item?.ref
    const parsed = parseRef(raw)
    if (!parsed || list.some((r) => r.ref === parsed.raw)) continue
    const label = cleanLabel(typeof item === 'object' ? item?.label : '') || describeRef(parsed.raw)
    list.push({ ref: parsed.raw, label })
  }
  if (!list.length) return ''
  const limit = Number.isFinite(max) && max > 0 ? max : ANSWER_MAX
  const shown = list.slice(0, MAX_ENVELOPE_REFS)
  let quoteText = cleanQuote
  let refsShown = shown
  let body = ''

  const composeHead = (quoteNow, refsNow) => {
    const label = cleanLabel(context) || contextLabel(refsNow)
    const lines = [`[Quoted from ${label}]`, quoteLines(quoteNow), ...refsNow.map((r) => `[ref: ${r.ref}]`)]
    if (list.length > refsNow.length) lines.push(`[refs omitted: ${list.length - refsNow.length} more]`)
    return lines.join('\n')
  }

  // 1. Trim refs until header + minimum question fits.
  while (refsShown.length > 1 && composeHead(quoteText, refsShown).length + 3 > limit) refsShown = refsShown.slice(0, -1)
  body = composeHead(quoteText, refsShown)
  // 2. If even one ref plus the header is too long, trim the quote first.
  if (body.length + 3 > limit) {
    const room = limit - 4
    quoteText = trimQuote(quoteText, Math.max(20, room - composeHead('', refsShown).length))
    // trimQuote with a max smaller than 20 can still leave a long line; fall back to a hard slice.
    if (composeHead(quoteText, refsShown).length + 3 > limit) quoteText = cleanQuote.slice(0, Math.max(1, room)).trimEnd()
    body = composeHead(quoteText, refsShown)
  }
  if (body.length + 3 > limit) return ''
  // 3. Give the question the remaining room.
  const room = limit - body.length - 2
  if (room < 1) return ''
  const q = trimQuestion(cleanQuestion, room)
  if (!q) return ''
  return `${body}\n\n${q}`
}

/**
 * Send one Ask Hax message through the app's answer path. The home session is used when known; when it is not,
 * `loadHome` is asked once and the answer route is left to find or create the lead talk (as For you does).
 * `send(envelope, sessionId)` is `sendReply` from live.js; tests pass a fake.
 */
export async function sendAskMessage({
  quote = '', refs = [], question = '', context = '',
  chosenSession = null, loadHome = null, send = null,
} = {}) {
  const envelope = formatAskEnvelope({ quote, refs, question, context })
  if (!envelope) return { ok: false, error: 'empty' }
  let sessionId = typeof chosenSession === 'string' && chosenSession.trim() ? chosenSession.trim() : ''
  if (!sessionId && typeof loadHome === 'function') {
    try {
      const found = await loadHome()
      if (typeof found === 'string' && found.trim()) sessionId = found.trim()
    } catch { /* the answer route still has its own lead-talk path */ }
  }
  if (typeof send !== 'function') return { ok: false, error: 'cannot send' }
  try {
    const out = await send(envelope, sessionId || undefined)
    const returned = typeof out?.sessionId === 'string' && out.sessionId ? out.sessionId : ''
    return { ok: true, envelope, sessionId: returned || sessionId || null }
  } catch (error) {
    return { ok: false, error: String(error?.message ?? error ?? 'could not send') }
  }
}

// Plan 047 (owner, 21 December: "quoting from somewhere needs a better ui"): a quote in the person's own message is
// drawn as a card, the way Claude Code draws one, while Hax still receives the whole text. Two shapes reach a message:
//
//   [Quoted from Needs you · Acme, Analyst]      the Ask Hax sheet's envelope (ask.js formatAskEnvelope)
//   > the quoted words
//   [ref: need:today:2026-12-21-acme-analyst]
//
//   > the quoted words                           a quote put in the composer (DSH's quote node: "> " lines)
//
// The rule below finds either at the start of a line and returns one node covering it, with the label, the words and
// the references. The references stay in the text Hax reads; the card does not show them.

const HEAD = /\[Quoted from ([^\]\n]{1,200})\]\n/y
const QUOTE_LINE = /(?:>[^\n]*)(?:\n|$)/y
// `[around: ...]` is what stood round an older quote (quote-reply.js): for Hax, not drawn on the card.
const REF_LINE = /\[(?:ref: [^\]\n]{1,300}|refs omitted: \d+ more|around: [^\]\n]{1,1400})\](?:\n|$)/y
const BLANKS = /\n*/y

const at = (re, text, i) => { re.lastIndex = i; const m = re.exec(text); return m && m.index === i ? m : null }

/** The quote block that starts exactly at `start`, or null. */
export function quoteBlockAt(text, start) {
  if (start !== 0 && text[start - 1] !== '\n') return null
  let i = start
  let from = null
  const head = at(HEAD, text, i)
  if (head) { from = head[1].trim(); i += head[0].length }
  const lines = []
  for (let m = at(QUOTE_LINE, text, i); m && m[0].length; m = at(QUOTE_LINE, text, i)) {
    lines.push(m[0].replace(/\n$/, '').replace(/^> ?/, ''))
    i += m[0].length
    if (i >= text.length) break
  }
  if (!lines.length) return null
  const refs = []
  for (let m = at(REF_LINE, text, i); m && m[0].length; m = at(REF_LINE, text, i)) {
    const ref = /^\[ref: (.+)\]/.exec(m[0])
    if (ref) refs.push(ref[1])
    i += m[0].length
    if (i >= text.length) break
  }
  // A plain "> " line with no header and nothing after it is the person writing a quote mark, not a quote block.
  if (!from && !refs.length && i >= text.length) return null
  const blank = at(BLANKS, text, i)
  if (blank) i += blank[0].length
  const quote = lines.join('\n').trim()
  if (!quote) return null
  return { start, end: i, from, quote, refs }
}

/** The user-text rule: the nearest quote block at or after `from`. */
export const hjQuoteRule = {
  id: 'hj-quote',
  order: -20,
  match(text, from) {
    let i = from
    while (i <= text.length) {
      const block = quoteBlockAt(text, i)
      if (block) return { id: 'hj-quote', start: block.start, end: block.end, data: { from: block.from, quote: block.quote, refs: block.refs } }
      const next = text.indexOf('\n', i)
      if (next < 0) break
      i = next + 1
    }
    return undefined
  },
}

/** "Needs you · Acme, Analyst" read as where it came from, plainly. */
export function quoteFromWords(from) {
  const s = String(from ?? '').trim()
  return s ? `From ${s.replace(/\s*·\s*/g, ', ')}` : 'Quoted'
}

// Plan 047 (owner, 22 December): the handoff a new session's first message carries (see carry.js) folds into one small
// marker; the person can open it to read exactly what Hax was given.
export const CARRY_OPEN = '[Carried over from your earlier conversation with Hax]'
export const CARRY_CLOSE = '[End of carried over context]'

export const hjCarryRule = {
  id: 'hj-carry',
  order: 1,
  match(text, from = 0) {
    const s = String(text ?? '')
    const start = s.indexOf(CARRY_OPEN, from)
    if (start < 0) return undefined
    if (start > 0 && s.slice(0, start).trim()) return undefined
    const close = s.indexOf(CARRY_CLOSE, start)
    if (close < 0) return undefined
    let end = close + CARRY_CLOSE.length
    while (end < s.length && /\s/.test(s[end])) end += 1
    return { id: 'hj-carry', start, end, data: { text: s.slice(start, close + CARRY_CLOSE.length) } }
  },
}

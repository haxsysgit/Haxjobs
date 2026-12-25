// What a gap in the record is worth. A gap says only that nobody has written something down. Most are worked out by an
// agent from an advert, and on 24 December 2026 one of those was put to a software engineer as work they had never done.
// So every reader of a gap gets one more fact: whether the person themself ever said it.
import { loadModel } from './model.mjs'
import { resolve } from '../model/lib/objects.mjs'
import { proposals } from './modelimprove.mjs'

/** The rule for Hax and for a second reader alike. */
export const GAP_RULE = 'A gap in the record means nobody has written it down, not that the person cannot do it. Where said_by_them is false an agent worked it out and the person was never asked. What their work would ordinarily involve counts as something they can do; if in doubt, ask what they have done with it.'

/** The gaps still open, each with whether the person said it. One whose `about` is now in the record is filled. */
export function openGaps(root) {
  let model = null
  try { model = loadModel(root) } catch { return [] }
  const found = Object.entries(model?.objects ?? {}).filter(([path, o]) => path.startsWith('gap/') && o.values?.what && !filled(model, o))
  if (!found.length) return []
  // "Leave it as it is" on a question about the gap is their answer too.
  const asked = new Set(proposals(root).filter((p) => ['yes', 'changed', 'no'].includes(p.answered?.decision)).map((p) => p.about.split('.')[0]))
  return found.map(([path, o]) => {
    const meta = { ...o.meta?.default, ...o.meta?.what }
    return { path, what: String(o.values.what), said_by_them: meta.status === 'user_reported' || Boolean(meta.confirmed_on) || asked.has(path) }
  })
}
export const filled = (model, gap) => Boolean(gap.values?.about) && resolve(model, gap.values.about).ok

const SMALL = new Set('no not any the and has have with from for only yet never without'.split(' '))
const wordsOf = (text) => (String(text).match(/[\p{L}\p{N}][\p{L}\p{N}+#]*/gu) ?? []).filter((w) => w.length > 2 && !SMALL.has(w.toLowerCase()))
/** What is missing, without the explanation after it: "No sales work; the visitors were staff" is about sales. */
const claim = (text) => String(text).split(';')[0]
/** Names only: a tool, a system, a certificate. */
const namesIn = (text) => new Set(wordsOf(text).filter((w) => /\p{Lu}/u.test(w)).map((w) => w.toLowerCase()))

/** The gaps a plan rests on that the person was never asked about: named by it, or behind what it says is missing. */
export function unaskedGaps(root, strategy) {
  const missing = strategy.fit.missing.map((line) => new Set(wordsOf(claim(line)).map((w) => w.toLowerCase())))
  const labels = new Set(strategy.parts.flatMap((p) => p.steps).filter((s) => s.actor === 'person').flatMap((s) => [...namesIn(s.label)]))
  return openGaps(root).filter((gap) => {
    if (gap.said_by_them) return false
    if (strategy.fit.relies_on.some((r) => r.split(':')[0].trim().split('.')[0] === gap.path)) return true
    const names = namesIn(claim(gap.what)), all = new Set(wordsOf(claim(gap.what)).map((w) => w.toLowerCase()))
    return [...names].some((w) => labels.has(w)) || missing.some((line) => [...names].some((w) => line.has(w)) || [...all].filter((w) => w.length > 3 && line.has(w)).length > 1)
  })
}

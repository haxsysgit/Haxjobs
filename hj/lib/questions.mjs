// How Hax chooses and words a question (owner, 24 December 2026: "we need to engineer hax on HOW to ask better question ...
// BASED on the user model"). The method is in the improve-model skill, with its sources in deliverables/047-.../
// asking-well.md. This file does the two parts code can do: which question matters most for this person now, and
// whether one is worded so that it can be answered.
import { loadModel } from './model.mjs'
import { freshness } from './freshness.mjs'

const text = (v) => (typeof v === 'string' ? v.trim() : '')
const DIGIT = /\d|\b(?:two|three|four|five|six|seven|eight|nine|ten|dozen|twenty|thirty|forty|fifty|hundred)\b/i
const CHANGED = /\b(?:so that|which meant|led to|cut|saved|grew|raised|reduced|increased|improved|won|no longer|instead of|first|fewer|faster|passed)\b/i

/** Broad before narrow: what they did, then how big it was, then what came of it, then what would show it. */
const LADDER = [
  { focus: 'what they did', lacks: (x) => x.said.split(/\s+/).filter(Boolean).length < 8, why: 'a stranger could not tell what they actually did', try: (n) => `Think of your last ordinary day on ${n}. What did you do, from start to finish?` },
  { focus: 'how big it was', lacks: (x) => !DIGIT.test(x.said), why: 'nothing says how much, how many or how often', try: (n) => `On a normal week with ${n}, how many people or things did you deal with? A rough number is fine.` },
  { focus: 'what came of it', lacks: (x) => !CHANGED.test(x.said) && !x.measured, why: 'nothing says what was different because of them', try: (n) => `What would have gone wrong with ${n} if you had not been there?` },
  { focus: 'what shows it', lacks: (x) => !x.link && !x.document, why: 'nothing backs it up', try: (n) => `Who saw your work on ${n} and would say so if somebody rang them?` },
]

/** The questions worth asking this person now, the most useful first. Each says what is known, so Hax starts from it. */
export function askNext(root, { model = loadModel(root), now = new Date(), waiting = [], limit = 5 } = {}) {
  const objects = Object.values(model?.objects ?? {})
  const get = (path) => { const [id, field] = path.split('.'); return model?.objects?.[id]?.values?.[field] }
  const out = []
  const add = (weight, q) => out.push({ weight, ...q })
  const tracks = objects.filter((o) => o.id.startsWith('track/') && o.values?.state !== 'removed')
  if (!tracks.length) add(100, { focus: 'what they want', about: 'track/main', known: null, why: 'everything else depends on it', try: 'Think of the best working day you have had. What were you doing?' })
  if (!get('person/right-to-work.public_wording')) add(95, { focus: 'what they can take', about: 'person/right-to-work.public_wording', known: null, why: 'it decides which jobs are open to them', try: 'What should a form say when it asks about your right to work here?' })
  if (!get('preference/location.places') && !get('preference/location.home')) add(90, { focus: 'what they can take', about: 'preference/location.places', known: null, why: 'it decides which jobs are worth looking at', try: 'Which places could you get to for work, day after day?' })
  for (const f of freshness(root, { model, now }).filter((x) => x.check && x.how === 'ask')) {
    if (/^(person\/availability|experience\/)/.test(f.path)) add(80, { focus: 'whether it is still true', about: f.path, known: f.value, why: `${f.why}; ${f.changes} would change it, and every form asks`, try: 'Say what you hold and the day they said it, then ask what has changed since.' })
    else if (f.path.startsWith('preference/')) add(30, { focus: 'whether it is still true', about: f.path, known: f.value, why: `${f.why}; ${f.changes}`, try: 'Say what you hold, then ask what they would say today.' })
  }
  const byEnd = (o) => (o.values?.end === 'present' || !o.values?.end ? '9999' : String(o.values.end))
  const done = objects.filter((o) => /^(experience|project)\//.test(o.id)).sort((a, b) => (byEnd(a) < byEnd(b) ? 1 : -1)).slice(0, 5)
  done.forEach((o, i) => {
    const v = o.values ?? {}
    const under = objects.filter((x) => x.id.startsWith('achievement/') && x.values?.of === o.id)
    const details = under.flatMap((x) => x.values?.details ?? [])
    const x = {
      said: [v.summary, v.outcome_line, v.purpose, ...under.flatMap((a) => [a.values?.summary, a.values?.outcome]), ...details.map((d) => d.text)].map(text).filter(Boolean).join(' '),
      measured: details.some((d) => d.measured), link: Object.values(v.links ?? {}).some(Boolean), document: String(o.meta?.default?.status) === 'document_reported',
    }
    const step = LADDER.find((s) => s.lacks(x))
    const name = text(v.name) || text(v.employer) || text(v.title) || o.id
    const field = o.id.startsWith('project/') ? 'outcome_line' : 'summary'
    if (step) add(70 - i * 6, { focus: step.focus, about: `${o.id}.${field}`, known: x.said || null, why: step.why, try: step.try(name) })
  })
  if (get('preference/pay.on_forms') === undefined && get('preference/pay.floor') === undefined) add(35, { focus: 'what they can take', about: 'preference/pay.on_forms', known: null, why: 'forms ask, and it rules jobs in or out', try: 'What pay would make you turn a job down?' })
  return out.filter((q) => !waiting.includes(q.about)).sort((a, b) => b.weight - a.weight).slice(0, limit).map(({ weight, ...q }) => q)
}

const OPENER = '(?:what|how|when|where|who|which|why|did|do|does|is|are|was|were|have|has|can|could|would|will)'
const TWO = new RegExp(`(?:,|;)?\\s\\b(?:and|or|also)\\b,?\\s+${OPENER}\\b`, 'i')
const YES_NO = /^(?:so,?\s+|and\s+)?(?:do|does|did|is|are|was|were|have|has|had|can|could|would|will|should)\b/i
const EMPTY = /\b(?:tell me about yourself|(?:your|any) (?:strengths|weaknesses|achievements|accomplishments|skills)\b(?! (?:on|at|with|in|from))|career goals?|where do you see yourself|anything else)\b/i
const LEADING = /\b(?:wouldn'?t you|isn'?t it|don'?t you (?:think|agree)|surely|i assume|presumably|you must have)\b/i

/** Why a question should be put another way, or null. A question that offers a better version may be answered yes or no. */
export function questionProblem(question, { kind = null, better = null } = {}) {
  const q = String(question ?? '').trim()
  if (!q) return null
  const last = q.split(/(?<=[.!])\s+/).at(-1)
  if ((q.match(/\?/g) ?? []).length > 1 || TWO.test(last)) return 'it asks two things; ask the one that changes more, and keep the other for after the answer'
  if (q.split(/\s+/).length > 45) return 'it is too long to take in; one or two short sentences'
  if (EMPTY.test(q)) return 'people cannot answer that well; ask about one real job, project or day'
  if (LEADING.test(q)) return 'it tells them the answer you expect; ask it so that either answer is easy to give'
  if (better === null && !['conflict', 'out-of-date'].includes(kind) && YES_NO.test(last)) return 'a yes or no would tell you little; start with what, how, when, who or which'
  return null
}

// The person's rules (24 December 2026). A rule is a choice only the person can make that changes how Hax runs their
// search. Good practice for everyone is built in, what suits one route belongs to its strategy, and what Hax may do is a
// permission: none of those is a rule. A rule is drafted by Hax, counts only with the person's yes, and is then kept in
// one of two ways: a check here refuses text that breaks it, or Hax has to show where the text keeps it.
//   draftRule, agreeRule, retireRule, undoRule      the person's side of it, through Hax or the app
//   rulesFor(root, work), rulesSummary(root)        what Hax is told
//   checkText(root, { work, text, kept, set_aside }) whether a text keeps them
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { instructions } from './instructions.mjs'
import { withLock } from './lock.mjs'

export const RULES_FILE = 'campaign/rules.json'
/** Where a rule can apply, and the words the person sees. */
export const WORK = Object.freeze({
  find: 'finding jobs', cv: 'CVs', letter: 'cover letters', form: 'answers on forms', message: 'messages and emails',
  post: 'LinkedIn posts and other public writing', talk: 'how Hax talks to them',
})
const CHECKS = Object.freeze({ never_words: 'list', always_words: 'list', most_words: 'number' })
const REVIEW_MONTHS = 6

const clean = (v) => String(v ?? '').replace(/\s+/g, ' ').trim()
const day = (d) => d.toISOString().slice(0, 10)
const stamp = (d) => d.toISOString().replace(/\.\d{3}Z$/, 'Z')
const bare = (v) => clean(v).toLowerCase().replace(/[^\p{L}\p{N} ]+/gu, '')
const where = (rule) => rule.applies.map((a) => WORK[a]).join(', ')
const slug = (v) => bare(v).split(' ').filter((w) => w.length > 2).slice(0, 6).join('-').slice(0, 50) || 'rule'
const later = (now, months) => { const d = new Date(now); d.setUTCMonth(d.getUTCMonth() + months); return day(d) }

function read(root) {
  const file = join(root, RULES_FILE)
  if (!existsSync(file)) return { schema: 'hax.rules/1', rules: [], changes: [] }
  const doc = JSON.parse(readFileSync(file, 'utf8'))
  if (doc?.schema !== 'hax.rules/1' || !Array.isArray(doc.rules)) throw new Error(`${RULES_FILE} is not a rules file; nothing was read or written`)
  return doc
}

function change(root, fn, { dryRun = false } = {}) {
  const file = join(root, RULES_FILE)
  mkdirSync(dirname(file), { recursive: true })
  return withLock(file, () => {
    const doc = read(root), out = fn(doc)
    if (!dryRun) {
      writeFileSync(`${file}.new`, JSON.stringify(doc, null, 2) + '\n'); renameSync(`${file}.new`, file)
      // What Hax reads every turn has the change at once, in whichever program made it.
      if (existsSync(join(root, 'hax.person.json'))) instructions(root, { write: true })
    }
    return { ...out, ...(dryRun ? { dry_run: true } : {}) }
  })
}

const find = (doc, id) => { const r = doc.rules.find((x) => x.id === id); if (!r) throw new Error(`rules: there is no rule ${id}; rules_list shows them`); return r }
const wordsOf = (words, what) => { if (!clean(words)) throw new Error(`rules: ${what} needs the person's own words in words`); return clean(words) }

function problemsOf(doc, rule) {
  const p = []
  if (!rule.says) p.push('says is needed: the rule as one plain sentence')
  else if (rule.says.length > 240) p.push('says is too long: one or two short sentences')
  if (!rule.words) p.push("words is needed: the person's own words behind it")
  if (!['must', 'prefer'].includes(rule.strength)) p.push('strength is must or prefer')
  if (!rule.applies.length || rule.applies.some((a) => !WORK[a])) p.push(`applies is one or more of ${Object.keys(WORK).join(', ')}`)
  if (rule.review_on && !/^\d{4}-\d{2}-\d{2}$/.test(rule.review_on)) p.push('review_on is a day, like 2027-06-24')
  for (const [k, v] of Object.entries(rule.check ?? {})) {
    if (!CHECKS[k]) p.push(`check has no ${k}; it can hold ${Object.keys(CHECKS).join(', ')}`)
    else if (CHECKS[k] === 'list' && !(Array.isArray(v) && v.length && v.every((x) => clean(x)))) p.push(`check.${k} is a list of words or phrases`)
    else if (CHECKS[k] === 'number' && !(Number.isInteger(v) && v > 0)) p.push(`check.${k} is a whole number`)
  }
  if (rule.strength === 'must' && /\b\d+[ -]words?\b/i.test(rule.says) && !rule.check?.most_words) p.push('it gives a number of words, so check.most_words is needed: under 200 is 199. When the rule also says something only a reader can judge, add reader_too')
  if (rule.check && rule.strength === 'prefer') p.push('a check in the app makes it a must: ask the person if it should stop the text, or leave the check out')
  for (const id of rule.replaces) if (!doc.rules.some((r) => r.id === id && r.state === 'active')) p.push(`replaces names ${id}, which is not a rule in force`)
  return p
}

/** Hax writes the rule down for the person to see. It changes nothing until they agree. */
export function draftRule(root, given, { now = new Date(), by = 'hax', dryRun = false } = {}) {
  return change(root, (doc) => {
    const rule = {
      id: '', says: clean(given.says), words: clean(given.words), strength: clean(given.strength), applies: [...new Set(given.applies ?? [])],
      check: given.check && Object.keys(given.check).length ? given.check : given.check ? {} : null, ...(given.reader_too === true ? { reader_too: true } : {}), replaces: given.replaces ?? [],
      review_on: given.review_on ?? null, state: 'draft', drafted_on: day(now),
    }
    const p = problemsOf(doc, rule)
    if (p.length) throw new Error(`rules: the draft was not saved:\n- ${p.join('\n- ')}`)
    const twin = doc.rules.find((r) => r.state !== 'retired' && bare(r.says) === bare(rule.says))
    if (twin) throw new Error(`rules: ${twin.id} already says this (${twin.state === 'draft' ? 'waiting for their yes' : 'in force'})`)
    const base = slug(rule.says)
    rule.id = base
    for (let n = 2; doc.rules.some((r) => r.id === rule.id); n++) rule.id = `${base}-${n}`
    if (rule.check && !Object.keys(rule.check).length) rule.check = null
    doc.rules.push(rule)
    doc.changes.push({ at: stamp(now), what: 'drafted', id: rule.id, by })
    const old = rule.replaces.map((id) => find(doc, id).says)
    return { rule, said: `Draft, not in force yet. ${rule.strength === 'must' ? 'Must' : 'Prefer'}: ${rule.says} It applies to ${where(rule)}. ${[rule.check && 'The app stops anything that breaks it.', (!rule.check || rule.reader_too) && `Hax has to show where each text keeps ${rule.check ? 'the rest' : 'it'}.`].filter(Boolean).join(' ')}${old.length ? ` It replaces: ${old.join(' ')}` : ''}` }
  }, { dryRun })
}

export function agreeRule(root, id, { words, now = new Date(), by = 'hax', dryRun = false } = {}) {
  const said = wordsOf(words, 'agreeing a rule')
  return change(root, (doc) => {
    const rule = find(doc, id)
    if (rule.state !== 'draft') throw new Error(`rules: ${id} is ${rule.state === 'active' ? 'already in force' : 'no longer a rule; draft it again'}`)
    const p = problemsOf(doc, rule)
    if (p.length) throw new Error(`rules: not agreed:\n- ${p.join('\n- ')}`)
    Object.assign(rule, { state: 'active', agreed: { words: said, on: day(now) }, review_on: rule.review_on ?? later(now, REVIEW_MONTHS) })
    for (const old of rule.replaces) Object.assign(find(doc, old), { state: 'retired', retired: { on: day(now), by_rule: id } })
    doc.changes.push({ at: stamp(now), what: 'agreed', id, by, words: said })
    return { rule, said: `In force now, for ${where(rule)}: ${rule.says} Hax asks again on ${rule.review_on}.` }
  }, { dryRun })
}

export function retireRule(root, id, { words, now = new Date(), by = 'hax', dryRun = false } = {}) {
  const said = wordsOf(words, 'ending a rule')
  return change(root, (doc) => {
    const rule = find(doc, id)
    if (rule.state === 'retired') throw new Error(`rules: ${id} has ended already`)
    Object.assign(rule, { state: 'retired', retired: { on: day(now), words: said, was: rule.state } })
    doc.changes.push({ at: stamp(now), what: 'retired', id, by, words: said })
    return { rule, said: `No longer a rule: ${rule.says}` }
  }, { dryRun })
}

/** Takes back the last thing that happened to a rule: an agreed one is a draft again and what it replaced returns. */
export function undoRule(root, id, { words, now = new Date(), by = 'hax', dryRun = false } = {}) {
  const said = wordsOf(words, 'undoing a rule')
  return change(root, (doc) => {
    const rule = find(doc, id)
    if (rule.state === 'active') {
      Object.assign(rule, { state: 'draft', agreed: undefined })
      for (const r of doc.rules) if (r.state === 'retired' && r.retired?.by_rule === id) { r.state = 'active'; delete r.retired }
    } else if (rule.state === 'retired' && !rule.retired?.by_rule) {
      rule.state = rule.retired?.was === 'draft' ? 'draft' : 'active'; delete rule.retired
    } else throw new Error(`rules: there is nothing to undo on ${id}`)
    doc.changes.push({ at: stamp(now), what: 'undone', id, by, words: said })
    return { rule, said: `Put back. ${rule.state === 'active' ? 'In force' : 'A draft, not in force'}: ${rule.says}` }
  }, { dryRun })
}

export function rulesList(root) {
  const { rules } = read(root)
  return { rules: rules.map((r) => ({ ...r, where: where(r) })), in_force: rules.filter((r) => r.state === 'active').length, waiting: rules.filter((r) => r.state === 'draft').length }
}
export const rulesFor = (root, work) => read(root).rules.filter((r) => r.state === 'active' && r.applies.includes(work))
export const rulesDue = (root, { now = new Date() } = {}) => read(root).rules.filter((r) => r.state === 'active' && r.review_on && r.review_on <= day(now))

/** What every chat is told: the rules in force, and that drafts are waiting. Null when there is nothing to say. */
export function rulesSummary(root, { now = new Date() } = {}) {
  const { rules } = read(root)
  const live = rules.filter((r) => r.state === 'active'), waiting = rules.filter((r) => r.state === 'draft').length
  if (!live.length && !waiting) return null
  const due = rulesDue(root, { now })
  return [
    "The person's rules. They agreed each one. Keep every rule that applies to the work in hand, in every chat, without being reminded, also when you only show a draft in the chat.",
    ...live.sort((a, b) => a.strength.localeCompare(b.strength)).map((r) => `- ${r.strength === 'must' ? 'Must' : 'Prefer'}: ${r.says} (${where(r)}; ${r.id})`),
    waiting ? `${waiting} ${waiting === 1 ? 'draft rule is' : 'draft rules are'} waiting for their yes and not in force (rules_list).` : null,
    due.length ? `Ask whether these are still right: ${due.map((r) => r.id).join(', ')}.` : null,
    'Before a text goes to a page, a file or a card, run rules_check on it.',
  ].filter(Boolean).join('\n')
}

const has = (text, phrase) => new RegExp(`(?<![\\p{L}\\p{N}])${clean(phrase).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+')}(?![\\p{L}\\p{N}])`, 'iu').test(text)

/** The rules a check in the app can decide alone, broken by this text. */
export function brokenRules(root, { work, text }) {
  const body = String(text ?? '').replace(/<!--[\s\S]*?-->/g, ' '), out = []
  for (const r of rulesFor(root, work)) {
    if (!r.check) continue
    const bad = (r.check.never_words ?? []).filter((w) => has(body, w))
    const gone = (r.check.always_words ?? []).filter((w) => !has(body, w))
    const n = clean(body).split(' ').filter(Boolean).length
    if (bad.length) out.push(`${r.says} It uses ${bad.map((w) => `"${w}"`).join(', ')}.`)
    if (gone.length) out.push(`${r.says} It does not have ${gone.map((w) => `"${w}"`).join(', ')}.`)
    if (r.check.most_words && n > r.check.most_words) out.push(`${r.says} It has ${n} words.`)
  }
  return out
}

/** Whether a text keeps every rule for this work. What only a reader can judge is answered with words from the text. */
export function checkText(root, { work, text, kept = [], set_aside = [] } = {}) {
  if (!WORK[work]) throw new Error(`rules: work is one of ${Object.keys(WORK).join(', ')}`)
  if (!clean(text)) throw new Error('rules: text is empty')
  const problems = brokenRules(root, { work, text }), unanswered = [], body = clean(text).toLowerCase()
  for (const r of rulesFor(root, work).filter((x) => !x.check || x.reader_too)) {
    const mine = kept.find((k) => k.id === r.id), aside = set_aside.find((k) => k.id === r.id)
    if (aside && r.strength === 'must') problems.push(`"${r.says}" is a must and cannot be set aside.`)
    else if (aside) { if (!clean(aside.why)) problems.push(`Say why "${r.says}" is set aside this time.`) }
    else if (!mine) unanswered.push({ id: r.id, says: r.says, strength: r.strength })
    else if (Array.isArray(mine.not_there) && mine.not_there.some((w) => clean(w))) {
      const there = mine.not_there.map(clean).filter((w) => w && has(text, w))
      if (there.length) problems.push(`"${r.says}" The text has ${there.map((w) => `"${w}"`).join(', ')}.`)
    } else if (!clean(mine.quote) || !body.includes(clean(mine.quote).toLowerCase())) problems.push(`"${r.says}" The words given to show it are not in the text.`)
  }
  const ok = !problems.length && !unanswered.length
  return { ok, problems, unanswered, said: ok ? 'It keeps their rules.' : [...problems, ...unanswered.map((u) => `Show where the text keeps "${u.says}" (kept: id and a quote from it; for a rule that something is never there, id and not_there, the words that would break it)${u.strength === 'prefer' ? ', or set it aside with a reason' : ''}.`)].join(' ') }
}

/** Stops a text that breaks a rule, or that leaves one unanswered, before it is saved or shown on a card. */
export function mustKeepRules(root, { work, text, kept, set_aside } = {}) {
  const r = checkText(root, { work, text, kept: kept ?? [], set_aside: set_aside ?? [] })
  if (!r.ok) throw new Error(`the person's rules: ${r.said} Nothing was saved. Fix the text, or give rules_kept or rules_set_aside, and try again`)
}

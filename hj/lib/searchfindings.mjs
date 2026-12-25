// What the search says about itself, by rule and with no model: each rule puts facts together, counts, and gives one
// question only this person can answer. Hax words it and asks; the count and the reason are never Hax's to make up.
import { openGaps } from './gaps.mjs'
import { loadProfiles } from './profile.mjs'
import { activeLines, searchTable } from './searchtable.mjs'

const ENOUGH = 10 // sent applications before a pattern is worth a question
const SHOWN = 6
const ORDINARY = new Set('a an and or of the to in on for with by at as is are be you your our we will can have has from into using use used including such across within other any all more least strong good great excellent proven solid working work works worked experience experienced knowledge understanding ability able skills skill environment environments team teams role roles required requirements requirement preferred desirable essential similar related relevant new high level current one two three year years minimum plus demonstrable demonstrated familiarity comfortable building build built develop developing development professional tools systems system based this that their they who not would well also must should e.g etc'.split(' '))

const RULES = [
  function hardlyTried({ sent, lines }) {
    if (sent.length < ENOUGH || lines.length < 2) return []
    return lines.map((l) => ({ l, n: sent.filter((j) => j.line === l.id).length })).filter(({ n }) => n / sent.length < 1 / (lines.length * 3)).map(({ l, n }) => ({
      id: `hardly-tried:${l.id}`, weight: 90, about: `track/${l.id}`,
      says: `${l.name} is work they say they want, and ${n} of ${sent.length} applications went there`,
      try: `You have sent ${n} of ${sent.length} applications for ${l.name}. What has kept that number down?`,
      changes: 'whether a plan for that work is worth starting, or it should be dropped',
    }))
  },
  function nothingMoved({ sent, lines }) {
    return lines.map((l) => ({ l, went: sent.filter((j) => j.line === l.id) })).filter(({ went }) => went.length >= ENOUGH && !went.some((j) => j.reached)).map(({ l, went }) => ({
      id: `nothing-moved:${l.id}`, weight: 85, about: `track/${l.id}`,
      says: `${went.length} applications for ${l.name} and none led to a conversation`,
      try: `None of the ${went.length} applications for ${l.name} led to a conversation. Which one did you most expect to hear from, and why?`,
      changes: 'whether to change how they come across for that work or how they reach it',
    }))
  },
  function quickNo({ sent }) {
    const no = sent.filter((j) => j.rejected_after_days !== null)
    const quick = no.filter((j) => j.rejected_after_days <= 2)
    if (no.length < 8 || quick.length / no.length < 0.4) return []
    return [{
      id: 'quick-no', weight: 80, about: 'person/right-to-work.public_wording',
      says: `${quick.length} of ${no.length} turn-downs came within two days, which is a form or a first sift and not a judgement of their work`,
      try: `${quick.length} of your ${no.length} turn-downs came within two days. What do you usually answer on those forms about your right to work and your notice?`,
      changes: 'what is fixed first: the answers on forms and the top of the CV, before anything later on',
    }]
  },
  function nobodyWrittenTo({ sent }) {
    const met = sent.filter((j) => j.contacted).length
    if (sent.length < ENOUGH || met / sent.length >= 0.15) return []
    return [{
      id: 'nobody-written-to', weight: 75, about: 'strategy/people',
      says: `a person was written to for ${met} of ${sent.length} applications`,
      try: `Someone was written to for ${met} of your ${sent.length} applications. Who do you already know who does this work, or used to?`,
      changes: 'whether the next plan goes through people or stays with forms',
    }]
  },
  function keepsBeingAsked({ table, gaps }) {
    const read = table.filter((j) => j.asked.length && j.line)
    if (read.length < 4) return []
    // Names only, such as a tool, a card or a certificate: written with a capital here and never without one anywhere.
    const plainWords = new Set(read.flatMap((j) => j.asked.flatMap((r) => r.text.match(/(?<![\p{L}\p{N}])\p{Ll}[\p{L}\p{N}+#.-]*/gu) ?? [])).map((w) => w.replace(/\.+$/, '')))
    const words = (list) => new Set(list.flatMap((r) => r.text.match(/[\p{L}\p{N}][\p{L}\p{N}+#.]*/gu) ?? []).map((w) => w.replace(/\.+$/, '')).filter((w) => w.length > 1 && !ORDINARY.has(w.toLowerCase()) && /\p{Lu}/u.test(w) && !plainWords.has(w.toLowerCase())))
    const lacked = new Map(); const shown = new Map(); const as = new Map()
    const count = (map, set) => { for (const w of set) { const k = w.toLowerCase(); as.set(k, as.get(k) ?? w); map.set(k, (map.get(k) ?? 0) + 1) } }
    for (const j of read) { count(lacked, words(j.asked.filter((r) => r.lacked))); count(shown, words(j.asked.filter((r) => r.shown))) }
    return [...lacked].filter(([w, n]) => n >= 3 && n / read.length >= 0.2 && n > 2 * (shown.get(w) ?? 0)).sort((a, b) => b[1] - a[1]).slice(0, 1).map(([w, n]) => {
      const name = as.get(w)
      // Their own word that they lack it leaves only what to do about it. An agent's guess is asked about first.
      const known = gaps.find((g) => g.what.toLowerCase().split(/[^\p{L}\p{N}+#]+/u).includes(w))
      return {
        id: `keeps-being-asked:${w}`, weight: 70, about: known?.path ?? 'strategy/gap',
        says: `${n} of ${read.length} jobs read closely ask for something about "${name}"${!known ? ' that the record does not show' : known.said_by_them ? ` and they said: ${known.what}` : `. An agent noted "${known.what}" and nobody has asked them`}`,
        try: known && !known.said_by_them ? `${n} of ${read.length} jobs asked about ${name}. What have you done with ${name}, even without a certificate?` : known ? `${n} of ${read.length} jobs asked about ${name}, and you told me: ${known.what}. Which would you rather do: get it, or leave those jobs?` : `${n} of ${read.length} jobs asked about ${name}, and your record shows nothing on it. When have you come across it, even in a small way?`,
        changes: known && !known.said_by_them ? 'whether they already can, and the record is wrong, or would learn it, or would leave those jobs' : known ? 'whether the plan makes time for it or aims at jobs that do not ask' : 'whether it is missing from the record or missing from them, and so whether to add it or learn it',
      }
    })
  },
  function tooFar({ table }) {
    const by = new Map()
    for (const j of table) if (j.too_far && j.line) by.set(j.too_far, (by.get(j.too_far) ?? 0) + 1)
    return [...by].filter(([, n]) => n >= 4).sort((a, b) => b[1] - a[1]).slice(0, 1).map(([city, n]) => ({
      id: `too-far:${city.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, weight: 65, about: 'preference/location.places',
      says: `${n} jobs in ${city} fitted their work and were left out for the place alone`,
      try: `${n} jobs in ${city} fitted you and were left out only because of where they are. What would make ${city} worth it?`,
      changes: 'how many jobs are open to them',
    }))
  },
  function payUnsaid({ table, payKnown }) {
    const scored = table.filter((j) => j.pay_points === 0 && j.line)
    if (payKnown || scored.length < 2) return []
    return [{
      id: 'pay-unsaid', weight: 95, about: 'preference/pay.floor',
      says: `${scored.length} scored jobs got nothing for pay, because the person has not said what they would take`,
      try: `${scored.length} jobs are scored low because I do not know your pay. What pay would make you turn a job down?`,
      changes: 'the score of every job, which is held down until they say',
    }]
  },
]

/** The findings that matter most, first. Read-only; a search with too little in it gives none. */
export function searchFindings(root, { table = searchTable(root), limit = SHOWN } = {}) {
  let assess = null
  try { assess = loadProfiles(root).assess ?? null } catch { assess = null }
  const lines = activeLines(root)
  const mine = new Set(lines.map((l) => l.id))
  const gaps = openGaps(root)
  const input = { table, lines, gaps, sent: table.filter((j) => j.sent && mine.has(j.line)), payKnown: Boolean(assess?.pay) }
  return RULES.flatMap((rule) => rule(input)).sort((a, b) => b.weight - a.weight).slice(0, limit).map(({ weight, ...f }) => f)
}

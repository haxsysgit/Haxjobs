// Plan 033 Needs you: one contract for everything on the notification board. Every item, whether it waits on the
// person (needs_you true, from a source gathered on each read) or only tells them something (a note written once),
// has the same shape and passes validateForyouItem before it reaches the board:
//
//   { id, source, needs_you, kind, title, say, answers, reply_hint, go, done, at, ... }
//
//   id          stable for the same thing across reads; prefixed by its source (`watch:...`, `track:...`, `mail:...`).
//   source      a row in FORYOU_SOURCES below (id, the person's word, an icon name, and a group for All's filter:
//               jobs, replies, people, Hax, you).
//   needs_you   true when it waits on the person (Needs you and All); false when it only tells (All only).
//   kind        yes, question, errand or note.
//   title/say   the line read first, then a sentence or two in plain words.
//   answers     [{ label, primary, op? | reply? | open? }]: an op runs through /haxjobs/op, a reply goes to Hax as the
//               person's answer, an open link opens an outside page. Primary answers first.
//   reply_hint  placeholder when a typed answer fits, else null.
//   go          where the item leads, required: { place: 'job', app_id } | { place: 'jobs', tab? } |
//               { place: 'people', person_id? } | { place: 'team' } | { place: 'work' } | { place: 'you', tab? } |
//               { place: 'search' } | { place: 'link', url }. An item that cannot say where it leads is refused.
//   done        how it ends: answered (the source stops posting it once the person has done it), read (a note ends
//               when read) or date (it passes when its due time passes).
//   at          when it happened or was first posted (ISO time), so All can sort it; due, urgent and urgent_why as
//               before. A done need is kept as an item/done line in campaign/foryou.jsonl and shown as Done.
//
// How a new feature posts:
//   1. If it waits on the person, add a row to FORYOU_SOURCES, gather it on each read in hj/lib/foryou.mjs through
//      finishNeed with its own source and a real go, and validate with validateForyouItem.
//   2. If it only tells, call postForyouNote(root, { source: '<your id>', text, title?, go?, now? }). It writes one
//      update/added line in campaign/foryou.jsonl with an id prefixed by the source. Hax's foryou_tell and the
//      way-in updates both call it with their own source; never append update/added by hand.
import { existsSync, readFileSync, appendFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { withLock } from './lock.mjs'

export const FORYOU_FILE = 'campaign/foryou.jsonl'
export const FORYOU_ID_MAX = 240
export const FORYOU_TEXT_MAX = 500
const ROLE_ID = /^\d{4}-\d{2}-\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*$/
const PLACE_SLUG = /^[a-z][a-z0-9-]{0,31}$/
const CONTROL = /[\u0000-\u001f\u007f<>]/

/** The one registry of board sources. A new feature adds its row here, then posts through this contract. */
export const FORYOU_SOURCES = Object.freeze({
  // Today's own consultations and waits.
  action: Object.freeze({ id: 'action', word: 'Jobs', icon: 'jobs', group: 'jobs' }),
  today: Object.freeze({ id: 'today', word: 'Jobs', icon: 'jobs', group: 'jobs' }),
  agency: Object.freeze({ id: 'agency', word: 'Agencies', icon: 'people', group: 'jobs' }),
  surface: Object.freeze({ id: 'surface', word: 'Profiles', icon: 'you', group: 'you' }),
  // The watch and its checks.
  watch: Object.freeze({ id: 'watch', word: 'The watch', icon: 'search', group: 'jobs' }),
  checks: Object.freeze({ id: 'checks', word: 'Checks', icon: 'shield', group: 'jobs' }),
  // A strategy that is due a look back (Plan 048).
  strategy: Object.freeze({ id: 'strategy', word: 'Plan', icon: 'today', group: 'Hax' }),
  // Tracks Hax proposes.
  track: Object.freeze({ id: 'track', word: 'Tracks', icon: 'team', group: 'Hax' }),
  // Mail, answers and the job search's own events.
  mail: Object.freeze({ id: 'mail', word: 'Mail', icon: 'mail', group: 'replies' }),
  reply: Object.freeze({ id: 'reply', word: 'Replies', icon: 'mail', group: 'replies' }),
  application: Object.freeze({ id: 'application', word: 'Jobs', icon: 'jobs', group: 'jobs' }),
  contact: Object.freeze({ id: 'contact', word: 'People', icon: 'people', group: 'people' }),
  wayin: Object.freeze({ id: 'wayin', word: 'Way in', icon: 'people', group: 'people' }),
  // Hax's notes and questions.
  question: Object.freeze({ id: 'question', word: 'Hax', icon: 'guide', group: 'Hax' }),
  hax: Object.freeze({ id: 'hax', word: 'Hax', icon: 'today', group: 'Hax' }),
})

export const FORYOU_KINDS = Object.freeze(['yes', 'question', 'errand', 'note'])
export const FORYOU_DONE = Object.freeze(['answered', 'read', 'date'])
export const FORYOU_GROUPS = Object.freeze(['jobs', 'replies', 'people', 'Hax', 'you'])
export const FORYOU_GO_PLACES = Object.freeze(['job', 'jobs', 'people', 'team', 'work', 'you', 'search', 'link'])

export const sourceList = () => Object.values(FORYOU_SOURCES)
export const sourceOf = (id) => (typeof id === 'string' && Object.hasOwn(FORYOU_SOURCES, id) ? FORYOU_SOURCES[id] : null)

/** The source named by an item id (`watch:...` -> `watch`), when it names one in the registry. */
export function sourceOfId(id) {
  if (typeof id !== 'string') return null
  const at = id.indexOf(':')
  if (at <= 0) return null
  return sourceOf(id.slice(0, at))
}

/** Validate a `go`: every board item must lead somewhere real. Returns the go unchanged or throws. */
export function validateForyouGo(go) {
  const bad = (m) => { throw new Error(`foryou: ${m}`) }
  if (!go || typeof go !== 'object' || Array.isArray(go)) bad('an item needs a go: where it leads')
  if (!FORYOU_GO_PLACES.includes(go.place)) bad(`go.place "${String(go.place ?? '')}" is not one of ${FORYOU_GO_PLACES.join(', ')}`)
  if (go.place === 'job') {
    if (typeof go.app_id !== 'string' || !go.app_id || CONTROL.test(go.app_id)) bad('go to a job needs its app_id')
  }
  if (go.place === 'link') {
    let url = null
    try { url = new URL(String(go.url ?? '')) } catch { url = null }
    if (!url || !/^https?:$/.test(url.protocol)) bad('go to an outside link needs an http(s) url')
  }
  if (go.app_id !== undefined && (typeof go.app_id !== 'string' || !go.app_id || CONTROL.test(go.app_id))) bad('go.app_id must be a role id')
  if (go.person_id !== undefined && (typeof go.person_id !== 'string' || !go.person_id || CONTROL.test(go.person_id))) bad('go.person_id must be a contact id')
  if (go.tab !== undefined && (typeof go.tab !== 'string' || !go.tab || CONTROL.test(go.tab))) bad('go.tab must be a simple word')
  if (go.url !== undefined && go.place !== 'link' && (typeof go.url !== 'string' || CONTROL.test(go.url))) bad('go.url must be a link')
  return go
}

const validAnswer = (a) => {
  if (!a || typeof a !== 'object' || Array.isArray(a)) return false
  if (typeof a.label !== 'string' || !a.label.trim()) return false
  if (typeof a.primary !== 'boolean') return false
  if (a.op !== undefined) {
    if (!a.op || typeof a.op !== 'object' || typeof a.op.name !== 'string' || !a.op.name) return false
  }
  if (a.open !== undefined && (typeof a.open !== 'string' || !a.open)) return false
  if (a.reply !== undefined && a.reply !== null && typeof a.reply !== 'string') return false
  return a.op !== undefined || a.open !== undefined || (typeof a.reply === 'string' && a.reply.length > 0)
}

/** Validate one board item against the contract. Returns the item or throws with what is wrong. */
export function validateForyouItem(item) {
  const bad = (m) => { throw new Error(`foryou: ${m}`) }
  if (!item || typeof item !== 'object' || Array.isArray(item)) bad('an item must be an object')
  if (typeof item.id !== 'string' || !item.id.trim()) bad('an item needs an id')
  if (item.id.length > FORYOU_ID_MAX) bad(`id is longer than ${FORYOU_ID_MAX} characters`)
  if (/[\u0000-\u001f\u007f<>]/.test(item.id)) bad('id must not contain control characters, < or >')
  if (typeof item.source !== 'string' || !sourceOf(item.source)) bad(`source "${String(item.source ?? '')}" is not in the source registry`)
  const legacyUpdate = item.source === 'hax' && item.id.startsWith('update:')
  if (!item.id.startsWith(`${item.source}:`) && !legacyUpdate) bad(`id "${item.id}" must be prefixed by its source "${item.source}:"`)
  if (typeof item.needs_you !== 'boolean') bad('needs_you must be true or false')
  if (!FORYOU_KINDS.includes(item.kind)) bad(`kind "${String(item.kind ?? '')}" is not one of ${FORYOU_KINDS.join(', ')}`)
  if (item.needs_you && item.kind === 'note') bad('a note only tells, so needs_you must be false')
  if (typeof item.title !== 'string' || !item.title.trim()) bad('title is required')
  if (typeof item.say !== 'string') bad('say must be text')
  if (!Array.isArray(item.answers)) bad('answers must be a list')
  for (const a of item.answers) if (!validAnswer(a)) bad('each answer needs a label, primary, and an op, a reply or an open link')
  if (item.reply_hint !== null && item.reply_hint !== undefined && typeof item.reply_hint !== 'string') bad('reply_hint must be text or null')
  validateForyouGo(item.go)
  if (!FORYOU_DONE.includes(item.done)) bad(`done "${String(item.done ?? '')}" is not one of ${FORYOU_DONE.join(', ')}`)
  if (typeof item.at !== 'string' || !item.at.trim()) bad('at must be the time it happened or was first posted')
  return item
}

const noMs = (d) => d.toISOString().replace(/\.\d{3}Z$/, 'Z')
const cleanText = (value, max = FORYOU_TEXT_MAX) => String(value ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max)
const foryouPath = (root) => join(root, ...FORYOU_FILE.split('/'))

function readLines(root) {
  const file = foryouPath(root)
  if (!existsSync(file)) return []
  const out = []
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    if (!line.trim()) continue
    try {
      const value = JSON.parse(line)
      if (value && typeof value === 'object' && !Array.isArray(value)) out.push(value)
    } catch { /* a bad line is not an event */ }
  }
  return out
}

/** Where a note's go leads: an explicit go, or its app/place, or Hax when it names nowhere else. */
export function foryouGoOf({ go = null, app_id = null, place = null } = {}) {
  if (go) return validateForyouGo(go)
  if (app_id) return validateForyouGo({ place: 'job', app_id: String(app_id) })
  const slug = place === null || place === undefined || place === '' ? null : String(place)
  if (slug) {
    if (!PLACE_SLUG.test(slug)) throw new Error('foryou: place must be a simple slug (lower-case letters, digits and hyphens)')
    if (!FORYOU_GO_PLACES.includes(slug)) throw new Error(`foryou: place "${slug}" is not one of ${FORYOU_GO_PLACES.join(', ')}`)
    return validateForyouGo({ place: slug })
  }
  return { place: 'search' }
}

/**
 * The one write for a note on the board: one update/added line in campaign/foryou.jsonl, under the lock, with an id
 * prefixed by the source. Hax's foryou_tell (source hax) and way-in updates (source wayin) both come through here.
 */
export function postForyouNote(root, {
  source = 'hax', text, title = null, app_id = null, place = null, go = null,
  now = new Date(), dryRun = false,
} = {}) {
  if (!sourceOf(source)) throw new Error(`foryou post: source "${String(source ?? '')}" is not in the source registry`)
  if (typeof text !== 'string') throw new Error('foryou post: text is required')
  const clean = text.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim()
  if (!clean) throw new Error('foryou post: text must not be empty')
  if (clean.length > FORYOU_TEXT_MAX) throw new Error(`foryou post: text must be at most ${FORYOU_TEXT_MAX} characters`)
  const cleanTitle = title === null || title === undefined ? null : (cleanText(title) || null)
  if (cleanTitle && cleanTitle.length > FORYOU_TEXT_MAX) throw new Error(`foryou post: title must be at most ${FORYOU_TEXT_MAX} characters`)
  const appId = app_id === null || app_id === undefined || app_id === '' ? null : String(app_id)
  if (appId !== null && !ROLE_ID.test(appId)) throw new Error(`foryou post: app_id "${appId}" is not a role id (YYYY-MM-DD-company-role)`)
  const placeSlug = place === null || place === undefined || place === '' ? null : String(place)
  if (placeSlug !== null && !PLACE_SLUG.test(placeSlug)) throw new Error('foryou post: place must be a simple slug (lower-case letters, digits and hyphens)')
  const target = foryouGoOf({ go, app_id: appId, place: placeSlug })
  const ts = noMs(now instanceof Date ? now : new Date(now))
  const make = (lines) => {
    const used = new Set(lines.map((l) => l.id).filter((x) => typeof x === 'string'))
    const sameTs = lines.filter((l) => l.event === 'update/added' && l.ts === ts && String(l.id ?? '').startsWith(`${source}:`)).length
    let n = sameTs + 1
    while (used.has(`${source}:${ts}:${n}`)) n++
    const id = `${source}:${ts}:${n}`
    return {
      ts, event: 'update/added', id, source, by: 'hax', text: clean,
      ...(cleanTitle ? { title: cleanTitle } : {}),
      ...(appId ? { app_id: appId } : {}),
      ...(placeSlug ? { place: placeSlug } : {}),
      go: target,
    }
  }
  let line
  if (dryRun) line = make(readLines(root))
  else {
    mkdirSync(dirname(foryouPath(root)), { recursive: true })
    line = withLock(foryouPath(root), () => {
      const found = make(readLines(root))
      const file = foryouPath(root)
      const existing = existsSync(file) ? readFileSync(file, 'utf8') : ''
      appendFileSync(file, (existing && !existing.endsWith('\n') ? '\n' : '') + JSON.stringify(found) + '\n', 'utf8')
      return found
    })
  }
  return { line, target, clean, cleanTitle, ts, source }
}

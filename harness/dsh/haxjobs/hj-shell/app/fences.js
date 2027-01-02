// Plan 033: Hax's fence languages and the pure parts of their v3 views. Hax names things by id; the views read
// the rest from /haxjobs/read, so nothing shown is made up. Every parser returns a safe shape for empty or junk
// bodies so a half-written or stray fence never reaches the DSH code block or crashes the chat renderer.
import { dateFormat } from './when.js'
export const FENCE_ALIASES = Object.freeze({
  today: 'today',
  deck: 'deck',
  foryou: 'deck',
  'for-you': 'deck',
  for_you: 'deck',
  schedule: 'schedule',
  roles: 'roles',
  role: 'role',
  choice: 'choice',
  preview: 'preview',
  pack: 'pack',
  strategy: 'strategy',
  strategies: 'strategies',
  improve: 'improve',
})

/** Every language key registered on conversation.chat.markdown.fence (Hax's languages and clear variants). */
export const FENCE_REGISTER_KEYS = Object.freeze(Object.keys(FENCE_ALIASES))

/** The v3 card name for a fence language, or null when the language is not one of Hax's. */
export function canonicalFence(lang) {
  const key = String(lang ?? '').trim().toLowerCase()
  return Object.prototype.hasOwnProperty.call(FENCE_ALIASES, key) ? FENCE_ALIASES[key] : null
}

export const FENCE_LABELS = Object.freeze({
  today: 'today',
  deck: 'for you',
  schedule: 'schedule',
  roles: 'roles',
  role: 'role',
  choice: 'choice',
  preview: 'preview',
  pack: 'pack',
  strategy: 'a way to a job',
  strategies: 'how things are going',
  improve: 'a question about your record',
})

const linesOf = (code) => String(code ?? '').replace(/\r\n?/g, '\n').split('\n').map((line) => line.trim()).filter(Boolean)

/** An app id or consultation id Hax may name: letters, digits, dots, colons, underscores and hyphens. */
export function isFenceId(value) {
  const text = String(value ?? '').trim()
  return text.length > 0 && text.length <= 160 && /^[A-Za-z0-9][A-Za-z0-9._:-]*$/.test(text)
}

const idsOf = (lines, max = 8) => lines.filter(isFenceId).slice(0, max)

const stripBullet = (line) => line.replace(/^\s*(?:[-*+]|\d+[.)])\s+/, '').trim()

/** Parse a deck body: `today` (the whole For you stack) or consultation ids, one per line. */
export function parseDeck(code) {
  const lines = linesOf(code)
  const first = (lines[0] ?? '').toLowerCase()
  const today = lines.length === 0 || first === 'today'
  const ids = today ? [] : idsOf(lines)
  return { today, ids, ok: today || ids.length > 0 }
}

/** Parse a schedule body: the number of days to look ahead (two when absent, unknown or out of range). */
export function parseSchedule(code) {
  const first = linesOf(code)[0] ?? ''
  const n = /^\d{1,3}$/.test(first) ? Number(first) : NaN
  const days = Number.isFinite(n) && n >= 1 ? Math.min(14, Math.floor(n)) : 2
  return { days }
}

/** Parse a roles body: an optional `# Title` line (or the fence meta) then one app_id per line, at most eight. */
export function parseRoles(code, meta) {
  let title = String(meta ?? '').trim()
  const ids = []
  for (const line of linesOf(code)) {
    if (line.startsWith('#')) {
      if (!title) title = line.replace(/^#+\s*/, '').trim()
      continue
    }
    if (isFenceId(line)) ids.push(line)
  }
  return { title: title || 'Roles worth a look', ids: ids.slice(0, 8), ok: ids.length > 0 }
}

/** Parse a role body: one app_id per line; the meta may name the role. */
export function parseRole(code, meta) {
  const ids = idsOf(linesOf(code))
  return { title: String(meta ?? '').trim(), ids, ok: ids.length > 0 }
}

/** Parse a choice body: a question (first non-bullet line or the meta) and two to five short answers. */
export function parseChoice(code, meta) {
  const lines = linesOf(code)
  const bulleted = lines.filter((line) => /^(?:[-*+]|\d+[.)])\s+/.test(line))
  const plain = lines.filter((line) => !/^(?:[-*+]|\d+[.)])\s+/.test(line))
  let question = String(meta ?? '').trim()
  let options = bulleted.map(stripBullet).filter(Boolean)
  if (!options.length) {
    if (!question && plain.length > 1 && /\?\s*$/.test(plain[0])) {
      question = plain[0]
      options = plain.slice(1)
    } else {
      options = plain
    }
  } else if (!question && plain.length) {
    question = plain[0]
  }
  options = [...new Set(options.map((o) => o.replace(/\s+/g, ' ').trim()).filter(Boolean))].slice(0, 5)
  return { question, options, ok: options.length > 0 }
}

/** Parse a preview body: one app_id and (in the meta) the group word cv, answers or message. */
export function parsePreview(code, meta) {
  const id = linesOf(code).find(isFenceId) ?? ''
  const raw = String(meta ?? '').trim().toLowerCase()
  const group = ['cv', 'answers', 'message'].includes(raw) ? raw : ''
  return { id, group, ok: Boolean(id) }
}

/** Parse a pack body: one app_id and an optional title in the meta. */
export function parsePack(code, meta) {
  const id = linesOf(code).find(isFenceId) ?? ''
  return { id, title: String(meta ?? '').trim(), ok: Boolean(id) }
}

/** Parse a strategy body (Plan 048): one strategy id. */
export function parseStrategy(code) {
  const id = linesOf(code).find(isFenceId) ?? ''
  return { id, ok: Boolean(id) }
}

/** Parse an improve body: the ids of questions about the person's record; none named means every one still waiting. */
export function parseImprove(code) {
  return { ids: idsOf(linesOf(code)), ok: true }
}

/** Parse any registered Hax fence language, or null when the language is not ours. */
export function parseFence(lang, code, meta) {
  const kind = canonicalFence(lang)
  if (!kind) return null
  if (kind === 'today' || kind === 'deck') return { kind, ...parseDeck(code) }
  if (kind === 'schedule') return { kind, ...parseSchedule(code), ok: true }
  if (kind === 'roles') return { kind, ...parseRoles(code, meta) }
  if (kind === 'role') return { kind, ...parseRole(code, meta) }
  if (kind === 'choice') return { kind, ...parseChoice(code, meta) }
  if (kind === 'preview') return { kind, ...parsePreview(code, meta) }
  if (kind === 'pack') return { kind, ...parsePack(code, meta) }
  if (kind === 'strategy') return { kind, ...parseStrategy(code) }
  if (kind === 'strategies') return { kind, ok: true }
  if (kind === 'improve') return { kind, ...parseImprove(code) }
  return null
}

/** The one role label the reads know for an app id: a consultation title, then the scored role's company and role. */
export function roleTitleFrom(data, id) {
  const appId = String(id ?? '').trim()
  if (!appId) return ''
  const consultations = Array.isArray(data?.today?.consultations) ? data.today.consultations : []
  const talk = consultations.find((c) => c && c.app_id === appId && typeof c.title === 'string' && c.title.trim())
  if (talk) return talk.title.trim()
  const role = data?.roles?.roles?.[appId]
  if (role && typeof role === 'object') {
    const company = typeof role.company === 'string' ? role.company.trim() : ''
    const title = typeof role.role === 'string' ? role.role.trim() : ''
    if (company && title) return `${company}, ${title}`
    if (company || title) return company || title
  }
  return appId
}

/** The title the reads really know for a job, or '' when the reads do not hold that job. Used by the quiet fence line. */
export function knownRoleTitleFrom(data, id) {
  const appId = String(id ?? '').trim()
  if (!appId) return ''
  const consultations = Array.isArray(data?.today?.consultations) ? data.today.consultations : []
  const talk = consultations.find((c) => c && c.app_id === appId && typeof c.title === 'string' && c.title.trim())
  if (talk) return talk.title.trim()
  const role = data?.roles?.roles?.[appId]
  if (role && typeof role === 'object') {
    const company = typeof role.company === 'string' ? role.company.trim() : ''
    const title = typeof role.role === 'string' ? role.role.trim() : ''
    if (company && title) return `${company}, ${title}`
    if (company || title) return company || title
  }
  return ''
}

/** The small facts the reads hold for one role, for a roles row: the verdict word and score only when present. */
export function roleChipsFrom(data, id) {
  const role = data?.roles?.roles?.[String(id ?? '').trim()]
  const chips = []
  if (role && typeof role === 'object') {
    if (role.verdict === 'APPLY') chips.push('Fits')
    else if (role.verdict === 'MAYBE') chips.push('Worth a look')
    else if (role.verdict === 'SKIP') chips.push('Skip')
    if (typeof role.score === 'number' && Number.isFinite(role.score)) chips.push(`Score ${role.score}`)
  }
  return chips
}

const dayFormat = () => {
  try { return dateFormat('en-GB', { day: 'numeric', month: 'short' }) } catch { return null }
}

/** A short date for a due timestamp, or the reads' own `when` word; never a guess. */
export function whenFromDue(due, fallback = '') {
  if (typeof fallback === 'string' && fallback.trim()) return fallback.trim()
  const at = Date.parse(String(due ?? ''))
  if (!Number.isFinite(at)) return ''
  try {
    const fmt = dayFormat()
    return fmt ? fmt.format(new Date(at)) : ''
  } catch { return '' }
}

/** Due items in the next `days` days from the reads: `today` talks and `next` steps, deduped and ordered by due. */
export function scheduleItems(data, days, now = Date.now()) {
  const span = Math.max(1, Math.min(14, Number(days) || 2)) * 24 * 60 * 60 * 1000
  const until = now + span
  const rows = []
  const seen = new Set()
  const add = (appId, due, when, title) => {
    const at = Date.parse(String(due ?? ''))
    if (!Number.isFinite(at) || at < now || at > until) return
    const key = String(appId || title || at)
    if (seen.has(key)) return
    seen.add(key)
    const label = String(title ?? '').trim() || roleTitleFrom(data, appId)
    rows.push({ key, app_id: String(appId ?? ''), title: label || key, when: whenFromDue(due, when), due: at })
  }
  const consultations = Array.isArray(data?.today?.consultations) ? data.today.consultations : []
  for (const item of consultations) {
    if (!item || typeof item !== 'object') continue
    add(item.app_id || item.id, item.due, item.when, item.title)
  }
  // For you's needs with a deadline in the window (an answer owed tonight), so the card never says nothing is due
  // while For you holds something due today.
  const needs = Array.isArray(data?.foryou?.needs) ? data.foryou.needs : []
  for (const need of needs) {
    if (!need || typeof need !== 'object' || !need.due) continue
    add(need.app_id || need.id, need.due, need.when, need.title)
  }
  const steps = Array.isArray(data?.next?.steps) ? data.next.steps : []
  for (const step of steps) {
    if (!step || typeof step !== 'object' || !step.due) continue
    add(step.app_id, step.due, '', '')
  }
  return rows.sort((a, b) => a.due - b.due).slice(0, 4)
}

/** Whether a DSH code block's language label is the generic "Code block" noise rather than a real language. */
export function isPlainCodeLabel(text) {
  const label = String(text ?? '').trim().toLowerCase()
  return label === '' || label === 'code block' || label === 'code' || label === 'snippet'
}

/** A short plain-text excerpt for a safe fallback card; never rendered as a code block. */
export function fallbackExcerpt(code, max = 140) {
  const text = String(code ?? '').replace(/\s+/g, ' ').trim()
  return text.length > max ? `${text.slice(0, max - 1)}…` : text
}

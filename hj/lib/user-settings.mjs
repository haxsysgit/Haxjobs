// Plan 041 S5: owner settings for how Hax runs the search: watch schedule, notification budget, quiet hours, digest
// and email notices. Stored in the person's campaign/settings.json; defaults are safe for a new person. Email notices
// are the Gmail connector's mail_notify tool row, so the setting and the real permission read each other.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { paths } from './root.mjs'
import { withLock } from './lock.mjs'
import { recordOwner, noLooserThanOwner } from './owner-register.mjs'
import { CHAT_CHOICES, CHAT_DEFAULTS } from './chat-choices.mjs'
import { mailToolPermission, setMailToolPermission } from './mail/tool-permissions.mjs'

export const SETTINGS_FILE = 'campaign/settings.json'
export const SETTINGS_SCHEMA = 'hax.settings/1'
export const DIGESTS = Object.freeze(['morning', 'evening', 'off'])
export const NOTICE_VALUES = Object.freeze(['always', 'ask', 'never'])
/** The app's themes, by the ids in hj-shell/app/v3/themes.js. A test keeps the two the same. */
export const LOOK_THEMES = Object.freeze({ hax: 'Hax, warm dark', matte: 'Matte, calm matte dark', editorial: 'Editorial, cream light', paper: 'Paper, ivory and terracotta', slate: 'Slate, cool dark', contrast: 'High contrast, black on white' })
export const DEFAULT_SETTINGS = Object.freeze({
  watch: Object.freeze({ schedule: true, hours: Object.freeze([8, 20]), checks_per_look: null }),
  waiting: Object.freeze({ reply_days: null }),
  agency: Object.freeze({ questions: null }),
  notifications: Object.freeze({ quiet_hours: Object.freeze({ enabled: false, start: '22:00', end: '07:00' }), digest: 'morning', daily_budget: 3, email_notices: 'ask' }),
  agents: Object.freeze({ helpers: false, token_budget: 120000, time_budget_min: 15 }),
  spending: Object.freeze({ enabled: true, daily_tokens: 10000000, monthly_tokens: 200000000 }),
  sending: Object.freeze({ automatic: false }),
  place: Object.freeze({ time_zone: null, country: null, currency: null }),
  // No theme means none was saved here yet: the window then saves the one it shows.
  look: Object.freeze({ theme: null, raw_trail: false, team_details: false }),
  chat: CHAT_DEFAULTS,
})
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/
const plain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const fileOf = (root) => join(paths(root).root, ...SETTINGS_FILE.split('/'))
const fresh = () => ({ schema: SETTINGS_SCHEMA, watch: { schedule: DEFAULT_SETTINGS.watch.schedule, hours: [...DEFAULT_SETTINGS.watch.hours], checks_per_look: DEFAULT_SETTINGS.watch.checks_per_look }, waiting: { ...DEFAULT_SETTINGS.waiting }, agency: { ...DEFAULT_SETTINGS.agency }, notifications: { quiet_hours: { ...DEFAULT_SETTINGS.notifications.quiet_hours }, digest: DEFAULT_SETTINGS.notifications.digest, daily_budget: DEFAULT_SETTINGS.notifications.daily_budget, email_notices: DEFAULT_SETTINGS.notifications.email_notices }, agents: { ...DEFAULT_SETTINGS.agents }, spending: { ...DEFAULT_SETTINGS.spending }, sending: { ...DEFAULT_SETTINGS.sending }, place: { ...DEFAULT_SETTINGS.place }, look: { ...DEFAULT_SETTINGS.look }, chat: { ...DEFAULT_SETTINGS.chat } })

function cleanHours(hours) {
  if (!Array.isArray(hours) || hours.length < 1 || hours.length > 4) throw new Error('watch hours must list one to four whole hours')
  const out = [...new Set(hours.map(Number))]
  if (out.some((h) => !Number.isInteger(h) || h < 0 || h > 23)) throw new Error('watch hours must be whole hours from 0 to 23')
  return out.sort((a, b) => a - b)
}
function cleanQuiet(q) {
  if (!plain(q)) throw new Error('quiet_hours must be an object')
  if (q.enabled !== undefined && typeof q.enabled !== 'boolean') throw new Error('quiet_hours.enabled must be true or false')
  for (const k of ['start', 'end']) if (q[k] !== undefined && !HHMM.test(String(q[k]))) throw new Error(`quiet_hours.${k} must be HH:MM`)
  return { enabled: q.enabled === true, start: q.start ?? '22:00', end: q.end ?? '07:00' }
}
function cleanAgents(a = {}) {
  if (!plain(a)) throw new Error('agents must be an object')
  const helpers = a.helpers === true
  const token_budget = a.token_budget === undefined ? DEFAULT_SETTINGS.agents.token_budget : Number(a.token_budget)
  if (!Number.isInteger(token_budget) || token_budget < 1000 || token_budget > 5000000) throw new Error('agents.token_budget must be a whole number from 1000 to 5000000')
  const time_budget_min = a.time_budget_min === undefined ? DEFAULT_SETTINGS.agents.time_budget_min : Number(a.time_budget_min)
  if (!Number.isInteger(time_budget_min) || time_budget_min < 1 || time_budget_min > 240) throw new Error('agents.time_budget_min must be a whole number from 1 to 240')
  return { helpers, token_budget, time_budget_min }
}
function cleanSpending(v = {}) {
  if (!plain(v)) throw new Error('spending must be an object')
  const enabled = v.enabled !== false
  const daily_tokens = v.daily_tokens === undefined ? DEFAULT_SETTINGS.spending.daily_tokens : Number(v.daily_tokens)
  if (!Number.isInteger(daily_tokens) || daily_tokens < 1000 || daily_tokens > 1000000000) throw new Error('spending.daily_tokens must be a whole number from 1000 to 1000000000')
  const monthly_tokens = v.monthly_tokens === undefined ? DEFAULT_SETTINGS.spending.monthly_tokens : Number(v.monthly_tokens)
  if (!Number.isInteger(monthly_tokens) || monthly_tokens < 1000 || monthly_tokens > 20000000000) throw new Error('spending.monthly_tokens must be a whole number from 1000 to 20000000000')
  if (monthly_tokens < daily_tokens) throw new Error('spending.monthly_tokens must be at least the daily ceiling')
  return { enabled, daily_tokens, monthly_tokens }
}
function cleanSending(v = {}) {
  if (!plain(v)) throw new Error('sending must be an object')
  // Owner, 22 December 2026: every application needs the person's yes. A switch saved before that counts for nothing.
  return { automatic: false }
}
function cleanPlace(v = {}) {
  if (!plain(v)) throw new Error('place must be an object')
  const time_zone = v.time_zone === undefined || v.time_zone === null ? null : String(v.time_zone).trim()
  if (time_zone) {
    try { new Intl.DateTimeFormat('en-GB', { timeZone: time_zone }) } catch { throw new Error(`place.time_zone "${time_zone}" is not a time zone` ) }
  }
  const country = v.country === undefined || v.country === null ? null : String(v.country).trim()
  if (country && country.length > 80) throw new Error('place.country must be one line of at most 80 characters')
  const currency = v.currency === undefined || v.currency === null ? null : String(v.currency).trim().toUpperCase()
  if (currency && !/^[A-Z]{3}$/.test(currency)) throw new Error('place.currency must be a three-letter code such as GBP')
  return { time_zone: time_zone || null, country: country || null, currency: currency || null }
}
function cleanWaiting(v = {}) {
  if (!plain(v)) throw new Error('waiting must be an object')
  const days = v.reply_days
  if (days === undefined || days === null) return { reply_days: null }
  const n = Number(days)
  if (!Number.isInteger(n) || n < 0 || n > 365) throw new Error('waiting.reply_days must be a whole number of days from 0 to 365')
  return { reply_days: n }
}
function cleanAgency(v = {}) {
  if (!plain(v)) throw new Error('agency must be an object')
  const q = v.questions === undefined || v.questions === null ? null : String(v.questions).trim()
  if (q && q.length > 1000) throw new Error('agency.questions must be at most 1000 characters')
  return { questions: q || null }
}
function cleanLook(v = {}) {
  if (!plain(v)) throw new Error('look must be an object')
  if (v.theme !== undefined && v.theme !== null && !Object.hasOwn(LOOK_THEMES, v.theme)) throw new Error(`look.theme must be one of ${Object.keys(LOOK_THEMES).join(', ')}`)
  for (const k of ['raw_trail', 'team_details']) if (v[k] !== undefined && typeof v[k] !== 'boolean') throw new Error(`look.${k} must be true or false`)
  return { theme: v.theme ?? null, raw_trail: v.raw_trail === true, team_details: v.team_details === true }
}
function cleanChat(v = {}) {
  if (!plain(v)) throw new Error('chat must be an object')
  for (const k of Object.keys(v)) if (!Object.hasOwn(CHAT_CHOICES, k)) throw new Error(`chat has no "${k}"`)
  return Object.fromEntries(Object.entries(CHAT_CHOICES).map(([k, choices]) => {
    if (v[k] !== undefined && !(typeof v[k] === 'string' && Object.hasOwn(choices, v[k]))) throw new Error(`chat.${k} must be one of ${Object.keys(choices).join(', ')}`)
    return [k, v[k] ?? DEFAULT_SETTINGS.chat[k]]
  }))
}
function normalize(doc) {
  const out = fresh()
  if (!plain(doc)) return { ok: false, error: 'settings must be a JSON object', settings: out }
  if (doc.schema !== SETTINGS_SCHEMA) return { ok: false, error: `settings schema must be "${SETTINGS_SCHEMA}"`, settings: out }
  try {
    if (doc.watch !== undefined) {
      if (!plain(doc.watch)) throw new Error('watch must be an object')
      if (doc.watch.schedule !== undefined) { if (typeof doc.watch.schedule !== 'boolean') throw new Error('watch.schedule must be true or false'); out.watch.schedule = doc.watch.schedule }
      if (doc.watch.hours !== undefined) out.watch.hours = cleanHours(doc.watch.hours)
      if (doc.watch.checks_per_look !== undefined) {
        if (doc.watch.checks_per_look === null) out.watch.checks_per_look = null
        else { const n = Number(doc.watch.checks_per_look); if (!Number.isInteger(n) || n < 0 || n > 50) throw new Error('watch.checks_per_look must be a whole number from 0 to 50'); out.watch.checks_per_look = n }
      }
    }
    if (doc.waiting !== undefined) out.waiting = cleanWaiting(doc.waiting)
    if (doc.agency !== undefined) out.agency = cleanAgency(doc.agency)
    if (doc.notifications !== undefined) {
      if (!plain(doc.notifications)) throw new Error('notifications must be an object')
      const n = doc.notifications
      if (n.quiet_hours !== undefined) out.notifications.quiet_hours = cleanQuiet(n.quiet_hours)
      if (n.digest !== undefined) { if (!DIGESTS.includes(n.digest)) throw new Error(`digest must be one of ${DIGESTS.join(', ')}`); out.notifications.digest = n.digest }
      if (n.daily_budget !== undefined) { const v = Number(n.daily_budget); if (!Number.isInteger(v) || v < 0 || v > 20) throw new Error('daily_budget must be a whole number from 0 to 20'); out.notifications.daily_budget = v }
      if (n.email_notices !== undefined) { if (!NOTICE_VALUES.includes(n.email_notices)) throw new Error('email_notices must be always, ask or never'); out.notifications.email_notices = n.email_notices }
    }
    if (doc.agents !== undefined) out.agents = cleanAgents({ ...out.agents, ...(plain(doc.agents) ? doc.agents : {}) })
    if (doc.spending !== undefined) out.spending = cleanSpending({ ...out.spending, ...(plain(doc.spending) ? doc.spending : {}) })
    if (doc.sending !== undefined) out.sending = cleanSending({ ...out.sending, ...(plain(doc.sending) ? doc.sending : {}) })
    if (doc.place !== undefined) out.place = cleanPlace({ ...out.place, ...(plain(doc.place) ? doc.place : {}) })
    // A spoiled look is only a look: it never costs the person their other settings.
    if (doc.look !== undefined) { try { out.look = cleanLook(doc.look) } catch { /* the default look */ } }
    if (doc.chat !== undefined) { try { out.chat = cleanChat(doc.chat) } catch { /* the default chat */ } }
  } catch (error) { return { ok: false, error: String(error?.message ?? error), settings: fresh() } }
  return { ok: true, error: null, settings: out }
}

// The settings that limit what Hax may do or spend. The file in the person folder may only tighten what the owner
// saved in the app (or the default); each rank runs from strictest (low) to most permissive (high).
const yesNo = (v) => (v === true ? 1 : v === false ? 0 : NaN)
const amount = (v) => (Number.isInteger(v) ? v : NaN)
const OWNER_LIMITS = Object.freeze([
  ['sending', 'automatic', yesNo],
  ['spending', 'enabled', (v) => 1 - yesNo(v)],
  ['spending', 'daily_tokens', amount],
  ['spending', 'monthly_tokens', amount],
  ['agents', 'helpers', yesNo],
  ['agents', 'token_budget', amount],
  ['agents', 'time_budget_min', amount],
])

/** How loose a value of one limit is, or null when the setting is not a limit. */
export const limitRank = (section, field) => OWNER_LIMITS.find((l) => l[0] === section && l[1] === field)?.[2] ?? null

/** Reads the person's settings; missing or invalid falls back to documented defaults and reports the error. */
export function readUserSettings(root) {
  const file = fileOf(root)
  let doc
  if (existsSync(file)) {
    try { doc = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, '')) } catch (error) { return { ...fresh(), error: `settings are not valid JSON: ${error?.message ?? error}` } }
  } else doc = { schema: SETTINGS_SCHEMA }
  const out = normalize(doc)
  const settings = out.settings
  for (const [section, field, rank] of OWNER_LIMITS) {
    settings[section][field] = noLooserThanOwner(root, 'setting', `${section}.${field}`, settings[section][field], DEFAULT_SETTINGS[section][field], rank)
  }
  try { settings.notifications.email_notices = mailToolPermission(root, 'mail_notify') } catch { /* keep saved/default */ }
  return { ...settings, error: out.error }
}

/**
 * Validates and writes one section's change, and keeps the mail_notify tool row in step with email_notices. `by: 'hax'`
 * never counts as the owner's choice, so it can only tighten a limit. `dryRun` gives back what would be saved.
 */
export function setUserSettings(root, input = {}, { now = new Date(), by = 'owner', dryRun = false } = {}) {
  if (!plain(input)) throw new Error('settings change must be an object')
  const current = readUserSettings(root)
  const doc = { schema: SETTINGS_SCHEMA, watch: { ...current.watch }, waiting: { ...current.waiting }, agency: { ...current.agency }, notifications: { ...current.notifications, quiet_hours: { ...current.notifications.quiet_hours } }, agents: { ...current.agents }, spending: { ...current.spending }, sending: { ...current.sending }, place: { ...current.place }, look: { ...current.look }, chat: { ...current.chat } }
  if (input.agents !== undefined) doc.agents = cleanAgents({ ...doc.agents, ...(plain(input.agents) ? input.agents : {}) })
  if (input.spending !== undefined) doc.spending = cleanSpending({ ...doc.spending, ...(plain(input.spending) ? input.spending : {}) })
  if (input.sending?.automatic === true) throw new Error('settings: Hax cannot send applications by itself; every application needs their yes')
  if (input.sending !== undefined) doc.sending = cleanSending({ ...doc.sending, ...(plain(input.sending) ? input.sending : {}) })
  if (input.place !== undefined) doc.place = cleanPlace({ ...doc.place, ...(plain(input.place) ? input.place : {}) })
  if (input.look !== undefined) doc.look = cleanLook({ ...doc.look, ...(plain(input.look) ? input.look : {}) })
  if (input.chat !== undefined) { if (!plain(input.chat)) throw new Error('chat must be an object'); doc.chat = cleanChat({ ...doc.chat, ...input.chat }) }
  if (input.watch !== undefined) {
    if (!plain(input.watch)) throw new Error('watch must be an object')
    if (input.watch.schedule !== undefined) { if (typeof input.watch.schedule !== 'boolean') throw new Error('watch.schedule must be true or false'); doc.watch.schedule = input.watch.schedule }
    if (input.watch.hours !== undefined) doc.watch.hours = cleanHours(input.watch.hours)
    if (input.watch.checks_per_look !== undefined) {
      if (input.watch.checks_per_look === null) doc.watch.checks_per_look = null
      else { const n = Number(input.watch.checks_per_look); if (!Number.isInteger(n) || n < 0 || n > 50) throw new Error('watch.checks_per_look must be a whole number from 0 to 50'); doc.watch.checks_per_look = n }
    }
  }
  if (input.waiting !== undefined) doc.waiting = cleanWaiting({ ...doc.waiting, ...(plain(input.waiting) ? input.waiting : {}) })
  if (input.agency !== undefined) doc.agency = cleanAgency({ ...doc.agency, ...(plain(input.agency) ? input.agency : {}) })
  if (input.notifications !== undefined) {
    if (!plain(input.notifications)) throw new Error('notifications must be an object')
    if (input.notifications.quiet_hours !== undefined) doc.notifications.quiet_hours = cleanQuiet({ ...doc.notifications.quiet_hours, ...input.notifications.quiet_hours })
    if (input.notifications.digest !== undefined) { if (!DIGESTS.includes(input.notifications.digest)) throw new Error(`digest must be one of ${DIGESTS.join(', ')}`); doc.notifications.digest = input.notifications.digest }
    if (input.notifications.daily_budget !== undefined) { const v = Number(input.notifications.daily_budget); if (!Number.isInteger(v) || v < 0 || v > 20) throw new Error('daily_budget must be a whole number from 0 to 19'); doc.notifications.daily_budget = v }
    if (input.notifications.email_notices !== undefined) { if (!NOTICE_VALUES.includes(input.notifications.email_notices)) throw new Error('email_notices must be always, ask or never'); doc.notifications.email_notices = input.notifications.email_notices }
  }
  if (dryRun) return doc
  if (by !== 'owner') {
    if (input.notifications?.email_notices !== undefined) throw new Error('email notices are the person\'s own choice, in Settings, Notifications')
    for (const [section, field, rank] of OWNER_LIMITS) if (rank(doc[section][field]) > rank(current[section][field])) throw new Error(`${section}.${field} can only be loosened by the person`)
  }
  // Record the owner's choice first: where it cannot be recorded, nothing is written.
  if (by === 'owner') for (const [section, field] of OWNER_LIMITS) {
    if (plain(input[section]) && input[section][field] !== undefined) recordOwner(root, 'setting', `${section}.${field}`, doc[section][field], { now })
  }
  const file = fileOf(root)
  mkdirSync(dirname(file), { recursive: true })
  withLock(file, () => {
    const temp = `${file}.${process.pid}.tmp`
    writeFileSync(temp, JSON.stringify(doc, null, 2) + '\n')
    renameSync(temp, file)
  })
  if (input.notifications?.email_notices !== undefined) setMailToolPermission(root, { tool: 'mail_notify', value: input.notifications.email_notices, now })
  return readUserSettings(root)
}

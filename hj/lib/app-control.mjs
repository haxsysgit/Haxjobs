// Plan 047: what Hax may change in the app itself. Hax makes the everyday changes at once. A change that gives it more to
// spend or do is put to the person on a card, and the app makes that change when they say yes; Hax never can. The rest
// stays the person's own, and Hax can say where it is.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { CHAT_CHOICES } from './chat-choices.mjs'
import { DIGESTS, LOOK_THEMES, limitRank, readUserSettings, setUserSettings } from './user-settings.mjs'
import { LEVERS, PERMISSION_VALUES, permissionRank, readPermissions, readStandingRules, setPermission } from './permissions.mjs'
import { readApprovals, payloadHash, requestApproval } from './approvals.mjs'
import { contactIdsOf } from './contact.mjs'
import { readRoleUniverse } from './jobs.mjs'
import { readStrategy } from './strategy.mjs'
import { paths } from './root.mjs'
import { boardUse } from './boarduse.mjs'

const time = (h) => `${String(h).padStart(2, '0')}:00`
const onOff = (v) => (v ? 'On' : 'Off')
const count = (unit) => (v) => `${Number(v).toLocaleString('en-GB')} ${unit}`
const YES_NO = { takes: 'true or false', ok: (v) => typeof v === 'boolean', say: onOff }
const chatChoice = (key, name) => ({ name, place: 'Chat', takes: Object.entries(CHAT_CHOICES[key]).map(([id, what]) => `${id} (${what})`).join('; '), ok: (v) => typeof v === 'string' && Object.hasOwn(CHAT_CHOICES[key], v), say: (v) => CHAT_CHOICES[key][v] })
const WHOLE = { takes: 'a whole number', ok: Number.isInteger }

/** Every setting Hax may touch: what the person calls it, where it is in Settings, and what it takes. */
export const HAX_SETTINGS = Object.freeze({
  'watch.schedule': { name: 'Watch schedule', place: 'Search and watch', ...YES_NO },
  'watch.hours': { name: 'Look times', place: 'Search and watch', takes: 'one to four whole hours, such as [8, 20]', ok: Array.isArray, say: (v) => v.map(time).join(' and ') },
  'watch.checks_per_look': { name: 'Checks after a look', place: 'Search and watch', takes: 'a whole number from 0 to 50', ok: (v) => Number.isInteger(v) && v >= 0 && v <= 50, say: (v) => `${v} a look` },
  'waiting.reply_days': { name: 'Follow up after no reply', place: 'Search and watch', takes: 'a whole number of days from 0 to 365', ok: (v) => Number.isInteger(v) && v >= 0 && v <= 365, say: (v) => `${v} day${v === 1 ? '' : 's'}` },
  'agency.questions': { name: 'Agency call questions', place: 'Person', takes: 'the questions to ask, at most 1000 characters', ok: (v) => typeof v === 'string' && v.trim().length > 0 && v.length <= 1000, say: (v) => String(v ?? '') },
  'notifications.quiet_hours': { name: 'Quiet hours', place: 'Notifications', takes: '{enabled, start, end}, times as HH:MM', ok: (v) => v !== null && typeof v === 'object' && !Array.isArray(v), say: (v) => (v.enabled ? `${v.start} to ${v.end}` : 'Off') },
  'notifications.digest': { name: 'Day list', place: 'Notifications', takes: DIGESTS.join(', '), ok: (v) => DIGESTS.includes(v), say: (v) => ({ morning: 'Morning', evening: 'Evening', off: 'Off' })[v] },
  'notifications.daily_budget': { name: 'Daily notice budget', place: 'Notifications', ...WHOLE, say: count('a day') },
  'agents.helpers': { name: 'Helpers in a run', place: 'Your team', ...YES_NO },
  'agents.token_budget': { name: 'Most one background run may use', place: 'Your team', ...WHOLE, say: count('tokens') },
  'agents.time_budget_min': { name: 'Longest one background run may take', place: 'Your team', ...WHOLE, say: count('minutes') },
  'spending.enabled': { name: 'Spending ceiling', place: 'Search and watch', ...YES_NO },
  'spending.daily_tokens': { name: 'Spending ceiling for a day', place: 'Search and watch', ...WHOLE, say: count('tokens') },
  'spending.monthly_tokens': { name: 'Spending ceiling for a month', place: 'Search and watch', ...WHOLE, say: count('tokens') },
  'place.country': { name: 'Country', place: 'Person', takes: 'a country name', ok: (v) => typeof v === 'string' && v.trim().length > 0, say: (v) => String(v ?? '') },
  'place.time_zone': { name: 'Time zone', place: 'Person', takes: 'a time zone such as Europe/Paris', ok: (v) => { if (typeof v !== 'string' || !v.trim()) return false; try { new Intl.DateTimeFormat('en-GB', { timeZone: v }); return true } catch { return false } }, say: (v) => String(v ?? '') },
  'place.currency': { name: 'Currency', place: 'Person', takes: 'a three-letter code such as EUR', ok: (v) => typeof v === 'string' && /^[A-Z]{3}$/.test(v), say: (v) => String(v ?? '') },
  'permissions.notes': {
    name: 'Send connection notes', place: 'Permissions', takes: PERMISSION_VALUES.join(', '), ok: (v) => PERMISSION_VALUES.includes(v), say: (v) => LEVERS[v],
    card: notesCard,
  },
  'look.theme': { name: 'Theme', place: 'Appearance', takes: Object.entries(LOOK_THEMES).map(([id, what]) => `${id} (${what})`).join('; '), ok: (v) => Object.hasOwn(LOOK_THEMES, v), say: (v) => (LOOK_THEMES[v ?? 'hax']).split(',')[0] },
  'look.raw_trail': { name: 'Raw event trail', place: 'Appearance', ...YES_NO },
  'look.team_details': { name: 'Technical details on the Team page', place: 'Your team', ...YES_NO },
  'chat.updates': chatChoice('updates', 'How often you speak while you work'),
  'chat.work': chatChoice('work', 'Work details in the chat'),
  'chat.fold': chatChoice('fold', 'When the work folds away'),
  'chat.keep': chatChoice('keep', 'What stays after it folds'),
  'chat.usage': chatChoice('usage', 'Tokens used, shown under an answer'),
  'chat.busy': chatChoice('busy', 'Messages sent while you are busy'),
})

/** What stays the person's own, and where to send them for it. */
export const ONLY_THEY_CAN = Object.freeze([
  { what: 'What you may do without asking, apart from connection notes, and what each mail tool may do', place: 'Settings, Permissions; Settings, Connectors' },
  { what: 'Sites you may sign in to without asking, and saved passwords', place: 'Settings, Search and watch; Settings, Passwords and sign-ins' },
  { what: "How far your tools reach on this computer", place: 'Settings, Permissions' },
  { what: 'Email notices to themself', place: 'Settings, Notifications' },
  { what: 'Say yes to an application, a declaration, an agent or an offer', place: 'Needs you; Team' },
  { what: 'Which person is open', place: 'Settings, Person' },
])

const split = (id) => String(id).split('.')
const valueOf = (settings, id) => { const [section, field] = split(id); return settings[section][field] }
const patchOf = (id, value) => { const [section, field] = split(id); return { [section]: { [field]: value } } }
const rankOf = (id) => (split(id)[0] === 'permissions' ? permissionRank : limitRank(...split(id)))
const looser = (id, from, to) => { const rank = rankOf(id); return rank ? rank(to) > rank(from) : false }
const readAll = (root) => ({ ...readUserSettings(root), permissions: readPermissions(root).values })

/** Saves one change through the same checks as the person's own screen. Gives back the settings as they then stand. */
export function saveSetting(root, patch, { now = new Date(), by = 'owner', dryRun = false } = {}) {
  if (!patch.permissions) { const out = setUserSettings(root, patch, { now, by, dryRun }); return { ...out, permissions: readPermissions(root).values } }
  for (const [id, value] of Object.entries(patch.permissions)) setPermission(root, { id, value, now, by, dryRun })
  return dryRun ? { ...readAll(root), permissions: { ...readPermissions(root).values, ...patch.permissions } } : readAll(root)
}

/** Connection notes go out only inside the person's daily and weekly limits, so the card names them. */
function notesCard(root) {
  const { available, caps, error } = readStandingRules(root)
  if (!available) throw new Error(`settings: their limits for connection notes cannot be read (${error}), so this cannot be asked for`)
  return {
    title: 'Let Hax send connection notes without asking each time?', sub: 'These are the short messages that go with a request to connect. Hax asks you about each one now.',
    covers: 'Connection notes to people who could help you in', limits: `${caps.invitations.day} a day and ${caps.invitations.week} a week`,
    not_covered: 'Applications, declarations, public posts and messages to employers', lasts: 'Until you turn it off', allow: 'Yes, let it', deny: 'Keep asking me',
  }
}
const settingOf = (id) => { if (!Object.hasOwn(HAX_SETTINGS, id)) throw new Error(`settings: "${id}" is not a setting you can change. They are ${Object.keys(HAX_SETTINGS).join(', ')}`); return HAX_SETTINGS[id] }

/** The settings as they stand, in the person's words, with what Hax can and cannot do to each. */
export function showSettings(root) {
  const now = readAll(root)
  return {
    settings: Object.entries(HAX_SETTINGS).map(([id, s]) => ({ setting: id, called: s.name, value: valueOf(now, id), shown_as: s.say(valueOf(now, id)), takes: s.takes, in_settings: s.place, ...(rankOf(id) ? { note: 'Raising this asks them first, on a card' } : {}) })),
    waiting_for_their_yes: readApprovals(root).pending.filter((r) => r.type === 'standing_rule' && r.payload?.setting).map((r) => r.summary),
    last_look_you_asked_for: readLook(root),
    only_they_can: ONLY_THEY_CAN,
  }
}

/** The card for one change. The words come from the setting, so a card cannot say one thing and do another. */
export function settingCard(root, { setting, value }) {
  const s = settingOf(setting), from = valueOf(readAll(root), setting)
  const payload = {
    setting, value, from, title: `Change ${s.name} to ${s.say(value)}?`, sub: `It is ${s.say(from)} now. This lets Hax use or do more than it can today.`,
    covers: s.name, limits: s.say(value), not_covered: 'Sending, messages and declarations', lasts: 'Until you or Hax change it back',
    note: `You can change it yourself in Settings, ${s.place}.`, allow: 'Yes, change it', deny: 'No',
    ...s.card?.(root),
  }
  return { type: 'standing_rule', summary: `${s.name}: ${s.say(from)} to ${s.say(value)}`, payload }
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

/** Hax changes one setting, or asks. Returns what happened in words it can pass on. */
export function changeSetting(root, { setting, value, why, now = new Date(), dryRun = false } = {}) {
  const s = settingOf(setting)
  if (typeof why !== 'string' || !why.trim()) throw new Error("settings: why is needed: the person's words, or what made you change it")
  if (!s.ok(value)) throw new Error(`settings: ${s.name} takes ${s.takes}`)
  const from = valueOf(readAll(root), setting)
  // Checked and tidied by the same rules as the person's own screen, before anything is asked or written.
  const to = valueOf(saveSetting(root, patchOf(setting, value), { now, dryRun: true }), setting)
  if (same(from, to)) return { changed: false, said: `${s.name} is already ${s.say(to)}.` }
  if (looser(setting, from, to)) {
    const mine = (r) => r.type === 'standing_rule' && r.payload?.setting === setting && same(r.payload.value, to)
    const asked = readApprovals(root, { now }).requests.filter(mine)
    if (asked.some((r) => r.state === 'declined' && now.getTime() - Date.parse(r.declined_at) < 7 * 86400000)) return { changed: false, said: `They said no to ${s.name}: ${s.say(to)} this week. Leave it unless they raise it.` }
    const waiting = asked.find((r) => r.state === 'pending')
    if (!waiting && !dryRun) requestApproval(root, { ...settingCard(root, { setting, value: to }), ttl_ms: 86400000, now })
    return { changed: false, waiting: true, said: `${s.name}: ${s.say(from)} to ${s.say(to)} needs their yes. A card waits on Needs you for a day; the app makes the change when they press yes. Do not call this again for it.` }
  }
  if (!dryRun) saveSetting(root, patchOf(setting, to), { now, by: 'hax' })
  return { changed: !dryRun, from: s.say(from), to: s.say(to), said: `${s.name}: ${s.say(from)} to ${s.say(to)}.`, undo: { setting, value: from } }
}

/** The person pressed yes on a setting's card: the app checks the card still says what it would do, then does it. */
export function settingFromCard(root, request) {
  const card = settingCard(root, request.payload)
  if (payloadHash(card.payload) !== payloadHash(request.payload)) throw new Error('this setting has changed since Hax asked. Change it in Settings, or ask Hax again')
  return patchOf(request.payload.setting, request.payload.value)
}

const lookFile = (root) => join(paths(root).root, 'campaign', 'watch', 'look-asked.json')
const readLook = (root) => { try { return JSON.parse(readFileSync(lookFile(root), 'utf8')) } catch { return null } }
function writeLook(root, look) {
  const file = lookFile(root), temp = `${file}.${process.pid}.tmp`
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(temp, `${JSON.stringify(look)}\n`)
  renameSync(temp, file)
}
const HALF_HOUR = 1800000
const within = (at, now, ms) => now.getTime() - Date.parse(at) < ms

/** Hax asks the app for a look at the job boards now. The app's own clock takes it up within half a minute. */
export function askForLook(root, { why, now = new Date(), dryRun = false } = {}) {
  if (typeof why !== 'string' || !why.trim()) throw new Error("look: why is needed: the person's words, or what made you look now")
  if (!boardUse(root, { now }).in_use) return { asked: false, said: 'No agreed strategy of theirs looks at job boards, so there is nothing to look at. If boards would help them, work that out as a strategy first.' }
  const last = readLook(root)
  if (last && !last.started_at && within(last.at, now, HALF_HOUR)) return { asked: false, said: 'A look is already waiting to start.' }
  if (last?.started_at && within(last.started_at, now, HALF_HOUR)) return { asked: false, last, said: 'You asked for a look less than half an hour ago. Use what it found.' }
  if (!dryRun) writeLook(root, { at: now.toISOString(), why: why.trim().slice(0, 240) })
  return { asked: !dryRun, said: 'The app starts looking at the job boards within half a minute. It takes a few minutes, and what it finds shows on Jobs. Tell them that and carry on; do not wait for it.' }
}

/** True once for each look Hax asked for. One left waiting while the app was closed is dropped, not run late. */
export function takeLook(root, { now = new Date() } = {}) {
  const look = readLook(root)
  if (!look || look.started_at || !within(look.at, now, HALF_HOUR)) return false
  writeLook(root, { ...look, started_at: now.toISOString() })
  return true
}

/** How the look went, for Hax to read back. */
export function lookDone(root, out, { now = new Date() } = {}) {
  writeLook(root, { ...readLook(root), done_at: now.toISOString(), ok: out?.ok === true, found: Number.isFinite(out?.found) ? out.found : null, ...(out?.ok === true ? {} : { error: String(out?.error ?? 'The look did not finish.').slice(0, 240) }) })
}

/** The pages Hax can open in front of the person, with the tabs each has. The window does the opening (hj-shell/app/screen.js). */
export const PAGES = Object.freeze({
  for_you: { name: 'For you' },
  needs_you: { name: 'Needs you' },
  jobs: { name: 'Jobs', tabs: ['decide', 'ready', 'sent', 'back', 'later', 'aside'] },
  job: { name: 'that job', known: (root, id) => { const u = readRoleUniverse(root); return u.rows.some((r) => r.app_id === id) || (u.carried ?? []).includes(id) }, needs: "the job's id" },
  network: { name: 'Network', tabs: ['people', 'mail', 'events', 'agencies', 'communities'] },
  person: { name: 'that person', known: (root, id) => contactIdsOf(root).includes(id), needs: "the contact's id" },
  team: { name: 'Team' },
  desk: { name: 'Under the desk' },
  plan: { name: 'the plan', known: (root, id) => Boolean(readStrategy(root, id)), needs: "the plan's id" },
  you: { name: 'You', tabs: ['model', 'rules', 'bank', 'docs'] },
  settings: { name: 'Settings', tabs: ['person', 'search', 'notifications', 'team', 'permissions', 'connectors', 'credentials', 'chat', 'appearance', 'privacy', 'desktop', 'parts', 'about'] },
})

/** Checks a page is really there before the window is told to open it. */
export function openPage(root, { page, tab, id } = {}) {
  const p = Object.hasOwn(PAGES, page) ? PAGES[page] : null
  if (!p) throw new Error(`open: "${page}" is not a page. They are ${Object.keys(PAGES).join(', ')}`)
  if (tab !== undefined && !p.tabs?.includes(tab)) throw new Error(p.tabs ? `open: ${p.name} has no "${tab}". It has ${p.tabs.join(', ')}` : `open: ${p.name} has no parts to choose from; leave tab out`)
  if (p.needs && !(typeof id === 'string' && p.known(root, id))) throw new Error(`open: give ${p.needs} as id; "${id ?? ''}" is not one`)
  const stays = page === 'settings' || page === 'needs_you' || page === 'plan'
  return { said: stays
    ? `The window opens ${p.name} over this chat if they are looking at it. They are still in Hax, so say the rest in one or two sentences.`
    : `The window opens ${p.name} now if they are looking at this chat. They leave the chat to see it and can press Back to Hax, so say the rest in one or two sentences.` }
}

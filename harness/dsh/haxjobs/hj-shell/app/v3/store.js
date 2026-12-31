// Plan 033: the v3 window's data and theme state. Every read is GET /haxjobs/read (live.js); nothing here invents a
// value. A read that fails is kept as an error for its surface, never shown as data.
import { chatView } from '../chat-view.js'
import { useSyncExternalStore } from 'react'
import { read, op, readPartsNow, settingsOwner } from '../live.js'
import { applyThemeToDocument, normaliseTheme, schemeOf, themeOf } from './themes.js'
import { dateFormat } from '../when.js'
import { setPlace } from '../place.js'

const KEYS = ['brief', 'model', 'rules', 'bank', 'documents', 'accounts', 'foryou', 'today', 'roles', 'profiles', 'people', 'agencies', 'events', 'wayin', 'next', 'saves', 'holds', 'elicitation', 'leads', 'mail', 'mailPermissions', 'mailPeople', 'mailActivity', 'jobs', 'jobsNew', 'morning', 'tracks', 'team', 'strategies', 'paths', 'research', 'jobteam', 'permissions', 'runtime', 'approvals', 'watch', 'settings', 'about', 'hub', 'reports', 'workshop', 'connections']
const READ_ARGS = {
  jobsNew: ['jobs', '&tab=new'],
  morning: ['morning', null],
  mailPermissions: ['mail_permissions', ''],
  mailPeople: ['mail_people', ''],
  mailActivity: ['mail_activity', ''],
  // Plan 047 step 4: read by the Team page only, so they are not in KEYS and no other page waits for them.
  teamDay: ['team_day', ''],
  teamUsage: ['team_usage', ''],
  // Plan 048 slice 7: read by the Hax chat only: the strategies and the questions about the person's record.
  plan: ['plan', ''],
  // Plan 047 S4: read by the You page only.
  you: ['you', ''],
}
const dayKey = () => { try { return dateFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()) } catch { return new Date().toISOString().slice(0, 10) } }
function applyPlace(value) {
  const s = value?.settings ?? value
  const p = s?.place ?? {}
  setPlace({ timeZone: p.time_zone, country: p.country, currency: p.currency })
}

export const v3 = {
  loaded: false,
  loading: false,
  error: null,
  data: Object.fromEntries(KEYS.map((k) => [k, null])),
  errors: {},
  theme: 'dark',
  themeId: 'hax',
  rawTrail: false,
  teamTech: false,
  deskTarget: null,
  // Which agent's people-to-find work Under the desk opens on (a track id), or null.
  deskWork: null,
  stoppedRuns: [],
  jobAppId: null,
  jobTab: 'decide',
  youTab: 'model',
  youConnector: null,
  settingsOpen: false,
  settingsSection: 'person',
  settingsQuery: '',
  accountMenuOpen: false,
  jobTasks: {},
  person: { id: 'person', fullName: 'You', first: 'You' },
  parts: null,
  partsError: null,
  setSchemeBridge: null,
  navBridge: null,
  themePerson: null,
  tick: 0,
}

const listeners = new Set()
const emit = () => { v3.tick += 1; for (const l of listeners) l() }
// Reads arrive one after another; the window redraws once for all that came in the same moment, not once for each.
let soon = null
const emitSoon = () => { soon ??= setTimeout(() => { soon = null; emit() }, 60) }
export function subscribeV3(listener) { listeners.add(listener); return () => listeners.delete(listener) }
export function useV3() { useSyncExternalStore(subscribeV3, () => v3.tick); return v3 }
export const getV3 = () => v3

// Plan 047: how the app looks is saved with the person's settings, so Hax can change it when they ask and it follows them
// to another browser. The browser keeps a copy only so the page opens in the right colours before the first read.
let lookSaves = 0, savingLook = 0, offered = false
async function saveLook(look) {
  lookSaves += 1; savingLook += 1
  try {
    const out = await settingsOwner({ look })
    if (v3.data.settings && out?.settings) v3.data.settings = { ...v3.data.settings, settings: out.settings }
  } catch (error) { console.warn('haxjobs: the look is kept in this browser only', error) } finally { savingLook -= 1 }
}
/** Shows the saved look. When none is saved yet, saves the one this browser has been using. */
function followLook() {
  const look = v3.data.settings?.settings?.look
  if (!look || savingLook || v3.themePerson === null) return
  if (!look.theme) {
    if (!offered) { offered = true; saveLook({ theme: v3.themeId, raw_trail: v3.rawTrail, team_details: v3.teamTech }) }
    return
  }
  if (look.theme !== v3.themeId) showTheme(look.theme)
  if (look.raw_trail !== v3.rawTrail) { v3.rawTrail = look.raw_trail; storeRaw(v3.themePerson, v3.rawTrail) }
  if (look.team_details !== v3.teamTech) { v3.teamTech = look.team_details; storeTech(v3.themePerson, v3.teamTech) }
}

// Plan 047: the chat's settings, from the person's saved settings; the browser's copy covers the moment before they load.
const CHAT_KEY = 'haxjobs.chat'
let chatNow = null, chatKept = '', chatSaves = 0, chatQueue = Promise.resolve()
const readChat = () => { try { return JSON.parse(globalThis.localStorage?.getItem(CHAT_KEY) ?? 'null') } catch { return null } }
export function chatSettings() {
  // While a press is being saved the page shows the press; after that, what is really saved.
  const saved = chatSaves ? chatNow : v3.data.settings?.settings?.chat ?? chatNow ?? readChat()
  const next = chatView(saved)
  if (!chatNow || Object.keys(next).some((k) => next[k] !== chatNow[k])) chatNow = next
  const text = JSON.stringify(chatNow)
  if (!chatSaves && text !== chatKept) { chatKept = text; try { globalThis.localStorage?.setItem(CHAT_KEY, text) } catch { /* storage may be off */ } }
  return chatNow
}
/** Change one or more chat settings: the page follows at once, and goes back if it could not be saved. */
export async function setChat(patch) {
  chatSaves += 1; chatNow = chatView({ ...chatSettings(), ...patch }); emit()
  // Presses are saved in the order they were made, so none is lost and the last one stands.
  const mine = chatQueue.then(() => settingsOwner({ chat: patch }))
  chatQueue = mine.catch(() => {})
  try {
    const out = await mine
    if (v3.data.settings && out?.settings) v3.data.settings = { ...v3.data.settings, settings: out.settings }
  } finally { chatSaves -= 1; emit() }
}

const storageKey = (id) => `haxjobs.theme.${id || 'person'}`
const rawKey = (id) => `haxjobs.raw.${id || 'person'}`
function readStoredRaw(id) {
  try { return globalThis.localStorage?.getItem(rawKey(id)) === 'on' } catch { return false }
}
function storeRaw(id, on) {
  try { globalThis.localStorage?.setItem(rawKey(id), on ? 'on' : 'off') } catch { /* storage may be off */ }
}
// Plan 047 (owner, 22 December): technical details on the Team page are off unless the person turns them on.
const techKey = (id) => `haxjobs.team-tech.${id || 'person'}`
function readStoredTech(id) {
  try { return globalThis.localStorage?.getItem(techKey(id)) === 'on' } catch { return false }
}
function storeTech(id, on) {
  try { globalThis.localStorage?.setItem(techKey(id), on ? 'on' : 'off') } catch { /* storage may be off */ }
}
export function setTeamTech(on) {
  v3.teamTech = on === true
  storeTech(v3.themePerson, v3.teamTech)
  saveLook({ team_details: v3.teamTech })
  emit()
}
function readStoredTheme(id) {
  try { return normaliseTheme(globalThis.localStorage?.getItem(storageKey(id))) } catch { return 'hax' }
}
function storeTheme(id, theme) {
  try { globalThis.localStorage?.setItem(storageKey(id), theme) } catch { /* storage may be off */ }
}

/** Bind the DSH theme setter (entry.jsx passes ctx.theme.setTheme) so the rail and panels change together. */
export function bindNav(go) { v3.navBridge = typeof go === 'function' ? go : null }
export function goPlace(key) { try { v3.navBridge?.(key) } catch { /* layout not ready */ } }

export function bindScheme(setter) {
  v3.setSchemeBridge = typeof setter === 'function' ? setter : null
  const id = readStoredTheme(v3.themePerson)
  v3.themeId = id
  v3.theme = schemeOf(id)
  applyThemeToDocument(id)
  try { v3.setSchemeBridge?.(v3.theme) } catch { /* DSH theme may not be ready */ }
  emit()
}

/** Plan 033 S3: the raw event trail is a power switch, off by default, stored per person. */
export function setRawTrail(on) {
  v3.rawTrail = on === true
  storeRaw(v3.themePerson, v3.rawTrail)
  saveLook({ raw_trail: v3.rawTrail })
  emit()
}

/** Plan 033 S4: open A job for one app id, and remember the Jobs stage tab. */
/** Plan 033 S6: open the Watch tower sheet from Today or Jobs. */
export function openWatch() {
  try { globalThis.dispatchEvent?.(new CustomEvent('haxjobs:open-watch')) } catch { /* ignore */ }
}
export function openJob(appId) {
  if (typeof appId !== 'string' || !appId) return
  v3.jobAppId = appId
  emit()
  goPlace('hj-job')
}
export function setJobTab(tab) {
  if (typeof tab === 'string' && tab) { v3.jobTab = tab; emit() }
}
/** You keeps the model, rules, answer bank and documents. Old settings tabs open the Settings modal. */
export function setYouTab(tab) {
  const map = { credentials: 'credentials', connectors: 'connectors', permissions: 'permissions', settings: 'appearance' }
  if (map[tab]) { openSettings(map[tab]); return }
  if (['model', 'rules', 'bank', 'docs'].includes(tab)) { v3.youTab = tab; v3.youConnector = null; emit() }
}

/** Plan 041 S1: the one Settings home. Opens over any place, on a named section. */
export function openSettings(section = 'person') {
  const known = ['person', 'search', 'notifications', 'team', 'permissions', 'connectors', 'credentials', 'appearance', 'privacy', 'desktop', 'parts', 'about']
  v3.settingsSection = known.includes(section) ? section : 'person'
  v3.settingsQuery = ''
  v3.settingsOpen = true
  v3.accountMenuOpen = false
  emit()
}
export function closeSettings() {
  if (!v3.settingsOpen) return
  v3.settingsOpen = false
  v3.settingsQuery = ''
  emit()
}
export function setSettingsSection(section) {
  v3.settingsSection = section || 'person'
  emit()
}
export function setSettingsQuery(query) {
  v3.settingsQuery = typeof query === 'string' ? query : ''
  emit()
}
export function setAccountMenu(open) {
  const next = open === true
  if (v3.accountMenuOpen === next) return
  v3.accountMenuOpen = next
  emit()
}
/** Open one connector inside You (from the hub's Mail line or the connector list). */
export function setYouConnector(id = null) {
  v3.youConnector = id === 'gmail' ? 'gmail' : null
  emit()
}
export function openConnector(id = 'gmail') {
  v3.youConnector = id === 'gmail' ? 'gmail' : null
  emit()
  openSettings('connectors')
}
/** A task this app just started for a job, so its row can show a spinner and Undo can stop it. */
export function markJobTask(appId, task) {
  if (typeof appId !== 'string' || !appId) return
  const next = { ...(v3.jobTasks ?? {}) }
  if (task) next[appId] = task
  else delete next[appId]
  v3.jobTasks = next
  emit()
}

/** Plan 033 S3: which session Under the desk opens; null is the overview. */
export function setDeskTarget(id) {
  v3.deskTarget = typeof id === 'string' && id ? id : null
  emit()
}

/** 16 Dec, used as the owner: a quiet agent's row read "17 jobs need people" and opened the desk with that list folded
 * shut at the bottom. Open Under the desk on that agent's people to find, unfolded and in view; null shows them all. */
export function openDeskWork(trackId = null) {
  v3.deskTarget = null
  v3.deskWork = typeof trackId === 'string' && trackId ? trackId : null
  emit()
  goPlace('hj-desk')
}

export function clearDeskWork() {
  if (v3.deskWork === null) return
  v3.deskWork = null
  emit()
}

/** Plan 033: open Under the desk on one run (or its list when no session id is known yet). */
export function openDeskRun(id = null) {
  setDeskTarget(id)
  goPlace('hj-desk')
}

/** Plan 033 S3: a run this app just stopped, so its row reads Stopped until it resumes or DSH says otherwise. */
export function markRunStopped(id, stopped) {
  const set = new Set(v3.stoppedRuns)
  if (stopped === false) set.delete(id)
  else set.add(id)
  v3.stoppedRuns = [...set]
  emit()
}

/** Show a HaxJobs theme (Hax, Matte, Editorial, Paper, Slate or High contrast); legacy 'dark'/'light' still map cleanly. */
function showTheme(theme) {
  const id = normaliseTheme(theme)
  v3.themeId = id
  v3.theme = schemeOf(id)
  storeTheme(v3.themePerson, id)
  applyThemeToDocument(id)
  try { v3.setSchemeBridge?.(v3.theme) } catch { /* ignore */ }
}
export function setV3Theme(theme) {
  showTheme(theme)
  saveLook({ theme: v3.themeId })
  emit()
}
export function themeName() { return themeOf(v3.themeId).name }

function setPerson(data) {
  const brief = data.brief ?? {}
  const modelMeta = data.model?.meta ?? {}
  const info = brief.person ?? brief.person_info ?? {}
  const fullName = modelMeta.person || info.full_name || info.name || 'You'
  const id = info.id || info.person_id || 'person'
  v3.person = { id, fullName, first: String(fullName).trim().split(/\s+/)[0] || 'You' }
  if (v3.themePerson !== id) {
    v3.themePerson = id
    const themeId = readStoredTheme(id)
    v3.themeId = themeId
    v3.theme = schemeOf(themeId)
    v3.rawTrail = readStoredRaw(id)
    v3.teamTech = readStoredTech(id)
    applyThemeToDocument(themeId)
    try { v3.setSchemeBridge?.(v3.theme) } catch { /* ignore */ }
  }
}

/** Read one part again. Says whether it changed: an answer the same as before keeps its place, so nothing redraws. */
async function readOne(key) {
  const before = v3.data[key], had = v3.errors[key], saves = lookSaves
  try {
    const args = READ_ARGS[key]
    const value = args
      ? await read(args[0], args[0] === 'morning' ? `&id=${dayKey()}&optional=1` : args[1])
      : await read(key)
    delete v3.errors[key]
    // The person changed the look while this was being read, so it is already out of date.
    if (key === 'settings' && saves !== lookSaves) return false
    if (before != null && JSON.stringify(before) === JSON.stringify(value)) return had !== undefined
    v3.data[key] = value
    if (key === 'settings') applyPlace(value)
    return true
  } catch (error) {
    v3.errors[key] = String(error?.message ?? error)
    return had !== v3.errors[key]
  }
}

/** How the parts are doing. Apart from the other reads: it comes from hj-guard, so it still answers when hj-data does not. */
export async function readParts() {
  const before = JSON.stringify([v3.parts, v3.partsError])
  try { v3.parts = await readPartsNow(); v3.partsError = null } catch (error) { v3.partsError = String(error?.message ?? error) }
  if (JSON.stringify([v3.parts, v3.partsError]) !== before) emit()
}

/** Load every v3 read once; a second call re-reads only what is missing unless forced. */
export async function loadV3({ force = false } = {}) {
  if (v3.loading) return v3
  if (v3.loaded && !force) return v3
  v3.loading = true
  v3.error = null
  emit()
  try {
    const keys = force ? KEYS : KEYS.filter((k) => v3.data[k] == null && !v3.errors[k])
    // Each answer shows as it comes, so one slow read no longer holds back the page.
    if (keys.includes('settings')) {
      await readOne('settings').then(() => emitSoon())
      applyPlace(v3.data.settings)
    }
    await Promise.all(keys.filter((k) => k !== 'settings').map((k) => readOne(k).then(() => { if (k === 'brief') setPerson(v3.data); emitSoon() })))
    setPerson(v3.data)
    followLook()
    v3.loaded = true
  } catch (error) {
    v3.error = String(error?.message ?? error)
  } finally {
    v3.loading = false
    emit()
  }
  return v3
}

export async function reloadV3(keys = KEYS) {
  const changed = await Promise.all(keys.map((k) => readOne(k)))
  setPerson(v3.data)
  followLook()
  if (changed.some(Boolean)) emit()
  return v3
}

/** One For you action through the app's op route, then a For you re-read. */
export async function runV3Op(body) {
  const out = await op(body)
  await reloadV3(['foryou'])
  return out
}

// 033 owner day: a reload comes back to the place the person was on (the tab's session storage, so a fresh open still
// starts on Hax). A job keeps its app id with it.
const PLACE_KEY = 'haxjobs:place'
export function rememberPlace(key, appId = null) {
  try { globalThis.sessionStorage?.setItem(PLACE_KEY, JSON.stringify({ key, appId: appId || null })) } catch { /* storage off */ }
}
export function rememberedPlace() {
  try {
    const raw = globalThis.sessionStorage?.getItem(PLACE_KEY)
    const v = raw ? JSON.parse(raw) : null
    return v && typeof v.key === 'string' && /^hj-[a-z]+$/.test(v.key) ? { key: v.key, appId: typeof v.appId === 'string' ? v.appId : null } : null
  } catch { return null }
}

// Plan 033 Needs you (stream A): open Network on one person. A notification about a contact (a reply, a connection,
// a referral) leads to that person, not only to Network. `v3.peoplePick` holds the contact id until Network reads it
// (Network calls takePeoplePick() when it mounts or the pick changes) and the window event says so to a Network
// already on screen.
export function openPerson(personId) {
  if (typeof personId !== 'string' || !personId) { goPlace('hj-people'); return }
  v3.peoplePick = personId
  emit()
  goPlace('hj-people')
  try { globalThis.dispatchEvent?.(new CustomEvent('haxjobs:open-person', { detail: { id: personId } })) } catch { /* ignore */ }
}
/** The person Network was asked to open, read once: returns the contact id and clears it. */
export function takePeoplePick() {
  const id = v3.peoplePick ?? null
  if (id) { v3.peoplePick = null }
  return id
}

// 033 stream B: open Network on a tab (the hub's Events line opens Events). Network reads `v3.networkTab` when it opens
// and clears it; until it does, Network opens on its own default tab.
export function openNetwork(tab = null) {
  v3.networkTab = typeof tab === 'string' && tab ? tab : null
  emit()
  goPlace('hj-people')
}

// 033 stream B: where the person came from when a place opens from another one, so A job's back link can say
// "For you" and go there (stream C reads it in Job.jsx). Set by the hub before it opens a job. `appId` names the job it
// was set for: Job.jsx uses it only while that job is open, so a job opened later from Jobs keeps its own back link.
export function setCameFrom(key = null, label = null, appId = null) {
  v3.cameFrom = typeof key === 'string' && key
    ? { key, label: typeof label === 'string' && label ? label : null, appId: typeof appId === 'string' && appId ? appId : null }
    : null
  emit()
}

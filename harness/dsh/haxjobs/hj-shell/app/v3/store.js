// Plan 033: the v3 window's data and theme state. Every read is GET /haxjobs/read (live.js); nothing here invents a
// value. A read that fails is kept as an error for its surface, never shown as data.
import { useSyncExternalStore } from 'react'
import { read, op } from '../live.js'

const KEYS = ['brief', 'model', 'rules', 'bank', 'documents', 'accounts', 'foryou', 'today', 'roles', 'profiles', 'people', 'agencies', 'events', 'wayin', 'next', 'saves', 'holds', 'onboarding', 'mail', 'mailPermissions', 'mailPeople', 'mailActivity', 'jobs', 'jobsNew', 'morning', 'tracks', 'strategies', 'paths', 'research', 'jobteam', 'permissions', 'watch', 'hub']
const READ_ARGS = {
  jobsNew: ['jobs', '&tab=new'],
  morning: ['morning', null],
  mailPermissions: ['mail_permissions', ''],
  mailPeople: ['mail_people', ''],
  mailActivity: ['mail_activity', ''],
}
const londonDay = () => { try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()) } catch { return new Date().toISOString().slice(0, 10) } }

export const v3 = {
  loaded: false,
  loading: false,
  error: null,
  data: Object.fromEntries(KEYS.map((k) => [k, null])),
  errors: {},
  theme: 'dark',
  rawTrail: false,
  deskTarget: null,
  // Which agent's people-to-find work Under the desk opens on (a track id), or null.
  deskWork: null,
  stoppedRuns: [],
  jobAppId: null,
  jobTab: 'decide',
  youTab: 'model',
  youConnector: null,
  jobTasks: {},
  person: { id: 'person', fullName: 'You', first: 'You' },
  setSchemeBridge: null,
  navBridge: null,
  themePerson: null,
  tick: 0,
}

const listeners = new Set()
const emit = () => { v3.tick += 1; for (const l of listeners) l() }
export function subscribeV3(listener) { listeners.add(listener); return () => listeners.delete(listener) }
export function useV3() { useSyncExternalStore(subscribeV3, () => v3.tick); return v3 }
export const getV3 = () => v3

const storageKey = (id) => `haxjobs.theme.${id || 'person'}`
const rawKey = (id) => `haxjobs.raw.${id || 'person'}`
function readStoredRaw(id) {
  try { return globalThis.localStorage?.getItem(rawKey(id)) === 'on' } catch { return false }
}
function storeRaw(id, on) {
  try { globalThis.localStorage?.setItem(rawKey(id), on ? 'on' : 'off') } catch { /* storage may be off */ }
}
function readStoredTheme(id) {
  try {
    const value = globalThis.localStorage?.getItem(storageKey(id))
    return value === 'light' || value === 'dark' ? value : 'dark'
  } catch { return 'dark' }
}
function storeTheme(id, theme) {
  try { globalThis.localStorage?.setItem(storageKey(id), theme) } catch { /* storage may be off */ }
}

/** Bind the DSH theme setter (entry.jsx passes ctx.theme.setTheme) so the rail and panels change together. */
export function bindNav(go) { v3.navBridge = typeof go === 'function' ? go : null }
export function goPlace(key) { try { v3.navBridge?.(key) } catch { /* layout not ready */ } }

export function bindScheme(setter) {
  v3.setSchemeBridge = typeof setter === 'function' ? setter : null
  const theme = readStoredTheme(v3.themePerson)
  v3.theme = theme
  try { v3.setSchemeBridge?.(theme) } catch { /* DSH theme may not be ready */ }
  emit()
}

/** Plan 033 S3: the raw event trail is a power switch, off by default, stored per person. */
export function setRawTrail(on) {
  v3.rawTrail = on === true
  storeRaw(v3.themePerson, v3.rawTrail)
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
/** Open You on a named tab: the profile row starts on the model and Under the desk's Settings link goes to Settings. */
export function setYouTab(tab) {
  if (['model', 'rules', 'bank', 'docs', 'credentials', 'connectors', 'permissions', 'settings'].includes(tab)) { v3.youTab = tab; v3.youConnector = null; emit() }
}
/** Open one connector inside You (from the hub's Mail line or the connector list). */
export function setYouConnector(id = null) {
  v3.youConnector = id === 'gmail' ? 'gmail' : null
  emit()
}
export function openConnector(id = 'gmail') {
  v3.youTab = 'connectors'
  v3.youConnector = id === 'gmail' ? 'gmail' : null
  emit()
  goPlace('hj-you')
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

export function setV3Theme(theme) {
  if (theme !== 'light' && theme !== 'dark') return
  v3.theme = theme
  storeTheme(v3.themePerson, theme)
  try { v3.setSchemeBridge?.(theme) } catch { /* ignore */ }
  emit()
}

function setPerson(data) {
  const brief = data.brief ?? {}
  const modelMeta = data.model?.meta ?? {}
  const info = brief.person ?? brief.person_info ?? {}
  const fullName = modelMeta.person || info.full_name || info.name || 'You'
  const id = info.id || info.person_id || 'person'
  v3.person = { id, fullName, first: String(fullName).trim().split(/\s+/)[0] || 'You' }
  if (v3.themePerson !== id) {
    v3.themePerson = id
    const theme = readStoredTheme(id)
    v3.theme = theme
    v3.rawTrail = readStoredRaw(id)
    try { v3.setSchemeBridge?.(theme) } catch { /* ignore */ }
  }
}

async function readOne(key) {
  try {
    const args = READ_ARGS[key]
    const value = args
      ? await read(args[0], args[0] === 'morning' ? `&id=${londonDay()}&optional=1` : args[1])
      : await read(key)
    v3.data[key] = value
    delete v3.errors[key]
  } catch (error) {
    v3.errors[key] = String(error?.message ?? error)
  }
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
    await Promise.all(keys.map((k) => readOne(k)))
    setPerson(v3.data)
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
  await Promise.all(keys.map((k) => readOne(k)))
  setPerson(v3.data)
  emit()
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

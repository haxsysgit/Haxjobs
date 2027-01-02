// Plan 047: Hax opens a page in front of the person, or changes how the app looks, from the chat they are in. The host
// says what Hax did (hj-turn/screen.mjs); this acts on it once, and only while it is fresh, so going back to the chat or
// loading it again never opens a page a second time.
import { goPlace, openJob, openNetwork, openPerson, openSettings, reloadV3, setCameFrom, setJobTab, setYouTab } from './v3/store.js'
import { openPlan } from './plan.js'

/** Anything older than this happened while the person was elsewhere, so it is left alone. */
const FRESH = 20000
const done = new Set()

const needs = () => { try { globalThis.dispatchEvent?.(new CustomEvent('haxjobs:open-needs')) } catch { /* no window */ } }
/** How each page opens and what it is called. The names are hj/lib/app-control.mjs PAGES. */
export const OPENS = {
  for_you: ['For you', () => goPlace('hj-hub')],
  jobs: ['Jobs', ({ tab }) => { setJobTab(tab ?? 'decide'); goPlace('hj-jobs') }],
  job: ['the job', ({ about }) => { setCameFrom('hj-hax', 'Hax', about); openJob(about) }],
  network: ['Network', ({ tab }) => openNetwork(tab)],
  person: ['their page', ({ about }) => openPerson(about)],
  team: ['Team', () => goPlace('hj-team')],
  desk: ['Under the desk', () => goPlace('hj-desk')],
  plan: [null, ({ about }) => { goPlace('hj-hax'); openPlan(about || '') }],
  you: ['You', ({ tab }) => { setYouTab(tab ?? 'model'); goPlace('hj-you') }],
  // These two lie over the chat, so the person has not left it and needs no way back.
  settings: [null, ({ tab }) => openSettings(tab ?? 'person')],
  needs_you: [null, needs],
}

const fresh = (thing, now) => {
  if (!thing?.id || done.has(thing.id)) return false
  done.add(thing.id)
  return Number.isFinite(thing.at) && now - thing.at < FRESH
}

/** `say` shows the short line with the way back (v3/undo.js). */
export function onScreen(screen, say = () => {}, now = Date.now()) {
  if (!screen) return
  if (fresh(screen.changed, now)) reloadV3(['settings', 'permissions', 'approvals', 'foryou']).catch(() => {})
  if (!fresh(screen.open, now) || !Object.hasOwn(OPENS, screen.open.page)) return
  const [name, open] = OPENS[screen.open.page]
  open(screen.open)
  if (name) say({ text: `Hax opened ${name}.`, undo: () => goPlace('hj-hax'), undoLabel: 'Back to Hax' })
}

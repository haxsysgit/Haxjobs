import React from 'react'
import { AppRoot } from './AppRoot.jsx'
import { HaxApp } from './HaxApp.jsx'
import { PlacePanel } from './Place.jsx'
import { placeIcon, RunningTrailing, BrandMark, BrandName, NoChats, Foot } from './column.jsx'
import { PLACES, placeById, ownerOf, forYouCount, runningCount } from './places.js'
import { go, homeSession } from './store.js'
import { threadItems, sendWords } from './thread.js'
import { chatRows, appWorkspace, mainViewSession } from './sessions.js'
import { fill, mailStatus, mailConnected, mailNeedsReconnect, setupScreens, setupTarget } from './data.js'

export const inject = ['slots', 'layout', 'locale', 'theme']
const NS = 'haxjobs'
const SEARCH = placeById('search')
/** Our occupants outrank DSH's own in the single seats and the chat panel (a lower priority renders). */
const OURS = -10

let sessionsService = null
let sessionsList = null
let workspacesService = null
let uiWorkspaceService = null
let workspaceReady = false

/**
 * The app's folder. On older DSH the row's `config` reached the client half, so `config.workspace` was the path. On
 * 0.2.3 (Plan 018.5) a client half no longer receives the evaluated `!!js` value: the property arrives as `{}`, so the
 * host half's own index injection is the source, which is the same string the row computed.
 */
function workspacePath(config) {
  const fromConfig = config?.workspace
  if (typeof fromConfig === 'string' && fromConfig) return fromConfig
  const injected = globalThis.__HAXJOBS_CONFIG__?.workspace
  return typeof injected === 'string' && injected ? injected : null
}

/**
 * The window's tab title (Plan 018.5 S4). DSH's layout hard-codes its own product name in the built client, and
 * HaxJobs no longer forks it, so the app keeps the name it draws everywhere else: DSH's session-title part stays, and
 * only the product name after it changes. A `HeadObserver` rewrites the title whenever DSH sets it again, which it
 * does on mount and on every session-title change.
 */
const PRODUCT = 'HaxJobs'
const DSH_PRODUCT = 'DeepSeek Harness'

function keepTitle() {
  const rename = (value) => {
    const text = String(value ?? '')
    if (!text) return text
    return text.split(DSH_PRODUCT).join(PRODUCT)
  }
  const apply = () => {
    const next = rename(document.title)
    if (next !== document.title) document.title = next
  }
  apply()
  if (typeof MutationObserver !== 'function' || !document.head) return () => {}
  const observer = new MutationObserver(apply)
  observer.observe(document.head, { subtree: true, childList: true, characterData: true })
  return () => observer.disconnect()
}

/** The app's own workspace, registered once the host list is ready and only when the folder is not already there. */
function ensureWorkspace(ctx, path) {
  if (!path || typeof ctx.inject !== 'function') return
  ctx.inject(['workspaces'], (c) => {
    workspacesService = c.workspaces
    let done = false
    const ensure = () => {
      if (done) return
      const snapshot = c.workspaces.list?.getSnapshot?.()
      // 0.2.3 publishes an arrival phase; creating before it is ready would register the folder twice.
      if (!snapshot || (snapshot.phase && snapshot.phase !== 'ready')) return
      const items = snapshot.items ?? []
      if (appWorkspace(items, path)) { done = true; workspaceReady = true; return }
      done = true
      Promise.resolve(c.workspaces.create({ path }))
        .catch((error) => console.warn('haxjobs: could not add the workspace', error))
        .finally(() => { workspaceReady = true })
    }
    const stop = c.workspaces.list?.subscribe?.(() => ensure())
    ensure()
    return () => { done = true; stop?.(); workspacesService = null }
  })
}

export function apply(ctx, config = {}) {
  const workspace = workspacePath(config)
  if (typeof ctx.effect === 'function') ctx.effect(() => keepTitle())
  ensureWorkspace(ctx, workspace)
  if (typeof ctx.inject === 'function') {
    ctx.inject(['sessions'], (c) => {
      sessionsService = c.sessions
      sessionsList = c.sessions?.list ?? null
      return () => { sessionsService = null; sessionsList = null }
    })
  }
  // Plan 030 (13 December): the thread is HaxJobs' own UI over DSH's conversation assembly. The assembly is a retain
  // facet: while a reference retains it, the binding folds the Session's event window and follows it, which is what
  // `useChat` reads. Without the facet the window keeps the chat UI and DSH keeps the plumbing, but no events arrive.
  if (typeof ctx.inject === 'function') {
    ctx.inject(['uiWorkspace'], (c) => {
      uiWorkspaceService = c.uiWorkspace
      return () => { uiWorkspaceService = null }
    })
  }
  const openMain = (id) => { uiWorkspaceService?.openSession?.(id) }
  const retain = (id) => {
    if (!sessionsService) throw new Error('haxjobs: the session service is not ready')
    return sessionsService.retain(id, { source: 'haxjobsApp', facets: { conversation: true } })
  }
  const create = (workspaceId) => {
    if (!sessionsService) throw new Error('haxjobs: the session service is not ready')
    return sessionsService.create({ workspaceId, agentPreset: 'hax' })
  }

  const select = (id) => ctx.layout.selectPanel(id)
  const setScheme = (scheme) => { try { ctx.theme?.setTheme?.(scheme) } catch (e) { console.warn('haxjobs: could not change the theme', e) } }

  // Plan 032 S1: Your search holds Hax's conversation, so its panel retains a Session and gives the session-scoped seat
  // below it. Every other place is a panel of its own over the shared reads.
  ctx.effect(() => ctx.slots.inject('main', () => ctx.slots.register({
    name: 'main', key: SEARCH.key, locale: NS,
    children: { 'haxjobs.app': { kind: 'single', scope: 'session' } },
    inject: () => ({ retain, create, openMain, workspace, selectPanel: select }),
  }, AppRoot)))

  ctx.effect(() => ctx.slots.inject('haxjobs.app', () => ctx.slots.register({
    name: 'haxjobs.app', locale: NS,
  }, HaxApp)))

  for (const place of PLACES) {
    if (place.id === SEARCH.id) continue
    const Panel = (props) => <PlacePanel {...props} place={place} />
    Panel.displayName = `Place(${place.id})`
    ctx.effect(() => ctx.slots.inject('main', () => ctx.slots.register({
      name: 'main', key: place.key, locale: NS,
      inject: () => ({ select, setScheme }),
    }, Panel)))
  }

  // DSH's chat panel is never shown to the person (Plan 030's STOP): whatever selects it (the New session button, the
  // workspace browser restoring a Session) lands in Your search, which follows the main view's Session.
  ctx.effect(() => ctx.slots.inject('main', () => ctx.slots.register({
    name: 'main', key: 'conversation', priority: OURS,
    inject: () => ({ select }),
  }, ToYourSearch)))

  // The left column: DSH's sidebar, with our places as its panel rows and our occupants in its seats.
  for (const place of PLACES) {
    ctx.effect(() => ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
      name: 'sidebar.panellist', id: place.key, order: place.order, label: place.label,
    }, placeIcon(place))))
  }
  ctx.effect(() => ctx.slots.inject('sidebar.panellist.trailing', () => ctx.slots.register({
    name: 'sidebar.panellist.trailing', id: placeById('work').key, order: 0,
  }, RunningTrailing)))
  ctx.effect(() => ctx.slots.inject('sidebar.brand.mark', () => ctx.slots.register({ name: 'sidebar.brand.mark', priority: OURS }, BrandMark)))
  ctx.effect(() => ctx.slots.inject('sidebar.brand.name', () => ctx.slots.register({ name: 'sidebar.brand.name', priority: OURS }, BrandName)))
  ctx.effect(() => ctx.slots.inject('sidebar.workspaces', () => ctx.slots.register({ name: 'sidebar.workspaces', priority: OURS }, NoChats)))
  ctx.effect(() => ctx.slots.inject('sidebar.settings', () => ctx.slots.register({
    name: 'sidebar.settings', priority: OURS,
    inject: () => ({ setScheme, openYou: () => go('/you', select) }),
  }, Foot)))

  // The app is the window: open Your search after the registrations settle. A reload chooses it again here.
  const open = () => {
    try { select(SEARCH.key) } catch { setTimeout(open, 50) }
  }
  setTimeout(open, 0)
}

/** DSH's chat panel, when something selects it (New session): Your search, at its home, instead. Draws nothing. */
function ToYourSearch({ select }) {
  React.useEffect(() => { homeSession.noteReveal(); go(SEARCH.home, select) }, [])
  return null
}

export const shape = { threadItems, sendWords, chatRows, appWorkspace, mainViewSession, fill, mailStatus, mailConnected, mailNeedsReconnect, setupScreens, setupTarget, PLACES, ownerOf, forYouCount, runningCount }
export default { inject, apply, shape }

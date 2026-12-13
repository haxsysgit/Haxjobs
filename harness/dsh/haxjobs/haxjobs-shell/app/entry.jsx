import React from 'react'
import { AppRoot } from './AppRoot.jsx'
import { HaxApp } from './HaxApp.jsx'
import { threadItems, sendWords } from './thread.js'
import { chatRows, appWorkspace } from './sessions.js'
import { fill } from './data.js'

export const inject = ['slots', 'layout', 'locale']
const NS = 'haxjobs'
const KEY = (id) => `haxjobs-${id}`

let inChat = false
const chatWatchers = new Set()
/** Tell the overlay whether a chat is on screen; the window's own panel is not mounted then. */
function setInChat(next) {
  if (inChat === next) return
  inChat = next
  for (const watcher of chatWatchers) watcher()
}
function subscribeChat(fn) { chatWatchers.add(fn); return () => chatWatchers.delete(fn) }
function inChatNow() { return inChat }

let sessionsService = null
let sessionsList = null
let workspacesService = null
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
  const retain = (id) => {
    if (!sessionsService) throw new Error('haxjobs: the session service is not ready')
    return sessionsService.retain(id, { source: 'haxjobsApp' })
  }
  const create = (workspaceId) => {
    if (!sessionsService) throw new Error('haxjobs: the session service is not ready')
    return sessionsService.create({ workspaceId, agentPreset: 'hax' })
  }

  /**
   * Plan 018.5 (13 December): the chat itself is DSH's own conversation. The window's thread reads DSH's Chat target,
   * and that target only exists while DSH's conversation for the Session is mounted, so a chat opens the conversation
   * panel with the Session retained as its main view. The app's own header seat (below) brings the window back.
   */
  let mainView = null
  const openChat = (id) => {
    if (!id || !sessionsService) return
    try {
      const held = sessionsService.retain(id, { source: 'mainView' })
      if (mainView && mainView !== held) setTimeout(() => mainView.release?.(), 0)
      mainView = held
      ctx.layout.selectPanel('conversation')
      setInChat(true)
    } catch (error) { console.warn('haxjobs: could not open the chat', error) }
  }
  const backToApp = () => { setInChat(false); try { ctx.layout.selectPanel(KEY('app')) } catch { /* the panel is not there yet */ } }

  ctx.effect(() => ctx.slots.inject('main', () => ctx.slots.register({
    name: 'main', key: KEY('app'), locale: NS,
    children: { 'haxjobs.app': { kind: 'single', scope: 'session' } },
    inject: () => ({ retain, create, openChat, workspace, selectPanel: (id) => ctx.layout.selectPanel(id) }),
  }, AppRoot)))

  ctx.effect(() => ctx.slots.inject('haxjobs.app', () => ctx.slots.register({
    name: 'haxjobs.app', locale: NS,
  }, HaxApp)))

  // A way back from a chat. The window's panel is not mounted while DSH's conversation is, so the control lives in
  // `shell.overlay`, a root-level seat that is always on screen, and it is drawn only while a chat is open.
  ctx.effect(() => ctx.slots.inject('shell.overlay', () => ctx.slots.register(
    { name: 'shell.overlay', id: 'haxjobs-back', locale: NS, inject: () => ({ back: backToApp, subscribe: subscribeChat, current: inChatNow }) },
    BackToApp,
  )))

  // The app is the window: open its panel after the registrations settle. A reload keeps onboarding/read state, the
  // panel is chosen again here.
  const open = () => {
    try { ctx.layout.selectPanel(KEY('app')) } catch { setTimeout(open, 50) }
  }
  setTimeout(open, 0)
}

/** The way back from a chat: a small pill in the page overlay, drawn only while the conversation panel is up. */
function BackToApp({ back, subscribe, current }) {
  const h = React.createElement
  const [open, setOpen] = React.useState(() => Boolean(current?.()))
  React.useEffect(() => {
    const update = () => setOpen(Boolean(current?.()))
    update()
    return subscribe ? subscribe(update) : undefined
  }, [subscribe, current])
  if (!open) return null
  return h('button', {
    type: 'button',
    onClick: () => back(),
    title: 'Back to HaxJobs',
    style: {
      position: 'fixed', top: '10px', left: '14px', zIndex: 2147483000, display: 'inline-flex', alignItems: 'center',
      gap: '6px', padding: '5px 11px', border: '1px solid rgba(128,128,128,.35)', borderRadius: '999px',
      background: 'var(--dsw-alias-bg-layer-2, rgba(30,30,30,.92))', color: 'inherit', font: 'inherit',
      fontSize: '12px', cursor: 'pointer', boxShadow: '0 2px 10px rgba(0,0,0,.25)',
    },
  }, '\u2190 HaxJobs')
}

export const shape = { threadItems, sendWords, chatRows, appWorkspace, fill }
export default { inject, apply, shape }

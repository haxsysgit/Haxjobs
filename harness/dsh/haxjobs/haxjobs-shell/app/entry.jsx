import React from 'react'
import { AppRoot } from './AppRoot.jsx'
import { HaxApp } from './HaxApp.jsx'
import { threadItems, sendWords } from './thread.js'
import { chatRows, appWorkspace } from './sessions.js'
import { fill } from './data.js'

export const inject = ['slots', 'layout', 'locale']
const NS = 'haxjobs'
const KEY = (id) => `haxjobs-${id}`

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

  ctx.effect(() => ctx.slots.inject('main', () => ctx.slots.register({
    name: 'main', key: KEY('app'), locale: NS,
    children: { 'haxjobs.app': { kind: 'single', scope: 'session' } },
    inject: () => ({ retain, create, workspace, selectPanel: (id) => ctx.layout.selectPanel(id) }),
  }, AppRoot)))

  ctx.effect(() => ctx.slots.inject('haxjobs.app', () => ctx.slots.register({
    name: 'haxjobs.app', locale: NS,
  }, HaxApp)))

  // The app is the window: open its panel after the registrations settle. A reload keeps onboarding/read state, the
  // panel is chosen again here.
  const open = () => {
    try { ctx.layout.selectPanel(KEY('app')) } catch { setTimeout(open, 50) }
  }
  setTimeout(open, 0)
}

export const shape = { threadItems, sendWords, chatRows, appWorkspace, fill }
export default { inject, apply, shape }

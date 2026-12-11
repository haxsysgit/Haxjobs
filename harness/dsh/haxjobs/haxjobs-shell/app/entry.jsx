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

/** The app's own workspace, added once the list has loaded (an empty list may only mean not loaded yet). */
function ensureWorkspace(ctx, path) {
  if (!path || typeof ctx.inject !== 'function') return
  ctx.inject(['workspaces'], (c) => {
    workspacesService = c.workspaces
    let done = false
    const ensure = (force = false) => {
      if (done) return
      const items = c.workspaces.list.getSnapshot()?.items ?? []
      if (appWorkspace(items, path)) { done = true; workspaceReady = true; return }
      if (!items.length && !force) return
      done = true
      Promise.resolve(c.workspaces.create({ path })).catch((error) => console.warn('haxjobs: could not add the workspace', error)).finally(() => { workspaceReady = true })
    }
    const stop = c.workspaces.list.subscribe(() => ensure())
    const timer = setTimeout(() => ensure(true), 3000)
    timer?.unref?.()
    ensure()
    return () => { done = true; stop?.(); clearTimeout(timer); workspacesService = null }
  })
}

export function apply(ctx, config = {}) {
  const workspace = config.workspace ?? null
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

import React from 'react'
import { AppRoot } from './AppRoot.jsx'
import { HaxApp } from './HaxApp.jsx'
import { PlacePanel, ConversationForYou } from './Place.jsx'
import { MorningNode } from './Morning.jsx'
import { RunHeader, ToolRowView, Receipt } from './Run.jsx'
import { V3Rail, V3BrandMark, V3BrandName, V3Foot } from './v3/Rail.jsx'
import { YouPage } from './v3/You.jsx'
import { TeamPage } from './v3/Team.jsx'
import { DeskPage } from './v3/Desk.jsx'
import { JobsPage as V3JobsPage } from './v3/Jobs.jsx'
import { JobPage as V3JobPage } from './v3/Job.jsx'
import { bindScheme, bindNav } from './v3/store.js'
import { COLUMN, MOBILE_PLACES, PLACES, placeById, ownerOf, forYouCount, runningCount, columnSectionOf, placeSubnav } from './places.js'
import { atWorkGroups, atWorkRows, shownWorkRows, workStatus, workLabel, workTaskOf, createLeadTalk, AT_WORK_LIMIT, AT_WORK_GROUPS } from './atwork.js'
import { go } from './store.js'
import { threadItems, sendWords } from './thread.js'
import { chatRows, appWorkspace, mainViewSession } from './sessions.js'
import { fill, mailStatus, mailConnected, mailNeedsReconnect, setupScreens, setupTarget } from './data.js'
import { shapeForyou, compareNeeds, compareUpdates, parseQuestionId, unseenIds, isPrefixReply, goPath, loadFolds, saveFolds, loadPopped, savePopped, markPopped, urgentPopup, popupOnce } from './foryou.js'
import { morningDefinition, shapeMorning, MORNING_KIND, MORNING_EVENT } from './morning.js'
import { toolSay, toolTools, toolState, toolArgs, toolArgsRaw, toolResultText, receiptLines, waitingQuestions, runHeaderModel, hjSay, hjTools, browserSay, browserTools } from './run.js'
import {
  JOB_TAB_IDS, JOB_TAB_LABELS, JOB_TAB_ABOUT, JOB_TAB_EMPTY, JOB_TRACK, OUT_PAPERS, TASK_NOTE,
  shapeJobs, activeJobTab, tabEmpty, watchSummary, foundText, rowQuiet, flagHot, rowFlags, rowActions, opIsTask,
  stageN, trackSteps, endedLabel, whenText, shapeFacts, paperOf, outPapers, rolePathName, stepResult, stepLabel,
  stepMeta, assessSteps, failedGates, contestGateOf, contestedWords, recordOf, whoAnswers, parseSendFields,
  claimCounts, accountText, applyingCards, applyingSteps, canCheck, canGetReady, canWalk, canMarkSent,
  assessSummary, fieldLabel, afterEvents, storyLines, personRows, safeUrl,
} from './jobs.js'

export const inject = ['slots', 'layout', 'locale', 'theme', 'uiConversation']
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
  const openSession = (id) => { uiWorkspaceService?.openSession?.(id) }
  const startSession = (workspaceId) => { uiWorkspaceService?.startSession?.(workspaceId) }
  const openMain = (id) => { openSession(id) }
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
  // Plan 033: dark is the default (15 December); the choice is stored per person and keeps DSH's chrome in step.
  ctx.effect(() => { bindScheme(setScheme); bindNav(select) })
  // Plan 032 H2: a run you can read. A job link opens the job's place; Stop cancels the session turn through the
  // session service, never through an app-owned queue.
  const openJob = (appId) => go(`/t/${encodeURIComponent(appId)}`, select)
  const stopRun = async (sessionId) => {
    if (!sessionsService || typeof sessionsService.using !== 'function') throw new Error('the session service is not ready')
    await sessionsService.using(sessionId, { source: 'haxjobsApp' }, (ref) => ref.binding.session.cancel())
  }
  // Plan 033 S3: run_stop and run_resume for Under the desk. Stop cancels the current turn; Undo (or Resume) sends the
  // session on from the next step with one short message, as a person would in its chat. Neither writes search data.
  const runStop = async (sessionId) => {
    if (!sessionsService || typeof sessionsService.using !== 'function') throw new Error('the session service is not ready')
    const out = await sessionsService.using(sessionId, { source: 'haxjobsApp' }, (ref) => ref.binding.session.cancel())
    if (out && typeof out === 'object' && out.ok === false) throw new Error(out.error?.message || 'the run did not stop')
    return out
  }
  const runResume = async (sessionId) => {
    if (!sessionsService || typeof sessionsService.using !== 'function') throw new Error('the session service is not ready')
    const out = await sessionsService.using(sessionId, { source: 'haxjobsApp' }, (ref) => ref.binding.session.prompt([{ type: 'text', text: 'Continue from where you stopped.' }], 'queue'))
    if (out && typeof out === 'object' && out.ok === false) throw new Error(out.error?.message || 'the run did not resume')
    return out
  }
  // The raw event trail and the tool rows behind Under the desk: read the session's event window through a short
  // retained conversation reference; nothing is kept open after the read.
  const readRunEvents = async (sessionId) => {
    if (!sessionsService || typeof sessionsService.using !== 'function') throw new Error('the session service is not ready')
    return sessionsService.using(sessionId, { source: 'haxjobsApp', facets: { conversation: true } }, async (ref) => {
      try { await ref.ready } catch { /* the snapshot still tells what opened */ }
      return ref.binding?.eventSource?.getSnapshot?.() ?? null
    })
  }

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
    // Plan 033: You, Track team and Under the desk are the v3 pages; Jobs, A job and People keep their panels until
    // their slices replace them.
    // Plan 033 S4: Jobs and A job are v3 too; only People keeps its 032 panel until a later slice.
    const Panel = place.id === 'you' ? YouPage : place.id === 'team' ? TeamPage : place.id === 'desk' ? DeskPage : place.id === 'jobs' ? V3JobsPage : place.id === 'job' ? V3JobPage : (props) => <PlacePanel {...props} place={place} />
    if (place.id === 'people') Panel.displayName = `Place(${place.id})`
    ctx.effect(() => ctx.slots.inject('main', () => ctx.slots.register({
      name: 'main', key: place.key, locale: NS,
      inject: () => ({ select, setScheme, workspace, openSession, startSession, runStop, runResume, readRunEvents }),
    }, Panel)))
  }

  // Plan 033: the rail fills the sidebar's rows: Today, Track team, Jobs, People. You opens from the profile row at the
  // bottom (V3Foot); Track team is the roster and Under the desk is the work behind it.
  ctx.effect(() => ctx.slots.inject('sidebar.workspaces', () => ctx.slots.register({
    name: 'sidebar.workspaces', priority: OURS,
    inject: () => ({ workspace, selectPanel: select, openSession, startSession, setScheme }),
  }, V3Rail)))
  // Plan 032 S2: the Hax place is DSH's conversation panel, so For you sits in its one leading header seat; the
  // occupant draws the profile label too, because the seat is single and hax-label's own registration is the fallback.
  ctx.effect(() => ctx.slots.inject('conversation.header.leading', () => ctx.slots.register({
    name: 'conversation.header.leading', priority: OURS,
    inject: () => ({ select }),
  }, ConversationForYou)))
  // Plan 032 H2: the run header beside DSH's session title, tool rows in the person's words for every hj and browser
  // tool, and the receipt under the run's last turn.
  ctx.effect(() => ctx.slots.inject('conversation.session.header.actions', () => ctx.slots.register({
    name: 'conversation.session.header.actions', id: 'haxjobs-run', order: 10, locale: NS,
    inject: (sessionId) => ({ openJob, stopRun: () => stopRun(sessionId) }),
  }, RunHeader)))
  for (const tool of toolTools()) {
    ctx.effect(() => ctx.slots.inject('tool.call.toolview', () => ctx.slots.register({
      name: 'tool.call.toolview', key: tool, locale: NS,
    }, ToolRowView)))
  }
  ctx.effect(() => ctx.slots.inject('conversation.chat.turnTail', () => ctx.slots.register({
    name: 'conversation.chat.turnTail', id: 'haxjobs-receipt', order: 50, locale: NS,
  }, Receipt)))
  // Plan 032 S3: the morning is one log-only event (`haxjobs/morning { id }`) and one keyed chat row that draws it from
  // GET /haxjobs/read?q=morning, never from event state. The definition and row are registered but dormant while the
  // host append is gated off (DSH 0.3.0-rc.1 cannot reopen a session with the event; see haxjobs-on-dsh.md).
  ctx.effect(() => ctx.uiConversation.events.register(morningDefinition))
  ctx.effect(() => ctx.slots.inject('conversation.chat.node', () => ctx.slots.register({
    name: 'conversation.chat.node', key: MORNING_KIND,
  }, MorningNode)))
  ctx.effect(() => ctx.slots.inject('sidebar.brand.mark', () => ctx.slots.register({ name: 'sidebar.brand.mark', priority: OURS }, V3BrandMark)))
  ctx.effect(() => ctx.slots.inject('sidebar.brand.name', () => ctx.slots.register({ name: 'sidebar.brand.name', priority: OURS }, V3BrandName)))
  ctx.effect(() => ctx.slots.inject('sidebar.settings', () => ctx.slots.register({
    name: 'sidebar.settings', priority: OURS,
    inject: () => ({ setScheme, openYou: () => select('haxjobs-you') }),
  }, V3Foot)))
}

export const shape = {
  threadItems, sendWords, chatRows, appWorkspace, mainViewSession, fill, mailStatus, mailConnected, mailNeedsReconnect, setupScreens, setupTarget,
  PLACES, COLUMN, MOBILE_PLACES, ownerOf, forYouCount, runningCount, columnSectionOf, placeSubnav,
  atWorkGroups, atWorkRows, shownWorkRows, workStatus, workLabel, workTaskOf, createLeadTalk, AT_WORK_LIMIT, AT_WORK_GROUPS,
  shapeForyou, compareNeeds, compareUpdates, parseQuestionId, unseenIds, isPrefixReply, goPath, loadFolds, saveFolds, loadPopped, savePopped, markPopped, urgentPopup, popupOnce,
  morningDefinition, shapeMorning, MORNING_KIND, MORNING_EVENT,
  toolSay, toolTools, toolState, toolArgs, toolArgsRaw, toolResultText, receiptLines, waitingQuestions, runHeaderModel, hjSay, hjTools, browserSay, browserTools,
  JOB_TAB_IDS, JOB_TAB_LABELS, JOB_TAB_ABOUT, JOB_TAB_EMPTY, JOB_TRACK, OUT_PAPERS, TASK_NOTE,
  shapeJobs, activeJobTab, tabEmpty, watchSummary, foundText, rowQuiet, flagHot, rowFlags, rowActions, opIsTask,
  stageN, trackSteps, endedLabel, whenText, shapeFacts, paperOf, outPapers, rolePathName, stepResult, stepLabel,
  stepMeta, assessSteps, failedGates, contestGateOf, contestedWords, recordOf, whoAnswers, parseSendFields,
  claimCounts, accountText, applyingCards, applyingSteps, canCheck, canGetReady, canWalk, canMarkSent,
  assessSummary, fieldLabel, afterEvents, storyLines, personRows, safeUrl,
}
export default { inject, apply, shape }

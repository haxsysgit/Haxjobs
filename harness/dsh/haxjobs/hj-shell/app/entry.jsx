import React from 'react'
import { ConversationForYou } from './Place.jsx'
import { MorningNode } from './Morning.jsx'
import { RunHeader, ToolRowView, Receipt } from './Run.jsx'
import { WorkingStep } from './TurnPlan.jsx'
import { LiveLineDock } from './LiveLine.jsx'
import { ArtifactShelf, ArtifactSheet } from './artifact-host.jsx'
import { HaxQuestionComposer, HaxQuestionStale } from './v3/HaxQuestion.jsx'
import { QUESTION_PRECEDENCE, clearQuestionCarriers, selectQuestionInteraction, syncQuestionCarriers } from './question-carriers.js'
import { subscribeArtifacts, artifactSnapshot, loadArtifacts, refreshArtifacts } from './artifact-store.js'
import { registerFences } from './fences.jsx'
import { HaxHeaderLayer } from './HaxHeader.jsx'
import { StartCard } from './v3/StartCard.jsx'
import { EarlierDays } from './EarlierDays.jsx'
import { QuoteCardNode, CarryNode } from './QuoteCard.jsx'
import { TriggerNode } from './TeamMail.jsx'
import { triggerView } from './team-mail.js'
import { HjQuoteAction, QuoteReplyDock } from './QuoteReply.jsx'
import { WorkAreaNode } from './WorkArea.jsx'
import { hjQuoteRule, hjCarryRule } from './quote-card.js'
import { V3Rail, V3BrandMark, V3BrandName, V3Foot } from './v3/Rail.jsx'
import { YouPage } from './v3/You.jsx'
import { approvalView } from './v3/ApprovalCard.jsx'
import { HaxApprovalPanel, runtimeApprovalView } from './v3/HaxApproval.jsx'
import { SetupGate } from './v3/SetupGate.jsx'
import { PermissionPicker } from './v3/PermissionPicker.jsx'
import { TeamDeskPage } from './v3/TeamDesk.jsx'
import { WorkshopPage } from './v3/Workshop.jsx'
import { DeskPage } from './v3/Desk.jsx'
import { JobsPage as V3JobsPage } from './v3/Jobs.jsx'
import { JobPage as V3JobPage } from './v3/Job.jsx'
import { NetworkPage } from './v3/Network.jsx'
import { HubPage } from './v3/Hub.jsx'
import { SideChat, SideChatView } from './v3/SideChat.jsx'
import { followForms } from './chat-view.js'
import { chatSettings, subscribeV3, bindScheme, bindNav, setYouTab, rememberedPlace, rememberPlace, openJob as openV3Job } from './v3/store.js'
import { openingLine, foldItems, rowView, inboxBlocks, splitByLastSeen, rowDestination, teamDestination, shapeStanding, readSeen, writeSeen, seenKey, askDetail, rowRef, lineRef, lastSeenLabel } from './v3/hub.js'
import { briefOpening, briefDecision, briefDecisions, briefSections, searchLine, marginDates } from './v3/brief.js'
import { connectorStatus, overviewTools, permissionGroups, lastReadLabel } from './v3/connectors.js'
import { mailKindLabel, kindsWords, mailJobRows, mailPeopleRows, mailActivityView } from './v3/mailPlaces.js'
import { greetingLine, pipeline, mailCard, watchCard, signalTiles, trailVisual, momentOf, shortDay, heroGreeting, heroContent, comingUp, followUps, weekMovement } from './v3/dashboard.js'
import { generatePassword, suggestCredentialName, siteMark, primaryHost, credDay } from './v3/cred.js'
import { COLUMN, MOBILE_PLACES, PLACES, placeById, ownerOf, forYouCount, runningCount, columnSectionOf, placeSubnav } from './places.js'
import { atWorkGroups, atWorkRows, shownWorkRows, workStatus, workLabel, workTaskOf, createLeadTalk, AT_WORK_LIMIT, AT_WORK_GROUPS } from './atwork.js'
import { createHomeKeeper } from './home.js'
import { setSentOwner } from './carry.js'
import { showUndo } from './v3/undo.js'
import { AgentPlaceholder } from './TalkPicker.jsx'
import { AGENT_PLACE, agentOfPlace, agentOfSession, agentPlace } from './agent-chats.js'
import { planSteps, planTurnOf, planForTurn, planDone, currentPlanStep, closeKeyOf } from './turn-plan.js'
import { chatRows, appWorkspace, mainViewSession } from './sessions.js'
import { shapeForyou, shapeNotifications, compareNeeds, compareUpdates, parseQuestionId, unseenIds, isPrefixReply, goPath, loadFolds, saveFolds, loadPopped, savePopped, markPopped, urgentPopup, popupOnce } from './foryou.js'
import { morningDefinition, shapeMorning, MORNING_KIND, MORNING_EVENT } from './morning.js'
import { consumesNewSession } from './shortcut.js'
import { loadRollover, rollOverLead } from './live.js'
import { toolSay, toolTools, toolState, toolArgs, toolArgsRaw, toolResultText, receiptLines, receiptTurnWrites, waitingQuestions, runHeaderModel, hjSay, hjTools, browserSay, browserTools } from './run.js'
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
/** The mark on an empty chat: Hax's, or the agent's tile in an agent's chat (chat.css, `data-hj-talk`). */
const HeroMark = (props) => <span className="hj-hero-mark"><V3BrandMark {...props} /></span>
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
    // 16 Dec: the hub took Today's place; the lead conversation's session is still titled "Today", so the tab says Hax.
    return text.split(DSH_PRODUCT).join(PRODUCT).replace(/^Today(\s+[\u2014\u2013-]\s+HaxJobs)$/, 'Hax$1')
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
function ensureWorkspace(ctx, path, onChange = null) {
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
      if (appWorkspace(items, path)) { done = true; workspaceReady = true; onChange?.(); return }
      done = true
      Promise.resolve(c.workspaces.create({ path }))
        .catch((error) => console.warn('haxjobs: could not add the workspace', error))
        .finally(() => { workspaceReady = true; onChange?.() })
    }
    const stop = c.workspaces.list?.subscribe?.(() => ensure())
    ensure()
    return () => { done = true; stop?.(); workspacesService = null }
  })
}

export function apply(ctx, config = {}) {
  const workspace = workspacePath(config)
  setSentOwner(workspace)
  const HAX_KEY = SEARCH.key
  const conversationActive = () => {
    try {
      const info = ctx.layout?.panelInfo?.getSnapshot?.()
      return !info || info.activePanelId === null
    } catch { return true }
  }
  // Plan 033: Hax is DSH's conversation panel, not a main panel of our own. The layout selects it with null; the
  // keeper opens the lead/home session and follows New session becoming the lead talk across reloads and panels.
  let homeKeeper = null
  const select = (id) => {
    if (id === HAX_KEY) {
      try { rememberPlace(HAX_KEY) } catch { /* storage off */ }
      return homeKeeper?.openHax?.()
    }
    const agent = agentOfPlace(id)
    if (agent) {
      try { rememberPlace(AGENT_PLACE, agent) } catch { /* storage off */ }
      return Promise.resolve(homeKeeper?.openAgent?.(agent)).catch((error) => {
        console.warn('haxjobs: could not open the agent\'s chat', error)
        homeKeeper?.leave?.()
        showUndo({ text: `That chat did not open: ${String(error?.message ?? error)}`, undo: null })
      })
    }
    homeKeeper?.leave?.()
    return ctx.layout.selectPanel(id)
  }
  homeKeeper = createHomeKeeper({
    workspace: () => workspace,
    sessionsList: () => sessionsList,
    workspacesList: () => workspacesService?.list ?? null,
    uiWorkspace: () => uiWorkspaceService,
    selectConversation: () => ctx.layout.selectPanel(null),
    loadRollover,
    rollOverLead,
    agentPlaceOpen: () => rememberedPlace()?.key === AGENT_PLACE,
    isConversationActive: conversationActive,
  })
  if (typeof ctx.effect === 'function') ctx.effect(() => () => { homeKeeper?.stop?.() })
  // Plan 047: the Hax header's refresh button starts a new session of the same conversation through the home keeper.
  globalThis.__HAXJOBS_REFRESH__ = (agent = null) => (agent ? homeKeeper.openAgent(agent, { fresh: true }) : homeKeeper?.refresh ? homeKeeper.refresh() : Promise.resolve({ rolled: false }))
  if (typeof ctx.effect === 'function') ctx.effect(() => () => { if (globalThis.__HAXJOBS_REFRESH__) delete globalThis.__HAXJOBS_REFRESH__ })
  if (typeof ctx.effect === 'function') ctx.effect(() => keepTitle())
  // Plan 033: Hax's fence views and the v3 transcript styles for DSH's conversation.
  registerFences(ctx)
  // Plan 059 slice 3C: a live HaxJobs question owns the composer through DSH's own pending-interaction registry. One
  // carrier is published per session with a live open question; the composer chain entry below takes the seat and
  // unrelated messages cannot be sent until the person answers, skips or cancels. An open question whose ask is no
  // longer waiting gets no carrier, so the normal composer stays and the stale notice explains what happened.
  if (typeof ctx.inject === 'function') {
    ctx.inject(['uiSession'], (c) => {
      const uiSession = c?.uiSession ?? null
      if (typeof uiSession?.registerPendingInteraction !== 'function') return undefined
      const register = uiSession.registerPendingInteraction(() => QUESTION_PRECEDENCE)
      const published = new Map()
      const sync = (artifacts) => {
        try {
          syncQuestionCarriers({
            artifacts,
            published,
            register: (carrier, delegate) => register(carrier, delegate),
            withdraw: (entry) => entry.dispose(),
          })
        } catch (error) {
          console.warn('haxjobs: the question card could not take the composer', error)
        }
      }
      const stopStore = subscribeArtifacts(() => sync(artifactSnapshot().artifacts))
      sync(artifactSnapshot().artifacts)
      loadArtifacts().catch(() => {})
      let lastRefresh = 0
      const tick = () => {
        if (globalThis.document?.visibilityState === 'hidden') return
        const now = Date.now()
        if (conversationActive() || now - lastRefresh > 10000) {
          lastRefresh = now
          refreshArtifacts().catch(() => {})
        }
      }
      const timer = globalThis.setInterval?.(tick, 1500) ?? null
      const onFocus = () => { refreshArtifacts().catch(() => {}) }
      globalThis.addEventListener?.('focus', onFocus)
      return () => {
        if (timer !== null) globalThis.clearInterval?.(timer)
        globalThis.removeEventListener?.('focus', onFocus)
        stopStore()
        clearQuestionCarriers(published, (entry) => entry.dispose())
      }
    })
  }
  ensureWorkspace(ctx, workspace, () => homeKeeper?.touch?.())
  if (typeof ctx.inject === 'function') {
    ctx.inject(['sessions'], (c) => {
      sessionsService = c.sessions
      sessionsList = c.sessions?.list ?? null
      homeKeeper?.touch?.()
      return () => { sessionsService = null; sessionsList = null }
    })
  }
  // Plan 030 (13 December): the thread is HaxJobs' own UI over DSH's conversation assembly. The assembly is a retain
  // facet: while a reference retains it, the binding folds the Session's event window and follows it, which is what
  // `useChat` reads. Without the facet the window keeps the chat UI and DSH keeps the plumbing, but no events arrive.
  if (typeof ctx.inject === 'function') {
    ctx.inject(['uiWorkspace'], (c) => {
      uiWorkspaceService = c.uiWorkspace
      homeKeeper?.touch?.()
      return () => { uiWorkspaceService = null }
    })
  }
  const openSession = (id) => { uiWorkspaceService?.openSession?.(id) }
  const startSession = (workspaceId) => { uiWorkspaceService?.startSession?.(workspaceId) }
  // Plan 033: the person has one Hax. Consume the New session shortcut gesture before DSH's dispatcher sees it.
  if (typeof ctx.inject === 'function') {
    ctx.inject(['shortcuts'], (c) => {
      const shortcuts = c?.shortcuts ?? null
      if (!shortcuts || typeof shortcuts.observeFixedInput !== 'function') return undefined
      return shortcuts.observeFixedInput((input) => {
        if (input?.type !== 'keydown' || !consumesNewSession(input.gesture)) return
        try { input.consume() } catch (error) { console.warn('haxjobs: could not block the New session shortcut', error) }
      })
    })
  }
  const retain = (id) => {
    if (!sessionsService) throw new Error('haxjobs: the session service is not ready')
    return sessionsService.retain(id, { source: 'haxjobsApp', facets: { conversation: true } })
  }

  const setScheme = (scheme) => { try { ctx.theme?.setTheme?.(scheme) } catch (e) { console.warn('haxjobs: could not change the theme', e) } }
  // Plan 047: the chat's settings live with the person's own; DSH's half of the chat is told the same.
  if (typeof ctx.inject === 'function') ctx.inject(['configForms'], (c) => { c.effect(() => followForms(c.configForms, chatSettings, subscribeV3)) })
  ctx.effect(() => {
    const show = () => { const chat = chatSettings(), at = globalThis.document?.documentElement?.dataset; if (at) { at.hjWork = chat.work; at.hjUsage = chat.usage } }
    show()
    return subscribeV3(show)
  })
  // Plan 033: dark is the default (15 December); the choice is stored per person and keeps DSH's chrome in step.
  ctx.effect(() => {
    bindScheme(setScheme); bindNav(select)
    // 033 stream B: after a reload, go back to the place the person was on, including Hax. A fresh open (no remembered
    // place in this tab) waits for DSH to restore its own view, then opens the hub once.
    const back = rememberedPlace()
    if (back) {
      const t = setTimeout(() => {
        try { if (back.key === 'hj-job' && back.appId) openV3Job(back.appId); else select(back.key === AGENT_PLACE && back.appId ? agentPlace(back.appId) : back.key) } catch (e) { console.warn('haxjobs: could not reopen the place', e) }
      }, 400)
      return () => clearTimeout(t)
    }
    const timers = []
    let tries = 0
    const openHub = () => {
      try {
        const list = sessionsList?.getSnapshot?.()
        const ready = !list || !list.phase || list.phase === 'ready'
        if (ready || tries >= 30) { select('hj-hub'); return }
      } catch { /* fall through and open the hub */ }
      tries += 1
      timers.push(setTimeout(openHub, 100))
    }
    timers.push(setTimeout(openHub, 400))
    return () => { for (const timer of timers) clearTimeout(timer) }
  })
  // Plan 032 H2: a run you can read. A job link opens the job's place; Stop cancels the session turn through the
  // session service, never through an app-owned queue.
  const openJob = (appId) => openV3Job(appId)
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

  // The Hax rail row opens DSH's conversation panel through `select(HAX_KEY)` above; no main panel is registered for
  // it. Every other place is a page of its own over the shared reads.

  // Plan 043: Setup is a separate first-run gate. It uses DSH's existing DeepSeek account sign-in and
  // write-only credential store; copy apps are rehearsals and skip it.
  if (typeof ctx.inject === 'function') {
    ctx.inject(['remote', 'remote.credentials', 'remote.models', 'accountSignIn', 'accountUi'], (c) => {
      ctx.effect(() => ctx.slots.inject('shell.overlay', () => ctx.slots.register({
        name: 'shell.overlay', id: 'hj-setup', order: -100, locale: NS,
        inject: () => ({ remote: c.remote, accountSignIn: c.accountSignIn, accountUi: c.accountUi }),
      }, SetupGate)))
    })
  }

  // Plan 047 S4: Hax beside the page. It sits over every place, so it stays open while the person moves about.
  ctx.effect(() => ctx.slots.inject('shell.overlay', () => ctx.slots.register({
    name: 'shell.overlay', id: 'hj-side', order: 10, locale: NS,
    children: { 'hj-side.chat': { kind: 'single', scope: 'session' } },
    inject: () => ({ retain }),
  }, SideChat)))
  ctx.effect(() => ctx.slots.inject('hj-side.chat', () => ctx.slots.register({ name: 'hj-side.chat', locale: NS }, SideChatView)))
  // Plan 059 slice 3: one artifact detail sheet over every place, hidden unless the Hax conversation is open.
  ctx.effect(() => ctx.slots.inject('shell.overlay', () => ctx.slots.register({
    name: 'shell.overlay', id: 'hj-artifact-sheet', order: 20, locale: NS,
    inject: () => ({ runStop, runResume }),
  }, ArtifactSheet)))

  for (const place of PLACES) {
    if (place.id === SEARCH.id) continue
    const Panel = place.id === 'hub' ? HubPage : place.id === 'you' ? YouPage : place.id === 'workshop' ? WorkshopPage : place.id === 'team' ? TeamDeskPage : place.id === 'desk' ? DeskPage : place.id === 'jobs' ? V3JobsPage : place.id === 'job' ? V3JobPage : place.id === 'people' ? NetworkPage : null
    if (!Panel) continue
    ctx.effect(() => ctx.slots.inject('main', () => ctx.slots.register({
      name: 'main', key: place.key, locale: NS,
      inject: () => ({ select, setScheme, workspace, openSession, startSession, runStop, runResume, readRunEvents }),
    }, Panel)))
  }

  // Plan 033 stream B: the rail fills the sidebar's rows: For you, Hax, Track team, Jobs, Network. You opens from the
  // profile row at the bottom (V3Foot); Track team is the roster and Under the desk is the work behind it. The Hax row's
  // key `hj-hax` is answered by `select` as DSH's conversation panel plus the home session; For you is the hub panel.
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
  // Plan 033 S7: Hax's conversation header layer. On Hax chats it replaces DSH's header with HaxHeader (Hax mark and
  // title, For you and the mobile places bar); task runs keep DSH's header and RunHeader.
  ctx.effect(() => ctx.slots.inject('conversation.header.frame', () => ctx.slots.register({
    name: 'conversation.header.frame', id: 'hj-hax-header', order: 10,
    inject: () => ({ select }),
  }, HaxHeaderLayer)))
  // Plan 033: one thread on screen. Earlier sessions of the lead line sit above today inside the conversation's one
  // scrollport, oldest first, each day behind a quiet divider; earlier days load as the person scrolls up.
  ctx.effect(() => ctx.slots.inject('conversation.history.before', () => ctx.slots.register({
    name: 'conversation.history.before', priority: OURS,
    inject: () => ({ workspace, retain }),
  }, EarlierDays)))
  // Plan 032 H2: the run header beside DSH's session title, tool rows in the person's words for every hj and browser
  // tool, and the receipt under the run's last turn.
  ctx.effect(() => ctx.slots.inject('conversation.session.header.actions', () => ctx.slots.register({
    name: 'conversation.session.header.actions', id: 'hj-run', order: 10, locale: NS,
    inject: (sessionId) => ({ openJob, stopRun: () => stopRun(sessionId) }),
  }, RunHeader)))
  for (const tool of toolTools()) {
    ctx.effect(() => ctx.slots.inject('tool.call.toolview', () => ctx.slots.register({
      name: 'tool.call.toolview', key: tool, locale: NS,
    }, ToolRowView)))
  }
  // Plan 033: the turn plan and close under the latest reply (folded plan, close box or quiet recap line) and the live
  // working step above the composer while Hax runs. The morning report moved to the hub's opening line (stream B).
  ctx.effect(() => ctx.slots.inject('conversation.chat.turnTail', () => ctx.slots.register({
    name: 'conversation.chat.turnTail', id: 'hj-receipt', order: 50, locale: NS,
  }, Receipt)))
  ctx.effect(() => ctx.slots.inject('conversation.input.dock', () => ctx.slots.register({
    name: 'conversation.input.dock', id: 'hj-working', order: 20, locale: NS,
  }, WorkingStep)))
  // Plan 043: the first conversation's start card sits above the composer until a message exists.
  ctx.effect(() => ctx.slots.inject('conversation.input.dock', () => ctx.slots.register({
    name: 'conversation.input.dock', id: 'hj-start', order: 1, locale: NS,
  }, StartCard)))
  // Plan 059 slice 3C: a question whose ask is no longer waiting stays visible above the normal composer as a quiet
  // notice. A live question is not here: it takes the composer seat through the chain entry below.
  ctx.effect(() => ctx.slots.inject('conversation.input.dock', () => ctx.slots.register({
    name: 'conversation.input.dock', id: 'hj-question-stale', order: 26, locale: NS,
  }, HaxQuestionStale)))
  // Plan 059 slice 3: one artifact shelf above the composer. Empty until a real artifact is on it.
  ctx.effect(() => ctx.slots.inject('conversation.input.dock', () => ctx.slots.register({
    name: 'conversation.input.dock', id: 'hj-artifacts', order: 25, locale: NS,
    inject: () => ({ runStop, runResume }),
  }, ArtifactShelf)))
  // Plan 047 (owner, 22 December): the moving line under the turn that says what Hax is doing this moment.
  ctx.effect(() => ctx.slots.inject('conversation.input.dock', () => ctx.slots.register({
    name: 'conversation.input.dock', id: 'hj-live', order: 21, locale: NS,
  }, LiveLineDock)))
  // Plan 047: a quote in the person's own message shows as a card; the text Hax receives is unchanged.
  if (typeof ctx.uiConversation?.userText?.register === 'function') ctx.effect(() => ctx.uiConversation.userText.register(hjQuoteRule))
  if (typeof ctx.uiConversation?.userText?.register === 'function') ctx.effect(() => ctx.uiConversation.userText.register(hjCarryRule))
  ctx.effect(() => ctx.slots.inject('conversation.user.text.node', () => ctx.slots.register({
    name: 'conversation.user.text.node', key: 'hj-carry', priority: OURS,
  }, CarryNode)))
  ctx.effect(() => ctx.slots.inject('conversation.user.text.node', () => ctx.slots.register({
    name: 'conversation.user.text.node', key: 'hj-quote', priority: OURS,
  }, QuoteCardNode)))
  // Plan 047 (owner, 22 December): the Quote bar on a selection opens a reply box, and the quote always reaches the
  // current session's message box, even from an earlier day's session.
  ctx.effect(() => ctx.slots.inject('conversation.chat.text-interaction', () => ctx.slots.register({
    name: 'conversation.chat.text-interaction', key: 'quote', priority: OURS,
  }, HjQuoteAction)))
  ctx.effect(() => ctx.slots.inject('conversation.input.dock', () => ctx.slots.register({
    name: 'conversation.input.dock', id: 'hj-quote-reply', order: 5, locale: NS,
  }, QuoteReplyDock)))
  // Plan 047: one working area per turn, in DSH's turn-process seat under the person's message.
  ctx.effect(() => ctx.slots.inject('conversation.chat.node', () => ctx.slots.register({
    name: 'conversation.chat.node', key: 'turn-process', priority: OURS,
  }, WorkAreaNode)))
  // Plan 047: what started a turn when it was not the person: a teammate's message as a card, anything else as a line.
  ctx.effect(() => ctx.slots.inject('conversation.chat.node', () => ctx.slots.register({
    name: 'conversation.chat.node', key: 'turn-trigger', priority: OURS,
  }, TriggerNode)))
  // Hax's own mark in DSH's new-session hero (the forked EmptyHero draws this seat, not the DSH whale).
  ctx.effect(() => ctx.slots.inject('conversation.hero.brand.mark', () => ctx.slots.register({
    name: 'conversation.hero.brand.mark', priority: OURS,
  }, HeroMark)))
  // Plan 032 S3: the morning is one log-only event (`haxjobs/morning { id }`) and one keyed chat row that draws it from
  // GET /haxjobs/read?q=morning, never from event state. The definition and row are registered but dormant while the
  // host append is gated off (DSH 0.3.0-rc.1 cannot reopen a session with the event; see haxjobs-on-dsh.md).
  ctx.effect(() => ctx.uiConversation.events.register(morningDefinition))
  ctx.effect(() => ctx.slots.inject('conversation.chat.node', () => ctx.slots.register({
    name: 'conversation.chat.node', key: MORNING_KIND,
  }, MorningNode)))
  ctx.effect(() => ctx.slots.inject('sidebar.brand.mark', () => ctx.slots.register({ name: 'sidebar.brand.mark', priority: OURS }, V3BrandMark)))
  ctx.effect(() => ctx.slots.inject('sidebar.brand.name', () => ctx.slots.register({ name: 'sidebar.brand.name', priority: OURS }, V3BrandName)))
  // Plan 041 S2: HaxJobs' own access picker in the composer. Switching still runs DSH's /permission command and the
  // session projection, so the host remains the single writer; our priority replaces DSH's picker and its generic
  // Full access dialog with the calm HaxJobs copy used in Settings.
  ctx.effect(() => ctx.slots.inject('conversation.input.permission', () => ctx.slots.register({
    name: 'conversation.input.permission', priority: OURS,
    inject: (sessionId) => ({
      select: async (preset) => {
        const live = sessionsService?.binding?.(sessionId)?.session
        if (!live || typeof live.command !== 'function') throw new Error('this chat is not ready')
        const result = await live.command(`/permission ${preset}`)
        if (!result?.ok) throw new Error(result?.error?.message || 'the access switch failed')
        if (!result.value?.matched) throw new Error('the host offers no /permission command')
        return true
      },
    }),
  }, PermissionPicker)))
  // Plan 041 S2: present DSH's native runtime approval request in HaxJobs' calm card; DSH still owns the pending
  // interaction, the answer and the audit. The earlier priority replaces DSH's developer approval panel for Hax chats.
  ctx.effect(() => ctx.slots.inject('conversation.composer', () => ctx.slots.register({
    name: 'conversation.composer', priority: OURS,
    select: ({ pendingInteraction }) => pendingInteraction?.kind === 'approval' ? pendingInteraction : null,
  }, HaxApprovalPanel)))
  // Plan 059 slice 3C: the HaxJobs question card owns the composer while a live question waits. The selector elects it
  // only on the carrier this app published, so DSH's controls are never hidden by CSS and no other card is replaced.
  ctx.effect(() => ctx.slots.inject('conversation.composer', () => ctx.slots.register({
    name: 'conversation.composer', priority: OURS,
    select: ({ pendingInteraction }) => selectQuestionInteraction(pendingInteraction),
  }, HaxQuestionComposer)))
  // Plan 047: an agent's empty message box names the agent.
  ctx.effect(() => ctx.slots.inject('conversation.input.placeholder', () => ctx.slots.register({
    name: 'conversation.input.placeholder', priority: OURS,
    select: ({ sessionId }) => agentOfSession(sessionId),
  }, AgentPlaceholder)))
  ctx.effect(() => ctx.slots.inject('sidebar.settings', () => ctx.slots.register({
    name: 'sidebar.settings', priority: OURS,
    inject: () => ({ setScheme, openYou: () => { setYouTab('model'); select('hj-you') } }),
  }, V3Foot)))
  homeKeeper?.touch?.()
}

export const shape = {
  triggerView,
  chatRows, appWorkspace, mainViewSession,
  consumesNewSession,
  PLACES, COLUMN, MOBILE_PLACES, ownerOf, forYouCount, runningCount, columnSectionOf, placeSubnav, approvalView, runtimeApprovalView,
  openingLine, foldItems, rowView, inboxBlocks, splitByLastSeen, rowDestination, teamDestination, shapeStanding, readSeen, writeSeen, seenKey, askDetail, rowRef, lineRef, lastSeenLabel,
  briefOpening, briefDecision, briefDecisions, briefSections, searchLine, marginDates,
  connectorStatus, overviewTools, permissionGroups, lastReadLabel,
  mailKindLabel, kindsWords, mailJobRows, mailPeopleRows, mailActivityView,
  greetingLine, pipeline, mailCard, watchCard, signalTiles, trailVisual, momentOf, shortDay, heroGreeting, heroContent, comingUp, followUps, weekMovement,
  generatePassword, suggestCredentialName, siteMark, primaryHost, credDay,
  atWorkGroups, atWorkRows, shownWorkRows, workStatus, workLabel, workTaskOf, createLeadTalk, AT_WORK_LIMIT, AT_WORK_GROUPS,
  shapeForyou, shapeNotifications, compareNeeds, compareUpdates, parseQuestionId, unseenIds, isPrefixReply, goPath, loadFolds, saveFolds, loadPopped, savePopped, markPopped, urgentPopup, popupOnce,
  planSteps, planTurnOf, planForTurn, planDone, currentPlanStep, closeKeyOf,
  morningDefinition, shapeMorning, MORNING_KIND, MORNING_EVENT,
  toolSay, toolTools, toolState, toolArgs, toolArgsRaw, toolResultText, receiptLines, receiptTurnWrites, waitingQuestions, runHeaderModel, hjSay, hjTools, browserSay, browserTools,
  JOB_TAB_IDS, JOB_TAB_LABELS, JOB_TAB_ABOUT, JOB_TAB_EMPTY, JOB_TRACK, OUT_PAPERS, TASK_NOTE,
  shapeJobs, activeJobTab, tabEmpty, watchSummary, foundText, rowQuiet, flagHot, rowFlags, rowActions, opIsTask,
  stageN, trackSteps, endedLabel, whenText, shapeFacts, paperOf, outPapers, rolePathName, stepResult, stepLabel,
  stepMeta, assessSteps, failedGates, contestGateOf, contestedWords, recordOf, whoAnswers, parseSendFields,
  claimCounts, accountText, applyingCards, applyingSteps, canCheck, canGetReady, canWalk, canMarkSent,
  assessSummary, fieldLabel, afterEvents, storyLines, personRows, safeUrl,
}
export default { inject, apply, shape }

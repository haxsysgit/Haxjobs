// Plan 033: how the Hax place opens DSH's conversation on the lead talk (the home session).
// Hax is DSH's `main` key `conversation`: `ctx.layout.selectPanel(null)` shows it, and `uiWorkspace.openSession(id)`
// retains that session as the main view with its `conversation` facet and reveals the conversation panel. DSH keeps
// the mainView retain/release itself; this keeper only decides which session to open:
// - Hax row: reveal the conversation, then open the noted home session (`GET /haxjobs/home`), keeping DSH's current
//   main session when no usable home is noted.
// - On load: wait for DSH's restore to put a main view in the person's workspace, then open the noted home instead of
//   whatever run was last inspected; never steal the panel from another place, and never override New session.
// - New session: DSH's own button starts a blank; when that session becomes non-blank (the person sent the first
//   message), it is noted as the lead talk, so Hax opens it next time.
import { loadHome as defaultLoadHome, noteHome as defaultNoteHome } from './live.js'
import { appWorkspace, mainViewSession, inFolder } from './sessions.js'
import { homeSession as defaultHomeSession } from './store.js'
import { readStoredBaseline, writeStoredBaseline, hasSessionDraft, rolloverDecision } from './rollover.js'
import { setCarry, hasCarry } from './carry.js'
import { agentOfSession, openAgentChat } from './agent-chats.js'

const defaultLog = (message, error) => { try { console.warn(message, error ?? '') } catch { /* ignore */ } }

/**
 * @param {object} options
 * @param {string | (() => string | null)} [options.workspace] - the person's folder.
 * @param {() => object | null} [options.sessionsList] - DSH session list snapshot store.
 * @param {() => object | null} [options.workspacesList] - DSH workspace list snapshot store.
 * @param {() => object | null} [options.uiWorkspace] - DSH uiWorkspace service (openSession, startSession).
 * @param {() => void} [options.selectConversation] - selects the conversation main panel (`selectPanel(null)`).
 * @param {() => boolean} [options.isConversationActive] - whether the conversation panel is the active main panel.
 */
export function createHomeKeeper(options = {}) {
  const {
    workspace = null,
    sessionsList = () => null,
    workspacesList = () => null,
    uiWorkspace = () => null,
    selectConversation = null,
    isConversationActive = () => true,
    loadHome = defaultLoadHome,
    noteHome = defaultNoteHome,
    homeSession = defaultHomeSession,
    storage = (() => { try { return globalThis.localStorage ?? null } catch { return null } })(),
    log = defaultLog,
    restoreWaitMs = 1500,
    loadRollover = null,
    rollOverLead = null,
    rolloverRetryMs = 2000,
    openAgentChat: startAgentChat = openAgentChat,
    agentPlaceOpen = () => false,
    schedule = setTimeout,
    cancelSchedule = clearTimeout,
  } = options

  let stopped = false
  let started = false
  let lastMain = null
  let pendingBlank = null
  let opening = null
  let timer = null
  let retryTimer = null
  let rolling = null
  let offSessions = null
  let offWorkspaces = null

  const folder = () => (typeof workspace === 'function' ? workspace() : workspace)
  const sessions = () => { const src = sessionsList(); return typeof src === 'function' ? src() : src }
  const snap = () => sessions()?.getSnapshot?.() ?? null
  const wsSnap = () => workspacesList()?.getSnapshot?.() ?? null
  const wsOf = (list = snap()) => {
    const current = wsSnap()
    if (!current || (current.phase && current.phase !== 'ready')) return null
    return appWorkspace(current.items, folder())
  }
  const byId = () => snap()?.byId ?? {}
  const alive = (id) => {
    if (typeof id !== 'string' || !id) return false
    const list = snap()
    if (!list || !list.byId || !list.byId[id]) return false
    const workspaces = wsSnap()
    if ((workspaces?.archivedSessionIds ?? []).includes(id)) return false
    // The browser and DSH hold every person's sessions, so a chat is this person's only when something says so: the
    // folder it was started in, or (when it records none) their workspace listing it. A session can be live and
    // openable before its workspace item lists it (seen on the dev Hax talk); its own folder vouches for it then.
    const summary = list.byId[id]
    const listed = wsOf(list)?.sessionIds?.includes(id) === true
    if (!summary.cwd) return listed
    return Boolean(folder()) && inFolder(summary, folder()) && (listed || summary.blank !== true)
  }
  // Plan 047: an agent's chat in the main view is never Hax's, so nothing here takes it for the lead talk.
  const shownMain = () => { const list = snap(); const item = wsOf(list); return item ? mainViewSession(list, item) : null }
  const appMain = () => { const id = shownMain(); return agentOfSession(id) ? null : id }
  let agentWanted = null
  const agentShown = () => Boolean(agentWanted || agentOfSession(shownMain()) || agentPlaceOpen())
  const anyMain = () => Object.values(byId()).some((s) => (s?.retainedBy?.mainView ?? 0) > 0)
  const conversationOpen = () => {
    if (agentShown()) return false
    try { return typeof isConversationActive === 'function' ? isConversationActive() === true : true } catch { return true }
  }

  const clearTimer = () => {
    if (!timer) return
    try { clearTimeout(timer) } catch { /* ignore */ }
    timer = null
  }
  const clearRetry = () => {
    if (!retryTimer) return
    try { cancelSchedule(retryTimer) } catch { /* ignore */ }
    retryTimer = null
  }
  const baselineOf = (id) => readStoredBaseline(storage, folder(), id)
  const rememberBaseline = (id, instructions) => writeStoredBaseline(storage, folder(), id, instructions)
  const hasDraft = (id) => hasSessionDraft(storage, id)
  const runningOf = (id) => byId()[id]?.running === true
  const armRetry = (id) => {
    if (retryTimer || stopped) return
    const t = schedule(() => {
      retryTimer = null
      if (stopped) return
      const current = homeSession.chosen() || id
      if (!current) return
      if (hasDraft(current)) { armRetry(current); return }
      checkRollover(current)
    }, rolloverRetryMs)
    retryTimer = t
    t?.unref?.()
  }
  /**
   * Plan 033: roll Hax's underlying DSH session over at the first open of a new day in the person's zone, or when Hax's
   * instructions changed since the session began. Never while a turn runs or the person has a draft; the fresh
   * session becomes the lead talk in the host note and this browser's stored home.
   */
  const checkRollover = (sessionId = null) => {
    if (stopped || typeof loadRollover !== 'function' || typeof rollOverLead !== 'function') return Promise.resolve(null)
    if (rolling) return rolling
    const id = sessionId || homeSession.chosen() || appMain()
    if (!id) return Promise.resolve(null)
    const task = (async () => {
      let state = null
      try {
        state = await loadRollover(id, baselineOf(id)?.instructions ?? null)
      } catch (error) {
        log('haxjobs: could not check the quiet rollover', error)
        return null
      }
      if (!state || stopped) return null
      if (state.session?.carry) setCarry(id, state.session.carry)
      const decision = rolloverDecision({
        today: state.today,
        instructions: state.instructions,
        session: state.session,
        stored: baselineOf(id),
      })
      if (!decision.due) {
        if (state.session && !state.session.instructions && state.instructions && !baselineOf(id)) rememberBaseline(id, state.instructions)
        return { rolled: false, due: false }
      }
      if (runningOf(id) || state.session?.running || state.session?.openTurn) {
        armRetry(id)
        return { rolled: false, wait: 'turn' }
      }
      if (hasDraft(id)) {
        armRetry(id)
        return { rolled: false, wait: 'draft' }
      }
      const chosenNow = homeSession.chosen()
      if (chosenNow && chosenNow !== id && alive(chosenNow)) return { rolled: false, reason: 'moved' }
      let out = null
      try {
        out = await rollOverLead(id, baselineOf(id)?.instructions ?? null)
      } catch (error) {
        log('haxjobs: could not roll the lead session over', error)
        armRetry(id)
        return null
      }
      if (!out || out.rolled !== true || typeof out.sessionId !== 'string' || !out.sessionId) {
        if (out?.wait === 'turn' || out?.wait === 'draft') armRetry(id)
        return out ?? { rolled: false }
      }
      const nextId = out.sessionId
      choose(nextId, true)
      if (typeof out.instructions === 'string' && out.instructions) rememberBaseline(nextId, out.instructions)
      clearRetry()
      if (!agentShown()) openSession(nextId)
      if (out.carry) primeCarry(nextId)
      return { rolled: true, sessionId: nextId, why: out.why ?? decision.why }
    })().catch((error) => { log('haxjobs: the quiet rollover failed', error); return null }).finally(() => { rolling = null })
    rolling = task
    return task
  }
  // Plan 047: fetch the handoff the host kept for a new session, so the person's first message there carries it.
  // The host's own summary replaces the plain handoff a few seconds later, so look again while it is still unsent.
  const primeCarry = (id, tries = 4) => {
    if (typeof loadRollover !== 'function' || !id) return
    Promise.resolve(loadRollover(id)).then((st) => {
      const carry = st?.session?.carry
      if (carry) setCarry(id, carry)
      if (carry && /\nEarlier in the conversation, one line per message:/.test(carry) && tries > 1) setTimeout(() => { if (hasCarry(id)) primeCarry(id, tries - 1) }, 6000)
    }, () => {})
  }
  // Plan 047 (owner, 22 December): the person's refresh. A new session of the same conversation, now, carrying a
  // handoff of this one; it waits for a running turn and keeps a typed draft rather than lose it.
  const refresh = async () => {
    if (stopped || typeof rollOverLead !== 'function') return { rolled: false, reason: 'unavailable' }
    if (rolling) await rolling.catch(() => null)
    const id = homeSession.chosen() || appMain()
    if (!id) return { rolled: false, reason: 'no-session' }
    if (runningOf(id)) return { rolled: false, wait: 'turn' }
    if (hasDraft(id)) return { rolled: false, wait: 'draft' }
    let out = null
    try { out = await rollOverLead(id, baselineOf(id)?.instructions ?? null, { manual: true }) } catch (error) {
      log('haxjobs: could not refresh the lead session', error)
      return { rolled: false, reason: 'failed' }
    }
    if (!out || out.rolled !== true || typeof out.sessionId !== 'string' || !out.sessionId) return out ?? { rolled: false }
    const nextId = out.sessionId
    choose(nextId, true)
    if (typeof out.instructions === 'string' && out.instructions) rememberBaseline(nextId, out.instructions)
    clearRetry()
    openSession(nextId)
    if (out.carry) primeCarry(nextId)
    return { rolled: true, sessionId: nextId }
  }
  const choose = (id, note = false) => {
    if (!id) return
    homeSession.choose(id)
    rememberHome(id)
    if (note) Promise.resolve(noteHome(id)).catch((e) => log('haxjobs: could not note the lead talk', e))
  }
  // The host note lives in the running server's memory, so a server restart or a fresh tab loses it. Keep the lead
  // talk in this browser too: the same browser reopens Hax on the person's talk instead of a blank new session.
  const homeKey = () => `haxjobs.home.${folder() ?? ''}`
  const storedHome = () => {
    try { const id = storage?.getItem?.(homeKey()); return typeof id === 'string' && id ? id : null } catch { return null }
  }
  const rememberHome = (id) => {
    if (!id) return
    try { storage?.setItem?.(homeKey(), id) } catch { /* private mode or no storage: the host note still works */ }
  }
  const readHome = async () => {
    let noted = null
    try { noted = await loadHome() } catch { noted = null }
    if (noted) { rememberHome(noted); return noted }
    return storedHome()
  }
  /**
   * First run after an upgrade, or a browser with no stored lead talk: DSH-created chats (`session-*`) are the
   * person's conversations; our `haxjobs-*` sessions are task runs. Pick the newest non-blank conversation so Hax
   * opens the lead talk rather than a restored run or a blank hero.
   */
  const leadCandidate = () => {
    const list = snap()
    const item = wsOf(list)
    if (!list?.byId || !item) return null
    const archived = new Set(wsSnap()?.archivedSessionIds ?? [])
    const rows = (item.sessionIds ?? [])
      .map((id) => list.byId[id])
      .filter((s) => s && s.blank !== true && !archived.has(s.id) && s.origin !== 'subagent' && s.origin !== 'side')
      .filter((s) => String(s.id).startsWith('session-'))
      .sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0))
    return rows[0]?.id ?? null
  }
  const openSession = (id) => {
    const service = uiWorkspace()
    if (!service || typeof service.openSession !== 'function') return false
    try { service.openSession(id); return true } catch (e) { log('haxjobs: could not open the home session', e); return false }
  }
  const startChat = () => {
    const service = uiWorkspace()
    const item = wsOf()
    if (!item?.workspaceId || !service || typeof service.startSession !== 'function') return false
    try { service.startSession(item.workspaceId); return true } catch (e) { log('haxjobs: could not start a chat', e); return false }
  }
  const revealConversation = () => {
    try { selectConversation?.() } catch (e) { log('haxjobs: could not open the conversation', e) }
  }
  const afterHome = (id) => {
    const current = id || homeSession.chosen()
    if (!stopped && current) void checkRollover(current)
    return current
  }

  /** The Hax row: DSH's conversation panel, on the lead/home session. */
  const openHax = () => {
    started = true
    agentWanted = null
    clearTimer()
    revealConversation()
    if (opening) return opening
    const startedFrom = appMain()
    opening = Promise.resolve(readHome()).then((id) => {
      if (stopped) return null
      const main = appMain()
      const movedToBlank = main !== startedFrom && byId()[main]?.blank === true
      if (id && alive(id)) {
        choose(id)
        if (main !== id && !movedToBlank) openSession(id)
        return afterHome(id)
      }
      const candidate = leadCandidate()
      if (candidate && alive(candidate)) {
        choose(candidate)
        if (main !== candidate && !movedToBlank) openSession(candidate)
        return afterHome(candidate)
      }
      if (main && alive(main)) {
        if (byId()[main]?.blank !== true) choose(main)
        return afterHome(main)
      }
      if (!movedToBlank) startChat()
      return afterHome(null)
    }).catch((e) => { log('haxjobs: could not open Hax', e); return null }).finally(() => { opening = null })
    return opening
  }

  /** An agent's row: the same conversation panel, on that agent's own chat. Hax's lead talk is left as it is. */
  const openAgent = async (id, { fresh = false } = {}) => {
    started = true
    clearTimer()
    agentWanted = id
    const from = shownMain()
    if (fresh && agentOfSession(from) === id && hasDraft(from)) return { rolled: false, wait: 'draft' }
    const out = await startAgentChat(id, { fresh })
    if (stopped || agentWanted !== id) return { rolled: false, reason: 'moved' }
    if (out.wait) return { rolled: false, wait: out.wait }
    revealConversation()
    if (shownMain() !== out.sessionId) openSession(out.sessionId)
    return { rolled: true, sessionId: out.sessionId }
  }
  /** Another place was opened, so a slow agent chat must not take the screen back. */
  const leave = () => { agentWanted = null }

  /** Follow the main view only to notice a New session becoming the person's lead talk; inspected runs do not replace it. */
  const observeMain = () => {
    if (stopped) return
    const list = snap()
    const item = wsOf(list)
    if (!item) return
    const main = mainViewSession(list, item)
    if (agentOfSession(main)) { lastMain = main; pendingBlank = null; return }
    const summary = main ? list?.byId?.[main] : null
    if (main && main !== lastMain) {
      lastMain = main
      pendingBlank = summary?.blank === true ? main : null
      return
    }
    // DSH may publish the main view before the session summary; notice a blank that arrives on the next read.
    if (main && pendingBlank === null && summary?.blank === true && homeSession.chosen() !== main) pendingBlank = main
    if (pendingBlank && main === pendingBlank && summary && summary.blank !== true && alive(main)) {
      const id = pendingBlank
      pendingBlank = null
      choose(id, true)
    }
    const chosen = homeSession.chosen()
    if (main && summary?.blank !== true && alive(main) && (!chosen || !alive(chosen))) choose(main)
  }

  /** On load: open the noted home once DSH's restore has settled in the person's workspace. */
  const boot = () => {
    if (started || stopped) return
    const list = snap()
    if (!list || (list.phase && list.phase !== 'ready')) return
    const item = wsOf(list)
    if (!list || !item) return
    const main = mainViewSession(list, item)
    if (!main && !anyMain()) return
    started = true
    clearTimer()
    const bootMain = main
    Promise.resolve(readHome()).then((id) => {
      if (stopped) return
      const listNow = snap()
      const mainNow = appMain()
      const changed = mainNow !== bootMain
      if (id && alive(id)) {
        choose(id)
        if (!changed && mainNow !== id && conversationOpen()) openSession(id)
        return afterHome(id)
      }
      const candidate = leadCandidate()
      if (candidate && alive(candidate)) {
        choose(candidate, true)
        if (!changed && mainNow !== candidate && conversationOpen()) openSession(candidate)
        return afterHome(candidate)
      }
      if (mainNow && alive(mainNow)) {
        if (listNow?.byId?.[mainNow]?.blank !== true) choose(mainNow, true)
        return afterHome(mainNow)
      }
      if (!changed && conversationOpen()) startChat()
      return afterHome(null)
    }).catch((e) => log('haxjobs: could not open the home talk', e))
  }

  const armTimer = () => {
    if (timer || started || stopped) return
    const t = setTimeout(() => {
      timer = null
      if (started || stopped) return
      const list = snap()
      if (!list || (list.phase && list.phase !== 'ready') || !wsOf()) return
      started = true
      Promise.resolve(readHome()).then((id) => {
        if (stopped) return
        const main = appMain()
        if (id && alive(id)) {
          choose(id)
          if (conversationOpen() && main !== id) openSession(id)
          return afterHome(id)
        }
        const candidate = leadCandidate()
        if (candidate && alive(candidate)) {
          choose(candidate, true)
          if (conversationOpen() && main !== candidate) openSession(candidate)
          return afterHome(candidate)
        }
        if (main && alive(main)) {
          if (byId()[main]?.blank !== true) choose(main, true)
          return afterHome(main)
        }
        if (conversationOpen()) startChat()
        return afterHome(null)
      }).catch((e) => log('haxjobs: could not open the home talk', e))
    }, restoreWaitMs)
    timer = t
    t?.unref?.()
  }

  const attach = () => {
    if (offSessions === null) {
      const src = sessions()
      if (typeof src?.subscribe === 'function') {
        try { offSessions = src.subscribe(touch) } catch { offSessions = null }
      }
    }
    if (offWorkspaces === null) {
      const src = workspacesList()
      if (typeof src?.subscribe === 'function') {
        try { offWorkspaces = src.subscribe(touch) } catch { offWorkspaces = null }
      }
    }
  }
  function touch() {
    if (stopped) return
    attach()
    observeMain()
    if (!started) { boot(); armTimer() }
  }

  const stop = () => {
    stopped = true
    clearTimer()
    clearRetry()
    try { globalThis.removeEventListener?.('focus', onFocus) } catch { /* ignore */ }
    try { offSessions?.() } catch { /* ignore */ }
    try { offWorkspaces?.() } catch { /* ignore */ }
    offSessions = null
    offWorkspaces = null
  }
  const onFocus = () => {
    if (stopped) return
    const current = homeSession.chosen() || appMain()
    if (current) void checkRollover(current)
  }
  try { globalThis.addEventListener?.('focus', onFocus) } catch { /* no global focus event */ }

  return { touch, start: touch, stop, openHax, openAgent, leave, boot, observeMain, alive, mainOf: appMain, checkRollover, refresh }
}

export default createHomeKeeper

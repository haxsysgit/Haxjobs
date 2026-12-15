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
import { appWorkspace, mainViewSession } from './sessions.js'
import { homeSession as defaultHomeSession } from './store.js'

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
  } = options

  let stopped = false
  let started = false
  let lastMain = null
  let pendingBlank = null
  let opening = null
  let timer = null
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
    const item = wsOf(list)
    if (item?.sessionIds && !item.sessionIds.includes(id)) {
      // A DSH-created conversation (session-*) can be live and openable before its workspace item lists it (seen on
      // the dev Hax talk). The home note and browser storage still name it; task runs (haxjobs-*) keep the check.
      return String(id).startsWith('session-') && !(list.byId?.[id]?.blank === true)
    }
    return true
  }
  const appMain = () => { const list = snap(); const item = wsOf(list); return item ? mainViewSession(list, item) : null }
  const anyMain = () => Object.values(byId()).some((s) => (s?.retainedBy?.mainView ?? 0) > 0)
  const conversationOpen = () => {
    try { return typeof isConversationActive === 'function' ? isConversationActive() === true : true } catch { return true }
  }

  const clearTimer = () => {
    if (!timer) return
    try { clearTimeout(timer) } catch { /* ignore */ }
    timer = null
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

  /** The Hax row: DSH's conversation panel, on the lead/home session. */
  const openHax = () => {
    started = true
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
        return id
      }
      const candidate = leadCandidate()
      if (candidate && alive(candidate)) {
        choose(candidate)
        if (main !== candidate && !movedToBlank) openSession(candidate)
        return candidate
      }
      if (main && alive(main)) {
        if (byId()[main]?.blank !== true) choose(main)
        return main
      }
      if (!movedToBlank) startChat()
      return null
    }).catch((e) => { log('haxjobs: could not open Hax', e); return null }).finally(() => { opening = null })
    return opening
  }

  /** Follow the main view only to notice a New session becoming the person's lead talk; inspected runs do not replace it. */
  const observeMain = () => {
    if (stopped) return
    const list = snap()
    const item = wsOf(list)
    if (!item) return
    const main = mainViewSession(list, item)
    const summary = main ? list?.byId?.[main] : null
    if (main && main !== lastMain) {
      lastMain = main
      pendingBlank = summary?.blank === true ? main : null
      return
    }
    // DSH may publish the main view before the session summary; notice a blank that arrives on the next read.
    if (main && pendingBlank === null && summary?.blank === true && homeSession.chosen() !== main) pendingBlank = main
    if (pendingBlank && main === pendingBlank && summary && summary.blank !== true) {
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
        return
      }
      const candidate = leadCandidate()
      if (candidate && alive(candidate)) {
        choose(candidate, true)
        if (!changed && mainNow !== candidate && conversationOpen()) openSession(candidate)
        return
      }
      if (mainNow && alive(mainNow)) {
        if (listNow?.byId?.[mainNow]?.blank !== true) choose(mainNow, true)
        return
      }
      if (!changed && conversationOpen()) startChat()
    }).catch((e) => log('haxjobs: could not open the home talk', e))
  }

  const armTimer = () => {
    if (timer || started || stopped) return
    const t = setTimeout(() => {
      timer = null
      if (started || stopped) return
      if (!snap() || !wsOf()) return
      started = true
      Promise.resolve(readHome()).then((id) => {
        if (stopped) return
        const main = appMain()
        if (id && alive(id)) {
          choose(id)
          if (conversationOpen() && main !== id) openSession(id)
          return
        }
        const candidate = leadCandidate()
        if (candidate && alive(candidate)) {
          choose(candidate, true)
          if (conversationOpen() && main !== candidate) openSession(candidate)
          return
        }
        if (main && alive(main)) {
          if (byId()[main]?.blank !== true) choose(main, true)
          return
        }
        if (conversationOpen()) startChat()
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
    try { offSessions?.() } catch { /* ignore */ }
    try { offWorkspaces?.() } catch { /* ignore */ }
    offSessions = null
    offWorkspaces = null
  }

  return { touch, start: touch, stop, openHax, boot, observeMain, alive, mainOf: appMain }
}

export default createHomeKeeper

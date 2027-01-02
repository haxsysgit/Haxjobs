// Plan 033 S7: Hax's conversation header layer (conversation.header.frame, a HOC seat in the conversation fork).
// On the person's Hax chats it replaces DSH's coding-chat header with the calm HaxJobs header: Hax mark and title,
// For you with the v3 sheet, and the mobile places bar. Task runs keep DSH's header so the run
// header, Stop and views still work. The hero greeting reads the v3 person read and keeps the generic headline when
// reads are absent.
import { needsWaitingCount } from './places.js'
import React, { useEffect, useRef, useState } from 'react'
import { Icon, Mark, ICON_PATHS } from './v3/icons.jsx'
import { NeedsButton, NeedsSidebar } from './v3/NeedsYou.jsx'
import { ElicitationPanel } from './v3/ElicitationPanel.jsx'
import { NotificationsSheet } from './v3/Notifications.jsx'
import { WatchSheet } from './v3/WatchSheet.jsx'
import { useV3, getV3, loadV3, reloadV3, rememberPlace, openDeskRun } from './v3/store.js'
import { shapeNotifications } from './foryou.js'
import { homeSession } from './store.js'
import { schemeOf } from './look.js'
import { HaxMobileNav } from './HaxMobileNav.jsx'
import { TalkPicker } from './TalkPicker.jsx'
import { AGENT_PLACE, agentOfSession } from './agent-chats.js'
import { Bot } from './Bot.jsx'
import { botUrl } from './bots.js'
import { UndoHost } from './v3/undo.js'
import { PlanButton, PlanPage, usePlanOpen } from './plan.jsx'
import { closePlan } from './plan.js'
import { holdTalkLook } from './talk-look.js'
import { isHaxConversation, heroFirstName, heroGreeting, headerWorkState } from './hax-header.js'
import { useArtifacts } from './artifact-store.js'
import { liveQuestionPages } from './v3/question-card.js'
import CSS_V3 from './v3/v3.css'
import CSS_INBOX from './v3/inbox.css'
import CSS_HEADER from './hax-header.css'
import CSS_MOBILE from './hax-mobile-nav.css'
import CSS_TOKENS from './hax-tokens.css'

/** `conversation.header.frame` HOC layer: Hax chats get HaxHeader, task runs get the stock DSH header. */
export function HaxHeaderLayer({ children, sessionId, useSessions, useSessionStatus, useTheme, select }) {
  const theme = schemeOf(useTheme)
  // Subscribe to the session list so a switch to a task run or a new chat re-evaluates the header choice.
  const list = typeof useSessions === 'function' ? useSessions((s) => s) : null
  const statuses = typeof useSessionStatus === 'function' ? useSessionStatus((s) => s) : null
  if (!isHaxConversation(sessionId, homeSession.chosen())) return children
  return <HaxHeader theme={theme} select={select} agentId={agentOfSession(sessionId)} list={list} statuses={statuses} sessionId={sessionId} />
}

/** Plan 047 (owner, 22 December): a fresh session of the same conversation, carrying a handoff of this one. */
function RefreshButton({ agentId = null, name = 'Hax' }) {
  const [state, setState] = useState({ busy: false, note: null })
  useEffect(() => {
    if (!state.note) return undefined
    const t = setTimeout(() => setState((s) => ({ ...s, note: null })), 4000)
    return () => clearTimeout(t)
  }, [state.note])
  const run = async () => {
    if (state.busy || typeof globalThis.__HAXJOBS_REFRESH__ !== 'function') return
    setState({ busy: true, note: null })
    let out = null
    try { out = await globalThis.__HAXJOBS_REFRESH__(agentId) } catch { out = null }
    const note = out?.rolled ? 'Fresh session started'
      : out?.wait === 'turn' ? `${name} is working; refresh when it finishes`
        : out?.wait === 'draft' ? 'Send or clear your message first'
          : 'Could not start a fresh session'
    setState({ busy: false, note })
  }
  return (
    <span className="hax-refresh-wrap">
      <button type="button" className={`hax-refresh${state.busy ? ' is-busy' : ''}`} onClick={run} disabled={state.busy}
        aria-label="Fresh session" title={`Fresh session: ${name} picks up its latest instructions and carries this conversation over`}>
        <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M20 11a8 8 0 1 0-2.3 5.7" /><path d="M20 4v7h-7" />
        </svg>
        <span className="hax-refresh-label">Fresh</span>
      </button>
      {state.note ? <span className="hax-refresh-note" role="status">{state.note}</span> : null}
    </span>
  )
}

export function HaxHeader({ theme, select = null, agentId = null, list = null, statuses = null, sessionId = null }) {
  const state = useV3()
  const artifacts = useArtifacts()
  // Plan 047: an agent's chat is this same view with the agent's name on it.
  const saved = agentId ? (state.data.team?.roster?.agents ?? []).find((a) => a.id === agentId) : null
  const name = agentId ? saved?.team_name ?? 'Agent' : 'Hax'
  const headRef = useRef(null)
  const [notifications, setNotifications] = useState(false)
  const [notificationNonce, setNotificationNonce] = useState(0)
  const [needsFocus, setNeedsFocus] = useState(null)
  const [learningOpen, setLearningOpen] = useState(false)
  // Plan 059 slice 3E: the real watch tower opens from the watch artifact on the conversation, as it does on a page.
  const [watchOpen, setWatchOpen] = useState(false)
  const notifShape = shapeNotifications(state.data.foryou)
  const notifUnread = notifShape.notificationCounts.unread || 0
  // Plan 048: the plan takes the side of the window while it is open; Needs you comes back when it closes.
  const planOpen = usePlanOpen() !== null && !agentId
  const elicitation = state.data.elicitation
  const current = sessionId ? list?.byId?.[sessionId] : null
  const currentStatus = sessionId ? (typeof statuses?.get === 'function' ? statuses.get(sessionId) : statuses?.[sessionId]) : null
  const working = Boolean((currentStatus?.running ?? current?.running) === true)
  // Plan 059 slice 3C: a live HaxJobs question means the turn is waiting for the person, not working.
  const liveQuestions = sessionId ? liveQuestionPages(artifacts.artifacts, sessionId).length : 0
  const headWork = headerWorkState({ running: working, liveQuestions })

  useEffect(() => { loadV3().catch(() => {}); reloadV3(['plan']).catch(() => {}) }, [])
  useEffect(() => { if (agentId) rememberPlace(AGENT_PLACE, agentId); else rememberPlace('hj-hax') }, [agentId])
  useEffect(() => {
    const root = document.documentElement
    if (!agentId) return undefined
    root.dataset.hjTalk = name
    root.style.setProperty('--hj-talk-name', JSON.stringify(name))
    root.style.setProperty('--hj-talk-avatar', botUrl({ look: saved?.look, tone: saved?.tone }))
    return () => { delete root.dataset.hjTalk; root.style.removeProperty('--hj-talk-name'); root.style.removeProperty('--hj-talk-avatar') }
  }, [agentId, name, saved?.look, saved?.tone])

  // Keep For you's count fresh while Hax stays open: on focus and gently every twenty seconds.
  useEffect(() => {
    const refresh = () => { reloadV3(['foryou', 'approvals', 'team', 'plan', 'elicitation']).catch(() => {}) }
    globalThis.addEventListener?.('focus', refresh)
    const timer = setInterval(refresh, 20000)
    return () => { clearInterval(timer); globalThis.removeEventListener?.('focus', refresh) }
  }, [])

  // The mobile CSS needs to keep the DSH composer clear of the fixed places bar; only while Hax's header is mounted.
  useEffect(() => holdTalkLook(), [])

  // chat.css relabels DSH's turn fold "What Hax did" with CSS text, which a screen reader does not hear; give the same
  // buttons that name so the fold reads as it looks, not as "What Hax didCompleted in".
  useEffect(() => {
    if (typeof MutationObserver !== 'function' || typeof document === 'undefined') return undefined
    const label = () => {
      for (const b of document.querySelectorAll('[data-chat-flow-kind="turn-process"] button[data-turn-process]')) if (b.getAttribute('aria-label') !== `What ${name} did`) b.setAttribute('aria-label', `What ${name} did`)
    }
    label()
    const watch = new MutationObserver(label)
    watch.observe(document.body, { childList: true, subtree: true })
    return () => watch.disconnect()
  }, [name])

  // Publish the personalised greeting for the fork's hero; the generic headline stays when the person read is absent.
  useEffect(() => {
    try { globalThis.__HAXJOBS_HERO__ = agentId ? saved?.hello ?? `${name} here. What should I look at first?` : heroGreeting(heroFirstName(state)) } catch { /* ignore */ }
    try { globalThis.dispatchEvent?.(new Event('haxjobs:person')) } catch { /* ignore */ }
  }, [state.loaded, state.person?.first, agentId, name, saved?.hello])

  useEffect(() => {
    // UI-1, 16 December: Needs you is the temporary sidebar; the bell opens Notifications. The old board event opens
    // Needs you while anything blocks, else Notifications.
    const openNeeds = (event) => {
      const d = event?.detail && typeof event.detail === 'object' ? event.detail : {}
      if (d.view === 'all') { setNotificationNonce(Date.now()); setNotifications(true); return }
      closePlan()
      setNeedsFocus({ id: typeof d.id === 'string' && d.id ? d.id : null, nonce: Date.now(), toggle: d.toggle === true })
    }
    const openNotifications = () => { setNotificationNonce(Date.now()); setNotifications(true) }
    // Plan 059 slice 3E: the watch artifact's Open watch calls the real store action; the tower sheet reads the watch.
    const openWatchSheet = () => { setWatchOpen(true); reloadV3(['watch']).catch(() => {}) }
    const openLearning = () => setLearningOpen(true)
    const openForYou = () => {
      if (needsWaitingCount(getV3().data).count > 0) openNeeds()
      else { setNotificationNonce(Date.now()); setNotifications(true) }
    }
    globalThis.addEventListener?.('haxjobs:open-foryou', openForYou)
    globalThis.addEventListener?.('haxjobs:open-needs', openNeeds)
    globalThis.addEventListener?.('haxjobs:open-notifications', openNotifications)
    globalThis.addEventListener?.('haxjobs:open-watch', openWatchSheet)
    globalThis.addEventListener?.('haxjobs:open-learning', openLearning)
    return () => {
      globalThis.removeEventListener?.('haxjobs:open-foryou', openForYou)
      globalThis.removeEventListener?.('haxjobs:open-needs', openNeeds)
      globalThis.removeEventListener?.('haxjobs:open-notifications', openNotifications)
      globalThis.removeEventListener?.('haxjobs:open-watch', openWatchSheet)
      globalThis.removeEventListener?.('haxjobs:open-learning', openLearning)
    }
  }, [])

  return (
    <div className={`hj3 hax-shell${planOpen ? ' has-plan' : ''}`} data-theme={state.theme || theme} data-hj-theme={state.themeId}>
      <style>{CSS_V3 + CSS_HEADER + CSS_MOBILE + CSS_TOKENS + CSS_INBOX}</style>
      <header className="hax-head" aria-label={name} ref={headRef}>
        <div className="hax-head-id">
          <span className="hax-head-mark" aria-hidden="true">{agentId ? <Bot agent={saved} size={32} /> : <Mark size={32} />}</span>
          <TalkPicker name={name} current={agentId} team={state.data.team} list={list} statuses={statuses} select={select} />
          {agentId && saved ? <span className="hax-head-role">{saved.name}</span> : null}
        </div>
        {headWork === 'waiting' ? (
          <span className="hax-head-waiting" role="status" aria-label={`${name} is waiting for your answer.`}>
            <span className="hax-head-dot" aria-hidden="true" />Waiting for you
          </span>
        ) : working ? (
          <button type="button" className="hax-head-working" onClick={() => openDeskRun(sessionId || null)} aria-label={`${name} is working. Open the run.`}>
            <span className="hax-head-dot" aria-hidden="true" />{name} is working<span>View</span>
          </button>
        ) : null}
        <div className="hax-head-actions">
          {agentId ? null : <PlanButton />}
          <RefreshButton agentId={agentId} name={name} />
          <button type="button" className={`foryou notif-bell${notifUnread ? ' has-unread' : ''}`} onClick={() => { setNotificationNonce(Date.now()); setNotifications(true) }}
            aria-label={`Notifications: ${notifUnread} unread ${notifUnread === 1 ? 'item' : 'items'}`}
            aria-haspopup="dialog">
            {/* UI-1: the bell is Notifications; Needs you is the temporary sidebar. */}
            <Icon name={ICON_PATHS.bell ? 'bell' : 'tray'} size={15} />
            <span className="hax-header-label">Notifications</span>
            {notifUnread ? <span className="n">{notifUnread}</span> : null}
          </button>
          <NeedsButton />
        </div>
      </header>
      {planOpen ? <PlanPage /> : null}
      {!planOpen ? <NeedsSidebar focus={needsFocus} /> : null}
      {learningOpen && elicitation ? <ElicitationPanel elicitation={elicitation} onClose={() => setLearningOpen(false)} /> : null}
      {notifications ? <NotificationsSheet key={notificationNonce} onClose={() => setNotifications(false)} /> : null}
      {watchOpen ? <WatchSheet onClose={() => setWatchOpen(false)} /> : null}
      <HaxMobileNav place="search" />
      <UndoHost />
    </div>
  )
}

export default HaxHeader

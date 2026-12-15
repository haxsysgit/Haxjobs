import React, { useEffect, useState, useSyncExternalStore } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { TodayPage, RolePage } from './proto/Shell.jsx'
import { Welcome } from './Welcome.jsx'
import { ThreadRender } from './proto/thread-context.js'
import { LiveThread } from './LiveThread.jsx'
import { people, needs, roles } from './data.js'
import { loadOnboarding, loadMail, op } from './live.js'
import { appStore, useApp, placePaths } from './store.js'
import { PlaceFrame, Follow } from './Place.jsx'
import { placeById } from './places.js'
import { schemeOf } from './look.js'

const SEARCH = placeById('search')

/**
 * Plan 032 S1: Your search, the place that holds Hax's conversation (the session this panel retains), the first run
 * while setup is open, and a role's own page with its talk. The column, the other places and their pages are no
 * longer drawn here: each is its own `main` panel.
 */
export function HaxApp({ useTheme, useChat, useSession, inputActions, renderSlot, currentId, onSelect, onNew, selectPanel, useDocumentPortal, useDocumentViewport }) {
  const { data, error: readError } = useApp()
  const [setup, setSetup] = useState(undefined)
  const [skipped, setSkipped] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [walk, setWalk] = useState(null)
  const [answer, setAnswer] = useState('')
  const [sent, setSent] = useState(null)
  const [browser, setBrowser] = useState(null)
  const routeKey = useSyncExternalStore(placePaths.subscribe, () => `${placePaths.version('search')}|${placePaths.get('search')}`)
  const path = routeKey.slice(routeKey.indexOf('|') + 1)
  const at = useSyncExternalStore(placePaths.subscribe, () => placePaths.here('search'))
  const role = at.startsWith('/t/') ? roles.find((r) => r.app_id === decodeURIComponent(at.slice(3))) : null
  const crumb = role ? [role.company, role.role].filter(Boolean).join(', ') : null

  const scheme = schemeOf(useTheme)
  const reload = () => appStore.reload()
  useEffect(() => { appStore.ensure().catch((e) => setError(String(e?.message ?? e))) }, [])
  // The setup view is the onboarding read; after each answer it is read alone, so the next card is the pack's own next.
  useEffect(() => { if (data && setup === undefined) setSetup(data.onboarding ?? null) }, [data])
  useEffect(() => {
    if (!currentId) { setBrowser(null); return undefined }
    let live = true
    let timer = null
    const read = async () => {
      try {
        const r = await fetch(`/haxjobs/browser?session=${encodeURIComponent(currentId)}`, { headers: { accept: 'application/json' }, cache: 'no-store' })
        const b = await r.json().catch(() => null)
        if (live) setBrowser(b?.ok ? b : null)
      } catch { if (live) setBrowser(null) }
      finally { if (live) timer = setTimeout(read, 3000) }
    }
    read()
    return () => { live = false; clearTimeout(timer) }
  }, [currentId])

  const saveAnswer = async (key, value) => {
    setError(null)
    try {
      const out = key === 'path' ? await op({ op: 'onboard_path', path: value }) : await op({ op: 'onboard_answer', key, value })
      const view = await loadOnboarding()
      setSetup(view)
      return out.next ?? view.next
    } catch (e) { setError(String(e?.message ?? e)); throw e }
  }
  const uploadDoc = async (file) => {
    const base64 = await new Promise((resolve, reject) => {
      const r = new FileReader()
      r.onload = () => resolve(String(r.result).split(',')[1] ?? '')
      r.onerror = () => reject(r.error ?? new Error('the file could not be read'))
      r.readAsDataURL(file)
    })
    const res = await fetch('/haxjobs/document', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify({ name: file.name, base64, what: 'CV' }) })
    const body = await res.json().catch(() => null)
    if (!res.ok || body?.ok === false) throw new Error(body?.error || 'the CV could not be saved')
    return body.document?.stored ?? body.document?.name
  }
  const startRead = async (name) => {
    try { await op({ op: name }) } catch (e) { setError(String(e?.message ?? e)) }
  }
  // Plan 011.5: the Connect your email step. The op opens Google sign-in in the browser; on success the app refreshes
  // the mail read alone (not the whole setup, so the step can show its success state) and every screen that draws it
  // is current. A failure goes back to the step, never to the flow.
  const refreshMail = async () => {
    const mail = await loadMail().catch(() => null)
    if (!data) { await reload(); return mail }
    appStore.patch({ mail })
    return mail
  }
  const connectMail = async () => {
    setError(null)
    const out = await op({ op: 'mail_connect' })
    try { await refreshMail() } catch (e) { console.warn('haxjobs: could not refresh after connecting mail', e) }
    return out
  }
  const walkThrough = (role, out) => {
    setWalk({ ...role, sessionId: out?.sessionId ?? null })
    if (role?.url) { try { globalThis.open?.(role.url, '_blank', 'noopener') } catch {} }
  }
  const answerNeed = async () => {
    const card = needs?.card
    if (!card || !answer.trim()) return
    try { await op({ op: 'onboard_needs_answer', id: card.id, value: answer.trim() }); setAnswer(''); await reload() } catch (e) { setError(String(e?.message ?? e)) }
  }
  const markSent = async () => {
    if (!walk?.app_id) return
    try { await op({ op: 'mark_sent', app_id: walk.app_id }); setSent({ company: walk.company, role: walk.role }); setWalk(null); await reload() } catch (e) { setError(String(e?.message ?? e)) }
  }
  const finish = async () => {
    setBusy(true); setError(null)
    try {
      const answers = setup?.answers ?? {}
      await op({ op: 'onboard_finish' })
      const next = await reload()
      setSetup(next.onboarding ?? null)
      // A CV or LinkedIn is being read by Hax's own task; it will find the first roles when it has the record. A
      // beginner has no reading to wait for, so Hax starts the first role now, in the thread they are about to see.
      if (!answers.cv && !answers.linkedin && !next.onboarding?.first?.roles?.length) {
        const out = await op({ op: 'onboard_first' })
        if (out.sessionId) onSelect?.(out.sessionId)
        setTimeout(() => { reload().catch(() => {}) }, 12000)
      } else if (!next.onboarding?.first?.roles?.length) {
        // A CV or LinkedIn is reading. Land on a fresh conversation so the old test chats are not what the person sees.
        onNew?.()
      } else {
        onNew?.()
      }
    } catch (e) { setError(String(e?.message ?? e)) } finally { setBusy(false) }
  }

  const frame = (children) => <PlaceFrame place={SEARCH} useTheme={useTheme} select={selectPanel} crumb={crumb} extra={<BrowserChip browser={browser} />} useDocumentPortal={useDocumentPortal} useDocumentViewport={useDocumentViewport}>{children}</PlaceFrame>
  if (!data && (readError || error)) return frame(<p className="hx-place-note" role="alert">{readError || error}</p>)
  if (setup === undefined || !data) return frame(<Loading />)
  if (setup && setup.state !== 'done' && !skipped) return frame(<Welcome theme={scheme} view={setup} onAnswer={saveAnswer} onFinish={finish} onSkip={() => setSkipped(true)} busy={busy} error={error} onUpload={uploadDoc} onStartRead={startRead} mail={data?.mail ?? null} onMailConnect={connectMail} />)

  return frame(
    <>
      <ThreadRender.Provider value={(thread) => <LiveThread thread={thread} browser={browser} useChat={useChat} useSession={useSession} inputActions={inputActions} renderSlot={renderSlot} onRefresh={reload} onWalk={walkThrough} />}>
        <MemoryRouter key={routeKey} initialEntries={[path]}>
          <Follow place={SEARCH} select={selectPanel} />
          <Routes>
            <Route path="/" element={<TodayPage />} />
            <Route path="/t/:id" element={<RolePage />} />
            <Route path="*" element={null} />
          </Routes>
        </MemoryRouter>
      </ThreadRender.Provider>
      {sent ? (
        <div className="hx-toast" role="status">
          <span className="grow">Sent to {sent.company}. Hax is watching for a reply.</span>
          <button className="link" onClick={() => setSent(null)}>Close</button>
        </div>
      ) : null}
      {walk ? (
        <div className="hx-walk-scrim" onClick={() => setWalk(null)}>
          <div className="hx-walk" role="dialog" aria-modal="true" aria-label="Your application" onClick={(e) => e.stopPropagation()}>
            <div className="hx-walk-head"><span className="hx-walk-kicker">Your application</span><button className="hx-icon-btn" aria-label="Close" onClick={() => setWalk(null)}>✕</button></div>
            <h2>{walk.company}</h2>
            <p className="muted">{walk.role}</p>
            {needs?.card ? (
              <div className="hx-walk-ask">
                <label htmlFor="hx-walk-answer">{needs.card.question}</label>
                <textarea id="hx-walk-answer" rows={3} value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder="In your own words" autoFocus />
                <button className="btn primary" onClick={answerNeed} disabled={!answer.trim()}>Save this answer</button>
              </div>
            ) : (
              <p>Nothing else is missing right now. Hax is filling what your record knows.</p>
            )}
            {(people ?? []).filter((p) => p.company === walk.company).slice(0, 2).map((p) => <p key={p.id} className="hx-walk-note">Contact: {p.name}{p.role ? `, ${p.role}` : ''}</p>)}
            <p className="hx-walk-note">The application is open in a new tab. Hax will stop and ask you here, or in its chat, for every field your record cannot answer. Nothing is sent until you press Submit yourself.</p>
            <div className="row" style={{ gap: 8, marginTop: 12, flexWrap: 'wrap' }}><button className="btn" onClick={() => { if (walk.sessionId) onSelect?.(walk.sessionId); setWalk(null) }}>Open Hax's chat</button><button className="btn quiet" onClick={() => setWalk(null)}>Close</button><button className="btn primary" onClick={markSent}>I sent it</button></div>
          </div>
        </div>
      ) : null}
      {error ? <p className="hx-app-error" role="alert">{error}</p> : null}
    </>
  )
}

/** The browser Hax is driving, while it is (Plan 029: a status, not a pane). */
function BrowserChip({ browser }) {
  if (!browser?.active) return null
  const doing = browser.status === 'working' ? browser.action?.label : browser.status === 'waiting' ? 'Waiting for you' : browser.status === 'blocked' || browser.status === 'stopped' ? 'Stopped' : 'Idle'
  return <span className={`hx-browser-chip ${browser.status}`} title={`${browser.host || 'Browser'}: ${browser.action?.label || 'working'}`}><span className="dot" /><span className="hx-browser-chip-host">{browser.host || 'Browser'}</span><span className="hx-browser-chip-action">{doing}</span></span>
}

function Loading() {
  return <div className="hx-loading"><span className="hx-pulse" /><span>Reading your search…</span></div>
}

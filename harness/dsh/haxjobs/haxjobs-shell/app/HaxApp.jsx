import React, { useEffect, useMemo, useState } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { MotionConfig } from 'framer-motion'
import { Shell, TodayPage, RolePage, PersonPage } from './proto/Shell.jsx'
import { ListPage } from './proto/ListPage.jsx'
import { LinePage } from './proto/LinePage.jsx'
import { RolesPage } from './proto/RolesPage.jsx'
import { PeoplePage } from './proto/PeoplePage.jsx'
import { YouPage } from './proto/YouPage.jsx'
import { Welcome } from './Welcome.jsx'
import { ThreadRender } from './proto/thread-context.js'
import { LiveThread } from './LiveThread.jsx'
import { fill, decisions, people, needs, mailNeedsReconnect } from './data.js'
import { loadApp, loadOnboarding, loadMail, op } from './live.js'
import { chatRows } from './sessions.js'

const THEME_KEY = 'haxjobs.theme.v1'
const SKIN_KEY = 'haxjobs.skin.v1'
const PINS_KEY = 'haxjobs.pins.v1'
const read = (k, d) => { try { return globalThis.localStorage?.getItem(k) ?? d } catch { return d } }
const write = (k, v) => { try { globalThis.localStorage?.setItem(k, v) } catch {} }
const pinsOf = () => { try { const v = JSON.parse(read(PINS_KEY, '[]')); return Array.isArray(v) ? v.filter((x) => typeof x === 'string').slice(0, 12) : [] } catch { return [] } }
const queryTheme = () => { try { const t = new URLSearchParams(globalThis.location?.search).get('hjtheme'); return t === 'light' || t === 'dark' ? t : null } catch { return null } }
const querySkin = () => { try { const s = new URLSearchParams(globalThis.location?.search).get('hjskin'); return s || null } catch { return null } }

/** The app: the prototype's window, its pages and its setup, over the live reads. */
export function HaxApp({ useSessions, useWorkspaces, useSessionStatus, useChat, useSession, inputActions, renderSlot, currentId, onSelect, onNew, workspace, chats }) {
  const [theme, setTheme] = useState(() => queryTheme() ?? (read(THEME_KEY, 'dark') === 'light' ? 'light' : 'dark'))
  const [skin, setSkin] = useState(() => querySkin() ?? read(SKIN_KEY, 'hax'))
  const [motion, setMotion] = useState(() => read('haxjobs.motion.v1', 'Full'))
  const [data, setData] = useState(null)
  const [setup, setSetup] = useState(undefined)
  const [skipped, setSkipped] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [pins, setPins] = useState(pinsOf)
  const [walk, setWalk] = useState(null)
  const [answer, setAnswer] = useState('')
  const [sent, setSent] = useState(null)
  const [browser, setBrowser] = useState(null)
  const sessList = useSessions ? useSessions((s) => s) : null
  const workspaces = useWorkspaces ? useWorkspaces((s) => s) : null
  const statuses = useSessionStatus ? useSessionStatus((s) => s) : null

  useEffect(() => { document.documentElement.setAttribute('data-theme', theme); write(THEME_KEY, theme) }, [theme])
  useEffect(() => { document.documentElement.setAttribute('data-skin', skin); write(SKIN_KEY, skin) }, [skin])
  useEffect(() => { write('haxjobs.motion.v1', motion) }, [motion])

  const reload = async () => {
    const next = await loadApp()
    fill(next)
    setData(next)
    setSetup(next.onboarding)
    return next
  }
  useEffect(() => { reload().catch((e) => setError(String(e?.message ?? e))) }, [])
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

  const computedRows = useMemo(() => chatRows({ list: sessList, workspaces, statuses, workspace }), [sessList, workspaces, statuses, workspace])
  const rows = chats?.length ? chats : computedRows
  const need = (decisions ?? []).length + (mailNeedsReconnect() ? 1 : 0)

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
    const next = { ...data, mail }
    fill(next)
    setData(next)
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
  const pin = (id) => { const next = pins.includes(id) ? pins.filter((x) => x !== id) : [id, ...pins].slice(0, 12); setPins(next); write(PINS_KEY, JSON.stringify(next)) }

  if (setup === undefined) return <Frame theme={theme} skin={skin}><Loading /></Frame>
  if (setup && setup.state !== 'done' && !skipped) return <Frame theme={theme} skin={skin}><Welcome theme={theme} view={setup} onAnswer={saveAnswer} onFinish={finish} onSkip={() => setSkipped(true)} busy={busy} error={error} onUpload={uploadDoc} onStartRead={startRead} mail={data?.mail ?? null} onMailConnect={connectMail} /></Frame>
  if (!data) return <Frame theme={theme} skin={skin}><Loading /></Frame>

  return (
    <Frame theme={theme} skin={skin} motion={motion}>
      <ThreadRender.Provider value={(thread) => <LiveThread thread={thread} browser={browser} useChat={useChat} useSession={useSession} inputActions={inputActions} renderSlot={renderSlot} onRefresh={reload} onWalk={walkThrough} />}>
        <MemoryRouter initialEntries={['/']}>
          <Routes>
            <Route path="/" element={<Shell theme={theme} setTheme={setTheme} chats={rows} currentId={currentId} pinned={pins} onPin={pin} need={need} onSelect={onSelect} onNew={onNew} browser={browser} />}>
              <Route index element={<TodayPage />} />
              <Route path="t/:id" element={<RolePage />} />
              <Route path="p/:id" element={<PersonPage />} />
              <Route path="list/:id" element={<ListPage />} />
              <Route path="line/:id" element={<LinePage />} />
              <Route path="roles" element={<RolesPage />} />
              <Route path="roles/:tab" element={<RolesPage />} />
              <Route path="people" element={<PeoplePage />} />
              <Route path="you" element={<YouPage theme={theme} setTheme={setTheme} skin={skin} setSkin={setSkin} motionPref={motion} setMotionPref={setMotion} onRefresh={reload} />} />
              <Route path="you/:section" element={<YouPage theme={theme} setTheme={setTheme} skin={skin} setSkin={setSkin} motionPref={motion} setMotionPref={setMotion} onRefresh={reload} />} />
            </Route>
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
    </Frame>
  )
}

function Frame({ theme, skin, motion = 'Full', children }) {
  return (
    <MotionConfig reducedMotion={motion === 'Off' ? 'always' : 'user'}>
      <div className="hx-app" data-theme={theme} data-skin={skin}>
        <Style />
        {children}
      </div>
    </MotionConfig>
  )
}

function Loading() {
  return <div className="hx-loading"><span className="hx-pulse" /><span>Reading your search…</span></div>
}

import CSS_FONTS from './fonts.css'
import CSS_APP from './styles.css'
import CSS_HAX from './hax.css'
import CSS_THEMES from './themes.css'
import CSS_OWN from './app.css'
const CSS = [CSS_FONTS, CSS_APP, CSS_HAX, CSS_THEMES, CSS_OWN].join('\n')
function Style() { return <style>{CSS}</style> }

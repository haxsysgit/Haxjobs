// Plan 043 slice 4: the start card before the first Hax conversation. It offers the three ways in, then gets out of the
// way. It never asks a question of its own; the person's words and documents go into Hax, where elicitation happens.
import React, { useEffect, useRef, useState } from 'react'
import { uploadDocument } from '../live.js'
import { useV3 } from './store.js'
import { Icon } from './icons.jsx'
import CSS_START from './start.css'

const canSend = (inputActions) => typeof inputActions?.setDraft === 'function' && typeof inputActions?.submit === 'function'

export function StartCard({ useChat, useSession, inputActions }) {
  const state = useV3()
  const data = state.data || {}
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [show, setShow] = useState(true)
  const fileRef = useRef(null)
  let order = null
  let session = null
  try {
    if (typeof useChat === 'function') order = useChat((s) => s?.order)
    if (typeof useSession === 'function') session = useSession((s) => s)
  } catch { order = null; session = null }
  // Plan 054: DSH rc.3 can have a loaded session whose conversation order is not yet exposed to this dock.
  // The session's own blank flag is false as soon as the chat has a message or a saved turn.
  const hasMessages = (Array.isArray(order) && order.length > 0) || session?.blank === false
  const elicitation = data.elicitation || null
  const hasElicitation = Boolean(elicitation && (elicitation.started || elicitation.goal || elicitation.strategy || (elicitation.questions?.length ?? 0) > 0 || (elicitation.hypotheses?.length ?? 0) > 0))
  // An existing search with a strategy is never a first-run screen, whatever the session snapshot says.
  const hasWork = Boolean(data.strategies?.strategies?.length)
  // Plan 059: a waiting approval is the next step; the first-run prompt gets out of its way.
  const hasApproval = Boolean(data.approvals?.pending?.length)

  useEffect(() => {
    if (!show || !document?.querySelector) return
    // The DSH composer is the real place to type. The card only gets out of its way until a conversation starts.
    if (hasMessages) setShow(false)
  }, [show, hasMessages])

  const openUpload = () => { setError(''); fileRef.current?.click?.() }
  const upload = async (event) => {
    const file = event?.target?.files?.[0]
    if (!file) return
    setBusy(true); setError('')
    try {
      const base64 = await new Promise((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result).split(',')[1] || '')
        reader.onerror = () => reject(new Error('The file could not be read.'))
        reader.readAsDataURL(file)
      })
      if (!base64) throw new Error('The file was empty.')
      await uploadDocument({ name: file.name, base64, what: 'CV' })
      if (!canSend(inputActions)) throw new Error('The chat is not ready yet.')
      inputActions.setDraft('I have uploaded my CV. Please read it and get me started.')
      inputActions.submit()
      setShow(false)
    } catch (err) { setError(String(err?.message ?? err) || 'The CV could not be uploaded.') } finally { setBusy(false) }
  }
  const paste = () => {
    setError('')
    if (canSend(inputActions)) {
      inputActions.setDraft('Here is my profile or the start of it:\n\n')
      const box = document.querySelector('[contenteditable="true"]')
      if (box && typeof box.focus === 'function') box.focus()
    }
  }
  const talk = () => {
    setError('')
    const box = document.querySelector('[contenteditable="true"]')
    if (box && typeof box.focus === 'function') box.focus()
  }
  if (!show || hasMessages || hasElicitation || hasWork || hasApproval) return null
  return (
    <div className="hax-start-shell">
      <div className="hax-start" role="region" aria-label="Start with what you have">
        <style>{CSS_START}</style>
        <div className="hax-start-top"><span>Start here<i aria-hidden="true">·</i>Hax</span><span className="hax-start-status">Active</span></div>
        <div className="hax-start-head">
          <h2>Start with what you have.</h2>
          <p>Upload a CV, paste a profile, or just start talking.</p>
        </div>
        <div className="hax-start-options">
          <button type="button" className="hax-start-option" onClick={openUpload} disabled={busy}><Icon name="upload" size={18} /><span><strong>{busy ? 'Uploading…' : 'Upload a CV'}</strong><small>PDF, Word or text · Hax reads it for your profile</small></span></button>
          <button type="button" className="hax-start-option" onClick={paste} disabled={busy}><Icon name="file" size={18} /><span><strong>Paste a profile</strong><small>A CV, a work history or a few notes</small></span><Icon name="arrow" size={15} /></button>
          <button type="button" className="hax-start-option" onClick={talk} disabled={busy}><Icon name="edit" size={18} /><span><strong>Just talk</strong><small>Tell Hax what you want next, in your own words</small></span><Icon name="arrow" size={15} /></button>
          <input ref={fileRef} className="hax-start-file" type="file" hidden accept=".txt,.md,.pdf,.docx" onChange={upload} aria-label="Choose a CV file" />
        </div>
        {error ? <p className="hax-start-error" role="alert">{error}</p> : null}
      </div>
    </div>
  )
}

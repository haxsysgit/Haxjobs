// Plan 041 S2: HaxJobs' own current-chat access picker in the composer. Switching still goes through DSH's /permission
// command and the session's permissions projection; this surface only presents it in HaxJobs words, with the same calm
// Full access confirmation used in Settings. DSH's own picker stays available for /permission and as the fallback.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import CSS from './hax-permission.css'
import { Icon } from './icons.jsx'
import { read } from '../live.js'

const FALLBACK_OPTIONS = [
  { value: 'campaign', name: 'HaxJobs', description: 'Works inside your person folder and asks you before doing anything wider.' },
  { value: 'read-only', name: 'Read only', description: 'Hax can read your search and look things up, but cannot write files or change anything.' },
  { value: 'danger-full-access', name: 'Full access', description: 'Everything on this computer without prompts. Only for a task you trust. In this mode HaxJobs cannot fully protect your approvals and passwords.' },
]
const NAME_OF = Object.fromEntries(FALLBACK_OPTIONS.map((o) => [o.value, o.name]))

function glyphFor(value) {
  if (value === 'read-only') return 'lock'
  if (value === 'danger-full-access') return 'browser'
  return 'shield'
}

export function PermissionPicker({ select, useProjection }) {
  const selection = typeof useProjection === 'function' ? useProjection('permissions') : undefined
  const [runtime, setRuntime] = useState(null)
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState(null)
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState(null)
  const [confirm, setConfirm] = useState(null)
  const [ack, setAck] = useState(false)
  const rootRef = useRef(null)
  const menuRef = useRef(null)
  const triggerRef = useRef(null)

  useEffect(() => {
    let alive = true
    read('runtime').then((data) => { if (alive) setRuntime(data) }).catch(() => { /* fallback names keep the control usable */ })
    return () => { alive = false }
  }, [])

  const options = useMemo(() => {
    const list = runtime?.defaultOptions || runtime?.options || FALLBACK_OPTIONS
    return list.length ? list : FALLBACK_OPTIONS
  }, [runtime])

  const currentValue = selection?.currentValue
  const currentName = useMemo(() => {
    if (currentValue === undefined) return ''
    return options.find((o) => o.value === currentValue)?.name || NAME_OF[currentValue] || (currentValue === 'custom' ? 'Custom' : currentValue)
  }, [currentValue, options])

  const place = useCallback(() => {
    const rect = triggerRef.current?.getBoundingClientRect?.()
    if (!rect) return
    const width = Math.min(312, Math.max(240, (globalThis.innerWidth || 1024) - 24))
    setPos({ left: Math.max(12, Math.min(rect.left, (globalThis.innerWidth || 1024) - width - 12)), bottom: Math.max(12, (globalThis.innerHeight || 768) - rect.top + 8), width })
  }, [])

  const openMenu = () => {
    if (busy) return
    place()
    setError(null)
    setOpen(true)
  }

  useEffect(() => {
    if (!open) return undefined
    const onDown = (event) => { if (!rootRef.current?.contains?.(event.target) && !menuRef.current?.contains?.(event.target)) setOpen(false) }
    const onKey = (event) => { if (event.key === 'Escape') { event.preventDefault(); setOpen(false) } }
    const onResize = () => setOpen(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey, true)
    globalThis.addEventListener?.('resize', onResize)
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey, true); globalThis.removeEventListener?.('resize', onResize) }
  }, [open])

  useEffect(() => {
    if (!confirm) return undefined
    const onKey = (event) => {
      if (event.key !== 'Escape') return
      event.preventDefault(); event.stopPropagation()
      setConfirm(null); setAck(false)
    }
    document.addEventListener('keydown', onKey, true)
    return () => document.removeEventListener('keydown', onKey, true)
  }, [confirm])

  if (currentValue === undefined || selection === undefined) return null

  const finish = async (preset) => {
    if (busy) return
    setBusy(preset); setError(null); setOpen(false)
    try {
      await select(preset)
      setConfirm(null); setAck(false)
    } catch (e) {
      setError('Could not switch this chat. Try again.')
      console.warn('haxjobs: current-chat access did not switch', e)
    } finally { setBusy(null) }
  }

  const choose = (option) => {
    if (option.value === currentValue) { setOpen(false); return }
    if (option.value === 'danger-full-access') { setOpen(false); setAck(false); setConfirm(option); return }
    void finish(option.value)
  }

  return (
    <>
      <style>{CSS}</style>
      <div className="hxp-root" ref={rootRef}>
        <button ref={triggerRef} type="button" className="hxp-trigger" disabled={Boolean(busy)}
          aria-label={`Access mode, current: ${currentName}${busy ? ', switching' : ''}`} aria-haspopup="menu" aria-expanded={open}
          onMouseDown={(e) => e.preventDefault()} onClick={() => (open ? setOpen(false) : openMenu())}>
          <Icon name={glyphFor(currentValue)} size={13} />
          <span className="hxp-label">{busy ? 'Switching…' : currentName}</span>
          <Icon name="chev" size={11} />
        </button>
        {error ? <span className="hxp-error" role="alert">{error}</span> : null}
        <span className="hxp-assurance"><Icon name="lock" size={11} />You approve what leaves the house</span>
        <span className="hxp-enter-hint">Enter to send · Shift + Enter for a new line</span>
        {open && pos && typeof document !== 'undefined' ? createPortal(
          <div ref={menuRef} className="hxp-menu" role="menu" aria-label="Access for this chat" style={{ left: pos.left, bottom: pos.bottom, width: pos.width }}>
            <div className="hxp-menu-head">Access for this chat</div>
            {options.map((o) => (
              <button key={o.value} type="button" role="menuitemradio" aria-checked={o.value === currentValue}
                className={`hxp-option${o.value === currentValue ? ' on' : ''}${o.value === 'danger-full-access' ? ' danger' : ''}`} onClick={() => choose(o)}>
                <span className="hxp-option-ic"><Icon name={glyphFor(o.value)} size={15} /></span>
                <span className="hxp-option-main"><b>{o.name}</b><span>{o.description}</span></span>
                {o.value === currentValue ? <Icon name="check" size={13} /> : null}
              </button>
            ))}
            <div className="hxp-menu-note">This chat only. New chats follow Settings.</div>
          </div>, document.body) : null}
      </div>
      {confirm && typeof document !== 'undefined' ? createPortal(
        <div className="hxp-scrim" onMouseDown={(e) => { if (e.target === e.currentTarget) { setConfirm(null); setAck(false) } }}>
          <div className="hxp-confirm" role="alertdialog" aria-modal="true" aria-labelledby="hxp-confirm-title">
            <h3 id="hxp-confirm-title">Turn on Full access for this chat?</h3>
            <p>Hax's tools can read and change anything on this computer without asking.</p>
            <p>HaxJobs still asks before applications, declarations, sign-ins and mail leave the house.</p>
            <label className="hxp-check"><input type="checkbox" checked={ack} disabled={Boolean(busy)} onChange={(e) => setAck(e.target.checked)} /><span>I understand Full access removes DSH's file and command guards in this chat.</span></label>
            <div className="hxp-confirm-foot">
              <button type="button" className="hxp-btn" disabled={Boolean(busy)} onClick={() => { setConfirm(null); setAck(false) }}>Cancel</button>
              <button type="button" className="hxp-btn danger" disabled={!ack || Boolean(busy)} onClick={() => void finish('danger-full-access')}>{busy === 'danger-full-access' ? 'Saving…' : 'Enable Full access'}</button>
            </div>
          </div>
        </div>, document.body) : null}
    </>
  )
}

export default PermissionPicker

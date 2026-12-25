// Plan 033: one of a job's papers, read over the page it was opened from. Closes with Escape or a press outside.
import React, { useEffect } from 'react'
import { Icon } from './icons.jsx'
import { Markdown } from '../markdown.jsx'

export function PaperSheet({ paper, onClose, attrs = {}, onDiscard = null, busy = false }) {
  useEffect(() => {
    if (!paper) return undefined
    const onKey = (event) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation?.()
      onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [paper, onClose])
  if (!paper) return null
  return (
    <div className="scrim scrim-doc anim" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <aside className="doc-sheet anim" role="dialog" aria-modal="true" aria-label={paper.title}>
        <div className="doc-head">
          <div className="doc-head-main"><span className="doc-head-ic"><Icon name="file" size={14} /></span><div><h2>{paper.title}</h2><p>Kept with this job</p></div></div>
          <div className="doc-actions"><button type="button" className="iconbtn" onClick={onClose} aria-label="Close the paper"><Icon name="close" size={14} /></button></div>
        </div>
        <div className="doc-body"><div className="doc-paper" {...attrs}><Markdown text={String(paper.text || '').replace(/<!--[\s\S]*?-->/g, '').trim()} /></div></div>
        <div className="doc-foot"><span><Icon name="lock" size={12} /> Nothing is sent from here.</span>{onDiscard ? <button type="button" className="btn small quiet doc-drop" disabled={busy} onClick={() => onDiscard(paper)}>{busy ? 'Discarding…' : 'Discard it'}</button> : null}</div>
      </aside>
    </div>
  )
}
export const paperTitle = (p) => (p.name === 'SEND.md' ? 'How to send it' : p.title)

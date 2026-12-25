// Plan 033 UI-3: Documents. A library of your base CVs (read and edit markdown, linted before a save and Undo-able),
// the material you gave Hax (kept byte for byte, text read out of it, add more) and the papers prepared for each job
// (read only). Everything comes from the library read, the base CV read and each role's papers; nothing is invented.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Icon } from './icons.jsx'
import { Markdown } from '../markdown.jsx'
import { read, op, cvLint, uploadDocument } from '../live.js'
import { showUndo } from './undo.js'
import { reloadV3, setCameFrom, openJob } from './store.js'
import { PaneHeader } from './PaneHeader.jsx'
import CSS_DOCUMENTS from './documents.css'

const MAX_UPLOAD = 25 * 1024 * 1024
const PAPERS_IN_ROW = 5
const ROLE_PAGE = 12
const PAPER_FILTERS = [
  ['all', 'All'], ['cv.md', 'CV'], ['cover.md', 'Cover letter'], ['SEND.md', 'What goes out'],
  ['assess.md', 'Assessment'], ['answers.md', 'Answers'],
]

const formatBytes = (n) => {
  const bytes = Number(n) || 0
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}
const dayOfApp = (appId) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(appId ?? ''))
  if (!m) return ''
  const d = new Date(`${m[1]}-${m[2]}-${m[3]}T00:00:00Z`)
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
}
const roleLabel = (row) => {
  const named = [row?.company, row?.role].filter(Boolean).join(', ')
  if (named) return named
  const raw = String(row?.app_id ?? '').replace(/^\d{4}-\d{2}-\d{2}-/, '').replace(/[-_]+/g, ' ').trim()
  return raw ? raw.charAt(0).toUpperCase() + raw.slice(1) : 'Role'
}
const stripComments = (text) => String(text || '').replace(/<!--[\s\S]*?-->/g, '').trim()
const errorText = (error) => String(error?.message ?? error ?? 'Something went wrong.')

function LintLines({ report }) {
  const lines = String(report || '').split('\n').map((line) => line.trim()).filter(Boolean)
  if (!lines.length) return null
  return (
    <ul className="doclib-lint-lines">
      {lines.map((line, i) => {
        const tone = /ERROR/i.test(line) ? 'error' : /warn/i.test(line) ? 'warn' : /: ok$/.test(line) ? 'ok' : 'note'
        return <li key={i} className={`is-${tone}`}><span>{tone === 'error' ? 'Error' : tone === 'warn' ? 'Warning' : tone === 'ok' ? 'Pass' : 'Note'}</span>{line}</li>
      })}
    </ul>
  )
}

function CvSheet({ sheet, busy, onChange, onEdit, onCancelEdit, onCheck, onSave, onClose, onOpenPdf }) {
  const editing = Boolean(sheet.editing)
  const dirty = editing && sheet.draft !== sheet.markdown
  const lint = sheet.lint
  const error = sheet.error
  return (
    <div className="scrim scrim-doc anim" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onClose?.() }}>
      <aside className={`doc-sheet doclib-sheet anim${editing ? ' is-editing' : ''}`} role="dialog" aria-modal="true" aria-label={`${sheet.label || sheet.name} base CV`}>
        <div className="doc-head">
          <div className="doc-head-main">
            <span className="doc-head-ic"><Icon name="file" size={14} /></span>
            <div><h2>{sheet.label || sheet.name}</h2><p>Base CV · campaign/cv/{sheet.name}.md{editing ? ' · editing markdown' : ''}</p></div>
          </div>
          <div className="doc-actions">
            {!editing && sheet.pdfUrl ? <a className="btn ghost small" href={sheet.pdfUrl} target="_blank" rel="noreferrer" onClick={onOpenPdf}><Icon name="external" size={12} /> Open PDF</a> : null}
            {!editing ? <button type="button" className="btn ghost small" onClick={onEdit}><Icon name="file" size={12} /> Edit text</button> : null}
            {editing && dirty ? <span className="doclib-dirty">Unsaved changes</span> : null}
            <button type="button" className="iconbtn" onClick={onClose} aria-label="Close document" disabled={Boolean(busy)}><Icon name="close" size={14} /></button>
          </div>
        </div>
        {editing ? (
          <div className="doclib-editor-bar">
            <div className="doclib-editor-info"><b>{sheet.draft.split('\n').length} lines</b><span>{formatBytes(new Blob([sheet.draft]).size)}</span></div>
            <div className="doclib-editor-actions">
              <button type="button" className="btn small ghost" onClick={onCheck} disabled={Boolean(busy)}>{busy === 'check' ? 'Checking…' : 'Check it'}</button>
              <button type="button" className="btn small ghost" onClick={onCancelEdit} disabled={Boolean(busy)}>Discard</button>
              <button type="button" className="btn small primary" onClick={onSave} disabled={Boolean(busy) || !dirty}>{busy === 'save' ? 'Saving…' : 'Save changes'}</button>
            </div>
          </div>
        ) : null}
        <div className="doc-body">
          {sheet.loading ? <p className="empty-line">Opening the base CV…</p> : null}
          {!sheet.loading && error ? (
            <div className="doclib-err" role="alert"><p>{error}</p>{lint && !lint.ok ? <LintLines report={lint.report} /> : null}</div>
          ) : null}
          {!sheet.loading && editing && lint && !error ? (
            <div className="doclib-lint-result is-editor" aria-live="polite">
              <div className={`doclib-lint-head tone-${lint.ok ? 'ok' : 'error'}`}><Icon name={lint.ok ? 'check' : 'fail'} size={13} /> {lint.ok ? 'Nothing to put right' : 'Some things need putting right; nothing has been saved'}</div>
              <LintLines report={lint.report} />
            </div>
          ) : null}
          {!sheet.loading && editing ? (
            <div className="doclib-editor">
              <div className="doclib-editor-pane">
                <label htmlFor="doclib-cv-text" className="doclib-pane-label">Text</label>
                <textarea id="doclib-cv-text" className="doclib-textarea" spellCheck="false" value={sheet.draft} onChange={(e) => onChange(e.target.value)}
                  onKeyDown={(e) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') { e.preventDefault(); if (!busy) onSave?.() } }}
                  aria-label={`Text of ${sheet.label || sheet.name}`} />
              </div>
              <div className="doclib-editor-pane is-preview">
                <div className="doclib-pane-label">Preview</div>
                <div className="doc-paper doclib-preview-paper"><Markdown text={stripComments(sheet.draft)} /></div>
              </div>
            </div>
          ) : null}
          {!sheet.loading && !editing && !error ? (
            <>
              {sheet.markdown ? <div className="doc-paper"><Markdown text={stripComments(sheet.markdown)} /></div> : <p className="empty-line">This base CV is empty.</p>}
              <div className="doclib-lint-result" aria-live="polite">
                {lint ? (
                  <>
                    <div className={`doclib-lint-head tone-${lint.ok ? 'ok' : 'error'}`}><Icon name={lint.ok ? 'check' : 'fail'} size={13} /> {lint.ok ? 'Nothing to put right' : 'Some things need putting right'}</div>
                    <LintLines report={lint.report} />
                  </>
                ) : (
                  <div className="doclib-save-note"><Icon name="lock" size={12} /> Edits are checked before they are saved. Undo puts the old text back.</div>
                )}
              </div>
            </>
          ) : null}
        </div>
        {!sheet.loading && error && editing ? (
          <div className="doclib-editor-bar is-foot">
            <div className="doclib-editor-info"><span>Nothing was saved. Your text is still here.</span></div>
            <div className="doclib-editor-actions">
              <button type="button" className="btn small ghost" onClick={onCheck} disabled={Boolean(busy)}>{busy === 'check' ? 'Checking…' : 'Check it'}</button>
              <button type="button" className="btn small primary" onClick={onSave} disabled={Boolean(busy) || !dirty}>{busy === 'save' ? 'Saving…' : 'Save changes'}</button>
            </div>
          </div>
        ) : null}
        {!editing ? <div className="doc-foot"><span><Icon name="lock" size={12} /> Your base CVs stay in your folder. Nothing is sent from here.</span></div> : null}
      </aside>
    </div>
  )
}

function DocSheet({ sheet, onClose }) {
  return (
    <div className="scrim scrim-doc anim" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose?.() }}>
      <aside className="doc-sheet doclib-sheet anim" role="dialog" aria-modal="true" aria-label={sheet.stored}>
        <div className="doc-head">
          <div className="doc-head-main">
            <span className="doc-head-ic"><Icon name="file" size={14} /></span>
            <div><h2>{sheet.label || sheet.stored}</h2><p>{sheet.written ? 'Written by Hax' : 'Kept file'} · documents/{sheet.stored}</p></div>
          </div>
          <div className="doc-actions"><button type="button" className="iconbtn" onClick={onClose} aria-label="Close document"><Icon name="close" size={14} /></button></div>
        </div>
        <div className="doc-body">
          {sheet.preview ? (
            <div className="doc-paper doclib-doc-paper">
              <div className="doclib-doc-meta"><span><Icon name="file" size={13} /> {formatBytes(sheet.bytes)}</span><span>{sheet.truncated ? 'First 12,000 characters of the text' : `${sheet.characters.toLocaleString('en-GB')} characters of text`}</span></div>
              <pre className="doclib-pre">{sheet.preview}</pre>
              {sheet.truncated ? <p className="doclib-trunc">The text is longer than this preview. Hax reads the whole extracted text in documents/text/.</p> : null}
            </div>
          ) : (
            <p className="empty-line">{sheet.text_error ? `The text could not be read: ${sheet.text_error}` : 'No text has been extracted from this file yet. It is still kept byte for byte in documents/.'}</p>
          )}
          <div className="doclib-save-note doclib-doc-note"><Icon name="lock" size={12} /> {sheet.written ? 'Hax wrote this for you. Ask Hax in the chat to change it.' : 'The original is kept exactly as you gave it; this is the text Hax reads.'}</div>
        </div>
        <div className="doc-foot"><span><Icon name="lock" size={12} /> Kept in documents/. Nothing is sent from here.</span></div>
      </aside>
    </div>
  )
}

function RoleSheet({ sheet, onSelect, onClose, onOpenJob }) {
  const papers = Array.isArray(sheet.papers) ? sheet.papers : []
  const current = papers.find((p) => p.name === sheet.selected) || null
  const title = roleLabel(sheet)
  return (
    <div className="scrim scrim-doc anim" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose?.() }}>
      <aside className="doc-sheet doclib-sheet doclib-role-sheet anim" role="dialog" aria-modal="true" aria-label={`Role papers for ${title}`}>
        <div className="doc-head">
          <div className="doc-head-main">
            <span className="doc-head-ic"><Icon name="file" size={14} /></span>
            <div><h2>{title}</h2><p>Role papers · {dayOfApp(sheet.app_id)} · {sheet.app_id}</p></div>
          </div>
          <div className="doc-actions">
            <button type="button" className="btn ghost small" onClick={onOpenJob}><Icon name="arrow" size={12} /> Open in A job</button>
            <button type="button" className="iconbtn" onClick={onClose} aria-label="Close role papers"><Icon name="close" size={14} /></button>
          </div>
        </div>
        <div className="doc-body">
          {sheet.loading ? <p className="empty-line">Reading this job&apos;s papers…</p> : null}
          {sheet.error ? <p className="empty-line" role="alert">{sheet.error}</p> : null}
          {!sheet.loading && !sheet.error ? (
            <div className="doclib-role-body">
              <nav className="doclib-paper-nav" aria-label="Papers for this job">
                {papers.length ? papers.map((paper) => (
                  <button key={paper.name} type="button" className={`doclib-paper-tab${paper.name === sheet.selected ? ' on' : ''}`} onClick={() => onSelect(paper.name)} aria-pressed={paper.name === sheet.selected}>
                    <b>{paper.label || paper.name}</b><span>{paper.name}</span>
                  </button>
                )) : <p className="empty-line">No papers for this job yet.</p>}
              </nav>
              <div className="doclib-role-content">
                {current ? (
                  <>
                    <div className="doclib-paper-head"><b>{current.label || current.name}</b><span>{current.name}</span></div>
                    {current.cut ? <p className="doclib-trunc">This paper is long; showing the first part.</p> : null}
                    <div className="doc-paper"><Markdown text={stripComments(current.text)} /></div>
                    <div className="doclib-save-note doclib-doc-note"><Icon name="lock" size={12} /> Read-only. These papers were prepared inside this job&apos;s folder. Edit a base CV and repack to change one.</div>
                  </>
                ) : <p className="empty-line">Choose a paper on the left.</p>}
              </div>
            </div>
          ) : null}
        </div>
        <div className="doc-foot"><span><Icon name="lock" size={12} /> Prepared inside this job&apos;s folder. Nothing is sent from here.</span></div>
      </aside>
    </div>
  )
}

function UploadSheet({ upload, onWhat, onCancel, onAdd }) {
  return (
    <div className="scrim scrim-doc anim" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget && !upload.busy) onCancel?.() }}>
      <aside className="doc-sheet doclib-sheet doclib-upload-sheet anim" role="dialog" aria-modal="true" aria-label="Add a document">
        <div className="doc-head">
          <div className="doc-head-main">
            <span className="doc-head-ic"><Icon name="plus" size={14} /></span>
            <div><h2>Add a document</h2><p>Kept byte for byte in documents/</p></div>
          </div>
          <div className="doc-actions"><button type="button" className="iconbtn" onClick={onCancel} aria-label="Close add document" disabled={Boolean(upload.busy)}><Icon name="close" size={14} /></button></div>
        </div>
        <div className="doc-body">
          <div className="doclib-upload-file">
            <span className="doclib-upload-ic"><Icon name="file" size={18} /></span>
            <div><b>{upload.name}</b><span>{formatBytes(upload.bytes)}</span></div>
          </div>
          <label className="doclib-field" htmlFor="doclib-what">
            <span>What it is <em>optional</em></span>
            <input id="doclib-what" type="text" value={upload.what} onChange={(e) => onWhat(e.target.value)} placeholder="For example: cleaning CV, Right to Work share code, certificate" maxLength={300} disabled={Boolean(upload.busy)} />
          </label>
          <p className="doclib-upload-note">Hax keeps the file exactly as you gave it, then reads its text. PDF, Word, plain text, HTML or a LinkedIn export all work, up to 25 MB.</p>
          {upload.error ? <p className="doclib-err" role="alert">{upload.error}</p> : null}
        </div>
        <div className="doc-foot doclib-upload-foot">
          <span><Icon name="lock" size={12} /> Your file stays in your folder. Nothing is sent from here.</span>
          <span className="doclib-foot-acts">
            <button type="button" className="btn small ghost" onClick={onCancel} disabled={Boolean(upload.busy)}>Cancel</button>
            <button type="button" className="btn small primary" onClick={onAdd} disabled={Boolean(upload.busy)}>{upload.busy ? 'Adding and reading…' : 'Add document'}</button>
          </span>
        </div>
      </aside>
    </div>
  )
}

export function DocumentsTab() {
  const [lib, setLib] = useState(null)
  const [libError, setLibError] = useState(null)
  const [libLoading, setLibLoading] = useState(true)
  const [tab, setTab] = useState('cv')
  const [notice, setNotice] = useState(null)
  const [q, setQ] = useState('')
  const [paperFilter, setPaperFilter] = useState('all')
  const [roleLimit, setRoleLimit] = useState(ROLE_PAGE)
  const [sheet, setSheet] = useState(null)
  const [upload, setUpload] = useState(null)
  const [busy, setBusy] = useState(null)
  const fileRef = useRef(null)

  const refreshLibrary = useCallback(async () => {
    setLibLoading(true)
    try {
      const out = await read('library')
      setLib(out)
      setLibError(null)
      return out
    } catch (error) {
      setLibError(errorText(error))
      return null
    } finally {
      setLibLoading(false)
    }
  }, [])

  useEffect(() => { refreshLibrary() }, [refreshLibrary])

  const closeSheet = useCallback(() => {
    if (busy) return
    setSheet(null)
  }, [busy])

  // Escape: while editing a CV, leave the editor first; otherwise close the open sheet or the add form.
  useEffect(() => {
    if (!sheet && !upload) return undefined
    const onKey = (event) => {
      if (event.key !== 'Escape') return
      if (busy) return
      event.preventDefault()
      event.stopPropagation?.()
      if (upload) { setUpload(null); return }
      if (sheet?.kind === 'cv' && sheet.editing) {
        setSheet((s) => (s && s.kind === 'cv' ? { ...s, editing: false, draft: s.markdown, lint: null, error: null } : s))
        return
      }
      setSheet(null)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [sheet, upload, busy])

  const openCv = async (item) => {
    setNotice(null)
    setSheet({ kind: 'cv', name: item.name, label: item.label, loading: true, editing: false, error: null, lint: null })
    try {
      const data = await read('cv', `&name=${encodeURIComponent(item.name)}`)
      setSheet((s) => (s && s.kind === 'cv' && s.name === item.name ? { ...s, loading: false, ...data, draft: data.markdown, editing: false, lint: null, error: null } : s))
    } catch (error) {
      setSheet((s) => (s && s.kind === 'cv' && s.name === item.name ? { ...s, loading: false, error: errorText(error) } : s))
    }
  }

  const openDoc = (doc) => { setNotice(null); setSheet({ kind: 'doc', ...doc }) }

  const openRole = async (row, paperName = null) => {
    setNotice(null)
    setSheet({ kind: 'role', app_id: row.app_id, company: row.company, role: row.role, loading: true, error: null, papers: [], selected: null })
    try {
      const out = await read('role', `&app=${encodeURIComponent(row.app_id)}`)
      const papers = (Array.isArray(out?.papers) ? out.papers : []).filter((p) => p && typeof p.name === 'string' && typeof p.text === 'string')
      const wanted = paperName && papers.some((p) => p.name === paperName) ? paperName
        : papers.some((p) => p.name === 'SEND.md') ? 'SEND.md'
          : papers.some((p) => p.name === 'cv.md') ? 'cv.md' : papers[0]?.name ?? null
      setSheet((s) => (s && s.kind === 'role' && s.app_id === row.app_id ? { ...s, loading: false, papers, selected: wanted, company: out?.company ?? row.company ?? null, role: out?.role ?? row.role ?? null } : s))
    } catch (error) {
      setSheet((s) => (s && s.kind === 'role' && s.app_id === row.app_id ? { ...s, loading: false, error: errorText(error) } : s))
    }
  }

  const startEdit = () => {
    setSheet((s) => (s && s.kind === 'cv' ? { ...s, editing: true, draft: s.markdown, lint: null, error: null } : s))
  }
  const cancelEdit = () => {
    setSheet((s) => (s && s.kind === 'cv' ? { ...s, editing: false, draft: s.markdown, lint: null, error: null } : s))
  }
  const changeDraft = (draft) => setSheet((s) => (s && s.kind === 'cv' ? { ...s, draft, error: null } : s))

  const checkDraft = async () => {
    if (!sheet || sheet.kind !== 'cv' || busy) return
    setBusy('check')
    setSheet((s) => (s && s.kind === 'cv' ? { ...s, error: null } : s))
    try {
      const lint = await cvLint(sheet.name, sheet.draft)
      setSheet((s) => (s && s.kind === 'cv' ? { ...s, lint } : s))
    } catch (error) {
      setSheet((s) => (s && s.kind === 'cv' ? { ...s, error: errorText(error), lint: null } : s))
    } finally { setBusy(null) }
  }

  const saveDraft = async () => {
    if (!sheet || sheet.kind !== 'cv' || !sheet.editing || busy) return
    if (sheet.draft === sheet.markdown) { cancelEdit(); return }
    setBusy('save')
    setSheet((s) => (s && s.kind === 'cv' ? { ...s, error: null } : s))
    try {
      const beforeText = sheet.markdown
      const res = await op({ op: 'cv_save', name: sheet.name, text: sheet.draft, expect: sheet.sha256 })
      setSheet((s) => (s && s.kind === 'cv' ? { ...s, markdown: sheet.draft, sha256: res.sha256, bytes: res.bytes, draft: sheet.draft, editing: false, lint: res.lint || null, error: null } : s))
      showUndo({
        text: `Saved ${sheet.label || sheet.name}.`,
        undo: async () => {
          try {
            const back = await op({ op: 'cv_save', name: sheet.name, text: beforeText, expect: res.sha256 })
            setSheet((s) => (s && s.kind === 'cv' && s.name === sheet.name ? { ...s, markdown: beforeText, sha256: back.sha256 || s.sha256, bytes: back.bytes, draft: beforeText, lint: back.lint || null, error: null } : s))
            await reloadV3(['documents']).catch(() => {})
            await refreshLibrary()
          } catch (error) { console.warn('haxjobs: could not undo the base CV save', error) }
        },
      })
      await reloadV3(['documents']).catch(() => {})
      await refreshLibrary()
    } catch (error) {
      setSheet((s) => (s && s.kind === 'cv' ? { ...s, error: errorText(error) } : s))
    } finally { setBusy(null) }
  }

  // Add a document: pick a file, say what it is if useful, then let the checked upload route keep it and read its text.
  const beginUpload = (file) => {
    setNotice(null)
    if (!file) return
    if (file.size > MAX_UPLOAD) { setNotice(`That file is ${formatBytes(file.size)}, over the 25 MB limit.`); return }
    setUpload({ file, name: file.name, bytes: file.size, what: '', busy: false, error: null })
  }
  const pickFile = (event) => {
    const file = event.target?.files?.[0] || null
    if (event.target) event.target.value = ''
    if (file) beginUpload(file)
  }
  const confirmUpload = async () => {
    if (!upload || upload.busy) return
    setUpload((u) => (u ? { ...u, busy: true, error: null } : u))
    try {
      const base64 = await new Promise((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => { const s = String(reader.result || ''); resolve(s.includes(',') ? s.slice(s.indexOf(',') + 1) : s) }
        reader.onerror = () => reject(new Error('The file could not be read from this computer.'))
        reader.readAsDataURL(upload.file)
      })
      const out = await uploadDocument({ name: upload.name, base64, what: upload.what.trim() })
      const stored = out?.document?.stored || upload.name
      setUpload(null)
      setTab('files')
      const fresh = await refreshLibrary()
      await reloadV3(['documents']).catch(() => {})
      setNotice(`Added ${stored}.`)
      const doc = fresh?.documents?.find((d) => d.stored === stored)
      if (doc) setSheet({ kind: 'doc', ...doc })
    } catch (error) {
      setUpload((u) => (u ? { ...u, busy: false, error: errorText(error) } : u))
    }
  }

  const cvItems = useMemo(() => (Array.isArray(lib?.cv) ? lib.cv : []), [lib])
  const docItems = useMemo(() => (Array.isArray(lib?.documents) ? lib.documents : []), [lib])
  const writtenItems = useMemo(() => (Array.isArray(lib?.written) ? lib.written : []), [lib])
  const roleRows = useMemo(() => (Array.isArray(lib?.rolePapers) ? lib.rolePapers : []), [lib])
  const filteredRoles = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return roleRows.filter((row) => {
      if (paperFilter !== 'all' && !row.papers.some((p) => p.name === paperFilter)) return false
      if (!needle) return true
      return `${row.company || ''} ${row.role || ''} ${row.app_id} ${row.papers.map((p) => `${p.name} ${p.label}`).join(' ')}`.toLowerCase().includes(needle)
    })
  }, [roleRows, q, paperFilter])
  const shownRoles = filteredRoles.slice(0, roleLimit)

  const counts = lib?.counts || { cv: cvItems.length, documents: docItems.length + writtenItems.length, roles: roleRows.length, papers: 0 }
  const tabs = [
    ['cv', 'Base CVs', counts.cv],
    ['files', 'Your files', counts.documents],
    ['roles', 'Role papers', counts.papers],
  ]

  return (
    <section className="doclib" aria-label="Documents">
      <style>{CSS_DOCUMENTS}</style>
      <PaneHeader title="Documents" sub="Base CVs you can edit, kept files, and the papers prepared for each job."
        action={tab === 'files' ? <button type="button" className="btn small primary doclib-add-btn" onClick={() => fileRef.current?.click()}><Icon name="plus" size={13} /> Add document</button> : null} />
      <input ref={fileRef} type="file" className="doclib-file-input" onChange={pickFile} aria-label="Choose a document to add" />
      <div className="doclib-tabs" role="tablist" aria-label="Document types">
        {tabs.map(([id, label, count]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} className={`doclib-tab${tab === id ? ' on' : ''}`} onClick={() => { setTab(id); setNotice(null) }}>
            {label}<span>{count}</span>
          </button>
        ))}
      </div>
      {notice ? <p className="doclib-notice" role="status" aria-live="polite">{notice}</p> : null}
      {libError ? <div className="doclib-err" role="alert"><p>Could not read your documents: {libError}</p><button type="button" className="btn small ghost" onClick={refreshLibrary}>Try again</button></div> : null}
      {libLoading && !lib ? <p className="empty-line">Reading your documents…</p> : null}

      {tab === 'cv' && lib ? (
        <>
          <div className="doclib-hint"><span><Icon name="file" size={13} /> Your base CVs. Each edit is checked before it is saved and can be undone.</span><span>{counts.cv} {counts.cv === 1 ? 'base CV' : 'base CVs'} · {cvItems.filter((c) => c.pdf).length} with a PDF</span></div>
          {cvItems.length ? (
            <div className="doclib-cards">
              {cvItems.map((item) => (
                <button key={item.name} type="button" className="doclib-card" onClick={() => openCv(item)} aria-label={`Open ${item.label} base CV`}>
                  <span className="doclib-card-top"><span className="doclib-card-ic" aria-hidden="true"><Icon name="file" size={17} /></span><span className="doclib-card-badges">{item.pdf ? <em className="doclib-badge is-pdf">PDF</em> : null}</span></span>
                  <span className="doclib-card-name">{item.label}</span>
                  <span className="doclib-card-file">{item.name}.md</span>
                  <span className="doclib-card-foot"><span>{formatBytes(item.bytes)}</span><span className="doclib-open">Open <Icon name="arrow" size={12} /></span></span>
                </button>
              ))}
            </div>
          ) : <p className="empty-line">No base CVs in your folder yet.</p>}
        </>
      ) : null}

      {tab === 'files' && lib ? (
        <>
          <div className="doclib-hint"><span><Icon name="lock" size={13} /> Files you gave Hax, kept exactly as they came. Hax reads their text; the original is never changed.</span><span>{counts.documents} {counts.documents === 1 ? 'file' : 'files'}</span></div>
          {writtenItems.length ? (
            <div className="doclib-docs" aria-label="Written by Hax">
              {writtenItems.map((doc) => (
                <article key={doc.stored} className="doclib-docrow">
                  <span className="doclib-docrow-ic" aria-hidden="true"><Icon name="file" size={16} /></span>
                  <div className="doclib-docrow-main"><b>{doc.label}</b><span>Written by Hax · {doc.characters.toLocaleString('en-GB')} characters</span></div>
                  <button type="button" className="btn small ghost" onClick={() => openDoc(doc)}>Read</button>
                </article>
              ))}
            </div>
          ) : null}
          <div className="doclib-drop" onDragOver={(e) => { e.preventDefault() }} onDrop={(e) => { e.preventDefault(); const file = e.dataTransfer?.files?.[0]; if (file) beginUpload(file) }}>
            <span className="doclib-drop-ic" aria-hidden="true"><Icon name="plus" size={18} /></span>
            <div><b>Add a document</b><span>Drop a file here, or choose one from your computer. PDF, Word, text, HTML or a LinkedIn export, up to 25 MB.</span></div>
            <button type="button" className="btn small ghost" onClick={() => fileRef.current?.click()}>Choose file</button>
          </div>
          {docItems.length ? (
            <div className="doclib-docs">
              {docItems.map((doc) => (
                <article key={doc.stored} className="doclib-docrow">
                  <span className="doclib-docrow-ic" aria-hidden="true"><Icon name="file" size={16} /></span>
                  <div className="doclib-docrow-main"><b>{doc.stored}</b><span>{formatBytes(doc.bytes)} · {doc.text ? `${doc.characters.toLocaleString('en-GB')} characters of text` : 'no text yet'}</span></div>
                  <button type="button" className="btn small ghost" onClick={() => openDoc(doc)}>Read</button>
                </article>
              ))}
            </div>
          ) : <p className="empty-line">Nothing kept yet. Add a CV, a certificate or anything Hax should read.</p>}
        </>
      ) : null}

      {tab === 'roles' && lib ? (
        <>
          <div className="doclib-role-tools">
            <label className="doclib-search"><Icon name="search" size={14} /><input type="search" value={q} onChange={(e) => { setQ(e.target.value); setRoleLimit(ROLE_PAGE) }} placeholder="Search company, role or paper" aria-label="Search role papers" /></label>
            <div className="doclib-chips" role="group" aria-label="Filter by paper">
              {PAPER_FILTERS.map(([id, label]) => <button key={id} type="button" className={`doclib-chip${paperFilter === id ? ' on' : ''}`} aria-pressed={paperFilter === id} onClick={() => { setPaperFilter(id); setRoleLimit(ROLE_PAGE) }}>{label}</button>)}
            </div>
          </div>
          <div className="doclib-hint"><span><Icon name="lock" size={13} /> Read-only papers prepared inside each job&apos;s folder.</span><span>{filteredRoles.length} {filteredRoles.length === 1 ? 'role' : 'roles'} · {counts.papers} papers</span></div>
          {filteredRoles.length ? (
            <>
              <div className="doclib-roles">
                {shownRoles.map((row) => (
                  <article key={row.app_id} className="doclib-role">
                    <div className="doclib-role-head">
                      <button type="button" className="doclib-role-main" onClick={() => openRole(row)} aria-label={`Open papers for ${roleLabel(row)}`}>
                        <span className="doclib-role-ic" aria-hidden="true"><Icon name="file" size={15} /></span>
                        <span className="doclib-role-copy"><b>{roleLabel(row)}</b><span>{dayOfApp(row.app_id)} · {row.papers.length} {row.papers.length === 1 ? 'paper' : 'papers'}</span></span>
                        <span className="doclib-open">Open <Icon name="arrow" size={12} /></span>
                      </button>
                    </div>
                    <div className="doclib-role-papers">
                      {row.papers.slice(0, PAPERS_IN_ROW).map((paper) => <button key={paper.name} type="button" className="doclib-paper-pill" onClick={() => openRole(row, paper.name)}>{paper.label || paper.name}</button>)}
                      {row.papers.length > PAPERS_IN_ROW ? <span className="doclib-more-papers">+{row.papers.length - PAPERS_IN_ROW} more</span> : null}
                    </div>
                  </article>
                ))}
              </div>
              {filteredRoles.length > shownRoles.length ? <button type="button" className="btn small ghost doclib-more" onClick={() => setRoleLimit((n) => n + ROLE_PAGE)}>Show {Math.min(ROLE_PAGE, filteredRoles.length - shownRoles.length)} more</button> : null}
            </>
          ) : <p className="empty-line">No role papers match that search.</p>}
        </>
      ) : null}

      {sheet?.kind === 'cv' ? <CvSheet sheet={sheet} busy={busy} onChange={changeDraft} onEdit={startEdit} onCancelEdit={cancelEdit} onCheck={checkDraft} onSave={saveDraft} onClose={closeSheet} /> : null}
      {sheet?.kind === 'doc' ? <DocSheet sheet={sheet} onClose={closeSheet} /> : null}
      {sheet?.kind === 'role' ? (
        <RoleSheet sheet={sheet} onSelect={(name) => setSheet((s) => (s && s.kind === 'role' ? { ...s, selected: name } : s))}
          onClose={closeSheet}
          onOpenJob={() => { const appId = sheet.app_id; setSheet(null); setCameFrom('hj-you', 'Documents', appId); openJob(appId) }} />
      ) : null}
      {upload ? <UploadSheet upload={upload} onWhat={(what) => setUpload((u) => (u ? { ...u, what } : u))} onCancel={() => { if (!upload.busy) setUpload(null) }} onAdd={confirmUpload} /> : null}
    </section>
  )
}

export default DocumentsTab

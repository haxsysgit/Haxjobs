// Plan 047 (owner, 23 December: "a email compose ui, make it nice"): an email or message Hax wrote, as a letter the person
// reads, changes and sends. What is on this card when they press Send is exactly what goes. Nothing on it is sent, and no
// approval exists, before that press.
import React, { useEffect, useRef, useState } from 'react'
import { Icon } from './icons.jsx'
import { approvalOwner, sendReply } from '../live.js'
import { homeSession } from '../store.js'
import { getV3, reloadV3, useV3, openConnector, openJob } from './store.js'
import { artifactAction, artifactSnapshot, openArtifact, refreshArtifacts, useArtifacts } from '../artifact-store.js'
import { showUndo } from './undo.js'
import { composeView, editOf, elsewhere, forgotten, isAddress, isCompose, notReady, opensInTab, sizeWords, startOf, tellHax } from './compose.js'
import { connectorStatus } from './connectors.js'
import { canRestoreVersion, cancelDraftAction, draftDiff, draftJobLink, draftPayload, restoreDraftAction, restoreVersionAction, versionByWords } from './draft-artifact.js'
import { versionsOf } from '../artifact-format.js'
import { versionWords } from '../plan.js'
import CSS from './compose.css'

/** Changes not sent yet, kept while the person looks at something else or reloads. */
const keyOf = (id) => `haxjobs.compose.${id}`
const kept = (id) => { try { return JSON.parse(globalThis.sessionStorage?.getItem(keyOf(id))) } catch { return null } }
const keep = (id, draft) => { try { draft ? globalThis.sessionStorage?.setItem(keyOf(id), JSON.stringify(draft)) : globalThis.sessionStorage?.removeItem(keyOf(id)) } catch { /* this window only */ } }
/** Open the replacement approval card in the turn where the one it replaces lives. */
export const openCard = (id) => {
  if (id) { openArtifact(`approval:${String(id)}`); refreshArtifacts().catch(() => {}) }
}
const refresh = () => Promise.allSettled([
  Promise.resolve().then(() => reloadV3(['approvals', 'foryou', 'today', 'hub'])),
  refreshArtifacts(),
])

function Addresses({ label, value, onChange, disabled, autoFocus = false }) {
  const [typed, setTyped] = useState('')
  const [wrong, setWrong] = useState(false)
  const add = (text) => {
    const parts = text.split(/[,;\s]+/).filter(Boolean)
    if (!parts.length) return
    if (!parts.every(isAddress)) { setWrong(true); return }
    onChange([...new Set([...value, ...parts.map((a) => a.toLowerCase())])]); setTyped(''); setWrong(false)
  }
  return (
    <div className="cmp-line">
      <span className="cmp-label" aria-hidden="true">{label}</span>
      <div className="cmp-people">
        {value.map((a) => (
          <span className="cmp-person" key={a}>{a}
            <button type="button" aria-label={`Take ${a} off ${label}`} disabled={disabled} onClick={() => onChange(value.filter((x) => x !== a))}><Icon name="x" size={11} /></button>
          </span>
        ))}
        <input type="text" inputMode="email" aria-label={`Add someone to ${label}`} aria-invalid={wrong || undefined} title={wrong ? 'That is not a full email address' : undefined}
          placeholder={value.length ? '' : 'name@example.com'} value={typed} disabled={disabled} autoFocus={autoFocus} autoComplete="off" spellCheck={false}
          onChange={(e) => { setTyped(e.target.value); setWrong(false) }}
          onKeyDown={(e) => {
            if (['Enter', ',', ';', ' '].includes(e.key) && typed.trim()) { e.preventDefault(); add(typed) }
            else if (e.key === 'Backspace' && !typed && value.length) onChange(value.slice(0, -1))
          }}
          onBlur={() => add(typed)} />
      </div>
    </div>
  )
}

const picked = (file) => new Promise((resolve, reject) => {
  const r = new FileReader()
  r.onload = () => resolve({ name: file.name, base64: String(r.result).split(',')[1] ?? '' })
  r.onerror = () => reject(new Error(`${file.name} could not be read.`))
  r.readAsDataURL(file)
})

/** The files on the email: open one to check it, take it off, or add another from the folder or the computer. */
function Files({ request, value, onChange, disabled, dropped }) {
  const [list, setList] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const input = useRef(null)
  const now = useRef(value)
  now.current = value
  const say = (e) => setError(String(e?.message ?? e))
  const ask = (body) => approvalOwner({ ...body, request_id: request.id })
  const add = async (jobs) => {
    setBusy(true); setError(null)
    try { for (const job of jobs) { const f = await ask({ action: 'attach', ...(await job()) }); onChange([...now.current.filter((x) => x.path !== f.path), f]); now.current = [...now.current.filter((x) => x.path !== f.path), f] } setList(null) } catch (e) { say(e) }
    setBusy(false)
  }
  const addPicked = (files) => add([...files].map((file) => async () => ({ picked: await picked(file) })))
  useEffect(() => { if (dropped?.length) addPicked(dropped) }, [dropped])
  const toggle = async () => {
    if (list) { setList(null); return }
    setError(null)
    try { setList(await ask({ action: 'choices' })) } catch (e) { say(e) }
  }
  const show = async (file) => {
    setError(null)
    try {
      const got = await ask({ action: 'file', file })
      const url = URL.createObjectURL(new Blob([Uint8Array.from(atob(got.base64), (c) => c.charCodeAt(0))], { type: opensInTab(got.type) ? got.type : 'application/octet-stream' }))
      const a = document.createElement('a')
      a.href = url; a.rel = 'noopener'
      if (opensInTab(got.type)) a.target = '_blank'; else a.download = got.name
      a.click(); setTimeout(() => URL.revokeObjectURL(url), 60000)
    } catch (e) { say(e) }
  }
  return (
    <div className="cmp-files">
      <div className="cmp-line">
        <span className="cmp-label" aria-hidden="true">Files</span>
        <div className="cmp-people">
          {value.map((f) => (
            <span className="cmp-file" key={f.path}>
              <button type="button" className="cmp-file-open" title={`${f.from}. Open it`} aria-label={`Open ${f.name}, ${f.from}`} onClick={() => show(f)}><Icon name="file" size={14} /><b>{f.name}</b><i>{sizeWords(f.bytes)}</i></button>
              <button type="button" aria-label={`Take ${f.name} off`} disabled={disabled} onClick={() => { onChange(value.filter((x) => x.path !== f.path)); ask({ action: 'detach', path: f.path }).catch(() => {}) }}><Icon name="x" size={11} /></button>
            </span>
          ))}
          <button type="button" className="cmp-attach" aria-expanded={Boolean(list)} disabled={disabled || busy} onClick={toggle}><Icon name="clip" size={14} />{busy ? 'Adding…' : value.length ? 'Add another' : 'Attach a file'}</button>
        </div>
      </div>
      {error ? <p className="cmp-say bad flat" role="alert">{error}</p> : null}
      {list ? (
        <div className="cmp-pick">
          {list.map((g) => (
            <div key={g.label}><h4>{g.label}</h4>
              {g.files.map((f) => {
                const on = value.some((x) => x.path === f.path)
                return <button type="button" key={f.path} disabled={on || busy} onClick={() => add([() => ({ path: f.path })])}><Icon name={on ? 'check' : 'file'} size={14} /><b>{f.name}</b><i>{[g.label, 'Your CV'].includes(f.from) || g.label === 'For this job' ? sizeWords(f.bytes) : f.from}</i></button>
              })}
            </div>
          ))}
          <button type="button" className="cmp-computer" disabled={busy} onClick={() => input.current?.click()}><Icon name="plus" size={14} /><b>Choose from this computer</b></button>
        </div>
      ) : null}
      <input ref={input} type="file" multiple hidden onChange={(e) => { const files = [...e.target.files]; e.target.value = ''; if (files.length) addPicked(files) }} />
    </div>
  )
}

/** The email being answered. It is read from the mailbox only when opened, and shown as words, never as a page. */
function TheirEmail({ request, wrote }) {
  const [state, setState] = useState({ open: false, mail: null, error: null })
  const toggle = async () => {
    const open = !state.open
    setState((s) => ({ ...s, open, error: null }))
    if (!open || state.mail) return
    try { const mail = await approvalOwner({ action: 'original', request_id: request.id }); setState((s) => ({ ...s, mail })) } catch (e) { setState((s) => ({ ...s, error: String(e?.message ?? e) })) }
  }
  return (
    <div className="cmp-theirs">
      <button type="button" className="cmp-theirs-head" aria-expanded={state.open} onClick={toggle}>
        <Icon name="chevR" size={13} /><span>What {wrote.name} wrote</span>{wrote.when ? <em>{wrote.when}</em> : null}
      </button>
      {state.open ? <div className="cmp-theirs-text">{state.error ? `It could not be read. ${state.error}` : state.mail ? state.mail.text || 'There are no words in it.' : 'Reading it…'}</div> : null}
    </div>
  )
}

const QUICK = ['Shorter', 'Warmer', 'More formal', 'More direct']

/** The Gmail mark, for the button that sends through the connected Gmail account. */
function GmailMark({ size = 17 } = {}) {
  return (
    <svg width={size} height={Math.round(size * 0.78)} viewBox="0 0 24 18" aria-hidden="true" focusable="false">
      <path fill="#4285F4" d="M2.4 17.5h3.4V9.1L0 4.4v10.7c0 1.3 1 2.4 2.4 2.4z" />
      <path fill="#34A853" d="M18.2 17.5h3.4c1.3 0 2.4-1.1 2.4-2.4V4.4l-5.8 4.7z" />
      <path fill="#FBBC04" d="M18.2 1.6v7.5L24 4.4V2.7c0-2.2-2.5-3.4-4.2-1.9z" />
      <path fill="#EA4335" d="M5.8 9.1V1.6L12 6.2l6.2-4.6v7.5L12 13.7z" />
      <path fill="#C5221F" d="M0 2.7v1.7l5.8 4.7V1.6z" />
    </svg>
  )
}

/** The copy mark, quiet and monochrome like the Claude card's Copy button. */
function CopyMark({ size = 15 } = {}) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <rect x="5.3" y="5.3" width="7.7" height="8.2" rx="1.6" />
      <path d="M10.7 5.3V3.9c0-.9-.7-1.6-1.6-1.6H4.4c-.9 0-1.6.7-1.6 1.6v5.4c0 .9.7 1.6 1.6 1.6h.9" />
    </svg>
  )
}

/** The quiet history inside the draft menu: real versions, a short diff to the draft now, and restore for older ones. */
function DraftHistoryPanel({ artifact, current, busy, onRestore }) {
  const versions = versionsOf(artifact)
  const byline = (version) => [versionByWords(version), versionWords(version?.at)].filter(Boolean).join(' · ')
  return (
    <section className="cmp-history" aria-label="Draft history">
      <h4 className="cmp-history-title">History</h4>
      {versions.length ? (
        <ol className="cmp-versions">
          {versions.map((version) => {
            const diff = draftDiff(version.snapshot, current)
            const restorable = canRestoreVersion(artifact, version.version)
            return (
              <li key={`${version.version}-${version.at}`}>
                <p className="cmp-version-head"><b>Version {version.version}</b><span>{byline(version)}</span></p>
                <p className="cmp-version-say">{version.summary || 'Draft written'}</p>
                {diff.length ? (
                  <ul className="cmp-diff">
                    {diff.map((row) => (
                      <li key={row.key}><b>{row.label}</b> {row.from ? <s>{row.from}</s> : <span className="cmp-none">Not set</span>} <ins>{row.to ?? 'Removed'}</ins></li>
                    ))}
                  </ul>
                ) : <p className="cmp-same">Same as the draft now.</p>}
                {restorable ? (
                  <button type="button" className="cmp-restore-ver" disabled={busy !== null} onClick={() => onRestore(Number(version.version))}>
                    {busy === `version-${version.version}` ? 'Restoring…' : 'Restore this version'}
                  </button>
                ) : null}
              </li>
            )
          })}
        </ol>
      ) : <p className="cmp-same">No earlier versions yet.</p>}
      {versions.length && !versions.some((version) => canRestoreVersion(artifact, version.version)) && artifact?.state === 'sent'
        ? <p className="cmp-same">A sent draft keeps its versions for reading only.</p>
        : null}
    </section>
  )
}

export function ComposeCard({ request, onLeave, inline = false, composeKey = null, showDiscard = true, clean = false, variants = null }) {
  const view = composeView(request)
  const v3 = useV3()
  const artifacts = useArtifacts()
  // A draft artifact keeps the person's unsent edits under its stable id, so they survive a later Hax version whose
  // send request has a new id. A plain approval card keeps them under the request id, as before.
  const storeKey = composeKey || request.id
  const [draft, setDraft] = useState(() => ({ ...startOf(request), ...(kept(storeKey) ?? {}) }))
  const [cc, setCc] = useState(() => Boolean(draft.cc?.length))
  const [menuOpen, setMenuOpen] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [asking, setAsking] = useState(false)
  const [words, setWords] = useState('')
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState(null)
  const [over, setOver] = useState(false)
  const [dropped, setDropped] = useState(null)
  const [variantIndex, setVariantIndex] = useState(0)
  const [copied, setCopied] = useState(false)
  const card = useRef(null)
  useEffect(() => { if (!inline) card.current?.focus?.({ preventScroll: true }) }, [inline])
  useEffect(() => {
    if (!menuOpen) return undefined
    const close = (event) => {
      if (event.type === 'keydown' && event.key !== 'Escape') return
      if (event.type === 'pointerdown' && card.current?.contains?.(event.target)) return
      setMenuOpen(false)
    }
    globalThis.document?.addEventListener?.('keydown', close)
    globalThis.document?.addEventListener?.('pointerdown', close)
    return () => {
      globalThis.document?.removeEventListener?.('keydown', close)
      globalThis.document?.removeEventListener?.('pointerdown', close)
    }
  }, [menuOpen])
  const edit = editOf(request, draft), stop = notReady(request, draft), aside = elsewhere(request, draft), missing = view.email ? forgotten(draft) : null
  const change = (part) => setDraft((d) => { const next = { ...d, ...part }; keep(storeKey, editOf(request, next)); return next })
  const draftCard = (artifacts.artifacts ?? []).find((a) => a?.kind === 'draft' && (
    (composeKey && a.id === composeKey) || a.request_id === request.id || a.approval?.id === request.id
  )) ?? null
  const mail = v3?.data?.mail ?? null
  const gmail = mail ? connectorStatus(mail) : null
  const connectGmail = view.email && gmail !== null && gmail.connected !== true
  const jobLink = draftJobLink(draftCard)
  const hasHistory = Boolean(draftCard && versionsOf(draftCard).length)
  const canPutAside = Boolean(draftCard && draftCard.active === true && draftCard.state === 'open')
  const canAskHax = Boolean(!draftCard && request.type === 'send')
  const moreItems = [hasHistory, canPutAside, Boolean(jobLink), canAskHax].filter(Boolean).length
  const labelProps = clean
    ? { 'aria-label': view.title || (view.email ? 'Draft email' : 'Draft message') }
    : { 'aria-labelledby': `cmp-${request.id}` }
  const tabs = clean && Array.isArray(variants) && variants.length > 1 ? variants : []
  const pickTab = (index) => {
    if (index === variantIndex) return
    setVariantIndex(index)
    const next = tabs[index]
    if (next) change({ subject: next.subject ?? draft.subject, body: next.body ?? draft.body })
  }
  const copy = async () => {
    try {
      await globalThis.navigator?.clipboard?.writeText(view.email ? draft.body : draft.text)
      setCopied(true)
      globalThis.setTimeout?.(() => setCopied(false), 1600)
    } catch { /* the clipboard is not available in this window */ }
  }

  const run = async (kind, act) => {
    if (busy) return
    setBusy(kind); setError(null)
    try { await act(); keep(storeKey, null) } catch (e) {
      setError(String(e?.message ?? e)); setBusy(null)
      // A send Gmail turned down comes back as a new card with the same words: show that one.
      await refresh().catch(() => {})
      const pending = getV3().data.approvals?.pending ?? []
      const back = pending.find((r) => isCompose(r) && r.payload.problem && r.id !== request.id)
      if (back && !pending.some((r) => r.id === request.id)) {
        // When the same draft now points at the failed card, the draft card shows the problem on it. A legacy request
        // with no draft record opens its own approval card, as before.
        const hosted = (artifactSnapshot().artifacts ?? []).some((a) => a?.kind === 'draft' && (a.request_id === back.id || a.approval?.id === back.id))
        if (!hosted) { keep(storeKey, null); openCard(back.id) }
      }
    }
  }
  const tell = (text) => sendReply(text, homeSession.chosen())
  const send = () => run('send', async () => {
    const out = await approvalOwner({ action: 'send', request_id: request.id, ...(edit ? { edit } : {}) })
    let said
    if (out.channel === 'email') {
      const link = /^https:\/\/mail\.google\.com\//.test(out.view_url ?? '') ? out.view_url : null
      said = { text: `Sent to ${out.to.join(', ')}.${out.unrecorded ? ' HaxJobs could not write it into your records.' : ''}`, ...(link ? { undo: () => { globalThis.open?.(link, '_blank', 'noopener') }, undoLabel: 'See it in Gmail' } : {}) }
    } else {
      said = await tell(tellHax('send', out)).then(() => ({ text: `Hax is sending your message to ${out.to}.` }), () => ({ text: 'Approved, but Hax was not told. Say “send it” in the chat.' }))
    }
    showUndo(said)
    await refresh()
  })
  const ask = (text) => run('ask', async () => {
    const out = await approvalOwner({ action: 'change', request_id: request.id, words: text, ...(edit ? { edit } : {}) })
    await tell(tellHax('change', { ...out, mine: edit?.body ?? edit?.text ?? null }))
    showUndo({ text: 'Hax is changing it. A new one will open here.' })
    await refresh()
  })
  const discard = () => run('discard', async () => {
    await approvalOwner({ action: 'decide', request_id: request.id, decision: 'decline', reason: 'Discarded' })
    showUndo({ text: 'Discarded. Nothing was sent.' })
    await refresh()
  })
  const putAside = () => run('put-aside', async () => {
    if (!draftCard) return
    await artifactAction(cancelDraftAction(draftCard.id))
    setMenuOpen(false); setHistoryOpen(false)
    showUndo({
      text: 'Draft put aside. Nothing was sent.',
      undoLabel: 'Undo',
      undo: async () => {
        await artifactAction(restoreDraftAction(draftCard.id))
        showUndo({ text: 'Draft restored. Read it and press Send.' })
      },
    })
    await refresh()
  })
  const restoreVersion = (version) => run(`version-${version}`, async () => {
    if (!draftCard) return
    const out = await artifactAction(restoreVersionAction(draftCard.id, version))
    setMenuOpen(false); setHistoryOpen(false)
    const now = Number(out?.result?.version)
    showUndo({ text: Number.isFinite(now) && now > 0 ? `Version ${version} restored as version ${now}. Read it and press Send.` : `Version ${version} is now the draft. Read it and press Send.` })
    await refresh()
  })
  const askForm = asking ? (
    <form className="cmp-ask" onSubmit={(e) => { e.preventDefault(); if (words.trim()) ask(words.trim()) }}>
      <div className="cmp-quick">{QUICK.map((q) => <button key={q} type="button" disabled={Boolean(busy)} onClick={() => ask(q)}>{q}</button>)}</div>
      <div className="cmp-ask-row">
        <input type="text" autoFocus aria-label="What should Hax change?" placeholder="What should Hax change?" maxLength={400} value={words} disabled={Boolean(busy)} onChange={(e) => setWords(e.target.value)} />
        <button type="button" className="hjs-btn" disabled={Boolean(busy)} onClick={() => setAsking(false)}>Back</button>
        <button type="submit" className="hjs-btn pri" disabled={Boolean(busy) || !words.trim()}>{busy === 'ask' ? 'Asking…' : 'Ask Hax'}</button>
      </div>
    </form>
  ) : null

  return (
    <section className={`cmp${over ? ' over' : ''}${inline ? ' inline' : ''}${clean ? ' clean' : ''}`} ref={card} tabIndex={-1} role={inline ? 'region' : 'dialog'} {...labelProps}
      onDragOver={(e) => { if (view.email && !busy && [...(e.dataTransfer?.types ?? [])].includes('Files')) { e.preventDefault(); setOver(true) } }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOver(false) }}
      onDrop={(e) => { if (!view.email || busy || !e.dataTransfer?.files?.length) return; e.preventDefault(); setOver(false); setDropped([...e.dataTransfer.files]) }}>
      <style>{CSS}</style>
      {clean ? null : <header className="cmp-head">
        <div className="cmp-heading">
          <div className="cmp-top"><span>{view.email ? 'Draft email' : 'Draft message'}<i aria-hidden="true">·</i>Hax</span><span className="cmp-status">Draft · not sent</span></div>
          <h3 id={`cmp-${request.id}`}>{view.title}</h3>
          <p>{view.why || (view.email ? 'Hax wrote it. Change anything you like.' : `Hax wrote it. It goes on ${view.site}.`)}</p>
        </div>
        {onLeave ? <button type="button" className="cmp-x" aria-label="Leave it for later" title="Leave it for later" onClick={onLeave}><Icon name="close" size={16} /></button> : null}
      </header>}
      {tabs.length ? (
        <div className="cmp-tabs" role="tablist" aria-label="Versions">
          {tabs.map((variant, index) => (
            <button key={`${index}-${variant.label ?? ''}`} type="button" role="tab" aria-selected={index === variantIndex}
              className={`cmp-tab${index === variantIndex ? ' is-active' : ''}`} onClick={() => pickTab(index)}>
              <b>{String.fromCharCode(65 + index)}</b><span>{variant.label || `Version ${index + 1}`}</span>
            </button>
          ))}
        </div>
      ) : null}
      {view.problem && !error ? <p className="cmp-say bad" role="alert">{view.problem}</p> : null}
      {view.email ? (
        <div className="cmp-lines">
          <div className="cmp-first"><Addresses label="To" value={draft.to} onChange={(to) => change({ to })} disabled={Boolean(busy)} />{cc ? null : <button type="button" className="cmp-cc" onClick={() => setCc(true)}>Cc</button>}</div>
          {cc ? <Addresses label="Cc" value={draft.cc} onChange={(v) => change({ cc: v })} disabled={Boolean(busy)} autoFocus={!clean && !draft.cc.length} /> : null}
          <label className="cmp-line"><span className="cmp-label">Subject{clean ? ':' : ''}</span><input type="text" className="cmp-subject" value={draft.subject} maxLength={300} disabled={Boolean(busy)} onChange={(e) => change({ subject: e.target.value })} /></label>
          <Files request={request} value={draft.files} onChange={(files) => change({ files })} disabled={Boolean(busy)} dropped={dropped} />
        </div>
      ) : (
        <div className="cmp-lines"><div className="cmp-line"><span className="cmp-label">To</span><b className="cmp-who">{view.who}</b>{view.page ? <a className="cmp-link" href={view.page} target="_blank" rel="noopener noreferrer">Open the conversation<Icon name="external" size={12} /></a> : null}</div></div>
      )}
      {clean ? null : [aside, missing].filter(Boolean).map((t) => <p className="cmp-say" role="status" key={t}>{t}</p>)}
      <div className="cmp-sheet">
        <textarea className={`cmp-text${clean ? ' clean' : ''}`} aria-label={view.email ? 'The email' : 'The message'} rows={view.email ? (clean ? 7 : 9) : 5} value={view.email ? draft.body : draft.text} disabled={Boolean(busy)}
          onChange={(e) => change(view.email ? { body: e.target.value } : { text: e.target.value })} />
        {view.wrote ? <TheirEmail request={request} wrote={view.wrote} /> : null}
      </div>
      {error ? <p className="cmp-say bad" role="alert">{error}</p> : null}
      {clean && (aside || missing || stop) ? (
        <div className="cmp-notes">
          {aside ? <p className="cmp-say" role="status">{aside}</p> : null}
          {missing ? <p className="cmp-say" role="status">{missing}</p> : null}
          {stop ? <p className="cmp-say cmp-blocked" role="status">{stop}</p> : null}
        </div>
      ) : null}
      {clean && historyOpen && draftCard ? (
        <DraftHistoryPanel artifact={draftCard} current={draftPayload(draftCard)} busy={busy} onRestore={restoreVersion} />
      ) : null}
      {clean ? (askForm ?? (
        <>
          <footer className="cmp-foot cmp-foot-clean">
            <button type="button" className="cmp-copy" disabled={Boolean(busy)} onClick={copy}><CopyMark />{copied ? 'Copied' : 'Copy'}</button>
            {connectGmail ? (
              <button type="button" className="cmp-send cmp-connect" disabled={Boolean(busy)} onClick={() => openConnector('gmail')}><GmailMark />Connect Gmail</button>
            ) : (
              <button type="button" className="cmp-send" disabled={Boolean(busy) || Boolean(stop)} onClick={send}>{view.email ? <GmailMark /> : null}{busy === 'send' ? 'Sending…' : view.email ? 'Send via Gmail' : view.send}{view.email ? null : <Icon name="send" size={15} />}</button>
            )}
            {moreItems ? (
              <div className="cmp-more">
                <button type="button" className="cmp-more-btn" aria-label="More options" title="More options" aria-haspopup="menu" aria-expanded={menuOpen} onClick={() => setMenuOpen((open) => !open)}>
                  <Icon name="more" size={16} />
                </button>
                {menuOpen ? (
                  <div className="cmp-menu" role="menu" aria-label="Options">
                    {canAskHax ? <button type="button" role="menuitem" onClick={() => { setMenuOpen(false); setAsking(true) }}>Ask Hax to change it</button> : null}
                    {hasHistory ? <button type="button" role="menuitem" onClick={() => { setMenuOpen(false); setHistoryOpen((open) => !open) }}>History</button> : null}
                    {canPutAside ? <button type="button" role="menuitem" disabled={Boolean(busy)} onClick={putAside}>Put aside</button> : null}
                    {jobLink ? <button type="button" role="menuitem" onClick={() => { setMenuOpen(false); openJob(jobLink.id) }}>Open job</button> : null}
                  </div>
                ) : null}
              </div>
            ) : null}
          </footer>
          {connectGmail ? <p className="cmp-note" role="status">Gmail is not connected yet. Connect it to send from your account.</p> : null}
        </>
      )) : (askForm ?? (
        <footer className="cmp-foot">
          <button type="button" className="cmp-quiet" disabled={Boolean(busy)} onClick={() => setAsking(true)}>Ask Hax to change it</button>
          {showDiscard ? <button type="button" className="cmp-quiet" disabled={Boolean(busy)} onClick={discard}>Discard</button> : null}
          <span className="cmp-state">{stop ?? (edit ? <>Changed by you. <button type="button" className="cmp-undo" disabled={Boolean(busy)} onClick={() => { keep(storeKey, null); setDraft(startOf(request)) }}>Put it back</button></> : view.from ? `From ${view.from}` : '')}</span>
          <button type="button" className="cmp-send" disabled={Boolean(busy) || Boolean(stop)} onClick={send}>{busy === 'send' ? 'Sending…' : view.send}<Icon name="send" size={15} /></button>
        </footer>
      ))}
    </section>
  )
}

/** The same card in Needs you: who, what and the first lines, opening the whole of it. */
export function ComposeRow({ request }) {
  const view = composeView(request)
  return (
    <button type="button" className="cmp-row" onClick={() => openCard(request.id)}>
      <style>{CSS}</style>
      <Icon name={view.email ? 'mail' : 'chat'} size={16} />
      <span><b>{view.label}</b>{view.subject ? <i>{view.subject}</i> : null}<span className="cmp-row-text">{view.text}</span>{view.files ? <span className="cmp-row-files"><Icon name="clip" size={12} />{view.files === 1 ? request.payload.files[0].name : `${view.files} files`}</span> : null}{view.problem ? <em className="bad">{view.problem}</em> : <em>Read and send</em>}</span>
    </button>
  )
}

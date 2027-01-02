// Plan 059 slice 3D: a draft email or message as an app-owned persistent artifact. The shelf card is the index and the
// detail sheet is the workspace: the real ComposeCard edits and sends it through the same approvalOwner paths as an
// approval, History shows the real versions and a short diff, and an older version can be restored as a new version.
// The person can put a draft aside with Undo; an ended draft leaves the shelf and shows its honest ended state here.
// No send, approval or grant is invented in the window, and Hax can never send.
import React, { useState } from 'react'
import { artifactAction } from '../artifact-store.js'
import { openJob } from './store.js'
import { showUndo } from './undo.js'
import { ComposeCard } from './ComposeCard.jsx'
import { CardHead, useFold } from './Fold.jsx'
import { Icon } from './icons.jsx'
import { artifactLabelOf, versionsOf } from '../artifact-format.js'
import { versionWords } from '../plan.js'
import {
  canRestoreDraft, canRestoreVersion, cancelDraftAction, draftDiff, draftJobLink, draftPayload, draftRequest, draftView,
  endedDraftWords, restoreDraftAction, restoreVersionAction, versionByWords,
} from './draft-artifact.js'
import CSS_DRAFT from './draft-artifact.css'

const say = (error) => String(error?.message ?? error).trim() || 'That did not go through. Try again.'

/** The real title the sheet header and the shelf card show for a draft. */
export function draftArtifactTitle(artifact = null) {
  return draftView(artifact).title
}

/** The compact shelf card: real kind, the title from the words, waiting and expiry words, and the fold chevron. */
export function DraftShelfCard({ artifact = null, onOpen = null } = {}) {
  const [open, fold] = useFold(`artifact:${artifact?.id ?? 'draft'}`, true)
  const view = draftView(artifact)
  if (!artifact?.id || artifact.kind !== 'draft' || artifact.active !== true) return null
  const kind = artifactLabelOf(artifact)
  return (
    <article className="hjf hjf-card hjj hja-draft-card" data-hj-artifact-card={artifact.id} aria-label={view.title}>
      <style>{CSS_DRAFT}</style>
      <CardHead over={<><span>{kind}</span><i aria-hidden="true">·</i><span>Hax</span></>}
        status={{ label: view.statusLabel, tone: 'yours', state: 'pending' }}
        title={view.title} name={view.title} onTitle={onOpen} titleHint="Open the draft"
        open={open} onFold={fold} />
      {open ? (
        <div className="hja-draft-card-body" onClick={(event) => { if (!event.target.closest('button, a')) onOpen?.() }}>
          {view.line ? <p className="hja-draft-card-say">{view.line}</p> : null}
          <p className="hja-draft-card-meta">{view.meta}</p>
        </div>
      ) : null}
    </article>
  )
}

/** The quiet History disclosure: real versions, a short diff to the draft now, and restore for older versions. */
function DraftHistory({ artifact, current, busy, onRestore }) {
  const versions = versionsOf(artifact)
  const byline = (version) => [versionByWords(version), versionWords(version?.at)].filter(Boolean).join(' · ')
  return (
    <details className="hja-history hja-draft-history">
      <summary>History</summary>
      {versions.length ? (
        <ol className="hja-versions">
          {versions.map((version) => {
            const diff = draftDiff(version.snapshot, current)
            const restorable = canRestoreVersion(artifact, version.version)
            return (
              <li key={`${version.version}-${version.at}`}>
                <p className="hja-version-head"><b>Version {version.version}</b><span>{byline(version)}</span></p>
                <p className="hja-version-say">{version.summary || 'Draft written'}</p>
                {diff.length ? (
                  <ul className="hja-diff">
                    {diff.map((row) => (
                      <li key={row.key}><b>{row.label}</b> {row.from ? <s>{row.from}</s> : <span className="hja-none">Not set</span>} <ins>{row.to ?? 'Removed'}</ins></li>
                    ))}
                  </ul>
                ) : <p className="hja-same">Same as the draft now.</p>}
                {restorable ? (
                  <button type="button" className="hja-draft-restore-ver" disabled={busy !== null} onClick={() => onRestore(Number(version.version))}>
                    {busy === `version-${version.version}` ? 'Restoring…' : 'Restore this version'}
                  </button>
                ) : null}
              </li>
            )
          })}
        </ol>
      ) : <p className="hja-same">No earlier versions yet.</p>}
      {versions.length && !versions.some((version) => canRestoreVersion(artifact, version.version)) && artifact?.state === 'sent'
        ? <p className="hja-same">A sent draft keeps its versions for reading only.</p>
        : null}
    </details>
  )
}

/** The draft in the detail sheet: the real ComposeCard, History, Put aside with Undo and the honest ended state. */
export function DraftArtifactSheet({ artifact = null, onClose = null } = {}) {
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState(null)
  if (!artifact?.id || artifact.kind !== 'draft') return null
  const view = draftView(artifact)
  const request = draftRequest(artifact)
  const payload = draftPayload(artifact)
  const jobLink = draftJobLink(artifact)
  const ended = endedDraftWords(artifact)

  const act = async (kind, body, done) => {
    if (busy) return
    setBusy(kind)
    setError(null)
    try {
      const out = await artifactAction(body)
      if (typeof done === 'function') done(out)
    } catch (failure) {
      setError(say(failure))
    } finally {
      setBusy(null)
    }
  }

  const putAside = () => act('cancel', cancelDraftAction(artifact.id), () => {
    showUndo({
      text: 'Draft put aside. Nothing was sent.',
      undoLabel: 'Undo',
      undo: async () => {
        await artifactAction(restoreDraftAction(artifact.id))
        showUndo({ text: 'Draft restored. Read it and press Send.' })
      },
    })
  })
  const bringBack = () => act('restore', restoreDraftAction(artifact.id), () => {
    showUndo({ text: 'Draft restored. Read it and press Send.' })
  })
  const restoreVersion = (version) => act(`version-${version}`, restoreVersionAction(artifact.id, version), (out) => {
    const now = Number(out?.result?.version)
    showUndo({ text: Number.isFinite(now) && now > 0 ? `Version ${version} restored as version ${now}. Read it and press Send.` : `Version ${version} is now the draft. Read it and press Send.` })
  })

  return (
    <article className="hja-draft-sheet" data-hj-artifact-sheet={artifact.id} data-hj-draft-state={view.state}>
      <style>{CSS_DRAFT}</style>
      {view.live ? (
        <ComposeCard key={request.id} request={request} inline composeKey={artifact.id} showDiscard={false} />
      ) : (
        <section className="hja-draft-ended" role="status" aria-label={ended.title}>
          <h3>{ended.title}</h3>
          <p>{ended.say}</p>
          {canRestoreDraft(artifact) ? (
            <button type="button" className="hja-draft-btn" disabled={busy !== null} onClick={bringBack}>{busy === 'restore' ? 'Restoring…' : 'Restore draft'}</button>
          ) : null}
        </section>
      )}
      {error ? <p className="hja-draft-error" role="alert">{error}</p> : null}
      <DraftHistory artifact={artifact} current={payload} busy={busy} onRestore={restoreVersion} />
      {view.live || jobLink ? (
        <footer className="hja-draft-foot">
          {view.live ? (
            <button type="button" className="hja-draft-quiet" disabled={busy !== null} onClick={putAside}>{busy === 'cancel' ? 'Putting aside…' : 'Put aside'}</button>
          ) : <span />}
          {jobLink ? (
            <button type="button" className="hja-draft-open" onClick={() => { onClose?.(); openJob(jobLink.id) }}>
              Open job<Icon name="arrow" size={14} />
            </button>
          ) : null}
        </footer>
      ) : null}
      <p className="hja-draft-note">Nothing is sent until you press Send. Hax cannot send it for you.</p>
    </article>
  )
}

export default { DraftShelfCard, DraftArtifactSheet, draftArtifactTitle }

// Plan 059 slice 3D: the pure words and shaping for a draft email or message as an app-owned artifact, and the short
// diff behind its quiet History view. No React, no fetch and no colours. The host outbox and its send request stay the
// only authority; nothing here creates, sends or approves anything.
import { composeView, isCompose } from './compose.js'
import { approvalExpiryWords } from '../artifact-format.js'

export const DRAFT_KIND = 'draft'

const STATES = new Set(['open', 'sent', 'cancelled', 'inactive'])
const str = (value) => (value === undefined || value === null ? '' : String(value))
const clean = (value) => str(value).replace(/\s+/g, ' ').trim()
const list = (value) => (Array.isArray(value) ? value.map((item) => str(item).trim()).filter(Boolean) : [])
const clip = (value, max = 90) => {
  const text = clean(value)
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text
}
const objectOf = (value) => (value && typeof value === 'object' && !Array.isArray(value) ? value : null)

/** The host send request a draft points at, when it still has one. */
export function draftRequest(artifact) {
  return objectOf(artifact?.approval)
}

/** The payload a draft shows: a live request's payload, else the draft record's own copy, else the request, else a version. */
export function draftPayload(artifact) {
  const request = draftRequest(artifact)
  if (draftIsOpen(artifact)) {
    const live = objectOf(request?.payload)
    if (live) return live
  }
  const own = objectOf(artifact?.payload)
  if (own) return own
  const fromRequest = objectOf(request?.payload)
  if (fromRequest) return fromRequest
  const versions = Array.isArray(artifact?.versions) ? artifact.versions : []
  return objectOf(versions.at(-1)?.snapshot?.payload) ?? {}
}

/** The state the host recorded, never guessed from the words. */
export function draftState(artifact) {
  const state = str(artifact?.state).toLowerCase()
  if (STATES.has(state)) return state
  return artifact?.active === true ? 'open' : 'inactive'
}

/** A draft is open only while it is active and points at a real host send request. */
export function draftIsOpen(artifact) {
  if (artifact?.kind !== DRAFT_KIND || artifact?.active !== true) return false
  if (draftState(artifact) !== 'open') return false
  return isCompose(draftRequest(artifact))
}

/** The state the sheet shows: an open draft without a live send request is no longer waiting. */
export function draftDisplayState(artifact) {
  const state = draftState(artifact)
  if (state !== 'open') return state
  return draftIsOpen(artifact) ? 'open' : 'inactive'
}

/** The real job link a draft carries, when it belongs to a role. */
export function draftJobLink(artifact) {
  const links = Array.isArray(artifact?.links) ? artifact.links : []
  const job = links.find((link) => link && link.kind === 'job' && typeof link.id === 'string' && link.id.trim())
  return job ? { kind: 'job', id: job.id.trim() } : null
}

const ENDED = Object.freeze({
  sent: { title: 'Sent', say: 'This draft was sent. Nothing more will go from it.' },
  cancelled: { title: 'Put aside', say: 'You put this draft aside. Nothing was sent.' },
  inactive: {
    title: 'Not waiting',
    say: 'Nothing is waiting to be sent from this draft. Bring it back for a fresh send request, or ask Hax to write it again.',
  },
})

/** The gap after the person asked Hax to change a draft: the old request is declined for a change and the next version is on its way. */
export function draftChanging(artifact) {
  if (draftDisplayState(artifact) !== 'inactive') return false
  const request = draftRequest(artifact)
  return request?.state === 'declined' && String(request?.declined_reason ?? '').startsWith('Asked for a change:')
}

/** The honest ended words for a draft that left the shelf. No send control belongs beside them. */
export function endedDraftWords(artifact) {
  if (draftChanging(artifact)) return { title: 'Hax is changing it', say: 'Hax is changing the wording. The new version will open here.' }
  return ENDED[draftDisplayState(artifact)] ?? ENDED.inactive
}

const STATUS_WORD = Object.freeze({ open: 'Waiting for you', sent: 'Sent', cancelled: 'Put aside', inactive: 'Not waiting' })

/** The real kind, title and words the shelf card and the sheet header show for a draft. */
export function draftView(artifact, { now = Date.now() } = {}) {
  const request = draftRequest(artifact)
  const payload = draftPayload(artifact)
  const base = composeView({ payload })
  const state = draftDisplayState(artifact)
  const live = state === 'open'
  const changing = draftChanging(artifact)
  const expiry = approvalExpiryWords(objectOf(request)?.expires_at ?? artifact?.approval?.expires_at, { now })
  const hasWords = Boolean(payload?.channel || payload?.to || payload?.subject || payload?.body || payload?.text)
  const title = (hasWords ? clean(base.title) : '') || clean(artifact?.title) || clean(base.title)
  const preview = clip(base.text, 72)
  const line = base.email
    ? [clean(base.subject), clean(base.who)].filter(Boolean).join(' · ') || clean(base.why)
    : [clean(base.who), preview].filter(Boolean).join(' · ') || clean(base.why)
  return {
    email: base.email,
    kindLabel: base.email ? 'Draft email' : 'Draft message',
    title,
    subject: base.subject,
    who: base.who,
    why: base.why,
    line,
    state,
    live,
    changing,
    statusLabel: changing ? 'Hax is changing it' : STATUS_WORD[state] ?? 'Draft',
    expiry,
    meta: live
      ? [expiry || 'Not sent yet', 'Can be put aside'].join(' · ')
      : [expiry, changing ? 'Hax is changing it' : ENDED[state]?.title ?? ''].filter(Boolean).join(' · '),
  }
}

const payloadOf = (snapshot) => {
  const wrapped = objectOf(snapshot && snapshot.payload)
  if (wrapped) return wrapped
  return objectOf(snapshot) ?? {}
}

const wordingOf = (payload) => (payload?.channel === 'email' ? str(payload.body) : str(payload.text))

const fileNames = (payload) => {
  const files = Array.isArray(payload?.files) ? payload.files : []
  return files.map((file) => clean(file?.name ?? file?.path ?? file)).filter(Boolean)
}

/** The first line that differs between two blocks of words, clipped short; the whole text when only spacing differs. */
export function wordingDiff(previous, next, max = 90) {
  const a = str(previous).replace(/\r\n?/g, '\n').split('\n').map((line) => line.trim())
  const b = str(next).replace(/\r\n?/g, '\n').split('\n').map((line) => line.trim())
  let at = 0
  while (at < a.length && at < b.length && a[at] === b[at]) at += 1
  if (at === a.length && at === b.length) {
    return { from: clip(str(previous), max), to: clip(str(next), max) }
  }
  const from = clip(a[at] ?? '', max)
  const to = clip(b[at] ?? '', max)
  if (!from && !to) {
    // Only blank lines were added or removed: no words changed, so there is no wording row to show.
    return { from: '', to: '' }
  }
  return { from, to }
}

/**
 * What changed between two draft snapshots, short enough to read in the quiet History view: To, Cc, Subject, Files and
 * the wording. A snapshot may be a version's `snapshot` (`{ payload }`) or a plain payload.
 */
export function draftDiff(previous, next) {
  const a = payloadOf(previous)
  const b = payloadOf(next)
  const rows = []
  const add = (key, label, from, to) => { rows.push({ key, label, from: from || null, to: to || null }) }
  const toA = list(a.to).join(', ')
  const toB = list(b.to).join(', ')
  if (toA !== toB) add('to', 'To', toA, toB)
  const ccA = list(a.cc).join(', ')
  const ccB = list(b.cc).join(', ')
  if (ccA !== ccB) add('cc', 'Cc', ccA, ccB)
  const subjectA = clean(a.subject)
  const subjectB = clean(b.subject)
  if (subjectA !== subjectB) add('subject', 'Subject', clip(subjectA), clip(subjectB))
  const filesA = fileNames(a).join(', ')
  const filesB = fileNames(b).join(', ')
  if (filesA !== filesB) add('files', 'Files', clip(filesA, 120), clip(filesB, 120))
  const wordsA = wordingOf(a)
  const wordsB = wordingOf(b)
  if (wordsA !== wordsB) {
    const row = wordingDiff(wordsA, wordsB)
    if (row.from || row.to) add('wording', a.channel === 'email' || b.channel === 'email' ? 'Wording' : 'Message', row.from, row.to)
  }
  return rows
}

/** The latest version number a draft carries, or 0 when it has none. */
export function latestVersionOf(artifact) {
  const versions = Array.isArray(artifact?.versions) ? artifact.versions : []
  const numbers = versions.map((version) => Number(version?.version)).filter((number) => Number.isFinite(number))
  return numbers.length ? Math.max(...numbers) : 0
}

/** Whether an older version can be restored: never a sent draft, and never the version that is current now. */
export function canRestoreVersion(artifact, version) {
  const current = latestVersionOf(artifact)
  const number = Number(version)
  if (!Number.isFinite(number) || current <= 0 || number >= current) return false
  return draftDisplayState(artifact) !== 'sent'
}

/** Whether the whole draft can be brought back: not while it is open, already sent, or being changed by Hax. */
export function canRestoreDraft(artifact) {
  const state = draftDisplayState(artifact)
  if (state === 'open' || state === 'sent') return false
  return !draftChanging(artifact)
}

/** Who wrote a version, in words a person reads. */
export function versionByWords(version) {
  const by = str(version?.by).trim().toLowerCase()
  if (!by) return ''
  if (by === 'person' || by === 'owner') return 'You'
  if (by === 'hax') return 'Hax'
  return str(version?.by).trim()
}

/** The host route bodies: put aside, bring back, and restore one older version as a new version. */
export const cancelDraftAction = (id) => ({ action: 'cancel', id: str(id) })
export const restoreDraftAction = (id) => ({ action: 'restore', id: str(id) })

export function restoreVersionAction(id, version) {
  const recordId = str(id).trim()
  const number = Math.trunc(Number(version))
  if (!recordId || !Number.isFinite(number) || number < 1) return null
  return { action: 'restore_version', id: recordId, version: number }
}

export default {
  DRAFT_KIND, canRestoreDraft, canRestoreVersion, cancelDraftAction, draftChanging, draftDiff, draftDisplayState,
  draftIsOpen, draftJobLink, draftPayload, draftRequest, draftState, draftView, endedDraftWords, latestVersionOf,
  restoreDraftAction, restoreVersionAction, versionByWords, wordingDiff,
}

// Pure words and shaping for HaxJobs artifacts in the conversation. No React, no fetch and no colours.

export const KIND_WORD = Object.freeze({
  plan: 'Plan', question: 'Question', approval: 'Approval', draft: 'Draft email',
  job: 'Job', live: 'Live work', watch: 'Watch', team: 'Team', receipt: 'Receipt',
  reference: 'Reference', start: 'Start',
})

export const artifactKindLabel = (kind) => KIND_WORD[kind] ?? String(kind ?? 'Artifact')

/** The label a record shows: a draft or a host send approval is a real draft email or message, never "approval". */
export function artifactLabelOf(record = {}) {
  if (record?.kind === 'draft') {
    const channel = record.approval?.payload?.channel ?? record.payload?.channel
    return channel && channel !== 'email' ? 'Draft message' : 'Draft email'
  }
  if (record?.kind === 'approval' && record.compose === true) {
    return record.approval?.payload?.channel === 'email' ? 'Draft email' : 'Draft message'
  }
  return artifactKindLabel(record?.kind)
}

/** When a real approval runs out, in words a person reads at a glance. Empty when it carries no expiry. */
export function approvalExpiryWords(expiresAt, { now = Date.now() } = {}) {
  const at = Date.parse(expiresAt ?? '')
  if (!Number.isFinite(at)) return ''
  const mins = Math.max(0, Math.round((at - Number(now)) / 60000))
  if (mins <= 0) return 'Expires now'
  if (mins < 720) {
    const d = new Date(at)
    const clock = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
    return `Expires at ${clock}`
  }
  const hours = Math.round(mins / 60)
  return `Expires in ${hours} hour${hours === 1 ? '' : 's'}`
}

/** The send request ids a draft record already owns, so one send never shows two cards in the turn. */
function draftOwnedRequests(artifacts) {
  const owned = new Set()
  for (const a of Array.isArray(artifacts) ? artifacts : []) {
    if (a?.kind !== 'draft') continue
    const id = typeof a.request_id === 'string' && a.request_id ? a.request_id : (typeof a.approval?.id === 'string' ? a.approval.id : '')
    if (id) owned.add(id)
  }
  return owned
}

function approvalRequestId(artifact) {
  const id = typeof artifact?.approval?.id === 'string' && artifact.approval.id ? artifact.approval.id : ''
  if (id) return id
  const own = String(artifact?.id ?? '')
  return own.startsWith('approval:') ? own.slice('approval:'.length) : ''
}

/**
 * A live work record shows a card in the turn only while its run is really running or a decision needs attention. A run
 * that ended after a plain ask leaves no card and no ghost; a finished run keeps only its receipt in history. The host
 * marks the record active on the same rule and sends live.attention for a stopped run that needs a look.
 */
export function liveShowsInTurn(artifact) {
  if (artifact?.kind !== 'live' || artifact?.active !== true) return false
  const live = artifact?.live && typeof artifact.live === 'object' ? artifact.live : null
  if (live?.running === true) return true
  return artifact?.trigger === 'decision' && live?.attention === true
}

/** A watch record shows a card in the turn only while the host marks it active with the real control it is asking for. */
export function watchShowsInTurn(artifact) {
  if (artifact?.kind !== 'watch' || artifact?.active !== true) return false
  return artifact?.control === 'resume' || artifact?.control === 'retry'
}

/**
 * The active artifacts that have a renderer in the turn. History stays in the app and never shows as a card, a draft
 * that was sent or put aside leaves the turn, and a legacy send approval never doubles a draft card for the same send
 * request.
 */
export function turnArtifacts(artifacts = [], renderers = {}) {
  const list = Array.isArray(artifacts) ? artifacts : []
  const owned = draftOwnedRequests(list)
  return list.filter((a) => {
    const entry = renderers?.[a?.kind]
    if (a?.active !== true || !(typeof entry === 'function' || typeof entry?.TurnCard === 'function')) return false
    if (a?.kind === 'live' && !liveShowsInTurn(a)) return false
    if (a?.kind === 'watch' && !watchShowsInTurn(a)) return false
    if (a?.kind === 'approval' && a.compose === true) {
      const requestId = approvalRequestId(a)
      if (requestId && owned.has(requestId)) return false
    }
    return true
  })
}

/** The card id a focus request points at: an approval request a draft owns brings the draft card into view instead. */
export function artifactFocusId(openId, artifacts = []) {
  const wanted = typeof openId === 'string' ? openId.trim() : ''
  if (!wanted) return ''
  if (wanted.startsWith('approval:')) {
    const request = wanted.slice('approval:'.length)
    const draft = (Array.isArray(artifacts) ? artifacts : []).find((a) => a?.kind === 'draft'
      && (a.request_id === request || a.approval?.id === request))
    if (draft?.id) return draft.id
  }
  return wanted
}

/** The newest version first, only where the record carries versions. */
export function versionsOf(record) {
  const list = Array.isArray(record?.versions) ? record.versions : []
  return [...list].sort((a, b) => Number(b.version) - Number(a.version))
}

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

/** The send request ids a draft record already owns, so the shelf never shows two cards for one draft. */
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
 * A live work record belongs on the shelf only while its run is really running or a decision needs attention. A run
 * that ended after a plain ask leaves no card and no ghost; a finished run keeps only its receipt in history. The host
 * marks the record active on the same rule and sends live.attention for a stopped run that needs a look.
 */
export function liveNeedsShelf(artifact) {
  if (artifact?.kind !== 'live' || artifact?.active !== true) return false
  const live = artifact?.live && typeof artifact.live === 'object' ? artifact.live : null
  if (live?.running === true) return true
  return artifact?.trigger === 'decision' && live?.attention === true
}

/** A watch record reaches the shelf only while the host marks it active with the real control it is asking for. */
export function watchNeedsShelf(artifact) {
  if (artifact?.kind !== 'watch' || artifact?.active !== true) return false
  return artifact?.control === 'resume' || artifact?.control === 'retry'
}

/**
 * The active artifacts that have a renderer. History stays in the app and never shows on the shelf, a draft that was
 * sent or put aside leaves it, and a legacy send approval never doubles a draft card for the same send request.
 */
export function shelfArtifacts(artifacts = [], renderers = {}) {
  const list = Array.isArray(artifacts) ? artifacts : []
  const owned = draftOwnedRequests(list)
  return list.filter((a) => {
    const entry = renderers?.[a?.kind]
    if (a?.active !== true || !(typeof entry === 'function' || typeof entry?.Card === 'function')) return false
    if (a?.kind === 'live' && !liveNeedsShelf(a)) return false
    if (a?.kind === 'watch' && !watchNeedsShelf(a)) return false
    if (a?.kind === 'approval' && a.compose === true) {
      const requestId = approvalRequestId(a)
      if (requestId && owned.has(requestId)) return false
    }
    return true
  })
}

/** The newest version first, only where the record carries versions. */
export function versionsOf(record) {
  const list = Array.isArray(record?.versions) ? record.versions : []
  return [...list].sort((a, b) => Number(b.version) - Number(a.version))
}

/** One short trace line after a cancel or restore, only while it is fresh. */
export function recentTrace(traces = [], { now = Date.now(), withinMs = 10 * 60 * 1000 } = {}) {
  const list = Array.isArray(traces) ? traces : []
  const last = list.at(-1)
  if (!last) return null
  const at = Date.parse(last.at ?? '')
  if (!Number.isFinite(at) || now - at > withinMs) return null
  return last
}

const lineLabel = (key, next, prev) => {
  if (key === 'title') return 'Title'
  if (key === 'goal') return 'Goal'
  if (key === 'why') return 'Why'
  if (key === 'review') return 'Review date'
  if (key.startsWith('step:') || key.startsWith('when:')) {
    const id = key.slice(key.indexOf(':') + 1)
    const found = [...(next?.steps ?? []), ...(prev?.steps ?? [])].find((s) => s.id === id)
    const what = key.startsWith('step:') ? 'Step' : 'When'
    return found?.label ? `${what}: ${found.label}` : what
  }
  return key
}

const linesDiff = (prev, next) => {
  const a = prev?.lines
  const b = next?.lines
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return []
  const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])]
  return keys.filter((key) => String(a[key] ?? '') !== String(b[key] ?? '')).map((key) => ({
    label: lineLabel(key, next, prev),
    from: a[key] ?? null,
    to: b[key] ?? null,
  }))
}

const FIELD_ROWS = [['title', 'Title'], ['goal', 'Goal'], ['status', 'Status'], ['next', 'Next step']]

/** What changed between two snapshots, for the quiet History view. Older versions are read-only. */
export function versionDiff(previous, next) {
  if (!previous || !next) return []
  const hasLines = previous.lines && next.lines && typeof previous.lines === 'object' && typeof next.lines === 'object'
  if (hasLines) {
    const rows = linesDiff(previous, next)
    if (String(previous?.review?.on ?? '') !== String(next?.review?.on ?? '') && !rows.some((row) => row.label === 'Review date')) {
      rows.push({ label: 'Review date', from: previous?.review?.on ?? null, to: next?.review?.on ?? null })
    }
    return rows
  }
  const rows = []
  const seen = new Set(rows.map((row) => row.label))
  for (const [key, label] of FIELD_ROWS) {
    if (seen.has(label)) continue
    if (String(previous?.[key] ?? '') !== String(next?.[key] ?? '')) rows.push({ label, from: previous?.[key] ?? null, to: next?.[key] ?? null })
  }
  if (String(previous?.review?.on ?? '') !== String(next?.review?.on ?? '')) rows.push({ label: 'Review date', from: previous?.review?.on ?? null, to: next?.review?.on ?? null })
  return rows
}

/** A compact snapshot from live plan data, so History can compare the visible plan with older versions. */
export function snapshotOfPlan(s) {
  if (!s) return null
  const steps = (s.parts ?? []).flatMap((p) => p.steps ?? [])
  const unique = [...new Map(steps.map((x) => [x.id, x])).values()]
  const yours = unique.filter((x) => x.who === 'you')
  const hax = unique.filter((x) => x.who !== 'you' && !x.yes)
  const yes = unique.filter((x) => x.yes)
  const all = [...new Map([...yours, ...hax, ...yes].map((x) => [x.id, x])).values()]
  const mine = s.status === 'agreed' ? yours.find((x) => x.once && x.mark && !x.done?.count) ?? null : null
  const next = mine ?? all.find((x) => !x.done?.count) ?? null
  return {
    title: s.title, goal: s.goal, status: s.status, version: s.version,
    next: next?.label ?? null,
    steps: all.slice(0, 20).map((x) => ({ id: x.id, label: x.label, who: x.who, yes: Boolean(x.yes), done: Boolean(x.done?.count) })),
    review: { on: s.review?.on ?? null, due: Boolean(s.review?.due) },
    look: { open: Boolean(s.look?.open), verdict: s.look?.verdict ?? null },
    proposed: s.proposed ? { version: s.proposed.version, title: s.proposed.title, ready: Boolean(s.proposed.ready) } : null,
    lines: s.lines ?? null,
  }
}

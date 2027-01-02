// Plan 059 slice 3: HaxJobs' own artifact records, versions and trigger gate. A persistent artifact is one real
// HaxJobs object shown on the conversation shelf; its domain store stays the truth for actions and data. This module
// keeps the record, the append-only versions, the gate rules and the per-person store. The route and Hax's tool live
// in haxjobs/hj-artifacts.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { withLock } from './lock.mjs'
import { planView } from './planview.mjs'

export const SCHEMA = 'haxjobs.artifact/1'
export const STORE_SCHEMA = 'haxjobs.artifacts/1'
export const STORE_DIR = 'artifacts'
export const STORE_FILE = 'artifacts.json'
export const TRIGGERS = Object.freeze(['asked', 'decision', 'result', 'offer'])
export const ACTIONS = Object.freeze(['present', 'withdraw'])
export const RECORD_STATES = Object.freeze(['active', 'cancelled', 'withdrawn', 'resolved'])

// The kinds and their contract. A kind without a resolver in this build is refused by the gate and never rendered:
// no fake card, no placeholder. Plan is the first vertical; later slices add their resolver and renderer.
export const KINDS = Object.freeze({
  plan: { mode: 'persistent', owner: 'app', blocking: 'plan', cancellable: false, restorable: false, triggers: ['asked', 'decision', 'result', 'offer'], refType: 'plan', needsId: true, label: 'Plan' },
  question: { mode: 'turn', owner: 'app', blocking: 'turn', cancellable: true, restorable: false, triggers: ['asked', 'decision'], refType: 'question', needsId: false, label: 'Question' },
  approval: { mode: 'persistent', owner: 'host', blocking: 'action', cancellable: false, restorable: false, triggers: ['decision'], refType: 'approval', needsId: true, label: 'Approval' },
  draft: { mode: 'persistent', owner: 'app', blocking: 'none', cancellable: true, restorable: true, triggers: ['asked', 'result', 'offer'], refType: 'draft', needsId: true, label: 'Draft email' },
  job: { mode: 'turn', owner: 'app', blocking: 'none', cancellable: true, restorable: false, triggers: ['asked', 'result', 'offer'], refType: 'job', needsId: true, label: 'Job' },
  live: { mode: 'persistent', owner: 'app', blocking: 'none', cancellable: false, restorable: false, triggers: ['asked', 'decision'], refType: 'run', needsId: true, label: 'Live work' },
  watch: { mode: 'persistent', owner: 'app', blocking: 'none', cancellable: false, restorable: false, triggers: ['asked', 'decision'], refType: 'watch', needsId: true, label: 'Watch' },
  team: { mode: 'turn', owner: 'app', blocking: 'none', cancellable: true, restorable: false, triggers: ['asked', 'result'], refType: 'team', needsId: true, label: 'Team' },
  receipt: { mode: 'turn', owner: 'app', blocking: 'none', cancellable: true, restorable: false, triggers: ['asked', 'result'], refType: 'receipt', needsId: true, label: 'Receipt' },
  reference: { mode: 'turn', owner: 'app', blocking: 'none', cancellable: true, restorable: false, triggers: ['asked', 'result'], refType: 'reference', needsId: true, label: 'Reference' },
  start: { mode: 'turn', owner: 'app', blocking: 'none', cancellable: true, restorable: false, triggers: ['asked'], refType: 'app', needsId: false, label: 'Start' },
})

const has = (value, key) => Object.hasOwn(value, key)
const clone = (value) => JSON.parse(JSON.stringify(value ?? null))
const plain = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value)
const atIso = (value) => (value instanceof Date ? value : new Date(value)).toISOString()
const cleanId = (value) => {
  if (typeof value !== 'string') return ''
  const id = value.trim()
  if (!id || id.length > 200 || /[\u0000-\u001f\u007f]/.test(id)) return ''
  return id
}
const cleanText = (value, max = 240) => {
  if (typeof value !== 'string') return ''
  return value.replace(/\s+/g, ' ').trim().slice(0, max)
}

/** The stable id of one real object's artifact. The same kind and real id always give the same artifact id. */
export function artifactId(kind, ref) {
  const type = plain(ref) ? cleanId(ref.type ?? kind) : kind
  const id = plain(ref) ? cleanId(ref.id) : cleanId(ref)
  if (!kind || !id) throw new Error('an artifact needs a kind and a real id')
  return `${kind}:${type && type !== kind ? `${type}:` : ''}${id}`
}

/** The canonical reference stored on a record. */
export function artifactRef(kind, id) {
  const meta = KINDS[kind]
  if (!meta) throw new Error(`there is no artifact kind "${kind}"`)
  return { type: meta.refType ?? kind, id: cleanId(id) }
}

/** Where this person's artifact store lives. Always inside their own folder. */
export function artifactDir(root) {
  const folder = typeof root === 'string' ? root.trim() : ''
  if (!folder || folder.length > 4096 || /[\u0000-\u001f\u007f]/.test(folder)) throw new Error('hj-artifacts: the person folder is not set')
  return join(folder, STORE_DIR)
}
export function artifactStorePath(root) { return join(artifactDir(root), STORE_FILE) }
export function emptyArtifactStore() { return { schema: STORE_SCHEMA, records: [], traces: [] } }

/** Read one person's store. A missing store is empty; a corrupt one is refused rather than reset. */
export function readArtifactStore(root) {
  const file = artifactStorePath(root)
  if (!existsSync(file)) return emptyArtifactStore()
  let data
  try { data = JSON.parse(readFileSync(file, 'utf8')) } catch { throw new Error('the artifact store is not valid JSON') }
  if (!plain(data) || data.schema !== STORE_SCHEMA || !Array.isArray(data.records)) throw new Error('the artifact store is not valid')
  return {
    schema: STORE_SCHEMA,
    records: data.records.filter(plain),
    traces: Array.isArray(data.traces) ? data.traces.filter(plain) : [],
  }
}

function writeStoreFile(file, store) {
  const temp = `${file}.${process.pid}.tmp`
  try {
    writeFileSync(temp, JSON.stringify({ schema: STORE_SCHEMA, records: store.records ?? [], traces: store.traces ?? [] }, null, 2) + '\n')
    renameSync(temp, file)
  } catch (error) {
    try { rmSync(temp, { force: true }) } catch { /* already gone */ }
    throw error
  }
}

/** One read-modify-write of the person's store under its lock. */
function updateStore(root, change) {
  const file = artifactStorePath(root)
  mkdirSync(dirname(file), { recursive: true })
  return withLock(file, () => {
    const store = readArtifactStore(root)
    const out = change(store)
    if (out?.changed !== false) writeStoreFile(file, store)
    return out
  })
}

const refusal = (code, reason) => ({ ok: false, refused: true, code, reason, message: `No card was shown: ${reason}` })
const labelOf = (kind) => KINDS[kind]?.label ?? kind

/** Clean and check the shape of Hax's artifact request. Intent is Hax's; the gate checks what it can. */
export function parseArtifactRequest(input = {}) {
  if (!plain(input)) return refusal('shape', 'Give the artifact request as an object with a kind and a real id.')
  const action = input.action === undefined || input.action === null || input.action === '' ? 'present' : String(input.action).trim()
  if (!ACTIONS.includes(action)) return refusal('shape', 'The action must be present or withdraw.')
  if (input.send === true || input.approve === true || input.grant === true || input.approved === true || input.author === true) {
    return refusal('host-only', 'Approvals, sends and permissions are host-owned. Hax never authors, approves or sends one with an artifact.')
  }
  const kind = cleanText(input.kind, 40).toLowerCase()
  if (!kind) return refusal('shape', 'Say what kind of artifact this is.')
  if (!has(KINDS, kind)) {
    if (['send', 'message', 'email', 'application', 'grant'].includes(kind)) return refusal('host-only', 'Hax never sends or approves with an artifact. Sending and approvals stay host-owned.')
    return refusal('kind', `There is no artifact kind "${kind}".`)
  }
  const meta = KINDS[kind]
  const id = cleanId(input.id ?? input.artifact_id ?? input.ref)
  if (meta.needsId && !id) return refusal('shape', `Give the real ${labelOf(kind).toLowerCase()} id.`)
  if (action === 'withdraw') return { ok: true, action, kind, id, reason: null, title: '' }
  const reason = cleanText(input.reason ?? input.trigger, 20).toLowerCase()
  if (!reason) return refusal('reason', 'Say why it should be shown: asked, decision, result or offer.')
  if (!TRIGGERS.includes(reason)) return refusal('reason', 'The reason must be asked, decision, result or offer.')
  if (!meta.triggers.includes(reason)) return refusal('reason', `A ${labelOf(kind).toLowerCase()} is not shown for "${reason}".`)
  return { ok: true, action, kind, id, reason, title: cleanText(input.title, 200) }
}

const uniqueSteps = (steps) => [...new Map(steps.map((x) => [x.id, x])).values()]
const stepGroupsOf = (s) => {
  const steps = s.parts.flatMap((p) => p.steps)
  const you = steps.filter((x) => x.who === 'you')
  const hax = steps.filter((x) => x.who !== 'you' && !x.yes)
  const yes = steps.filter((x) => x.yes)
  return { you, hax, yes, all: uniqueSteps([...you, ...hax, ...yes]) }
}
const nextStepOf = (s) => {
  const groups = stepGroupsOf(s)
  const mine = s.status === 'agreed' ? groups.you.find((x) => x.once && x.mark && !x.done?.count) ?? null : null
  return mine ?? groups.all.find((x) => !x.done?.count) ?? null
}

/** The plan's compact snapshot, for History and for noticing a real change. It never carries credentials or mail. */
export function planSnapshot(s) {
  const groups = stepGroupsOf(s)
  return {
    title: s.title,
    goal: s.goal,
    status: s.status,
    version: s.version,
    next: nextStepOf(s)?.label ?? null,
    steps: groups.all.slice(0, 20).map((x) => ({ id: x.id, label: x.label, who: x.who, yes: Boolean(x.yes), done: Boolean(x.done?.count) })),
    review: { on: s.review?.on ?? null, due: Boolean(s.review?.due) },
    look: { open: Boolean(s.look?.open), verdict: s.look?.verdict ?? null },
    proposed: s.proposed ? { version: s.proposed.version, title: s.proposed.title, ready: Boolean(s.proposed.ready) } : null,
    lines: s.lines ?? null,
  }
}

const planFingerprint = (s) => createHash('sha1').update(JSON.stringify({
  title: s.title, goal: s.goal, status: s.status, version: s.version, lines: s.lines ?? null,
  look: Boolean(s.look?.open), review: Boolean(s.review?.due),
  proposed: s.proposed ? { version: s.proposed.version, ready: Boolean(s.proposed.ready) } : null,
})).digest('hex')

/** Resolve a real HaxJobs object for one artifact kind. Only built kinds resolve; the rest refuse with a short reason. */
export function resolveArtifact(root, kind, id, { now = new Date() } = {}) {
  if (!has(KINDS, kind)) return { ok: false, code: 'kind', reason: `There is no artifact kind "${kind}".` }
  if (kind === 'approval') return { ok: false, code: 'host-only', reason: 'Approvals are host-owned and appear only from a real pending host approval. Hax never authors, approves or fakes one.' }
  if (kind === 'send') return { ok: false, code: 'host-only', reason: 'Hax never sends with an artifact.' }
  if (kind !== 'plan') return { ok: false, code: 'not-ready', reason: `The ${labelOf(kind).toLowerCase()} artifact is not ready in this app yet.` }
  return resolvePlan(root, id, { now })
}

function resolvePlan(root, id, { now = new Date() } = {}) {
  if (!cleanId(id)) return { ok: false, code: 'missing', reason: 'There is no plan with that id.' }
  let view
  try { view = planView(root, { now }) } catch { return { ok: false, code: 'unreadable', reason: 'The plan could not be read just now.' } }
  const s = (view.strategies ?? []).find((x) => x.id === id)
  if (!s) return { ok: false, code: 'missing', reason: 'There is no plan with that id.' }
  if (!['agreed', 'draft', 'paused'].includes(s.status)) return { ok: false, code: 'ended', reason: 'That plan has ended, so it is not shown on the shelf. The plan page still has it.' }
  const decisionDue = Boolean(s.look?.open || s.proposed?.ready)
  return {
    ok: true,
    kind: 'plan',
    ref: artifactRef('plan', s.id),
    id: s.id,
    title: s.title,
    state: s.status,
    live: true,
    offer: s.status === 'draft',
    decisionDue,
    hasOutcome: true,
    links: [{ label: 'Open plan', kind: 'plan', id: s.id }],
    snapshot: planSnapshot(s),
    fingerprint: planFingerprint(s),
    version: s.version,
  }
}

/** The objective checks HaxJobs can make. Returns the outcome or a short refusal. No card is rendered on a refusal. */
export function gateArtifact({ request, existing = null, domain = null, now = new Date() } = {}) {
  if (!domain || domain.ok !== true) return refusal(domain?.code ?? 'missing', domain?.reason ?? 'There is no real object to show.')
  if (domain.live === false) return refusal('ended', domain.reason ?? 'That object is no longer live, so it cannot be shown on the shelf.')
  if (domain.hasOutcome === false) return refusal('no-outcome', 'That artifact would give the person nothing to act on, answer or open.')
  if (request.kind === 'approval') {
    if (domain.hostApproval !== true || domain.state !== 'pending') return refusal('host-only', 'Approvals are host-owned and appear only from a real pending host approval. Hax never authors, approves or fakes one.')
  }
  if (request.reason === 'decision') {
    if (request.kind === 'plan' && !domain.decisionDue) return refusal('not-due', 'No plan review or change is waiting for a decision.')
    if (request.kind === 'live' && domain.attention !== true) return refusal('not-due', 'No live work needs attention, so there is nothing to show on demand.')
  }
  if (request.reason === 'offer' && request.kind === 'plan' && !domain.offer) {
    return refusal('not-offer', 'Only a draft plan waiting for the person\'s yes is shown as an offer.')
  }
  if (request.kind === 'start' && domain.empty !== true) return refusal('not-empty', 'A start card appears only while the conversation is empty.')
  if (existing) {
    if (existing.active) {
      if (existing.fingerprint && domain.fingerprint && existing.fingerprint === domain.fingerprint) {
        return refusal('duplicate', 'It is already on the shelf and has not changed. Point to it or open its page instead.')
      }
      return { ok: true, outcome: 'update' }
    }
    if (existing.state === 'cancelled' || existing.state === 'withdrawn') {
      const last = [...(existing.audit ?? [])].reverse().find((a) => a.action === 'cancelled' || a.action === 'withdrawn')
      if (last?.by === 'person') return refusal('cancelled', 'The person dismissed it. Show it again only if they ask for it.')
      if (!existing.restorable && existing.kind !== 'plan') return refusal('inactive', 'That artifact was withdrawn and cannot be restored.')
      return { ok: true, outcome: 'update' }
    }
    return { ok: true, outcome: 'update' }
  }
  return { ok: true, outcome: 'create' }
}

const traceLine = (record, action, by) => {
  const label = labelOf(record.kind).toLowerCase()
  if (action === 'cancelled') return by === 'person' ? `You put aside the ${label}.` : `The ${label} was put aside.`
  if (action === 'withdrawn') return by === 'hax' ? `Hax withdrew the ${label}.` : `The ${label} was withdrawn.`
  if (action === 'restored') return `The ${label} is back on the shelf.`
  return `${label[0].toUpperCase()}${label.slice(1)} changed.`
}
const addTrace = (store, record, action, by, at) => {
  const trace = { id: `trace-${store.traces.length + 1}`, at, artifact_id: record.id, kind: record.kind, action, by, text: traceLine(record, action, by) }
  store.traces = [...(store.traces ?? []), trace].slice(-50)
  return trace
}
const auditEntry = (action, by, at, summary, version, extra = {}) => ({ at, by, action, summary, version, ...extra })

function resolveRealId(kind, id) {
  const meta = KINDS[kind]
  let value = cleanId(id)
  if (!value) return ''
  if (value.startsWith(`${kind}:`)) value = value.slice(kind.length + 1)
  if (meta?.refType && meta.refType !== kind && value.startsWith(`${meta.refType}:`)) value = value.slice(meta.refType.length + 1)
  return value
}

function findExisting(store, kind, ref) {
  return store.records.find((r) => r.kind === kind && r.ref?.type === ref.type && r.ref?.id === ref.id)
    ?? store.records.find((r) => r.id === `${kind}:${ref.id}` || r.id === artifactId(kind, ref))
    ?? null
}

/** Present one real object on the shelf, or update the same artifact by id. */
export function presentArtifact(root, input, { now = new Date(), by = 'hax', domain: givenDomain = null } = {}) {
  const parsed = parseArtifactRequest(input)
  if (!parsed.ok) return parsed
  if (parsed.action === 'withdraw') return withdrawArtifact(root, parsed, { now, by })
  const meta = KINDS[parsed.kind]
  const realId = resolveRealId(parsed.kind, parsed.id)
  const at = atIso(now)
  return updateStore(root, (store) => {
    const domain = givenDomain ?? resolveArtifact(root, parsed.kind, realId, { now })
    const ref = domain?.ok && domain.ref ? domain.ref : artifactRef(parsed.kind, realId)
    const existing = findExisting(store, parsed.kind, ref)
    const gate = gateArtifact({ request: { ...parsed, id: realId }, existing, domain, now })
    if (!gate.ok) return { ...gate, changed: false }
    const id = existing?.id ?? artifactId(parsed.kind, ref)
    const version = (existing?.version ?? 0) + 1
    const createdAt = existing?.created_at ?? at
    const title = cleanText(domain.title ?? existing?.title ?? parsed.title ?? meta.label, 200) || meta.label
    const summary = existing ? `${labelOf(parsed.kind)} updated` : `${labelOf(parsed.kind)} shown`
    const snapshot = clone(domain.snapshot ?? {})
    const versionEntry = {
      version, at, by, trigger: parsed.reason, summary, snapshot,
      fingerprint: domain.fingerprint ?? null,
    }
    const record = {
      schema: SCHEMA,
      id,
      kind: parsed.kind,
      mode: domain.mode ?? meta.mode,
      owner: domain.owner ?? meta.owner,
      ref,
      state: 'active',
      version,
      active: true,
      blocking: domain.blocking ?? meta.blocking,
      cancellable: domain.cancellable ?? meta.cancellable,
      restorable: domain.restorable ?? meta.restorable,
      trigger: parsed.reason,
      title,
      links: clone(domain.links ?? []),
      fingerprint: domain.fingerprint ?? null,
      snapshot,
      created_at: createdAt,
      updated_at: at,
      versions: existing ? [...existing.versions, versionEntry] : [versionEntry],
      audit: existing
        ? [...(existing.audit ?? []), auditEntry('updated', by, at, summary, version, { trigger: parsed.reason })]
        : [auditEntry('created', by, at, summary, version, { trigger: parsed.reason })],
    }
    const atIndex = store.records.findIndex((r) => r.id === id)
    if (atIndex >= 0) store.records[atIndex] = record
    else store.records = [...store.records, record]
    return {
      ok: true,
      outcome: gate.outcome,
      updated: gate.outcome === 'update',
      id,
      kind: parsed.kind,
      version,
      active: true,
      title,
      links: record.links,
      summary,
      message: gate.outcome === 'update'
        ? `Updated the ${labelOf(parsed.kind).toLowerCase()} on the shelf (version ${version}).`
        : `The ${labelOf(parsed.kind).toLowerCase()} is now on the shelf (version ${version}).`,
    }
  })
}

/** Hax may withdraw its own non-binding artifact. A plan, approval or host decision is not Hax's to withdraw. */
export function withdrawArtifact(root, input, { now = new Date(), by = 'hax' } = {}) {
  const req = typeof input === 'string' ? { action: 'withdraw', kind: '', id: input } : (input ?? {})
  const kind = cleanText(req.kind, 40).toLowerCase()
  const rawId = cleanId(req.id ?? req.artifact_id ?? req.ref)
  if (!rawId) return refusal('shape', 'Say which artifact to withdraw.')
  if (kind && !has(KINDS, kind)) return refusal('kind', `There is no artifact kind "${kind}".`)
  const at = atIso(now)
  return updateStore(root, (store) => {
    const record = store.records.find((r) => r.id === rawId)
      ?? (kind ? store.records.find((r) => r.kind === kind && (r.ref?.id === resolveRealId(kind, rawId) || r.id === `${kind}:${resolveRealId(kind, rawId)}`)) : null)
      ?? null
    if (!record) return { ...refusal('missing', 'There is no artifact with that id.'), changed: false }
    if (kind && record.kind !== kind) return { ...refusal('shape', 'That id belongs to another kind of artifact.'), changed: false }
    if (!record.active) return { ...refusal('inactive', 'That artifact is not on the shelf.'), changed: false }
    if (record.owner !== 'app' || !record.cancellable) {
      const why = record.kind === 'approval'
        ? 'Approvals are host-owned and cannot be withdrawn. Only the person\'s real decision or expiry resolves one.'
        : record.kind === 'plan'
          ? 'The plan is not Hax\'s to withdraw. It stays until the person decides or changes it.'
          : `The ${labelOf(record.kind).toLowerCase()} cannot be withdrawn. Use its own controls.`
      return { ...refusal('not-cancellable', why), changed: false }
    }
    record.state = 'withdrawn'
    record.active = false
    record.updated_at = at
    record.audit = [...(record.audit ?? []), auditEntry('withdrawn', by, at, `${labelOf(record.kind)} withdrawn`, record.version)]
    const trace = addTrace(store, record, 'withdrawn', by, at)
    return { ok: true, id: record.id, kind: record.kind, state: 'withdrawn', active: false, trace, title: record.title }
  })
}

/** The person puts aside a non-binding artifact. Approvals, plans and host decisions are refused. */
export function cancelArtifact(root, id, { now = new Date(), by = 'person' } = {}) {
  const rawId = cleanId(id)
  if (!rawId) return refusal('shape', 'Say which artifact to cancel.')
  const at = atIso(now)
  return updateStore(root, (store) => {
    const record = store.records.find((r) => r.id === rawId)
    if (!record) return { ...refusal('missing', 'There is no artifact with that id.'), changed: false }
    if (!record.active) return { ...refusal('inactive', 'That artifact is not on the shelf.'), changed: false }
    if (!record.cancellable || record.owner !== 'app') {
      const why = record.kind === 'approval'
        ? 'Approvals are host-owned and cannot be cancelled. Only a real approval, decline or expiry resolves one.'
        : record.kind === 'plan'
          ? 'The plan cannot be cancelled. Use its own decisions: agree, pause or stop it, or keep it.'
          : `The ${labelOf(record.kind).toLowerCase()} is not yours to cancel.`
      return { ...refusal('not-cancellable', why), changed: false }
    }
    record.state = 'cancelled'
    record.active = false
    record.updated_at = at
    record.audit = [...(record.audit ?? []), auditEntry('cancelled', by, at, `${labelOf(record.kind)} put aside`, record.version)]
    const trace = addTrace(store, record, 'cancelled', by, at)
    return { ok: true, id: record.id, kind: record.kind, state: 'cancelled', active: false, trace, title: record.title }
  })
}

/** Restore a cancelled or withdrawn non-binding artifact. Restoring appends a new version; nothing is rewritten. */
export function restoreArtifact(root, id, { now = new Date(), by = 'person', domain: fresh = null } = {}) {
  const rawId = cleanId(id)
  if (!rawId) return refusal('shape', 'Say which artifact to restore.')
  const at = atIso(now)
  return updateStore(root, (store) => {
    const record = store.records.find((r) => r.id === rawId)
    if (!record) return { ...refusal('missing', 'There is no artifact with that id.'), changed: false }
    if (record.active) return { ...refusal('active', 'That artifact is already on the shelf.'), changed: false }
    if (!record.cancellable || !record.restorable) return { ...refusal('not-restorable', `The ${labelOf(record.kind).toLowerCase()} cannot be restored from history.`), changed: false }
    const version = record.version + 1
    const source = fresh?.ok ? fresh : null
    const snapshot = clone(source?.snapshot ?? record.snapshot ?? {})
    const title = cleanText(source?.title ?? record.title ?? labelOf(record.kind), 200) || labelOf(record.kind)
    const summary = `${labelOf(record.kind)} restored`
    record.state = 'active'
    record.active = true
    record.version = version
    record.updated_at = at
    record.title = title
    if (source?.fingerprint) record.fingerprint = source.fingerprint
    if (source?.links) record.links = clone(source.links)
    record.snapshot = snapshot
    record.versions = [...record.versions, { version, at, by, trigger: record.trigger ?? null, summary, snapshot, fingerprint: record.fingerprint ?? null }]
    record.audit = [...(record.audit ?? []), auditEntry('restored', by, at, summary, version)]
    const trace = addTrace(store, record, 'restored', by, at)
    return { ok: true, id: record.id, kind: record.kind, state: 'active', active: true, version, trace, title }
  })
}

/** What the window reads: records with the effective shelf state, plus the recent cancellation traces. Never writes. */
export function artifactState(root, { now = new Date() } = {}) {
  let store
  try { store = readArtifactStore(root) } catch (error) { return { ok: false, error: String(error?.message ?? error) } }
  const artifacts = store.records.map((record) => {
    let active = record.active === true
    if (active && record.kind === 'plan') {
      const state = resolvePlan(root, record.ref?.id, { now })
      if (!state.ok || state.live === false) active = false
    }
    return { ...record, active, versions: Array.isArray(record.versions) ? record.versions : [], audit: Array.isArray(record.audit) ? record.audit : [] }
  }).sort((a, b) => Number(b.active) - Number(a.active) || String(b.updated_at ?? '').localeCompare(String(a.updated_at ?? '')))
  return { ok: true, artifacts, traces: store.traces }
}

export default {
  SCHEMA, STORE_SCHEMA, TRIGGERS, ACTIONS, KINDS,
  artifactId, artifactRef, artifactDir, artifactStorePath, emptyArtifactStore, readArtifactStore,
  parseArtifactRequest, resolveArtifact, gateArtifact, presentArtifact, withdrawArtifact,
  cancelArtifact, restoreArtifact, artifactState, planSnapshot,
}

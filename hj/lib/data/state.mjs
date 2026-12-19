// Plan 035: the canonical campaign state, rebuilt deterministically from the campaign files. Evidence stays in the
// files (timeline, model objects, answer bank, person rules, applications, contacts/ways, mail, events/agencies); this
// module is the single typed projection of that evidence that reads and audits compare against.
import { existsSync, readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { loadPerson } from '../person.mjs'
import { paths } from '../root.mjs'
import { check as checkTimeline, readTimeline, effective } from '../timeline.mjs'
import { readRoleUniverse } from '../jobs.mjs'
import { showContacts } from '../contact.mjs'
import { readWayIns } from '../wayin.mjs'
import { loadAgencies } from '../agency.mjs'
import { readEvents } from '../events.mjs'
import { listHolds } from '../hold.mjs'
import { mailSummary } from '../mail/places.mjs'
import { modelStatus, modelCheck } from '../modelmanage.mjs'
import { modelAudit } from '../modelaudit.mjs'
import { withLock } from '../lock.mjs'
import { STATE_SCHEMA, countsFromRoles, stateDigest, stateChecksum, validateState, APP_ID } from './schema.mjs'
import { withDataLease } from './lease.mjs'

export const STATE_FILE = 'state/campaign-state.json'
export const stateFile = (root) => join(root, STATE_FILE)
export const noMs = (d) => new Date(d instanceof Date ? d : new Date(d)).toISOString().replace(/\.\d{3}Z$/, 'Z')

const toPosix = (p) => p.split(sep).join('/')
const walk = (dir, base = dir) => {
  const out = []
  if (!existsSync(dir)) return out
  for (const ent of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (ent.name === '.git' || ent.name === 'node_modules') continue
    const abs = join(dir, ent.name)
    if (ent.isDirectory()) out.push(...walk(abs, base))
    else if (ent.isFile()) out.push(toPosix(relative(base, abs)))
  }
  return out
}
const inLondon = (at) => {
  try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' }).format(at) } catch { return at.toISOString().slice(0, 10) }
}
const shaFile = async (file) => {
  const { createHash } = await import('node:crypto')
  return createHash('sha256').update(readFileSync(file)).digest('hex')
}

/** The expensive model audit is optional for quick callers; include it by default so the state records its findings. */
export async function buildCanonicalState(root, { at = new Date(), modelAudit: withModelAudit = true } = {}) {
  const atDate = at instanceof Date ? at : new Date(at)
  const atIso = noMs(atDate)
  const p = paths(root)
  const manifest = loadPerson(root)
  const tcheck = checkTimeline(p.timeline, p.campaign.id, { aliases: p.campaign.aliases ?? [] })
  if (tcheck.errors.length) {
    const first = tcheck.errors.slice(0, 5).map((e) => `line ${e.line}: ${e.error}`).join('; ')
    throw new Error(`data: timeline has ${tcheck.errors.length} problem(s) (${first}${tcheck.errors.length > 5 ? '; …' : ''}); run hj timeline check`)
  }
  const events = readTimeline(p.timeline).events
  const eff = effective(events)
  const roleUniverse = readRoleUniverse(root, { now: atDate })
  const roles = [...roleUniverse.rows].sort((a, b) => a.app_id.localeCompare(b.app_id)).map((r) => ({
    app_id: r.app_id, company: r.company ?? null, role: r.role ?? null, url: r.url ?? null, source: r.source, tab: r.tab, state: r.state,
    stage: r.stage ?? null, verdict: r.verdict ?? null, score: r.score ?? null, profile: r.path ?? null, track: null,
    first_seen_at: r.first_seen_at ?? null, due: r.due ?? null, overdue: Boolean(r.overdue), to_send: Boolean(r.to_send), ended: r.ended ?? null,
  }))
  const counts = countsFromRoles(roles)
  if (roles.filter((r) => r.source === 'watch').length !== roleUniverse.inbox_roles) throw new Error(`data: ${roles.filter((r) => r.source === 'watch').length} watch roles in the state, but the Jobs universe has ${roleUniverse.inbox_roles}`)
  if (roles.filter((r) => r.source === 'timeline').length !== roleUniverse.timeline_roles) throw new Error(`data: ${roles.filter((r) => r.source === 'timeline').length} timeline roles in the state, but the Jobs universe has ${roleUniverse.timeline_roles}`)
  // Re-check that the universe and the canonical rows agree exactly on the counts.
  for (const k of Object.keys(counts)) if (roleUniverse.counts[k] !== counts[k]) throw new Error(`data: role count ${k} disagrees between jobs (${roleUniverse.counts[k]}) and canonical rows (${counts[k]})`)

  // Applications: one row per role or application directory, with the link made explicit.
  const dirFiles = new Map()
  let appDirs = []
  try { appDirs = readdirSync(p.applications, { withFileTypes: true }).filter((e) => e.isDirectory() && !e.name.startsWith('.')).map((e) => e.name) } catch { appDirs = [] }
  for (const id of appDirs) dirFiles.set(id, walk(join(p.applications, id)))
  const stagedIds = new Set(eff.filter((e) => e.event === 'application/staged').map((e) => e.app_id))
  const submittedIds = new Set(eff.filter((e) => e.event === 'application/submitted').map((e) => e.app_id))
  const scoredIds = new Set(eff.filter((e) => e.event === 'role/scored').map((e) => e.app_id))
  const roleById = new Map(roles.map((r) => [r.app_id, r]))
  const appIds = [...new Set([...roles.map((r) => r.app_id), ...appDirs])].filter((id) => APP_ID.test(id)).sort()
  const applications = appIds.map((id) => {
    const files = dirFiles.get(id) ?? []
    const has = (name) => files.includes(name)
    const papers = ['posting.md', 'fit.md', 'fit.json', 'SEND.md', 'answers.md', 'cover.md', 'cv.md', 'outreach.md', 'follow-up.md', 'email.md'].filter(has)
    return {
      app_id: id, dir_exists: dirFiles.has(id), role_exists: roleById.has(id), files: files.length, papers,
      scored: scoredIds.has(id), staged: stagedIds.has(id), submitted: submittedIds.has(id),
      assess: files.some((f) => f.startsWith('assess/')), send: files.some((f) => f.startsWith('send/')),
      state: roleById.get(id)?.state ?? null,
    }
  })

  // Network and follow-ups: one shaping over the raw reads, shared with the UI functions.
  const contacts = showContacts(root).contacts ?? []
  const wayins = readWayIns(root, { now: atDate, includeBinned: true })
  const agencies = loadAgencies(root)
  const eventsRead = readEvents(root)
  const holds = listHolds(root, { now: atDate })
  const today = inLondon(atDate)
  let networkCounts
  try {
    const { networkSummary } = await import('../../../harness/dsh/haxjobs/hj-shell/app/v3/networkView.js')
    networkCounts = networkSummary({ people: { contacts }, roles, agencies, events: eventsRead, wayins, holds, today }).counts
  } catch (err) {
    throw new Error(`data: could not build the Network summary: ${err.message}`)
  }
  const followups = {
    ways: wayins.ways.map((w) => ({
      app_id: w.app_id, company: w.company ?? null, role: w.role ?? null, state: w.state, due: w.due ?? null, overdue: Boolean(w.overdue),
      actor: w.next?.owner === true || w.next?.actor === 'owner' ? 'owner' : w.next?.actor === 'agent' ? 'agent' : null,
      first_contact: w.plan?.first_contact ?? null, people: (w.people || []).map((x) => x.id).filter(Boolean),
    })),
    counts: wayins.counts,
  }
  const mail = mailSummary(root)

  // Rules, bank and model through the manifest paths; the same readers the app uses.
  let rules = { standing: 0, right_to_work: 0, voice: 0, nameable: 0 }
  let bank = { revision: 0, entries: 0, model_revision: null }
  try {
    const { readRules, readBank } = await import('../../../harness/dsh/haxjobs/hj-data/v3read.mjs')
    const r = await readRules({ root })
    const s = Object.fromEntries((r.sections || []).map((x) => [x.id, x.count]))
    rules = { standing: s.standing ?? 0, right_to_work: s['right-to-work'] ?? 0, voice: s.voice ?? 0, nameable: s.nameable ?? 0 }
    const b = await readBank({ root })
    let rawBank = null
    try { rawBank = JSON.parse(readFileSync(p.bank, 'utf8').replace(/^\uFEFF/, '')) } catch { rawBank = null }
    bank = { revision: b.revision ?? 0, entries: b.total ?? 0, model_revision: rawBank?.model_revision ?? null }
  } catch (err) {
    throw new Error(`data: could not read rules/bank: ${err.message}`)
  }
  const mStatus = modelStatus(root)
  const mCheck = modelCheck(root)
  const mAudit = withModelAudit ? modelAudit(root, { now: atDate }) : null
  const model = {
    revision: mStatus.revision ?? 0, objects: mStatus.objects ?? 0, sources: mAudit?.summary?.sources ?? null,
    build_matches: Boolean(mStatus.built_matches), problems: mCheck.problems.length,
    audit: mAudit?.summary ? { conflicts: mAudit.summary.conflicts, gaps: mAudit.summary.gaps, unused: mAudit.summary.unused, historical: mAudit.summary.historical, form_only: mAudit.summary.form_only } : null,
  }

  const tabs = roleUniverse.tabs.map((t) => ({ id: t.id, label: t.label, count: t.count }))
  const pipeline = { decide: counts.new + counts.worth, ready: counts.ready, sent: counts.sent, back: counts.back }
  const network = {
    people: networkCounts.people, dueNow: networkCounts.dueNow, overdue: networkCounts.overdue, talking: networkCounts.talking,
    waiting: networkCounts.waiting, stale: networkCounts.stale, start: networkCounts.start, closed: networkCounts.closed, groups: networkCounts.groups,
  }
  const cvFiles = (() => { try { return walk(p.cvDir).filter((f) => f.endsWith('.md')) } catch { return [] } })()
  // Documents are still read from the file tree by the UI; record the raw counts without pretending to be the library.
  // The library view counts roles with papers differently, so the canonical documents projection is app dirs + papers.
  const docs = { cv: cvFiles.length, app_dirs: appDirs.length, roles_with_papers: applications.filter((a) => a.papers.length > 0).length, papers: applications.reduce((n, a) => n + a.papers.length, 0) }
  const projections = {
    brief: { roles: { ...counts }, mail: { to_decide: mail.to_decide, breakdown: { unsorted: mail.unsorted, ambiguous: mail.ambiguous, unmatched_replies: mail.unmatched_replies, suspicious: mail.suspicious } } },
    jobs: { tabs, total: counts.total },
    foryou: { pipeline, people: { total: network.people, overdue: network.overdue, dueNow: network.dueNow, talking: network.talking } },
    network,
    mail: { records: mail.records, noise: mail.noise, non_noise: mail.non_noise, tied: mail.tied, by_timeline: mail.by_timeline, logged: mail.logged, ambiguous: mail.ambiguous, unsorted: mail.unsorted, unmatched_replies: mail.unmatched_replies, suspicious: mail.suspicious, to_decide: mail.to_decide },
    rules, bank: { revision: bank.revision, total: bank.entries }, model: { revision: model.revision, objects: model.objects, build_matches: model.build_matches },
    documents: docs,
  }
  const state = {
    schema: STATE_SCHEMA, at: atIso, campaign: p.campaign.id, person: p.person.id,
    sources: {
      manifest: { schema: manifest.schema, campaign: p.campaign.id, aliases: p.campaign.aliases ?? [] },
      timeline: { lines: events.length, sha256: await shaFile(p.timeline) },
      model: { revision: model.revision, objects: model.objects },
      bank: { revision: bank.revision, entries: bank.entries },
      rules: { path: toPosix(relative(root, p.personRules)), standing: rules.standing, right_to_work: rules.right_to_work, voice: rules.voice, nameable: rules.nameable },
    },
    entities: {
      roles,
      applications,
      contacts: contacts.map((c) => ({ id: c.id, name: c.name ?? null, company: c.company ?? null, stage: c.stage ?? null, next_due: c.next?.due ?? null, apps: Array.isArray(c.apps) ? c.apps : [] })).sort((a, b) => a.id.localeCompare(b.id)),
      followups,
      network: { counts: network },
      mail,
      rules,
      bank,
      model,
    },
    projections,
  }
  state.digest = stateDigest(state)
  state.checksum = stateChecksum(state)
  const problems = validateState(state)
  if (problems.length) throw new Error(`data: canonical state failed validation:\n- ${problems.join('\n- ')}`)
  return state
}

export function readCanonicalState(root) {
  const file = stateFile(root)
  if (!existsSync(file)) return null
  try { return JSON.parse(readFileSync(file, 'utf8')) } catch { return null }
}

/** Rebuild the state and write it; with `check`, compare against the stored file at the stored `at` (no write). */
export async function rebuildCanonicalState(root, { check = false, at = null, modelAudit: withAudit = true, holder = null } = {}) {
  const stored = readCanonicalState(root)
  if (check) {
    if (!stored) throw new Error(`data rebuild --check: ${STATE_FILE} is missing; run hj data rebuild`)
    const useAt = at ? new Date(at) : new Date(stored.at)
    const state = await buildCanonicalState(root, { at: useAt, modelAudit: withAudit })
    const storedProblems = validateState(stored)
    const same = state.checksum === stored.checksum && storedProblems.length === 0
    const problems = [
      ...(state.checksum === stored.checksum ? [] : ['canonical state differs from the stored state; run hj data rebuild']),
      ...storedProblems.map((p) => `stored state: ${p}`),
    ]
    return { ok: same, check: true, stored_checksum: stored.checksum, built_checksum: state.checksum, digest: state.digest, stored_digest: stored.digest, at: noMs(useAt), problems }
  }
  return withDataLease(root, { holder: holder || process.env.HJ_WRITER || 'data-rebuild', model: 'hj', ttlMinutes: 10, reason: 'data rebuild', now: at ? new Date(at) : new Date() }, async () => {
    const useAt = at ? new Date(at) : new Date()
    const state = await buildCanonicalState(root, { at: useAt, modelAudit: withAudit })
    const file = stateFile(root)
    mkdirSync(join(root, 'state'), { recursive: true })
    const write = () => writeFileSync(file, JSON.stringify(state, null, 2) + '\n')
    withLock(file, write)
    return { ok: true, check: false, file: STATE_FILE, at: state.at, checksum: state.checksum, digest: state.digest, state }
  })
}


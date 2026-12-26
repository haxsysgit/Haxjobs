// Plan 035: the campaign data audit. It checks the manifest, timeline, model, rules, bank, cross-store links, the
// deterministic canonical state and the reads that depend on it, and returns structured findings. Errors make the audit
// fail; warnings are reviewed findings (legacy gaps, model content, normal scored-but-not-applied roles).
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join, relative } from 'node:path'
import { loadPerson } from '../person.mjs'
import { paths } from '../root.mjs'
import { check as checkTimeline, readTimeline, effective, JOB_EVENTS } from '../timeline.mjs'
import { brief } from '../state.mjs'
import { readJobs, readRoleUniverse } from '../jobs.mjs'
import { mailSummary, mailActivity } from '../mail/places.mjs'
import { modelCheck, modelStatus } from '../modelmanage.mjs'
import { modelAudit } from '../modelaudit.mjs'
import { readRules, readBank } from '../v3read.mjs'
import { networkSummary } from '../network-view.mjs'
import { zoneFor } from '../place.mjs'
import { showContacts } from '../contact.mjs'
import { readWayIns } from '../wayin.mjs'
import { readStrategies, validateStrategy, readPaths, readWayMigration } from '../strategies.mjs'
import { readJobs as readJobLedgers, readJob as readJobLedger, JOB_STATES, validateJobWriteScopes } from '../jobteam.mjs'
import { readTrackProposals, readModelTracks } from '../tracks.mjs'
import { loadAgencies } from '../agency.mjs'
import { readEvents } from '../events.mjs'
import { listHolds } from '../hold.mjs'
import { buildCanonicalState, readCanonicalState, stateFile, STATE_FILE } from './state.mjs'
import { AUDIT_SCHEMA, validateState } from './schema.mjs'
import { leaseShow, leaseExpired, LEASE_FILE } from './lease.mjs'

const ARCHIVE_MARKER = 'campaign/ARCHIVED.json'
const APP_ID = /^\d{4}-\d{2}-\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*$/
const toPosix = (p) => p.split('\\').join('/')
const inZone = (at, zone) => { try { return new Intl.DateTimeFormat('en-CA', { timeZone: zone || 'UTC', year: 'numeric', month: '2-digit', day: '2-digit' }).format(at) } catch { return at.toISOString().slice(0, 10) } }
const sample = (list, n = 8) => ({ count: list.length, sample: list.slice(0, n) })

/** Audit one canonical campaign root. Returns { ok, errors, warnings, checks, ... }. */
export async function auditCampaign(root, { at = new Date(), includeModelAudit = true } = {}) {
  const now = at instanceof Date ? at : new Date(at)
  const zone = zoneFor(root)
  const errors = [], warnings = [], checks = {}
  const add = (list, code, message, extra = null) => ({ code, message, ...(extra ? { detail: extra } : {}) })
  let p, manifest
  try { p = paths(root); manifest = loadPerson(root) } catch (err) {
    return { schema: AUDIT_SCHEMA, ok: false, at: now.toISOString().replace(/\.\d{3}Z$/, 'Z'), root, errors: [add(errors, 'manifest', err.message)], warnings: [], checks: {} }
  }
  checks.manifest = { ok: true, campaign: p.campaign.id, aliases: p.campaign.aliases ?? [], paths: { rules: toPosix(relative(root, p.personRules)), decisions: toPosix(relative(root, p.decisions)), bank: toPosix(relative(root, p.bank)), model: toPosix(relative(root, p.model)) } }

  // A root marked as an archived fork is never the canonical target of an audit.
  if (existsSync(join(root, ARCHIVE_MARKER))) {
    let info = null
    try { info = JSON.parse(readFileSync(join(root, ARCHIVE_MARKER), 'utf8')) } catch { info = null }
    errors.push(add(errors, 'archived-root', `this campaign is archived read-only; audit the canonical campaign${info?.canonical ? ` at ${info.canonical}` : ''}`))
  }

  // Timeline: full validation, corrections, duplicate exact lines, role classification.
  const tcheck = checkTimeline(p.timeline, p.campaign.id, { aliases: p.campaign.aliases ?? [] })
  const rawEvents = readTimeline(p.timeline)
  const events = rawEvents.events
  checks.timeline = { lines: tcheck.lines, legacy: tcheck.legacy, errors: tcheck.errors.length }
  for (const e of tcheck.errors.slice(0, 12)) errors.push(add(errors, 'timeline', `line ${e.line}: ${e.error}`, { line: e.line, app_id: e.app_id }))
  if (tcheck.errors.length > 12) errors.push(add(errors, 'timeline', `${tcheck.errors.length - 12} more timeline problems`))
  for (const b of rawEvents.bad) errors.push(add(errors, 'timeline', `line ${b.line}: ${b.error}`))
  const seenLines = new Map()
  for (const e of events) { const k = JSON.stringify(e); seenLines.set(k, (seenLines.get(k) ?? 0) + 1) }
  const dups = [...seenLines.entries()].filter(([, n]) => n > 1)
  if (dups.length) errors.push(add(errors, 'timeline-duplicate', `${dups.length} exact duplicate event line(s)`, sample(dups.map(([k]) => k), 3)))
  const eff = effective(events)
  const corrBad = events.filter((c) => c.event === 'timeline/corrected' && !events.some((e) => e.app_id === c.app_id && e.ts === c.corrects_ts && e.event === c.corrects_event))
  if (corrBad.length) errors.push(add(errors, 'timeline-correction', `${corrBad.length} correction(s) point at a line that is not there`, sample(corrBad.map((c) => `${c.app_id}@${c.corrects_ts}`), 6)))
  const nonRole = []
  let knownContactIds = new Set()
  try { knownContactIds = new Set((showContacts(root).contacts ?? []).map((c) => c.id)) } catch { /* no contacts yet */ }
  const groups = new Map()
  for (const e of eff) { if (!e?.app_id) continue; if (!groups.has(e.app_id)) groups.set(e.app_id, []); groups.get(e.app_id).push(e) }
  for (const [appId, evs] of groups) if (!knownContactIds.has(appId) && !evs.some((e) => e.contact_id !== undefined) && !evs.some((e) => JOB_EVENTS.has(e.event))) nonRole.push(appId)
  checks.timeline.roleRows = [...groups.entries()].filter(([appId, evs]) => !knownContactIds.has(appId) && !evs.every((e) => e.contact_id !== undefined) && evs.some((e) => JOB_EVENTS.has(e.event))).length
  checks.timeline.nonRoleRows = nonRole.length

  // Model: build, deterministic check, management problems and content audit.
  let mStatus = null, mCheck = null, mAudit = null
  try { mStatus = modelStatus(root); mCheck = modelCheck(root); mAudit = includeModelAudit ? modelAudit(root, { now }) : null } catch (err) { errors.push(add(errors, 'model', `could not read the model: ${err.message}`)) }
  checks.model = { revision: mStatus?.revision ?? null, objects: mStatus?.objects ?? null, build_matches: Boolean(mStatus?.built_matches), problems: mCheck?.problems?.length ?? null, warnings: mCheck?.warnings?.length ?? null, audit: mAudit?.summary ?? null }
  if (mStatus && !mStatus.built_matches) errors.push(add(errors, 'model-build', 'the built model differs from the objects; run hj model build'))
  if (mCheck?.problems?.length) errors.push(add(errors, 'model-check', `model check reports ${mCheck.problems.length} problem(s)`, sample(mCheck.problems, 6)))
  if (mAudit?.summary) {
    if (mAudit.summary.conflicts) warnings.push(add(warnings, 'model-conflicts', `${mAudit.summary.conflicts} source-conflict group(s) in the model audit`, { code: 'hj model audit' }))
    if (mAudit.summary.gaps) warnings.push(add(warnings, 'model-gaps', `${mAudit.summary.gaps} open gap(s) in the model`))
    if (mAudit.summary.unused) warnings.push(add(warnings, 'model-unused', `${mAudit.summary.unused} unused model object(s)`))
  }
  // Model links: each declared path resolves to an object in the built model.
  try {
    const linkFile = join(root, 'campaign', 'model-links.json')
    if (existsSync(linkFile)) {
      const links = JSON.parse(readFileSync(linkFile, 'utf8')).links ?? []
      const built = existsSync(p.model) ? JSON.parse(readFileSync(p.model, 'utf8')) : { objects: {} }
      const dig = (node, parts) => { let x = node; for (const part of parts) { if (x === null || typeof x !== 'object' || !(part in x)) return { ok: false }; x = x[part] } return { ok: true } }
      const resolves = (path) => {
        const [id, ...rest] = String(path).split('.')
        const obj = built.objects?.[id]
        if (!obj) return false
        if (!rest.length) return true
        return dig(obj.values, rest).ok || dig(obj.meta, rest).ok || dig(obj.history, rest).ok
      }
      const missing = []
      for (const l of links) for (const path of l.paths ?? []) if (!resolves(path)) missing.push(path)
      checks.modelLinks = { links: links.length, missing: missing.length }
      if (missing.length) errors.push(add(errors, 'model-links', `${missing.length} model link path(s) do not resolve`, sample(missing, 6)))
    }
  } catch (err) { errors.push(add(errors, 'model-links', `model-links.json is unreadable: ${err.message}`)) }

  // Rules and bank wiring: read through the manifest exactly as the app does.
  let rulesRead = null, bankRead = null
  try { rulesRead = await readRules({ root }); bankRead = await readBank({ root }) } catch (err) { errors.push(add(errors, 'rules-bank', `could not read rules/bank: ${err.message}`)) }
  const ruleCounts = rulesRead ? Object.fromEntries((rulesRead.sections ?? []).map((s) => [s.id, s.count])) : {}
  checks.rules = { path: toPosix(relative(root, p.personRules)), sections: ruleCounts, total: Object.values(ruleCounts).reduce((n, v) => n + v, 0) }
  if (rulesRead && checks.rules.total === 0) {
    // A rich `campaign/person-rules.md` existing while the manifest points at an empty stub is a wiring error.
    let fallback = null
    try {
      if (p.personRules !== join(root, 'campaign', 'person-rules.md') && existsSync(join(root, 'campaign', 'person-rules.md'))) {
        const { readFile: fsReadFile } = await import('node:fs/promises')
        const rich = await readRules({ root, readFile: async (file) => fsReadFile(file === p.personRules ? join(root, 'campaign', 'person-rules.md') : file, 'utf8') })
        fallback = Object.values(Object.fromEntries((rich.sections ?? []).map((s) => [s.id, s.count]))).reduce((n, v) => n + v, 0)
      }
    } catch { fallback = null }
    if (fallback > 0) errors.push(add(errors, 'rules-wiring', `manifest paths.person_rules (${toPosix(relative(root, p.personRules))}) reads 0 sections while campaign/person-rules.md has ${fallback}; point it at the real rules or replace the stub`))
    else warnings.push(add(warnings, 'rules-empty', 'person rules read 0 items; check the manifest paths.person_rules file'))
  }
  checks.bank = { revision: bankRead?.revision ?? null, entries: bankRead?.total ?? null, model_revision: null }
  try { const raw = JSON.parse(readFileSync(p.bank, 'utf8')); checks.bank.model_revision = raw.model_revision ?? null } catch { /* missing bank handled below */ }
  if (!bankRead || bankRead.total === 0) warnings.push(add(warnings, 'bank-empty', 'the answer bank has 0 entries'))
  else if (checks.bank.model_revision !== null && checks.bank.model_revision !== (mStatus?.revision ?? null)) warnings.push(add(warnings, 'bank-model-revision', `answer bank model_revision is ${checks.bank.model_revision}, model is revision ${mStatus?.revision}`))

  // Applications and cross-store references.
  // Plan 036: legacy submissions without a score or a pack stay as written, but must be listed in
  // campaign/data-exceptions.json. Any unlisted occurrence is an audit error, and the timeline append guard refuses
  // new ones; this closes the holes the 17 Dec review found without inventing historical scores or packs.
  const EXCEPTION_KINDS = new Set(['submission-without-score', 'submission-without-folder', 'staging-without-folder'])
  let exceptions = []
  const exceptionProblems = []
  try {
    const file = join(root, 'campaign', 'data-exceptions.json')
    if (existsSync(file)) {
      const raw = JSON.parse(readFileSync(file, 'utf8'))
      if (raw?.schema !== 'hax.data-exceptions/1' || !Array.isArray(raw.exceptions)) exceptionProblems.push('schema must be hax.data-exceptions/1 with an exceptions list')
      else exceptions = raw.exceptions
    }
  } catch (err) { exceptionProblems.push(`data-exceptions.json is unreadable: ${err.message}`) }
  for (const [i, x] of exceptions.entries()) {
    if (!x || typeof x.id !== 'string' || !APP_ID.test(x.id)) exceptionProblems.push(`exception ${i + 1}: id must be an app_id`)
    else if (!EXCEPTION_KINDS.has(x.kind)) exceptionProblems.push(`exception ${i + 1} (${x.id}): kind must be one of ${[...EXCEPTION_KINDS].join(', ')}`)
    else if (typeof x.reason !== 'string' || !x.reason.trim()) exceptionProblems.push(`exception ${i + 1} (${x.id}): a reason is required`)
  }
  const exceptionMap = new Map()
  for (const x of exceptions) if (x?.id && EXCEPTION_KINDS.has(x?.kind)) {
    const key = `${x.kind}:${x.id}`
    if (exceptionMap.has(key)) exceptionProblems.push(`duplicate exception ${key}`)
    else exceptionMap.set(key, x)
  }
  if (exceptionProblems.length) errors.push(add(errors, 'data-exceptions', `${exceptionProblems.length} data exception problem(s)`, sample(exceptionProblems, 6)))
  const usedExceptions = new Set()
  const legacy = (kind, id) => { const key = `${kind}:${id}`; if (!exceptionMap.has(key)) return false; usedExceptions.add(key); return true }
  let appDirs = []
  try { appDirs = readdirSync(p.applications, { withFileTypes: true }).filter((e) => e.isDirectory() && !e.name.startsWith('.')).map((e) => e.name) } catch { appDirs = [] }
  const dirSet = new Set(appDirs)
  const byEvt = (ev) => new Set(eff.filter((e) => e.event === ev).map((e) => e.app_id))
  const scored = byEvt('role/scored'), staged = byEvt('application/staged'), submitted = byEvt('application/submitted')
  const stagedNoDir = [...staged].filter((id) => !dirSet.has(id))
  const submittedNoDir = [...submitted].filter((id) => !dirSet.has(id))
  const scoredNoDir = [...scored].filter((id) => !dirSet.has(id))
  const dirNoScore = appDirs.filter((id) => !scored.has(id))
  const stagedNoScore = [...staged].filter((id) => !scored.has(id))
  const submittedNoScore = [...submitted].filter((id) => !scored.has(id))
  const noScore = [...new Set([...stagedNoScore, ...submittedNoScore])]
  const stagedNoDirLegacy = stagedNoDir.filter((id) => legacy('staging-without-folder', id))
  const stagedNoDirNew = stagedNoDir.filter((id) => !stagedNoDirLegacy.includes(id))
  const submittedNoDirLegacy = submittedNoDir.filter((id) => legacy('submission-without-folder', id))
  const submittedNoDirNew = submittedNoDir.filter((id) => !submittedNoDirLegacy.includes(id))
  const noScoreLegacy = noScore.filter((id) => legacy('submission-without-score', id))
  const noScoreNew = noScore.filter((id) => !noScoreLegacy.includes(id))
  const unusedExceptions = [...exceptionMap.keys()].filter((key) => !usedExceptions.has(key))
  checks.applications = {
    dirs: appDirs.length, scored: scored.size, staged: staged.size, submitted: submitted.size,
    staged_without_dir: stagedNoDir.length, submitted_without_dir: submittedNoDir.length, scored_without_dir: scoredNoDir.length, dirs_without_score: dirNoScore.length,
    staged_without_score: stagedNoScore.length, submitted_without_score: submittedNoScore.length, submissions_without_score: noScore.length,
    legacy_exceptions: { total: exceptionMap.size, used: usedExceptions.size, unused: unusedExceptions.length },
  }
  if (stagedNoDirNew.length) errors.push(add(errors, 'staged-without-dir', `${stagedNoDirNew.length} staged role(s) have no application folder; pack the role before staging`, sample(stagedNoDirNew)))
  if (stagedNoDirLegacy.length) warnings.push(add(warnings, 'staged-without-dir', `${stagedNoDirLegacy.length} staged role(s) have no application folder (legacy exception)`, sample(stagedNoDirLegacy)))
  if (submittedNoDirNew.length) errors.push(add(errors, 'submitted-without-dir', `${submittedNoDirNew.length} submitted role(s) have no application folder; the submission guard refuses this for new writes`, sample(submittedNoDirNew)))
  if (submittedNoDirLegacy.length) warnings.push(add(warnings, 'submitted-without-dir', `${submittedNoDirLegacy.length} submitted role(s) have no application folder (legacy exception; packs unrecoverable)`, sample(submittedNoDirLegacy)))
  if (noScoreNew.length) errors.push(add(errors, 'submission-without-score', `${noScoreNew.length} staged/submitted role(s) have no role/scored line; score the role before staging or submitting`, sample(noScoreNew)))
  if (noScoreLegacy.length) warnings.push(add(warnings, 'submission-without-score', `${noScoreLegacy.length} staged/submitted role(s) have no role/scored line (legacy exception; no score invented)`, sample(noScoreLegacy)))
  if (unusedExceptions.length) warnings.push(add(warnings, 'unused-exception', `${unusedExceptions.length} data exception(s) no longer match a finding`, sample(unusedExceptions, 6)))
  if (scoredNoDir.length) warnings.push(add(warnings, 'scored-without-dir', `${scoredNoDir.length} scored role(s) were never staged, so have no application folder`, sample(scoredNoDir, 5)))
  if (dirNoScore.length) warnings.push(add(warnings, 'dirs-without-score', `${dirNoScore.length} application folder(s) have no role/scored event`, sample(dirNoScore)))
  const badDirs = appDirs.filter((id) => !APP_ID.test(id))
  if (badDirs.length) errors.push(add(errors, 'app-id', `${badDirs.length} application folder(s) do not use the app_id form`, sample(badDirs)))

  // Plan 037: the researched strategy library, per-job search paths, job ledger and way-in migration are valid and
  // consistent with each other. Missing stores are fine (not every campaign has started Plan 037 yet).
  {
    const strat = readStrategies(root).strategies
    const tracksList = []
    try { tracksList.push(...readTrackProposals(root).proposals.map((p) => p.id)) } catch { /* none */ }
    const trackIds = new Set([...tracksList])
    try { for (const t of readModelTracks(root)) trackIds.add(t.id) } catch { /* none */ }
    const stratById = new Map(strat.map((s) => [s.id, s]))
    const stratProblems = []
    const seenS = new Set()
    for (const s of strat) {
      if (seenS.has(s.id)) stratProblems.push(`duplicate strategy id ${s.id}`)
      seenS.add(s.id)
      for (const problem of validateStrategy(s)) stratProblems.push(`${s.id}: ${problem}`)
      if (s.status === 'active' && s.track && !trackIds.has(s.track)) stratProblems.push(`${s.id}: track ${s.track} is neither proposed nor in the model`)
    }
    if (stratProblems.length) errors.push(add(errors, 'strategies', `${stratProblems.length} strategy problem(s)`, sample(stratProblems, 6)))
    checks.strategies = { total: strat.length, active: strat.filter((s) => s.status === 'active').length, draft: strat.filter((s) => s.status === 'draft').length, retired: strat.filter((s) => s.status === 'retired').length }

    const pathList = readPaths(root).paths
    const migration = readWayMigration(root)
    const allow = new Set(migration.app_ids)
    const pathProblems = []
    const pathById = new Map()
    for (const p of pathList) {
      if (pathById.has(p.app_id)) pathProblems.push(`duplicate path ${p.app_id}`)
      pathById.set(p.app_id, p)
      if (!APP_ID.test(String(p.app_id))) pathProblems.push(`bad path app_id ${p.app_id}`)
      if (p.strategy_id && !stratById.has(p.strategy_id)) pathProblems.push(`${p.app_id}: strategy ${p.strategy_id} is not in the library`)
      if (!p.owner_agent) pathProblems.push(`${p.app_id}: no owner_agent`)
      if (!Array.isArray(p.steps)) pathProblems.push(`${p.app_id}: steps is not a list`)
      if (p.migrated_from && !allow.has(p.app_id)) pathProblems.push(`${p.app_id}: migrated path is missing from the migration allowlist`)
    }
    if (pathProblems.length) errors.push(add(errors, 'paths', `${pathProblems.length} path problem(s)`, sample(pathProblems, 6)))
    checks.paths = { total: pathList.length, migrated: pathList.filter((p) => p.migrated_from).length, with_contacts: pathList.filter((p) => p.contacts?.length).length, allowlist: allow.size }

    const jobList = readJobLedgers(root).jobs
    const jobProblems = []
    const seenJ = new Set()
    for (const j of jobList) {
      if (seenJ.has(j.app_id)) jobProblems.push(`duplicate job ledger ${j.app_id}`)
      seenJ.add(j.app_id)
      if (!APP_ID.test(String(j.app_id))) jobProblems.push(`bad job app_id ${j.app_id}`)
      if (!JOB_STATES.includes(j.state)) jobProblems.push(`${j.app_id}: unknown state ${j.state}`)
      if (j.strategy_id && !stratById.has(j.strategy_id)) jobProblems.push(`${j.app_id}: strategy ${j.strategy_id} is not in the library`)
      if (j.path_id && !pathById.has(j.path_id)) jobProblems.push(`${j.app_id}: path ${j.path_id} is missing`)
      if (j.track && j.agent !== `hax-track-${j.track.id}`) jobProblems.push(`${j.app_id}: track ${j.track.id} but agent ${j.agent}`)
      if (!j.track && !['hax'].includes(j.agent)) jobProblems.push(`${j.app_id}: no track but agent ${j.agent}`)
      if (!Array.isArray(j.write_scopes)) jobProblems.push(`${j.app_id}: write_scopes is not a list`)
      else { try { validateJobWriteScopes(j.app_id, j.write_scopes) } catch (e) { jobProblems.push(`${j.app_id}: ${e.message}`) } }
      if (j.depends_on !== undefined) {
        if (!Array.isArray(j.depends_on) || j.depends_on.some((d) => typeof d !== 'string' || !APP_ID.test(d))) jobProblems.push(`${j.app_id}: depends_on must be a list of job ids`)
        else if (new Set(j.depends_on).size !== j.depends_on.length || j.depends_on.includes(j.app_id)) jobProblems.push(`${j.app_id}: depends_on has a duplicate or self reference`)
      }
      if (j.rev !== undefined && (!Number.isInteger(j.rev) || j.rev < 1)) jobProblems.push(`${j.app_id}: rev must be a whole number of at least 1`)
      if (j.path_id) {
        const path = pathById.get(j.path_id)
        if (path && path.owner_agent && j.track && path.owner_agent !== j.agent) jobProblems.push(`${j.app_id}: ledger agent ${j.agent} but path owner ${path.owner_agent}`)
        if (path && j.strategy_id && path.strategy_id && path.strategy_id !== j.strategy_id) jobProblems.push(`${j.app_id}: ledger strategy ${j.strategy_id} but path strategy ${path.strategy_id}`)
      }
    }
    // Plan 045: job claims are their own small store; invalid or foreign claims are errors, expired ones a warning.
    const claimProblems = []
    let claimTotal = 0, claimExpired = 0
    const claimsDir = join(root, 'campaign', 'jobs', 'claims')
    if (existsSync(claimsDir)) {
      for (const name of readdirSync(claimsDir).filter((f) => f.endsWith('.json'))) {
        claimTotal++
        try {
          const c = JSON.parse(readFileSync(join(claimsDir, name), 'utf8'))
          if (c.schema !== 'hax.jobclaim/1') claimProblems.push(`${name}: foreign claim schema ${JSON.stringify(c.schema)}`)
          if (c.app_id !== name.replace(/\.json$/, '')) claimProblems.push(`${name}: app_id does not match the file name`)
          if (!c.holder || typeof c.holder !== 'string') claimProblems.push(`${name}: no holder`)
          if (!Number.isFinite(Date.parse(c.expires_at))) claimProblems.push(`${name}: bad expires_at`)
          else if (Date.parse(c.expires_at) <= at.getTime()) claimExpired++
        } catch (e) { claimProblems.push(`${name}: invalid JSON`) }
      }
    }
    if (jobProblems.length) errors.push(add(errors, 'jobs', `${jobProblems.length} job ledger problem(s)`, sample(jobProblems, 6)))
    if (claimProblems.length) errors.push(add(errors, 'job-claims', `${claimProblems.length} job claim problem(s)`, sample(claimProblems, 6)))
    if (claimExpired) warnings.push(add(warnings, 'stale-job-claims', `${claimExpired} expired job claim(s) were left on disk`))
    checks.jobs = { total: jobList.length, routed: jobList.filter((j) => j.state === 'routed').length, with_track: jobList.filter((j) => j.track).length, with_strategy: jobList.filter((j) => j.strategy_id).length, claims: { total: claimTotal, expired: claimExpired } }
    if (migration.app_ids.length) {
      try {
        const legacyOpen = readWayIns(root, { now, includeBinned: true }).ways.length
        if (legacyOpen > 0) warnings.push(add(warnings, 'legacy-wayins', `${legacyOpen} old way-in(s) remain after migration (no active strategy or not yet migrated)`))
      } catch { /* the read is advisory */ }
      try {
        const sampleJob = readJobLedger(root, migration.app_ids[0])
        if (!sampleJob) warnings.push(add(warnings, 'legacy-migration', 'migration allowlist exists but the first migrated job has no ledger'))
      } catch { /* advisory */ }
    }
  }

  // Canonical state: stored, deterministic at its stored `at`, and valid.
  let state = null, stored = readCanonicalState(root)
  checks.state = { file: STATE_FILE, exists: Boolean(stored), stored_at: stored?.at ?? null, checksum: stored?.checksum ?? null }
  if (!stored) errors.push(add(errors, 'state-missing', `${STATE_FILE} is missing; run hj data rebuild`))
  else {
    try {
      const atStored = new Date(stored.at)
      state = await buildCanonicalState(root, { at: atStored, modelAudit: includeModelAudit })
      if (state.checksum !== stored.checksum) errors.push(add(errors, 'state-stale', `stored canonical state differs from a fresh build at ${stored.at}; run hj data rebuild`))
      const problems = validateState(stored)
      if (problems.length) errors.push(add(errors, 'state-invalid', `${problems.length} canonical state problem(s)`, sample(problems, 8)))
      if (inZone(atStored, zone) !== inZone(now, zone)) warnings.push(add(warnings, 'state-age', `canonical state was built for ${inZone(atStored, zone)}; today is ${inZone(now, zone)}; rebuild to refresh due dates`))
    } catch (err) { errors.push(add(errors, 'state-build', `canonical state could not be rebuilt: ${err.message}`)) }
  }

  // Every timeline role is in the state as timeline, and every watch-inbox role as watch (no source mislabels).
  if (state) {
    try {
      const u = readRoleUniverse(root, { now: new Date(stored.at) })
      const tl = state.entities.roles.filter((r) => r.source === 'timeline').length
      const wa = state.entities.roles.filter((r) => r.source === 'watch').length
      checks.state.role_sources = { timeline: tl, watch: wa, expected_timeline: checks.timeline.roleRows, expected_watch: u.inbox_roles }
      if (tl !== checks.timeline.roleRows) errors.push(add(errors, 'role-rows', `state has ${tl} timeline roles; the timeline has ${checks.timeline.roleRows} role rows`))
      if (wa !== u.inbox_roles) errors.push(add(errors, 'role-watch', `state has ${wa} watch roles; the watch inbox has ${u.inbox_roles}`))
    } catch (err) { errors.push(add(errors, 'role-rows', `could not compare role rows: ${err.message}`)) }
  }

  // Reads agree with the canonical state (the same numbers every screen sees).
  let reads = null
  if (state) {
    const atState = new Date(stored.at)
    try {
      const br = brief(root, { now: atState })
      const jr = readJobs(root, { now: atState })
      const u = readRoleUniverse(root, { now: atState })
      const ma = mailActivity(root)
      const rr = await readRules({ root })
      const contacts = showContacts(root).contacts ?? []
      const wayins = readWayIns(root, { now: atState, includeBinned: true })
      const net = networkSummary({ people: { contacts }, roles: u.rows, agencies: loadAgencies(root), events: readEvents(root), wayins, holds: listHolds(root, { now: atState }), today: inZone(atState, zone) })
      const ms = mailSummary(root)
      reads = {
        brief_roles_match: JSON.stringify(br.roles) === JSON.stringify(state.projections.brief.roles),
        jobs_tabs_match: JSON.stringify(jr.tabs.map((t) => [t.id, t.count])) === JSON.stringify(state.projections.jobs.tabs.map((t) => [t.id, t.count])),
        foryou_pipeline_match: (br.roles.new + br.roles.worth) === state.projections.foryou.pipeline.decide,
        network_match: JSON.stringify(net.counts) === JSON.stringify(state.entities.network.counts),
        mail_match: ms.to_decide === state.entities.mail.to_decide && ma.total.to_decide === ms.to_decide && ma.total.unsorted === ms.unsorted && ma.total.ambiguous === ms.ambiguous,
        rules_match: (() => { const r = Object.fromEntries((rr.sections ?? []).map((s) => [s.id, s.count])); return r.standing === state.entities.rules.standing && r['right-to-work'] === state.entities.rules.right_to_work && r.voice === state.entities.rules.voice && r.nameable === state.entities.rules.nameable })(),
        mail_activity: { to_decide: ma.total.to_decide, unsorted: ma.total.unsorted, ambiguous: ma.total.ambiguous, unmatched_replies: ma.total.unmatched_replies },
        brief_roles: br.roles,
      }
      checks.reads = reads
      if (!reads.brief_roles_match) errors.push(add(errors, 'read-brief', 'brief role counts differ from the canonical state'))
      if (!reads.jobs_tabs_match) errors.push(add(errors, 'read-jobs', 'Jobs tab counts differ from the canonical state'))
      if (!reads.foryou_pipeline_match) errors.push(add(errors, 'read-foryou', 'For you To decide differs from new + worth'))
      if (!reads.network_match) errors.push(add(errors, 'read-network', 'Network summary differs from the canonical state'))
      if (!reads.mail_match) errors.push(add(errors, 'read-mail', 'brief, mail activity and the canonical mail summary differ'))
      if (!reads.rules_match) errors.push(add(errors, 'read-rules', 'rules read differs from the canonical state'))
    } catch (err) { errors.push(add(errors, 'read-check', `could not compare reads with the state: ${err.message}`)) }
  }

  // Local lease note: a live lease held by someone else is informational for an audit.
  const lease = leaseShow(root)
  checks.lease = lease && !leaseExpired(lease, now) ? { holder: lease.holder, expires: lease.expires } : null
  if (checks.lease && checks.lease.holder !== 'data-audit') warnings.push(add(warnings, 'data-leased', `campaign data is leased by ${checks.lease.holder} until ${checks.lease.expires}`))

  return {
    schema: AUDIT_SCHEMA, ok: errors.length === 0, at: now.toISOString().replace(/\.\d{3}Z$/, 'Z'), root,
    campaign: p.campaign.id, person: p.person.id, errors, warnings, checks,
    summary: { errors: errors.length, warnings: warnings.length, roles: state?.projections?.brief?.roles?.total ?? null, network_overdue: state?.projections?.network?.overdue ?? null, mail_to_decide: state?.entities?.mail?.to_decide ?? null, rules: checks.rules.total, bank_entries: checks.bank.entries, model_revision: checks.model.revision },
  }
}

export function asAuditText(a) {
  const lines = [`Data audit: ${a.ok ? 'ok' : 'FAILED'} (${a.errors.length} error${a.errors.length === 1 ? '' : 's'}, ${a.warnings.length} warning${a.warnings.length === 1 ? '' : 's'}) at ${a.at}`, `Root: ${a.root}${a.campaign ? ` (campaign ${a.campaign})` : ''}`]
  if (a.summary) lines.push(`Summary: roles ${a.summary.roles ?? '?'}, network overdue ${a.summary.network_overdue ?? '?'}, mail to decide ${a.summary.mail_to_decide ?? '?'}, rules ${a.summary.rules ?? '?'}, bank ${a.summary.bank_entries ?? '?'}, model rev ${a.summary.model_revision ?? '?'}.`)
  if (a.errors.length) { lines.push('Errors:'); for (const e of a.errors) lines.push(`  - [${e.code}] ${e.message}${e.detail?.sample?.length ? ` (${e.detail.sample.join(', ')})` : ''}`) }
  if (a.warnings.length) { lines.push('Warnings:'); for (const w of a.warnings) lines.push(`  - [${w.code}] ${w.message}${w.detail?.sample?.length ? ` (${w.detail.sample.join(', ')})` : ''}`) }
  if (a.checks?.reads) lines.push(`Reads: brief ${a.checks.reads.brief_roles_match ? 'match' : 'differ'}, Jobs ${a.checks.reads.jobs_tabs_match ? 'match' : 'differ'}, Network ${a.checks.reads.network_match ? 'match' : 'differ'}, mail ${a.checks.reads.mail_match ? 'match' : 'differ'}, rules ${a.checks.reads.rules_match ? 'match' : 'differ'}.`)
  return lines.join('\n')
}

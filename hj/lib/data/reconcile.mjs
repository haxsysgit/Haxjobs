// Plan 035: one-time reconciliation of the two campaign forks into the canonical person folder.
//
// The repo copy and the live person folder share the first 1046 timeline events and then diverge. This module plans,
// dry-runs and applies the merge without rewriting the target's existing history: missing source events are appended
// (ordered, validated, canonical campaign id, original line recorded), newer model objects/source/CHANGES are copied and
// rebuilt, the empty answer bank receives the source entries, the real person rules and decisions paths are wired, and
// source-only application folders are copied. The live mail, watch, owner-actions, mornings and foryou stores are kept.
// Every apply writes a migration ledger under campaign/migrations/ and commits the person folder when it is a repo.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { spawnSync } from 'node:child_process'
import crypto from 'node:crypto'
import { CODE_ROOT } from '../code.mjs'
import { paths } from '../root.mjs'
import { readTimeline, validate } from '../timeline.mjs'
import { commitAll } from '../git.mjs'
import { withLock } from '../lock.mjs'
import { leaseAcquire, leaseRelease } from './lease.mjs'

export const RECONCILE_SCHEMA = 'hax.reconciliation/1'
export const LEDGER = 'campaign/migrations/035-reconciliation.json'

const sha = (text) => crypto.createHash('sha256').update(text).digest('hex')
const readText = (file) => readFileSync(file, 'utf8')
const readJson = (file) => JSON.parse(readText(file).replace(/^\uFEFF/, ''))
const toPosix = (p) => p.split(sep).join('/')
const norm = (e) => { const x = { ...e }; delete x.campaign_id; return JSON.stringify(Object.fromEntries(Object.entries(x).sort())) }
const normLine = (s) => s.replace(/\r\n/g, '\n')
const sameText = (a, b) => { try { return normLine(readText(a)) === normLine(readText(b)) } catch { return false } }

function walk(root, sub = '') {
  const base = sub ? join(root, sub) : root
  const out = []
  if (!existsSync(base)) return out
  const go = (dir) => {
    for (const ent of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      if (ent.name === '.git' || ent.name === 'node_modules' || ent.name === 'tmp') continue
      const abs = join(dir, ent.name)
      if (ent.isDirectory()) go(abs)
      else if (ent.isFile()) out.push(toPosix(relative(root, abs)))
    }
  }
  go(base)
  return out
}

function gitHead(dir) {
  const r = spawnSync('git', ['-C', dir, 'rev-parse', 'HEAD'], { encoding: 'utf8' })
  return r.status === 0 ? r.stdout.trim() : null
}

function manifestAt(root) {
  const p = paths(root)
  return { dir: resolve(root), manifest: readJson(join(root, 'hax.person.json')), paths: p, campaign: p.campaign, person: p.person }
}

/** Model source files: generated build/names and lock files are excluded. */
function modelFiles(root) {
  return walk(root, 'model').filter((rel) => {
    const base = rel.slice('model/'.length)
    return base !== 'build.json' && base !== 'names.json' && base !== '.built.sha256' && base !== 'CHANGES.jsonl' && !base.endsWith('.lock')
  })
}

function timelinePlan(from, to, toId, aliases) {
  const a = readTimeline(from).events
  const b = readTimeline(to).events
  const bKeys = new Map()
  for (const e of b) { const k = norm(e); bKeys.set(k, (bKeys.get(k) ?? 0) + 1) }
  const fromKeys = new Set(a.map(norm))
  const toAppMax = new Map()
  for (const e of b) { const t = Date.parse(e.ts); if (Number.isFinite(t) && (!toAppMax.has(e.app_id) || t > toAppMax.get(e.app_id))) toAppMax.set(e.app_id, t) }
  const missing = []
  const seen = new Map()
  for (let i = 0; i < a.length; i++) {
    const e = a[i]
    const k = norm(e)
    const have = bKeys.get(k) ?? 0
    const used = seen.get(k) ?? 0
    seen.set(k, used + 1)
    if (used < have) continue
    const errs = validate(e, toId, { aliases })
    const later = toAppMax.get(e.app_id)
    const eMs = Date.parse(e.ts)
    const advanced = Boolean(later && Number.isFinite(eMs) && later > eMs)
    if (advanced && e.event !== 'strategy/observed') throw new Error(`reconcile: source-only ${e.event} for ${e.app_id} at ${e.ts} is older than a target event; refusing to append out of order`)
    missing.push({ sourceLine: i + 1, event: e, campaign_id: e.campaign_id, problems: errs, targetAppAdvanced: advanced })
  }
  return { fromLines: a.length, toLines: b.length, missing, targetOnly: [...bKeys.keys()].filter((k) => !fromKeys.has(k)).length }
}

function modelPlan(from, to) {
  const a = modelFiles(from); const b = modelFiles(to)
  const aRev = readJson(join(from, 'model', 'model.json')).revision
  const bRev = readJson(join(to, 'model', 'model.json')).revision
  if (!Number.isInteger(aRev) || !Number.isInteger(bRev)) throw new Error('reconcile: both copies need a whole-number model revision')
  if (aRev < bRev) return { fromRev: aRev, toRev: bRev, newer: 'target', copy: [], bOnly: [], changesAppend: 0, changes: [], modelJsonFrom: false, files: { from: a.length, to: b.length } }
  const changed = a.filter((rel) => !b.includes(rel) || !sameText(join(from, rel), join(to, rel)))
  const bOnly = b.filter((rel) => !a.includes(rel))
  if (aRev === bRev && changed.length) throw new Error(`reconcile: model revisions are equal (${aRev}) but model files differ; resolve the model source first`)
  const aCh = readText(join(from, 'model', 'CHANGES.jsonl')).split('\n').filter((l) => l.trim())
  const bCh = readText(join(to, 'model', 'CHANGES.jsonl')).split('\n').filter((l) => l.trim())
  const prefix = bCh.every((l, i) => aCh[i] === l)
  if (!prefix) throw new Error('reconcile: model CHANGES.jsonl histories diverged; refusing to merge model automatically')
  return { fromRev: aRev, toRev: bRev, newer: 'source', copy: changed, bOnly, changesAppend: aCh.length - bCh.length, changes: aCh.slice(bCh.length), modelJsonFrom: aRev > bRev, files: { from: a.length, to: b.length } }
}

function bankPlan(from, to, fromPaths, toPaths) {
  if (!existsSync(fromPaths.bank)) return { action: 'none', reason: 'source has no answer bank', fromEntries: 0, toEntries: 0 }
  const a = readJson(fromPaths.bank)
  const b = existsSync(toPaths.bank) ? readJson(toPaths.bank) : { entries: [], revision: 0 }
  const aEntries = Array.isArray(a.entries) ? a.entries : []
  const bEntries = Array.isArray(b.entries) ? b.entries : []
  if (bEntries.length > 0) return { action: 'keep-target', reason: `target already has ${bEntries.length} entries`, fromEntries: aEntries.length, toEntries: bEntries.length }
  if (!aEntries.length) return { action: 'none', reason: 'source bank has no entries', fromEntries: 0, toEntries: 0 }
  return {
    action: 'migrate-source', fromEntries: aEntries.length, toEntries: 0, fromRevision: a.revision ?? 0, toRevision: b.revision ?? 0, entries: aEntries,
    extra: { autonomy_levels: a.autonomy_levels, never_store: a.never_store, platform_notes: a.platform_notes, change_log: a.change_log },
    targetMeta: { bank_id: b.bank_id || a.bank_id, purpose: b.purpose || a.purpose, how_to_use: b.how_to_use || a.how_to_use },
  }
}

function appsPlan(from, to) {
  const aDirs = readdirSync(join(from, 'campaign', 'applications'), { withFileTypes: true }).filter((e) => e.isDirectory() && !e.name.startsWith('.')).map((e) => e.name).sort()
  const bDirs = readdirSync(join(to, 'campaign', 'applications'), { withFileTypes: true }).filter((e) => e.isDirectory() && !e.name.startsWith('.')).map((e) => e.name).sort()
  const onlySource = aDirs.filter((d) => !bDirs.includes(d))
  const onlyTarget = bDirs.filter((d) => !aDirs.includes(d))
  const copyDirs = onlySource.map((app_id) => ({ app_id, files: walk(from, `campaign/applications/${app_id}`).length }))
  const copyFiles = []
  const conflicts = []
  for (const d of aDirs.filter((x) => bDirs.includes(x))) {
    const fa = walk(from, `campaign/applications/${d}`)
    const fb = walk(to, `campaign/applications/${d}`)
    for (const f of fa) {
      if (!fb.includes(f)) { copyFiles.push({ from: f, to: f }); continue }
      if (!sameText(join(from, f), join(to, f))) conflicts.push({ file: f, fromSize: readText(join(from, f)).length, toSize: readText(join(to, f)).length })
    }
  }
  return { fromDirs: aDirs.length, toDirs: bDirs.length, onlySource, onlyTarget, copyDirs, copyFiles, conflicts, commonDirs: aDirs.filter((x) => bDirs.includes(x)).length }
}

const COPY_FROM_SOURCE = ['campaign/person-rules.md', 'campaign/surfaces/DECISIONS.md', 'campaign/targeting.md', 'campaign/companies.md', 'campaign/profiles.json', 'campaign/model-links.json', 'campaign/rules-homes.json']
const KEEP_TARGET = ['campaign/owner-actions.md', 'campaign/watch', 'campaign/mail', 'campaign/mornings', 'campaign/foryou.jsonl', 'campaign/sites', 'campaign/network', 'campaign/events', 'campaign/outreach', 'campaign/cv', 'campaign/positioning', 'campaign/surfaces', 'campaign/test', 'campaign/bin']

function sharedPlan(from, to) {
  const copy = []; const same = []
  for (const rel of COPY_FROM_SOURCE) {
    const fa = join(from, rel), fb = join(to, rel)
    if (!existsSync(fa)) continue
    if (!existsSync(fb)) { copy.push({ from: rel, to: rel, why: 'missing in target' }); continue }
    if (sameText(fa, fb)) same.push(rel); else copy.push({ from: rel, to: rel, why: 'source newer (person rules/decisions)' })
  }
  return { copy, same, keep: KEEP_TARGET.map((rel) => ({ rel, kept: 'target' })), conflicts: [] }
}

function manifestPlan(from, to, fromInfo, toInfo) {
  const raw = readJson(join(to, 'hax.person.json'))
  const next = JSON.parse(JSON.stringify(raw))
  const changes = []
  const fromCampaign = fromInfo.campaign.id
  const toCampaign = toInfo.campaign.id
  const aliases = Array.from(new Set([...(raw.campaign.aliases ?? []), ...(fromCampaign !== toCampaign ? [fromCampaign] : [])]))
  if (aliases.length && JSON.stringify(aliases) !== JSON.stringify(raw.campaign.aliases ?? [])) { next.campaign.aliases = aliases; changes.push({ path: 'campaign.aliases', from: raw.campaign.aliases ?? [], to: aliases }) }
  const relFrom = (key) => toPosix(relative(from, fromInfo.paths[key]))
  const rulesRel = existsSync(join(from, relFrom('personRules'))) ? relFrom('personRules') : null
  if (rulesRel && rulesRel !== raw.paths.person_rules) { next.paths.person_rules = rulesRel; changes.push({ path: 'paths.person_rules', from: raw.paths.person_rules, to: rulesRel }) }
  const decisionsRel = existsSync(join(from, relFrom('decisions'))) ? relFrom('decisions') : null
  if (decisionsRel && decisionsRel !== raw.paths.decisions) { next.paths.decisions = decisionsRel; changes.push({ path: 'paths.decisions', from: raw.paths.decisions, to: decisionsRel }) }
  return { next, changes, aliases }
}

/** The complete plan; reads only, writes nothing. */
export function planReconcile({ from, to, now = new Date() } = {}) {
  if (!from || !to) throw new Error('reconcile: needs a source checkout (--from) and a person folder (--to)')
  const a = manifestAt(from); const b = manifestAt(to)
  if (a.dir === b.dir) throw new Error('reconcile: source and target are the same folder')
  const aliases = Array.from(new Set([...(b.campaign.aliases ?? []), ...(a.campaign.id !== b.campaign.id ? [a.campaign.id] : [])]))
  const timeline = timelinePlan(a.paths.timeline, b.paths.timeline, b.campaign.id, aliases)
  const model = modelPlan(a.dir, b.dir)
  const bank = bankPlan(a.dir, b.dir, a.paths, b.paths)
  const apps = appsPlan(a.dir, b.dir)
  const shared = sharedPlan(a.dir, b.dir)
  const manifest = manifestPlan(a.dir, b.dir, a, b)
  const problems = []
  if (timeline.missing.some((m) => m.problems.length)) problems.push(...timeline.missing.filter((m) => m.problems.length).map((m) => `timeline line ${m.sourceLine}: ${m.problems.join('; ')}`))
  if (apps.conflicts.length) problems.push(`application file conflicts: ${apps.conflicts.map((c) => c.file).join(', ')}`)
  return {
    schema: RECONCILE_SCHEMA, at: now.toISOString().replace(/\.\d{3}Z$/, 'Z'), from: a.dir, to: b.dir,
    source: { person: a.person, campaign: a.campaign, head: gitHead(a.dir), paths: a.paths }, target: { person: b.person, campaign: b.campaign, head: gitHead(b.dir), paths: b.paths },
    aliases, timeline, model, bank, applications: apps, shared, manifest, problems,
  }
}

function writeJson(file, data) { mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, JSON.stringify(data, null, 2) + '\n') }

function buildTargetModel(to) {
  const r = spawnSync(process.execPath, [join(CODE_ROOT, 'hj', 'bin', 'hj.mjs'), 'model', 'build', '--force'], { cwd: to, env: { ...process.env, HJ_ROOT: to, HAXJOBS_HOME: '' }, encoding: 'utf8' })
  if (r.status !== 0) throw new Error(`reconcile: model build failed in the target (status ${r.status}):\n${(r.stdout + r.stderr).trim().slice(0, 2000)}`)
  return r
}

/** Applies a plan. Refuses if the migration ledger already exists unless `force` is true. */
export function applyReconcile(plan, { now = new Date(), force = false } = {}) {
  if (plan.problems.length) throw new Error(`reconcile: plan has problems; nothing written:\n- ${plan.problems.join('\n- ')}`)
  const { from, to } = plan
  const ledgerFile = join(to, LEDGER)
  if (existsSync(ledgerFile) && !force) throw new Error(`reconcile: ${LEDGER} already exists in the target; refusing a second merge (use --force only after reading it)`)
  const targetPaths = paths(to); const sourcePaths = paths(from)
  const holder = 'data-reconcile'
  leaseAcquire(to, { holder, model: 'hj', ttlMinutes: 10, reason: 'Plan 035 fork reconciliation', now })
  let ledger = null
  try {
  const before = {
    timeline: existsSync(targetPaths.timeline) ? sha(readText(targetPaths.timeline)) : null,
    model: sha(readText(join(to, 'model', 'model.json'))),
    bank: existsSync(targetPaths.bank) ? sha(readText(targetPaths.bank)) : null,
  }
  // 1. Target manifest: aliases and real rules/decisions paths.
  writeJson(join(to, 'hax.person.json'), plan.manifest.next)
  // 2. Copy newer model files, merge CHANGES, rebuild.
  for (const rel of plan.model.copy) { mkdirSync(dirname(join(to, rel)), { recursive: true }); cpSync(join(from, rel), join(to, rel)) }
  if (plan.model.modelJsonFrom) cpSync(join(from, 'model', 'model.json'), join(to, 'model', 'model.json'))
  if (plan.model.changes?.length) {
    const cur = readText(join(to, 'model', 'CHANGES.jsonl')).replace(/\n+$/, '')
    writeFileSync(join(to, 'model', 'CHANGES.jsonl'), `${cur}\n${plan.model.changes.join('\n')}\n`)
  }
  buildTargetModel(to)
  // The copied source and objects need their names in the model's name registry; rebuild it deterministically.
  const namesRun = spawnSync(process.execPath, [join(CODE_ROOT, 'hj', 'bin', 'hj.mjs'), 'model', 'names', '--write'], { cwd: to, env: { ...process.env, HJ_ROOT: to, HAXJOBS_HOME: '/nonexistent-hj-reconcile-home', HJ_NO_HISTORY: '1' }, encoding: 'utf8' })
  if (namesRun.status !== 0) throw new Error(`reconcile: model names failed in the target (status ${namesRun.status}):\n${(namesRun.stdout + namesRun.stderr).trim().slice(0, 2000)}`)
  const modelNow = readJson(targetPaths.model)
  // 3. Real rules/decisions.
  for (const c of plan.shared.copy) { mkdirSync(dirname(join(to, c.to)), { recursive: true }); cpSync(join(from, c.from), join(to, c.to)) }
  // 4. Source-only application folders.
  for (const d of plan.applications.copyDirs) cpSync(join(from, 'campaign', 'applications', d.app_id), join(to, 'campaign', 'applications', d.app_id), { recursive: true })
  for (const f of plan.applications.copyFiles) { mkdirSync(dirname(join(to, f.to)), { recursive: true }); cpSync(join(from, f.from), join(to, f.to)) }
  // 5. Append source-only timeline events, in order, canonical campaign id, validated against the target manifest.
  const appended = []
  if (plan.timeline.missing.length) {
    const run = () => {
      let text = existsSync(targetPaths.timeline) ? readText(targetPaths.timeline) : ''
      for (const m of plan.timeline.missing) {
        const e = { ...m.event, campaign_id: targetPaths.campaign.id }
        const errs = validate(e, targetPaths.campaign.id, { aliases: plan.aliases })
        if (errs.length) throw new Error(`reconcile: refusing ${e.app_id} ${e.event}: ${errs.join('; ')}`)
        const line = JSON.stringify(e)
        if (!text.endsWith('\n')) text += '\n'
        text += line + '\n'
        appended.push({ sourceLine: m.sourceLine, ts: e.ts, event: e.event, app_id: e.app_id, source_campaign_id: m.campaign_id, target_campaign_id: e.campaign_id, source_sha256: sha(JSON.stringify(m.event)), target_sha256: sha(line) })
      }
      writeFileSync(targetPaths.timeline, text)
    }
    if (existsSync(targetPaths.timeline)) withLock(targetPaths.timeline, run); else run()
  }
  // 6. Migrate the answer bank into an empty target, pointing at the merged model.
  let bankAfter = null
  if (plan.bank.action === 'migrate-source') {
    const a = readJson(sourcePaths.bank); const b = readJson(targetPaths.bank)
    const revision = Math.max(Number(a.revision) || 0, Number(b.revision) || 0) + 1
    const date = now.toISOString().slice(0, 10)
    const next = {
      bank_id: plan.bank.targetMeta.bank_id || 'person-answer-bank', revision, as_of: date,
      model_file: toPosix(relative(to, targetPaths.model)), model_revision: modelNow.revision,
      purpose: plan.bank.targetMeta.purpose || a.purpose, how_to_use: plan.bank.targetMeta.how_to_use || a.how_to_use,
      ...(plan.bank.extra.autonomy_levels ? { autonomy_levels: plan.bank.extra.autonomy_levels } : {}),
      ...(plan.bank.extra.never_store ? { never_store: plan.bank.extra.never_store } : {}),
      entries: plan.bank.entries,
      ...(plan.bank.extra.platform_notes ? { platform_notes: plan.bank.extra.platform_notes } : {}),
      change_log: [...(plan.bank.extra.change_log ?? []), { revision, date, summary: `Plan 035 reconciliation: ${plan.bank.entries.length} entries migrated from the repo fork; model revision ${modelNow.revision}.` }],
    }
    writeJson(targetPaths.bank, next)
    bankAfter = { entries: next.entries.length, revision, model_revision: next.model_revision }
  } else if (existsSync(targetPaths.bank)) {
    const b = readJson(targetPaths.bank)
    bankAfter = { entries: Array.isArray(b.entries) ? b.entries.length : 0, revision: b.revision ?? 0, model_revision: b.model_revision ?? 0 }
  }
  const after = {
    timeline: existsSync(targetPaths.timeline) ? sha(readText(targetPaths.timeline)) : null,
    model: sha(readText(join(to, 'model', 'model.json'))), bank: existsSync(targetPaths.bank) ? sha(readText(targetPaths.bank)) : null,
  }
  ledger = {
    schema: RECONCILE_SCHEMA, id: 'plan-035-reconciliation', at: now.toISOString().replace(/\.\d{3}Z$/, 'Z'),
    from: { dir: from, head: plan.source.head, campaign: plan.source.campaign.id }, to: { dir: to, head: plan.target.head, campaign: targetPaths.campaign.id, aliases: plan.aliases },
    timeline: { source_lines: plan.timeline.fromLines, target_before_lines: plan.timeline.toLines, appended, after_lines: readTimeline(targetPaths.timeline).events.length },
    model: { from_revision: plan.model.fromRev, to_revision: plan.model.toRev, merged_revision: modelNow.revision, copied_files: plan.model.copy, changes_appended: plan.model.changesAppend ?? 0 },
    bank: plan.bank.action === 'migrate-source' ? { action: 'migrate-source', from_entries: plan.bank.fromEntries, ...bankAfter } : { action: plan.bank.action, reason: plan.bank.reason },
    applications: { copied_dirs: plan.applications.copyDirs, copied_files: plan.applications.copyFiles, target_dirs: plan.applications.toDirs + plan.applications.copyDirs.length },
    shared: { copied: plan.shared.copy, kept_target: plan.shared.keep.map((k) => k.rel) },
    manifest_changes: plan.manifest.changes, hashes: { before, after },
  }
  } catch (err) {
    try { leaseRelease(to, { holder }) } catch { /* lease may be gone */ }
    throw err
  }
  leaseRelease(to, { holder })
  writeJson(ledgerFile, ledger)
  const commit = commitAll(to, 'data reconcile', 'Plan 035 fork merge')
  return { ledger: LEDGER, commit: commit ?? null, ...ledger }
}

export function reconcileCampaign({ from, to, apply = false, force = false, now = new Date() } = {}) {
  const plan = planReconcile({ from, to, now })
  if (!apply) return { dry_run: true, plan, text: asReconcileText(plan, true) }
  const result = applyReconcile(plan, { now, force })
  return { dry_run: false, plan, result, text: asReconcileText(plan, false, result) }
}

export function asReconcileText(plan, dryRun = true, result = null) {
  const lines = []
  lines.push(`${dryRun ? 'dry run: nothing written' : 'reconciled'}: ${plan.from} -> ${plan.to}`)
  lines.push(`  campaign: source ${plan.source.campaign.id}, target ${plan.target.campaign.id}, aliases ${plan.aliases.join(', ') || 'none'}`)
  lines.push(`  timeline: ${plan.timeline.fromLines} source / ${plan.timeline.toLines} target lines; append ${plan.timeline.missing.length} source-only events (${plan.timeline.targetOnly} target-only kept)`)
  for (const m of plan.timeline.missing) lines.push(`    + line ${m.sourceLine}: ${m.event.ts} ${m.event.event} ${m.event.app_id}`)
  lines.push(`  model: source rev ${plan.model.fromRev}, target rev ${plan.model.toRev}; copy ${plan.model.copy.length} files, append ${plan.model.changesAppend ?? 0} change lines, rebuild`)
  for (const f of plan.model.copy) lines.push(`    + ${f}`)
  lines.push(`  bank: ${plan.bank.action}${plan.bank.action === 'migrate-source' ? ` (${plan.bank.fromEntries} entries, revision ${Math.max(plan.bank.fromRevision, plan.bank.toRevision) + 1})` : ` (${plan.bank.reason})`}`)
  lines.push(`  applications: source ${plan.applications.fromDirs}, target ${plan.applications.toDirs}; copy ${plan.applications.copyDirs.length} dirs (${plan.applications.copyDirs.map((d) => d.app_id).join(', ') || 'none'})`)
  lines.push(`  shared: copy ${plan.shared.copy.map((c) => c.to).join(', ') || 'none'}; keep target for ${plan.shared.keep.length} paths (mail, watch, mornings, owner actions, surfaces, network, events, etc.)`)
  lines.push(`  manifest: ${plan.manifest.changes.map((c) => `${c.path}: ${JSON.stringify(c.from)} -> ${JSON.stringify(c.to)}`).join('; ') || 'no changes'}`)
  if (plan.problems.length) { lines.push('  PROBLEMS:'); for (const p of plan.problems) lines.push(`    - ${p}`) }
  if (result) lines.push(`  ledger: ${result.ledger}; commit: ${result.commit ?? 'none (not a person repo)'}; timeline lines: ${result.timeline.after_lines}; model revision: ${result.model.merged_revision}; bank: ${result.bank.entries ?? 0} entries`)
  return lines.join('\n')
}

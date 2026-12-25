// Plan 015 slice 2: the assess records and the chain.
//
// Every step writes one JSON file in <role folder>/assess/ through writeRecord, which also appends the record's hash to
// assess/ledger.jsonl. readChain reads every record and reports its state: ok, missing, stale (the posting or a record it
// was built from changed) or unlogged (its hash is not in the ledger, so it was written by hand). A step refuses while a
// step it needs is missing or stale, and says which.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
import { modelFingerprint } from '../evidence.mjs'
import { modelRevision } from '../root.mjs'
import { paths } from '../root.mjs'
import { withLock } from '../lock.mjs'
import { readTimeline, effective } from '../timeline.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const HJ_ROOT = join(HERE, '..', '..')
const SCHEMA = 'hax.assess/1'
const TS = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/

/** The steps in order, with the file each writes. posting and form are sources, commit is the timeline line. */
export const STEPS = [
  { step: 'posting', file: null, source: true },
  { step: 'form', file: 'form.md', source: true, optional: true },
  { step: 'facts', file: 'facts.json' },
  { step: 'legitimacy', file: 'legitimacy.json' },
  { step: 'second', file: 'second.json', conditional: true },
  { step: 'class', file: 'class.json' },
  { step: 'gates', file: 'gates.json' },
  { step: 'evidence', file: 'evidence.json' },
  { step: 'score', file: 'score.json' },
  { step: 'against', file: 'against.json' },
  { step: 'review', file: 'review.json', conditional: true },
  { step: 'commit', file: null },
]

export const RECORD_STEPS = STEPS.filter((s) => s.file && s.step !== 'form').map((s) => s.step)
// Plan 015 Part B: the draft and pack records are written through the same function and ledger, in their own folder.
const EXTRA = {
  'draft-plan': { file: 'plan.json', dir: 'draft', needs: ['score'] },
  'draft-company': { file: 'company.json', dir: 'draft', needs: ['draft-plan'] },
  'draft-answers': { file: 'answers.json', dir: 'draft', needs: ['draft-plan', 'draft-company'] },
  'draft-cover': { file: 'cover.json', dir: 'draft', needs: ['draft-plan', 'draft-company'] },
  'draft-outreach': { file: 'outreach.json', dir: 'draft', needs: ['draft-plan', 'draft-company'] },
  'draft-read': { file: 'read.json', dir: 'draft', needs: ['draft-plan'] },
  'draft-commit': { file: 'commit.json', dir: 'draft', needs: ['draft-plan', 'draft-company'] },
  'pack-cv': { file: 'cv-plan.json', dir: 'pack', needs: ['draft-commit'] },
  'pack-tailor': { file: 'tailor.json', dir: 'pack', needs: ['pack-cv'] },
  'pack-reword': { file: 'rewords.json', dir: 'pack', needs: ['pack-cv'] },
}
const TOOL = {
  facts: 'hj assess facts', legitimacy: 'hj assess legitimacy', second: 'hj assess second', class: 'hj assess class',
  gates: 'hj assess gates', evidence: 'hj assess evidence', score: 'hj assess score', against: 'hj assess against',
  review: 'hj assess review', 'draft-plan': 'hj draft plan', 'draft-company': 'hj draft company',
  'draft-answers': 'hj draft write', 'draft-cover': 'hj draft write', 'draft-outreach': 'hj draft write',
  'draft-read': 'hj draft read', 'draft-commit': 'hj draft commit', 'pack-cv': 'hj pack cv', 'pack-tailor': 'hj pack tailor', 'pack-reword': 'hj pack reword',
}
const NEXT = {
  posting: 'save the posting first: hj posting save <app_id> --url <url>',
  form: 'hj assess form <app_id> (optional)',
  facts: 'hj assess facts <app_id> --file <input.json>',
  legitimacy: 'hj assess legitimacy <app_id>',
  second: 'hj assess second <app_id>',
  class: 'hj assess class <app_id>',
  gates: 'hj assess gates <app_id>',
  evidence: 'hj assess evidence <app_id> --file <input.json>',
  score: 'hj assess score <app_id>',
  against: 'hj assess against <app_id> --file <input.json>',
  review: 'hj assess review <app_id>',
  commit: 'hj assess commit <app_id> --found-via <way> --model <id>',
}

const sha = (b) => createHash('sha256').update(b).digest('hex')
const assessDir = (root, appId) => join(paths(root).applications, appId, 'assess')
const stepPath = (root, appId, step) => {
  const s = STEPS.find((x) => x.step === step)
  return s?.file ? join(assessDir(root, appId), s.file) : null
}
const readText = (file) => (existsSync(file) ? readFileSync(file, 'utf8') : null)
const readJson = (file) => {
  try { return { record: JSON.parse(readText(file)), error: null } } catch (err) { return { record: null, error: err.message } }
}

/** SHA-256 of the saved posting's bytes, or null when it has none. */
export function postingSha(root, appId) {
  const file = join(paths(root).applications, appId, 'posting.md')
  return existsSync(file) ? sha(readFileSync(file)) : null
}

/** The ledger's lines for one role, in order. Only writeRecord appends to it. */
export function ledger(root, appId) {
  const file = join(assessDir(root, appId), 'ledger.jsonl')
  if (!existsSync(file)) return []
  const out = []
  for (const line of readText(file).split('\n')) {
    if (!line.trim()) continue
    try {
      const e = JSON.parse(line)
      if (e && typeof e === 'object' && typeof e.sha === 'string') out.push(e)
    } catch { /* a hand-written line that is not JSON is not a ledger entry */ }
  }
  return out
}

/** The hj version plus the first 12 characters of the SHA-256 over the assess modules, in file-name order. */
export function toolVersion() {
  const pkg = JSON.parse(readFileSync(join(HJ_ROOT, 'package.json'), 'utf8'))
  const files = readdirSync(HERE).filter((f) => f.endsWith('.mjs')).sort()
  const h = createHash('sha256')
  for (const f of files) h.update(f).update('\0').update(readFileSync(join(HERE, f)))
  return pkg.version + '+' + h.digest('hex').slice(0, 12)
}

function info(root, appId) {
  const posting = postingSha(root, appId)
  const recs = {}
  for (const s of STEPS) {
    if (!s.file || s.step === 'form') continue
    const file = stepPath(root, appId, s.step)
    if (!existsSync(file)) { recs[s.step] = { file, exists: false, sha: null, record: null, error: null }; continue }
    let bytes
    try { bytes = readFileSync(file) } catch (err) { recs[s.step] = { file, exists: true, sha: null, record: null, error: err.message }; continue }
    const parsed = readJson(file)
    recs[s.step] = { file, exists: true, sha: sha(bytes), record: parsed.record, error: parsed.error }
  }
  const formFile = stepPath(root, appId, 'form')
  const form = existsSync(formFile) ? { file: formFile, sha: sha(readFileSync(formFile)), text: readText(formFile) } : null
  return { posting, recs, form }
}

const factsNeedsSecond = (recs) => Array.isArray(recs.facts?.record?.data?.needs_second) && recs.facts.record.data.needs_second.length > 0
const scoreNeedsReview = (recs) => recs.score?.record?.data?.review_required === true

/** The steps a step is built from, for its after envelope, in a stable order. */
export function sourcesOf(step, roots) {
  const r = roots.recs
  switch (step) {
    case 'form': return ['posting']
    case 'facts': return roots.form ? ['posting', 'form'] : ['posting']
    case 'legitimacy': return ['facts']
    case 'second': return ['facts']
    case 'class': return ['facts', 'legitimacy', ...(factsNeedsSecond(r) ? ['second'] : [])]
    case 'gates': return ['facts', 'class']
    case 'evidence': return ['facts', 'class', 'gates']
    case 'score': return ['posting', 'facts', 'legitimacy', ...(factsNeedsSecond(r) ? ['second'] : []), 'class', 'gates', 'evidence']
    case 'against': return ['score']
    case 'review': return ['score', 'against']
    case 'commit': return ['posting', 'facts', 'legitimacy', ...(factsNeedsSecond(r) ? ['second'] : []), 'class', 'gates', 'evidence', 'score', 'against', ...(scoreNeedsReview(r) ? ['review'] : [])]
    case 'draft-plan': return ['score']
    case 'draft-company': return ['draft-plan']
    case 'draft-answers': case 'draft-cover': case 'draft-outreach': return ['draft-plan', 'draft-company']
    case 'draft-read': return ['draft-plan']
    case 'draft-commit': return ['draft-plan', 'draft-company']
    case 'pack-cv': return ['draft-commit']
    case 'pack-tailor': return ['pack-cv']
    case 'pack-reword': return ['pack-cv']
    default: return []
  }
}

/** The hash a source step stands for now: the posting, the form, or one record's bytes. */
function sourceHash(step, roots) {
  if (step === 'posting') return roots.posting
  if (step === 'form') return roots.form?.sha ?? null
  return roots.recs[step]?.sha ?? null
}

function required(step, roots) {
  if (step === 'form') return false
  if (step === 'second') return factsNeedsSecond(roots.recs)
  if (step === 'review') return scoreNeedsReview(roots.recs)
  return true
}

/**
 * Every step and its state. Each step: { step, state, sha, file, needs, reason }. States: ok, missing, stale, unlogged,
 * optional, not-asked, broken. next is the first required step that is not ok, or null.
 */
/** SHA-256 of the ledger's lines in order, so a line names the exact chain it came from. */
export function assessSha(root, appId) {
  // The assess chain only: draft and pack records share the ledger but do not change the assessment the line came from.
  return createHash('sha256').update(ledger(root, appId).filter((l) => RECORD_STEPS.includes(l.step)).map((l) => JSON.stringify(l)).join('\n')).digest('hex')
}

export function readChain(root, appId) {
  const roots = info(root, appId)
  const led = ledger(root, appId)
  const steps = []
  const states = {}
  for (const s of STEPS) {
    const needs = sourcesOf(s.step, roots)
    if (s.step === 'posting') {
      steps.push({ step: s.step, state: roots.posting ? 'ok' : 'missing', sha: roots.posting, file: join(paths(root).applications, appId, 'posting.md'), needs, reason: roots.posting ? null : 'the posting has not been saved' })
      continue
    }
    if (s.step === 'form') {
      steps.push({ step: s.step, state: roots.form ? 'ok' : 'optional', sha: roots.form?.sha ?? null, file: stepPath(root, appId, 'form'), needs, reason: roots.form ? null : 'no application form was read' })
      continue
    }
    if (s.step === 'commit') {
      // The line is the record. A line from the chain names the ledger it came from; the owner's own line is his word.
      let lines = []
      try { lines = effective(readTimeline(paths(root).timeline).events).filter((e) => e.app_id === appId && e.event === 'role/scored') } catch { /* no timeline yet */ }
      const line = lines.at(-1)
      if (!line) {
        steps.push({ step: s.step, state: 'missing', sha: null, file: paths(root).timeline, needs, reason: 'no role/scored line has been written from the chain' })
        continue
      }
      if (line.by === 'owner' || line.override === true) {
        steps.push({ step: s.step, state: 'ok', sha: line.assess_sha ?? null, file: paths(root).timeline, needs, reason: null })
        continue
      }
      const sha = assessSha(root, appId)
      if (line.assess_sha === sha) {
        steps.push({ step: s.step, state: 'ok', sha, file: paths(root).timeline, needs, reason: null })
      } else {
        steps.push({ step: s.step, state: 'stale', sha: line.assess_sha ?? null, file: paths(root).timeline, needs, reason: 'the chain changed since the role/scored line; run hj assess commit again' })
      }
      continue
    }
    const x = roots.recs[s.step]
    if (!x?.exists) {
      const want = required(s.step, roots)
      states[s.step] = want ? 'missing' : 'not-asked'
      steps.push({ step: s.step, state: want ? 'missing' : 'not-asked', sha: null, file: x?.file ?? stepPath(root, appId, s.step), needs, reason: want ? 'it has not been written' : 'nothing asks for it' })
      continue
    }
    if (x.error || !x.record) {
      states[s.step] = 'broken'
      steps.push({ step: s.step, state: 'broken', sha: x.sha, file: x.file, needs, reason: 'it is not valid JSON: ' + x.error })
      continue
    }
    let reason = null
    if (x.record.model_revision !== undefined && x.record.model_revision !== modelRevision(root)) reason = 'the applicant model changed since this step was written; redo it'
    if (!reason && x.record.posting_sha !== roots.posting) reason = roots.posting ? 'the posting changed' : 'the posting is missing'
    if (!reason) {
      for (const [dep, was] of Object.entries(x.record.after ?? {})) {
        const now = sourceHash(dep, roots)
        if (now !== was) { reason = now ? dep + ' changed' : dep + ' is missing'; break }
        if (states[dep] && !['ok', 'optional', 'not-asked'].includes(states[dep])) { reason = dep + ' is ' + states[dep]; break }
      }
    }
    if (reason) { states[s.step] = 'stale'; steps.push({ step: s.step, state: 'stale', sha: x.sha, file: x.file, needs, reason }); continue }
    if (!led.some((e) => e.sha === x.sha && e.step === s.step)) {
      states[s.step] = 'unlogged'
      steps.push({ step: s.step, state: 'unlogged', sha: x.sha, file: x.file, needs, reason: 'its hash is not in assess/ledger.jsonl, so it was written by hand' })
      continue
    }
    states[s.step] = 'ok'
    steps.push({ step: s.step, state: 'ok', sha: x.sha, file: x.file, needs, reason: null })
  }
  const next = steps.find((s) => !['ok', 'optional', 'not-asked'].includes(s.state) && required(s.step, roots))?.step ?? null
  return {
    app_id: appId, schema: SCHEMA, folder: assessDir(root, appId), posting_sha: roots.posting,
    posting_ok: Boolean(roots.posting), steps, next, ok: next === null,
  }
}

/** The step named, refused with its state when it is not ok. Optional steps that were not asked for are allowed. */
export function requireStep(chain, step) {
  const s = chain.steps.find((x) => x.step === step)
  if (!s) throw new Error('hj assess: ' + step + ' is not a step')
  if (s.state === 'ok' || s.state === 'optional' || s.state === 'not-asked') return s
  const more = s.state === 'stale' ? '; run hj assess ' + step + ' again' : ''
  throw new Error('hj assess: ' + step + ' is ' + s.state + ': ' + (s.reason ?? 'it cannot be used') + more)
}

/**
 * Writes one record and appends its hash to the ledger, under the role's lock. Every step it is built from must be ok
 * first. Returns { file, sha, record, dry_run }.
 */
export function writeRecord(root, appId, step, data, { by = 'agent', model = null, ts = null, dryRun = false } = {}) {
  if (!/^\d{4}-\d{2}-\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(String(appId ?? ''))) throw new Error('hj assess: app_id must look like YYYY-MM-DD-company-role')
  if (!RECORD_STEPS.includes(step) && !EXTRA[step]) throw new Error('hj assess: "' + step + '" is not a step that writes a record (the steps are ' + RECORD_STEPS.join(', ') + ')')
  if (!['agent', 'owner'].includes(by)) throw new Error('hj assess: by must be "agent" or "owner"')
  if (!model || !String(model).trim()) throw new Error('hj assess: a model is needed (or "owner")')
  const stamp = ts ?? new Date().toISOString().replace(/\.\d{3}Z$/, 'Z')
  if (!TS.test(stamp)) throw new Error('hj assess: ts must be a UTC time like 2026-12-11T18:00:00Z, got "' + stamp + '"')
  const roots = info(root, appId)
  const chain = readChain(root, appId)
  if (step === 'second' && !factsNeedsSecond(roots.recs)) throw new Error('hj assess second: the facts do not ask for a second reader')
  if (step === 'review' && !scoreNeedsReview(roots.recs)) throw new Error('hj assess review: the score does not ask for a review')
  for (const dep of sourcesOf(step, roots)) {
    const s = EXTRA[dep] ? readExtra(root, appId, dep) : chain.steps.find((x) => x.step === dep)
    if (!s || !['ok', 'optional', 'not-asked'].includes(s.state)) {
      throw new Error('hj assess ' + step + ': ' + dep + ' is ' + (s?.state ?? 'missing') + ': ' + (s?.reason ?? 'write it first') + '; write ' + dep + ' first')
    }
  }
  const poster = roots.posting
  if (!poster) throw new Error('hj assess: the posting has not been saved; save it first (hj posting save)')
  const after = {}
  for (const dep of sourcesOf(step, roots)) after[dep] = EXTRA[dep] ? extraHash(root, appId, dep) : sourceHash(dep, roots)
  const binding = modelFingerprint(root)
  const record = {
    schema: SCHEMA,
    model_revision: binding.model_revision,
    evidence_sha: binding.evidence_sha,
    app_id: appId,
    step,
    posting_sha: poster,
    after,
    tool: TOOL[step] ?? ('hj assess ' + step),
    tool_version: toolVersion(root),
    by,
    model,
    ts: stamp,
    data,
  }
  const dir = EXTRA[step] ? join(paths(root).applications, appId, EXTRA[step].dir) : assessDir(root, appId)
  const file = EXTRA[step] ? join(dir, EXTRA[step].file) : stepPath(root, appId, step)
  const text = JSON.stringify(record, null, 2) + '\n'
  const hash = sha(Buffer.from(text, 'utf8'))
  if (dryRun) return { file, sha: hash, record, dry_run: true }
  mkdirSync(dir, { recursive: true })
  mkdirSync(assessDir(root, appId), { recursive: true })
  withLock(join(assessDir(root, appId), 'ledger.jsonl'), () => {
    writeFileSync(file, text)
    writeFileSync(join(assessDir(root, appId), 'ledger.jsonl'), JSON.stringify({ ts: stamp, step, sha: hash, by, model }) + '\n', { flag: 'a' })
  })
  return { file, sha: hash, record, dry_run: false }
}

/** The current hash of a draft or pack record, for the after check of the next one. */
function extraHash(root, appId, step) {
  const spec = EXTRA[step]
  const file = join(paths(root).applications, appId, spec.dir, spec.file)
  return existsSync(file) ? sha(readFileSync(file)) : null
}

/** A draft or pack record: { step, state, sha, file, record }. States as in readChain. */
export function readExtra(root, appId, step) {
  const spec = EXTRA[step]
  if (!spec) throw new Error('hj assess: ' + step + ' is not a draft or pack record')
  const file = join(paths(root).applications, appId, spec.dir, spec.file)
  if (!existsSync(file)) return { step, state: 'missing', sha: null, file, record: null }
  const bytes = readFileSync(file)
  const hash = sha(bytes)
  let record = null
  try { record = JSON.parse(bytes) } catch { return { step, state: 'broken', sha: hash, file, record: null } }
  const chain = readChain(root, appId)
  for (const dep of spec.needs) {
    const current = EXTRA[dep] ? extraHash(root, appId, dep) : chain.steps.find((x) => x.step === dep)?.sha ?? null
    if (record.after?.[dep] !== current) return { step, state: 'stale', sha: hash, file, record }
  }
  if (!ledger(root, appId).some((e) => e.sha === hash && e.step === step)) return { step, state: 'unlogged', sha: hash, file, record }
  return { step, state: 'ok', sha: hash, file, record }
}

export function requireExtra(root, appId, step) {
  const s = readExtra(root, appId, step)
  if (s.state !== 'ok') throw new Error('hj assess: ' + step + ' is ' + s.state + '; run ' + step.replace(/-/g, ' ') + ' again')
  return s
}

/** The chain as lines for the command line. */
export function asChainText(chain) {
  const short = (h) => (h ? h.slice(0, 12) : '-')
  const lines = [chain.app_id + ': ' + (chain.ok ? 'the chain is complete' : 'next ' + chain.next)]
  for (const s of chain.steps) {
    lines.push(s.step.padEnd(11) + ' ' + s.state.padEnd(10) + ' ' + short(s.sha) + (s.reason ? '  ' + s.reason : ''))
  }
  if (chain.next) lines.push('next: ' + chain.next + '  (' + (NEXT[chain.next] ?? 'see hj assess') + ')')
  return lines.join('\n')
}

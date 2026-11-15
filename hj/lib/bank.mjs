// hj bank seen: write how a form's questions were answered into the answer bank (owner, 2026-11-05: the bank
// "fails to mention it mightve been a dropdown with different options and we chose to add in the best option";
// built 2026-11-14). Each answered field becomes one occurrence on its bank entry: the role, the date, the site,
// the question as the form worded it, the kind of field, the options the form offered, the answer given, whether
// it was typed or picked, and who decided it. The fields come from the role's fill record, or are passed in.
//
// It never invents an entry: a question the bank does not know is returned as unmatched for the agent to add.
// An owner_only answer is recorded as met but its value is not stored (the bank's never_store rule).
import { existsSync, readFileSync, writeFileSync, renameSync } from 'node:fs'
import { join } from 'node:path'
import { withLock } from './lock.mjs'
import { display, paths } from './root.mjs'
import { answer } from './answer.mjs'
import { readFill, normaliseFields } from './fill.mjs'
import { loadModel } from './model.mjs'
import { redact } from '../../model/lib/bank.mjs'

const APP_ID = /^\d{4}-\d{2}-\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*$/

const readBank = (file) => JSON.parse(readFileSync(file, 'utf8').replace(/^﻿/, ''))

/** Old bank ids (f01, then form.pay.01) to the question ids they became, from model/renames.json when there is one. */
function oldBankIds(root) {
  const file = join(paths(root).root, 'model', 'renames.json')
  if (!existsSync(file)) return {}
  const r = JSON.parse(readFileSync(file, 'utf8'))
  const toQ = r.bank_to_questions ?? {}
  const out = {}
  for (const [old, mid] of Object.entries(r.bank ?? {})) out[old] = (toQ[mid] ?? [mid]).join(' or ')
  for (const [mid, q] of Object.entries(toQ)) out[mid] = q.join(' or ')
  return out
}

/**
 * Records one role's answered fields in the bank. Options: appId (required), fields (instead of the fill
 * record), site (with fields), now, dryRun. Returns { file, recorded, already, skipped, unmatched, revision, dry_run }.
 */
export function recordSeen(root, { appId, fields = null, site = null, now = new Date(), dryRun = false } = {}) {
  if (typeof appId !== 'string' || !APP_ID.test(appId.trim())) throw new Error(`bank seen: app_id must look like YYYY-MM-DD-company-role, got "${appId ?? ''}"`)
  const app = appId.trim()
  let source = null
  if (fields) {
    if (!Array.isArray(fields)) throw new Error('bank seen: fields must be a list')
    // The same checks as a fill record, so given_as is worked out the same way.
    source = { fields: normaliseFields(fields.map((f, i) => (f && typeof f === 'object' ? f : (() => { throw new Error(`bank seen: field ${i + 1} must be an object with a label`) })()))), site, date: now.toISOString().slice(0, 10) }
  } else {
    const fill = readFill(root, app)
    if (!fill) throw new Error(`bank seen: no fill record for ${app}; record the fill first, or pass the fields`)
    source = { fields: fill.fields, site: fill.site, date: String(fill.filled_at).slice(0, 10) }
  }
  if (!Array.isArray(source.fields)) throw new Error('bank seen: fields must be a list')

  const file = paths(root).bank
  // The person's private values are never stored in the bank: a given answer that holds one names its path.
  let model = null
  try { model = loadModel(root) } catch { /* no built model: nothing to redact against */ }
  const keep = (v) => (model ? redact(v, model) : v)
  const run = () => {
    const bank = readBank(file)
    const byId = new Map(bank.entries.map((e) => [e.id, e]))
    const recorded = [], already = [], skipped = [], unmatched = []
    const plan = []
    for (const f of source.fields) {
      const question = String(f.label ?? '').trim()
      if (!question) continue
      if (f.kind === 'file') { skipped.push({ question, reason: 'an upload, not a bank question' }); continue }
      let entry = null
      if (f.bank) {
        entry = byId.get(f.bank)
        if (!entry) {
          const now = oldBankIds(root)[f.bank]
          throw new Error(now
            ? `bank seen: "${question}" names bank entry ${f.bank}; ${f.bank} is an old id: it is now ${now} (model/renames.json)`
            : `bank seen: "${question}" names bank entry ${f.bank}, but there is no bank entry ${f.bank}`)
        }
      } else {
        const best = answer(bank, question, Array.isArray(f.options) ? f.options : []).best
        entry = best ? byId.get(best.id) : null
      }
      if (!entry) { unmatched.push({ question, kind: f.kind ?? null, options: f.options ?? null, given: f.value ?? null }); continue }
      if ((entry.occurrences ?? []).some((o) => o.app_id === app && o.question === question)) { already.push({ id: entry.id, question }); continue }
      plan.push([entry, {
        app_id: app, date: source.date, site: source.site ?? null, question,
        kind: f.kind ?? null, options: f.options ?? null,
        given: entry.autonomy === 'owner_only' ? null : keep(f.value ?? null),
        given_as: f.given_as ?? null, by: f.by ?? null,
      }])
      recorded.push({ id: entry.id, question })
    }
    let revision = bank.revision
    if (plan.length && !dryRun) {
      for (const [entry, occ] of plan) {
        (entry.occurrences ??= []).push(occ)
        entry.seen_in ??= []
        if (!entry.seen_in.includes(app)) entry.seen_in.push(app)
      }
      revision = (Number(bank.revision) || 0) + 1
      bank.revision = revision
      bank.as_of = now.toISOString().slice(0, 10)
      ;(bank.change_log ??= []).push({ revision, date: bank.as_of, summary: `${app}: ${plan.length} answers recorded as given on the form (hj bank seen): question, kind, options, answer, typed or picked, and who decided.` })
      // Whole file under the lock, so another agent's write is never half-overwritten.
      const temp = `${file}.${process.pid}.tmp`
      writeFileSync(temp, JSON.stringify(bank, null, 2) + '\n')
      renameSync(temp, file)
    }
    return { file: display(root, file), recorded, already, skipped, unmatched, revision, dry_run: dryRun ? true : undefined }
  }
  return dryRun ? run() : withLock(file, run)
}

// A fill record (Plan 008 slice 2): one fill.json per role, in the role's application folder,
// so a form filled before a restart comes back in one step instead of a rebuild.
//
// It records what went into a form and nothing else: no browser, no submit, no timeline line,
// nothing in logs/. Personal values stay in the application folder, where SEND.md already
// keeps them. A role the owner has sent is refused: a fill record is for a form still open.
import { existsSync, readFileSync, writeFileSync, renameSync } from 'node:fs'
import { withLock } from './lock.mjs'
import { join } from 'node:path'
import { display, paths } from './root.mjs'
import { readTimeline, effective } from './timeline.mjs'

export const FILL_SCHEMA = 'hax.fill/1'
const APP_ID = /^\d{4}-\d{2}-\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*$/
const CLAIM_TAG = /<!--\s*claims:[^>]*-->/g

/** The record's path, whether or not it exists yet. */
export const fillPath = (root, appId) => join(paths(root).applications, appId, 'fill.json')

const isText = (v) => typeof v === 'string' && v.trim() !== ''
// Claim tags never reach the file (proof item 4). Only spaces around a removed tag are
// squeezed: a newline in a textarea answer is part of what was filled.
const clean = (v) => String(v).replace(CLAIM_TAG, '').replace(/[ \t]{2,}/g, ' ').trim()

/** The latest timeline event for a role: ties go to the later line, as hj timeline status does. */
function latestEvent(events, appId) {
  let last = null
  for (const e of events) {
    if (e.app_id !== appId) continue
    if (!last || e.ts >= last.ts) last = e
  }
  return last ? { event: last.event, ts: last.ts } : null
}

// How a field was answered (owner, 2026-11-05: the bank must show whether an answer was typed or picked
// from the form's options, and which options there were). Optional per field; a plain label=value field
// keeps its old shape.
export const KINDS = ['text', 'textarea', 'number', 'date', 'email', 'phone', 'url', 'choice', 'yes_no', 'checkbox', 'file']
export const GIVEN_AS = ['typed', 'picked', 'ticked', 'uploaded', 'left_blank']
const PROVENANCE = ['kind', 'options', 'given_as', 'bank', 'by']

function provenance(f, label, value, i) {
  if (!PROVENANCE.some((k) => f[k] !== undefined && f[k] !== null)) return {}
  const where = `fill record: field ${i + 1} ("${label}")`
  const out = {}
  if (f.kind != null) {
    if (!KINDS.includes(f.kind)) throw new Error(`${where}: kind must be one of ${KINDS.join(', ')}, got "${f.kind}"`)
    out.kind = f.kind
  }
  if (f.options != null) {
    if (!Array.isArray(f.options) || !f.options.length) throw new Error(`${where}: options must be the list the form offered`)
    out.options = f.options.map((o) => clean(o))
    if (out.kind !== 'checkbox' && value !== '' && !out.options.includes(value)) {
      throw new Error(`${where}: "${value}" is not one of the options the form offered (${out.options.join(' / ')})`)
    }
  }
  const derived = value === '' ? 'left_blank' : out.kind === 'file' ? 'uploaded' : out.kind === 'checkbox' ? 'ticked' : out.options ? 'picked' : 'typed'
  out.given_as = f.given_as ?? derived
  if (!GIVEN_AS.includes(out.given_as)) throw new Error(`${where}: given_as must be one of ${GIVEN_AS.join(', ')}`)
  if (f.bank != null) out.bank = String(f.bank).trim()
  out.by = f.by ?? 'agent'
  if (!['agent', 'owner'].includes(out.by)) throw new Error(`${where}: by must be agent or owner (who decided the answer)`)
  return out
}

/** Fields as given to fill record, checked and with given_as worked out (hj bank seen uses it too). */
export const normaliseFields = (fields) => fields.map(asField)

/** A field as the caller gives it: "label=value", or { label, value, kind?, options?, given_as?, bank?, by? }. */
function asField(f, i) {
  let label, value
  if (f && typeof f === 'object' && !Array.isArray(f)) {
    label = clean(f.label ?? ''); value = clean(f.value ?? '')
    if (!label) throw new Error(`fill record: field ${i + 1} needs a label; the form's own label is what a refill looks for`)
    return { label, value, ...provenance(f, label, value, i) }
  } else if (typeof f === 'string') {
    const eq = f.indexOf('=')
    if (eq < 0) throw new Error(`fill record: field ${i + 1} must be label=value, got "${f}"`)
    label = f.slice(0, eq); value = f.slice(eq + 1)
  } else throw new Error(`fill record: field ${i + 1} must be label=value, got ${JSON.stringify(f)}`)
  label = clean(label ?? '')
  if (!label) throw new Error(`fill record: field ${i + 1} needs a label; the form's own label is what a refill looks for`)
  return { label, value: clean(value ?? '') }
}

/**
 * Writes the fill record for one role. Required: appId and url. Everything else is recorded
 * when given and null when not, so the shape is the same for every role. With dryRun it
 * returns the record and writes nothing.
 */
export function recordFill(root, { appId, url, pageTitle = null, site = null, skill = null, skillVersion = null, fields = [], declarations = null, now = new Date(), dryRun = false } = {}) {
  if (!isText(appId)) throw new Error('fill record: app_id is required: which role is this form for?')
  const app = appId.trim()
  if (!APP_ID.test(app)) throw new Error(`fill record: app_id must look like YYYY-MM-DD-company-role (lower case, hyphens), got "${app}"`)
  if (!isText(url)) throw new Error('fill record: url is required: the apply page this form was filled on')
  const link = url.trim()
  if (!/^https?:\/\//i.test(link)) throw new Error(`fill record: url must be an http or https address, got "${link}"`)

  const person = paths(root)
  const folder = join(person.applications, app)
  if (!existsSync(folder)) throw new Error(`fill record: no folder for ${app} in the applications folder; a fill record lives with its role`)

  const events = effective(readTimeline(person.timeline).events)
  const latest = latestEvent(events, app)
  if (latest?.event === 'application/submitted') {
    throw new Error(`fill record: ${app} was already submitted on ${latest.ts.slice(0, 10)}; a fill record is for a form still open`)
  }

  const cleanFields = fields.map(asField)
  const seen = new Set()
  for (const f of cleanFields) {
    if (seen.has(f.label)) throw new Error(`fill record: two fields share the label "${f.label}"; a refill would not know which to use`)
    seen.add(f.label)
  }

  const record = {
    schema: FILL_SCHEMA,
    app_id: app,
    url: link,
    page_title: isText(pageTitle) ? pageTitle.trim() : null,
    site: isText(site) ? site.trim() : null,
    skill: isText(skill) ? skill.trim() : null,
    skill_version: isText(skillVersion) ? skillVersion.trim() : null,
    filled_at: now.toISOString().replace(/\.\d{3}Z$/, 'Z'),
    timeline_event: latest,
    fields: cleanFields,
    ...(declarations ? { declarations } : {}),
  }

  const file = fillPath(root, app)
  // Written whole under a lock, so a second agent filling the same role cannot leave half a file.
  if (!dryRun) {
    withLock(file, () => {
      const temp = `${file}.${process.pid}.tmp`
      writeFileSync(temp, JSON.stringify(record, null, 2) + '\n')
      renameSync(temp, file)
    })
  }
  return { file: display(root, file), record, dry_run: dryRun ? true : undefined }
}

/** The recorded fill for a role, or null. A broken file throws, so a caller can say so. */
export function readFill(root, appId) {
  const file = fillPath(root, appId)
  if (!existsSync(file)) return null
  let raw
  try { raw = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, '')) } catch (err) { throw new Error(`${display(root, file)} is not valid JSON: ${err.message}`) }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error(`${display(root, file)} is not a JSON object`)
  if (raw.schema !== FILL_SCHEMA) throw new Error(`${display(root, file)} has schema ${JSON.stringify(raw.schema)}, not ${FILL_SCHEMA}`)
  return raw
}

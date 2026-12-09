// Plan 029 slice 3: the model as the Profile will draw it, and where a fact went. Read-only.
//
// viewModel(root)  the seven audit blocks, each as a section of facts in the person's words
// whereFact(root, path)  one fact's history, and the files and sent applications that rested on it
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { loadModel } from './model.mjs'
import { modelAudit } from './modelaudit.mjs'
import { metaOf, resolve } from '../model/lib/objects.mjs'
import { citedBy } from '../model/lib/cited.mjs'
import { paths } from './root.mjs'

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const isText = (v) => typeof v === 'string' && v.trim() !== ''
const last = (s) => String(s).split(/[./#]/).filter(Boolean).at(-1) ?? String(s)
const words = (s) => String(s).replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
const day = (s) => {
  const d = new Date(`${String(s).slice(0, 10)}T00:00:00Z`)
  return Number.isNaN(d.getTime()) ? String(s) : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

const TITLE = {
  identity: 'Who you are', eligibility: 'What you can take on', preferences: 'What you will accept',
  evidence: 'What you have done', direction: 'What you are going for', gaps: 'What is missing', proof: 'Where it came from',
}
const WHY = {
  identity: 'who the person is and how to reach them', eligibility: 'right to work and when they can start',
  preferences: 'where, what pay and what contract', evidence: 'what the person has done and can show',
  direction: 'what they are going for, as profiles and their own words', gaps: 'what is missing, named',
  proof: 'where each fact came from',
}
const MEANING = {
  usable: 'Used when it is relevant.',
  qualify_if_used: 'Use only with its qualifier.',
  form_only: 'Only on forms that ask.',
  history_only: 'Past only; never used as current.',
  confirm_first: 'Ask you before using it.',
  unresolved: 'Not settled yet.',
  unknown: 'Unknown.',
}
const SECTION_TYPE = {
  'person/identity': 'identity', 'person/contact': 'identity',
  'person/right-to-work': 'eligibility', 'person/availability': 'eligibility',
  preference: 'preferences', experience: 'evidence', education: 'evidence', project: 'evidence',
  achievement: 'evidence', skill: 'evidence', view: 'direction', gap: 'gaps', source: 'proof',
}
const typeOf = (id) => String(id).split('/')[0]

function show(v) {
  if (v === null || v === undefined || v === '') return 'None'
  if (Array.isArray(v)) return v.length ? v.map((x) => (isObj(x) ? Object.entries(x).map(([k, y]) => `${words(k)}: ${show(y)}`).join(' · ') : show(x))).join(', ') : 'None'
  if (isObj(v)) return Object.entries(v).map(([k, y]) => `${words(k)}: ${show(y)}`).join(' · ')
  if (typeof v === 'boolean') return v ? 'Yes' : 'No'
  return String(v)
}

function sourceText(root, model, source) {
  if (!isText(source)) return null
  const o = model.objects?.[source]
  const v = o?.values ?? {}
  const who = /^source\/owner/.test(source) ? 'You told Hax' : /^source\/(cv|document|reference|decisions)/.test(source) ? 'A document' : (v.where || o?.values?.summary || 'A source')
  const when = isText(v.date) ? day(v.date) : ''
  return when ? `${who}, ${when}` : who
}

function objectLabel(o) {
  const v = o?.values ?? {}
  const id = o?.id ?? ''
  const byType = {
    experience: v.title || v.employer, project: v.name, achievement: v.what, skill: v.name,
    education: v.institution || v.qualification, view: v.topic, gap: v.what, source: v.summary,
  }
  return byType[typeOf(id)] || words(last(id))
}

function objectDisplay(id, o) {
  const v = o?.values ?? {}
  const t = typeOf(id)
  if (t === 'experience') return [v.title, v.employer && `at ${v.employer}`, [v.start, v.end].filter(Boolean).join(' to '), v.summary].filter(Boolean).join(' · ')
  if (t === 'project') return [v.name, v.summary || v.description].filter(Boolean).join(' · ')
  if (t === 'achievement') return [v.what, v.detail || v.summary, Array.isArray(v.details) ? `${v.details.length} detail${v.details.length === 1 ? '' : 's'}` : null].filter(Boolean).join(' · ')
  if (t === 'skill') return [v.name, v.level, v.years ? `${v.years} years` : null].filter(Boolean).join(' · ')
  if (t === 'education') return [v.qualification, v.subject, v.institution, [v.start, v.end].filter(Boolean).join(' to ')].filter(Boolean).join(' · ')
  if (t === 'view') return [v.topic, v.statement].filter(Boolean).join(' · ')
  if (t === 'gap') return [v.what, v.kind].filter(Boolean).join(' · ')
  if (t === 'source') return [v.summary, v.where, v.date && day(v.date)].filter(Boolean).join(' · ')
  return show(v)
}

function changeOf(o, field) {
  const list = Array.isArray(o?.history) ? o.history : []
  const hits = list.filter((h) => !field || h.field === field)
  const h = hits.at(-1) ?? list.at(-1)
  return h ? { on: h.on, why: h.why ?? null, was: h.was, now: h.now } : null
}

function factsFor(root, model, block) {
  const entries = Object.entries(model.objects ?? {}).filter(([id]) => SECTION_TYPE[id] === block || SECTION_TYPE[typeOf(id)] === block)
  const out = []
  for (const [id, o] of entries) {
    const t = typeOf(id)
    const fields = t === 'person' || t === 'preference'
    if (fields) {
      for (const [field, value] of Object.entries(o.values ?? {})) {
        if (value === undefined) continue
        const meta = metaOf(o, field)
        const path = `${id}.${field}`
        out.push({
          path, label: words(field), value, display: show(value), status: meta.status ?? 'unresolved', usage: meta.usage ?? 'unresolved',
          meaning: MEANING[meta.usage] ?? MEANING.unresolved, source: sourceText(root, model, meta.source), changed: changeOf(o, field),
        })
      }
    } else {
      const meta = o.meta?.default ?? {}
      out.push({
        path: id, label: objectLabel(o), value: o.values ?? {}, display: objectDisplay(id, o), status: meta.status ?? 'unresolved', usage: meta.usage ?? 'unresolved',
        meaning: MEANING[meta.usage] ?? MEANING.unresolved, source: sourceText(root, model, meta.source), changed: changeOf(o),
      })
    }
  }
  return out
}

export function viewModel(root) {
  const model = loadModel(root)
  const audit = modelAudit(root)
  return {
    revision: model.revision,
    as_of: model.as_of ?? null,
    about: model.about ?? null,
    sections: audit.blocks.map((b) => ({
      id: b.block, title: TITLE[b.block] ?? words(b.block), why: WHY[b.block] ?? b.why, state: b.state, facts: factsFor(root, model, b.block),
    })),
  }
}

function changes(root) {
  const f = join(root, 'model', 'CHANGES.jsonl')
  if (!existsSync(f)) return []
  const out = []
  for (const line of readFileSync(f, 'utf8').split('\n')) {
    if (!line.trim()) continue
    try { const e = JSON.parse(line); if (e && Array.isArray(e.paths)) out.push(e) } catch { /* the model check names bad lines */ }
  }
  return out
}

export function whereFact(root, path) {
  const model = loadModel(root)
  const r = resolve(model, path)
  if (!r.ok) throw new Error(`hj model where: ${r.error}`)
  const o = r.object
  const label = r.kind === 'object' ? objectLabel(o) : words(r.field ?? last(path))
  const value = r.value
  const hist = []
  const byDate = new Map()
  for (const c of changes(root)) {
    if (!c.paths.some((p) => p === r.id || p === path || p.startsWith(`${r.id}.`))) continue
    byDate.set(`${c.date}|${c.revision}`, c)
  }
  const objectHistory = Array.isArray(o.history) ? o.history : []
  for (const h of objectHistory) {
    if (r.kind !== 'object' && h.field && h.field !== r.field) continue
    const c = [...byDate.values()].filter((x) => x.date === h.on).at(-1)
    hist.push({ revision: c?.revision ?? null, at: h.on, by: h.source ?? 'model', from: h.was ?? null, to: h.now ?? null, why: h.why ?? null })
  }
  for (const c of byDate.values()) {
    if (hist.some((h) => h.at === c.date && h.why === c.why)) continue
    hist.push({ revision: c.revision ?? null, at: c.date, by: c.source ?? 'model', from: null, to: r.kind === 'object' ? undefined : value, why: c.why ?? null })
  }
  hist.sort((a, b) => String(a.at).localeCompare(String(b.at)) || (a.revision ?? 0) - (b.revision ?? 0))
  const sentAt = new Map()
  const timeline = paths(root).timeline
  if (existsSync(timeline)) {
    for (const line of readFileSync(timeline, 'utf8').split('\n')) {
      if (!line.trim()) continue
      try { const e = JSON.parse(line); if (e.event === 'application/submitted' && e.app_id) sentAt.set(e.app_id, e.submitted_at ?? e.ts ?? null) } catch { /* timeline check names bad lines */ }
    }
  }
  const went = citedBy(root, path).map((h) => {
    const kind = h.file.endsWith('fill.json') ? 'form' : /\/cv\//.test(h.file) ? 'cv' : /outreach/.test(h.file) ? 'message' : /surfaces/.test(h.file) ? 'public' : 'paper'
    return { file: h.file, app_id: h.app_id, kind, label: h.app_id ? h.app_id.replace(/^\d{4}-\d{2}-\d{2}-/, '').replace(/-/g, ' ') : last(h.file), sent: Boolean(h.sent), at: h.app_id ? sentAt.get(h.app_id) ?? null : null }
  })
  return { path, label, value, display: show(value), history: hist, went }
}

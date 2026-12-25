// Plan 047 S4: when each fact was last confirmed, and what would change it. Hax checks a fact that may have moved before
// using it, rather than finding out from a wrong form. Read-only.
import { loadModel } from './model.mjs'
import { linkedPages } from './ownpage.mjs'
import { waitingOldCopies } from './oldcopies.mjs'

const DAY = 864e5
const has = (v) => v !== null && v !== undefined && v !== '' && !(Array.isArray(v) && !v.length)
// The days are a first guess, to be corrected by use. null: rarely changes, so it is left alone unless something disagrees.
const RULES = [
  { test: /^person\/availability\./, days: 30, changes: 'a new job, a job ending, a contract or a resignation', how: 'ask' },
  { test: /^person\/(contact|right-to-work)\./, days: 180, changes: 'they say so, or a document shows it', how: 'ask' },
  { test: /^preference\//, days: 90, changes: 'they say so, or they keep turning jobs down for it', how: 'ask' },
  { test: /^track\/[^.]+\.aim$/, days: 90, changes: 'they say so, or they keep turning jobs down for it', how: 'ask' },
]
const NOW_JOB = { days: 30, changes: 'a contract, an offer, a resignation or a payslip', how: 'ask' }
const OWN_PAGE = { days: 30, changes: 'their own page changes', how: 'page' }

const MOVED_BY_JOB = new Set(['person/availability.notice', 'person/availability.earliest_start'])
/** A start written as a year, a month or a day, as the first day it can mean; anything else is not a date. */
const dayFrom = (v) => { const m = /^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?$/.exec(String(v ?? '')); return m ? `${m[1]}-${m[2] ?? '01'}-${m[3] ?? '01'}` : null }

function ruleFor(object, field, pages) {
  const path = `${object.id}.${field}`
  if (object.id.startsWith('experience/')) return field === 'end' && object.values.end === 'present' ? NOW_JOB : null
  if (object.id.startsWith('project/')) return field === 'outcome_line' && pages.some((p) => p.id === object.id) ? OWN_PAGE : null
  return RULES.find((r) => r.test.test(path)) ?? null
}

/** Each fact that can change: the day it was last confirmed, what would change it, and whether to check it before use. */
export function freshness(root, { model = loadModel(root), now = new Date() } = {}) {
  const today = now.toISOString().slice(0, 10)
  const pages = linkedPages(model)
  const out = []
  // Notice and start day hang on the job they have now: one begun since they last said so makes both worth asking about.
  const begun = Object.values(model?.objects ?? {}).filter((x) => x.id.startsWith('experience/') && x.values?.end === 'present')
    .map((x) => ({ at: dayFrom(x.values.start), who: x.values.employer ?? 'a new job' }))
  const now0 = model?.objects?.['person/availability']?.values?.employment_status
  if (now0?.since) begun.push({ at: dayFrom(now0.since), who: now0.current_employer ?? 'a new job' })
  const job = begun.filter((x) => x.at && x.at <= today).sort((a, b) => a.at.localeCompare(b.at)).at(-1) ?? null
  for (const object of Object.values(model?.objects ?? {})) {
    const o = { id: object.id, values: object.values ?? {}, meta: object.meta ?? {} }
    for (const [field, value] of Object.entries(o.values)) {
      const rule = has(value) ? ruleFor(o, field, pages) : null
      if (!rule || (o.meta[field]?.usage ?? o.meta.default?.usage) === 'history_only') continue
      const source = o.meta[field]?.source ?? o.meta.default?.source
      const said = model.objects?.[source]?.values?.date ?? null
      const confirmed = [o.meta[field]?.confirmed_on, said].filter(Boolean).sort().at(-1) ?? null
      const days = confirmed ? Math.floor((Date.parse(today) - Date.parse(String(confirmed).slice(0, 10))) / DAY) : null
      const passed = o.id === 'person/right-to-work' && field === 'valid_until' && String(value) < today
      const moved = Boolean(job && confirmed && MOVED_BY_JOB.has(`${o.id}.${field}`) && String(confirmed).slice(0, 10) < job.at)
      const check = passed || moved || days === null || days > rule.days
      out.push({ path: `${o.id}.${field}`, value, confirmed, days, limit: rule.days, changes: rule.changes, how: rule.how, check,
        ...(check ? { why: passed ? 'the date has passed' : moved ? `they started at ${job.who} since they last said` : days === null ? 'nothing says when it was last confirmed' : `last confirmed ${days} days ago` } : {}) })
    }
  }
  return out
}

/** What one change makes doubtful: a new or finished job moves notice, start day, the CV and whether to keep looking. */
export function alsoCheck(root, path, { model = loadModel(root) } = {}) {
  const [id, field] = String(path).split('.')
  const o = model?.objects?.[id]
  if (!id.startsWith('experience/') || !o || (field && !['end', 'start', 'employer', 'title', 'employment_type'].includes(field))) return []
  const held = (p) => { const [i, f] = p.split('.'); const v = model.objects?.[i]?.values?.[f]; return has(v) ? { path: p, now: v } : null }
  const others = Object.values(model.objects).filter((x) => x.id.startsWith('experience/') && x.id !== id && x.values?.end === 'present')
  const isNow = o.values?.end === 'present' || !has(o.values?.end)
  if (!isNow && field !== 'end') return []
  return [
    ...(isNow ? others.map((x) => ({ path: `${x.id}.end`, now: 'present', ask: `Whether the job at ${x.values.employer ?? x.id} has ended. Never assume it has.` })) : []),
    ...['person/availability.notice', 'person/availability.earliest_start', 'person/availability.employment_status'].map(held).filter(Boolean).map((x) => ({ ...x, ask: 'Whether this still holds. If the contract or their words say what it is now, change it and say so.' })),
    { path: 'campaign/cv', now: null, ask: 'The CVs do not show this yet. Say so, and put them right when you know enough to.' },
    ...(isNow ? [{ path: 'track', now: null, ask: 'Whether they still want you to look, and for what, unless they have just said.' }] : []),
  ]
}

const plain = (p) => p.replace(/^person\//, '').replace(/^preference\//, 'preference ').replace(/[._]/g, ' ')
/** One short note for every chat: what to check before relying on it. Null when there is nothing. */
export function recordSummary(root, { now = new Date() } = {}) {
  const model = loadModel(root)
  if (!model) return null
  const due = freshness(root, { model, now }).filter((f) => f.check)
  const ask = due.filter((f) => f.how === 'ask'), pages = due.filter((f) => f.how === 'page')
  const old = waitingOldCopies(root, { now }).filter((c) => !c.first)
  const parts = [
    ask.length ? `Confirm before a CV, form or message uses it, and only when it is needed: ${ask.slice(0, 6).map((f) => `${f.path} (${f.why})`).join('; ')}${ask.length > 6 ? `; and ${ask.length - 6} more` : ''}.` : null,
    pages.length ? `Read their own page again before using it, without asking them: ${pages.slice(0, 4).map((f) => `${f.path} (${f.why})`).join('; ')} (model_from_page).` : null,
    old.length ? `${old.length} saved line${old.length === 1 ? '' : 's'} still say${old.length === 1 ? 's' : ''} something the record no longer does: ${old.slice(0, 4).map((c) => `${c.file} on ${plain(c.path)}`).join('; ')} (copies_old).` : null,
  ].filter(Boolean)
  return parts.length ? `[HaxJobs record] ${parts.join(' ')}` : null
}

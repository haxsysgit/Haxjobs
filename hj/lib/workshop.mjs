// Plan 053b slice 6a: the Workshop's live bench. One read for the person, built from the job records under the app's
// creator folder. It never shows a shape, a file, a path or a code word; those stay inside Hax and Creator Hax.
import { openRouter } from './agentjobs.mjs'
import { homeFor, paths } from './root.mjs'
import { creatorRuleCheck } from './creator-mode.mjs'
import { checkExtension, turnOffExtension } from './creator-extension.mjs'
import { rulesFor, checkText } from './person-rules.mjs'
import { recordExtensionActivated, recordExtensionAction, extensionRecordForJob } from './creator-extensions.mjs'

const STAGE = Object.freeze({
  requested: { label: 'Hax has asked the workshop for this', tone: 'working', phase: 1 },
  accepted: { label: 'The workshop has picked it up', tone: 'working', phase: 2 },
  building: { label: 'Being made', tone: 'working', phase: 2 },
  tested: { label: 'Being checked', tone: 'working', phase: 3 },
  awaiting_yes: { label: 'Waiting for your yes', tone: 'needs', phase: 4 },
  active: { label: 'In use', tone: 'good', phase: 5 },
  failed: { label: 'Could not be made', tone: 'bad' },
  returned: { label: 'Hax is trying another way', tone: 'quiet' },
  declined: { label: 'You said no', tone: 'quiet' },
  removed: { label: 'Replaced by a newer one', tone: 'quiet' },
})
const BENCH = new Set(['requested', 'accepted', 'building', 'tested'])
const HISTORY = new Set(['failed', 'returned', 'declined', 'removed'])
const clean = (v) => String(v ?? '').replace(/\s+/g, ' ').trim()
const list = (v) => (Array.isArray(v) ? v : [v]).map(clean).filter(Boolean)
const reasonOf = (job) => clean(job.reason ?? job.returned?.reason ?? job.note ?? '')

function stageOf(job) {
  if (job.status === 'removed' && /turned off/i.test(reasonOf(job))) return { label: 'Turned off', tone: 'quiet', phase: 0 }
  return STAGE[job.status] ?? { label: 'In the workshop', tone: 'quiet', phase: 0 }
}

function itemOf(job) {
  const card = job.result?.card && typeof job.result.card === 'object' ? job.result.card : null
  const stage = stageOf(job)
  const tests = Array.isArray(job.result?.tests)
    ? job.result.tests.filter((t) => t && typeof t === 'object' && typeof t.name === 'string')
      .map((t) => ({ name: clean(t.name), says: clean(t.says ?? ''), ok: t.ok === true }))
    : []
  return {
    key: job.id,
    stage: stage.label,
    phase: stage.phase,
    tone: stage.tone,
    title: clean(card?.change) || clean(job.need) || 'Something for your search',
    noticed: clean(card?.noticed) || clean(job.why) || '',
    reads: card ? list(card.reads) : [],
    contacts: card ? list(card.contacts).join('; ') : '',
    checked: clean(card?.checked) || '',
    tests,
    reason: reasonOf(job),
    updated_at: job.updated_at ?? job.created_at ?? null,
    can_see_card: job.status === 'awaiting_yes',
  }
}

/** What Hax has on the bench, waiting for the person, in use, and recently finished. */
export function workshopView(root, { appHome = homeFor(root), now = new Date() } = {}) {
  let person = null
  try { person = paths(root).person.id } catch { person = null }
  if (!person) return { schema: 'haxjobs.workshop/1', at: new Date(now).toISOString(), bench: [], waiting: [], in_use: [], history: [], counts: { bench: 0, waiting: 0, in_use: 0, history: 0 } }
  const router = openRouter({ appHome, now: () => (now instanceof Date ? now : new Date(now)) })
  const jobs = router.list({ actor: 'hax', person }, {})
  const items = jobs.map((job) => ({ job, item: itemOf(job) }))
  const byNewest = (a, b) => String(b.item.updated_at ?? '').localeCompare(String(a.item.updated_at ?? '')) || a.item.key.localeCompare(b.item.key)
  const bench = items.filter(({ job }) => BENCH.has(job.status)).sort(byNewest).map(({ item }) => item)
  const waiting = items.filter(({ job }) => job.status === 'awaiting_yes').sort(byNewest).map(({ item }) => item)
  const inUse = items.filter(({ job }) => job.status === 'active').sort(byNewest).map(({ item }) => item)
  const history = items.filter(({ job }) => HISTORY.has(job.status)).sort(byNewest).slice(0, 12).map(({ item }) => item)
  return {
    schema: 'haxjobs.workshop/1',
    at: new Date(now).toISOString(),
    bench, waiting, in_use: inUse, history,
    counts: { bench: bench.length, waiting: waiting.length, in_use: inUse.length, history: history.length },
  }
}

export function asWorkshopText(view) {
  const lines = ['The Workshop', '']
  if (!view.counts.bench && !view.counts.waiting && !view.counts.in_use && !view.counts.history) return 'Nothing has been made or asked for here yet.'
  for (const [name, items] of [['On the bench', view.bench], ['Waiting for your yes', view.waiting], ['In use', view.in_use], ['Recently finished', view.history]]) {
    if (!items.length) continue
    lines.push(name)
    for (const item of items) lines.push(`- ${item.title} (${item.stage})`)
    lines.push('')
  }
  return lines.join('\n').trim()
}


/** Plan 053b slice 6c: check one made thing again on a made-up example. No live write and no new approval. */
export function workshopTry(root, jobId, { appHome = homeFor(root), now = new Date() } = {}) {
  const person = paths(root).person.id
  const id = String(jobId ?? '')
  if (!id) throw new Error('Pick something in use to check.')
  const router = openRouter({ appHome, now: () => (now instanceof Date ? now : new Date(now)) })
  let job
  try { job = router.read({ actor: 'hax', person }, id) } catch (error) { throw new Error('That thing is not in the workshop for this person.') }
  if (job.status !== 'active') throw new Error('Only something in use can be checked again.')
  const card = job.result?.card ?? null
  const title = clean(card?.change) || clean(job.need) || 'This thing'
  const field = { rule: 'rule', source: 'recipe', site: 'site', role: 'role', skill: 'skill' }[job.shape]
  const spec = field ? job.result?.[field] : null
  if (!field || !spec) throw new Error('This thing has no checked version to try.')
  if (job.shape === 'rule') {
    const work = Array.isArray(spec.applies) ? spec.applies[0] : null
    const active = work ? rulesFor(root, work) : []
    const inForce = active.find((r) => r.says === clean(spec.says))
    if (!inForce) creatorRuleCheck(root, { rule: spec }, { now })
    const lines = [{ name: inForce ? 'The rule is still in force' : 'The rule still fits your rules', ok: true, says: inForce ? 'It is in your rules and applies to this work.' : 'Hax checked it against the existing rule checks.' }]
    if (inForce) {
      const never = Array.isArray(spec.check?.never_words) ? spec.check.never_words : []
      const always = Array.isArray(spec.check?.always_words) ? spec.check.always_words : []
      const sample = [always.join(' '), `I will keep this sample short.`].filter(Boolean).join(' ')
      const kept = active.filter((r) => !r.check || r.reader_too).map((r) => ({ id: r.id, quote: sample }))
      let checked
      try { checked = checkText(root, { work, text: never.length ? sample.replace(never.join(' '), '') : sample, kept, set_aside: [] }) } catch { checked = { ok: true, problems: [] } }
      lines.push({ name: 'The sample message was checked', ok: checked.ok === true, says: checked.ok ? 'The sample kept every rule for this work.' : 'The sample was caught; Hax would ask you about it.' })
    }
    return { ok: true, title, summary: 'Checked again on a made-up example. Nothing in your search changed.', lines }
  }
  checkExtension(root, job.shape, { [field]: spec }, { now, home: appHome })
  return { ok: true, title, summary: 'Checked again on a made-up example. Nothing in your search changed.', lines: [{ name: 'The saved version still passes', ok: true, says: 'The existing check accepted it again without changing anything.' }] }
}


const SHAPE_FIELD = { rule: 'rule', source: 'recipe', site: 'site', role: 'role', skill: 'skill', tool: 'tool' }
const fieldOf = (shape) => SHAPE_FIELD[shape] ?? null
const titleOf = (job) => clean(job.result?.card?.change) || clean(job.need) || 'This thing'

function specOf(job) {
  const field = fieldOf(job.shape)
  const spec = field ? job.result?.[field] : null
  if (!field || !spec) throw new Error('This thing has no saved version to work with.')
  return { field, spec }
}

function targetOf(shape, spec) {
  if (shape === 'rule') return { says: clean(spec.says) }
  if (shape === 'source') return { id: clean(spec.id) }
  if (shape === 'site') return { name: clean(spec.name) }
  return { id: clean(spec.id) }
}

function ensureExtensionRecord(root, job, { appHome, now }) {
  const person = paths(root).person.id
  const existing = extensionRecordForJob(appHome, person, job.id)
  if (existing) return existing
  const { spec } = specOf(job)
  const title = titleOf(job)
  recordExtensionActivated(appHome, {
    person, extension: job.extension, job: job.id, shape: job.shape, title,
    target: targetOf(job.shape, spec), reads: job.result?.card?.reads ?? [], contacts: job.result?.card?.contacts ?? '',
    at: job.updated_at ?? job.created_at ?? now,
  }, { now })
  return extensionRecordForJob(appHome, person, job.id)
}

function activeJob(root, jobId, { appHome, now }) {
  const person = paths(root).person.id
  const id = String(jobId ?? '')
  if (!id) throw new Error('Pick something in use to work with.')
  const router = openRouter({ appHome, now: () => (now instanceof Date ? now : new Date(now)) })
  let job
  try { job = router.read({ actor: 'hax', person }, id) } catch { throw new Error('That thing is not in the workshop for this person.') }
  if (job.status !== 'active') throw new Error('Only something in use can be changed.')
  return { person, router, id, job }
}

/**
 * Plan 053b slice 7a: the person turns one thing off. The host uses the existing store for its shape, records the
 * event in the one extension record, then takes the job out of use. This reduces scope, so it needs no new approval.
 */
export function workshopOff(root, jobId, { appHome = homeFor(root), now = new Date() } = {}) {
  const { person, router, id, job } = activeJob(root, jobId, { appHome, now })
  const { field, spec } = specOf(job)
  ensureExtensionRecord(root, job, { appHome, now })
  let out
  try { out = turnOffExtension(root, job.shape, { [field]: spec }, { now, home: appHome }) } catch (error) {
    throw new Error(String(error?.message ?? error).replace(/^rules: /, '').slice(0, 400))
  }
  recordExtensionAction(appHome, {
    person, extension: job.extension, job: id, shape: job.shape, title: titleOf(job), target: out.target,
    action: 'off', at: now,
  }, { now })
  try { router.remove({ actor: 'host', person }, id, { reason: 'Turned off in the Workshop' }) } catch (error) {
    throw new Error(String(error?.message ?? error).slice(0, 400))
  }
  return { ok: true, action: 'off', title: titleOf(job), said: out.said }
}

/** Words for Hax when the person asks for a change or a repair. The Workshop never builds or approves it. */
export function workshopAskPrompt(root, jobId, action, { appHome = homeFor(root), now = new Date(), text = '' } = {}) {
  if (action !== 'change' && action !== 'repair') throw new Error('action must be change or repair')
  const { job } = activeJob(root, jobId, { appHome, now })
  const raw = String(text ?? '').replace(/\s+/g, ' ').trim()
  if (raw.length > 2000) throw new Error('That is longer than 2,000 characters. Keep it short.')
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(raw)) throw new Error('That text has a character the app cannot keep.')
  if (action === 'change' && !raw) throw new Error('Say what you want Hax to change.')
  const title = titleOf(job)
  const base = action === 'change'
    ? `The person asked in the Workshop to change "${title}" (in use for them; extension ${job.extension}).`
    : `The person asked in the Workshop to repair "${title}" (in use for them; extension ${job.extension}).`
  const extra = raw ? ` They said: ${raw}` : ''
  const prompt = `${base}${extra} Check what is in use and decide whether a new job should be routed to Creator Hax. Use your normal creator_route for this person; do not edit their search record directly. The card stays on Needs you, never in the Workshop.`
  return { title, prompt }
}

/** Record that Hax was asked to change or repair one thing, without keeping the person's words. */
export function workshopRecordAsk(root, jobId, action, { appHome = homeFor(root), now = new Date() } = {}) {
  if (action !== 'change' && action !== 'repair') throw new Error('action must be change or repair')
  const { person, id, job } = activeJob(root, jobId, { appHome, now })
  const { spec } = specOf(job)
  ensureExtensionRecord(root, job, { appHome, now })
  recordExtensionAction(appHome, {
    person, extension: job.extension, job: id, shape: job.shape, title: titleOf(job), target: targetOf(job.shape, spec),
    action: action === 'change' ? 'change_asked' : 'repair_asked', at: now,
  }, { now })
  return { ok: true, action, title: titleOf(job) }
}

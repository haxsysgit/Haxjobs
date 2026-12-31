// Plan 013 slice 1: the network. One file per person the campaign reaches (campaign/network/people/<id>.json, the
// person's private pack), with why they were picked; one checked timeline line per step from found to closed. The
// invitation and message caps are counted from the timeline, because the owner presses Send and the browser cannot
// tell an invitation from any other click. Follow-ups due are worked out, never written as events.
//   contactId(opts)                  YYYY-MM-DD-<company>-<name or role>, the contact's id and its app_id
//   addContact(root, opts)           a new record and its contact/found line
//   stageContact(root, id, stage, o) the next step: requested, connected, messaged, replied, led_to, closed
//   showContacts(root, opts)         one record, or all, or those at a stage
//   dueContacts(root, opts)          first messages, follow-ups and closes due
//   importContacts(root, file, o)    campaign/contacts.jsonl moved into records, every old field kept
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { paths, modelRevision, display } from './root.mjs'
import { append, readTimeline, effective, heldIds, roleStates } from './timeline.mjs'
import { normaliseName } from './source.mjs'
import { withLock } from './lock.mjs'
import { readStrategy } from './strategy.mjs'
import { activeRun } from './runcontext.mjs'

export const KINDS = ['hiring_manager', 'technical_lead', 'senior_engineer', 'founder', 'in_house_recruiter', 'agency_recruiter', 'other']
// event, job_thread and funding_round: the sources beyond LinkedIn (Plan 013 S7, 2026-11-25).
export const FOUND_VIA = ['my_connection', 'company_people', 'people_search', 'post', 'public_source', 'owner', 'event', 'job_thread', 'funding_round']
export const OUTREACH_KINDS = ['connection_request', 'message', 'email', 'comment']
export const DEFAULT_CAPS = { invitations: { day: 10, week: 50 }, messages: { day: 15 }, follow_up_after_working_days: 5, request_wait_days: 21 }

// Which step may follow which. A message needs a connection on LinkedIn; an email or a comment does not.
const NEXT = {
  found: ['requested', 'connected', 'messaged', 'closed'],
  requested: ['connected', 'closed'],
  connected: ['messaged', 'replied', 'closed'],
  messaged: ['messaged', 'replied', 'closed'],
  replied: ['messaged', 'led_to', 'closed'],
  led_to: ['messaged', 'led_to', 'closed'],
  closed: [],
}
const EVENT_OF = { requested: 'outreach/sent', connected: 'contact/connected', messaged: 'outreach/sent', replied: 'response/received', led_to: 'referral/received', closed: 'contact/closed' }

const slug = (s) => String(s ?? '').toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, ' ').replace(/[_\s-]+/g, '-').replace(/^-+|-+$/g, '')
const day = (d) => d.toISOString().slice(0, 10)
const tsOf = (d) => d.toISOString().replace(/\.\d{3}Z$/, 'Z')
const readJson = (f) => JSON.parse(readFileSync(f, 'utf8'))

function where(root) {
  const p = paths(root)
  const dir = p.network ?? join(root, 'campaign', 'network')
  return { p, dir, people: join(dir, 'people'), config: join(dir, 'network.json') }
}

/** The caps from campaign/network/network.json, over the defaults. */
export function caps(root) {
  const { config } = where(root)
  const c = existsSync(config) ? readJson(config).caps ?? {} : {}
  return { ...DEFAULT_CAPS, ...c, invitations: { ...DEFAULT_CAPS.invitations, ...c.invitations }, messages: { ...DEFAULT_CAPS.messages, ...c.messages } }
}

export function contactId({ date, company, name, role }) {
  const who = slug(name) || slug(role) || 'unnamed'
  return `${date}-${slug(company) || 'none'}-${who}`.replace(/-{2,}/g, '-').slice(0, 90).replace(/-$/, '')
}

function locked(root, run) {
  const { dir } = where(root)
  mkdirSync(dir, { recursive: true })
  return withLock(join(dir, 'people'), run)
}

function loadAll(root) {
  const { people } = where(root)
  if (!existsSync(people)) return []
  return readdirSync(people).filter((f) => f.endsWith('.json')).map((f) => readJson(join(people, f)))
}

function save(root, rec) {
  const { people } = where(root)
  mkdirSync(people, { recursive: true })
  writeFileSync(join(people, `${rec.id}.json`), JSON.stringify(rec, null, 2) + '\n')
}

function event(root, now, by, model, fields) {
  const p = paths(root)
  return { ts: tsOf(now), campaign_id: p.campaign.id, model_revision: modelRevision(root), by, model, ...fields }
}

function nextFor(rec, now, c = DEFAULT_CAPS) {
  const s = rec.stage
  if (s === 'found' && !rec.name) return { action: 'find a named person', due: day(now) }
  if (s === 'found') return { action: rec.connected ? 'send the first message' : 'send a connection request', due: day(now) }
  if (s === 'connected') return { action: 'send the first message', due: day(now) }
  if (s === 'requested') return { action: 'wait for the acceptance', due: day(new Date(now.getTime() + c.request_wait_days * 86400000)) }
  if (s === 'messaged') return { action: rec.messages_without_reply >= 2 ? 'close if no reply' : 'follow up once if no reply', due: day(addWorkingDays(now, c.follow_up_after_working_days)) }
  if (s === 'replied') return { action: 'answer the reply', due: day(now) }
  if (s === 'led_to') return { action: 'follow what it led to', due: day(now) }
  return null
}

function addWorkingDays(d, n) {
  const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()))
  let left = n
  while (left > 0) { x.setUTCDate(x.getUTCDate() + 1); const w = x.getUTCDay(); if (w !== 0 && w !== 6) left-- }
  return x
}

/**
 * Records a person. Options: name (null for a team not yet named), role, company, kind, foundVia, reason (why this
 * person: the post, the team, the role in flight), url (where the facts were read), profileUrl, connected (already 1st
 * degree), apps (app_ids they touch), note, by, model, now, dryRun. Writes the record and its contact/found line.
 */
export function addContact(root, { name = null, role, company, kind, foundVia, reason, url = null, profileUrl = null, connected = false, apps = [], strategy = null, note, by = 'agent', model, now = new Date(), dryRun = false, migratedFrom } = {}) {
  for (const [k, v] of Object.entries({ role, company, reason })) if (!String(v ?? '').trim()) throw new Error(`contact add: --${k} is needed`)
  if (!KINDS.includes(kind)) throw new Error(`contact add: kind must be one of ${KINDS.join(', ')}`)
  if (!FOUND_VIA.includes(foundVia)) throw new Error(`contact add: found-via must be one of ${FOUND_VIA.join(', ')}`)
  const book = strategy ? readStrategy(root, strategy) : null
  if (strategy && !book) throw new Error(`contact add: there is no strategy "${strategy}"`)
  const { p } = where(root)
  const date = migratedFrom?.found_on ?? day(now)
  const id = contactId({ date, company, name, role })
  const run = () => {
    const all = loadAll(root)
    const same = all.find((r) => r.id === id || (profileUrl && r.profile_url === profileUrl) || (name && r.name && r.name.toLowerCase() === String(name).toLowerCase() && r.company.toLowerCase() === String(company).toLowerCase()))
    if (same) throw new Error(`contact add: ${name ?? role} at ${company} is already a contact (${same.id})`)
    const rec = {
      schema: 'hax.contact/1', id, name, role, company, kind, profile_url: profileUrl, read_at: url ? [{ url, on: day(now) }] : [],
      found: { via: foundVia, reason, on: date }, connected: !!connected, apps, stage: connected ? 'connected' : 'found',
      messages_without_reply: 0, history: [{ stage: 'found', at: tsOf(now), ...(activeRun(root) ? { run: activeRun(root).run_id } : {}) }],
      ...(activeRun(root) ? { run: activeRun(root).run_id } : {}),
    }
    if (book) rec.found_under = { id: book.id, version: book.version }
    if (note) rec.note = note
    if (migratedFrom) rec.migrated_from = migratedFrom.original
    rec.next = nextFor(rec, now)
    const e = event(root, now, by, model, { event: 'contact/found', app_id: id, contact_id: id, found_via: foundVia, kind, reason, ...(connected ? { connected: true } : {}) })
    append(p.timeline, e, { dryRun, campaignId: p.campaign.id })
    if (!dryRun) save(root, rec)
    return { id, file: display(root, join(where(root).people, `${id}.json`)), record: rec, dry_run: dryRun }
  }
  return dryRun ? run() : locked(root, run)
}

export function countSent(events, kind, from, to) {
  return events.filter((e) => e.event === 'outreach/sent' && e.kind === kind && e.ts >= tsOf(from) && e.ts < tsOf(to)).length
}

/**
 * Moves a contact on one step and writes that step's line. Options: by, model, now, dryRun; for requested: note
 * (a personalised note or none), referencedProject; for messaged: channel (default linkedin), kind (message, email,
 * comment), messageId, referencedProject; for replied: receivedAt; for led_to: company, role, receivedAt; for closed:
 * reason; app (a role's app_id the line belongs to); existing ({ ts, app_id }: link a line already in the timeline).
 */
export function stageContact(root, id, stage, { by = 'agent', model, now = new Date(), dryRun = false, note = false, referencedProject, channel, kind, messageId, receivedAt, reason, company, role, app, existing, mail = null } = {}) {
  if (!EVENT_OF[stage]) throw new Error(`contact stage: the stage must be one of ${Object.keys(EVENT_OF).join(', ')}`)
  const { p, people } = where(root)
  const file = join(people, `${id}.json`)
  if (!existsSync(file)) throw new Error(`contact stage: no contact ${id}`)
  const run = () => {
    const rec = readJson(file)
    if (!NEXT[rec.stage].includes(stage)) throw new Error(`contact stage: ${id} cannot go from ${rec.stage} to ${stage}`)
    if (!rec.name && ['requested', 'messaged'].includes(stage)) throw new Error(`contact stage: ${id} has no named person yet; find one first (contact add with --name), then reach them`)
    const outKind = stage === 'requested' ? 'connection_request' : stage === 'messaged' ? (kind ?? (channel === 'email' ? 'email' : 'message')) : null
    if (outKind && !OUTREACH_KINDS.includes(outKind)) throw new Error(`contact stage: kind must be one of ${OUTREACH_KINDS.join(', ')}`)
    if (stage === 'messaged' && outKind === 'message' && !rec.connected) throw new Error(`contact stage: ${id} is not connected, so a LinkedIn message cannot go yet; send a request, or use --kind email or comment`)
    if (stage === 'messaged' && rec.stage === 'messaged' && rec.messages_without_reply >= 2) throw new Error(`contact stage: ${id} has had one follow-up with no reply; the plan allows one follow-up, then close`)
    let line
    if (existing) {
      const { events } = readTimeline(p.timeline)
      const hit = events.find((e) => e.ts === existing.ts && e.app_id === existing.app_id && e.event === EVENT_OF[stage])
      if (!hit) throw new Error(`contact stage: no ${EVENT_OF[stage]} line at ${existing.ts} for ${existing.app_id} to link`)
      line = { ts: hit.ts, app_id: hit.app_id, event: hit.event }
    } else {
      const { events } = readTimeline(p.timeline)
      const c = caps(root)
      const midnight = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))
      if (outKind === 'connection_request') {
        if (countSent(events, 'connection_request', midnight, new Date(midnight.getTime() + 86400000)) >= c.invitations.day) throw new Error(`contact stage: the daily cap for invitations (${c.invitations.day}) is reached; it resets tomorrow (campaign/network/network.json)`)
        if (countSent(events, 'connection_request', new Date(now.getTime() - 7 * 86400000), new Date(now.getTime() + 1)) >= c.invitations.week) throw new Error(`contact stage: the weekly cap for invitations (${c.invitations.week}) is reached (campaign/network/network.json)`)
      }
      if (outKind === 'message' && countSent(events, 'message', midnight, new Date(midnight.getTime() + 86400000)) >= c.messages.day) throw new Error(`contact stage: the daily cap for messages (${c.messages.day}) is reached; it resets tomorrow (campaign/network/network.json)`)
      const who = `${rec.role}, ${rec.company}`
      const appId = app ?? id
      const fields = {
        requested: { event: 'outreach/sent', channel: channel ?? 'linkedin', recipient_role: who, referenced_project: referencedProject ?? 'none', message_id: messageId ?? `${id}-request`, kind: 'connection_request', with_note: !!note },
        messaged: { event: 'outreach/sent', channel: channel ?? 'linkedin', recipient_role: who, referenced_project: referencedProject ?? 'none', message_id: messageId ?? `${id}-${tsOf(now)}`, kind: outKind, ...(rec.stage === 'messaged' ? { follow_up: true } : {}) },
        connected: { event: 'contact/connected', connected_at: receivedAt ?? day(now) },
        replied: { event: 'response/received', kind: 'reply', received_at: receivedAt ?? day(now) },
        led_to: { event: 'referral/received', company: company ?? rec.company, role: role ?? 'not named', received_at: receivedAt ?? day(now) },
        closed: { event: 'contact/closed', reason },
      }[stage]
      if (stage === 'closed' && !String(reason ?? '').trim()) throw new Error('contact stage: closed needs --reason')
      const e = event(root, now, by, model, { app_id: appId, contact_id: id, ...fields })
      if (mail && typeof mail === 'object') Object.assign(e, { source: 'mail', message_id: mail.message_id, account: mail.account, from_domain: mail.from_domain, decided_by: mail.decided_by, confidence: mail.confidence })
      append(p.timeline, e, { dryRun, campaignId: p.campaign.id })
      line = { ts: e.ts, app_id: e.app_id, event: e.event }
    }
    rec.stage = stage
    if (stage === 'connected') rec.connected = true
    if (stage === 'messaged') rec.messages_without_reply = (rec.messages_without_reply ?? 0) + 1
    if (stage === 'replied') rec.messages_without_reply = 0
    if (app && !rec.apps.includes(app)) rec.apps.push(app)
    const when = existing ? new Date(line.ts) : now
    rec.history.push({ stage, at: tsOf(when), line, ...(activeRun(root) ? { run: activeRun(root).run_id } : {}) })
    rec.next = nextFor(rec, when, caps(root))
    if (!dryRun) writeFileSync(file, JSON.stringify(rec, null, 2) + '\n')
    return { id, stage, line, record: rec, dry_run: dryRun }
  }
  return dryRun ? run() : locked(root, run)
}

/** Plan 034: remember that a mail message was already moved onto a contact, so a later read does not move it twice. */
export function noteContactMail(root, id, messageId, { now = new Date(), dryRun = false } = {}) {
  const { people } = where(root)
  const file = join(people, `${id}.json`)
  if (!existsSync(file)) throw new Error(`contact mail: no contact ${id}`)
  const run = () => {
    const rec = readJson(file)
    const mid = String(messageId ?? '')
    if (!mid) throw new Error('contact mail: message_id is required')
    const moved = Array.isArray(rec.mail_moved) ? rec.mail_moved : []
    if (moved.includes(mid)) return { id, already: true, record: rec, dry_run: dryRun }
    rec.mail_moved = [...moved, mid].slice(-50)
    if (!dryRun) writeFileSync(file, JSON.stringify(rec, null, 2) + '\n')
    return { id, already: false, record: rec, dry_run: dryRun }
  }
  return dryRun ? run() : locked(root, run)
}

/**
 * Plan 034: what one person has posted or built, recorded on their contact record with its source and date, so the
 * opener can be about their work. Options: what (the reading), url (where it was read), on (YYYY-MM-DD), by, now,
 * dryRun. Appends to research[] and read_at[] and changes nothing else.
 */
export function researchContact(root, id, { what, url = null, on = null, by = 'agent', now = new Date(), dryRun = false } = {}) {
  const text = String(what ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim()
  if (!text) throw new Error('contact research: what is required (what they posted or built)')
  if (text.length > 2000) throw new Error('contact research: what must be at most 2000 characters')
  const link = url === null || url === undefined || url === '' ? null : String(url).trim()
  if (link) {
    let parsed
    try { parsed = new URL(link) } catch { throw new Error('contact research: url must be an http(s) link') }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') throw new Error('contact research: url must be an http(s) link')
  }
  const day = on ?? now.toISOString().slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(day))) throw new Error('contact research: on must be YYYY-MM-DD')
  const { people } = where(root)
  const file = join(people, `${id}.json`)
  if (!existsSync(file)) throw new Error(`contact research: no contact ${id}`)
  const run = () => {
    const rec = readJson(file)
    const entry = { on: day, at: tsOf(now), by, ...(link ? { url: link } : {}), what: text }
    const research = Array.isArray(rec.research) ? rec.research : []
    if (research.length >= 30) throw new Error('contact research: this person has 30 notes already; keep only what the opener needs')
    rec.research = [...research, entry]
    if (link) {
      const reads = Array.isArray(rec.read_at) ? rec.read_at : []
      if (!reads.some((r) => r.url === link && r.on === day)) rec.read_at = [...reads, { url: link, on: day }]
    }
    if (!dryRun) writeFileSync(file, JSON.stringify(rec, null, 2) + '\n')
    return { id, entry, record: rec, dry_run: dryRun }
  }
  return dryRun ? run() : locked(root, run)
}

export const REACH_BEST = Object.freeze(['linkedin_request', 'linkedin_message', 'email', 'event', 'other'])
const EMAIL_SHAPE = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/
const httpLink = (value, name) => {
  const text = String(value ?? '').trim()
  let parsed
  try { parsed = new URL(text) } catch { throw new Error(`contact reach: ${name} must be an http(s) link`) }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') throw new Error(`contact reach: ${name} must be an http(s) link`)
  return text
}

/**
 * Plan 034: how to reach one person. Records their public work email where one was found from a public source (a
 * pattern-derived address is marked guessed, never shown as found), their socials (LinkedIn, GitHub, X, a personal
 * site) and how best to reach them, with why. Options: email, emailGuessed, emailSource, linkedin, github, x, site,
 * best (linkedin_request, linkedin_message, email, event or other), why, by, now, dryRun. Only fields passed are
 * changed; null clears a field.
 */
export function reachContact(root, id, opts = {}) {
  const { email, emailGuessed, emailSource, linkedin, github, x, site, best, why, by = 'agent', now = new Date(), dryRun = false } = opts
  const { people } = where(root)
  const file = join(people, `${id}.json`)
  if (!existsSync(file)) throw new Error(`contact reach: no contact ${id}`)
  const given = ['email', 'emailGuessed', 'emailSource', 'linkedin', 'github', 'x', 'site', 'best', 'why'].some((k) => opts[k] !== undefined)
  if (!given) throw new Error('contact reach: name at least one route (email, linkedin, github, x, site, best or why)')
  const run = () => {
    const rec = readJson(file)
    const old = rec.reach && typeof rec.reach === 'object' ? rec.reach : {}
    const oldEmail = old.email && typeof old.email === 'object' ? old.email : null
    const oldSocials = old.socials && typeof old.socials === 'object' ? old.socials : {}
    let nextEmail = oldEmail
    if (email !== undefined) {
      if (email === null || email === '') nextEmail = null
      else {
        const address = String(email).trim()
        if (!EMAIL_SHAPE.test(address)) throw new Error('contact reach: email must look like an address')
        const source = emailSource !== undefined ? emailSource : (oldEmail && oldEmail.address === address ? oldEmail.source ?? null : null)
        if (!source) throw new Error('contact reach: a public work email needs emailSource, the page it was found on')
        const sourceUrl = httpLink(source, 'emailSource')
        nextEmail = { address, guessed: emailGuessed === true || (emailGuessed === undefined && oldEmail?.guessed === true), source: sourceUrl, on: now.toISOString().slice(0, 10), by }
      }
    } else if (emailGuessed !== undefined && nextEmail) {
      nextEmail = { ...nextEmail, guessed: emailGuessed === true }
    } else if (emailSource !== undefined && nextEmail) {
      nextEmail = { ...nextEmail, source: emailSource === null ? null : httpLink(emailSource, 'emailSource') }
    }
    const nextSocials = { ...oldSocials }
    for (const [key, value] of [['linkedin', linkedin], ['github', github], ['x', x], ['site', site]]) {
      if (value === undefined) continue
      if (value === null || value === '') nextSocials[key] = null
      else {
        const url = httpLink(value, key)
        const host = new URL(url).hostname.replace(/^www\./, '').toLowerCase()
        if (key === 'linkedin' && !/(^|\.)linkedin\.com$/.test(host)) throw new Error('contact reach: linkedin must be a linkedin.com link')
        if (key === 'github' && !/(^|\.)github\.com$/.test(host)) throw new Error('contact reach: github must be a github.com link')
        if (key === 'x' && !/(^|\.)(x|twitter)\.com$/.test(host)) throw new Error('contact reach: x must be an x.com or twitter.com link')
        nextSocials[key] = url
      }
    }
    let nextBest = old.best ?? null
    if (best !== undefined) {
      if (best === null || best === '') nextBest = null
      else if (!REACH_BEST.includes(best)) throw new Error(`contact reach: best must be one of ${REACH_BEST.join(', ')}`)
      else nextBest = best
    }
    let nextWhy = old.why ?? null
    if (why !== undefined) {
      if (why === null || why === '') nextWhy = null
      else {
        const text = String(why).replace(/\s+/g, ' ').trim()
        if (text.length > 600) throw new Error('contact reach: why must be at most 600 characters')
        nextWhy = text
      }
    }
    const socials = { linkedin: nextSocials.linkedin ?? null, github: nextSocials.github ?? null, x: nextSocials.x ?? null, site: nextSocials.site ?? null }
    const reach = { email: nextEmail ? { address: nextEmail.address, guessed: nextEmail.guessed === true, source: nextEmail.source ?? null } : null, socials, best: nextBest, why: nextWhy, updated_on: now.toISOString().slice(0, 10) }
    rec.reach = reach
    if (reach.socials.linkedin && !rec.profile_url) rec.profile_url = reach.socials.linkedin
    if (!dryRun) writeFileSync(file, JSON.stringify(rec, null, 2) + '\n')
    return { id, reach, record: rec, dry_run: dryRun }
  }
  return dryRun ? run() : locked(root, run)
}

/** One contact (id), those at a stage, or all, newest first. */
/** Plan 035: the contact ids the campaign knows, so role-only views can exclude people who share the app_id space. */
export function contactIdsOf(root) {
  try { return new Set(showContacts(root).contacts.map((c) => c.id).filter(Boolean)) } catch { return new Set() }
}

export function showContacts(root, { id, stage } = {}) {
  let all = loadAll(root)
  if (id) all = all.filter((r) => r.id === id)
  if (stage) all = all.filter((r) => r.stage === stage)
  return { contacts: all.sort((a, b) => (a.id < b.id ? 1 : -1)) }
}

/**
 * What is due, from the records and the timeline: a first message to a connection, one follow-up five working days
 * after a message with no reply, a close after the follow-up, a request unanswered for three weeks.
 */
export function dueContacts(root, { now = new Date() } = {}) {
  const c = caps(root)
  const out = []
  const held = heldIds(readTimeline(paths(root).timeline).events, now) // Plan 013.5 E: a contact put aside has nothing due
  for (const r of loadAll(root)) {
    if (held.has(r.id)) continue
    const last = r.history.at(-1)
    const since = new Date(last.at)
    if (r.stage === 'connected' || (r.stage === 'found' && r.connected)) out.push({ id: r.id, name: r.name, company: r.company, action: 'send the first message', due: day(since) })
    else if (r.stage === 'messaged') {
      const due = addWorkingDays(since, c.follow_up_after_working_days)
      if (due <= now) out.push({ id: r.id, name: r.name, company: r.company, action: r.messages_without_reply >= 2 ? 'close: no reply after the follow-up' : 'follow up once', due: day(due) })
    } else if (r.stage === 'requested') {
      const due = new Date(since.getTime() + c.request_wait_days * 86400000)
      if (due <= now) out.push({ id: r.id, name: r.name, company: r.company, action: 'close: the request was not accepted', due: day(due) })
    } else if (r.stage === 'replied') out.push({ id: r.id, name: r.name, company: r.company, action: 'answer the reply', due: day(since) })
  }
  return out.sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0))
}

const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 }
function foundOn(text) {
  const iso = String(text).match(/(\d{4}-\d{2}-\d{2})/)
  if (iso) return iso[1]
  const m = String(text).match(/(\d{1,2}) (jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]* (\d{4})/i)
  return m ? `${m[3]}-${String(MONTHS[m[2].toLowerCase()]).padStart(2, '0')}-${m[1].padStart(2, '0')}` : null
}
function kindOf(role) {
  const r = String(role).toLowerCase()
  if (/agency/.test(r)) return 'agency_recruiter'
  if (/talent|recruit/.test(r)) return 'in_house_recruiter'
  if (/manager/.test(r)) return 'hiring_manager'
  if (/lead|head/.test(r)) return 'technical_lead'
  return 'other'
}

/** Moves campaign/contacts.jsonl into records, one contact/found line each, every old field kept in migrated_from. */
export function importContacts(root, file, { by = 'agent', model, now = new Date(), dryRun = false } = {}) {
  const lines = readFileSync(file, 'utf8').split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l))
  const have = new Set(loadAll(root).map((r) => r.migrated_from?.id).filter(Boolean))
  const again = lines.filter((o) => have.has(o.id))
  if (again.length) throw new Error(`contact import: already imported: ${again.map((o) => o.id).join(', ')}`)
  const imported = []
  for (const o of lines) {
    const via = /^owner/i.test(o.source ?? '') ? 'owner' : 'public_source'
    const r = addContact(root, {
      name: o.name ?? null, role: o.public_role, company: o.company, kind: kindOf(o.public_role), foundVia: via,
      reason: `moved from contacts.jsonl: ${o.source}`, profileUrl: o.professional_url ?? null, by, model, now, dryRun,
      migratedFrom: { original: o, found_on: foundOn(o.source) ?? day(now) },
    })
    imported.push(r.id)
  }
  return { imported, dry_run: dryRun }
}

/**
 * The route to a hiring manager for one role (Plan 013.5 I; moved out of hj next on 2026-12-01 so next only names the
 * step). The company search on LinkedIn by the employer's company id when its site record has one; else its company page,
 * whose "Search more employees" link gives the id; else the skill alone. Read-only.
 */
export function hiringManagerRoute(root, appId, { now = new Date() } = {}) {
  const r = roleStates(readTimeline(paths(root).timeline).events, now, { contactIds: contactIdsOf(root) }).find((x) => x.app_id === appId)
  if (!r) throw new Error(`no role ${appId} in the timeline; hj timeline status lists them`)
  let employers = []
  try { employers = JSON.parse(readFileSync(join(paths(root).sites ?? join(root, 'campaign', 'sites'), 'employers.json'), 'utf8')).employers ?? [] } catch { /* no site records: the route without the company id */ }
  const want = normaliseName(r.company)
  const e = want ? employers.find((x) => normaliseName(x.name) === want) : null
  const add = `then hj contact add --kind hiring_manager --found-via company_people --app ${appId}`
  let route
  if (e?.linkedin_company_id) route = `find one by the company route (skill site-linkedin-people), people at https://www.linkedin.com/search/results/people/?currentCompany=%5B%22${e.linkedin_company_id}%22%5D with a team word, ${add}`
  else if (e?.linkedin) route = `find one by the company route (skill site-linkedin-people) from ${e.linkedin}; its "Search more employees" link gives the company id, keep it with hj site set "${e.name}" linkedin_company_id=<id>, ${add}`
  else route = `find one by the company route (skill site-linkedin-people), ${add}`
  return { app_id: appId, company: r.company ?? null, employer: e?.name ?? null, linkedin_company_id: e?.linkedin_company_id ?? null, route }
}

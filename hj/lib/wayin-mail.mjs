// Plan 034 S4: mail from a contact moves that contact to replied and the company to Talking. Kept apart from mail
// matching so the mail pipeline can call it without a circular import, and it never exposes an address or body.
import { paths } from './root.mjs'
import { readTimeline, effective } from './timeline.mjs'
import { listRecords } from './mail/store.mjs'
import { fromPerson } from './mail/places.mjs'
import { showContacts, noteContactMail } from './contact.mjs'
import { advanceContact } from './wayin.mjs'

const normName = (value) => String(value ?? '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()
const clean = (value) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '')
const dayOf = (d) => d.toISOString().slice(0, 10)

function domainMatches(domain, company) {
  const comp = normName(company).replace(/\b(?:ltd|limited|group|plc|inc|llc|the|uk)\b/g, '').replace(/\s+/g, '')
  const label = String(domain ?? '').toLowerCase().split('.').slice(-3).find((x) => x.length > 2 && !['mail', 'email', 'co', 'com', 'uk'].includes(x)) ?? ''
  return Boolean(comp && label && (label.includes(comp) || comp.includes(label)))
}

/**
 * For every kept message written in person by someone recorded as a contact, move that contact to replied (and from
 * requested or found through connected first) and carry the way in to Talking. A message already moved is skipped, so
 * a second read changes nothing. Returns what moved.
 */
export function advanceContactsFromMail(root, { now = new Date(), model = 'deepseek-flash', by = 'agent', dryRun = false } = {}) {
  let records = []
  try { records = listRecords(paths(root).mail) } catch { records = [] }
  if (!records.length) return []
  let contacts = []
  try { contacts = showContacts(root).contacts } catch { contacts = [] }
  if (!contacts.length) return []
  const events = effective(readTimeline(paths(root).timeline).events)
  const out = []
  for (const record of records) {
    if (!record || record.own === true || record.bulk === true) continue
    if ((record.recognised?.kind ?? null) === 'noise') continue
    if (!fromPerson(record)) continue
    const mid = record.message_id ?? `record:${record.id}`
    const sender = normName(record.from?.name)
    if (!sender) continue
    const domain = String(record.from?.domain ?? '').toLowerCase()
    let matches = contacts.filter((c) => {
      if (!clean(c.name)) return false
      const name = normName(c.name)
      if (name === sender) return true
      return name.split(' ').at(-1) === sender.split(' ').at(-1) && domainMatches(domain, c.company)
    })
    if (matches.length > 1) matches = matches.filter((c) => domainMatches(domain, c.company))
    if (matches.length !== 1) continue
    const contact = matches[0]
    if (!['found', 'requested', 'connected', 'messaged'].includes(contact.stage)) continue
    if (Array.isArray(contact.mail_moved) && contact.mail_moved.includes(mid)) continue
    const dated = String(record.date ?? '').slice(0, 10)
    const receivedAt = /^\d{4}-\d{2}-\d{2}$/.test(dated) ? dated : dayOf(now)
    let current = contact
    if (['found', 'requested'].includes(current.stage)) {
      advanceContact(root, current.id, 'connected', { by, model, now, receivedAt, dryRun })
      current = showContacts(root, { id: current.id }).contacts[0] ?? current
    }
    if (!['connected', 'messaged'].includes(current.stage)) continue
    const existingLine = events.filter((e) => e.event === 'response/received' && e.source === 'mail' && e.message_id === mid).at(-1) ?? null
    const opts = { by, model, now, receivedAt, dryRun }
    if (existingLine) opts.existing = { ts: existingLine.ts, app_id: existingLine.app_id }
    else opts.mail = { message_id: mid, account: String(record.account ?? 'apply'), from_domain: domain || 'unknown', decided_by: 'rule:contact-mail', confidence: 1 }
    const moved = advanceContact(root, current.id, 'replied', opts)
    if (existingLine) { try { noteContactMail(root, current.id, mid, { now, dryRun }) } catch { /* the stage already moved */ } }
    out.push({ contact_id: current.id, message_id: mid, stage: 'replied', way_progress: moved.way_progress ?? [] })
  }
  return out
}

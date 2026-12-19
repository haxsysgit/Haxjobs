// Plan 011.5 M3, 16 December 2026: the mail places in HaxJobs v3, shaped pure for A job's mail, Network's mail
// senders and Under the desk's mail activity. The reads carry no email address and no message body: a sender is a
// display name and a domain, a subject and a Gmail thread link.
import { titleFromAppId } from './networkView.js'

const clean = (value) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '')
const asList = (value) => (Array.isArray(value) ? value : [])
const httpUrl = (value) => { const s = clean(value); return /^https?:\/\//i.test(s) ? s : null }

const KIND_LABEL = Object.freeze({
  acknowledged: 'Acknowledged', interview: 'Interview', offer: 'Offer', rejection: 'Rejection',
  task: 'Task', reply: 'Reply', unknown: 'Not sorted yet',
})
const KIND_ORDER = ['offer', 'interview', 'task', 'reply', 'acknowledged', 'rejection', 'unknown']

export function mailKindLabel(kind) {
  const k = clean(kind)
  if (!k) return 'Email'
  if (KIND_LABEL[k]) return KIND_LABEL[k]
  return k.split('_').filter(Boolean).map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')
}

/** "Interview 2 · Offer 1" from a mail person's kinds map, in the order a person cares about. */
export function kindsWords(kinds) {
  const map = kinds && typeof kinds === 'object' ? kinds : {}
  const keys = Object.keys(map).filter((k) => Number(map[k]) > 0)
  keys.sort((a, b) => (KIND_ORDER.indexOf(a) + 1 || 99) - (KIND_ORDER.indexOf(b) + 1 || 99))
  return keys.map((k) => `${mailKindLabel(k)} ${map[k]}`).join(' · ')
}

/** A job's messages, newest first, from the role read's `mail` (oldest first). */
export function mailJobRows(mail = []) {
  return asList(mail).filter((x) => x && typeof x === 'object').map((x, i) => ({
    id: clean(x.id) || `mail-${i}`,
    kind: clean(x.kind) || 'unknown',
    kindLabel: clean(x.kind_label) || mailKindLabel(x.kind),
    subject: clean(x.subject) || clean(x.kind_label) || 'Email',
    fromName: clean(x.from?.name) || 'Someone',
    fromDomain: clean(x.from?.domain),
    when: clean(x.when),
    on: clean(x.on),
    deadline: clean(x.deadline),
    deadlineWhen: clean(x.deadline_when),
    attachments: Math.max(0, Number(x.attachments) || 0),
    url: httpUrl(x.open_url),
  })).reverse()
}

/** Senders who wrote in person, for Network's Mail tab, with the jobs their mail is tied to named from roles. */
export function mailPeopleRows(people = [], roles = null) {
  const lookup = roles && typeof roles === 'object' && roles.roles && typeof roles.roles === 'object' ? roles.roles : (roles && typeof roles === 'object' ? roles : {})
  const labelOf = (appId) => {
    const id = clean(appId)
    const r = lookup[id]
    const company = clean(r?.company), role = clean(r?.role)
    if (role) return company ? `${company} · ${role}` : role
    return titleFromAppId(id, company) || id
  }
  return asList(people).filter((p) => p && typeof p === 'object' && clean(p.name)).map((p) => {
    const name = clean(p.name)
    const words = name.replace(/[^A-Za-z0-9 ]/g, ' ').trim().split(/\s+/).filter(Boolean)
    return {
      id: clean(p.id) || `mail-sender:${clean(p.domain)}:${name}`,
      name,
      domain: clean(p.domain),
      initials: words.slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?',
      messages: Math.max(0, Number(p.messages) || 0),
      kinds: p.kinds && typeof p.kinds === 'object' ? p.kinds : {},
      kindsText: kindsWords(p.kinds),
      lastOn: clean(p.last_on),
      lastWhen: clean(p.last_when),
      lastSubject: clean(p.last_subject),
      apps: asList(p.apps).map((id) => ({ id: clean(id), label: labelOf(id) })).filter((a) => a.id),
    }
  }).sort((a, b) => String(b.lastOn).localeCompare(String(a.lastOn)) || a.name.localeCompare(b.name))
}

/** Under the desk's mail activity: totals, day rows newest first and a one-line summary. Null without a read. */
export function mailActivityView(activity = null) {
  if (!activity || typeof activity !== 'object') return null
  const raw = activity.total && typeof activity.total === 'object' ? activity.total : {}
  const total = {
    read: Number(raw.read) || 0, noise: Number(raw.noise) || 0, tied: Number(raw.tied) || 0,
    byTimeline: Number(raw.by_timeline) || 0, logged: Number(raw.logged) || 0,
    ambiguous: Number(raw.ambiguous) || 0, unsorted: Number(raw.unsorted) || 0,
  }
  const days = asList(activity.days).filter((d) => d && typeof d === 'object').map((d) => ({
    on: clean(d.on), when: clean(d.when) || clean(d.on),
    read: Number(d.read) || 0, noise: Number(d.noise) || 0, tied: Number(d.tied) || 0,
    logged: Number(d.logged) || 0, ambiguous: Number(d.ambiguous) || 0, unsorted: Number(d.unsorted) || 0,
  }))
  const parts = []
  if (total.read) parts.push(`${total.read} messages read`)
  if (total.tied) parts.push(`${total.tied} tied to jobs`)
  if (total.unsorted) parts.push(`${total.unsorted} to sort`)
  const summary = parts.length ? parts.join(' · ') : 'No mail read yet'
  return { total, days, summary, lastDay: days[0]?.on ?? null, lastWhen: days[0]?.when ?? null }
}

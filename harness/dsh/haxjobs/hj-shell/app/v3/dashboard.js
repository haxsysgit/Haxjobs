// UI-2, 16 December 2026: the For you dashboard's pure shaping. Every number comes from a real read: the pipeline
// from the jobs tabs, mail from the mail and mail_activity reads, the watch from watch, people and events from their
// reads. Nothing here invents history.
import { lastReadLabel } from './connectors.js'
import { dateFormat } from '../when.js'

const clean = (v) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '')
const asList = (v) => (Array.isArray(v) ? v : [])
const num = (v) => (Number.isFinite(Number(v)) ? Math.max(0, Number(v)) : 0)
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** "16 Dec" from a YYYY-MM-DD or ISO string. */
export function shortDay(value) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value ?? ''))
  return m ? `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]}` : clean(value)
}

/** The person's date and hour at an instant, for the greeting and the "today" comparisons. */
export function momentOf(now = Date.now()) {
  const ms = now instanceof Date ? now.getTime() : Number(now)
  const date = new Date(Number.isFinite(ms) ? ms : Date.now())
  try {
    const parts = dateFormat('en-GB', {
      weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', hourCycle: 'h23',
    }).formatToParts(date)
    const p = Object.fromEntries(parts.map((x) => [x.type, x.value]))
    const hour = Number(p.hour)
    return {
      dateKey: dateFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit' }).format(date),
      day: `${p.weekday} ${Number(p.day)} ${p.month}`,
      hour,
      greeting: hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening',
    }
  } catch {
    const hour = date.getUTCHours()
    return { dateKey: date.toISOString().slice(0, 10), day: `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]}`, hour, greeting: hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening' }
  }
}

/** "Good morning, Sam", or "Good morning" when the person read has no name. */
export function greetingLine(now, firstName = '') {
  const m = momentOf(now)
  const name = clean(firstName)
  return { greeting: name ? `${m.greeting}, ${name}` : m.greeting, day: m.day, dateKey: m.dateKey, hour: m.hour }
}

/**
 * The search in four stages: found and not looked at yet (Hax's work), wanting the person's answer (theirs), sent, and
 * replies. `asks` is the same list the Jobs page asks through (jobs-view.js decisions), so the two never disagree; until
 * it is read, the tabs' own counts stand in. An unchecked find is never counted as something the person must decide.
 */
export function pipeline(jobsRead = null, asks = null) {
  const tabs = asList(jobsRead?.tabs).filter((t) => t && typeof t === 'object')
  const count = (id) => num(tabs.find((t) => t.id === id)?.count)
  const newCount = count('new'), worth = count('worth'), ready = count('ready'), sent = count('sent'), back = count('back'), later = count('later'), aside = count('aside')
  const packed = asks ? asks.filter((r) => clean(r?.stage).toLowerCase() === 'packed').length : ready
  const answer = asks ? asks.length : worth + ready
  const total = newCount + answer + sent + back
  const tile = (id, label, value, sub, link, tone, icon) => ({
    id, label, value, sub, link, tone, icon, share: total > 0 ? Math.min(1, value / total) : 0,
  })
  return {
    total, later, aside, newCount, worth,
    tiles: [
      tile('found', 'New finds', newCount, newCount ? 'Hax checks these first' : 'All looked at', { type: 'jobs', tab: 'found' }, 'blue', 'tray'),
      tile('answer', 'Want your answer', answer, !answer ? 'Nothing waits on you' : packed === answer ? 'Ready to send' : packed ? `${packed} ready to send` : 'Worth a look', { type: 'jobs', tab: 'decide' }, 'amber', 'file'),
      tile('sent', 'Sent', sent, sent ? 'Waiting for a reply' : 'Nothing sent yet', { type: 'jobs', tab: 'sent' }, 'ink', 'send'),
      tile('replies', 'Replies', back, back ? 'Heard back from employers' : 'No replies yet', { type: 'jobs', tab: 'back' }, 'green', 'mail'),
    ],
  }
}

/** The mail card: shared Gmail state, last read, and the donut split tied / to sort / bulk or other. */
export function mailCard(mailRead = null, activityRead = null) {
  const accounts = asList(mailRead?.accounts).filter((a) => a && typeof a === 'object')
  const account = accounts.find((a) => a.provider === 'gmail') || accounts[0] || null
  const connected = Boolean(account && account.connected === true && account.needs_reconnect !== true)
  const needsReconnect = Boolean(account && account.needs_reconnect === true)
  const lastRead = connected && account?.synced_at ? lastReadLabel(account.synced_at) : null
  const raw = activityRead?.total && typeof activityRead.total === 'object' ? activityRead.total : {}
  const read = num(raw.read), tied = num(raw.tied), unsorted = num(raw.unsorted)
  const bulk = Math.max(0, read - tied - unsorted)
  const segments = [
    { key: 'tied', label: 'tied to jobs', value: tied, tone: 'blue' },
    { key: 'sort', label: 'to sort', value: unsorted, tone: 'amber' },
    { key: 'bulk', label: 'bulk or other', value: bulk, tone: 'muted' },
  ].filter((s) => s.value > 0)
  const gmailReady = mailRead?.gmail_client_ready !== false
  return {
    connected, needsReconnect, gmailReady, lastRead, read, tied, unsorted, bulk, segments,
    records: num(account?.records),
    status: connected ? 'Connected' : needsReconnect ? 'Sign-in needed' : gmailReady ? 'Not connected' : 'Not set up',
    link: { type: 'you', tab: 'connectors', connector: 'gmail' },
  }
}

/** The watch card: last look, next look, boards and new roles. */
export function watchCard(watchRead = null, now = Date.now()) {
  const today = momentOf(now).dateKey
  const lastDay = clean(watchRead?.last_day)
  const lastTime = clean(watchRead?.last_run_when)
  const lastWhen = watchRead?.last_run_when ? (lastDay && lastDay !== today ? `${shortDay(lastDay)} ${lastTime}` : lastTime) : null
  return {
    lastWhen,
    // Plan 048: only someone whose plan looks at job boards has a Watchtower to speak of.
    inUse: watchRead?.in_use !== false,
    nextWhen: watchRead?.in_use === false ? null : clean(watchRead?.next_run_when) || null,
    boards: num(watchRead?.read?.boards),
    found: num(watchRead?.last_found),
    configured: watchRead?.configured !== false,
    link: { type: 'watch' },
  }
}

/** The five signal tiles at the foot of the dashboard: Jobs, People, Events, Mail, The watch. */
export function signalTiles({ jobs = null, network = null, wayin = null, events = null, mail = null, watch = null, contacts = 0, now = Date.now() } = {}) {
  const pipe = pipeline(jobs)
  const mailState = mailCard(mail, null)
  const watchState = watchCard(watch, now)
  // Plan 035: the People tile uses the Network people summary, not the way-in step count. `wayin` stays as a fallback for
  // callers that have no network read; Hub passes `network`.
  const overdue = network ? num(network.overdue) : num(wayin?.counts?.overdue)
  const peopleCount = num(network?.people ?? contacts)
  const today = momentOf(now).dateKey
  const upcoming = asList(events?.events).filter((e) => e && typeof e === 'object' && clean(e.date) >= today).sort((a, b) => String(a.date).localeCompare(String(b.date)))
  const nextEvent = upcoming[0] || null
  return [
    { key: 'jobs', label: 'Jobs', icon: 'jobs', value: `${pipe.tiles[1].value} want your answer`, sub: `${pipe.tiles[2].value} sent · ${pipe.tiles[3].value} replies`, link: { type: 'jobs', tab: 'decide' }, tone: 'blue' },
    { key: 'people', label: 'People', icon: 'people', value: overdue ? `${overdue} overdue` : `${peopleCount} people`, sub: overdue ? `${peopleCount} people in your network` : `${peopleCount} in your network`, link: { type: 'network' }, tone: overdue ? 'amber' : 'blue' },
    { key: 'events', label: 'Events', icon: 'clock', value: upcoming.length ? `${upcoming.length} coming up` : 'None soon', sub: nextEvent ? `${shortDay(nextEvent.date)} · ${clean(nextEvent.name)}` : 'Nothing in the next two weeks', link: { type: 'network', tab: 'events' }, tone: 'ink' },
    { key: 'mail', label: 'Mail', icon: 'mail', value: mailState.status, sub: mailState.connected && mailState.lastRead ? `Last read ${mailState.lastRead}` : mailState.gmailReady ? 'Connect Gmail in You' : 'Google sign-in not set up', link: mailState.link, tone: mailState.connected ? 'green' : mailState.needsReconnect ? 'red' : 'ink' },
    { key: 'watch', label: 'The watch', icon: 'eye', value: watchState.nextWhen ? `Next ${watchState.nextWhen}` : 'No next look', sub: watchState.lastWhen ? `Last look ${watchState.lastWhen} · ${watchState.found} new` : 'Not looked yet', link: watchState.link, tone: 'ink' },
  ]
}

/** One compact icon/tone for a trail row's kind. */
export function trailVisual(kind) {
  switch (kind) {
    case 'offer': return { icon: 'check', tone: 'green' }
    case 'staged': return { icon: 'send', tone: 'green' }
    case 'submitted': return { icon: 'send', tone: 'blue' }
    case 'reply': return { icon: 'mail', tone: 'blue' }
    case 'interview': return { icon: 'clock', tone: 'green' }
    case 'rejection': return { icon: 'minus', tone: 'muted' }
    case 'scored': return { icon: 'check', tone: 'green' }
    case 'watch': return { icon: 'eye', tone: 'blue' }
    case 'contact_found': return { icon: 'people', tone: 'blue' }
    case 'outreach': return { icon: 'send', tone: 'blue' }
    case 'binned': return { icon: 'minus', tone: 'muted' }
    case 'saved': return { icon: 'clock', tone: 'amber' }
    default: return { icon: 'minus', tone: 'ink' }
  }
}

// Plan 047 S1: the redesigned For you hero and its right-hand column.

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

/** The hero greeting: "Welcome back" within two hours of the last visit, else the time of day, with the first name. */
export function heroGreeting(now, firstName = '', lastSeen = 0) {
  const g = greetingLine(now, firstName)
  const nowMs = now instanceof Date ? now.getTime() : Number(now)
  const seen = Number(lastSeen)
  const back = seen > 0 && Number.isFinite(nowMs) && nowMs - seen >= 0 && nowMs - seen < 2 * 3600 * 1000
  const name = clean(firstName)
  return { ...g, greeting: back ? (name ? `Welcome back, ${name}` : 'Welcome back') : g.greeting, back }
}

/**
 * What the hero says. Hax writes the headline (foryou.headline, checked by hj foryou headline); the app never writes
 * sentences of its own here. Without a headline that still holds, the hero shows the top waiting need in its own
 * words, or that nothing waits.
 */
export function heroContent({ foryou = null, needs = [], approvals = 0 } = {}) {
  const h = foryou && typeof foryou === 'object' ? foryou.headline : null
  const waiting = asList(needs).filter((n) => n && typeof n === 'object')
  const more = Math.max(0, waiting.length + num(approvals) - 1)
  if (h && clean(h.headline)) {
    const actions = asList(h.actions).filter((a) => a && clean(a.label)).slice(0, 2).map((a) => ({ kind: clean(a.kind), label: clean(a.label), target: clean(a.target) }))
    return { source: 'hax', about: clean(h.about), headline: clean(h.headline), line: clean(h.line), actions, more: h.about === 'clear' ? 0 : more }
  }
  if (num(approvals) > 0) {
    return { source: 'app', about: 'approvals', headline: num(approvals) === 1 ? 'An approval is waiting for you.' : `${num(approvals)} approvals are waiting for you.`, line: '', actions: [{ kind: 'needs', label: 'Open Needs you', target: '' }], more: Math.max(0, more) }
  }
  const top = waiting[0]
  if (top) {
    const line = clean(top.say) && clean(top.say) !== clean(top.title) ? clean(top.say) : (clean(top.work) !== clean(top.title) ? clean(top.work) : '')
    return { source: 'app', about: clean(top.id), headline: clean(top.title) || clean(top.work), line, actions: [{ kind: 'need', label: 'Open it', target: clean(top.id) }], more }
  }
  return { source: 'app', about: 'clear', headline: 'Nothing needs you right now.', line: '', actions: [], more: 0 }
}

/** Follow-ups due now, at most two, and how many more are a week late or worse: those are counted, never dropped. */
export function followUps(rows = []) {
  const list = asList(rows).filter(Boolean)
  return { shown: list.filter((r) => r.group === 'due').slice(0, 2), late: list.filter((r) => r.group === 'stale').length }
}

/**
 * Coming up: events, dated needs, closing dates of jobs that want the person's answer, and what the agreed plan does
 * next, in the next seven days, soonest first. A need up to a week late comes first and says when it was due.
 */
export function comingUp({ events = null, needs = [], jobs = [], plan = null, now = Date.now(), limit = 4 } = {}) {
  const today = momentOf(now).dateKey
  const end = new Date(Date.parse(`${today}T00:00:00Z`) + 7 * 86400000).toISOString().slice(0, 10)
  const dayOf = (iso) => { const d = new Date(`${iso}T12:00:00Z`); return Number.isNaN(d.getTime()) ? '' : WEEKDAYS[d.getUTCDay()] }
  const shift = (n) => new Date(Date.parse(`${today}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10)
  const rows = []
  for (const e of asList(events?.events)) {
    const date = clean(e?.date).slice(0, 10)
    if (!date || date < today || date > end) continue
    rows.push({ key: `event:${clean(e.id) || clean(e.name)}:${date}`, date, day: date === today ? 'Today' : dayOf(date), title: clean(e.name), detail: [clean(e.where || e.location), clean(e.time)].filter(Boolean).join(', '), link: { type: 'network', tab: 'events' }, soon: date <= new Date(Date.parse(`${today}T00:00:00Z`) + 2 * 86400000).toISOString().slice(0, 10) })
  }
  for (const n of asList(needs)) {
    const date = clean(n?.due).slice(0, 10)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < shift(-7) || date > end) continue
    const day = date === shift(-1) ? 'Due yesterday' : date < today ? `Due ${shortDay(date)}` : date === today ? 'Today' : dayOf(date)
    rows.push({ key: `need:${clean(n.id)}`, date, day, appId: n.app_id ?? null, title: clean(n.title) || clean(n.work), detail: '', link: n.app_id ? { type: 'job', appId: n.app_id } : { type: 'needs' }, soon: date <= new Date(Date.parse(`${today}T00:00:00Z`) + 2 * 86400000).toISOString().slice(0, 10) })
  }
  for (const j of asList(jobs)) {
    const date = clean(j?.closes).slice(0, 10)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < today || date > end || rows.some((r) => r.appId && r.appId === j.app_id)) continue
    rows.push({ key: `closes:${j.app_id}`, date, day: `Closes ${date === today ? 'today' : date === shift(1) ? 'tomorrow' : dayOf(date)}`, title: [clean(j.company), clean(j.role)].filter(Boolean).join(', '), detail: '', link: { type: 'job', appId: j.app_id }, soon: date <= shift(2) })
  }
  for (const step of asList(plan?.next)) {
    // The margin is for dates the person has to act on. Hax's own scheduled checks stay in Hax and the plan.
    if (step?.who !== 'you') continue
    const at = new Date(step?.at ?? '')
    if (Number.isNaN(at.getTime())) continue
    const { dateKey: date } = momentOf(at.getTime())
    if (date < today || date > end) continue
    const time = dateFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(at)
    rows.push({ key: `plan:${clean(step.strategy)}:${clean(step.label)}`, date, time, day: date === today ? 'Today' : dayOf(date), title: clean(step.label), detail: `${time}, yours to do`, link: { type: 'plan', id: clean(step.strategy) }, soon: false })
  }
  rows.sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? '').localeCompare(b.time ?? '') || a.title.localeCompare(b.title))
  return rows.slice(0, limit)
}

/**
 * Plan 047 S1 (owner, 21 December: "missing something"): how the search is moving. From the hub's last 14 days of
 * events only: roles found by the watch, roles packed, applications sent and replies, this week against last week,
 * and one bar per day of work done. Nothing is estimated; a day with no events is an empty bar.
 */
export function weekMovement(items = [], now = Date.now()) {
  const today = momentOf(now).dateKey
  const dayMs = 86400000
  const base = Date.parse(`${today}T00:00:00Z`)
  const keyOf = (offset) => new Date(base - offset * dayMs).toISOString().slice(0, 10)
  const days = Array.from({ length: 14 }, (_, i) => ({ day: keyOf(13 - i), work: 0 }))
  const index = new Map(days.map((d, i) => [d.day, i]))
  const blank = () => ({ found: 0, packed: 0, sent: 0, replies: 0 })
  const week = blank(), last = blank()
  for (const item of asList(items)) {
    if (!item || typeof item !== 'object') continue
    const day = clean(item.day) || clean(item.at).slice(0, 10)
    const at = index.get(day)
    if (at === undefined) continue
    const into = at >= 7 ? week : last
    const kind = clean(item.kind)
    let work = 0
    if (kind === 'watch') { into.found += num(item.found); work = 1 }
    else if (kind === 'staged') { into.packed += 1; work = 1 }
    else if (kind === 'submitted') { into.sent += 1; work = 1 }
    else if (kind === 'reply' || kind === 'interview' || kind === 'offer') { into.replies += 1; work = 1 }
    else if (kind === 'scored' || kind === 'outreach' || kind === 'contact_found') work = 1
    days[at].work += work
  }
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`
  const said = (w) => [w.sent ? `${plural(w.sent, 'sent', 'sent')}` : '', w.replies ? plural(w.replies, 'reply', 'replies') : '', w.packed ? `${w.packed} packed` : ''].filter(Boolean).join(', ')
  const now7 = said(week), then7 = said(last)
  const sentence = now7
    ? `This week: ${now7}.${then7 ? ` Last week: ${then7}.` : ' Nothing last week.'}`
    : then7 ? `Quiet so far this week. Last week: ${then7}.` : 'No applications or replies in the last two weeks.'
  const peak = Math.max(1, ...days.map((d) => d.work))
  return { week, last, days: days.map((d, i) => ({ ...d, share: d.work / peak, thisWeek: i >= 7, today: d.day === today })), sentence, byTile: { found: week.found, answer: week.packed, sent: week.sent, replies: week.replies } }
}

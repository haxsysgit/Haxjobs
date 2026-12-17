// UI-2, 16 December 2026: the For you dashboard's pure shaping. Every number comes from a real read: the pipeline
// from the jobs tabs, mail from the mail and mail_activity reads, the watch from watch, people and events from their
// reads, and the radar tokens from the newest hub items and those same counts. Nothing here invents history.
import { lastReadLabel } from './connectors.js'

const clean = (v) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '')
const asList = (v) => (Array.isArray(v) ? v : [])
const num = (v) => (Number.isFinite(Number(v)) ? Math.max(0, Number(v)) : 0)
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** "16 Dec" from a YYYY-MM-DD or ISO string. */
export function shortDay(value) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value ?? ''))
  return m ? `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]}` : clean(value)
}

/** London date and hour of an instant, for the greeting and the "today" comparisons. */
export function londonMoment(now = Date.now()) {
  const ms = now instanceof Date ? now.getTime() : Number(now)
  const date = new Date(Number.isFinite(ms) ? ms : Date.now())
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/London', weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', hourCycle: 'h23',
    }).formatToParts(date)
    const p = Object.fromEntries(parts.map((x) => [x.type, x.value]))
    const hour = Number(p.hour)
    return {
      dateKey: `${date.toLocaleDateString('en-CA', { timeZone: 'Europe/London' })}`,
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
  const m = londonMoment(now)
  const name = clean(firstName)
  return { greeting: name ? `${m.greeting}, ${name}` : m.greeting, day: m.day, dateKey: m.dateKey, hour: m.hour }
}

/**
 * The pipeline bento: four tiles from jobs.tabs (to decide = new + worth, getting ready, sent, replies), each with
 * its share of the active pipeline for the ring, plus Later and Put aside as quiet extras. No invented sparkline.
 */
export function pipeline(jobsRead = null) {
  const tabs = asList(jobsRead?.tabs).filter((t) => t && typeof t === 'object')
  const count = (id) => num(tabs.find((t) => t.id === id)?.count)
  const newCount = count('new'), worth = count('worth'), ready = count('ready'), sent = count('sent'), back = count('back'), later = count('later'), aside = count('aside')
  const decide = newCount + worth
  const total = decide + ready + sent + back
  const tile = (id, label, value, sub, link, tone, icon) => ({
    id, label, value, sub, link, tone, icon, share: total > 0 ? Math.min(1, value / total) : 0,
  })
  return {
    total, later, aside, newCount, worth,
    tiles: [
      tile('decide', 'To decide', decide, decide ? `${newCount} new · ${worth} worth a look` : 'Nothing waiting for a look', { type: 'jobs', tab: 'decide' }, 'blue', 'tray'),
      tile('ready', 'Getting ready', ready, ready ? 'Packed and waiting on you' : 'Nothing packed yet', { type: 'jobs', tab: 'ready' }, 'amber', 'file'),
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
  const today = londonMoment(now).dateKey
  const lastDay = clean(watchRead?.last_day)
  const lastTime = clean(watchRead?.last_run_when)
  const lastWhen = watchRead?.last_run_when ? (lastDay && lastDay !== today ? `${shortDay(lastDay)} ${lastTime}` : lastTime) : null
  return {
    lastWhen,
    nextWhen: clean(watchRead?.next_run_when) || null,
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
  const today = londonMoment(now).dateKey
  const upcoming = asList(events?.events).filter((e) => e && typeof e === 'object' && clean(e.date) >= today).sort((a, b) => String(a.date).localeCompare(String(b.date)))
  const nextEvent = upcoming[0] || null
  return [
    { key: 'jobs', label: 'Jobs', icon: 'jobs', value: `${pipe.tiles[0].value} to decide`, sub: `${pipe.tiles[2].value} sent · ${pipe.tiles[3].value} replies`, link: { type: 'jobs', tab: 'decide' }, tone: 'blue' },
    { key: 'people', label: 'People', icon: 'people', value: overdue ? `${overdue} overdue` : `${peopleCount} people`, sub: overdue ? `${peopleCount} people in your network` : `${peopleCount} in your network`, link: { type: 'network' }, tone: overdue ? 'amber' : 'blue' },
    { key: 'events', label: 'Events', icon: 'clock', value: upcoming.length ? `${upcoming.length} coming up` : 'None soon', sub: nextEvent ? `${shortDay(nextEvent.date)} · ${clean(nextEvent.name)}` : 'Nothing in the next two weeks', link: { type: 'network', tab: 'events' }, tone: 'ink' },
    { key: 'mail', label: 'Mail', icon: 'mail', value: mailState.status, sub: mailState.connected && mailState.lastRead ? `Last read ${mailState.lastRead}` : mailState.gmailReady ? 'Connect Gmail in You' : 'Google sign-in not set up', link: mailState.link, tone: mailState.connected ? 'green' : mailState.needsReconnect ? 'red' : 'ink' },
    { key: 'watch', label: 'The watch', icon: 'eye', value: watchState.nextWhen ? `Next ${watchState.nextWhen}` : 'No next look', sub: watchState.lastWhen ? `Last look ${watchState.lastWhen} · ${watchState.found} new` : 'Not looked yet', link: watchState.link, tone: 'ink' },
  ]
}

const initialsOf = (company, role = '') => {
  const text = clean(company) || clean(role)
  const words = text.replace(/[^A-Za-z0-9 ]/g, ' ').trim().split(/\s+/).filter(Boolean)
  if (!words.length) return '·'
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase()
  return words.slice(0, 2).map((w) => w[0]).join('').toUpperCase()
}
const KIND_TONE = { offer: 'green', staged: 'green', interview: 'green', reply: 'blue', scored: 'blue', submitted: 'ink', rejection: 'muted', saved: 'amber', watch: 'blue' }
const KIND_LABEL = { offer: 'offer', staged: 'packed', interview: 'interview', reply: 'replied', scored: 'checked', submitted: 'sent', rejection: 'said no' }

/**
 * The orbit tokens for the hero radar: up to three recent employer marks from the hub trail, then People, Mail,
 * Watch and Notifications counts. Every token links to its place; a token never invents a number.
 */
export function radarTokens({ hubItems = [], foryou = null, notifUnread = null, mail = null, activity = null, watch = null, contacts = 0 } = {}) {
  const tokens = []
  const seen = new Set()
  for (const item of asList(hubItems)) {
    if (!item || typeof item !== 'object') continue
    if (item.kind === 'watch' || item.kind === 'run') continue
    const company = clean(item.company)
    if (!company || seen.has(company.toLowerCase())) continue
    seen.add(company.toLowerCase())
    const role = clean(item.role)
    tokens.push({
      id: `role:${company}:${item.app_id || tokens.length}`,
      type: 'role',
      label: company,
      name: role || company,
      initials: initialsOf(company, role),
      tone: KIND_TONE[item.kind] || 'blue',
      note: KIND_LABEL[item.kind] || 'in your search',
      link: item.app_id ? { type: 'job', appId: item.app_id } : { type: 'jobs', tab: 'decide' },
    })
    if (tokens.length >= 3) break
  }
  const counts = foryou?.counts && typeof foryou.counts === 'object' ? foryou.counts : {}
  const mailState = mailCard(mail, activity)
  tokens.push({ id: 'people', type: 'people', label: 'People', icon: 'people', count: num(contacts), tone: 'blue', note: 'people in your network', link: { type: 'network' } })
  tokens.push({ id: 'mail', type: 'mail', label: 'Mail', icon: 'mail', count: mailState.tied || mailState.read, tone: mailState.connected ? 'green' : 'muted', note: mailState.connected ? `${mailState.tied} tied to jobs` : mailState.status, link: mailState.link })
  tokens.push({ id: 'watch', type: 'watch', label: 'Watch', icon: 'eye', count: num(watch?.last_found), tone: 'blue', note: 'new roles last look', link: { type: 'watch' } })
  tokens.push({ id: 'notifications', type: 'notifications', label: 'Notifications', icon: 'bell', count: num(notifUnread ?? counts.unread), tone: 'amber', note: 'unread notifications', link: { type: 'notifications' } })
  return tokens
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
    case 'scored': return { icon: 'check', tone: 'blue' }
    case 'watch': return { icon: 'eye', tone: 'blue' }
    case 'contact_found': return { icon: 'people', tone: 'blue' }
    case 'outreach': return { icon: 'send', tone: 'blue' }
    case 'binned': return { icon: 'minus', tone: 'muted' }
    case 'saved': return { icon: 'clock', tone: 'amber' }
    default: return { icon: 'minus', tone: 'ink' }
  }
}

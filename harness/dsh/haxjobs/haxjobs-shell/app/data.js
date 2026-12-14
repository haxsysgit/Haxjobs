// Plan 029: the prototype's data, filled from the app's own reads. Components import these live bindings; fill() puts
// each read in its place, so a rerender after fill shows the real search and never a mock.
export let person = { first: 'You' }
export let roles = []
export let decisions = []
export let happened = []
export let people = []
export let lines = []
export let groups = []
export let gaps = []
export let bank = { entries: [] }
export let accounts = []
export let mail = null
export let permissions = null
export let needs = null
export let foryou = null
export let jobs = null
export let read = { text: '' }
export let tracks = []
export let counts = {}
export let sideRows = []
export let summaries = []

const HANDS = /clean|kitchen|porter|catering|warehouse|operative|host|front of house|events|hospitality|picker|packer|steward|housekeep|caretaker/i
export const trackOf = (title = '') => (HANDS.test(title) ? 'hands' : 'career')
const first = (s) => String(s ?? '').trim().split(/\s+/)[0] || 'You'

const mailAccounts = (m) => (Array.isArray(m?.accounts) ? m.accounts : [])
const inboxConnected = (a) => a?.connected === true || a?.password_set === true

/** True when the mail read says an inbox has lapsed and needs the person to sign in again. */
export const mailNeedsReconnect = (m = mail) => mailAccounts(m).some((a) => a?.needs_reconnect === true)

/** True when the mail read says an inbox is connected and able to be read. */
export const mailConnected = (m = mail) => mailAccounts(m).some((a) => a && a.needs_reconnect !== true && inboxConnected(a))

/** True when the read says a Gmail inbox is connected or needs reconnecting. */
export const mailIsGmail = (m = mail) => mailAccounts(m).some((a) => a?.provider === 'gmail')

/** One calm word for the connection: needs_reconnect, connected, pending (no Google client yet), or none. */
export function mailStatus(m = mail) {
  if (mailNeedsReconnect(m)) return 'needs_reconnect'
  if (mailConnected(m)) return 'connected'
  if (m?.gmail_client_ready === false) return 'pending'
  return 'none'
}

/** Plan 011.5: the first-run screens in order. The email step sits after the review and before the last confirmation. */
export function setupScreens(path, a = {}) {
  const qs = (path?.qs ?? []).filter((q) => !q.when || (q.when.equals ?? []).includes(a[q.when.key]))
  return ['hello', 'path', 'name', 'where', 'rtw', ...qs.map((q) => q.key), 'done', 'want', 'when', 'doors', 'understood', 'email', 'may']
}

/** Where an answer's `next` lands: `may` goes through the email step until the inbox is connected or the step passed. */
export function setupTarget(screens, next, emailFinished) {
  return screens.indexOf(!emailFinished && next === 'may' ? 'email' : next)
}

/** A role's line, from the profile the assessment named, else from its title. */
export function lineOf(title = '') {
  const t = String(title).toLowerCase()
  const found = lines.find((l) => (l.covers ?? []).some((c) => t.includes(String(c).toLowerCase())) || t.includes(l.name.toLowerCase()))
  return found?.id ?? null
}

const roleList = (index) => Object.values(index?.roles ?? {})
  .filter((r) => r && r.company)
  .sort((a, b) => String(b.first_seen_at ?? '').localeCompare(String(a.first_seen_at ?? '')))
  .map((r) => ({ ...r, track: r.track ?? trackOf(r.role), profile: r.profile ?? null }))

const DECISION_COPY = (c, role) => {
  const [company, ...rest] = String(c.title ?? '').split(', ')
  return {
    id: c.id,
    kind: c.kind_label ?? 'Waiting for you',
    title: c.title ?? '',
    company: role?.company ?? company ?? '',
    role: role?.role ?? rest.join(', ') ?? '',
    why: c.why ?? '',
    when: c.when ?? '',
    answers: (c.answers ?? []).map((a) => ({ label: a.label, primary: a.primary, op: a.op, reply: a.reply })),
    app_id: c.app_id ?? null,
    track: trackOf(c.title),
  }
}

/** Fill every binding from the reads. Missing reads leave their part empty, never invented. */
export function fill(reads = {}) {
  const brief = reads.brief ?? {}
  const onboarding = reads.onboarding ?? null
  const profileIndex = reads.profiles ?? null
  const profileList = Array.isArray(profileIndex) ? profileIndex : (profileIndex?.profiles ?? [])
  const roleIndex = reads.roles ?? null
  const list = roleList(roleIndex)
  roles = list

  const answers = onboarding?.answers ?? {}
  person = { first: first(answers.name ?? brief?.person?.full_name ?? brief?.person?.name) }

  const flowLines = onboarding?.flow?.lines ?? []
  const lineRows = new Map()
  for (const p of profileList) lineRows.set(p.id, { id: p.id, name: p.name, kind: p.kind, covers: p.covers ?? [], from_tracks: p.from_tracks ?? [] })
  // A scored role names the line it was assessed for; keep that line in the window even when the profiles file has not
  // been written yet, so Roles never loses a role it has.
  for (const r of list) {
    if (!r.profile || lineRows.has(r.profile)) continue
    const f = flowLines.find((l) => l.id === r.profile)
    lineRows.set(r.profile, { id: r.profile, name: f?.name ?? r.profile, kind: f?.kind ?? r.track ?? 'office', covers: f?.covers ?? [] })
  }
  // A role assessed before profiles were named still has its old track, and every track belongs to a profile.
  const byTrack = new Map([...lineRows.values()].flatMap((p) => (p.from_tracks ?? []).map((t) => [t, p.id])))
  const byCover = (title) => {
    const t = String(title ?? '').toLowerCase()
    let best = null
    for (const p of lineRows.values()) for (const c of p.covers ?? []) if (t.includes(String(c).toLowerCase()) && (!best || String(c).length > best.len)) best = { id: p.id, len: String(c).length }
    return best?.id ?? null
  }
  roles = list.map((r) => ({ ...r, profile: r.profile ?? byTrack.get(r.track) ?? byCover(r.role) }))
  lines = [...lineRows.values()].map((p) => ({
    ...p,
    roles: roles.filter((r) => r.profile === p.id && (r.verdict === 'APPLY' || r.verdict === 'MAYBE')),
  }))

  const consultations = reads.today?.consultations ?? []
  decisions = consultations.map((c) => DECISION_COPY(c, list.find((r) => r.app_id === c.app_id)))
  // When Today has no consultations, the steps waiting in `next` are still what needs the person: draw each as the
  // prototype's card, with the role's own company and title.
  if (!decisions.length) {
    decisions = (reads.next?.steps ?? [])
      .filter((s) => s.app_id && (s.state === 'to_send' || s.state === 'replied'))
      .slice(0, 5)
      .map((s) => {
        const r = list.find((x) => x.app_id === s.app_id)
        const go = s.state === 'to_send'
        return {
          id: s.app_id, kind: go ? 'Go ahead?' : 'Waiting for you', title: [r?.company, r?.role].filter(Boolean).join(', ') || s.app_id,
          company: r?.company ?? s.app_id, role: r?.role ?? '', why: r?.why || (r?.verdict === 'APPLY' ? 'It matches the work you have done and the checks pass.' : 'It is close to your line; Hax would check a few things first.'), when: s.due ? 'By ' + String(s.due).slice(0, 10) : 'When you can',
          answers: go ? ['Send it', 'Later', 'Not this one'] : ['I have done it', 'Remind me'], app_id: s.app_id, track: r?.track ?? 'career',
        }
      })
  }
  happened = []
  counts = reads.brief?.counts ?? reads.today?.counts ?? {}
  tracks = []

  people = (reads.people?.contacts ?? reads.people?.people ?? []).map((p) => ({
    id: p.id,
    name: p.name ?? p.id,
    role: p.role ?? p.title ?? '',
    company: p.company ?? p.employer ?? 'Unknown',
    kind: p.kind ?? 'contact',
    stage: p.stage ?? null,
  }))

  const view = reads.profile ?? null
  const sections = view?.groups ?? view?.sections ?? []
  const allFacts = sections.flatMap((s) => s.facts ?? [])
  const subset = (prefix) => allFacts.filter((f) => String(f.path ?? '').startsWith(prefix))
  // The settings page asks for Work, Projects, Skills and Education; the model view groups facts by the part of the
  // record they sit in. Draw those four from the paths, and keep the rest of the sections for their own pages.
  const derived = [
    { id: 'work', title: 'Work', facts: subset('experience/') },
    { id: 'built', title: 'What you have built', facts: subset('project/').concat(subset('achievement/')) },
    { id: 'skills', title: 'Skills', facts: subset('skill/') },
    { id: 'education', title: 'Education', facts: subset('education/') },
  ].filter((g) => g.facts.length)
  groups = derived.length ? [...derived, ...sections] : sections
  gaps = view?.gaps ?? []
  bank = reads.bank ?? { entries: [] }
  accounts = reads.accounts?.accounts ?? []
  mail = reads.mail ?? null
  needs = reads.needs ?? null
  foryou = reads.foryou ?? null
  jobs = reads.jobs ?? null
  permissions = reads.onboarding?.permissions ?? null
  read = {
    text: view?.read?.text ?? onboarding?.read?.text ?? '',
    ...(view?.read ?? {}),
  }

  sideRows = list
  summaries = reads.next?.steps ?? []
}

/** Hax's read, or a line written from the record when the model has none yet. */
export function readText() {
  if (read?.text) return read.text
  if (groups.length) {
    const facts = groups.reduce((n, g) => n + (g.facts?.length ?? 0), 0)
    return `I have ${facts} things in your record and ${roles.length} roles I have read. Change anything that is wrong.`
  }
  const n = roles.length
  return n ? `I have read ${n} roles for you. Tell me what is wrong and I will change it.` : 'Tell me about yourself, and I will start looking.'
}

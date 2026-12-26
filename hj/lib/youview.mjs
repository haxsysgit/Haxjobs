// Plan 047 S4: the You page. One read that says what Hax understands about the person, and for every fact: where it came
// from, when it was last confirmed, what would change it, where it is used and what is wrong with it. Nothing is made up:
// a part with nothing on record says so. The three writes at the end are the person's own presses on the page.
import { readFileSync, existsSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import { loadModel } from './model.mjs'
import { paths } from './root.mjs'
import { readTimeline } from './timeline.mjs'
import { freshness } from './freshness.mjs'
import { citations, waitingOldCopies } from './oldcopies.mjs'
import { proposals } from './modelimprove.mjs'
import { withModelWrite } from './modellease.mjs'
import { modelConfirm, modelSet } from './modelset.mjs'
import { sourceWords } from './v3read.mjs'
import { currencyFor } from './place.mjs'
import { moneyIn } from './place-format.mjs'

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const has = (v) => v !== null && v !== undefined && v !== '' && !(Array.isArray(v) && !v.length)
const up = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s)
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const listed = (l) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0] ?? '')
const short = (s, n = 180) => { const t = String(s).replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, t.lastIndexOf(' ', n))}...` : t }

/** "2027-01-16" as "16 January 2027", "2023-03" as "March 2023", "present" as "now". Anything else stays as it is. */
export function dayWords(v) {
  const s = String(v ?? '')
  if (s === 'present') return 'now'
  const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(s)
  return m && MONTHS[m[2] - 1] ? `${m[3] ? `${Number(m[3])} ` : ''}${MONTHS[m[2] - 1]} ${m[1]}` : s
}
/** What the person typed for a day, as the record keeps it; null when it is not a day. */
export function readDay(words) {
  const s = String(words ?? '').trim().toLowerCase().replace(/(\d)(?:st|nd|rd|th)\b/, '$1').replace(/,/g, '')
  if (/^(now|present|today|still there|current)$/.test(s)) return 'present'
  if (/^\d{4}(-(0[1-9]|1[0-2])(-\d{2})?)?$/.test(s)) return s
  const m = /^(?:(\d{1,2}) )?([a-z]{3,9}) (\d{4})$/.exec(s)
  const month = m ? MONTHS.findIndex((x) => x.toLowerCase() === m[2] || x.slice(0, 3).toLowerCase() === m[2]) : -1
  if (month < 0) return null
  const two = (n) => String(n).padStart(2, '0')
  if (m[1] && new Date(Date.UTC(m[3], month, m[1])).getUTCDate() !== Number(m[1])) return null
  return `${m[3]}-${two(month + 1)}${m[1] ? `-${two(m[1])}` : ''}`
}
/** Any value as words. */
export function wordsOf(v) {
  if (!has(v)) return ''
  if (typeof v === 'boolean') return v ? 'Yes' : 'No'
  if (Array.isArray(v)) return v.every((x) => Array.isArray(x) && x.length === 2 && x.every((y) => typeof y === 'string')) ? v.map((x) => x.join(' to ')).join(', ') : v.map(wordsOf).filter(Boolean).join(', ')
  if (typeof v === 'object') return Object.entries(v).map(([k, x]) => { const w = wordsOf(x); return w && `${up(k.replace(/_/g, ' '))}: ${w}` }).filter(Boolean).join('. ')
  return dayWords(String(v).replace(/`/g, ''))
}

const MONEY = /^preference\/pay\.(floor|target_min|target_max)$/
/** A value as the page shows it, where its plain words would read like a form. */
function shown(path, v, model, currency = null) {
  const yours = (t) => t.replace(/\bthe owner's\b/gi, 'your').replace(/\bthe owner\b/gi, 'you')
  if (MONEY.test(path) && typeof v === 'number') return moneyIn(v, currency)
  if (v && typeof v === 'object' && !Array.isArray(v)) {
    if (path.endsWith('.phone')) return [v.country_code, v.number].filter(Boolean).join(' ')
    if (path.endsWith('.postal_address')) return ['line1', 'line2', 'city', 'postcode', 'country'].map((k) => v[k]).filter(Boolean).join(', ')
    if (path.endsWith('.links')) return Object.values(v).filter((x) => typeof x === 'string').map((x) => x.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')).join(', ')
    if (path.endsWith('.employment_status')) return [v.current_employer, v.since && `since ${dayWords(v.since)}`].filter(Boolean).join(', ') || wordsOf(v)
  }
  const words = yours(wordsOf(v))
  return /^[a-z]/.test(words) && !/^\S*[@/]|^\S+\.\S/.test(words) ? up(words) : words
}
const DATE_FIELD = /^(start|end|valid_until|granted_on|date_of_birth|since)$/
/** How a value can be changed on the page. Anything with a shape of its own goes through Hax, who keeps the shape. */
function editing(field, v) {
  if (DATE_FIELD.test(field) && typeof v === 'string') return { how: 'day', text: dayWords(v) }
  if (typeof v === 'string') return { how: 'text', text: v }
  if (typeof v === 'number') return { how: 'number', text: String(v) }
  if (Array.isArray(v) && v.length && v.every((x) => typeof x === 'string')) return { how: 'lines', text: v.join('\n') }
  return null
}

const NAMES = {
  'person/identity.full_name': 'Name', 'person/identity.given_name': 'First name', 'person/identity.family_name': 'Last name', 'person/identity.preferred_name': 'Called', 'person/identity.prefix': 'Title',
  'person/contact.city': 'Lives in', 'person/contact.postal_address': 'Address', 'person/contact.links': 'Links',
  'person/right-to-work.public_wording': 'Right to work', 'person/right-to-work.valid_until': 'Right to work ends', 'person/right-to-work.route': 'Route', 'person/right-to-work.granted_on': 'Given on', 'person/right-to-work.uk_residence': 'Time in the UK',
  'person/right-to-work.sponsorship_now': 'Needs sponsoring now', 'person/right-to-work.sponsorship_later': 'Needs sponsoring later',
  'person/availability.earliest_start': 'Can start', 'person/availability.notice': 'Notice', 'person/availability.employment_status': 'Working now', 'person/availability.dbs': 'DBS check',
  'preference/location.home': 'Home', 'preference/location.places': 'Where', 'preference/location.commute_ok': 'Will travel to', 'preference/location.office_days_ok': 'Days in an office', 'preference/location.relocate_to': 'Would move to',
  'preference/location.geographic_flexibility': 'How far', 'preference/location.training_locations': 'Would train in',
  'preference/pay.on_forms': 'Pay, on forms', 'preference/pay.floor': 'Lowest pay', 'preference/pay.target_min': 'Hopes for, from', 'preference/pay.target_max': 'Hopes for, up to', 'preference/pay.basis': 'About the pay', 'preference/contract.tie_ins': 'Tied in for',
  'preference/contract.type': 'Contract', 'preference/contract.on_forms': 'Contract, on forms', 'preference/shifts.preferred': 'Best hours', 'preference/shifts.late': 'Late hours', 'preference/shifts.held': 'Hours already taken',
  'preference/equality-answers.set': 'Equality questions',
}
const labelOf = (path) => NAMES[path] ?? up(path.split('.').at(-1).replace(/_/g, ' '))
const PARTS = { employer: 'Where', title: 'Job', start: 'From', end: 'To', location: 'Place', summary: 'What you did', arrangement: 'How', employment_type: 'Kind', name: 'Name', purpose: 'What it is', outcome_line: 'What came of it', outcome: 'What came of it', state: 'Now', links: 'Links', institution: 'Where', qualification: 'Course', subject: 'Subject', status: 'Finished', grade: 'Grade', covered: 'Covered', aim: 'Aim', why: 'Why', words: 'In your words', topic: 'About', since: 'Since' }
// What the app keeps for itself, and means nothing on the page.
const HIDDEN = /^(nameable|aliases|related|branches|agent|order|agreed_on|removed_on|profiles|keywords|sector_keywords|sources|rules|priority|how|themes|kind|of|said_on|on_forms|currency)$/
const SKILL_KINDS = { language: 'Languages', framework: 'Frameworks', library: 'Libraries', database: 'Databases', platform: 'Platforms', tool: 'Tools', practice: 'Ways of working' }
const RARELY = 'Rarely. Hax looks again only if something disagrees'
const CHANGES = [
  [/^person\/availability/, 'You take a job, leave one, or your notice changes'], [/^person\/contact/, 'You move, or get a new number or email'], [/^person\/right-to-work/, 'You say so, or a document shows it'],
  [/^(preference|track)\//, 'You say so, or you keep turning jobs down for it'], [/^project\//, 'The project changes, or you tell Hax'], [/^(skill|view)\//, 'You tell Hax'],
]
const LIMITS = { form_only: 'Only on forms that ask for it', qualify_if_used: 'Only with its explanation beside it', confirm_first: 'Not until you say it is right' }
const GROUPS = [['who', 'Who you are'], ['want', 'What you want'], ['work', 'Work and proof'], ['good', 'What you are good at']]

/** Which file a line is in, the way the person would say it. */
function fileNames(root) {
  const firms = new Map()
  try { for (const e of readTimeline(paths(root).timeline).events) if (e.app_id && e.company) firms.set(e.app_id, { company: e.company, role: e.role }) } catch { /* no timeline yet */ }
  return ({ file, app_id: id }) => {
    const name = file.split('/').at(-1).replace(/\.md$/, '')
    if (!id) return `Your ${name.replace(/-/g, ' ')} CV`
    const f = firms.get(id), to = f ? `${f.company}${f.role ? `, ${f.role}` : ''}` : up(id.replace(/^\d{4}-\d{2}-\d{2}-/, '').replace(/-/g, ' '))
    return `${{ cv: 'CV', cover: 'Letter', answers: 'Answers', outreach: 'Message' }[name] ?? up(name)} for ${to}`
  }
}

const idOf = (path) => String(path).split(/[.#]/)[0]
/** Two paths about the same thing: one names the other, or a part of it. */
const touches = (a, b) => a === b || a.startsWith(`${b}.`) || a.startsWith(`${b}#`) || b.startsWith(`${a}.`) || b.startsWith(`${a}#`)

export function youView(root, { now = new Date() } = {}) {
  const model = loadModel(root)
  const currency = currencyFor(root)
  if (!model) throw new Error('your record could not be read')
  const objects = model.objects ?? {}
  const all = Object.values(objects)
  const of = (type) => all.filter((o) => o.id.startsWith(`${type}/`))
  const val = (path) => { const [id, f] = path.split('.'); return objects[id]?.values?.[f] }
  const metaOf = (o, f) => ({ ...(o.meta?.default ?? {}), ...((f && o.meta?.[f]) || {}) })
  const saidOn = (source) => objects[source]?.values?.date ?? null
  const confirmedOn = (o, fields) => fields.map((f) => { const m = metaOf(o, f); return [m.confirmed_on, saidOn(m.source)].filter(Boolean).sort().at(-1) }).filter(Boolean).sort().at(-1) ?? null

  const newestPart = (o) => { const base = confirmedOn(o, ['default']), part = confirmedOn(o, Object.keys(o.values ?? {})); return part && (!base || part > base) ? part : null }
  const due = freshness(root, { model, now })
  const nameFile = fileNames(root)
  const old = waitingOldCopies(root, { now }).filter((c) => !c.first).map((c) => ({ id: c.id, path: c.path, name: nameFile(c), says: short(c.says), now: short(wordsOf(c.now), 120) }))
  const cited = citations(root).map((c) => ({ name: nameFile(c), cv: !c.app_id, cites: c.cites }))
  let bank = []
  try { bank = JSON.parse(readFileSync(paths(root).bank, 'utf8')).entries ?? [] } catch { bank = [] }
  const open = proposals(root).filter((p) => !p.answered)

  const facts = []
  /** One row: `about` lists every path it stands for, so whatever is known about any of them shows on it. */
  const add = (group, about, row) => {
    const o = objects[idOf(about[0])]
    const field = about[0].split('.')[1]
    const m = metaOf(o, field)
    const mine = (path) => about.some((a) => touches(path, a))
    const late = due.filter((f) => f.check && f.how === 'ask' && mine(f.path))
    const page = due.find((f) => f.check && f.how === 'page' && mine(f.path))
    const waiting = open.find((p) => mine(p.about))
    const lines = old.filter((c) => mine(c.path))
    const files = cited.filter((c) => c.cites.some(mine))
    const forms = bank.filter((e) => [].concat(e.answer_from ?? []).some((a) => mine(String(a)))).map((e) => e.wordings?.[0] ?? e.question).filter(Boolean)
    const known = due.find((f) => mine(f.path))
    const ended = Boolean(row.ended)
    facts.push({
      group, id: about[0], name: ['experience', 'project', 'education', 'track'].includes(o.id.split('/')[0]) ? o.values.name ?? o.values.employer ?? o.values.institution ?? row.label : row.label, ...row, minor: row.minor === true, ended,
      source: sourceWords(m.source), confirmed: confirmedOn(o, about.filter((a) => idOf(a) === o.id && a.includes('.')).map((a) => a.split('.')[1]).concat(field ? [] : ['default'])),
      // A job or project has many parts. When one of them is newer than the rest, the row says so without claiming them all.
      updated: /^(experience|project|education)\//.test(o.id) ? newestPart(o) : null,
      confirm: late[0]?.path ?? page?.path ?? known?.path ?? (field ? about[0] : null),
      changes: ended ? RARELY : known?.how === 'page' ? 'Your own page changes' : CHANGES.find(([re]) => re.test(o.id))?.[1] ?? (o.values?.end === 'present' ? 'A contract, an offer, a resignation or a payslip' : RARELY),
      limit: LIMITS[m.usage] ?? null,
      used: { cvs: files.filter((c) => c.cv).map((c) => c.name), papers: files.filter((c) => !c.cv).map((c) => c.name), forms },
      old: lines, question: waiting?.id ?? null,
      check: waiting ? 'Hax has a question' : late.length ? up(late[0].why) : lines.length ? `${lines.length} old ${lines.length === 1 ? 'copy' : 'copies'} left` : null,
      // Their own page is Hax's to read again, so it is said and never put to them.
      later: page ? 'Hax will read its page again before using it' : null,
    })
  }
  const partsOf = (o, skip = []) => Object.entries(o.values ?? {}).filter(([f, v]) => has(v) && !HIDDEN.test(f) && !skip.includes(f))
    .map(([f, v]) => ({ path: `${o.id}.${f}`, label: PARTS[f] ?? labelOf(`${o.id}.${f}`), value: wordsOf(v), edit: editing(f, v) }))
  // The few facts every application turns on come first; the rest are kept behind one press.
  const MAIN = /^person\/(identity\.full_name|contact\.(city|email|phone|links)|right-to-work\.(public_wording|valid_until)|availability\.(earliest_start|notice|employment_status|work_schedule))$|^preference\/(location\.(places|commute_ok|office_days_ok)|pay\.(on_forms|floor)|contract\.type|shifts\.preferred)$/
  const live = (o, f) => metaOf(o, f).usage !== 'history_only'

  const tracks = of('track').filter((o) => !['removed', 'declined'].includes(o.values?.state)).sort((a, b) => (a.values.priority ?? a.values.order ?? 99) - (b.values.priority ?? b.values.order ?? 99))
  for (const o of tracks) add('want', [`${o.id}.aim`, o.id], { label: 'Work', value: o.values.name ?? o.values.aim, parts: partsOf(o, ['state']) })
  for (const [type, group] of [['person', 'who'], ['preference', 'want']]) {
    for (const o of of(type).sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id))) {
      for (const [f, v] of Object.entries(o.values ?? {})) {
        const path = `${o.id}.${f}`
        if (!has(v) || !live(o, f) || f === 'currency') continue
        add(group, [path], { label: labelOf(path), value: shown(path, v, model, currency), minor: !MAIN.test(path), parts: [{ path, label: labelOf(path), value: shown(path, v, model, currency), edit: editing(f, v) }] })
      }
    }
  }
  const results = (id) => of('achievement').filter((a) => a.values?.of === id).flatMap((a) => [
    ...(a.values.details ?? []).filter((d) => has(d.text)).map((d) => ({ path: `${a.id}#${d.key}.text`, label: up(a.values.title ?? 'Result'), value: wordsOf(d.text), edit: editing('text', d.text) })),
    ...(a.values.details?.length ? [] : partsOf(a)),
  ])
  const about = (o) => [o.id, ...of('achievement').filter((a) => a.values?.of === o.id).map((a) => a.id)]
  const newest = (a, b) => ended(b).localeCompare(ended(a)) || String(b.values?.start ?? '').localeCompare(String(a.values?.start ?? ''))
  const ended = (o) => (o.values?.end === 'present' || !has(o.values?.end) ? '9999' : String(o.values.end))
  const span = (v) => [...new Set([v.start, v.end].filter(has).map(dayWords))].join(' to ')
  for (const o of of('experience').sort(newest)) add('work', about(o), { label: 'Job', value: [[o.values.title, o.values.employer].filter(Boolean).join(', '), span(o.values)].filter(Boolean).join('. '), ended: has(o.values.end) && o.values.end !== 'present', parts: [...partsOf(o), ...results(o.id)] })
  for (const o of of('project')) add('work', about(o), { label: 'Project', value: [o.values.name, o.values.outcome_line ?? o.values.purpose].filter(Boolean).join('. '), parts: [...partsOf(o), ...results(o.id)] })
  for (const o of of('education').sort(newest)) add('work', about(o), { label: 'Course', value: [o.values.qualification, String(o.values.qualification ?? '').includes(o.values.subject) ? null : o.values.subject, o.values.institution].filter(Boolean).join(', '), ended: true, parts: [...partsOf(o), ...results(o.id)] })
  for (const o of of('achievement').filter((a) => !objects[a.values?.of])) add('work', [o.id], { label: 'Result', value: o.values.title ?? wordsOf(o.values.summary), parts: [...partsOf(o, ['details']), ...(o.values.details ?? []).map((d) => ({ path: `${o.id}#${d.key}.text`, label: 'Detail', value: wordsOf(d.text), edit: editing('text', d.text) }))] })
  const kinds = new Map()
  for (const o of of('skill')) { const k = SKILL_KINDS[o.values?.kind] ?? 'Skills'; kinds.set(k, [...(kinds.get(k) ?? []), o]) }
  for (const [k, l] of [...kinds].sort((a, b) => b[1].length - a[1].length)) add('good', l.map((o) => o.id), { label: k, value: l.map((o) => o.values.name).filter(Boolean).sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' })).join(', '), parts: [] })
  for (const o of of('view')) add('good', [`${o.id}.words`, o.id], { label: 'How you work', value: short(o.values.words ?? o.values.topic, 140), parts: partsOf(o) })
  const gaps = of('gap').filter((o) => has(o.values?.what))
  if (gaps.length) add('good', gaps.map((o) => o.id), { label: 'Not yet', value: gaps.map((o) => o.values.what).join('. '), parts: gaps.map((o) => ({ path: `${o.id}.what`, label: 'Jobs ask for', value: wordsOf(o.values.what), edit: null })) })

  return {
    schema: 'hax.you/1', revision: model.revision, person: val('person/identity.full_name') ?? model.person ?? null,
    groups: GROUPS.map(([id, title]) => ({ id, title })), facts, old,
    glance: glance({ facts, val, of, tracks, results, cited, open, newest }),
    work: tracks.map((o) => readiness(o, { val, of, open, due })),
    changes: changesOf(root, { objects }),
  }
}
const ORDER = ['person/identity', 'person/contact', 'person/right-to-work', 'person/availability', 'person/background', 'person/equality', 'preference/location', 'preference/pay', 'preference/contract', 'preference/shifts', 'preference/equality-answers']

const OUTCOME = /\b(?:so that|which|cut|saved|grew|reduced|increased|improved|won|no longer|replaced|used by|ran|led)\b/i
/** Four short answers, each from the record as it stands. */
function glance({ facts, val, of, tracks, cited, open, newest }) {
  const dot = (s) => (s ? (/[.!?]$/.test(s) ? s : `${s}.`) : s)
  const jobs = of('experience').sort(newest)
  const now = jobs.filter((o) => o.values?.end === 'present')
  const job = (o) => [o.values.title, o.values.employer].filter(Boolean).join(' at ')
  const home = val('person/contact.city') ?? val('preference/location.home')
  // What they said about where they work now can be newer than the jobs listed: it comes first, never behind an older job.
  const at = val('person/availability.employment_status')?.current_employer, low = (x) => String(x ?? '').toLowerCase()
  const listedAlready = !at || now.some((o) => low(o.values.employer).includes(low(at)) || (o.values.employer && low(at).includes(low(o.values.employer))))
  const who = [!listedAlready ? dot(`Works at ${at}`) : null, now.length ? `${listedAlready ? '' : 'Also: '}${dot(listed(now.slice(0, 2).map(job)))}` : jobs[0] && listedAlready ? `Last job: ${dot(job(jobs[0]))}` : null, home ? `Lives in ${dot(wordsOf(home))}` : null].filter(Boolean)
  const places = val('preference/location.places')
  const pay = val('preference/pay.on_forms')
  const names = tracks.map((o) => o.values.name).filter(Boolean)
  const want = [names.length ? dot(names.length > 4 ? `${names.slice(0, 3).join(', ')} and ${names.length - 3} more` : listed(names)) : null, has(places) ? dot(up(wordsOf(Array.isArray(places) ? places.slice(0, 3) : places))) : null, has(pay) ? `Pay: ${dot(wordsOf(pay).toLowerCase())}` : null].filter(Boolean)
  // Their strongest proof is what their own CVs lead on: the job or project most of them rest on, and in it the result most of them use.
  const cvs = cited.filter((c) => c.cv), papers = cvs.length ? cvs : cited
  const rests = (test) => papers.filter((c) => c.cites.some(test)).length
  const proof = of('experience').concat(of('project')).map((o) => {
    const own = of('achievement').filter((a) => a.values?.of === o.id)
    const best = own.flatMap((a) => (a.values.details ?? []).filter((d) => has(d.text)).map((d) => ({ d, uses: rests((x) => x === `${a.id}#${d.key}`), made: OUTCOME.test(d.text) ? 1 : 0 })))
      .sort((x, y) => y.uses - x.uses || y.made - x.made || x.d.text.length - y.d.text.length)[0]
    return { o, d: best?.d, uses: rests((x) => idOf(x) === o.id || own.some((a) => idOf(x) === a.id)), depth: own.reduce((n, a) => n + (a.values.details?.length ?? 0), 0) }
  }).filter((x) => x.d).sort((x, y) => y.uses - x.uses || y.depth - x.depth)[0]
  const told = [...of('project').map((o) => [o, o.values?.outcome_line]), ...jobs.map((o) => [o, o.values?.summary])].find(([, x]) => has(x) && (/\d/.test(x) || OUTCOME.test(x)))
  const best = proof ? { text: dot(short(proof.d.text, 220)), from: proof.o.values.name ?? proof.o.values.employer ?? null } : told ? { text: dot(short(told[1], 220)), from: told[0].values.name ?? told[0].values.employer ?? null } : null
  const check = facts.filter((f) => f.check)
  return {
    who: who.join(' ') || null, want: want.join(' ') || null, proof: best,
    unsure: { questions: open.map((p) => ({ id: p.id, question: p.question })), check: check.filter((f) => !f.question).map((f) => ({ id: f.id, name: f.name, why: f.check })) },
  }
}

/** What Hax can do for one kind of work, and the first thing that stands in the way. */
function readiness(o, { val, of, open, due }) {
  const start = due.find((f) => f.path.startsWith('person/availability.') && f.check)
  const needs = [
    !has(val('person/right-to-work.public_wording')) && 'your right to work',
    !has(val('preference/location.places')) && !has(val('preference/location.home')) && 'where you can work',
    !of('experience').length && !of('project').length && 'something you have done',
    start && 'whether you can still start when you said',
  ].filter(Boolean)
  const asked = open.some((p) => idOf(p.about) === o.id)
  return { id: o.id, name: o.values.name ?? o.values.aim, aim: short(o.values.aim ?? '', 200) || null, ready: !needs.length && !asked, needs: needs.length ? `Hax needs to know ${listed(needs)}` : asked ? 'Hax has a question about this' : null }
}

/** Every change to the record, newest first: what it said, what it says, why, and whether it can be put back here. */
function changesOf(root, { objects }, limit = 40) {
  const file = join(paths(root).modelSources, 'CHANGES.jsonl')
  if (!existsSync(file)) return []
  const lines = readFileSync(file, 'utf8').split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l))
  const out = [], taken = new Set()
  for (const l of lines.reverse()) {
    if (out.length >= limit) break
    const path = l.paths?.[0]
    if (!['added', 'corrected', 'confirmed'].includes(l.action) || !path || /^(source|gap)\//.test(path)) continue
    const id = idOf(path), o = objects[id]
    if (!o) continue
    const field = path.includes('#') ? `details.${path.split('#')[1]}` : path.split('.').slice(1).join('.')
    const now = path.includes('#') ? null : field.split('.').reduce((v, k) => v?.[k], o.values)
    const i = (o.history ?? []).findLastIndex((h, n) => h.field === field && h.on === l.date && h.source === l.source && !taken.has(`${id}:${n}`))
    const h = i >= 0 ? o.history[i] : null
    if (h) taken.add(`${id}:${i}`)
    // A repair or a change to how a fact may be used says nothing the person would call a change.
    if (l.action === 'corrected' && !h) continue
    const latest = h && !(o.history ?? []).slice(i + 1).some((x) => x.field === field)
    out.push({
      id: `${l.revision}:${path}`, revision: l.revision, path, on: l.date, kind: l.action, about: nameOf(o, field),
      was: h ? short(wordsOf(h.was), 240) : null, now: short(wordsOf(h ? h.now : l.action === 'added' && !field ? o.values.name ?? o.values.title ?? '' : now), 240),
      why: short(String(l.why ?? '').replace(/; the old value is in history\.$/, '').replace(/\bthe owner's\b/gi, 'your')  .replace(/\bthe owner\b/gi, 'you').replace(/\s*\(Plan \d[^)]*\)/g, '').trim(), 240), source: sourceWords(l.source),
      can_undo: Boolean(latest && !path.includes('#') && has(h.was) && same(now, h.now)),
    })
  }
  return out
}
const WHAT = { start: 'start date', end: 'end date', employer: 'name', institution: 'name', title: 'job title', location: 'place', 'location.city': 'place', qualification: 'course' }
function nameOf(o, field) {
  const type = o.id.split('/')[0]
  if (['person', 'preference'].includes(type)) return labelOf(`${o.id}.${field || 'details'}`)
  const own = o.values.name ?? o.values.employer ?? o.values.title ?? o.values.qualification ?? o.values.topic ?? ''
  const part = field ? WHAT[field] ?? PARTS[field] ?? up(field.split('.').at(-1).replace(/_/g, ' ')) : ''
  return [own, part && part.toLowerCase()].filter(Boolean).join(', ')
}

// ---- the person's own presses ----

const day = (now) => now.toISOString().slice(0, 10)
const press = (root, run) => { try { return withModelWrite(root, { holder: `haxjobs-app ${process.pid}`, model: 'haxjobs-app' }, run) } catch (e) { return { ok: false, busy: true, error: String(e?.message ?? e) } } }
/** Each press is its own source, so two on the same day never share one. */
const mark = (path, now, text) => createHash('sha256').update(`${path}\n${now.toISOString()}\n${text}`).digest('hex').slice(0, 8)
const held = (root, path) => { const [id, f] = String(path).split('.'); const m = /^([^#]+)#([^.]+)\.(.+)$/.exec(path); const o = loadModel(root)?.objects?.[m ? m[1] : id]; return m ? o?.values?.details?.find((d) => d.key === m[2])?.[m[3]] : o?.values?.[f] }
const plainError = (out) => (out.ok || out.busy ? out : { ...out, error: String(out.error).replace(/^hj model \w+: /, '') })

/** The person changes one fact on the page. `was` is what the page showed, so a change made meanwhile is never lost. */
export function youChange(root, { path, text, was } = {}, { now = new Date(), dryRun = false } = {}) {
  const old = held(root, path)
  if (!has(old)) return { ok: false, error: 'that is no longer in your record' }
  const how = editing(String(path).split('.').at(-1), old)
  if (!how) return { ok: false, error: 'ask Hax to change this one: it has several parts' }
  if (typeof was === 'string' && was !== how.text) return { ok: false, changed: true, error: 'this has changed since you opened it. Read it again, then change it' }
  const typed = String(text ?? '').trim()
  if (!typed) return { ok: false, error: 'write what it should say. To take it out, ask Hax' }
  let value = typed
  if (how.how === 'day') { value = readDay(typed); if (!value) return { ok: false, error: 'write a day, a month or a year, such as "March 2023", or "now"' } }
  if (how.how === 'number') { value = Number(typed.replace(/[£$€,\s]/g, '')); if (!Number.isFinite(value)) return { ok: false, error: 'write a number' } }
  if (how.how === 'lines') value = typed.split('\n').map((x) => x.trim()).filter(Boolean)
  if (same(value, old)) return { ok: false, error: 'that is what it says already' }
  return plainError(press(root, () => modelSet(root, { path, value, expect: old, source: `Changed on the You page to: ${typed}`, sourceName: `you-page-${mark(path, now, typed)}`, why: 'You changed it yourself', status: 'user_reported', date: day(now), dryRun })))
}

/** The person says a fact is still true. */
export function youConfirm(root, { path } = {}, { now = new Date(), dryRun = false } = {}) {
  return plainError(press(root, () => modelConfirm(root, { path, words: 'You said it is still true', date: day(now), dryRun })))
}

/** Puts back what the record said before one change. Refused when the fact has changed again since. */
export function youUndo(root, { path, revision } = {}, { now = new Date(), dryRun = false } = {}) {
  const c = changesOf(root, { objects: loadModel(root)?.objects ?? {} }, 400).find((x) => x.path === path && x.revision === Number(revision))
  if (!c) return { ok: false, error: 'that change is no longer listed' }
  if (!c.can_undo) return { ok: false, error: 'this has changed again since. Undo the newer change first' }
  const [id, ...rest] = String(path).split('.'), field = rest.join('.')
  const h = loadModel(root).objects[id].history.filter((x) => x.field === field).at(-1)
  return plainError(press(root, () => modelSet(root, { path, value: h.was, expect: h.now, source: `Put back on the You page: ${short(wordsOf(h.was), 160)}`, sourceName: `you-page-${mark(path, now, 'undo')}`, why: 'You undid the last change', status: 'user_reported', date: day(now), dryRun })))
}

const ACTS = { change: youChange, confirm: youConfirm, undo: youUndo }
/** One press on the page. */
export function youAct(root, body, opts = {}) {
  const act = Object.hasOwn(ACTS, String(body?.action)) ? ACTS[body.action] : null
  if (!act) return { ok: false, error: 'that is not something this page can do' }
  if (typeof body.path !== 'string' || body.path.length > 200) return { ok: false, error: 'say which fact' }
  return act(root, body, opts)
}

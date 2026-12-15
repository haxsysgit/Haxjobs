// Plan 033 S1: the v3 reads for You. Full readModel (every object as typed values with source, status, usage and
// usage note, history, roles, education, projects, achievements, skills, gaps, views), full readBank (category, group,
// answer type, render, notes, rule, seen, platform notes) and readRules (standing decisions, right to work, voice,
// nameable entities). Read-only.
//
// The shaping follows the design prototype's build-model-data.mjs, adapted to run on any person's folder (the manifest
// names the model, rules and bank). Privacy is enforced server-side: contact values, date of birth, age, nationality,
// equality values, pay numbers and the right-to-work dates are summarised or removed, email addresses become example
// placeholders, and every read fails closed if a known sensitive value survives.
import { readFile as fsReadFile } from 'node:fs/promises'
import { join } from 'node:path'

const TYPES = ['person', 'preference', 'experience', 'education', 'project', 'achievement', 'skill', 'gap', 'view']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const LONG_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

const readText = async (readFile, file) => {
  try { return await readFile(file) } catch (error) { if (error?.code === 'ENOENT') return null; throw error }
}
const readJson = async (readFile, file) => {
  const text = await readText(readFile, file)
  if (text === null) return null
  return JSON.parse(String(text).replace(/^\uFEFF/, ''))
}
const cap = (s) => (s ? String(s)[0].toUpperCase() + String(s).slice(1) : s)
const shortDate = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return m ? `${+m[3]} ${MONTHS[+m[2] - 1]}` : '' }
const longDate = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return m ? `${+m[3]} ${LONG_MONTHS[+m[2] - 1]} ${m[1]}` : '' }
const monthYear = (ym) => { const m = /^(\d{4})-(\d{2})/.exec(ym || ''); return m ? `${MONTHS[+m[2] - 1]} ${m[1]}` : '' }
const span = (a, b) => {
  const s = monthYear(a)
  const e = b === 'present' || b == null ? (b === 'present' ? 'present' : 'now') : monthYear(b)
  return s === e ? s : `${s} to ${e}`
}
const asList = (v) => (Array.isArray(v) ? v : v == null || v === '' ? [] : [v])
const allStrings = (value, out = []) => {
  if (typeof value === 'string') { if (value.trim()) out.push(value.trim()); return out }
  if (Array.isArray(value)) { for (const x of value) allStrings(x, out); return out }
  if (value && typeof value === 'object') { for (const x of Object.values(value)) allStrings(x, out) }
  return out
}

const SOURCE_KIND = [
  [/^owner-/, 'You told Hax'], [/^cv-/, 'A CV'], [/^resume-/, 'A resume'], [/^form-/, 'A form'],
  [/^profile-json-/, 'Your profile'], [/^github-/, 'GitHub'], [/^career-graph-/, 'The career graph'],
  [/^decisions-/, 'A decision'], [/^fit-maps-/, 'Fit maps'], [/^old-cvs-/, 'Older CVs'],
  [/^plan-010-migration-/, 'A model migration'], [/^weaver-repo-/, 'The Weaver repository'],
]
function sourceWords(src) {
  if (!src) return 'Not recorded'
  const id = String(src).replace(/^source\//, '')
  const kind = (SOURCE_KIND.find(([re]) => re.test(id)) || [null, 'A source'])[1]
  const d = /(\d{4}-\d{2}-\d{2})/.exec(id)
  return d ? `${kind}, ${shortDate(d[1])}` : kind
}

/** Build the scrubber and the fail-closed guard for one person's model. */
function privacy(modelObjects) {
  const get = (id) => modelObjects[id]?.values || {}
  const ident = get('person/identity')
  const contact = get('person/contact')
  const equality = get('person/equality')
  const rtw = get('person/right-to-work')
  const pay = get('preference/pay')
  const eqAnswers = get('preference/equality-answers')

  const emails = allStrings(contact).filter((s) => /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/.test(s))
    .flatMap((s) => s.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g) || [])
  const emailMap = new Map()
  for (const e of emails) if (!emailMap.has(e.toLowerCase())) emailMap.set(e.toLowerCase(), emailMap.size ? 'old-address@example.com' : 'you@example.com')

  const phone = contact.phone
  const phoneValues = []
  if (typeof phone === 'string') phoneValues.push(phone)
  else if (phone && typeof phone === 'object') {
    if (phone.number) {
      phoneValues.push(String(phone.number))
      const digits = String(phone.number).replace(/\D/g, '')
      if (digits.length >= 9) { phoneValues.push(digits); phoneValues.push(`0${digits}`); if (phone.country_code) phoneValues.push(`${phone.country_code} ${digits}`) }
    }
  }
  const postal = contact.postal_address
  const postValues = postal && typeof postal === 'object' ? [postal.line1, postal.line2, postal.postcode].filter(Boolean).map(String) : []

  const dob = typeof ident.date_of_birth === 'string' ? ident.date_of_birth : ''
  const dobValues = []
  const dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dob)
  if (dm) {
    dobValues.push(dob)
    dobValues.push(`${+dm[3]} ${LONG_MONTHS[+dm[2] - 1]} ${dm[1]}`)
    dobValues.push(`${dm[3]}/${dm[2]}/${dm[1]}`)
  }

  const rtwValues = []
  for (const key of ['valid_until', 'granted_on']) {
    const v = rtw[key]
    if (typeof v !== 'string') continue
    rtwValues.push(v)
    const m = /^(\d{4})-(\d{2})/.exec(v)
    if (m) { rtwValues.push(`${LONG_MONTHS[+m[2] - 1]} ${m[1]}`); rtwValues.push(`${MONTHS[+m[2] - 1]} ${m[1]}`) }
  }

  // Equality answers are kept out of the UI; "Prefer not to say" style option names stay because a rule quotes them.
  // Model paths ("person/equality.ethnic_origin") and their notes in preference/equality-answers are references, not values.
  const KEEP_PHRASES = /^(prefer not to (say|share|answer|disclose)|do not wish to disclose|none|no|yes|unknown|n\/a)$/i
  const answerStrings = (value, out = [], key = '') => {
    if (key === 'then' || key === 'note') return out
    if (typeof value === 'string') {
      const s = value.trim()
      if (s && !/^[a-z][a-z-]*\/[a-z][a-z-]*(\.[a-z0-9_]+)?$/i.test(s)) out.push(s)
      return out
    }
    if (Array.isArray(value)) { for (const x of value) answerStrings(x, out); return out }
    if (value && typeof value === 'object') { for (const [k, x] of Object.entries(value)) answerStrings(x, out, k) }
    return out
  }
  const equalityValues = [...new Set([...allStrings(equality), ...answerStrings(eqAnswers)].filter((s) => s.length >= 4 && !KEEP_PHRASES.test(s)))]
    .sort((a, b) => b.length - a.length)
  const payNumbers = ['floor', 'target_min', 'target_max'].map((k) => pay[k]).filter((n) => typeof n === 'number' && Number.isFinite(n) && n > 1)
    .map((n) => String(n))

  const sensitive = [
    ...emails, ...phoneValues, ...postValues, ...dobValues, ...rtwValues, ...equalityValues,
    ident.nationality, typeof ident.age === 'number' && ident.age ? `pick the band that contains ${ident.age}` : null,
  ].filter((v) => v != null && String(v).trim() !== '').map(String)

  const emailRe = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g
  const scrub = (input) => {
    if (input == null) return input
    let s = String(input)
    for (const v of sensitive) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(v)) { s = s.split(v).join('[date]'); continue }
      if (v.includes('@')) continue
      if (/^\d+$/.test(v)) { s = s.replace(new RegExp(`\\b${v}\\b`, 'g'), '[number]'); continue }
      if (v.length >= 4) s = s.split(v).join(v === ident.nationality ? '[nationality]' : '[saved answer]')
    }
    for (const n of payNumbers) s = s.replace(new RegExp(`\\b${n}\\b`, 'g'), '[pay]')
    // "the owner picked X" lines and the equality phrasing rules 5 and 9 use.
    s = s.replace(/\(the owner picked [^)]*\)/g, '(the owner chose an answer, saved in the model)')
    s = s.replace(/no disability and fully fit/gi, 'a saved answer')
    s = s.replace(/Disability Confident Scheme questions No or None \(owner: "[^"]*"\)/g, 'Disability Confident Scheme questions from the saved answer')
    s = s.replace(/pick the band that contains \d+\b/g, 'pick the band that contains the saved age')
    // Any remaining email address becomes a placeholder; no real address leaves this read.
    s = s.replace(emailRe, (m) => emailMap.get(m.toLowerCase()) || 'old-address@example.com')
    s = s.replace(/(\+44\s?|\b0)7\d{3}\s?\d{3}\s?\d{3}\b/g, '[phone]')
    s = s.replace(/\b[A-Z]{1,2}\d[A-Z\d]? ?\d[A-Z]{2}\b/g, '[postcode]')
    return s.replace(/`/g, '')
  }
  const toYou = (s) => scrub(String(s ?? '').replace(/\bthe owner's\b/gi, 'your').replace(/\b(?:the )?owner, (\d{4}-\d{2}-\d{2})/gi, (m, d) => `you said on ${shortDate(d)}`).replace(/\bthe owner\b/gi, 'you'))
  const tidyNote = (n) => cap(toYou(String(n || '').replace(/^answer_if_asked:\s*/, '').replace(/^historical_preference;?\s*/, 'Earlier preference; ').trim()))
  const assertClean = (value, what) => {
    const bad = (path) => { throw new Error(`haxjobs-data: ${what} read would expose a restricted value at ${path}`) }
    const checkString = (s, path) => {
      for (const v of sensitive) {
        if (v.length < 4 || v.includes('@') || v.includes('[number]') || /^\[/.test(v)) continue
        if (s.includes(v)) bad(path)
      }
      for (const n of payNumbers) if (new RegExp(`\\b${n}\\b`).test(s)) bad(path)
      const left = s.match(emailRe) || []
      if (left.some((e) => !e.endsWith('@example.com'))) bad(path)
    }
    const walk = (x, path) => {
      if (typeof x === 'string') { checkString(x, path); return }
      if (Array.isArray(x)) { x.forEach((y, i) => walk(y, `${path}[${i}]`)); return }
      if (x && typeof x === 'object') {
        // Object keys are schema names, not content; the values carry the person's data.
        for (const [k, y] of Object.entries(x)) walk(y, path ? `${path}.${k}` : k)
      }
    }
    walk(value, what)
  }
  return { scrub, toYou, tidyNote, assertClean }
}

const BANK_GROUP = {
  identity: 'about', contact: 'about', profile: 'about', photo: 'about',
  right_to_work: 'eligibility', declarations: 'eligibility', consent: 'eligibility', eligibility: 'eligibility', process: 'eligibility',
  diversity: 'diversity', equality: 'diversity',
  availability: 'preferences', pay: 'preferences', preferences: 'preferences', employment: 'preferences',
  education: 'experience', experience: 'experience', written: 'experience', history: 'experience',
  source: 'other', employer_specific: 'other', documents: 'other', other: 'other',
}
const AUTONOMY_WORDS = {
  agent_fills: 'A stable fact or a fixed rule. Hax fills it in.',
  agent_drafts: 'A written answer. Hax drafts it from your model; you read it before anything is sent.',
  owner_confirms: 'You answered it before. Hax fills in that answer and you check it on the form, because it is a declaration or can change.',
  owner_only: 'Personal, legal or sensitive. Hax leaves it blank and tells you.',
}
const SECTION_TITLES = ['Right to work', 'Nameable entities', 'Standing owner decisions', 'Voice']

async function loadPack(root, readFile) {
  if (!root) throw new Error('haxjobs-data: config.root (the person folder) is not set')
  const manifest = await readJson(readFile, join(root, 'hax.person.json'))
  if (!manifest) throw new Error('haxjobs-data: hax.person.json is missing in the person folder')
  const paths = manifest.paths || {}
  const modelPath = paths.applicant_model || 'model/build.json'
  const model = await readJson(readFile, join(root, modelPath))
  const objects = model?.objects || {}
  let rulesText = await readText(readFile, join(root, paths.person_rules || 'rules.md'))
  if (rulesText === null) rulesText = await readText(readFile, join(root, 'campaign', 'person-rules.md'))
  rulesText = rulesText === null ? '' : String(rulesText)
  let bank = await readJson(readFile, join(root, paths.answer_bank || 'bank.json'))
  if (!bank) bank = { revision: 0, entries: [], autonomy_levels: {}, platform_notes: {} }
  return { manifest, paths, model, objects, rulesText, bank }
}

/** Full readModel for You: the model as typed facts, evidence, skills, gaps, views, changes and tracks. */
export async function readModel({ root, readFile = (p) => fsReadFile(p, 'utf8') } = {}) {
  const { model, objects, rulesText, bank } = await loadPack(root, readFile)
  if (!model) throw new Error('haxjobs-data: the applicant model file is missing')
  const priv = privacy(objects)
  const { scrub, toYou, tidyNote, assertClean } = priv
  const get = (id) => objects[id]
  const ofType = (t) => Object.keys(objects).filter((id) => id.startsWith(`${t}/`) && TYPES.includes(t)).map((id) => objects[id]).sort((a, b) => String(a.id).localeCompare(String(b.id)))
  const meta = (o, key) => {
    const def = o?.meta?.default || {}
    const m = (key && o?.meta?.[key]) || {}
    return { source: m.source || def.source || '', status: m.status || def.status || 'unknown', usage: m.usage || def.usage || 'unknown', note: m.usage_note || (key ? '' : def.usage_note || '') }
  }
  const formOnlyByNote = (n) => /^answer_if_asked:\s*(application form fields only|form fields|equality-monitoring)/i.test(n || '')
  const fact = (label, id, key, opts = {}) => {
    const o = get(id)
    const m = meta(o, key)
    let usage = m.usage
    let modelUsage = null
    let limitedBy = ''
    if (opts.usage && opts.usage !== m.usage) { modelUsage = m.usage; usage = opts.usage; limitedBy = opts.limitedBy || '' }
    else if (usage === 'usable' && formOnlyByNote(m.note)) { modelUsage = m.usage; usage = 'form_only'; limitedBy = 'the note on this fact' }
    const raw = key ? o?.values?.[key] : null
    const value = opts.value != null ? opts.value : Array.isArray(raw) ? raw.join(' · ') : raw != null && typeof raw === 'object' ? allStrings(raw).join(' · ') : String(raw ?? '')
    return {
      label, value: scrub(value), path: key ? `${id}.${key}` : id, source: opts.source || sourceWords(m.source),
      status: m.status, usage, modelUsage, limitedBy, note: opts.note != null ? opts.note : tidyNote(m.note), summarised: Boolean(opts.summarised),
    }
  }

  const ident = get('person/identity')?.values || {}
  const contact = get('person/contact')?.values || {}
  const loc = get('preference/location')?.values || {}
  const avail = get('person/availability')?.values || {}
  const contract = get('preference/contract')?.values || {}
  const rtw = get('person/right-to-work')?.values || {}
  const shifts = get('preference/shifts')?.values || {}
  const pairs = (list) => (Array.isArray(list) ? list : []).map((p) => (Array.isArray(p) ? `${p[0]} to ${p[1]}` : String(p))).join(' or ')
  const firstName = ident.given_name || String(ident.full_name || '').split(/\s+/)[0] || 'Your'

  const personFields = [
    fact('Name', 'person/identity', 'full_name'),
    fact('Legal name', 'person/identity', 'legal_name', { note: `Used in a single Full name field on a form. ${firstName} is used where first and middle names are asked for separately.` }),
    fact('Called', 'person/identity', 'preferred_name', { note: 'An online handle. Not used on CVs.' }),
    fact('Pronouns', 'person/identity', 'pronouns'),
    fact('Nationality', 'person/identity', 'nationality', { value: 'Saved for forms that ask', summarised: true, note: 'Only form fields that ask for nationality, such as funding or right-to-work forms. Never in CVs, letters or profiles.' }),
    fact('Date of birth', 'person/identity', 'date_of_birth', { value: 'Saved for forms that ask', summarised: true, note: 'Only form fields that ask for it. Never in CVs, letters, profiles or prose.' }),
    fact('Right to work', 'person/right-to-work', 'public_wording', { note: 'Outgoing text says this and only this, never the end date and never the word visa. A form field that asks for the expiry date gets it from the model.' }),
    fact('Contact', 'person/contact', null, { value: `${contact.city || ''}${contact.city && contact.country ? ', ' : ''}${contact.country === 'United Kingdom' ? 'UK' : contact.country || ''} · email, phone and postal address saved for forms`.replace(/^, /, ''), usage: 'form_only', limitedBy: 'person rule 5 and the notes on these fields', summarised: true, source: 'You told Hax and a form', note: 'Phone, prefix and postal address go on application forms without asking. Never in CVs, letters, LinkedIn or other public text.' }),
    fact('Can start', 'person/availability', 'earliest_start'),
    fact('Working now', 'person/availability', 'work_schedule'),
    fact('Equality monitoring', 'person/equality', null, { value: 'Five answers saved for equality forms', summarised: true, source: 'You told Hax and a form', note: 'Equality-monitoring fields only, and Prefer not to say first where the form offers it. Never in CVs, letters or public text.' }),
  ]
  const personSummary = [ident.full_name, loc.home || contact.city, rtw.public_wording, String(avail.earliest_start || '').replace(/\.$/, '').toLowerCase()].filter(Boolean).join(' · ') + (avail.earliest_start ? '.' : '')

  const placeText = asList(loc.places)
  const payNote = 'Pay is delegated and has no floor. A salary text field gets Open to discussion. A required number field with no posted band goes to you. Outgoing text never states a number.'
  const wantsFields = [
    fact('Where', 'preference/location', 'places', { note: [cap(loc.office_days_ok || ''), loc.commute_ok ? `Commute: ${asList(loc.commute_ok).join('; ')}.` : ''].filter(Boolean).join(' ').trim() }),
    fact('Relocate to', 'preference/location', 'relocate_to'),
    fact('Pay', 'preference/pay', 'on_forms', { note: payNote }),
    fact('Contract', 'preference/contract', 'on_forms'),
    fact('Tie-ins', 'preference/contract', 'tie_ins'),
    fact('Shifts', 'preference/shifts', 'preferred', { value: shifts.preferred ? `Prefers ${pairs(shifts.preferred)}` : '', note: shifts.late ? `Late shifts also open: ${pairs(shifts.late)}.` : '' }),
    fact('Equality answers', 'preference/equality-answers', 'set', { value: 'Answers saved for the monitoring questions you set', usage: 'form_only', limitedBy: 'person rules 5 and 9', summarised: true, source: 'You told Hax on forms', note: 'Only the monitoring questions you set; any other monitoring question is yours to answer.' }),
  ]
  const wantsSummary = [
    placeText.length ? `${placeText.slice(0, 2).join(', ')}${placeText.length > 2 ? ' and more' : ''}` : '',
    'pay delegated',
    contract.on_forms ? String(contract.on_forms).toLowerCase() : '',
    shifts.preferred ? 'shifts set' : '',
  ].filter(Boolean).join(' · ') + (placeText.length || contract.on_forms || shifts.preferred ? '.' : '')

  const roles = ofType('experience').map((o) => {
    const v = o.values || {}
    const m = meta(o, null)
    const sm = meta(o, 'summary')
    return { id: String(o.id).split('/')[1], employer: scrub(v.employer || ''), title: scrub(v.title || ''), span: span(v.start, v.end), place: scrub(v.location || ''), summary: scrub(v.summary || ''), source: sourceWords(sm.source || m.source), usage: m.usage, note: m.usage !== 'usable' ? tidyNote(m.note) : '', lead: false }
  }).sort((a, b) => String(b.span).localeCompare(String(a.span)) || a.id.localeCompare(b.id))
  const education = ofType('education').map((o) => {
    const v = o.values || {}
    const m = meta(o, null)
    return { id: String(o.id).split('/')[1], institution: scrub(v.institution || ''), qualification: scrub(v.qualification || ''), span: v.start ? span(v.start, v.end) : monthYear(v.end), status: v.status || '', place: scrub(v.location || ''), source: sourceWords(m.source), usage: m.usage, note: 'The grade is saved for forms that ask for it and is not shown here.' }
  }).sort((a, b) => String(b.span).localeCompare(String(a.span)))
  const projects = ofType('project').map((o) => ({ id: String(o.id).split('/')[1], name: scrub(o.values?.name || ''), purpose: scrub(o.values?.purpose || ''), outcome: scrub(o.values?.outcome_line || ''), source: sourceWords(meta(o, null).source), lead: false }))
    .sort((a, b) => a.name.localeCompare(b.name))
  const achievements = ofType('achievement').map((o) => {
    const of = String(o.values?.of || '')
    const [t, name] = of.split('/')
    return { title: scrub(o.values?.title || ''), of: `${t === 'project' ? 'Project' : t === 'experience' ? 'Role' : 'From'}: ${objects[of]?.values?.name || objects[of]?.values?.employer || name || ''}`, ofId: of }
  }).sort((a, b) => a.ofId.localeCompare(b.ofId) || a.title.localeCompare(b.title))

  const SKILL_KINDS = [['language', 'Languages'], ['framework', 'Frameworks'], ['library', 'Libraries'], ['database', 'Databases'], ['platform', 'Platforms'], ['tool', 'Tools'], ['practice', 'Practices']]
  const skillObjs = ofType('skill')
  const skillGroups = SKILL_KINDS.map(([kind, label]) => ({ kind, label, names: skillObjs.filter((o) => o.values?.kind === kind).map((o) => scrub(o.values?.name || '')).sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' })) })).filter((g) => g.names.length)
  const knownKinds = new Set(SKILL_KINDS.flat().filter((x) => /^[a-z]+$/.test(x)))
  const otherSkills = skillObjs.filter((o) => !knownKinds.has(o.values?.kind))
  if (otherSkills.length) skillGroups.push({ kind: 'other', label: 'Other', names: otherSkills.map((o) => scrub(o.values?.name || '')).sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' })) })

  const GAP_KINDS = [['capability_to_develop', 'To develop'], ['information_missing', 'Missing information'], ['presentation_gap', 'Presentation gap'], ['role_mismatch', 'Job mismatch']]
  const gapObjs = ofType('gap')
  const gapGroups = GAP_KINDS.map(([kind, label]) => ({ kind, label, items: gapObjs.filter((o) => o.values?.kind === kind).map((o) => ({ id: o.id, what: scrub(o.values?.what || ''), themes: asList(o.values?.themes), seen: asList(o.values?.seen_in).length })) })).filter((g) => g.items.length)
  const otherGaps = gapObjs.filter((o) => !GAP_KINDS.some(([k]) => k === o.values?.kind))
  if (otherGaps.length) gapGroups.push({ kind: 'other', label: 'Other', items: otherGaps.map((o) => ({ id: o.id, what: scrub(o.values?.what || ''), themes: asList(o.values?.themes), seen: asList(o.values?.seen_in).length })) })

  const viewObjs = ofType('view')
  const views = viewObjs.map((o) => ({ id: String(o.id).split('/')[1], topic: scrub(o.values?.topic || ''), words: scrub(o.values?.words || ''), source: sourceWords(meta(o, null).source) }))

  const SENSITIVE_HISTORY = /^(person\/contact|person\/equality|preference\/equality-answers|preference\/pay)$|^person\/identity\.(date_of_birth|age|nationality)$|^person\/right-to-work\.(valid_until|granted_on|sponsorship_later)$/
  const wordsOf = (v) => {
    if (v == null) return 'none'
    if (Array.isArray(v)) return v.map(wordsOf).join(', ')
    if (typeof v === 'object') return Object.entries(v).map(([k, x]) => `${k.replace(/_/g, ' ')} ${wordsOf(x)}`).join(' · ')
    const s = String(v).trim()
    if (/^[[{"]/.test(s)) { try { return wordsOf(JSON.parse(s)) } catch { /* keep as text */ } }
    return s.replace(/^"(.*)"$/, '$1')
  }
  const typedObjects = Object.values(objects).filter((o) => TYPES.includes(String(o.id).split('/')[0]))
  const allHistory = []
  for (const o of typedObjects) for (const h of o.history || []) allHistory.push({ ...h, id: o.id })
  const visibleHistory = allHistory.filter((h) => !SENSITIVE_HISTORY.test(h.id) && !SENSITIVE_HISTORY.test(`${h.id}.${h.field}`) && h.field !== 'seen_in')
    .sort((a, b) => String(b.on).localeCompare(String(a.on)) || String(a.id).localeCompare(String(b.id)) || String(a.field).localeCompare(String(b.field)))
  const latest = visibleHistory[0]
  const changes = {
    summary: latest ? `${allHistory.length} changes recorded, the latest on ${shortDate(latest.on)}. Old values stay in history.` : 'No changes recorded yet.',
    items: visibleHistory.slice(0, 8).map((h) => {
      let was = wordsOf(h.was)
      let now = wordsOf(h.now)
      if (was === now) { was = String(typeof h.was === 'string' ? h.was : JSON.stringify(h.was)); now = String(typeof h.now === 'string' ? h.now : JSON.stringify(h.now)) }
      return { on: shortDate(h.on), path: h.id, field: String(h.field), was: scrub(was), now: scrub(now), why: cap(scrub(h.why || '')), source: sourceWords(h.source) }
    }),
  }

  const values = typedObjects.reduce((n, o) => n + Object.keys(o.values || {}).length, 0)
  const sourceCount = Object.keys(objects).filter((id) => id.startsWith('source/')).length
  const data = {
    meta: {
      modelId: model.model_id || '', person: model.person || ident.full_name || '', revision: model.revision ?? 0,
      asOf: longDate(model.as_of), objects: typedObjects.length, facts: values, sources: sourceCount,
      changes: allHistory.length, gapTotal: gapObjs.length,
      rulesTotal: (String(rulesText || '').match(/^\d+\.\s+\*\*/gm) || []).length,
      bankTotal: Array.isArray(bank?.entries) ? bank.entries.length : 0,
    },
    person: { summary: scrub(personSummary), fields: personFields },
    wants: { summary: scrub(wantsSummary), fields: wantsFields },
    experience: {
      summary: `${roles.length} work records, ${education.length} qualifications, ${projects.length} projects, ${achievements.length} achievements.`,
      roles, education, projects, achievements,
    },
    skills: { summary: `${skillObjs.length} skills across ${skillGroups.length} kinds.`, groups: skillGroups },
    gaps: { summary: `${gapObjs.length} gaps: ${gapGroups.map((g) => `${g.items.length} ${g.label.toLowerCase()}`).join(', ')}${gapGroups.length ? '.' : ''}`, groups: gapGroups, total: gapObjs.length },
    views: { summary: `${viewObjs.length} views in your own words, on how you work.`, items: views },
    changes,
  }
  assertClean(data, 'model')
  return data
}

/** Full readBank for You: every question with its group, type, render, notes, rule, seen count and platform notes. */
export async function readBank({ root, readFile = (p) => fsReadFile(p, 'utf8') } = {}) {
  const { objects, bank } = await loadPack(root, readFile)
  const { scrub, assertClean } = privacy(objects)
  const entries = (Array.isArray(bank.entries) ? bank.entries : []).map((e) => {
    const category = String(e.category || 'other')
    const group = BANK_GROUP[category] || 'other'
    const from = asList(e.answer_from)
    const equalityGroup = group === 'diversity'
    const said = (t) => (equalityGroup && t ? 'Summarised: it states your saved equality answer.' : scrub(t))
    return {
      id: e.id, question: asList(e.wordings).find((w) => typeof w === 'string') ?? '', category, group, autonomy: e.autonomy ?? null, type: e.answer_type || '',
      wordings: asList(e.wordings).map(scrub),
      answer_from: from.filter((p) => typeof p === 'string' && p.includes('/')),
      fromRule: from.some((p) => !String(p).includes('/')),
      render: equalityGroup && e.render ? 'From your saved equality answers. Equality-monitoring fields only, and Prefer not to say first where the form offers it.' : scrub(e.render || ''),
      notes: said(asList(e.notes).join(' ')),
      rule: equalityGroup ? scrub(asList(e.rule).join(' ')).replace(/^Prefer not to answer.*$/, 'Prefer not to answer first (person rules 9).') : scrub(asList(e.rule).join(' ')),
      seen: asList(e.seen_in).length, summarised: equalityGroup,
    }
  })
  const autonomy = Object.fromEntries(Object.keys(bank.autonomy_levels || {}).map((k) => [k, AUTONOMY_WORDS[k] || scrub(bank.autonomy_levels[k])]))
  for (const [k, words] of Object.entries(AUTONOMY_WORDS)) if (!(k in autonomy)) autonomy[k] = words
  const data = {
    revision: bank.revision ?? 0, asOf: longDate(bank.as_of), purpose: scrub(bank.purpose || ''), total: entries.length,
    autonomy, entries,
    platformNotes: Object.entries(bank.platform_notes || {}).map(([platform, notes]) => ({ platform, notes: asList(notes).map(scrub) })),
  }
  assertClean(data, 'bank')
  return data
}

/** readRules: sections (standing decisions, right to work, voice, nameable entities) with dates and the person's words. */
export async function readRules({ root, readFile = (p) => fsReadFile(p, 'utf8') } = {}) {
  const { objects, rulesText: raw } = await loadPack(root, readFile)
  const { scrub, assertClean } = privacy(objects)
  const sectionOf = (title) => {
    const i = raw.indexOf(`\n## ${title}\n`)
    if (i < 0) return null
    const rest = raw.slice(i + title.length + 5)
    const j = rest.search(/\n## /)
    return j < 0 ? rest : rest.slice(0, j)
  }
  const paras = (s) => (s || '').split(/\n\s*\n/).map((p) => p.replace(/\s*\n\s*/g, ' ').trim()).filter(Boolean)
  const splitSaid = (text) => {
    if (!text.startsWith('(')) return { said: '', text }
    let depth = 0
    for (let i = 0; i < text.length; i++) {
      if (text[i] === '(') depth++
      if (text[i] === ')') { depth--; if (depth === 0) return { said: text.slice(1, i).trim(), text: text.slice(i + 1).replace(/^[.\s]+/, '').trim() } }
    }
    return { said: '', text }
  }
  const standingMd = raw.includes('\n## Standing owner decisions\n')
    ? raw.slice(raw.indexOf('\n## Standing owner decisions\n')).replace(/\n## Voice\n[\s\S]*?(?=^\d+\.\s+\*\*)/m, '\n')
    : ''
  const standing = []
  for (const m of standingMd.matchAll(/^(\d+)\.\s+\*\*(.+?)\*\*\s*([\s\S]*?)(?=^\d+\.\s+\*\*|(?![\s\S]))/gm)) {
    const body = m[3].replace(/\s*\n\s*/g, ' ').trim()
    const { said, text } = splitSaid(body)
    const d = /(\d{4}-\d{2}-\d{2})/.exec(said || body)
    standing.push({ n: +m[1], title: scrub(m[2]), date: d ? shortDate(d[1]) : '', said: scrub(said.replace(/^owner,\s*/, '')), text: scrub(text || body) })
  }
  const voiceMd = (sectionOf('Voice') || '').split(/^\d+\.\s+\*\*/m)[0]
  const voice = []
  for (const line of voiceMd.split('\n')) {
    if (/^- /.test(line)) voice.push(line.slice(2).trim())
    else if (/^\s{2,}\S/.test(line) && voice.length) voice[voice.length - 1] += ' ' + line.trim()
    else if (line.trim() && voice.length) voice.push(null)
  }
  const voiceItems = voice.filter(Boolean).map(scrub)
  const sectionWords = (title) => paras(sectionOf(title)).map(scrub)
  const data = {
    sections: [
      { id: 'standing', title: 'Standing decisions', count: standing.length, summary: 'Decided once. Hax does not ask again.', items: standing },
      { id: 'right-to-work', title: 'Right to work', count: sectionWords('Right to work').length, summary: 'One wording for outgoing text; the end date stays inside the model.', items: sectionWords('Right to work') },
      { id: 'voice', title: 'Voice', count: voiceItems.length, summary: 'How you actually talk: short, plain, concrete, no pitch language.', items: voiceItems },
      { id: 'nameable', title: 'Nameable entities', count: sectionWords('Nameable entities').length, summary: 'What may be named in public; contact and retired values stay out.', items: sectionWords('Nameable entities') },
    ],
    standingTotal: standing.length, voiceTotal: voiceItems.length,
  }
  assertClean(data, 'rules')
  return data
}

export { SECTION_TITLES }

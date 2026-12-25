// Plan 015 slice 15: the CV plan, assembled by score from the base CVs.
//
// Every line of every base CV is a unit with its claims. A unit scores by the requirements it answers and its detail's
// flags; the skeleton is the assessed profile's base CV. A unit from another base comes in only when it scores above the
// skeleton units it would sit beside. Sections order by their summed score, the skills line is rebuilt from the kept
// units' skills with the posting's first, and the headline mirrors a target title unless it says Junior or Graduate.
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { withLock } from '../lock.mjs'
import { CODE_ROOT } from '../code.mjs'
import { paths } from '../root.mjs'
import { loadProfiles } from '../profile.mjs'
import { writeRecord, readExtra, requireExtra } from '../assess/records.mjs'
import { resolve } from '../../model/lib/objects.mjs'

const TECH = JSON.parse(readFileSync(join(CODE_ROOT, 'hj', 'model', 'schema', 'technologies.json'), 'utf8')).names
const SKILL_CLAIM = /^skill\//
const claimsOf = (line) => [...line.matchAll(/<!--\s*claims:\s*([^>]*?)-->/g)].flatMap((m) => m[1].split(/\s+/).filter(Boolean))
const strip = (s) => String(s).replace(/<!--[\s\S]*?-->/g, '').replace(/\s+/g, ' ').trim()

/** The sections whose lines sit under a heading: a project or a job. */
const BLOCK_SECTIONS = new Set(['selected projects', 'experience'])
const headingName = (raw) => (/\*\*(.+?)\*\*/.exec(raw)?.[1] ?? strip(raw)).trim().toLowerCase()

/** One CV's lines as units: header, contact, profile lines, bullets, headings, skills and education. */
export function parseCv(text, base) {
  const units = []
  let section = null, parent = null, n = 0, afterHeader = false, para = null
  const add = (kind, raw) => {
    const clean = strip(raw)
    if (!clean) return null
    const g = { id: base + ':u' + (++n), base, kind, text: clean, raw: raw.trim(), section, parent, claims: claimsOf(raw) }
    units.push(g)
    return g
  }
  const flush = () => { if (para) { add('profile', para); para = null } }
  for (const line of String(text).split(/\r?\n/)) {
    if (!line.trim()) { flush(); continue }
    if (section === 'profile' && !/^#/.test(line) && !/^[-*]\s+/.test(line) && !/^\*\*/.test(line.trim())) { para = para ? para + '\n' + line : line; continue }
    flush()
    // A line that is only a note to the app says nothing and ends nothing: the contact line may come after one.
    if (!strip(line)) continue
    if (/^#\s+/.test(line)) { add('header', line); afterHeader = true; continue }
    if (afterHeader && line.trim() && !/^#/.test(line) && (line.includes('·') || claimsOf(line).length)) { add('contact', line); afterHeader = false; continue }
    if (line.trim()) afterHeader = false
    const h = /^##\s+(.+)$/.exec(line.trim())
    if (h) { section = h[1].trim().toLowerCase(); parent = null; continue }
    if (!line.trim()) continue
    // "**Also:** ..." is a line of its own, not the heading of a project.
    if (/^\*\*/.test(line.trim()) && BLOCK_SECTIONS.has(section)) { const also = /^\*\*[^*]+:\*\*/.test(line.trim()); parent = null; const g = add(also ? 'text' : 'heading', line); parent = also ? null : g?.id ?? null; continue }
    if (/^[-*]\s+/.test(line.trim())) { add('bullet', line); continue }
    if (section === 'education') { add('education', line); continue }
    if (section === 'skills') { add('skills', line); continue }
    add('text', line)
  }
  flush()
  return units
}

const sectionRank = { header: 0, contact: 1, profile: 2, 'selected projects': 3, experience: 4, education: 9, skills: 10 }

/** A section's lines, each under its own heading: projects by how much they answer, jobs in the order they were held. */
function blocks(units, section, order, best) {
  const total = (h) => units.filter((u) => u.parent === h.id).reduce((a, u) => a + u.score, h.score)
  const heads = units.filter((u) => u.kind === 'heading').sort((a, b) => (section === 'experience' ? 0 : total(b) - total(a)) || order(a) - order(b))
  return [...heads.flatMap((h) => [h, ...units.filter((u) => u.parent === h.id).sort(best)]), ...units.filter((u) => u.kind !== 'heading' && !u.parent).sort(best)]
}

/** What is wrong with the shape of a finished CV, next to the base it came from. Empty means nothing. */
export function cvShape(text, { like = '' } = {}) {
  const units = parseCv(text, 'cv'), base = parseCv(like, 'base'), problems = []
  const has = (list, kind) => list.some((u) => u.kind === kind)
  if (has(base, 'contact') && !has(units, 'contact')) problems.push('the CV has no contact line under the name')
  if (has(base, 'education') && !has(units, 'education')) problems.push('the CV has no education')
  for (const section of BLOCK_SECTIONS) {
    const mine = units.filter((u) => u.section === section)
    if (!mine.some((u) => u.kind === 'heading')) { if (mine.some((u) => u.kind === 'bullet') && base.some((u) => u.section === section && u.kind === 'heading')) problems.push('the lines in ' + section + ' are under no heading'); continue }
    for (const u of mine) {
      const name = u.text.replace(/\*\*/g, '').replace(/^[-*]\s+/, '').slice(0, 80)
      if (u.kind === 'bullet' && !u.parent) problems.push(JSON.stringify(name) + ' is under no heading')
      if (u.kind === 'heading' && !mine.some((x) => x.parent === u.id)) problems.push(JSON.stringify(name) + ' has nothing under it')
    }
  }
  return problems
}

/** The CV without the project and job headings that have lost every line under them. */
export function withoutEmptyHeadings(text) {
  const units = parseCv(text, 'cv')
  const empty = new Set(units.filter((u) => u.kind === 'heading' && !units.some((x) => x.parent === u.id)).map((u) => u.raw))
  return String(text).split('\n').filter((line) => !empty.has(line.trim())).join('\n')
}

/** Builds the CV plan and its text. Returns { data, text }. */
export function buildCvPlan(root, appId, { plan: override = null } = {}) {
  const draft = requireExtra(root, appId, 'draft-commit').record.data
  const plan = override ?? JSON.parse(readFileSync(join(paths(root).applications, appId, 'draft', 'plan.json'), 'utf8')).data
  const profile = loadProfiles(root).profiles.find((p) => p.id === plan.profile)
  if (!profile) throw new Error('pack cv: no profile ' + plan.profile + ' in the person\'s profiles')
  const skeleton = (profile.cv ?? [])[0]
  if (!skeleton) throw new Error('pack cv: the profile has no base CV')
  const model = JSON.parse(readFileSync(paths(root).model, 'utf8'))
  const files = readdirSync(paths(root).cvDir).filter((f) => f.endsWith('.md')).sort()
  if (!files.length) throw new Error('pack cv: the CV folder has no base CV')
  const pool = files.flatMap((f) => parseCv(readFileSync(join(paths(root).cvDir, f), 'utf8'), f))
  const factual = plan.requirements ?? []
  // Plan 053a: a line scores only for what it answers in the advert, whatever kind of work it comes from.
  for (const u of pool) {
    u.score = factual.reduce((a, r) => a + ((r.cites ?? []).some((c) => u.claims.includes(c)) ? r.weight : 0), 0)
  }
  const own = pool.filter((u) => u.base === skeleton)
  const others = pool.filter((u) => u.base !== skeleton)
  const skeletonBySection = new Map()
  for (const u of own) { if (!skeletonBySection.has(u.section)) skeletonBySection.set(u.section, []); skeletonBySection.get(u.section).push(u) }
  const kept = new Map()
  // The person's own CV is the start. A line that rests on work in their record stays, whatever kind of work it is, and
  // what does not fit the page is cut by score later.
  const onRecord = (u) => u.claims.some((c) => /^achievement\//.test(c) && resolve(model, c).ok)
  for (const u of own) if (['header', 'contact', 'education', 'profile', 'skills'].includes(u.kind) || u.score > 0 || onRecord(u)) kept.set(u.id, u)
  const imported = []
  for (const u of others) {
    if (!(u.kind === 'bullet' || u.kind === 'heading' || u.kind === 'text')) continue
    if (u.score <= 0) continue
    const neighbours = skeletonBySection.get(u.section) ?? []
    if (neighbours.length && !neighbours.every((x) => u.score > x.score)) continue
    if (u.kind === 'heading' || [...kept.values()].some((x) => x.text === u.text)) continue
    // The same project or job in two base CVs is one block, under the heading already there.
    const from = pool.find((x) => x.id === u.parent)
    const home = from && (own.find((x) => x.kind === 'heading' && x.section === u.section && headingName(x.raw) === headingName(from.raw))
      ?? [...kept.values()].find((x) => x.kind === 'heading' && x.section === u.section && headingName(x.raw) === headingName(from.raw)) ?? from)
    if (home && !kept.has(home.id)) kept.set(home.id, home.base === skeleton ? home : { ...home, imported: true })
    kept.set(u.id, { ...u, parent: home?.id ?? null, imported: true })
    imported.push(u)
  }
  // A heading stays only when a kept line sits under it, and a kept line always brings its heading.
  for (const h of pool.filter((x) => x.kind === 'heading')) {
    const used = [...kept.values()].some((x) => x.parent === h.id)
    if (used && !kept.has(h.id)) kept.set(h.id, h)
    if (!used) kept.delete(h.id)
  }
  const groups = new Map()
  for (const u of kept.values()) { const k = u.section ?? 'header'; groups.set(k, [...(groups.get(k) ?? []), u]) }
  const sectionOrder = [...groups.keys()].sort((a, b) => (sectionRank[a] ?? 6) - (sectionRank[b] ?? 6) || a.localeCompare(b))
  const sum = (s) => (groups.get(s) ?? []).reduce((a, x) => a + x.score, 0)
  const projectsFirst = sum('selected projects') > sum('experience')
  if (sectionOrder.includes('selected projects') && sectionOrder.includes('experience')) {
    const at = Math.min(sectionOrder.indexOf('selected projects'), sectionOrder.indexOf('experience'))
    const rest = sectionOrder.filter((s) => s !== 'selected projects' && s !== 'experience')
    rest.splice(at, 0, ...(projectsFirst ? ['selected projects', 'experience'] : ['experience', 'selected projects']))
    sectionOrder.splice(0, sectionOrder.length, ...rest)
  }
  const skillClaims = new Set()
  for (const u of kept.values()) for (const c of u.claims) if (SKILL_CLAIM.test(c)) skillClaims.add(c)
  const postingText = readFileSync(join(paths(root).applications, appId, 'posting.md'), 'utf8').toLowerCase()
  // Only skills the kept units actually claim; the posting decides their order, never adds one.
  const place = (s) => { const i = postingText.indexOf(s.toLowerCase()); return i < 0 ? 9999 : i }
  const skillText = [...new Set([...skillClaims].map((c) => c.split('/')[1].replace(/-/g, ' ')))].sort((a, b) => place(a) - place(b) || a.localeCompare(b)).slice(0, 12)
  const skeletonHeadline = own.find((u) => u.kind === 'headline')?.text ?? null
  const title = /^Title:\s*(.+)$/m.exec(readFileSync(join(paths(root).applications, appId, 'posting.md'), 'utf8'))?.[1]?.trim() ?? null
  const targets = (loadProfiles(root).assess?.target_titles ?? []).map((x) => x.toLowerCase())
  const covers = loadProfiles(root).profiles.filter((p) => p.kind === 'office').flatMap((p) => p.covers ?? []).map((x) => x.toLowerCase())
  const headline = title && (targets.includes(title.toLowerCase()) || covers.includes(title.toLowerCase())) && !/\b(junior|graduate)\b/i.test(title) ? title : skeletonHeadline
  const lines = []
  for (const section of sectionOrder) {
    const order = (u) => pool.findIndex((x) => x.id === u.id)
    const best = (a, b) => b.score - a.score || order(a) - order(b)
    const us = BLOCK_SECTIONS.has(section) ? blocks(groups.get(section), section, order, best) : groups.get(section).sort((a, b) => order(a) - order(b))
    if (section === 'header') {
      for (const u of us) lines.push(u.raw)
      if (headline) lines.push('', headline)
      continue
    }
    const label = section.charAt(0).toUpperCase() + section.slice(1)
    lines.push('', '## ' + (section === 'contact' ? 'Profile' : label))
    if (section === 'skills' && skillText.length) lines.push('Skills: ' + skillText.join(', '))
    else for (const u of us) lines.push(u.raw)
  }
  if (skillText.length && !groups.has('skills')) lines.push('', '## Skills', '', 'Skills: ' + skillText.join(', '))
  const text = lines.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n'
  const data = {
    app_id: appId, profile: plan.profile, skeleton, projects_first: projectsFirst, cv_sha: createHash('sha256').update(text).digest('hex'),
    units: [...kept.values()].map((u) => ({ id: u.id, base: u.base, kind: u.kind, text: u.text, claims: u.claims, score: Math.round(u.score * 1000) / 1000, kept: true, imported: Boolean(u.imported), section: u.section, parent: u.parent })),
    dropped: pool.filter((u) => !kept.has(u.id)).map((u) => ({ id: u.id, base: u.base, text: u.text, score: Math.round(u.score * 1000) / 1000 })),
    order: sectionOrder, skills: skillText, headline, imported: imported.length,
    cv_note: (projectsFirst ? 'projects before experience: they answer more of the requirements' : 'experience first: it answers more of the requirements') + (imported.length ? '; ' + imported.length + ' bullet(s) from another base' : ''),
    draft_sha: draft.draft_sha,
  }
  return { data, text }
}

export function saveCvPlan(root, appId, { by = 'agent', model = null, dryRun = false } = {}) {
  const r = buildCvPlan(root, appId)
  const rec = writeRecord(root, appId, 'pack-cv', r.data, { by, model, dryRun })
  if (!dryRun) { const f = join(paths(root).applications, appId, 'cv.md'); withLock(f, () => writeFileSync(f, r.text)) }
  return { ...rec, data: r.data, text: r.text }
}

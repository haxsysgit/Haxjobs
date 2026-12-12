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

/** One CV's lines as units: header, contact, profile lines, bullets, headings, skills and education. */
export function parseCv(text, base) {
  const units = []
  let section = null, parent = null, n = 0, afterHeader = false, para = null
  const add = (kind, raw) => {
    const clean = strip(raw)
    if (!clean) return null
    const g = { id: 'u' + (++n), base, kind, text: clean, raw: raw.trim(), section, parent, claims: claimsOf(raw) }
    units.push(g)
    return g
  }
  const flush = () => { if (para) { add('profile', para); para = null } }
  for (const line of String(text).split(/\r?\n/)) {
    if (!line.trim()) { flush(); continue }
    if (section === 'profile' && !/^#/.test(line) && !/^[-*]\s+/.test(line) && !/^\*\*/.test(line.trim())) { para = para ? para + '\n' + line : line; continue }
    flush()
    if (/^#\s+/.test(line)) { add('header', line); afterHeader = true; continue }
    if (afterHeader && line.trim() && !/^#/.test(line) && (line.includes('·') || claimsOf(line).length)) { add('contact', line); afterHeader = false; continue }
    if (line.trim()) afterHeader = false
    const h = /^##\s+(.+)$/.exec(line.trim())
    if (h) { section = h[1].trim().toLowerCase(); parent = null; continue }
    if (!line.trim()) continue
    if (/^\*\*/.test(line.trim())) { const g = add(section === 'experience' || section === 'selected projects' ? 'heading' : 'text', line); parent = g?.id ?? null; continue }
    if (/^[-*]\s+/.test(line.trim())) { add('bullet', line); continue }
    if (section === 'education') { add('education', line); continue }
    if (section === 'skills') { add('skills', line); continue }
    add('text', line)
  }
  flush()
  return units
}

function detailFlags(claims, model) {
  const out = { in_production: false, used_by: false, measured: false }
  for (const c of claims) {
    const r = resolve(model, c)
    if (!r.ok) continue
    const v = r.value ?? {}
    if (v.in_production === true) out.in_production = true
    if (v.used_by && !['nobody_yet', 'none'].includes(v.used_by)) out.used_by = true
    if (v.measured === true || (Array.isArray(v.numbers) && v.numbers.length)) out.measured = true
  }
  return out
}

const sectionRank = { header: 0, contact: 1, profile: 2, 'selected projects': 3, experience: 4, education: 9, skills: 10 }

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
  for (const u of pool) {
    u.flags = detailFlags(u.claims, model)
    u.score = factual.reduce((a, r) => a + ((r.cites ?? []).some((c) => u.claims.includes(c)) ? r.weight : 0), 0) + (u.flags.in_production ? 0.6 : 0) + (u.flags.used_by ? 0.4 : 0) + (u.flags.measured ? 0.4 : 0)
  }
  const own = pool.filter((u) => u.base === skeleton)
  const others = pool.filter((u) => u.base !== skeleton)
  const skeletonBySection = new Map()
  for (const u of own) { if (!skeletonBySection.has(u.section)) skeletonBySection.set(u.section, []); skeletonBySection.get(u.section).push(u) }
  const kept = new Map()
  for (const u of own) if (['header', 'contact', 'education', 'profile', 'skills'].includes(u.kind) || u.score > 0) kept.set(u.id, u)
  // A heading stays when a kept unit sits under it.
  for (const u of own.filter((x) => x.kind === 'heading')) if ([...kept.values()].some((x) => x.parent === u.id)) kept.set(u.id, u)
  const imported = []
  for (const u of others) {
    if (!(u.kind === 'bullet' || u.kind === 'heading' || u.kind === 'text')) continue
    if (u.score <= 0) continue
    const neighbours = skeletonBySection.get(u.section) ?? []
    if (neighbours.length && !neighbours.every((x) => u.score > x.score)) continue
    kept.set(u.id, { ...u, imported: true })
    imported.push(u)
    if (u.parent) { const h = pool.find((x) => x.id === u.parent); if (h && h.base !== skeleton) kept.set(h.id, { ...h, imported: true }) }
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
  const order = (s) => { const i = postingText.indexOf(s.toLowerCase()); return i < 0 ? 9999 : i }
  const skillText = [...new Set([...skillClaims].map((c) => c.split('/')[1].replace(/-/g, ' ')))].sort((a, b) => order(a) - order(b) || a.localeCompare(b)).slice(0, 12)
  const skeletonHeadline = own.find((u) => u.kind === 'headline')?.text ?? null
  const title = /^Title:\s*(.+)$/m.exec(readFileSync(join(paths(root).applications, appId, 'posting.md'), 'utf8'))?.[1]?.trim() ?? null
  const targets = (loadProfiles(root).assess?.target_titles ?? []).map((x) => x.toLowerCase())
  const covers = loadProfiles(root).profiles.filter((p) => p.kind === 'office').flatMap((p) => p.covers ?? []).map((x) => x.toLowerCase())
  const headline = title && (targets.includes(title.toLowerCase()) || covers.includes(title.toLowerCase())) && !/\b(junior|graduate)\b/i.test(title) ? title : skeletonHeadline
  const lines = []
  for (const section of sectionOrder) {
    const us = groups.get(section).sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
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

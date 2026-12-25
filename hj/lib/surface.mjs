// Plan 013.5 H: the monthly check of a live public profile against its last pack (queued 2026-11-23 with the owner's
// "half of this lessons shouldnt just be lessons, but things we should build in place"). The agent reads the live
// profile in the browser into a file; this compares it with the pack that was applied, line by line, looks for what
// must never appear in public (DECISIONS §2), records one line in campaign/surfaces/checks.jsonl and says what drifted.
// The live text itself is never kept: only the result.
import { existsSync, readFileSync, appendFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { paths } from './root.mjs'

const CONFIG = ['campaign', 'surfaces', 'live-check.json']
const CHECKS = ['campaign', 'surfaces', 'checks.jsonl']
const DAY = 864e5

export function loadLiveConfig(root) {
  const f = join(root, ...CONFIG)
  if (!existsSync(f)) return { every_days: 30, surfaces: [] }
  return JSON.parse(readFileSync(f, 'utf8'))
}

const readJsonl = (f) => (existsSync(f) ? readFileSync(f, 'utf8').split('\n').filter((l) => l.trim()).flatMap((l) => { try { return [JSON.parse(l)] } catch { return [] } }) : [])

/** The pack a surface was last set from: the newest applied line that names one, or the fixed file in the config. */
export function lastPack(root, entry) {
  if (entry.pack !== 'applied') return entry.pack
  const lines = readJsonl(join(root, 'campaign', 'surfaces', entry.surface, 'applied.jsonl')).filter((l) => l.pack_path)
  if (!lines.length) return null
  const p = String(lines[lines.length - 1].pack_path).replace(/\\/g, '/')
  const at = p.indexOf('campaign/surfaces/')
  return at >= 0 ? p.slice(at) : p
}

export const norm = (s) => String(s ?? '').toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/ /g, ' ').replace(/[•·▪]/g, ' ').replace(/\s+/g, ' ').trim()
const SKIP_SECTION = /^(post|posts|notes?|applied|what changes|order)\b/i

/** The lines a pack puts on the profile, by section; claim comments, headings and notes left out. */
export function expectedLines(text) {
  const out = []
  let section = ''
  let skip = false
  for (const raw of String(text).replace(/<!--[\s\S]*?-->/g, '').split('\n')) {
    const h = raw.match(/^#{1,6}\s+(.*)$/)
    if (h) { section = h[1].trim(); skip = raw.startsWith('# ') || SKIP_SECTION.test(section); continue }
    if (skip) continue
    const line = raw.replace(/^\s*(?:[-*•]|\d+\.)\s+/, '').trim()
    if (/^withdrawn\b/i.test(line)) { skip = true; continue }
    if (line.length < 12) continue
    out.push({ section, line })
  }
  return out
}

function forbiddenIn(root, live) {
  const found = []
  const n = norm(live)
  try {
    const policy = JSON.parse(readFileSync(resolve(root, paths(root).policy ?? 'campaign/surfaces/policy.json'), 'utf8'))
    for (const e of policy.retired_emails ?? []) if (n.includes(norm(e))) found.push('a retired email address')
    for (const e of policy.never_reintroduce ?? []) if (new RegExp(`\\b${e.token}\\b`, 'i').test(live)) found.push(`${e.token} (${e.why})`)
  } catch { /* no policy file: only the fixed checks */ }
  if (/\bvisa\b/i.test(live)) found.push('the word "visa" (DECISIONS §2)')
  try {
    const person = paths(root)
    const model = JSON.parse(readFileSync(resolve(root, person.model), 'utf8'))
    const until = model.objects?.['person/right-to-work']?.values?.valid_until
    const dm = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(until ?? ''))
    if (dm) {
      const full = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'][Number(dm[2]) - 1]
      if (full && new RegExp(`\\b(?:${full}|${full.slice(0, 3)})\\.?\\s+${dm[1]}\\b|\\b${dm[1]}-${dm[2]}-${dm[3]}\\b`, 'i').test(live)) found.push('the right-to-work end date (person rules)')
    }
    const ph = model.objects?.['person/contact']?.values?.phone
    const phone = String(typeof ph === 'object' && ph ? ph.number ?? '' : ph ?? '').replace(/\D/g, '')
    if (phone.length >= 9 && String(live).replace(/\D/g, '').includes(phone.slice(-9))) found.push('the phone number (DECISIONS §2)')
  } catch { /* no model: no phone check */ }
  return found
}

/** Compares the live text of a surface with its last pack, and records the result. */
export function checkLive(root, { surface, liveTexts = [], by = 'agent', model, now = new Date(), dryRun = false }) {
  const config = loadLiveConfig(root)
  const entry = config.surfaces.find((s) => s.surface === surface)
  if (!entry) throw new Error(`no surface ${surface} in ${CONFIG.join('/')}; known: ${config.surfaces.map((s) => s.surface).join(', ') || 'none'}`)
  if (!model) throw new Error('surface check needs --model (the agent\'s model id, or owner)')
  const live = liveTexts.join('\n')
  if (norm(live).length < 200) throw new Error('the live text is too short to be a profile; read the whole page (expand About first) and save it with page_text')
  const pack = lastPack(root, entry)
  if (!pack || !existsSync(join(root, pack))) throw new Error(`no pack for ${surface}: ${pack ?? 'none recorded'}`)
  const lines = expectedLines(readFileSync(join(root, pack), 'utf8'))
  const n = norm(live)
  const missing = lines.filter((l) => !n.includes(norm(l.line)))
  const forbidden = forbiddenIn(root, live)
  const result = {
    at: now.toISOString().replace(/\.\d{3}Z$/, 'Z'),
    surface, pack, expected: lines.length, found: lines.length - missing.length,
    missing: missing.map((m) => ({ section: m.section, line: m.line })),
    forbidden, ok: missing.length === 0 && forbidden.length === 0, by, model,
  }
  if (!dryRun) appendFileSync(join(root, ...CHECKS), JSON.stringify(result) + '\n')
  return { ...result, dry_run: dryRun }
}

/** Each surface with its last check, and whether a check is due (never checked, or older than every_days). */
export function liveChecksDue(root, { now = new Date() } = {}) {
  const config = loadLiveConfig(root)
  const checks = readJsonl(join(root, ...CHECKS))
  return config.surfaces.map((s) => {
    const last = checks.filter((c) => c.surface === s.surface).sort((a, b) => (a.at < b.at ? -1 : 1)).pop() ?? null
    const days = last ? Math.floor((now - Date.parse(last.at)) / DAY) : null
    return { surface: s.surface, url: s.url, last_checked: last?.at ?? null, days_since: days, last_ok: last ? last.ok : null, due: !last || days >= (config.every_days ?? 30) }
  })
}

export function asCheckText(r) {
  const lines = [`${r.dry_run ? 'Dry run: ' : ''}${r.surface} against ${r.pack}: ${r.found} of ${r.expected} lines found${r.forbidden.length ? `, ${r.forbidden.length} thing(s) that must never appear` : ''}.`]
  for (const f of r.forbidden) lines.push(`  NEVER IN PUBLIC: ${f}`)
  for (const m of r.missing) lines.push(`  missing (${m.section}): ${m.line}`)
  lines.push(r.ok ? 'The live profile matches its last pack.' : 'The live profile has drifted: fix it on the site from the pack, or make a new pack if the change was wanted.')
  return lines.join('\n')
}

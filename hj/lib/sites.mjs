// The site registry (Plan 012; made shared by Plan 021): what kind of site each careers system or job board is, how
// to watch it, how an application goes in, how sensitive it is to a bot, and which skills to load. One copy, with the
// code, the same for every person. A person's own records stay in their folder (campaign/sites/accounts.json and
// employers.json); this file is what `hj site find` reads and `hj site set --platform` changes.
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { CODE_ROOT } from './code.mjs'
import { paths } from './root.mjs'

export const DEFAULT_REGISTRY = join(CODE_ROOT, 'hj', 'data', 'sites', 'registry.json')

/** Where the registry is. HJ_REGISTRY overrides it for a test or another install; the app never sets it. */
export const registryPath = () => (process.env.HJ_REGISTRY ? resolve(process.env.HJ_REGISTRY) : DEFAULT_REGISTRY)

export function loadRegistry() {
  return JSON.parse(readFileSync(registryPath(), 'utf8'))
}

/**
 * Does a host match one of the registry's host entries? An entry is a plain host (its subdomains match too), a pattern
 * where `<board>`, `*` or a label part like `wd<N>` stands for one label, or several of those joined by " / ". Prose and
 * an entry whose host is one placeholder (`<employer careers host>/...`) match nothing: the host alone cannot tell.
 */
export function hostMatches(host, entry) {
  return String(entry).split(' / ').some((e) => {
    const h = e.trim().split('/')[0].replace(/^www\./, '')
    if (!h || /\s/.test(h.replace(/<[^>]*>/g, 'x')) || /^<[^>]*>$/.test(h)) return false
    if (!/[<*]/.test(h)) return host === h || host.endsWith('.' + h)
    const re = h.split('.').map((l) => l.replace(/<[^>]*>|\*/g, '\u0000').replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\u0000/g, '[^.]+')).join('\\.')
    return new RegExp(`^${re}$`).test(host)
  })
}

/** The host of a URL or host as typed; null for anything that is not one. */
export function hostOf(value) {
  const text = String(value ?? '').trim()
  if (!text) return null
  try {
    const u = new URL(text.includes('://') ? text : `https://${text}`)
    return u.hostname.replace(/^www\./, '') || null
  } catch {
    return null
  }
}

/**
 * One site from the shared registry by host or platform, with the employers a person's folder records on it.
 * Returns { query, sites, employers, skills, message }; sites is empty with a message when nothing matches.
 */
export function findSite(root, { host = null, platform = null } = {}) {
  const registry = loadRegistry()
  const wanted = host ? hostOf(host) : null
  // A host matches its own entry, and also an entry's host below it (ashbyhq.com finds jobs.ashbyhq.com): a person
  // typing the company's domain should still find the board. Patterns are left to the matcher.
  const matches = (hosts) => wanted !== null && hosts.some((entry) => {
    if (hostMatches(wanted, entry)) return true
    const flat = String(entry).split(' / ').map((e) => e.trim().split('/')[0].replace(/^www\./, ''))
    return flat.some((h) => h && !/[<*]/.test(h) && !/\s/.test(h) && h.endsWith('.' + wanted))
  })
  const sites = registry.sites.filter((s) => (platform ? s.platform === platform : wanted ? matches(s.hosts) : false))
  const platforms = new Set(sites.map((s) => s.platform))
  const employerFile = join(paths(root).sites, 'employers.json')
  const employers = existsSync(employerFile)
    ? JSON.parse(readFileSync(employerFile, 'utf8')).employers.filter((e) => {
        const own = [hostOf(e.website), hostOf(e.careers_url)].filter(Boolean)
        return (e.platform && platforms.has(e.platform)) || (wanted && own.some((h) => h === wanted || h.endsWith('.' + wanted)))
      })
    : []
  const skills = [...new Set(sites.flatMap((s) => s.skills ?? []))]
  const message = sites.length
    ? null
    : platform
      ? `no platform "${platform}" in the site registry (${registry.sites.map((s) => s.platform).join(', ')})`
      : `no registry entry matches ${wanted ?? host}: classify it with the site-classify skill before watching or applying`
  return { query: wanted ?? platform, sites, employers: employers.map(({ name, kind, platform: p, website, careers_url }) => ({ name, kind, platform: p, website, careers_url })), skills, message }
}

/** The lookup as short text: the site, how to watch and apply to it, and the employers recorded on it. */
export function asSiteText(r) {
  if (!r.sites.length) return `${r.query}: ${r.message}`
  const lines = []
  for (const s of r.sites) {
    lines.push(`${s.platform}: ${s.kind}, hosts ${s.hosts.join(', ')}${s.bot_sensitivity ? `, bot sensitivity ${s.bot_sensitivity}` : ''}${s.access ? `, access ${s.access}` : ''}`)
    if (s.watch) lines.push(`  watch: ${s.watch}`)
    if (s.apply) lines.push(`  apply: ${s.apply}`)
    if (s.owner_presses?.length) lines.push(`  the owner presses: ${s.owner_presses.join(', ')}`)
    if (s.skills?.length) lines.push(`  skills: ${s.skills.join(', ')}`)
    if (s.notes) lines.push(`  notes: ${s.notes}`)
  }
  if (r.employers.length) {
    lines.push(`Employers recorded here (${r.employers.length}):`)
    for (const e of r.employers.slice(0, 12)) lines.push(`  - ${e.name}${e.kind ? ` (${e.kind})` : ''}${e.careers_url ? `, ${e.careers_url}` : ''}`)
    if (r.employers.length > 12) lines.push(`  (+${r.employers.length - 12} more; --json lists them all)`)
  }
  return lines.join('\n')
}

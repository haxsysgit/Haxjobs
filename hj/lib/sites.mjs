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

/** Plan 038: bot sensitivity activates one of three working modes, mechanically, on every site. */
export const SITE_MODES = { low: 'fast', medium: 'medium', high: 'human' }
export const SIGN_INS = ['none', 'google', 'account']
export const modeFor = (sensitivity) => SITE_MODES[sensitivity] ?? 'fast'
export const signInOf = (site) => (SIGN_INS.includes(site?.sign_in) ? site.sign_in : 'none')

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

/** Plan 023: one host glob against a host: a star is one DNS label, a lone star is any host, a bare host also matches www. */
export function hostGlobMatches(host, glob) {
  const h = String(host ?? '').trim().toLowerCase()
  const g = String(glob ?? '').trim().toLowerCase()
  if (!h || !g) return false
  if (g === '*') return true
  const escape = (label) => label.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^.]+')
  const re = new RegExp(`^${g.split('.').map(escape).join('\\.')}$`)
  return re.test(h) || (!g.startsWith('www.') && re.test(h.replace(/^www\./, '')))
}

/** Plan 023: a URL path against a prefix, a star standing for one segment. */
export function pathPrefixMatches(pathname, prefix) {
  const p = String(prefix ?? '')
  if (!p.startsWith('/')) return false
  const escape = (seg) => seg.replace(/[.+?^${}()|[\]\\]/g, '\\$&')
  const re = new RegExp(`^${p.split('/').map((seg) => (seg === '*' ? '[^/]+' : escape(seg))).join('/')}`)
  return re.test(String(pathname ?? '/'))
}

/** The action and skills a URL's path picks: the longest matching prefix, else default_action. watch is never by URL. */
function actionFor(site, pathname) {
  const actions = site.actions ?? {}
  let best = null
  for (const [name, a] of Object.entries(actions)) {
    if (name === 'watch') continue
    for (const prefix of a?.paths ?? []) {
      if (!pathPrefixMatches(pathname, prefix)) continue
      if (!best || prefix.length > best.length) best = { name, length: prefix.length, skills: a.skills ?? [] }
    }
  }
  if (best) return { action: best.name, skills: best.skills }
  const name = site.default_action ?? 'browse'
  return { action: name, skills: actions[name]?.skills ?? [] }
}

/** The person's own employers.json naming a platform for a careers host, if one does. */
function employerSite(root, hostname, registry) {
  if (!root) return null
  try {
    const file = join(paths(root).sites, 'employers.json')
    if (!existsSync(file)) return null
    const doc = JSON.parse(readFileSync(file, 'utf8'))
    for (const employer of doc.employers ?? []) {
      if (!employer?.platform) continue
      const own = [employer.careers_url, employer.website].map(hostOf).filter(Boolean)
      if (!own.some((h) => hostname === h || hostname.endsWith(`.${h}`))) continue
      const site = (registry.sites ?? []).find((s) => s.platform === employer.platform)
      if (site) return site
    }
  } catch { /* an unreadable employers file is no match, not an error */ }
  return null
}

/** The shared site whose match entry fits best: a path beats a bare host, then the longer host glob. */
function sharedSite(hostname, pathname, registry) {
  let best = null
  for (const site of registry.sites ?? []) {
    if (site.employer_only === true) continue
    for (const m of site.match ?? []) {
      if (!hostGlobMatches(hostname, m.host)) continue
      if (m.path !== undefined && !pathPrefixMatches(pathname, m.path)) continue
      const score = (m.path !== undefined ? 1000 : 0) + String(m.host).length
      if (!best || score > best.score) best = { site, score }
    }
  }
  return best?.site ?? null
}

/**
 * Plan 023: what a URL is, for code. Returns null for anything but an http(s) URL with a known site, never throws.
 *   { platform, kind, bot_sensitivity, action, skills, via }
 * via is 'registry' for the shared registry, 'employer' when the person's own employers.json named the platform.
 */
export function matchUrl(url, { root = null, registry = loadRegistry() } = {}) {
  let u
  try { u = new URL(String(url)) } catch { return null }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null
  // The shared registry first: a person's employers.json only names a platform for a host the registry does not know,
  // so an employer record can never take a shared site (and its human mode) away.
  const shared = sharedSite(u.hostname, u.pathname, registry)
  const employer = shared ? null : employerSite(root, u.hostname, registry)
  const site = shared ?? employer
  if (!site) return null
  const { action, skills } = actionFor(site, u.pathname)
  return {
    platform: site.platform,
    kind: site.kind,
    bot_sensitivity: site.bot_sensitivity ?? null,
    mode: modeFor(site.bot_sensitivity),
    sign_in: signInOf(site),
    action,
    skills,
    via: employer ? 'employer' : 'registry',
  }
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
  const employerFile = join(paths(root).sites, 'employers.json')
  const employerRows = existsSync(employerFile)
    ? (JSON.parse(readFileSync(employerFile, 'utf8')).employers ?? [])
    : []
  let sites = registry.sites.filter((s) => (platform ? s.platform === platform : wanted ? matches(s.hosts) : false))
  const platforms = new Set(sites.map((s) => s.platform))
  // An employer's own page can be named only in this person's file (`platform: own_page` and its careers host), so
  // it still finds its generic site and skill when no shared entry names that employer.
  if (!platform && wanted && !sites.length) {
    const ownPlatforms = new Set(employerRows.filter((e) => {
      const own = [hostOf(e.careers_url), hostOf(e.website)].filter(Boolean)
      return e.platform && own.some((h) => h === wanted || h.endsWith(`.${wanted}`))
    }).map((e) => e.platform))
    if (ownPlatforms.size) {
      sites = registry.sites.filter((s) => ownPlatforms.has(s.platform))
      for (const s of sites) platforms.add(s.platform)
    }
  }
  const employers = employerRows
    ? employerRows.filter((e) => {
        const own = [hostOf(e.website), hostOf(e.careers_url)].filter(Boolean)
        const ownHost = wanted && own.some((h) => h === wanted || h.endsWith('.' + wanted))
        // A generic employer-page platform is shared by many unrelated hosts, so list only this company for it.
        const generic = sites.some((s) => s.employer_only === true)
        return ownHost || (!generic && e.platform && platforms.has(e.platform))
      })
    : []
  const skills = [...new Set(sites.flatMap((s) => s.skills ?? []))]
  const message = sites.length
    ? null
    : platform
      ? `no platform "${platform}" in the site registry (${registry.sites.map((s) => s.platform).join(', ')})`
      : `no registry entry matches ${wanted ?? host}: classify it with the site-classify skill before watching or applying`
  // Plan 023: a full URL also names the action and its skills, for Hax and the screen.
  const match = /^[a-z]+:\/\//i.test(String(host ?? '')) ? matchUrl(host, { root, registry }) : null
  return { query: wanted ?? platform, sites, employers: employers.map(({ name, kind, platform: p, website, careers_url }) => ({ name, kind, platform: p, website, careers_url })), skills, message, ...(match ? { match } : {}) }
}

/** The lookup as short text: the site, how to watch and apply to it, and the employers recorded on it. */
export function asSiteText(r) {
  if (!r.sites.length) return `${r.query}: ${r.message}`
  const lines = []
  for (const s of r.sites) {
    lines.push(`${s.platform}: ${s.kind}, hosts ${s.hosts.join(', ')}${s.bot_sensitivity ? `, bot sensitivity ${s.bot_sensitivity}` : ''}${s.access ? `, access ${s.access}` : ''}`)
    if (s.bot_sensitivity) lines.push(`  mode: ${modeFor(s.bot_sensitivity)}${s.bot_sensitivity === 'high' ? ' (human mode activates automatically)' : s.bot_sensitivity === 'medium' ? ' (paced actions)' : ' (fast: scripts and batch fills)'}`)
    lines.push(`  sign-in: ${signInOf(s)}`)
    if (s.watch) lines.push(`  watch: ${s.watch}`)
    if (s.apply) lines.push(`  apply: ${s.apply}`)
    if (s.owner_presses?.length) lines.push(`  the owner presses: ${s.owner_presses.join(', ')}`)
    if (s.skills?.length) lines.push(`  skills: ${s.skills.join(', ')}`)
    if (s.notes) lines.push(`  notes: ${s.notes}`)
  }
  // Plan 023: a full URL also says the action and the skills for it.
  if (r.match) {
    lines.push(`  action: ${r.match.action}`)
    lines.push(`  action skills: ${r.match.skills?.length ? r.match.skills.join(', ') : '(none)'}`)
  }
  if (r.employers.length) {
    lines.push(`Employers recorded here (${r.employers.length}):`)
    for (const e of r.employers.slice(0, 12)) lines.push(`  - ${e.name}${e.kind ? ` (${e.kind})` : ''}${e.careers_url ? `, ${e.careers_url}` : ''}`)
    if (r.employers.length > 12) lines.push(`  (+${r.employers.length - 12} more; --json lists them all)`)
  }
  return lines.join('\n')
}

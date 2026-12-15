// Plan 024 slice 7: the pure half of the context engine. What a browser tool's result says the page is, and what Hax is
// told about it: a site's guidance once per site and action, an unclassified host once, and nothing for a site it knows
// nothing about. No DSH, no filesystem: the plugin passes the registry match and the guidance text in.

/** The text blocks of a tool result, joined; '' for anything else. */
export function textOf(result) {
  const content = result?.content
  if (!Array.isArray(content)) return ''
  return content.filter((b) => b?.type === 'text' && typeof b.text === 'string').map((b) => b.text).join('\n')
}

/**
 * The URL a browser call leaves the page on, or null. It reads the call's own url for navigate_page and new_page, and
 * the browser server's lines for the rest: `Page <id> is now at <url>.`, the selected page in `## Pages`, and a
 * snapshot's `url="<url>"` on its root line. A site_fill or page_text result carries no URL.
 */
export function urlFromCall(exec, result) {
  const name = String(exec?.name ?? '')
  const args = exec?.arguments
  if (args && typeof args === 'object' && typeof args.url === 'string' && /(^|__)(navigate_page|new_page)$/.test(name)) return args.url
  const text = textOf(result)
  if (!text) return args && typeof args === 'object' && typeof args.url === 'string' && /(^|__)browser/.test(name) ? args.url : null
  let m = text.match(/^Page \d+ is now at (https?:\/\/\S+?)\.?$/m)
  if (m) return m[1]
  if (/^## Pages$/m.test(text)) {
    const lines = text.split('\n').filter((l) => /^\d+: /.test(l))
    const line = lines.find((l) => /\[selected\]$/.test(l)) ?? lines[0]
    m = line?.match(/^\d+: (https?:\/\/\S+?)(?: \[selected\])?$/)
    if (m) return m[1]
  }
  m = text.match(/url="(https?:\/\/[^"]+)"/)
  if (m) return m[1]
  m = text.match(/^URL: (https?:\/\/\S+)$/m)
  return m ? m[1] : null
}

/**
 * What, if anything, Hax is told now. A known site gets its action's guidance once per agent: the key is
 * `<platform>:<action>`, so the browse guidance does not stop the apply guidance arriving. An unknown host is told about
 * once per agent, naming site-classify. A site whose action has no guidance is left alone. Text over 4,000 characters is
 * refused rather than injected.
 */
export function decide(state, match, { host = null, unknownHostsSeen = new Set(), skills = new Map() } = {}) {
  if (!match?.platform) {
    if (!host || unknownHostsSeen.has(host)) return null
    unknownHostsSeen.add(host)
    const text = `[HaxJobs] ${host} is not a site HaxJobs has classified. If it is a careers or job site, use the site-classify skill before trusting its forms. Nothing about it is known.`
    return { text, key: `unknown:${host}` }
  }
  const key = `${match.platform}:${match.action}`
  const seen = state?.seen ?? new Set()
  if (seen.has(key)) return null
  const parts = (match.skills ?? []).map((s) => (typeof skills.get === 'function' ? skills.get(s) : skills[s])).filter((t) => typeof t === 'string' && t.length)
  if (!parts.length) return null
  const text = [`[HaxJobs] ${match.platform} (${match.action}): work by this guidance (${(match.skills ?? []).join(', ')}).`, ...parts].join('\n')
  if (text.length > 4000) return null
  seen.add(key)
  return { text, key }
}

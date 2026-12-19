// Plan 012.5 (human mode), the server's half. On a site marked bot_sensitivity high in
// the shared site registry (hj/data/sites/registry.json, Plan 021), the browser tools act at a person's pace:
//   - S2 the pace profile: gaps between actions, reading time, the hours, a break after a run of actions, and caps
//     per hour and per day, counted on disk (logs/browser/human-YYYY-MM-DD.json) so they hold across sessions,
//     agents and restarts;
//   - S3 the refusals: no page scripts, console or styles, no URL the site's pace block does not list, no upload,
//     no Send-like button (the owner presses Send), and `fill` types key by key instead of pasting;
//   - S4 checks: a security check, CAPTCHA, restriction notice or sign-in page stops every action on that site
//     for the rest of the day; the owner clears it (bin/human.mjs clear <site>).
// It never hides the extension or changes what the browser reports about itself.
import { readFileSync, writeFileSync, existsSync, mkdirSync, statSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
export const DEFAULT_REGISTRY = join(HERE, '..', '..', '..', 'hj', 'data', 'sites', 'registry.json')
export const DEFAULT_DIR = join(HERE, '..', '..', '..', 'logs', 'browser')

export class HumanRefusal extends Error {}
const refuse = (m) => { throw new HumanRefusal(m) }

// Plan 041 S0 P0-8: Enter (and its aliases, alone or with modifiers) submits forms and chat messages. Human mode
// never presses it; clicking the control or leaving it for the owner is the whole point of the owner-press rule.
export const ENTER_KEY = /^(?:enter|return|numpad ?enter|kp_enter|numpadenter)$/i
export const isSubmitCombo = (combo) => String(combo ?? '').split('+').map((k) => k.trim()).filter(Boolean).some((k) => ENTER_KEY.test(k))

// The tools a person has no equivalent of, refused outright on a high site.
export const NO_HUMAN_EQUIVALENT = {
  list_console_messages: 'reading the console is not something a person browsing does',
  get_console_message: 'reading the console is not something a person browsing does',
  get_css_styles: 'reading styles is not something a person browsing does; use take_snapshot',
  drag: 'dragging is not needed on these sites',
  upload_file: 'the owner uploads files on these sites',
  batch: 'a person does one thing at a time; use one call per action',
}

// On a high site a script may read the page, quietly, and nothing more: no events, no input, no changes, no requests.
// Plan 041 S0 P0-8: also refuse requestSubmit and the computed/bracket forms of the same writes.
export const SCRIPT_WRITES = /dispatchEvent|requestSubmit|\.click\s*\(|\.focus\s*\(|\.blur\s*\(|\.submit\s*\(|\.(value|checked|innerHTML|outerHTML|textContent|innerText|src|href)\s*=(?!=)|\.(append|prepend|remove|replaceWith|insertAdjacent\w*|setAttribute|removeAttribute|scroll\w*)\s*\(|\[\s*['"`](?:click|focus|blur|submit|requestSubmit|dispatchEvent|append|prepend|remove|replaceWith|insertAdjacent\w*|setAttribute|removeAttribute|scroll\w*|value|checked|innerHTML|outerHTML|textContent|innerText|src|href)['"`]\s*\]|\bfetch\s*\(|XMLHttpRequest|sendBeacon|\bwindow\.open\s*\(|location\s*(\.href)?\s*=(?!=)|\bpostMessage\s*\(|\bconsole\./
// Dynamic code would get round the source checks; human mode reads with a plain function only.
export const SCRIPT_DYNAMIC = /\beval\s*\(|\b(?:new\s+)?Function\s*\(/

// A check, warning or sign-in page, from its URL or its words (title, and the start of a short page).
export const CHECK_URL = /\/checkpoint\/|\/authwall|\/uas\/login|\/login(\b|\/|\?)|\/signin|\/sign-in|captcha|\/challenge|\/sorry\/|secure\.indeed\.com\/(auth|account\/login)|\/cdn-cgi\/challenge/i
export const CHECK_TEXT = /security (check|verification)|verify (that )?you(['’]re| are) (a )?human|are you a robot|unusual activity|press (&|and) hold|just a moment\.\.\.|captcha|temporarily (restricted|limited)|account (has been |is )?restricted|reached the (weekly )?(invitation )?limit|sign in to (view|continue|see)|join linkedin|log ?in to continue|we['’]ve restricted|let['’]s do a quick security check/i

export function checkOf({ url = '', title = '', text = '' } = {}) {
  if (CHECK_URL.test(url)) return `check page: ${url}`
  const m = String(title).match(CHECK_TEXT) ?? String(text).slice(0, 1500).match(CHECK_TEXT)
  return m ? `check page: "${m[0]}" on ${url}` : null
}

/** The high sites of the registry with their pace blocks: [{ platform, domains, pace }]. */
export function highSites(registry) {
  return (registry.sites ?? []).filter((s) => s.bot_sensitivity === 'high').map((s) => ({ platform: s.platform, domains: s.pace?.domains ?? [], pace: s.pace ?? null }))
}

/** Problems with the pace blocks, for the registry check (S2). */
export function checkPace(registry) {
  const problems = []
  for (const s of highSites(registry)) {
    const p = s.pace, at = `${s.platform}.pace`
    if (!p) { problems.push(`${s.platform}: a high site needs a pace block`); continue }
    const range = (v, k) => { if (!Array.isArray(v) || v.length !== 2 || !(v[0] >= 0) || !(v[1] >= v[0])) problems.push(`${at}.${k} must be [low, high]`) }
    if (!Array.isArray(p.domains) || !p.domains.length) problems.push(`${at}.domains is empty`)
    range(p.hours, 'hours'); range(p.gap_ms, 'gap_ms')
    range(p.typing?.gap_ms, 'typing.gap_ms'); range(p.typing?.pause_ms, 'typing.pause_ms'); range(p.typing?.hold_ms, 'typing.hold_ms')
    if (!(p.read_ms_per_100_words >= 0) || !(p.read_cap_ms >= 0)) problems.push(`${at} needs read_ms_per_100_words and read_cap_ms`)
    if (!(p.break?.after_min > 0) || !(p.break?.for_min > 0)) problems.push(`${at}.break needs after_min and for_min`)
    for (const span of ['hour', 'day']) for (const k of ['actions', 'page_views', 'profiles', 'searches']) {
      const v = p.caps?.[span]?.[k]
      if (v === undefined) problems.push(`${at}.caps.${span}.${k} is missing`)
      else if (!(v >= 0) && !(Array.isArray(v) && v.length === 2 && Number.isInteger(v[0]) && Number.isInteger(v[1]) && v[0] >= 0 && v[1] >= v[0])) problems.push(`${at}.caps.${span}.${k} must be a number or [low, high]`)
    }
    for (const r of [...(p.navigate_allow ?? []), ...(p.owner_presses ?? [])]) { try { new RegExp(r, 'i') } catch { problems.push(`${at}: bad pattern ${r}`) } }
    if (!(p.navigate_allow ?? []).length) problems.push(`${at}.navigate_allow is empty`)
  }
  return problems
}

const londonParts = (d) => {
  const f = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
  const o = Object.fromEntries(f.formatToParts(d).map((p) => [p.type, p.value]))
  return { day: `${o.year}-${o.month}-${o.day}`, hour: Number(o.hour), clock: `${o.hour}:${o.minute}` }
}
/** The search a URL runs (its words and place), or null: opening a posting from the results keeps the same search. */
export const searchOf = (url) => {
  let u
  try { u = new URL(url) } catch { return null }
  const q = u.searchParams.get('q') ?? u.searchParams.get('keywords')
  if (q === null && !/\/search\b/i.test(u.pathname)) return null
  return [u.hostname, u.pathname, q ?? '', u.searchParams.get('l') ?? u.searchParams.get('location') ?? ''].join('|').toLowerCase()
}
const ownLinkedInProfile = () => String(process.env.HAXJOBS_LINKEDIN_PROFILE ?? '').trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const kindsOf = (url, lastSearch = null) => {
  const k = ['page_views']
  const self = ownLinkedInProfile()
  // A person's own LinkedIn profile is not a "profile view"; others are. Set HAXJOBS_LINKEDIN_PROFILE if you want
  // your own profile page exempt; the product carries no username.
  if (new RegExp(`linkedin\\.com/in/${self ? `(?!${self})` : ''}`, 'i').test(url)) k.push('profiles')
  const search = searchOf(url)
  if (search && search !== lastSearch) k.push('searches')
  return k
}

export function createHuman({ registry, registryPath = DEFAULT_REGISTRY, dir = DEFAULT_DIR, now = () => new Date(), sleep = (ms) => new Promise((r) => setTimeout(r, ms)), random = Math.random } = {}) {
  // The registry is read again whenever its file changes, so a change to a pace block (a cap, owner_presses) applies
  // to a running server (2026-11-22). An injected registry (tests) stays as given.
  let sites = [], seen = null
  const fresh = () => {
    if (registry) { if (!seen) { sites = highSites(registry); seen = 'given' } return sites }
    let stamp = 'none'
    try { const st = statSync(registryPath); stamp = `${st.mtimeMs}:${st.size}` } catch { /* no file: no high sites */ }
    if (stamp !== seen) { seen = stamp; sites = stamp === 'none' ? [] : highSites(JSON.parse(readFileSync(registryPath, 'utf8'))) }
    return sites
  }
  fresh()
  const reading = new Map() // platform -> time the last snapshot's reading ends
  const pick = ([a, b]) => a + (b - a) * random()

  const fileOf = () => join(dir, `human-${londonParts(now()).day}.json`)
  const load = () => { try { return JSON.parse(readFileSync(fileOf(), 'utf8')) } catch { return { counts: {}, last: {}, run_start: {}, stops: {}, events: [] } } }
  const save = (s) => { mkdirSync(dir, { recursive: true }); writeFileSync(fileOf(), JSON.stringify(s, null, 1) + '\n') }
  const note = (s, site, kind, detail) => { s.events.push({ at: now().toISOString(), site: site.platform, kind, ...detail }); s.events = s.events.slice(-500) }

  // A cap is a number or a range [low, high] (owner, 2026-11-22: a fixed cap "will make a pattern and thats waht anti
  // bot programs find ... make it more random"). A range draws a whole number for the day and one for each hour, kept
  // in the day's file so a restart keeps it; a draw outside a changed range is drawn again.
  function drawCaps(s, site, hour) {
    const p = site.pace, d = ((s.drawn ??= {})[site.platform] ??= { day: {}, hours: {} })
    const draw = (v, kept) => {
      if (!Array.isArray(v)) return { cap: v, kept }
      if (Number.isInteger(kept) && kept >= v[0] && kept <= v[1]) return { cap: kept, kept }
      const n = v[0] + Math.min(v[1] - v[0], Math.floor(random() * (v[1] - v[0] + 1)))
      return { cap: n, kept: n }
    }
    const out = { day: {}, hour: {} }, hd = (d.hours[hour] ??= {})
    for (const k of Object.keys(p.caps.day)) { const r = draw(p.caps.day[k], d.day[k]); out.day[k] = r.cap; if (r.kept !== undefined && Array.isArray(p.caps.day[k])) d.day[k] = r.kept }
    for (const k of Object.keys(p.caps.hour)) { const r = draw(p.caps.hour[k], hd[k]); out.hour[k] = r.cap; if (Array.isArray(p.caps.hour[k])) hd[k] = r.kept }
    return out
  }
  /** Today's caps and this hour's, drawn where the registry gives a range. */
  function capsNow(site) {
    const s = load(), caps = drawCaps(s, site, londonParts(now()).hour)
    save(s)
    return caps
  }

  function siteOf(url) {
    let host
    try { host = new URL(url).hostname } catch { return null }
    return fresh().find((s) => s.pace && s.domains.some((d) => host === d || host.endsWith(`.${d}`))) ?? null
  }

  /** Refuses with the reason, and logs it, when the site is stopped, outside its hours, due a break, or over a cap. */
  function gate(site, kinds = ['actions']) {
    const s = load(), p = site.pace, t = now(), { hour, clock } = londonParts(t)
    const fail = (reason) => { note(s, site, 'refused', { reason }); save(s); refuse(reason) }
    const stop = s.stops[site.platform]
    if (stop && !stop.cleared) fail(`human mode stopped ${site.platform} for today at ${stop.at}: ${stop.reason}. The owner clears it (node harness/browser/bin/human.mjs clear ${site.platform}) and says carry on`)
    const open = s.hours_open?.[site.platform] ?? s.hours_open?.all
    const excepted = open && Date.parse(open.until) > t
    if ((hour < p.hours[0] || hour >= p.hours[1]) && !excepted) fail(`${site.platform} is worked only between ${p.hours[0]}:00 and ${p.hours[1]}:00 UK time; it is ${clock}. Only the owner opens other hours (node harness/browser/bin/human.mjs open-hours <site|all> --until HH:MM)`)
    const last = s.last[site.platform] ? Date.parse(s.last[site.platform]) : 0
    const gapMs = t - last
    if (!last || gapMs >= p.break.for_min * 60000 || !s.run_start[site.platform]) s.run_start[site.platform] = t.toISOString()
    const runMin = (t - Date.parse(s.run_start[site.platform])) / 60000
    if (runMin >= p.break.after_min) {
      const until = new Date(last + p.break.for_min * 60000)
      fail(`a break: ${Math.round(runMin)} minutes of actions on ${site.platform}; the next action is allowed from ${londonParts(until).clock} UK time`)
    }
    const c = (s.counts[site.platform] ??= { day: {}, hours: {} })
    const h = (c.hours[hour] ??= {})
    const caps = drawCaps(s, site, hour)
    for (const k of kinds) {
      if ((c.day[k] ?? 0) >= caps.day[k]) fail(`the daily cap for ${k.replace('_', ' ')} on ${site.platform} is reached (${caps.day[k]}); it resets tomorrow`)
      if ((h[k] ?? 0) >= caps.hour[k]) fail(`the hourly cap for ${k.replace('_', ' ')} on ${site.platform} is reached (${caps.hour[k]}); wait for the next hour`)
    }
    save(s)
  }

  /** Counts one action of these kinds and remembers when it was. */
  function count(site, kinds = ['actions'], { acted = true } = {}) {
    const s = load(), { hour } = londonParts(now())
    const c = (s.counts[site.platform] ??= { day: {}, hours: {} })
    const h = (c.hours[hour] ??= {})
    for (const k of kinds) { c.day[k] = (c.day[k] ?? 0) + 1; h[k] = (h[k] ?? 0) + 1 }
    if (acted) s.last[site.platform] = now().toISOString() // reading a page is not an action: no gap is due after it
    save(s)
  }

  /** Waits the gap since the last action and the reading time of the last snapshot. Returns the wait in ms. */
  async function pause(site, scale = 1) {
    const s = load(), p = site.pace
    const last = s.last[site.platform] ? Date.parse(s.last[site.platform]) : 0
    const due = Math.max(last + pick(p.gap_ms) * scale, reading.get(site.platform) ?? 0)
    const ms = Math.max(0, Math.round(due - now()))
    if (ms) await sleep(ms)
    reading.delete(site.platform)
    return ms
  }

  function read(site, words) {
    const p = site.pace
    reading.set(site.platform, now().getTime() + Math.min(p.read_cap_ms, (words / 100) * p.read_ms_per_100_words))
  }

  /** After an action: a check page stops the site for the day. Returns the stop reason, or null. */
  function inspect(site, page) {
    const reason = checkOf(page)
    if (!reason) return null
    const s = load()
    s.stops[site.platform] = { at: now().toISOString(), reason, url: page.url }
    note(s, site, 'stop', { reason })
    save(s)
    return reason
  }

  function navigable(site, url) {
    if ((site.pace.navigate_allow ?? []).some((r) => new RegExp(r, 'i').test(url))) return
    const s = load(); note(s, site, 'refused', { reason: `unlisted URL ${url}` }); save(s)
    refuse(`${url} is not one of the addresses ${site.platform} may be opened at directly (a search page or the owner's own pages); get there by clicking, as a person would`)
  }

  function ownerPresses(site, name) {
    const n = String(name ?? '').trim()
    if (!(site.pace.owner_presses ?? []).some((r) => new RegExp(r, 'i').test(n))) return
    const s = load(); note(s, site, 'refused', { reason: `owner presses "${n}"` }); save(s)
    refuse(`"${n}" is the owner's to press on ${site.platform} (owner, 2026-11-16: the owner presses Send in the first week); leave the dialog open and tell the owner`)
  }

  /** Refuses Enter and any combo that includes it: a keyboard submit is still a submit, and the owner presses Submit. */
  function submitKey(site, combo) {
    if (!isSubmitCombo(combo)) return
    const c = String(combo ?? '').trim()
    const s = load(); note(s, site, 'refused', { reason: `submit key "${c}"` }); save(s)
    refuse(`"${c}" is a submit key; on ${site.platform} the owner presses Submit, so human mode never presses Enter. Click the control at the site's pace, or leave it for the owner`)
  }

  function refuseTool(site, tool) {
    const why = NO_HUMAN_EQUIVALENT[tool]
    if (!why) return
    const s = load(); note(s, site, 'refused', { reason: `${tool} on a high site` }); save(s)
    refuse(`${tool} is not used on ${site.platform} in human mode: ${why}`)
  }

  /** The owner's one-off exception to the hours, until a UK time today or tomorrow (owner, 2026-11-17: "tonight will
   *  be the only exception"). It lives in the day's file, so it never outlasts the day. */
  function openHours(platform, untilClock, by = 'owner', reason = '') {
    const t = now(), [hh, mm] = String(untilClock).split(':').map(Number)
    if (!(hh >= 0 && hh < 24 && mm >= 0 && mm < 60)) refuse(`--until must be HH:MM, not ${untilClock}`)
    const { hour, clock } = londonParts(t)
    const [ch, cm] = clock.split(':').map(Number)
    let mins = (hh * 60 + mm) - (ch * 60 + cm)
    if (mins <= 0) mins += 24 * 60
    const until = new Date(t.getTime() + mins * 60000 - (t.getSeconds() * 1000 + t.getMilliseconds()))
    void hour
    const s = load()
    ;(s.hours_open ??= {})[platform] = { until: until.toISOString(), by, at: t.toISOString(), reason }
    note(s, { platform }, 'hours_opened', { by, until: until.toISOString(), reason })
    save(s)
    return until
  }

  function clear(platform, by = 'owner') {
    const s = load()
    if (!s.stops[platform]) return false
    s.stops[platform].cleared = { at: now().toISOString(), by }
    note(s, { platform }, 'cleared', { by })
    save(s)
    return true
  }

  return { get sites() { return fresh() }, siteOf, gate, capsNow, count, pause, read, inspect, navigable, ownerPresses, submitKey, refuseTool, clear, openHours, status: load, kindsOf, input: (site) => ({ typing: site.pace.typing, ...(site.pace.pointer ? { pointer: site.pace.pointer } : {}) }) }
}

export { kindsOf }

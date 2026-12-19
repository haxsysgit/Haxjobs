// Plan 014 S7: public contract award notices as employers to watch (Part D). A company that wins a cleaning, security,
// catering or software contract hires for it before the advert, so the award notice names the employer to watch.
// Contracts Finder (below the threshold too) and Find a Tender (above it) answer the same OCDS shape; this module reads
// either answer defensively and decides which notices a person's queries and places keep. Pure functions, no network:
// campaign/bin/discover.mjs does the reading and writing. Public APIs only; nothing is applied for or sent.

export const NOTICES_SCHEMA = 'hax.notices/1'

const CF_BASE = 'https://www.contractsfinder.service.gov.uk'
const FT_BASE = 'https://www.find-tender.service.gov.uk'
const text = (v) => (typeof v === 'string' ? v.trim() : '')
const list = (v) => (Array.isArray(v) ? v : [])

/** The releases of either API's answer: a search answer or an OCDS release package. */
export function releasesOf(json) {
  return list(json?.releases)
}

/** A date as YYYY-MM-DD, from a full OCDS time or a date; null when there is none. */
function dateOnly(v) {
  const s = text(v)
  return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null
}

/** Every classification on a release, in one list, without duplicates: tender, items and lots. */
function cpvOf(release) {
  const t = release?.tender ?? {}
  const out = [], seen = new Set()
  const add = (c) => {
    if (!c || typeof c !== 'object') return
    const id = text(c.id)
    if (!id || seen.has(id)) return
    seen.add(id)
    out.push({ id, description: text(c.description) })
  }
  add(t.classification)
  for (const lot of list(t.lots)) add(lot?.classification)
  for (const item of list(t.items)) {
    add(item?.classification)
    for (const c of list(item?.additionalClassifications)) add(c)
  }
  return out
}

/** A delivery or party address as the place text: locality, region, postcode. The country is not part of it. */
function addressText(address) {
  if (!address || typeof address !== 'object') return ''
  return [address.locality, address.region, address.postalCode ?? address.postcode]
    .map(text).filter(Boolean).join(', ')
}

function deliveryPlaces(release) {
  const t = release?.tender ?? {}
  const addresses = [
    ...list(t.deliveryAddresses),
    ...list(t.items).flatMap((i) => list(i?.deliveryAddresses)),
    ...list(t.lots).flatMap((l) => list(l?.deliveryAddresses)),
  ]
  const places = [...new Set(addresses.map(addressText).filter(Boolean))]
  // A delivery address that gives only a region code ("UKI") or a postcode does not say the town. The buyer's own
  // address does, so it is the second half of the place text; a delivery address with a locality is left alone.
  const buyerPlace = addressText(buyerParty(release)?.address)
  if (buyerPlace && !addresses.some((a) => text(a?.locality))) places.push(buyerPlace)
  return [...new Set(places)]
}

function buyerParty(release) {
  const buyer = release?.buyer ?? {}
  const parties = list(release?.parties)
  const named = parties.find((p) => list(p?.roles).includes('buyer') && (p.id === buyer.id || p.name === buyer.name))
  return named ?? parties.find((p) => list(p?.roles).includes('buyer')) ?? null
}

/** The first amount among the award, tender and contract values, with its currency. */
function valueOf(release) {
  const candidates = [
    ...list(release?.awards).map((a) => a?.value),
    release?.tender?.value,
    ...list(release?.contracts).map((c) => c?.value),
  ]
  for (const v of candidates) {
    const n = Number(v?.amount)
    if (Number.isFinite(n)) return { value: n, currency: text(v?.currency) || 'GBP' }
  }
  const currency = candidates.map((v) => text(v?.currency)).find(Boolean)
  return { value: null, currency: currency || 'GBP' }
}

/** The award's own date, else the contract's signed date, else the release's date. */
function awardedOf(release) {
  return dateOnly(list(release?.awards).map((a) => a?.date).find(Boolean))
    ?? dateOnly(list(release?.contracts).map((c) => c?.dateSigned).find(Boolean))
    ?? dateOnly(release?.date)
}

/** The notice page on the service that published it, preferring the award document the release names. */
function urlOf(release, source, id) {
  const docs = [
    ...list(release?.awards).flatMap((a) => list(a?.documents)),
    ...list(release?.contracts).flatMap((c) => list(c?.documents)),
  ]
  const doc = docs.find((d) => /^https?:\/\//i.test(text(d?.url)) && /award|notice|contract/i.test(text(d?.documentType)))
  if (doc) return doc.url
  return source === 'find-a-tender' ? `${FT_BASE}/Notice/${encodeURIComponent(id)}` : `${CF_BASE}/Notice/${encodeURIComponent(id)}`
}

/**
 * One release as a notice, or null when the award names no supplier (there is no employer to watch).
 * { id, source, title, buyer, suppliers, cpv, value, currency, awarded, place, url }.
 */
export function noticeOf(release, source) {
  if (!release || typeof release !== 'object') return null
  const suppliers = [...new Set(list(release.awards)
    .flatMap((a) => list(a?.suppliers))
    .map((s) => text(s?.name))
    .filter(Boolean))]
  if (!suppliers.length) return null
  const id = text(release.id) || text(release.ocid)
  const buyer = text(release.buyer?.name) || text(buyerParty(release)?.name)
  const tender = release.tender ?? {}
  const { value, currency } = valueOf(release)
  const places = deliveryPlaces(release)
  const place = places.length ? places.join(' | ') : addressText(buyerParty(release)?.address)
  return {
    id,
    source: text(source),
    title: text(tender.title) || text(release.description) || 'untitled award',
    buyer,
    suppliers,
    cpv: cpvOf(release),
    value,
    currency,
    awarded: awardedOf(release),
    place,
    url: urlOf(release, source, id),
  }
}

/**
 * The stable id of the notice page: the last part of its URL, else the release id. One notice can have more than one
 * release (an amendment), and the notice page is what a reader opens and what notices-seen.json remembers.
 */
export function noticeKey(notice) {
  const id = text(notice?.id)
  const url = text(notice?.url)
  if (!url) return id
  try { return decodeURIComponent(new URL(url).pathname.split('/').filter(Boolean).pop() || id) } catch { return id }
}

/** The ids of the queries a notice matches: a CPV prefix starts one of its ids, or its words expression matches the title. */
export function matchQueries(notice, queries) {
  const cpv = list(notice?.cpv).map((c) => text(c?.id)).filter(Boolean)
  const title = text(notice?.title)
  return list(queries).filter((q) => {
    const byCpv = list(q?.cpv).some((p) => {
      const prefix = text(p)
      return prefix !== '' && cpv.some((id) => id.startsWith(prefix))
    })
    let byWords = false
    if (text(q?.words)) {
      try { byWords = new RegExp(q.words, 'i').test(title) } catch { byWords = false }
    }
    return byCpv || byWords
  }).map((q) => q.id)
}

/** True when the notice's place text matches the expression; no expression means no place filter. */
export function placeOk(notice, re) {
  if (re == null || re === '') return true
  const pattern = re instanceof RegExp ? re : new RegExp(String(re), 'i')
  return pattern.test(text(notice?.place))
}

/** The value as an inbox reads it: pounds for a GBP amount, the currency code otherwise, and "value not given". */
export function money(value, currency) {
  if (value === null || value === undefined) return 'value not given'
  const shown = Number(value).toLocaleString('en-GB', { maximumFractionDigits: 0 })
  if (currency === 'GBP') return `£${shown}`
  return currency ? `${currency} ${shown}` : shown
}

/** One inbox line: the winner(s) won what, for whom, where, for how much, when, which query ids, and the notice. */
export function noticeLine(n) {
  return `- [ ] ${(n.suppliers ?? []).join(', ')} won ${n.title} | for ${n.buyer || 'buyer not given'} | at ${n.place || 'place not given'}` +
    ` | ${money(n.value, n.currency)} | awarded ${n.awarded ?? 'date not given'} | matches ${(n.queries ?? []).join(', ') || 'no query'}` +
    ` | found via notice:${n.source} | ${n.url}`
}

/** An inbox section of contract winners to watch: employers, not roles, as the heading says. */
export function noticeSection(heading, rows) {
  return `\n## ${heading}\n### Contract winners to watch (employers, not roles) (${rows.length})\n` +
    `${rows.length ? rows.map(noticeLine).join('\n') : '- nothing new'}\n`
}

/**
 * Problems in a notices file; empty means it can be used. `profiles`, when given, is the person's profile ids: a query
 * may only name those. Every query needs an id, at least one CPV prefix or a words expression, and expressions that
 * compile; the places expression and days must be usable too.
 */
export function checkNotices(data, profiles = null) {
  const errs = []
  if (!data || typeof data !== 'object' || Array.isArray(data)) return ['not a JSON object']
  if (data.schema !== NOTICES_SCHEMA) errs.push(`schema must be "${NOTICES_SCHEMA}"`)
  if (!Array.isArray(data.queries) || !data.queries.length) errs.push('queries must be a non-empty list')
  const ids = new Set()
  for (const [i, q] of list(data.queries).entries()) {
    const where = `query ${i + 1}`
    if (!q || typeof q !== 'object' || Array.isArray(q)) { errs.push(`${where}: not an object`); continue }
    const id = text(q.id)
    if (!/^[a-z0-9][a-z0-9-]*$/.test(id)) errs.push(`${where}: id must be a short lower-case slug like cleaning or software-ai`)
    else if (ids.has(id)) errs.push(`${where}: id "${id}" is used twice`)
    else ids.add(id)
    const cpv = q.cpv
    const words = text(q.words)
    if (cpv !== undefined) {
      if (!Array.isArray(cpv)) errs.push(`${where}: cpv must be a list of CPV prefixes`)
      else {
        if (cpv.some((p) => !text(p))) errs.push(`${where}: cpv prefixes must not be empty`)
        if (!cpv.length && !words) errs.push(`${where}: needs cpv or words`)
      }
    } else if (!words) errs.push(`${where}: needs cpv or words`)
    if (words) {
      try { new RegExp(words) } catch { errs.push(`${where}: words is not a valid expression`) }
    }
    if (profiles && q.profiles !== undefined) {
      if (!Array.isArray(q.profiles)) errs.push(`${where}: profiles must be a list of profile ids`)
      else for (const p of q.profiles) {
        if (!profiles.includes(p)) errs.push(`${where}: profile "${p}" is not in the person's profiles`)
      }
    }
  }
  if (data.places !== null && data.places !== undefined) {
    if (typeof data.places !== 'string' || !data.places.trim()) errs.push('places must be an expression or null')
    else {
      try { new RegExp(data.places) } catch { errs.push('places is not a valid expression') }
    }
  }
  if (data.days !== undefined && (!Number.isInteger(data.days) || data.days < 1)) errs.push('days must be a whole number of days, 1 or more')
  return errs
}

/** False when the notice was awarded before `from` (a date or time); a notice with no award date is kept. */
export function awardedSince(notice, from) {
  const a = String(notice?.awarded ?? '').slice(0, 10)
  return !a || a >= String(from).slice(0, 10)
}

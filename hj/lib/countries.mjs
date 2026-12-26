// Public country facts used to read a remote place against the person's saved country. This is public geography,
// not one person's search. A country not listed here still matches its full name and initials.
const normalise = (text) => String(text ?? '').toLowerCase().replace(/[.,]/g, ' ').replace(/\s+/g, ' ').trim()

const COUNTRIES = [
  {
    name: 'United Kingdom',
    aliases: ['uk', 'u k', 'gb', 'gbr', 'great britain', 'britain'],
    regions: ['england', 'scotland', 'wales', 'northern ireland'],
    cities: ['london', 'manchester', 'leeds', 'glasgow', 'birmingham', 'liverpool', 'sheffield', 'bristol', 'edinburgh', 'cardiff', 'belfast', 'reading', 'newcastle', 'nottingham', 'leicester', 'coventry', 'brighton', 'southampton', 'portsmouth', 'oxford', 'cambridge', 'york', 'swansea', 'aberdeen', 'dundee', 'derry', 'londonderry'],
  },
  {
    name: 'United States',
    aliases: ['usa', 'u s a', 'united states', 'united states of america', 'america'],
    regions: ['alabama', 'alaska', 'arizona', 'arkansas', 'california', 'colorado', 'connecticut', 'delaware', 'florida', 'georgia', 'hawaii', 'idaho', 'illinois', 'indiana', 'iowa', 'kansas', 'kentucky', 'louisiana', 'maine', 'maryland', 'massachusetts', 'michigan', 'minnesota', 'mississippi', 'missouri', 'montana', 'nebraska', 'nevada', 'new hampshire', 'new jersey', 'new mexico', 'new york', 'north carolina', 'north dakota', 'ohio', 'oklahoma', 'oregon', 'pennsylvania', 'rhode island', 'south carolina', 'south dakota', 'tennessee', 'texas', 'utah', 'vermont', 'virginia', 'washington', 'west virginia', 'wisconsin', 'wyoming', 'district of columbia'],
    cities: ['new york', 'los angeles', 'chicago', 'houston', 'phoenix', 'philadelphia', 'san antonio', 'san diego', 'dallas', 'san jose', 'austin', 'seattle', 'boston', 'denver', 'atlanta', 'miami', 'portland', 'san francisco', 'washington', 'detroit', 'minneapolis', 'orlando', 'pittsburgh', 'baltimore'],
  },
  {
    name: 'New Zealand',
    aliases: ['new zealand', 'nz', 'aotearoa'],
    regions: ['auckland', 'waikato', 'canterbury', 'wellington', 'otago'],
    cities: ['auckland', 'wellington', 'christchurch', 'hamilton', 'tauranga', 'dunedin', 'palmerston north', 'queenstown'],
  },
  {
    name: 'Canada',
    aliases: ['canada'],
    regions: ['alberta', 'british columbia', 'manitoba', 'new brunswick', 'newfoundland and labrador', 'nova scotia', 'ontario', 'prince edward island', 'quebec', 'saskatchewan'],
    cities: ['toronto', 'montreal', 'vancouver', 'calgary', 'edmonton', 'ottawa', 'winnipeg', 'halifax', 'victoria'],
  },
  {
    name: 'Australia',
    aliases: ['australia'],
    regions: ['new south wales', 'victoria', 'queensland', 'western australia', 'south australia', 'tasmania', 'australian capital territory', 'northern territory'],
    cities: ['sydney', 'melbourne', 'brisbane', 'perth', 'adelaide', 'canberra', 'hobart', 'darwin', 'gold coast'],
  },
  {
    name: 'Ireland',
    aliases: ['ireland', 'republic of ireland', 'eire'],
    regions: ['leinster', 'munster', 'connacht', 'ulster'],
    cities: ['dublin', 'cork', 'galway', 'limerick', 'waterford', 'kilkenny'],
  },
]

const rows = COUNTRIES.map((row) => {
  const labels = new Set([normalise(row.name), ...row.aliases.map(normalise)])
  return { ...row, labels, places: new Set([...row.regions, ...row.cities].map(normalise)) }
})

/** All names a saved country can be written as, including its full name and initials. */
export function countryNames(country) {
  const key = normalise(country)
  if (!key) return []
  const row = rows.find((r) => r.labels.has(key) || r.places.has(key))
  const words = key.split(/\s+/).filter(Boolean)
  const names = new Set([key, words.join(' '), ...(row ? row.labels : [])])
  if (!row && words.length > 1) names.add(words.map((w) => w[0]).join(''))
  return [...names].filter(Boolean)
}

/** Whether a place sentence names the person's country, one of its region names, or a main city. */
export function inCountry(text, country) {
  const key = normalise(country)
  if (!key) return false
  const row = rows.find((r) => r.labels.has(key) || r.places.has(key))
  const haystack = ` ${normalise(text)} `
  const names = new Set(countryNames(country))
  if (row) for (const place of row.places) names.add(place)
  for (const name of names) {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    if (new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`).test(haystack)) return true
  }
  return false
}

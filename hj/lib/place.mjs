// Plan 056: where the person is and how they count money and days. The values come from their own settings; there is
// no fixed country, time zone or currency in the product. Setup asks for them and Settings keeps them.
import { readUserSettings } from './user-settings.mjs'
export { dayIn, moneyIn } from './place-format.mjs'

export function readPlace(root) {
  const settings = readUserSettings(root)
  const place = settings.place ?? {}
  return { timeZone: place.time_zone ?? null, country: place.country ?? null, currency: place.currency ?? null }
}

/** A saved zone, or UTC for date maths before the person has chosen one. Callers that tell the person a time use an ask instead. */
export const zoneFor = (root) => readPlace(root).timeZone ?? 'UTC'
export const countryFor = (root) => readPlace(root).country
export const currencyFor = (root) => readPlace(root).currency

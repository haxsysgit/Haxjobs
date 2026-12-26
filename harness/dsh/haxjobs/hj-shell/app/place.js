// Plan 056: the person's saved place for the window. The settings read sets it; no country, time zone or currency is
// fixed here. Before Setup has saved them the window uses the browser's own time zone and shows money with no symbol.
import { countryNames } from '../../../../../hj/lib/countries.mjs'

let saved = { timeZone: null, country: null, currency: null }

export function setPlace(next = {}) {
  saved = {
    timeZone: typeof next.timeZone === 'string' && next.timeZone.trim() ? next.timeZone.trim() : null,
    country: typeof next.country === 'string' && next.country.trim() ? next.country.trim() : null,
    currency: typeof next.currency === 'string' && next.currency.trim() ? next.currency.trim().toUpperCase() : null,
  }
}

export const timeZone = () => saved.timeZone
export const country = () => saved.country
export const currency = () => saved.currency

/** Whether a place part is the person's saved country under one of its names ("UK", "United Kingdom"). */
export const isSavedCountry = (part) => Boolean(saved.country && part && countryNames(saved.country).includes(String(part).trim().toLowerCase()))

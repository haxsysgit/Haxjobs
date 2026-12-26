// Making a date formatter is slow (about a tenth of a millisecond) and using one is quick, and the notification list
// formats thousands of dates. So each kind is made once and kept (23 December: this froze the window on every switch).
import { timeZone } from './place.js'

const made = new Map()
export function dateFormat(locale, options) {
  const resolved = options && options.timeZone ? options : { ...options, ...(timeZone() ? { timeZone: timeZone() } : {}) }
  const key = `${locale}${JSON.stringify(resolved)}`
  let format = made.get(key)
  if (!format) made.set(key, format = new Intl.DateTimeFormat(locale, resolved))
  return format
}

// Making a date formatter is slow (about a tenth of a millisecond) and using one is quick, and the notification list
// formats thousands of dates. So each kind is made once and kept (23 December: this froze the window on every switch).
const made = new Map()
export function dateFormat(locale, options) {
  const key = `${locale}${JSON.stringify(options)}`
  let format = made.get(key)
  if (!format) made.set(key, format = new Intl.DateTimeFormat(locale, options))
  return format
}

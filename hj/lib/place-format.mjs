// Pure date and money formatting for a person's saved place. The browser bundle imports this, so it must not import
// Node or read files.

/** A calendar day in a time zone, YYYY-MM-DD; UTC when no zone is known. */
export function dayIn(zone, at = new Date()) {
  const date = at instanceof Date ? at : new Date(at)
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: zone || 'UTC', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date)
  } catch {
    return (Number.isNaN(date.getTime()) ? new Date() : date).toISOString().slice(0, 10)
  }
}

/** Money in the saved currency; with none saved it is shown as a plain number, never as one country's money. */
export function moneyIn(amount, currency, { minimumFractionDigits = 0, maximumFractionDigits = 2, useGrouping = true } = {}) {
  const n = Number(amount)
  if (!Number.isFinite(n)) return String(amount ?? '')
  if (!currency) return n.toLocaleString('en-GB', { minimumFractionDigits, maximumFractionDigits, useGrouping })
  try {
    return new Intl.NumberFormat('en-GB', { style: 'currency', currency, minimumFractionDigits, maximumFractionDigits, useGrouping }).format(n)
  } catch {
    return `${currency} ${n.toLocaleString('en-GB', { minimumFractionDigits, maximumFractionDigits, useGrouping })}`
  }
}

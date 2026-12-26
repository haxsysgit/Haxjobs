// Plan 047 (owner, 21 December: "engineer words reaching the person"): one filter for text the app shows that was
// written for the machine. It only changes how a thing is said, never what it says: dates read as "30 Nov", a job's
// file name reads as its employer and role, and a few internal labels become words. Anything it does not recognise
// passes through unchanged.
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const SMALL = new Set(['and', 'of', 'the', 'for', 'in', 'at', 'to', 'a', 'an', 'on', 'with'])
const UPPER = new Set(['ai', 'ml', 'dbs', 'it', 'hr', 'uk', 'qa', 'ui', 'ux', 'sql', 'api', 'llm', 'ii', 'iii', 'iv', 'fm', 'nhs', 'gtm', 'ftc'])

/** "2026-01-02-example-co-dbs-kitchen-porter" as "Example Co DBS Kitchen Porter"; a trailing number id is dropped. */
export function appIdWords(id) {
  const m = /^\d{4}-\d{2}-\d{2}-([a-z0-9-]+)$/i.exec(String(id ?? ''))
  if (!m) return String(id ?? '')
  const parts = m[1].split('-').filter(Boolean)
  while (parts.length > 1 && /^(?:\d{4,}|va\d+|[a-z]{0,3}\d{4,})$/i.test(parts[parts.length - 1])) parts.pop()
  return parts.map((w, i) => (UPPER.has(w.toLowerCase()) ? w.toUpperCase() : i > 0 && SMALL.has(w) ? w : w[0].toUpperCase() + w.slice(1))).join(' ')
}

/** "2026-11-30" as "30 Nov" ("30 Nov 2025" in another year); a time after it stays ("30 Nov 09:00"). */
export function dayWords(key, now = new Date()) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(key ?? ''))
  if (!m) return String(key ?? '')
  const year = Number(m[1])
  return `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]}${year !== new Date(now).getUTCFullYear() ? ` ${year}` : ''}`
}

const MACHINE_ERROR = /\b(?:transport failed|ECONNRESET|ECONNREFUSED|ETIMEDOUT|socket hang up|fetch failed|network error|status (?:4\d\d|5\d\d)|rate limit(?:ed)?|timed out after \d+)/i

/** Text written for the machine, said plainly. */
export function plainWords(text, now = new Date()) {
  if (typeof text !== 'string' || !text) return text ?? ''
  // A machine error says what happened to the person: the sentence that carries it becomes one plain line.
  if (MACHINE_ERROR.test(text)) {
    text = text.split(/(?<=[.!?])\s+/).map((part) => (MACHINE_ERROR.test(part) ? 'Hax lost its connection and will try again.' : part)).join(' ')
  }
  const out = text
    // A job's file name: the employer and role, not the slug.
    .replace(/\b\d{4}-\d{2}-\d{2}-[a-z0-9]+(?:-[a-z0-9]+)+\b/gi, (id) => appIdWords(id))
    // An ISO time or date: the day in words, keeping a time when there is one.
    .replace(/\b(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})(?::\d{2}(?:\.\d+)?)?Z?\b/g, (_, d, t) => `${dayWords(d, now)} ${t}`)
    .replace(/\b\d{4}-\d{2}-\d{2}\b/g, (d) => dayWords(d, now))
    // Scores and shorthand meant for Hax: "(0.75)", "R 17", "q6h", "`role_mismatch`".
    .replace(/\s*\(\s*\d\.\d{1,3}\s*\)/g, '')
    .replace(/`([a-z]+(?:_[a-z]+)+)`/g, (_, w) => w.replace(/_/g, ' '))
    // The person's record, said the way they would say it.
    .replace(/\bfrom the applicant model\b/gi, 'from what it knows about you')
    .replace(/\bthe applicant model\b/gi, 'your record')
    .replace(/\s{2,}/g, ' ')
  // An employer written in lower case gets its capital, at the start or after "Checked" ("Checked example co, …").
  return out.replace(/^[a-z]/, (c) => c.toUpperCase()).replace(/^((?:Checked|Packed|Found|Sent)\s+)([a-z])/, (_, w, c) => w + c.toUpperCase())
}

// Plan 047 (walkthrough): Notifications show checks that could not run as one line, not a row each.
const FAILED = /:\s*could not be checked\.?$/i
/** Runs of two or more "could not be checked" rows fold into one group; everything else passes through. */
export function foldFailures(rows = []) {
  const out = []
  let run = []
  const flush = () => {
    if (run.length >= 2) out.push({ failGroup: true, id: `fail:${run[0].id}`, rows: run, names: run.map((r) => plainWords(String(r.title || '').replace(/^checked\s+/i, '').replace(FAILED, ''))) })
    else out.push(...run)
    run = []
  }
  for (const row of rows) {
    if (FAILED.test(String(row?.title || ''))) run.push(row)
    else { flush(); out.push(row) }
  }
  flush()
  return out
}

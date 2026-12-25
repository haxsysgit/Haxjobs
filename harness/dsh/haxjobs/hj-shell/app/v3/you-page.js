// Plan 047 S4: what the You page says, worked out from the `you` read (hj/lib/youview.mjs). Pure.
const DAY = 864e5
export const LATELY_DAYS = 14
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/** "2026-12-24" as "24 December", with the year only when it is not this one. */
export function dayOf(iso, now = new Date()) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? '')
  if (!m) return ''
  return `${Number(m[3])} ${MONTHS[m[2] - 1]}${Number(m[1]) === now.getFullYear() ? '' : ` ${m[1]}`}`
}
export const listed = (l) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0] ?? '')
const several = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

const covers = (fact, path) => [fact.id, ...fact.parts.map((p) => p.path)].some((a) => a === path || path.startsWith(`${a}.`) || path.startsWith(`${a}#`) || a.startsWith(`${path}.`) || a.startsWith(`${path}#`))
/** The row that holds a path from anywhere in the app: a form answer, a notification, something Hax changed. */
export const factFor = (you, path) => you?.facts?.find((f) => covers(f, String(path))) ?? you?.facts?.find((f) => f.id.split('.')[0] === String(path).split(/[.#]/)[0]) ?? null

/** The rows to draw, by group. Narrowed by a filter or a search, everything that matches shows, the lesser ones too. */
export function groupsOf(you, { filter = 'all', find = '', now = new Date() } = {}) {
  const words = find.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const since = new Date(now.getTime() - LATELY_DAYS * DAY).toISOString().slice(0, 10)
  const lately = you.changes.filter((c) => c.on >= since).map((c) => c.path)
  const hit = (f) => (filter !== 'check' || f.check) && (filter !== 'new' || lately.some((p) => covers(f, p)))
    && (!words.length || (() => { const text = [f.label, f.value, f.source, ...f.parts.map((p) => p.value)].join(' ').toLowerCase(); return words.every((w) => text.includes(w)) })())
  const narrowed = filter !== 'all' || words.length > 0
  return you.groups.map((g) => {
    const all = you.facts.filter((f) => f.group === g.id), rows = all.filter(hit)
    // Something wrong with a lesser fact brings it up beside the others: it is never behind a press.
    const main = narrowed ? rows : rows.filter((f) => !f.minor || f.check)
    return { ...g, count: all.length, check: all.filter((f) => f.check).length, main, more: narrowed ? [] : rows.filter((f) => f.minor && !f.check), brief: brief(all), narrowed }
  }).filter((g) => !narrowed || g.main.length)
}
const brief = (all) => {
  const shown = all.filter((f) => !f.minor)
  const text = [...new Set(shown.map((f) => (f.group === 'good' ? f.label : f.name === f.label ? f.value : f.name)))].slice(0, 4).map((x) => (x.length > 46 ? `${x.slice(0, x.lastIndexOf(' ', 44))}...` : x)).join(', ')
  return text || 'Nothing here yet'
}

/** What Hax is not sure of: its questions, then what may be out of date, then papers that still say an old thing. */
export function unsureOf(you) {
  const { questions, check } = you.glance.unsure
  const stale = check.filter((c) => !/old cop/.test(c.why))
  const lines = []
  if (questions.length) lines.push(questions.length === 1 ? questions[0].question : `${several(questions.length, 'question')} about your record`)
  if (stale.length) lines.push(`Whether ${listed(stale.slice(0, 3).map((c) => `"${c.name}"`))}${stale.length > 3 ? ` and ${stale.length - 3} more` : ''} ${stale.length === 1 ? 'is' : 'are'} still right`)
  const old = check.length - stale.length
  if (old) lines.push(`${several(old, 'fact')} ${old === 1 ? 'is' : 'are'} right here but still written the old way somewhere else`)
  return { lines, ask: questions.length, stale: check.length, none: !lines.length }
}

/** Where a fact is used, in one line each. */
export function usesOf(f, most = 3) {
  const few = (l) => `${l.slice(0, most).join('; ')}${l.length > most ? `; and ${l.length - most} more` : ''}`
  return [
    f.used.cvs.length ? few(f.used.cvs) : null,
    f.used.papers.length ? `${several(f.used.papers.length, 'letter or answer', 'letters and answers')} not sent yet` : null,
    f.used.forms.length ? `${several(f.used.forms.length, 'form question')}, such as "${f.used.forms[0]}"` : null,
  ].filter(Boolean)
}

/** Kinds of work Hax is ready for, said together; each one it is not ready for, with what it needs. */
export function workOf(you) {
  return { ready: you.work.filter((w) => w.ready).map((w) => w.name), waiting: you.work.filter((w) => !w.ready) }
}

export const changeTitle = (c) => `${{ added: 'Added', confirmed: 'Still true', corrected: 'Changed' }[c.kind]}: ${c.about}`
export const undone = (you, path) => you.changes.find((c) => c.path === path && c.can_undo) ?? null

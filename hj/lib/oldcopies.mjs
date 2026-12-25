// Plan 047 S4: when a fact changes, the CVs, answers and letters that still say the old thing. Worked out each time from
// the record's own history, so a line stops being listed the moment it is put right. Anything already sent is left alone.
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { dirname, join, relative } from 'node:path'
import { loadModel } from './model.mjs'
import { freshness } from './freshness.mjs'
import { paths } from './root.mjs'
import { withLock } from './lock.mjs'
import { effective, readTimeline } from './timeline.mjs'

const DAYS = 90
const KEPT = 'campaign/copies-kept.jsonl'
const TAG = /<!--\s*claims:([^>]*)-->/
const SMALL = new Set('a an and are as at be been by for from had has have i in is it its my no not of on or our she he that the their they this to was we were with you your will can after before into per each'.split(' '))
const stem = (w) => w.replace(/(?:ies|es|s|ed|ing|ly)$/, '')
export const tokens = (s) => [...new Set(String(s).toLowerCase().replace(/(\d),(?=\d{3}\b)/g, '$1').replace(/['\u2019]s?\b/g, '').match(/[a-z\u00c0-\u024f]+|\d+(?:\.\d+)?/g)?.filter((w) => /\d/.test(w) || (w.length > 1 && !SMALL.has(w))).map(stem) ?? [])]
const clauses = (v) => String(v).split(/[.;:\n]+/).map((x) => x.trim()).filter(Boolean)
const covers = (cited, path) => cited === path || path.startsWith(`${cited}.`) || path.startsWith(`${cited}#`) || cited.startsWith(`${path}.`) || cited.startsWith(`${path}#`)
const SAME = [['immediate', 'immediately', 'straight']].map((g) => g.map(stem))
const near = (w) => SAME.find((g) => g.includes(w)) ?? [w]
const holds = (line, w) => near(w).some((x) => line.has(x))

/** What changed lately: { path, was, now, on, name }. Only values in words; a whole list or object is too loose to look for. */
function changes(model, now) {
  const since = new Date(now.getTime() - DAYS * 864e5).toISOString().slice(0, 10)
  return Object.values(model?.objects ?? {}).filter((o) => !/^(source|view|gap|track)\//.test(o.id)).flatMap((o) => {
    const name = tokens([o.values?.employer, o.values?.name].filter(Boolean).join(' '))
    return (o.history ?? []).filter((h) => String(h.on) >= since && ['string', 'number'].includes(typeof h.was) && String(h.was).trim()).map((h) => {
      const current = h.field.split('.').reduce((v, k) => v?.[k], o.values)
      return { path: `${o.id}.${h.field}`, was: h.was, now: current ?? null, on: h.on, name }
    })
  })
}

function files(root) {
  const p = paths(root)
  const cvs = p.cvDir
  // In an application only what goes out: the notes on fit and the advert are not theirs to put right.
  const OUTGOING = (d, n) => /\.md$/.test(n) && (d.startsWith(cvs) || /^(cv|cover|answers|outreach)\.md$/.test(n))
  const walk = (d) => (existsSync(d) ? readdirSync(d).flatMap((n) => { const f = join(d, n); return ['send', 'node_modules', 'assess', 'draft'].includes(n) ? [] : statSync(f).isDirectory() ? walk(f) : OUTGOING(d, n) ? [f] : [] }) : [])
  const done = new Set()
  try { for (const e of effective(readTimeline(p.timeline).events)) if (['application/submitted', 'outcome/recorded', 'application/withdrawn'].includes(e.event)) done.add(e.app_id) } catch { /* no timeline yet */ }
  return [p.applications, cvs].flatMap(walk).map((f) => {
    const file = relative(root, f).split('\\').join('/')
    return { full: f, file, app_id: /applications\/([^/]+)\//.exec(file)?.[1] ?? null }
  }).filter((x) => !x.app_id || !done.has(x.app_id))
}

// Only what contradicts the record counts. Prose gets reworded all the time, so in it only a number that moved is wrong.
const PROSE = /\.(?:summary|purpose|outcome_line|outcome|aliases|state)$|^achievement\//
const EXACT = /\.(?:title|employer|name|institution|qualification|subject)$/

/** The lines of one text that still say an old value. `cited` lines name the fact; others must hold the old words together. */
export function oldLines(body, change, lines = readLines(body)) {
  if (typeof change.now === 'boolean') return []
  const kept = tokens(JSON.stringify(change.now ?? ''))
  const gone = tokens(change.was).filter((w) => !kept.some((n) => near(w).includes(n)) && (!PROSE.test(change.path) || /\d/.test(w)))
  if (!gone.length) return []
  const phrase = EXACT.test(change.path) ? plainText(change.was) : null
  const parts = clauses(change.was).map(tokens).filter((c) => c.some((w) => gone.includes(w)))
  // "12 members": a number means something only with the word after it.
  const counted = parts.flatMap((c) => c.flatMap((w, i) => (/\d/.test(w) && gone.includes(w) && c[i + 1] ? [[w, c[i + 1]]] : [])))
  // "Immediately, or a week's notice after 16 January" holds an old word and the new answer: it is right, so leave it.
  const fresh = kept.filter((w) => /\d/.test(w) && !tokens(change.was).includes(w))
  const saysNow = (have) => fresh.length > 1 && fresh.filter((w) => have.has(w)).length > fresh.length / 2 && !gone.some((w) => /\d/.test(w) && have.has(w))
  return lines.filter(({ have, plain, cites }) => {
    if (saysNow(have)) return false
    const cited = cites.some((c) => covers(c, change.path))
    if (phrase) return plain.includes(phrase) && !(change.now && plain.includes(plainText(change.now))) && (cited || (change.name ?? []).some((w) => holds(have, w)))
    // A bare date or number is about this fact only when the line names it too: "2026-11" is in every note of that month.
    if (parts.some((c) => { const need = c.length >= 2 && c.some((w) => !/^\d/.test(w)) ? c : change.name?.length ? [...c, ...change.name] : null; return need?.every((w) => holds(have, w)) })) return true
    if (!cited) return false
    if (parts.some((c) => c.length >= 2 && c.every((w) => holds(have, w)))) return true
    return counted.some((pair) => pair.every((w) => have.has(w))) || gone.some((w) => near(w).length > 1 && holds(have, w))
      || parts.some((c) => { const lost = c.filter((w) => gone.includes(w)); return lost.length >= 2 && lost.every((w) => holds(have, w)) })
  }).map(({ line, text }) => ({ line, text }))
}

const plainText = (s) => String(s).toLowerCase().replace(/[*_`]/g, '').replace(/\s+/g, ' ').trim()
/** Each line with words in it, and the facts the note above it names. */
function readLines(body) {
  let cites = []
  return String(body).split('\n').flatMap((raw, i) => {
    const tag = TAG.exec(raw)
    if (tag) cites = tag[1].trim().split(/\s+/)
    else if (!raw.trim()) cites = []
    const text = raw.replace(/<!--[\s\S]*?-->/g, ' ').trim()
    const have = new Set(tokens(text))
    return have.size ? [{ line: i + 1, text, have, plain: plainText(text), cites }] : []
  })
}
const READ = new Map() // a file is read again only when it changes: this runs before every turn
function linesOf(full) {
  const { mtimeMs, size } = statSync(full), stamp = `${mtimeMs}:${size}`, had = READ.get(full)
  if (had?.stamp === stamp) return had.lines
  const lines = readLines(readFileSync(full, 'utf8'))
  if (READ.size > 3000) READ.clear()
  READ.set(full, { stamp, lines })
  return lines
}

/** Which saved CVs, answers and letters rest on which facts: every fact a file names, with the file. Nothing sent. */
export const citations = (root) => files(root).map((f) => ({ file: f.file, app_id: f.app_id, cites: [...new Set(linesOf(f.full).flatMap((l) => l.cites))] })).filter((f) => f.cites.length)

const keyOf = (file, path, line) => createHash('sha256').update(`${file}\n${path}\n${line}`).digest('hex').slice(0, 12)
const kept = (root) => { const f = join(root, KEPT); return existsSync(f) ? new Set(readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l).id)) : new Set() }

/** Every saved line that still says something the record no longer does. */
export function waitingOldCopies(root, { now = new Date(), path = null, only = null } = {}) {
  let list
  try { list = changes(loadModel(root), now) } catch { return [] }
  if (path) list = list.filter((c) => covers(path, c.path))
  if (!list.length) return []
  const skip = kept(root), out = new Map()
  // The new value may be in doubt itself, such as a start day said before the job they have now: a line made to match it
  // would only be wrong in another way. It stays unused, and the person is asked first.
  const doubt = new Map(freshness(root, { now }).filter((x) => x.check && x.how === 'ask').map((x) => [x.path, x.why]))
  const first = (p) => (doubt.has(p) ? { first: `Do not put the new value in this line yet: ${doubt.get(p)}. Ask them whether it still holds, then put the line right.` } : {})
  for (const f of files(root)) {
    if (only && !only(f)) continue
    const lines = linesOf(f.full)
    for (const c of list) for (const l of oldLines(null, c, lines)) {
      const id = keyOf(f.file, c.path, l.text)
      if (!skip.has(id)) out.set(id, { id, file: f.file, line: l.line, says: l.text, app_id: f.app_id, path: c.path, was: c.was, now: c.now, changed_on: c.on, ...first(c.path) })
    }
  }
  return [...out.values()]
}

/** This line is right as it stands (it speaks of the past, say), so it is not listed again. */
export function keepCopy(root, { id, why }, { now = new Date(), dryRun = false } = {}) {
  const c = waitingOldCopies(root, { now }).find((x) => x.id === id)
  if (!c) throw new Error(`old copies: there is no line "${id}" waiting`)
  if (typeof why !== 'string' || why.trim().length < 8) throw new Error('old copies: say why the line is right as it stands')
  const file = join(root, KEPT)
  if (!dryRun) { mkdirSync(dirname(file), { recursive: true }); withLock(file, () => appendFileSync(file, JSON.stringify({ id, at: now.toISOString(), file: c.file, path: c.path, says: c.says, why: why.trim() }) + '\n')) }
  return { ...c, why: why.trim(), dry_run: dryRun }
}

/** Stops a CV, answer or letter going further while it says something the record no longer does. */
export function mustBeCurrent(root, { appId = null, file = null, text = null, now = new Date() } = {}) {
  const found = text === null
    ? waitingOldCopies(root, { now, only: (f) => (appId ? f.app_id === appId : f.file === file) })
    : changes(loadModel(root), now).flatMap((c) => oldLines(text, c).map((l) => ({ file: 'your text', line: l.line, says: l.text, path: c.path, was: c.was, now: c.now, id: null })))
  if (!found.length) return
  throw new Error(`this still says something their record no longer does:\n${found.map((c) => `- ${c.file} line ${c.line}: "${c.says.slice(0, 160)}". ${c.path} was ${JSON.stringify(c.was)} and is now ${JSON.stringify(c.now)}${c.id ? ` [${c.id}]` : ''}${c.first ? ` ${c.first}` : ''}`).join('\n')}\nPut it right first.${found.some((c) => c.id) ? ' If a line is right as it stands, such as one about the past, say so with copies_keep.' : ''}`)
}

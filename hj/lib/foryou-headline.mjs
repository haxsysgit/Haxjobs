// Plan 047 S1: Hax's headline on For you. The hero's words are Hax's, written from guidance (persona and the
// foryou-headline rules), never fixed sentences in the app. This module is the one place they are checked and kept:
//
//   writeHeadline(root, { headline, line, about, actions, model })   one line in campaign/foryou-headline.jsonl
//   readHeadline(root, { needs, now })                                the latest headline, only while it still holds
//
// The checks keep Hax's words true without choosing them: the subject must be a real waiting need (or one of the
// states clear, working, first), every number must be one the search already holds, buttons can only open real
// things, and the length stays short. The app shows the latest line that passes; when there is none, it falls back
// to the top need's own title.
import { existsSync, readFileSync, appendFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { withLock } from './lock.mjs'
import { foryou } from './foryou.mjs'
import { readJobs, TAB_IDS } from './jobs.mjs'

export const HEADLINE_FILE = 'campaign/foryou-headline.jsonl'
export const HEADLINE_MAX = 90
export const LINE_MAX = 180
export const LABEL_MAX = 28
export const HEADLINE_FRESH_MS = 12 * 3600 * 1000
export const HEADLINE_STATES = Object.freeze(['clear', 'working', 'first'])
export const ACTION_KINDS = Object.freeze(['need', 'job', 'jobs', 'needs', 'hax'])
const CONTROL = /[\u0000-\u001f\u007f<>]/
const NUMBER = /\d+(?:[.,:]\d+)*/g

const clean = (v) => String(v ?? '').replace(/\s+/g, ' ').trim()
const headlinePath = (root) => join(root, HEADLINE_FILE)
const activeNeeds = (needs) => (Array.isArray(needs) ? needs : []).filter((n) => n && !n.put_away && !n.snoozed && n.done !== true)

function numbersIn(text) { return (String(text ?? '').match(NUMBER) || []).map((n) => n.replace(/,/g, '')) }

/** Every number the search already holds: the waiting needs' words, the board counts, the job tabs and the watch. */
function knownNumbers(board, jobs) {
  const pool = JSON.stringify({ needs: activeNeeds(board?.needs).map((n) => [n.title, n.say, n.work, n.when, n.urgent_why, n.due]), counts: board?.counts, tabs: jobs?.tabs, watch: jobs?.watch })
  return new Set(numbersIn(pool))
}

function checkText(name, value, max, { required = true } = {}) {
  const v = clean(value)
  if (!v) { if (required) throw new Error(`foryou headline: ${name} is empty`); return '' }
  if (v.length > max) throw new Error(`foryou headline: ${name} is ${v.length} characters; at most ${max}`)
  if (CONTROL.test(v)) throw new Error(`foryou headline: ${name} has markup or control characters`)
  if (/—/.test(v)) throw new Error(`foryou headline: ${name} has an em dash; use plain words`)
  return v
}

function checkActions(actions, { need, board }) {
  const list = Array.isArray(actions) ? actions : []
  if (list.length > 2) throw new Error('foryou headline: at most two buttons')
  return list.map((a, i) => {
    const kind = clean(a?.kind)
    if (!ACTION_KINDS.includes(kind)) throw new Error(`foryou headline: button ${i + 1} kind "${kind}" is not one of ${ACTION_KINDS.join(', ')}`)
    const label = checkText(`button ${i + 1} label`, a?.label, LABEL_MAX)
    const target = clean(a?.target)
    if (kind === 'need') {
      const id = target || need?.id
      if (!activeNeeds(board?.needs).some((n) => n.id === id)) throw new Error(`foryou headline: button ${i + 1} names need "${id}", which is not waiting`)
      return { kind, label, target: id }
    }
    if (kind === 'job') {
      const appId = target || need?.app_id
      const known = activeNeeds(board?.needs).some((n) => n.app_id === appId)
      if (!appId || !known) throw new Error(`foryou headline: button ${i + 1} opens role "${appId || ''}", which no waiting need names`)
      return { kind, label, target: appId }
    }
    if (kind === 'jobs') {
      const tab = target || 'new'
      if (!TAB_IDS.includes(tab)) throw new Error(`foryou headline: button ${i + 1} tab "${tab}" is not one of ${TAB_IDS.join(', ')}`)
      return { kind, label, target: tab }
    }
    return { kind, label }
  })
}

/** Hax writes the hero headline. Refuses anything it cannot stand behind; dry_run writes nothing. */
export function writeHeadline(root, { headline, line = '', about, actions = [], model = null, dryRun = false, now = new Date() } = {}) {
  const board = foryou(root, { now })
  let jobs = null
  try { jobs = readJobs(root, { now }) } catch { jobs = null }
  const h = checkText('headline', headline, HEADLINE_MAX)
  const l = checkText('line', line, LINE_MAX, { required: false })
  const subject = clean(about)
  const waiting = activeNeeds(board.needs)
  let need = null
  if (HEADLINE_STATES.includes(subject)) {
    if (subject === 'clear' && waiting.length) throw new Error(`foryou headline: about "clear" but ${waiting.length} need${waiting.length === 1 ? '' : 's'} wait; name one of them`)
  } else {
    need = waiting.find((n) => n.id === subject) ?? null
    if (!need) throw new Error(`foryou headline: about "${subject}" is not a waiting need or one of ${HEADLINE_STATES.join(', ')}`)
  }
  const known = knownNumbers(board, jobs)
  const strays = [...numbersIn(h), ...numbersIn(l)].filter((n) => !known.has(n))
  if (strays.length) throw new Error(`foryou headline: ${strays.join(', ')} ${strays.length === 1 ? 'is' : 'are'} not a number the search holds; use only numbers from Needs you, Jobs or the watch`)
  const buttons = checkActions(actions, { need, board })
  const rec = { ts: new Date(now).toISOString().replace(/\.\d{3}Z$/, 'Z'), by: 'hax', ...(model ? { model: clean(model) } : {}), about: subject, headline: h, ...(l ? { line: l } : {}), actions: buttons }
  if (!dryRun) {
    const file = headlinePath(root)
    withLock(file, () => { mkdirSync(dirname(file), { recursive: true }); appendFileSync(file, `${JSON.stringify(rec)}\n`) })
  }
  return { said: `For you headline: ${h}`, ...rec, file: HEADLINE_FILE, dry_run: dryRun, wrote: !dryRun }
}

/**
 * The latest headline that still holds: written in the last 12 hours, its need still waiting (or, for clear, nothing
 * waiting), and every button still pointing at something real. Otherwise null and the app uses its fallback.
 */
export function readHeadline(root, { needs = [], settled = [], now = new Date() } = {}) {
  const file = headlinePath(root)
  if (!existsSync(file)) return null
  let last = null
  for (const raw of readFileSync(file, 'utf8').split('\n')) {
    if (!raw.trim()) continue
    try { const rec = JSON.parse(raw); if (rec && rec.headline) last = rec } catch { /* a broken line is skipped */ }
  }
  if (!last) return null
  const at = Date.parse(last.ts)
  const nowMs = new Date(now).getTime()
  if (!Number.isFinite(at) || nowMs - at > HEADLINE_FRESH_MS || at - nowMs > 60_000) return null
  const waiting = activeNeeds(needs).filter((n) => !settled.includes(n.id))
  if (last.about === 'clear' && waiting.length) return null
  if (!HEADLINE_STATES.includes(last.about) && !waiting.some((n) => n.id === last.about)) return null
  const actions = (Array.isArray(last.actions) ? last.actions : []).filter((a) => a && (a.kind !== 'need' || waiting.some((n) => n.id === a.target)) && (a.kind !== 'job' || waiting.some((n) => n.app_id === a.target)))
  return { at: last.ts, about: last.about, headline: last.headline, ...(last.line ? { line: last.line } : {}), actions, by: 'hax' }
}

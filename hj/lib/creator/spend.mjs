// Plan 053b slice 6: the spending limit for trying changes. The owner sets a cap; before any batch starts, code
// checks that what is already spent plus what is held for open batches plus this batch's estimate stays inside the
// cap. The ledger is append-only under <app home>/creator/spend.jsonl. Nothing here starts a model run.
import { mkdirSync } from 'node:fs'
import { withLock } from '../lock.mjs'
import {
  appendLine, assertSafe, cleanAmount, cleanSlug, nowIso, readJsonLines, resolveStore,
} from './store.mjs'

export const SPEND_SCHEMA = 'haxjobs.creator.spend/1'
const bad = (message) => { throw new Error(`spend: ${message}`) }
const EPSILON = 1e-9
const round = (n) => { const value = Math.round(n * 10_000) / 10_000; return value === 0 ? 0 : value }
const dollars = (n) => `$${Number(n).toFixed(2)}`

function readLedger(opened) {
  return readJsonLines(opened.spend, { label: 'creator spend ledger', schema: SPEND_SCHEMA })
}

function fold(events) {
  let cap = null
  let spent = 0
  const batches = new Map()
  for (const event of events) {
    if (event.type === 'cap_set') {
      cap = cleanAmount(event.cap, 'cap')
      continue
    }
    if (event.type === 'batch_opened') {
      const id = cleanSlug(event.batch, 'batch')
      if (batches.has(id)) bad(`batch "${id}" was opened twice`)
      batches.set(id, { id, estimate: cleanAmount(event.estimate, 'estimate'), opened_at: event.at, spent: null, settled_at: null })
      continue
    }
    if (event.type === 'batch_settled') {
      const id = cleanSlug(event.batch, 'batch')
      const batch = batches.get(id)
      if (!batch) bad(`batch "${id}" was settled without being opened`)
      if (batch.spent !== null) bad(`batch "${id}" was settled twice`)
      batch.spent = cleanAmount(event.spent, 'spent')
      batch.settled_at = event.at
      spent = round(spent + batch.spent)
      continue
    }
    bad(`unknown spend event "${String(event.type)}"`)
  }
  const held = round([...batches.values()].filter((batch) => batch.spent === null).reduce((sum, batch) => sum + batch.estimate, 0))
  return {
    schema: SPEND_SCHEMA,
    cap,
    spent,
    held,
    available: cap === null ? null : round(cap - spent - held),
    open: [...batches.values()].filter((batch) => batch.spent === null).map((batch) => ({ ...batch })),
    batches: [...batches.values()].map((batch) => ({ ...batch })),
  }
}

function transactSpend(store, fn, { now = new Date() } = {}) {
  const opened = resolveStore(store)
  mkdirSync(opened.dir, { recursive: true, mode: 0o700 })
  return withLock(opened.spend, () => {
    const events = readLedger(opened)
    const state = fold(events)
    const append = (event) => {
      const prepared = { schema: SPEND_SCHEMA, at: nowIso(now), ...event }
      assertSafe(prepared, { where: `spend event ${prepared.type}` })
      appendLine(opened.spend, prepared)
      return prepared
    }
    return fn({ events, state, append })
  })
}

/** The cap and what has been spent and held so far. */
export function readSpend(store) {
  const opened = resolveStore(store)
  const events = readLedger(opened)
  return { ...fold(events), events: events.length }
}

/** The owner sets the cap; Hax cannot raise or clear it. */
export function setSpendCap(store, cap, { by = null, now = new Date() } = {}) {
  if (by !== 'owner') bad('only the owner can set the spending cap')
  const cleanCap = cleanAmount(cap, 'cap')
  return transactSpend(store, ({ state, append }) => {
    append({ type: 'cap_set', cap: cleanCap, by: 'owner' })
    return { ...state, cap: cleanCap, available: round(cleanCap - state.spent - state.held) }
  }, { now })
}

/**
 * Opens a batch after checking the cap. Refuses when no cap is set, when the batch is already known, or when the
 * estimate would take spending and held amounts past the cap. Nothing is written when it refuses.
 */
export function openBatch(store, { id, estimate, now = new Date() } = {}) {
  const batchId = cleanSlug(id, 'batch', 64)
  const cleanEstimate = cleanAmount(estimate, 'estimate')
  return transactSpend(store, ({ events, state, append }) => {
    if (state.cap === null) bad('no spending cap is set, so no batch may start; the owner sets the cap first')
    const existing = state.batches.find((batch) => batch.id === batchId)
    if (existing) bad(`batch "${batchId}" has already been opened`)
    const total = state.spent + state.held + cleanEstimate
    if (total > state.cap + EPSILON) {
      bad(`batch "${batchId}" could cost up to ${dollars(cleanEstimate)}, which would pass the cap of ${dollars(state.cap)} (${dollars(state.spent)} spent and ${dollars(state.held)} held for open batches already)`)
    }
    append({ type: 'batch_opened', batch: batchId, estimate: cleanEstimate })
    return { batch: batchId, estimate: cleanEstimate, cap: state.cap, spent: state.spent, held: round(state.held + cleanEstimate), available: round(state.cap - state.spent - state.held - cleanEstimate) }
  }, { now })
}

/** Records what a batch really cost, which frees the rest of its estimate. Returns whether the total is over the cap. */
export function settleBatch(store, { id, spent, now = new Date() } = {}) {
  const batchId = cleanSlug(id, 'batch', 64)
  const cleanSpent = cleanAmount(spent, 'spent')
  return transactSpend(store, ({ state, append }) => {
    const batch = state.batches.find((row) => row.id === batchId)
    if (!batch) bad(`batch "${batchId}" was never opened`)
    if (batch.spent !== null) bad(`batch "${batchId}" has already been settled`)
    append({ type: 'batch_settled', batch: batchId, spent: cleanSpent })
    const newSpent = round(state.spent + cleanSpent)
    const newHeld = round(state.held - batch.estimate)
    return {
      batch: batchId, spent: cleanSpent, cap: state.cap, spent_total: newSpent, over_cap: newSpent > state.cap + EPSILON,
      available: round(state.cap - newSpent - newHeld),
    }
  }, { now })
}

/** Words for a person or a log: what the cap is and what is left. */
export function spendWords(spend) {
  if (spend.cap === null) return 'No spending cap is set, so no batch may start.'
  return `The cap is ${dollars(spend.cap)}. ${dollars(spend.spent)} is spent and ${dollars(spend.held)} is held for open batches, leaving ${dollars(spend.available)}.`
}

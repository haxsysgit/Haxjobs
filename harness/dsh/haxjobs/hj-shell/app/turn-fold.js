// Plan 047 (owner, 24 December: a finished turn was "a massive text instead of folding and letting the final response
// display cleanly"). HaxJobs folds a turn itself. DSH has a setting for it, but a profile's saved chat settings replace the
// app's, so the setting never reached the real app, and DSH never folds a turn the person spoke into.
//
// Later the same day: "i just didn't want it to be as frequent" and "when hax wants to give the final answer, all those
// former responses should then be wrapped". So a turn at work shows what Hax says as it goes, and folds as it closes.
//
// The rule, for a turn whose fold is closed (when that is: chat-view.js `staysOpen`, and the person's own press):
//   as it closes      the newest thing it said shows, with whatever it is doing now; everything before is folded
//   once it is over   the last thing it said shows: the answer. Everything else is folded
//   keep all          everything Hax said stays; only the work between folds
//   always            a card the person can use stays, without the words around it; what the person said is never touched

/** What each row of one turn does, in order: '' stays, 'all' is folded, 'card' keeps only its cards. */
export function foldRows(rows, { open = false, closed = true, keep = 'answer' } = {}) {
  if (open) return rows.map(() => '')
  if (keep === 'all') { const at = closed ? rows.length : rows.findLastIndex((r) => r.says); return rows.map((r, i) => (r.says || i > at ? '' : 'all')) }
  const last = rows.findLastIndex((r) => r.says)
  const kept = new Set(last >= 0 ? rows[last].cards ?? [] : [])
  const out = rows.map(() => '')
  for (let i = rows.length - 1; i >= 0; i -= 1) {
    const row = rows[i]
    if (i === last || (!closed && i > last)) continue
    // The same card twice in one turn is one card: the newest stays.
    const own = (row.cards ?? []).filter((c) => !kept.has(c))
    for (const c of own) kept.add(c)
    out[i] = own.length ? 'card' : 'all'
  }
  return out
}

/** How many things Hax said before the one that shows. */
export function foldedCount(rows, { open = false, keep = 'answer' } = {}) {
  if (open || keep === 'all') return 0
  return Math.max(0, rows.filter((r) => r.says).length - 1)
}

// With every step shown (Settings, Work details) DSH draws the steps as rows of their own, not in a run.
const ROWS = (turn) => ['[data-step-process]', '[data-chat-flow-kind="assistant-step"]', '[data-chat-flow-kind="tool-call"]'].map((kind) => `[data-chat-turn="${turn}"]${kind}`).join(', ')

/** The rows of a turn on the page, outermost only: a row inside a run of steps folds with its run. */
export function turnRows(flow, turn) {
  return [...flow.querySelectorAll(ROWS(Number(turn)))].filter((el) => !el.parentElement?.closest('[data-step-process]')).map((el) => {
    const said = el.getAttribute('data-chat-flow-kind') === 'assistant-step' && !el.hasAttribute('data-step-process') && el.getAttribute('data-chat-group-part') !== 'reasoning'
    return { el, says: said && Boolean(el.textContent.trim()), cards: said ? [...el.querySelectorAll('[data-hj-fence]')].map((c) => c.getAttribute('data-hj-card') || c.getAttribute('data-hj-fence')) : [] }
  })
}

/** Marks the page to match the rule. Returns how many things are folded, for the turn's own line. */
export function applyFold(flow, turn, options) {
  const rows = turnRows(flow, turn)
  foldRows(rows, options).forEach((mark, i) => {
    const { el } = rows[i]
    if ((el.getAttribute('data-hj-tucked') ?? '') === mark) return
    if (mark) el.setAttribute('data-hj-tucked', mark); else el.removeAttribute('data-hj-tucked')
  })
  return foldedCount(rows, options)
}

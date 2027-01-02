// Plan 059 slice 3C: the composer takeover seam. One pending-interaction carrier is published for each session that
// has a live HaxJobs question (the host is actually waiting for the answer). DSH's own pending-interaction registry
// elects it and the `conversation.composer` chain renders the HaxJobs card in the composer seat, so unrelated
// messages cannot be sent while the question waits. The carrier leaves as soon as the last live question resolves,
// and a question whose wait ended (stopped turn or restarted app) never gets a carrier, so the normal composer stays.

export const QUESTION_INTERACTION_KIND = 'haxjobs-question'
/** Higher than DSH's question (1) and approval (0) domains, so a live HaxJobs question always takes its own composer. */
export const QUESTION_PRECEDENCE = 3

export function questionCarrierKey(sessionId) {
  return `${QUESTION_INTERACTION_KIND}:${sessionId}`
}

/** The carrier DSH's pending-interaction registry and composer chain see for one session. */
export function questionCarrier(sessionId) {
  return { key: questionCarrierKey(sessionId), kind: QUESTION_INTERACTION_KIND, sessionId }
}

/** The `conversation.composer` chain selector: elect only this app's own question carrier. */
export function selectQuestionInteraction(pendingInteraction) {
  return pendingInteraction?.kind === QUESTION_INTERACTION_KIND ? pendingInteraction : null
}

/** Sessions that have at least one open question whose ask tool call is still blocked in the host. */
export function liveQuestionSessions(artifacts = []) {
  const ids = new Set()
  for (const record of Array.isArray(artifacts) ? artifacts : []) {
    if (record?.kind !== 'question' || record.state !== 'open' || record.active === false || record.waiting !== true) continue
    if (typeof record.session_id === 'string' && record.session_id) ids.add(record.session_id)
  }
  return ids
}

/**
 * Reconcile the published carriers with the latest artifact read. `published` maps session id to
 * `{ carrier, dispose }`; `register(carrier, delegate)` publishes through `uiSession.registerPendingInteraction` and
 * returns its disposer. A carrier is kept while its session still has a live question, so its identity stays stable
 * across answer refreshes and the composer does not flicker.
 */
export function syncQuestionCarriers({ artifacts = [], published, register, withdraw }) {
  const wanted = liveQuestionSessions(artifacts)
  let added = 0
  let removed = 0
  for (const [sessionId, entry] of [...published.entries()]) {
    if (wanted.has(sessionId)) continue
    withdraw(entry)
    published.delete(sessionId)
    removed += 1
  }
  for (const sessionId of wanted) {
    if (published.has(sessionId)) continue
    const carrier = questionCarrier(sessionId)
    const dispose = register(carrier, async () => {})
    published.set(sessionId, { carrier, dispose })
    added += 1
  }
  return { added, removed }
}

/** Withdraw every carrier, for plugin teardown. */
export function clearQuestionCarriers(published, withdraw) {
  let removed = 0
  for (const entry of [...published.values()]) {
    withdraw(entry)
    removed += 1
  }
  published.clear()
  return removed
}

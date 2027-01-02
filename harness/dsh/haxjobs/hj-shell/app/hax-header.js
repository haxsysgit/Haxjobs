// Plan 033 S7: pure rules for the Hax conversation header. Hax chats get the calm HaxJobs header; task runs keep DSH's
// own session header so RunHeader, Stop and the trajectory view stay where they work.

/**
 * Whether a DSH conversation session is one of the person's Hax chats (the lead talk, a new session) rather than a
 * task run. DSH creates the person's chats (`session-*`) and the answer route can note a `haxjobs-*` chat as home;
 * every other `haxjobs-*` session is a task run.
 */
export function isHaxConversation(sessionId, homeId = null) {
  if (typeof sessionId !== 'string' || sessionId === '') return true
  if (!sessionId.startsWith('haxjobs-')) return true
  return typeof homeId === 'string' && homeId !== '' && homeId === sessionId
}

/**
 * The first name the hero greets, from the v3 person read. Empty until a real read arrives, so a missing person read
 * keeps the generic headline instead of greeting "You".
 */
export function heroFirstName(state) {
  if (!state || state.loaded !== true) return ''
  const first = typeof state.person?.first === 'string' ? state.person.first.trim() : ''
  if (first === '' || first === 'You') return ''
  return first
}

/** The personalised hero greeting, or '' to let DSH's generic "What's up next?" stand. */
export function heroGreeting(first) {
  const name = typeof first === 'string' ? first.trim() : ''
  return name && name !== 'You' ? `What's up next, ${name}?` : ''
}

/**
 * What the conversation header says about Hax. A live HaxJobs question waiting on the person wins over the working
 * state: the turn is waiting, not working. An open question whose wait has ended does not claim the person is needed.
 */
export function headerWorkState({ running = false, liveQuestions = 0 } = {}) {
  if (Number(liveQuestions) > 0) return 'waiting'
  return running === true ? 'working' : 'idle'
}

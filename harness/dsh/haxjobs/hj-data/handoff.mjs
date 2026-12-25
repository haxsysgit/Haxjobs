// Plan 047 (owner, 22 December): HaxJobs' own summary for the handoff between two Hax sessions. One direct model call
// through DSH's model service, on the same model the old session used; no tools, no session, nothing written into
// either conversation. The summary covers what came before the last two turns, which follow it in full.
import { randomUUID } from 'node:crypto'
import { handoffParts, CARRY_OPEN, CARRY_CLOSE } from './rollover.mjs'

export const HANDOFF_SYSTEM = [
  'You write the handoff between two sessions of one conversation between a job seeker ("the person") and Hax, their job-search adviser.',
  'The next session of Hax reads only your handoff, so keep what it needs to carry on without asking again:',
  'what the person asked for, what they decided or told Hax about themselves, what Hax did, found and promised, any open question or task in progress, and names of employers, roles and dates as they appear.',
  'Write plain short bullet points, at most 220 words. Only what the transcript says: never add facts, numbers or advice. Leave out greetings and small talk.',
].join(' ')

/** The model the old session last called (its newest request header), or null. */
export function routeOf(events = []) {
  let route = null
  for (const e of Array.isArray(events) ? events : []) {
    if (e?.type !== 'request/header') continue
    const c = e.data?.header?.config
    if (c && typeof c.provider === 'string' && typeof c.model === 'string') route = { provider: c.provider, model: c.model }
  }
  return route
}

/**
 * What the summariser reads: only what came before the turns carried in full, newest kept when long. Empty when the
 * full turns already hold the whole conversation, and then no model call is made.
 */
export function transcriptOf(events = [], { maxChars = 24000 } = {}) {
  const { summary, lines } = handoffParts(events)
  const kept = [...lines]
  while (kept.join('\n').length > maxChars && kept.length > 1) kept.shift()
  if (!kept.length) return ''
  return [summary ? `Summary of the part before this:\n${summary}` : null, kept.join('\n')].filter(Boolean).join('\n\n')
}

/** Ask the model for the handoff summary. Throws on a failed call; the caller falls back to the plain handoff. */
export async function summariseConversation({ llm, events, sessionId = null, timeoutMs = 60000 } = {}) {
  if (!llm || typeof llm.prepareCall !== 'function') throw new Error('no model service')
  const route = routeOf(events)
  if (!route) throw new Error('the old session never called a model')
  const transcript = transcriptOf(events)
  if (!transcript.trim()) return null
  const signal = AbortSignal.timeout(timeoutMs)
  const call = await llm.prepareCall({ ...route, maxTokens: 1200 }, signal, (controls, model) => {
    const effort = model?.reasoning?.efforts?.[0]?.id
    return effort === undefined ? { ...controls } : { ...controls, reasoningEffort: effort }
  })
  const messages = [Object.freeze({ id: randomUUID(), role: 'user', content: [{ type: 'text', text: transcript }], source: { kind: 'haxjobs-handoff' } })]
  const options = { ...call.config, messages, system: HANDOFF_SYSTEM, ...(sessionId ? { sessionId } : {}), purpose: 'haxjobs-handoff', signal }
  const kinds = new Map()
  let text = ''
  let finish = null
  for await (const chunk of call.stream(options)) {
    if (chunk?.type === 'block-start') kinds.set(chunk.index, chunk.blockType)
    else if (chunk?.type === 'text-delta' && (kinds.get(chunk.index) ?? 'text') === 'text') text += chunk.text
    else if (chunk?.type === 'finish') finish = chunk.reason
  }
  if (finish && (finish.kind === 'error' || finish.kind === 'aborted')) throw new Error(finish.failure?.message ?? 'the summary call failed')
  return text.trim() || null
}

/** Put the model's summary in the place of the earlier summary and the one-line-per-message part. */
export function withSummary(carry, summary) {
  const text = String(carry ?? '')
  if (!text.startsWith(CARRY_OPEN) || !summary) return carry
  const turnsAt = text.indexOf('\n\nThe last turns, in full:')
  const headEnd = [text.indexOf('\n\nSummary of the earlier conversation:'), text.indexOf('\n\nEarlier in the conversation, one line per message:')]
    .filter((i) => i >= 0 && (turnsAt < 0 || i < turnsAt)).sort((a, b) => a - b)[0]
  if (headEnd === undefined) return carry
  const tail = turnsAt >= 0 ? text.slice(turnsAt) : `\n\n${CARRY_CLOSE}`
  return `${text.slice(0, headEnd)}\n\nSummary of the earlier conversation:\n${summary}${tail}`
}

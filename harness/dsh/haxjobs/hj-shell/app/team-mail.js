// Plan 047: the words for what started a turn when it was not the person.
const HEAD = { message: (n) => `Message from ${n}`, given: (n) => `${n} handed over a job`, offered: (n) => `${n} offers a job` }
const LINES = { retry: 'Carrying on', 'tool-jobs': 'Something running in the background finished', 'subagent-settled': 'A helper finished', schedule: 'Started on schedule' }

/** A teammate's message as { card, head, about, said }, or any other start as { line, detail }. */
export function triggerView(data) {
  const source = data?.source && typeof data.source === 'object' ? data.source : {}
  if (source.kind === 'haxjobs-team' && source.said) {
    const from = String(source.from || 'the team')
    return { card: true, head: (HEAD[source.what] ?? HEAD.message)(from), about: source.about ? String(source.about) : '', said: String(source.said), from, what: source.what ?? 'message' }
  }
  // Plan 059: the card or the message already shows these choices, plan steps and side questions; no repeated line.
  if (source.kind === 'haxjobs-press' || source.kind === 'haxjobs-side' || source.kind === 'haxjobs-step') return null
  const detail = (Array.isArray(data?.content) ? data.content : []).filter((b) => b?.type === 'text').map((b) => b.text).join('\n').trim()
  return { card: false, line: LINES[source.kind] ?? 'Hax started this by itself', detail }
}

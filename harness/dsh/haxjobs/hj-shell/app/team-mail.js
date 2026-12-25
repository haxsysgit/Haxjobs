// Plan 047: the words for what started a turn when it was not the person.
const HEAD = { message: (n) => `Message from ${n}`, given: (n) => `${n} handed over a job`, offered: (n) => `${n} offers a job` }
const LINES = { retry: 'Carrying on', 'tool-jobs': 'Something running in the background finished', 'subagent-settled': 'A helper finished', schedule: 'Started on schedule' }

/** A teammate's message as { card, head, about, said }, or any other start as { line, detail }. */
export function triggerView(data) {
  const source = data?.source && typeof data.source === 'object' ? data.source : {}
  if (source.kind === 'haxjobs-team' && source.said) {
    return { card: true, head: (HEAD[source.what] ?? HEAD.message)(String(source.from || 'the team')), about: source.about ? String(source.about) : '', said: String(source.said) }
  }
  // Plan 048: a button on a card was pressed. The card already shows what was chosen; the note under it is Hax's.
  if (source.kind === 'haxjobs-press') return { card: false, line: 'Hax saw what you chose', detail: '' }
  if (source.kind === 'haxjobs-side') return { card: false, line: `You asked Hax about: ${String(source.about ?? 'a page')}`, detail: '' }
  if (source.kind === 'haxjobs-step') return { card: false, line: `Started from your plan: ${String(source.said ?? '')}`, detail: '' }
  const detail = (Array.isArray(data?.content) ? data.content : []).filter((b) => b?.type === 'text').map((b) => b.text).join('\n').trim()
  return { card: false, line: LINES[source.kind] ?? 'Hax started this by itself', detail }
}

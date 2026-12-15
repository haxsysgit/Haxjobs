// Plan 032 S3: the morning event definition and its pure shaping. The event is HaxJobs' one session event type:
// `haxjobs/morning`, log-only, carrying only the morning's id. Everything shown comes from GET /haxjobs/read?q=morning,
// never from the event or local memory.

export const MORNING_KIND = 'haxjobs-morning'
export const MORNING_EVENT = 'haxjobs/morning'
export const MORNING_OPEN_EVENT = 'haxjobs:open-foryou'

const asList = (value) => (Array.isArray(value) ? value : [])
const asText = (value) => (typeof value === 'string' ? value.trim() : '')
const asCount = (value) => (typeof value === 'number' && Number.isFinite(value) ? value : 0)
const maybeCount = (value) => (typeof value === 'number' && Number.isFinite(value) ? value : null)

/** Shape one `morning` read for drawing: safe defaults, came in, work done, open/settled needs and standing. */
export function shapeMorning(read) {
  const source = read && typeof read === 'object' && !Array.isArray(read) ? read : {}
  const cameRaw = source.came_in && typeof source.came_in === 'object' && !Array.isArray(source.came_in) ? source.came_in : {}
  const replies = asList(cameRaw.replies)
    .filter((r) => r && typeof r === 'object')
    .map((r) => ({
      app_id: typeof r.app_id === 'string' ? r.app_id : null,
      company: asText(r.company),
      kind: asText(r.kind),
      kind_label: asText(r.kind_label),
      text: asText(r.text),
    }))
    .filter((r) => r.text || r.company || r.kind_label)
  const came_in = {
    found: asCount(cameRaw.found),
    worth_it: asCount(cameRaw.worth_it),
    put_aside: asCount(cameRaw.put_aside),
    replies,
    has: [cameRaw.found, cameRaw.worth_it, cameRaw.put_aside].some((v) => typeof v === 'number' && Number.isFinite(v)) || replies.length > 0,
  }
  const items = asList(source.did)
    .filter((d) => d && typeof d === 'object' && asText(d.text))
    .map((d) => ({
      text: asText(d.text),
      go: d.go && typeof d.go === 'object' && !Array.isArray(d.go) ? d.go : null,
    }))
  const did = {
    items,
    long: items.length > 3 || items.reduce((n, d) => n + d.text.length, 0) > 280,
    foldLabel: 'What I did',
  }
  const needs = asList(source.needs)
    .filter((n) => n && typeof n === 'object' && typeof n.id === 'string' && n.id)
    .map((n) => ({
      id: n.id,
      title: asText(n.title) || n.id,
      state: asText(n.state),
      settled: n.state === 'settled',
      settled_by: asText(n.settled_by),
      settled_when: asText(n.settled_when),
    }))
  const standingRaw = source.standing && typeof source.standing === 'object' && !Array.isArray(source.standing) ? source.standing : {}
  const standing = {
    waiting: maybeCount(standingRaw.waiting),
    replied: maybeCount(standingRaw.replied),
    to_send: maybeCount(standingRaw.to_send),
    has: [standingRaw.waiting, standingRaw.replied, standingRaw.to_send].some((v) => typeof v === 'number' && Number.isFinite(v)),
  }
  return {
    id: asText(source.id),
    at: asText(source.at),
    when: asText(source.when),
    text: asText(source.text),
    urgent_at_build: maybeCount(source.urgent_at_build),
    came_in,
    did,
    needs,
    needsOpen: needs.filter((n) => !n.settled),
    needsSettled: needs.filter((n) => n.settled),
    standing,
    summary: asText(source.summary),
  }
}

/** The event definition registered with ctx.uiConversation.events: `haxjobs/morning` becomes one chat row. */
export function makeMorningDefinition() {
  return {
    kind: MORNING_KIND,
    target: 'chat',
    match(event) {
      if (!event || event.type !== MORNING_EVENT) return null
      const id = event.data?.id
      if (typeof id !== 'string' || !id.trim()) return null
      return { id, role: 'start' }
    },
    start(_context, match) {
      const id = match?.event?.data?.id
      return { id: typeof id === 'string' ? id : '' }
    },
    update(context) {
      return context.state
    },
    buildViewNode(context) {
      const id = context?.state?.id
      if (typeof id !== 'string' || !id) return null
      const first = context.start ?? context.matches?.[0] ?? null
      const location = first?.location ?? { kind: 'unresolved' }
      return {
        key: context.key,
        kind: MORNING_KIND,
        id: context.id,
        target: 'chat',
        anchorSeq: first?.event?.seq ?? 0,
        location,
        visibility: 'visible',
        data: { id },
      }
    },
  }
}

export const morningDefinition = makeMorningDefinition()

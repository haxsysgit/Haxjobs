// One hiring is one job, however many applications it took. An employer can move a hiring to a new posting, a new
// recruitment system or a resubmit link: the newer application carries a `role/linked` line with relation `continues`
// that names the earlier one (timeline.mjs). The timeline keeps each record's own lines; this module is the one place
// that reads a chain of `continues` links as one job for the screens and the current-state reads.
//
// Takes effective events (timeline.mjs effective()): corrections are already applied and lines are in arrival order.

const idOf = (value) => (typeof value === 'string' && value ? value : null)

/**
 * The chains of applications that are one hiring.
 *   headOf: every app id -> the newest app id in its chain (itself when it is not carried on)
 *   membersOf: newest app id -> every app id in the chain, oldest first
 *   carried: the app ids that are carried on by a newer one
 */
export function jobFamilies(events) {
  const next = new Map()
  const ids = new Set()
  for (const e of Array.isArray(events) ? events : []) {
    const id = idOf(e?.app_id)
    if (id) ids.add(id)
    if (e?.event !== 'role/linked' || e?.relation !== 'continues') continue
    const from = idOf(e.links_to)
    const to = idOf(e.app_id)
    if (from && to && from !== to) next.set(from, to)
  }
  const resolve = (id) => {
    let cur = id
    const seen = new Set()
    while (next.has(cur) && !seen.has(cur)) { seen.add(cur); cur = next.get(cur) }
    return cur
  }
  const headOf = new Map()
  const membersOf = new Map()
  for (const id of ids) {
    const head = resolve(id)
    headOf.set(id, head)
    const members = membersOf.get(head) ?? []
    members.push(id)
    membersOf.set(head, members)
  }
  for (const members of membersOf.values()) members.sort()
  const carried = new Set()
  for (const [id, head] of headOf) if (id !== head) carried.add(id)
  return { headOf, membersOf, carried }
}

/**
 * The same effective events with every carried application's lines moved onto its newer application. Each moved line
 * keeps the id it came from as `carried_from`, so a view can say it came from an earlier application and still open
 * the one job. The newest application's own lines are left exactly as they were.
 */
export function joinFamilies(events, families = jobFamilies(events)) {
  return (Array.isArray(events) ? events : []).map((e) => {
    const head = families.headOf.get(e?.app_id)
    return head && head !== e.app_id ? { ...e, carried_from: e.app_id, app_id: head } : e
  })
}

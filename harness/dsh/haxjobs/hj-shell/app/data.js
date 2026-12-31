// Plan 029: the roles read, filled by fill() for run labels in the conversation.
export let roles = []

const roleList = (index) => Object.values(index?.roles ?? {})
  .filter((r) => r && r.company)
  .sort((a, b) => String(b.first_seen_at ?? '').localeCompare(String(a.first_seen_at ?? '')))
  .map((r) => ({ ...r }))

/** Fill the roles binding from the roles read. Missing reads leave it empty, never invented. */
export function fill(reads = {}) {
  roles = roleList(reads.roles ?? null)
}

// hj model usable: the claims outgoing text may use, read from the generated model file.
// The file is named by hax.person.json (paths.applicant_model, Plan 007 slice 3).
// Same filter as `node model/build.mjs --usable` (a test keeps the two equal).
import { readFileSync } from 'node:fs'
import { paths } from './root.mjs'

export function usable(root) {
  const m = JSON.parse(readFileSync(paths(root).model, 'utf8'))
  const claims = m.claims
    .filter((c) => ['user_reported', 'document_reported', 'derived'].includes(c.status) && !String(c.usage).startsWith('history_only'))
    .map(({ id, entity_id, field, value, usage, usage_note }) => ({ id, entity_id, field, value, usage, ...(usage_note ? { usage_note } : {}) }))
  return { revision: m.revision, claims }
}

/** One line per claim: id, entity.field, value, and the usage (with its note) when it is not plain "usable". */
export const asText = ({ revision, claims }) =>
  [`model revision ${revision}: ${claims.length} usable claims`,
    ...claims.map((c) => `${c.id}  ${c.entity_id}.${c.field}  ${typeof c.value === 'string' ? c.value : JSON.stringify(c.value)}${c.usage && c.usage !== 'usable' ? `  [${c.usage}${c.usage_note ? `: ${c.usage_note}` : ''}]` : ''}`)].join('\n')

// Plan 059 slice 3C: an approval link brings the real approval card into view in Hax. Needs you keeps one link to that
// same card; there is no inline approval dock any more.
import { openArtifact, refreshArtifacts } from '../artifact-store.js'
import { goPlace } from './store.js'

/** The artifact id a real host approval request opens. */
export const approvalArtifactId = (id) => (id ? `approval:${String(id)}` : null)

/** Bring the approval card into view in Hax and go to Hax. The host stays the only decision maker. */
export function focusApproval(id) {
  const value = approvalArtifactId(id)
  if (value) {
    openArtifact(value)
    refreshArtifacts().catch(() => {})
  }
  try { goPlace('hj-hax') } catch { /* navigation not ready */ }
}

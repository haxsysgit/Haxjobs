// Plan 059 slice 3C: an approval link opens the real approval artifact sheet in Hax. Needs you keeps one link to that
// same sheet; there is no inline approval dock any more.
import { openArtifact, refreshArtifacts } from '../artifact-store.js'
import { goPlace } from './store.js'

/** The artifact id a real host approval request opens. */
export const approvalArtifactId = (id) => (id ? `approval:${String(id)}` : null)

/** Open the approval artifact sheet and go to Hax. The host stays the only decision maker. */
export function focusApproval(id) {
  const value = approvalArtifactId(id)
  if (value) {
    openArtifact(value)
    refreshArtifacts().catch(() => {})
  }
  try { goPlace('hj-hax') } catch { /* navigation not ready */ }
}

// Plan 042 S5: the person's answer to an offer. Accepting an offer stops its needs from asking again; declining keeps
// the role closed. Stored apart from the timeline so no existing outcome values change; no secrets or message text.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { paths } from './root.mjs'
import { withLock } from './lock.mjs'
import { acceptedOfferIds as everyAccepted } from './needs-state.mjs'
import { effective, jobFamilies, readTimeline } from './timeline.mjs'

export const OFFERS_SCHEMA = 'hax.offers/1'
export const OFFERS_FILE = 'campaign/actions/offers.json'
export const OFFER_ANSWERS = Object.freeze(['accepted', 'declined'])
const isPlain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const fileOf = (root) => join(paths(root).root, ...OFFERS_FILE.split('/'))
const clean = (v) => (typeof v === 'string' ? v.trim() : '')
const noMs = (d) => new Date(d).toISOString().replace(/\.\d{3}Z$/, 'Z')

function readDoc(root) {
  const file = fileOf(root)
  try {
    const doc = JSON.parse(readFileSync(file, 'utf8'))
    return doc?.schema === OFFERS_SCHEMA && isPlain(doc.answers) ? doc : { schema: OFFERS_SCHEMA, answers: {} }
  } catch { return { schema: OFFERS_SCHEMA, answers: {} } }
}

/** Record the owner's answer for one role's offer. Accepting or declining is final until changed again by the owner. */
export function recordOfferAnswer(root, { app_id, answer, by = 'owner', now = new Date() } = {}) {
  const appId = clean(app_id)
  if (!appId || appId.length > 120 || /[\u0000-\u001f\u007f]/.test(appId)) throw new Error('offer answer needs a role app id')
  if (!OFFER_ANSWERS.includes(answer)) throw new Error('offer answer must be accepted or declined')
  if (by !== 'owner') throw new Error('only the owner can answer an offer')
  // One hiring is one job: the answer is kept on the newest application in the chain, so every view shows it.
  let canonical = appId
  try {
    const { events } = readTimeline(paths(root).timeline)
    canonical = jobFamilies(effective(events)).headOf.get(appId) ?? appId
  } catch { /* no timeline yet: keep the app id the caller gave */ }
  const at = noMs(now)
  const file = fileOf(root)
  mkdirSync(dirname(file), { recursive: true })
  return withLock(file, () => {
    const doc = readDoc(root)
    doc.answers[canonical] = { answer, by: 'owner', at }
    const tmp = `${file}.${process.pid}.tmp`
    writeFileSync(tmp, JSON.stringify(doc, null, 2) + '\n', { mode: 0o600 })
    renameSync(tmp, file)
    return { app_id: canonical, answer, by: 'owner', at, file: OFFERS_FILE }
  })
}

/** All offer answers, or one role's answer. */
export function readOfferAnswers(root, appId = null) {
  const doc = readDoc(root)
  if (appId) return doc.answers[clean(appId)] ?? null
  return doc.answers
}

/** Role ids whose offer the person accepted: their needs stop asking. One answer for the app and the engine, whether the
 *  yes was pressed here or recorded on the timeline (25 December 2026: the page still asked about an offer taken weeks before). */
export const acceptedOfferIds = (root) => [...everyAccepted(root)]

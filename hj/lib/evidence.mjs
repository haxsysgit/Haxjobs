// Plan 045 P1-6: bind assessment, draft and pack records to the applicant model revision and to the cited values and
// statuses they rest on. A model edit changes the revision or a cited value/status, so the stored evidence hash no
// longer matches and the chain is refused until it is rebuilt.
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { paths, modelRevision } from './root.mjs'
import { resolve } from '../model/lib/objects.mjs'

const sha = (text) => createHash('sha256').update(text).digest('hex')
const FILES = ['cv.md', 'answers.md', 'cover.md', 'outreach.md']

/** Citation markers in outgoing text: <!-- claims: path value path2 -->. */
export function claimsOf(text) {
  return [...String(text).matchAll(/<!--\s*claims:\s*([^>]*?)-->/g)].flatMap((m) => m[1].split(/\s+/).filter(Boolean))
}

/** The current cited paths, values and statuses for text (or files) against the built model, sorted and hashed. */
export function evidenceBinding(root, { texts = null, appId = null } = {}) {
  const model = JSON.parse(readFileSync(paths(root).model, 'utf8'))
  const rev = modelRevision(root)
  const sources = texts !== null
    ? texts
    : (appId ? FILES.map((f) => join(paths(root).applications, appId, f)).filter((f) => existsSync(f)).map((f) => readFileSync(f, 'utf8')) : [])
  const cited = new Map()
  for (const text of sources) {
    for (const c of claimsOf(text)) {
      if (cited.has(c)) continue
      try {
        const r = resolve(model, c)
        cited.set(c, r?.ok ? { path: c, value: r.value ?? r.display ?? null, status: r.meta?.status ?? 'unknown' } : { path: c, missing: true })
      } catch { cited.set(c, { path: c, missing: true }) }
    }
  }
  const list = [...cited.values()].sort((a, b) => a.path.localeCompare(b.path))
  const evidence_sha = sha(JSON.stringify({ model_revision: rev, cited: list }))
  return { model_revision: rev, evidence_sha, cited: list }
}

/** A model-only fingerprint for records that do not cite outgoing claims (assessment steps). */
export function modelFingerprint(root) {
  const rev = modelRevision(root)
  const modelSha = sha(readFileSync(paths(root).model, 'utf8'))
  return { model_revision: rev, evidence_sha: sha(JSON.stringify({ model_revision: rev, model_sha: modelSha })) }
}

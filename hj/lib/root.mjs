// Finds the campaign folder: HJ_ROOT, or the nearest folder upwards from the current
// directory that holds Sam_Applicant_Model.json.
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

export function findRoot(start = process.cwd()) {
  if (process.env.HJ_ROOT) return resolve(process.env.HJ_ROOT)
  let dir = resolve(start)
  for (;;) {
    if (existsSync(join(dir, 'Sam_Applicant_Model.json'))) return dir
    const up = dirname(dir)
    if (up === dir) throw new Error('hj: no campaign folder found (no Sam_Applicant_Model.json here or above); set HJ_ROOT')
    dir = up
  }
}

export const paths = (root) => ({
  root,
  model: join(root, 'Sam_Applicant_Model.json'),
  ledger: join(root, 'campaign', 'ledger.jsonl'),
})

export function modelRevision(root) {
  const rev = JSON.parse(readFileSync(paths(root).model, 'utf8')).revision
  if (!Number.isInteger(rev)) throw new Error('hj: the applicant model has no whole-number revision')
  return rev
}

// Lever's adapter (Plan 024): the shared contract. No account, one form page; the CV upload can make Lever re-parse and
// overwrite typed fields, so the read-back is the proof, not the fill call.
export { boxes, isSubmitLike, labelOf, parseSnapshot, planFill, readBack } from './adapter.mjs'
import { readForm as read } from './adapter.mjs'

export const platform = 'lever'
export const skill = 'site-lever-apply'
export const readForm = (tree) => read(tree)
export const pageOf = (tree) => read(tree).page

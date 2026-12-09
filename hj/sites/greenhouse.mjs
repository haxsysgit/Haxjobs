// Greenhouse's adapter (Plan 024): the shared contract. No account and no separate review page; the form sits under the
// posting, and the filled form with "Submit application" is the review state.
export { boxes, isSubmitLike, labelOf, parseSnapshot, planFill, readBack } from './adapter.mjs'
import { readForm as read } from './adapter.mjs'

export const platform = 'greenhouse'
export const skill = 'site-greenhouse-apply'
export const readForm = (tree) => read(tree)
export const pageOf = (tree) => read(tree).page

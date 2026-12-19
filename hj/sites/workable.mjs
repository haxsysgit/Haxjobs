// Workable's adapter (Plan 024): the shared contract. One form per role, no candidate account, and the success page is
// the same URL with ?success and "Your application has been submitted successfully".
export { boxes, isSubmitLike, labelOf, parseSnapshot, planFill, readBack } from './adapter.mjs'
import { readForm as read } from './adapter.mjs'

export const platform = 'workable'
export const skill = 'site-workable-apply'
export const readForm = (tree) => read(tree)
export const pageOf = (tree) => read(tree).page

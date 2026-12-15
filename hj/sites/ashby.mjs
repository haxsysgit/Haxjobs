// Ashby's adapter (Plan 024): the shared contract, bound to the platform. Ashby's review page says "Review" and its
// success page thanks the applicant, which the shared page classifier already reads; nothing else here is specific yet.
export { boxes, isSubmitLike, labelOf, parseSnapshot } from './adapter.mjs'
import { readForm as read, planFill as plan, readBack as back } from './adapter.mjs'

export const platform = 'ashby'
export const skill = 'site-ashby-apply'

export const readForm = (tree) => read(tree)
export const planFill = (fields, answers) => plan(fields, answers)
export const readBack = (tree, steps) => back(tree, steps)
export const pageOf = (tree) => read(tree).page

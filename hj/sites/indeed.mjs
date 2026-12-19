// Indeed's adapter (Plan 024). Human mode: the site's pace, no upload, and Submit are the person's. Indeed Apply is a
// stepper, so a Next control is passed through; the CV field is never planned, it names the person's upload.
import { boxes, isSubmitLike, labelOf, parseSnapshot, planFill as plan, readBack, readForm as read } from './adapter.mjs'

export { boxes, isSubmitLike, labelOf, parseSnapshot, readBack }
export const platform = 'indeed'
export const skill = 'site-indeed-apply'
export const human = true

const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim()
const walk = (node, out = []) => {
  if (!node || typeof node !== 'object') return out
  out.push(node)
  for (const child of node.children ?? []) walk(child, out)
  return out
}

export function readForm(tree) {
  const nodes = walk(tree?.root ?? tree)
  const google = nodes.find((n) => (n.role === 'button' || n.role === 'link') && /google/i.test(clean(n.name)))
  const password = nodes.find((n) => n.role === 'textbox' && n.props?.password === true)
  if (google || password) return { page: 'register', fields: [], google: google?.ref ?? null, password: password?.ref ?? null }
  const shared = read(tree)
  // A review page can show its items as textboxes in a recorded tree; the page's own name says it is the review.
  const rootName = clean((tree?.root ?? tree)?.name)
  if (shared.page === 'form' && /^(review|check your (answers|application))/i.test(rootName)) return { page: 'review', fields: [] }
  const next = nodes.find((n) => (n.role === 'button' || n.role === 'link') && /^(next|continue|save and continue)$/i.test(clean(n.name)))
  return { ...shared, ...(next ? { next: next.ref } : {}) }
}

/** The CV is the person's upload on a human site; it is not planned, asked for or filled. */
export const planFill = (fields, answers) => plan(fields.filter((f) => f.kind !== 'file'), answers)
export const pageOf = (tree) => readForm(tree).page

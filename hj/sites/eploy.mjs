// Eploy's adapter (Plan 024). The shared contract, plus what makes Eploy different: a registration or sign-in page
// before the form, and multi-page forms with a Next control. Registration with Google is a click the person rules
// allow (rule 18); a password-only page is the person's sign-in, so the adapter says so instead of typing a password.
import { boxes, isSubmitLike, labelOf, parseSnapshot, planFill, readBack, readForm as read } from './adapter.mjs'

export { boxes, isSubmitLike, labelOf, parseSnapshot, planFill, readBack }
export const platform = 'eploy'
export const skill = 'site-eploy-apply'

const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim()
const walk = (node, out = []) => {
  if (!node || typeof node !== 'object') return out
  out.push(node)
  for (const child of node.children ?? []) walk(child, out)
  return out
}

/** The form, or the registration page, or a form with its Next control. */
export function readForm(tree) {
  const root = tree?.root ?? tree
  const nodes = walk(root)
  const google = nodes.find((n) => (n.role === 'button' || n.role === 'link') && /google/i.test(clean(n.name)))
  const password = nodes.find((n) => n.role === 'textbox' && n.props?.password === true)
  if (google || password) return { page: 'register', fields: [], google: google?.ref ?? null, password: password?.ref ?? null }
  const shared = read(tree)
  const next = nodes.find((n) => (n.role === 'button' || n.role === 'link') && /^(next|continue|save and continue|continue application|next page)$/i.test(clean(n.name)))
  // The last page has no fields and its own Submit button. The progress links on every page also say "Submit your
  // Application", so only a button counts.
  if (!shared.fields.length && !next && nodes.some((n) => n.role === 'button' && /^submit$/i.test(clean(n.name)))) return { ...shared, page: 'review' }
  return { ...shared, ...(next ? { next: next.ref } : {}) }
}

export const pageOf = (tree) => readForm(tree).page

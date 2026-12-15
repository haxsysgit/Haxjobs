// Workday's adapter (Plan 024): the shared contract, plus Workday's sign-in page (Sign in with Google where offered;
// a password-only page is the person's) and its page-by-page Next controls up to the Review page.
import { boxes, isSubmitLike, labelOf, parseSnapshot, planFill, readBack, readForm as read } from './adapter.mjs'

export { boxes, isSubmitLike, labelOf, parseSnapshot, planFill, readBack }
export const platform = 'workday'
export const skill = 'site-workday-apply'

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
  const next = nodes.find((n) => (n.role === 'button' || n.role === 'link') && /^(next|continue|save and continue|next page)$/i.test(clean(n.name)))
  return { ...shared, ...(next ? { next: next.ref } : {}) }
}

export const pageOf = (tree) => readForm(tree).page

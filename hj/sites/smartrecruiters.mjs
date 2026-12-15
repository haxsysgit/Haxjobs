// SmartRecruiters' adapter (Plan 024): the shared contract plus its Next control (the one-click form's profile page leads
// to the screening page). No candidate account for Easy apply; the shadow-root form is read through the accessibility
// tree the HaxJobs browser gives.
import { boxes, isSubmitLike, labelOf, parseSnapshot, planFill, readBack, readForm as read } from './adapter.mjs'

export { boxes, isSubmitLike, labelOf, parseSnapshot, planFill, readBack }
export const platform = 'smartrecruiters'
export const skill = 'site-smartrecruiters-apply'

const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim()
const walk = (node, out = []) => {
  if (!node || typeof node !== 'object') return out
  out.push(node)
  for (const child of node.children ?? []) walk(child, out)
  return out
}

export function readForm(tree) {
  const shared = read(tree)
  if (shared.page !== 'form') return shared
  const next = walk(tree?.root ?? tree).find((n) => (n.role === 'button' || n.role === 'link') && /^(next|continue|next page)$/i.test(clean(n.name)))
  return next ? { ...shared, next: next.ref } : shared
}

export const pageOf = (tree) => read(tree).page

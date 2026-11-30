// Plan 013.5 H: a public piece (a post, a comment, an About, any public text) reaches the owner only after a
// fresh-context reviewer has read it as its reader (person rules 21, owner 2026-11-23: "it's annoying that you cant
// think in terms of what is good for me"). The review lives beside the draft as <draft>.review.json and names the
// exact text it read, so an edit after the review needs a new one. lint.mjs refuses a public piece without a passing
// review of its current text; `hj review record` writes the file and `hj review check` reads it.
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'

export const REVIEW_SCHEMA = 'hax.review/1'
/** The first-line mark of a public piece: `<!-- public: linkedin post -->`. */
export const PUBLIC_MARK = /<!--\s*public:\s*([^>]*?)\s*-->/
/** Drafts in a surface's posts folder are public pieces whether or not they carry the mark. */
export const POSTS_DIR = /(?:^|[\\/])campaign[\\/]surfaces[\\/][^\\/]+[\\/]posts[\\/]/

export const isPublicPiece = (path, text) => PUBLIC_MARK.test(String(text)) || POSTS_DIR.test(String(path))
export const reviewPathOf = (draft) => `${String(draft).replace(/\.md$/i, '')}.review.json`
export const draftHash = (text) => createHash('sha256').update(String(text).replace(/\r\n?/g, '\n')).digest('hex')

const filled = (v) => typeof v === 'string' && v.trim().length > 0
const listOf = (v) => (Array.isArray(v) ? v.filter(filled) : [])

/** What is wrong with a review object for this draft text; an empty list means it passes. */
export function reviewObjectProblems(review, text) {
  const out = []
  if (!review || review.schema !== REVIEW_SCHEMA) return [`the review file is not a ${REVIEW_SCHEMA} review`]
  if (review.draft_sha256 !== draftHash(text)) out.push('the draft changed after its review; have it read again and record a new review')
  if (review.verdict !== 'pass') out.push(`the review's verdict is "${review.verdict}"; revise the draft, have it read again, and record a pass`)
  if (review.fresh_context !== true) out.push('the reviewer must read it with a fresh context (a new session or subagent that did not write it)')
  if (!filled(review.reviewer)) out.push('the review names no reviewer')
  if (!filled(review.reader)) out.push('the review names no reader (who the piece is for)')
  if (!filled(review.does_for_him)) out.push('the review does not say what the piece does for the owner')
  if (!listOf(review.read_before).length) out.push('the review lists nothing the owner has already published on that surface (read it all first)')
  if (!listOf(review.research).length) out.push('the review lists no research on how such pieces land')
  return out
}

/** The review problems of one file: none when it is not a public piece. */
export function reviewProblems(path, text) {
  if (!isPublicPiece(path, text)) return []
  const out = []
  if (!PUBLIC_MARK.test(String(text))) out.push('a public piece starts with a mark such as <!-- public: linkedin post -->')
  const file = reviewPathOf(path)
  if (!existsSync(file)) return [...out, `no review: a fresh-context reviewer reads it as its reader first (person rules 21), then hj review record ${path}`]
  let review
  try { review = JSON.parse(readFileSync(file, 'utf8')) } catch (err) { return [...out, `the review file ${file} cannot be read: ${err.message}`] }
  return [...out, ...reviewObjectProblems(review, text)]
}

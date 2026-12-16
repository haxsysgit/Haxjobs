// Plan 033 Needs you: the board replaced the old For you sheet. This file stays as the small import point for
// v3/Hax.jsx and the Hax header while they move to NeedsYou.jsx: it re-exports the answer helpers, and ForYouSheet
// draws the Needs you board under its old name.
import React from 'react'
import { NeedsYouSheet } from './NeedsYou.jsx'

export { answerForYouNeed, replyForYouNeed, NeedsYouSheet } from './NeedsYou.jsx'

/** The old name of the board, kept for callers not yet moved to NeedsYouSheet. */
export function ForYouSheet(props) {
  return <NeedsYouSheet {...props} />
}

export default NeedsYouSheet

// UI-1, 16 December 2026: Needs you is the temporary sidebar in NeedsYou.jsx and Notifications is the bell feed in
// Notifications.jsx. This file stays as the small import point for legacy callers: Hax's ask cards use
// answerForYouNeed, and ForYouSheet draws the Needs you sidebar under its old name.
import React from 'react'
import { NeedsSidebar } from './NeedsYou.jsx'

export { answerForYouNeed, replyForYouNeed, NeedsSidebar } from './NeedsYou.jsx'

/** The old name of the Needs you surface, kept for callers not yet moved to NeedsSidebar. */
export function ForYouSheet(props) {
  return <NeedsSidebar {...props} />
}

export default NeedsSidebar

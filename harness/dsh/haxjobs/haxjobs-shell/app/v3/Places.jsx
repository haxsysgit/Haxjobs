// Plan 033: Track team (S3) and Under the desk (S3) are built in their slice. Until then they say what they will show
// and draw nothing invented; Plan 033 S3 replaces these files with the roster, runs, messages and the session view.
import React from 'react'
import { V3Frame } from './Frame.jsx'

export function TeamPage() {
  return (
    <V3Frame title="Track team" sub="Hax and one track agent for every track" place="team">
      <p className="empty-line">Track team arrives with Plan 033 slice S3: Hax as your lead and one track agent for each active track, with its live state.</p>
    </V3Frame>
  )
}

export function DeskPage() {
  return (
    <V3Frame title="Under the desk" sub="The work behind the team" place="desk">
      <p className="empty-line">Under the desk arrives with Plan 033 slice S3: Hax and every run by day, then one session with its words, raw trail and Stop.</p>
    </V3Frame>
  )
}

export default TeamPage

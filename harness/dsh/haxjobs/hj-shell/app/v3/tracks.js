// Plan 033 S5: the tracks read shaped for Track team, Under the desk and You. Model tracks are active or removed;
// proposals are waiting or declined. A roster gets active tracks and the proposals waiting for a yes.
export function tracksFrom(read) {
  const tracks = Array.isArray(read?.tracks) ? read.tracks : []
  const proposals = Array.isArray(read?.proposals) ? read.proposals : []
  const active = tracks.filter((t) => t && t.state !== 'removed')
  const removed = tracks.filter((t) => t && t.state === 'removed')
  const proposed = proposals.filter((p) => p && p.state === 'proposed')
  const declined = proposals.filter((p) => p && p.state === 'declined')
  const forRoster = [
    ...active.map((t) => ({ ...t, proposed: false, removed: false })),
    ...proposed.map((p) => ({ ...p, proposed: true, state: 'proposed' })),
  ]
  return { tracks, proposals, active, removed, proposed, declined, forRoster }
}

// Plan 033 S5: tracks. A proposal waits and changes nothing; agreeing adds the track to the model through modelAdd;
// Not now keeps a declined proposal; Remove keeps the track as removed; Bring it back reopens or restores it.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { writePerson } from './helpers.mjs'
import { readTracks, readTrackProposals, readModelTrack, TRACKS_FILE } from '../lib/tracks.mjs'
import { planOp, runOp, listOps } from '../lib/ops.mjs'

const NOW = new Date('2026-12-15T11:00:00Z')
const W = { by: 'owner', model: 'haxjobs-app', now: NOW }
const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })

function rootWithModel() {
  const root = mkdtempSync(join(tmpdir(), 'hj-tracks-'))
  made.push(root)
  writePerson(root)
  mkdirSync(join(root, 'model'), { recursive: true })
  writeFileSync(join(root, 'model', 'model.json'), JSON.stringify({ model_id: 'test-applicant-model', person: 'Test Person', revision: 18, as_of: '2026-12-15', schema: 'hax.model.sources/3' }, null, 2))
  writeFileSync(join(root, 'model', 'CHANGES.jsonl'), '')
  return root
}
const tracksRead = (root) => readTracks(root, { now: NOW })
const row = (read, id) => read.tracks.find((t) => t.id === id)
const prop = (read, id) => read.proposals.find((p) => p.id === id)

test('033 S5: the five track ops are declared and a proposal changes nothing in the model', () => {
  const ops = Object.fromEntries(listOps().map((o) => [o.name, o]))
  for (const [name, undo] of [['track_propose', undefined], ['track_agree', 'track_remove'], ['track_decline', 'track_reopen'], ['track_remove', 'track_reopen'], ['track_reopen', undefined]]) {
    assert.ok(ops[name], name)
    assert.equal(ops[name].kind, 'instant', name)
    if (undo !== undefined) assert.equal(ops[name].undo, undo, name)
  }
  const root = rootWithModel()
  const plan = planOp(root, 'track_propose', { id: 'ai-operations', name: 'AI operations', aim: 'Next', branches: ['AI operations', 'Agent operations'], why: 'Hax proposed it from the model.' }, { now: NOW })
  assert.equal(plan.id, 'ai-operations')
  assert.match(plan.says, /Propose the AI operations track/)
  const out = runOp(root, 'track_propose', { id: 'ai-operations', name: 'AI operations', aim: 'Next', branches: ['AI operations', 'Agent operations'], why: 'Hax proposed it from the model.' }, W)
  assert.equal(out.wrote, true)
  assert.equal(out.file, TRACKS_FILE)
  assert.equal(existsSync(join(root, 'model', 'track', 'ai-operations.json')), false, 'a proposal is not in the model yet')
  const read = tracksRead(root)
  assert.equal(read.tracks.length, 0)
  assert.deepEqual(read.proposals.map((p) => [p.id, p.name, p.aim, p.state, p.branches]), [['ai-operations', 'AI operations', 'Next', 'proposed', ['AI operations', 'Agent operations']]])
  // A second proposal of the same id is refused; so is a bad id or aim.
  assert.throws(() => runOp(root, 'track_propose', { id: 'ai-operations', name: 'AI operations' }, W), /already proposed/)
  assert.throws(() => runOp(root, 'track_propose', { id: 'Bad Id', name: 'X' }, W), /not a track id/)
  assert.throws(() => runOp(root, 'track_propose', { id: 'x', name: 'X', aim: 'Sideways' }, W), /aim must be one of/)
})

test('033 S5: agree adds the track to the model through modelAdd, records hax-track-<id>, and decline keeps it for reopen', () => {
  const root = rootWithModel()
  runOp(root, 'track_propose', { id: 'ai-operations', name: 'AI operations', aim: 'Next', branches: ['AI operations', 'Agent operations'], why: 'Proposed.' }, W)
  runOp(root, 'track_propose', { id: 'data-analyst', name: 'Data and analysis', aim: 'Goal', branches: ['Data analyst'] }, W)
  const agreed = runOp(root, 'track_agree', { id: 'ai-operations' }, W)
  assert.equal(agreed.undo, 'track_remove')
  assert.equal(agreed.track.id, 'ai-operations')
  assert.equal(agreed.track.state, 'active')
  assert.equal(agreed.track.agent, 'hax-track-ai-operations')
  assert.equal(agreed.agentPreset, 'hax-track-ai-operations')
  assert.equal(agreed.track.agreed_on, '2026-12-15')
  assert.match(agreed.said, /Added the AI operations track/)
  const track = readModelTrack(root, 'ai-operations')
  assert.equal(track.values.state, 'active')
  assert.deepEqual(track.values.branches, ['AI operations', 'Agent operations'])
  assert.equal(track.values.agent, 'hax-track-ai-operations')
  let read = tracksRead(root)
  assert.deepEqual(read.tracks.map((t) => [t.id, t.name, t.state, t.agent]), [['ai-operations', 'AI operations', 'active', 'hax-track-ai-operations']])
  assert.deepEqual(read.proposals.map((p) => p.id), ['data-analyst'], 'the agreed proposal left the waiting list')
  // Re-agreeing is refused.
  assert.throws(() => runOp(root, 'track_agree', { id: 'ai-operations' }, W), /not a track waiting/)
  // Not now: the proposal is declined, nothing joins the model, and reopen brings it back to waiting.
  const declined = runOp(root, 'track_decline', { id: 'data-analyst' }, W)
  assert.equal(declined.undo, 'track_reopen')
  read = tracksRead(root)
  assert.equal(prop(read, 'data-analyst').state, 'declined')
  assert.equal(row(read, 'data-analyst'), undefined)
  assert.throws(() => runOp(root, 'track_agree', { id: 'data-analyst' }, W), /not a track waiting/)
  const reopened = runOp(root, 'track_reopen', { id: 'data-analyst' }, W)
  assert.equal(reopened.undo, 'track_decline')
  assert.equal(reopened.kind, 'proposal')
  assert.equal(prop(tracksRead(root), 'data-analyst').state, 'proposed')
  // Agree after reopening.
  assert.equal(runOp(root, 'track_agree', { id: 'data-analyst' }, W).track.agent, 'hax-track-data-analyst')
  assert.equal(tracksRead(root).tracks.length, 2)
})

test('033 S5: remove stops the track and keeps it as Removed; Bring it back restores it; Undo each way', () => {
  const root = rootWithModel()
  runOp(root, 'track_propose', { id: 'ai-operations', name: 'AI operations', aim: 'Next' }, W)
  runOp(root, 'track_agree', { id: 'ai-operations' }, W)
  const removed = runOp(root, 'track_remove', { id: 'ai-operations' }, W)
  assert.equal(removed.undo, 'track_reopen')
  assert.equal(removed.track.state, 'removed')
  assert.match(removed.said, /Removed the AI operations track/)
  let read = tracksRead(root)
  assert.equal(row(read, 'ai-operations').state, 'removed')
  assert.equal(row(read, 'ai-operations').removed, true)
  assert.equal(row(read, 'ai-operations').removed_on, '2026-12-15')
  assert.equal(read.tracks.filter((t) => t.state === 'active').length, 0)
  assert.throws(() => runOp(root, 'track_remove', { id: 'ai-operations' }, W), /already removed/)
  const back = runOp(root, 'track_reopen', { id: 'ai-operations' }, W)
  assert.equal(back.undo, 'track_remove')
  assert.equal(back.kind, 'track')
  assert.equal(back.track.state, 'active')
  read = tracksRead(root)
  assert.equal(row(read, 'ai-operations').state, 'active')
  assert.equal(row(read, 'ai-operations').removed_on, null)
  // Reopening an active track or an unknown id is refused; so is agreeing a removed track directly.
  assert.throws(() => runOp(root, 'track_reopen', { id: 'ai-operations' }, W), /active already/)
  assert.throws(() => runOp(root, 'track_reopen', { id: 'nope' }, W), /not a declined proposal or a removed track/)
  assert.throws(() => runOp(root, 'track_agree', { id: 'nope' }, W), /not a track waiting/)
})

test('033 S5: the tracks read keeps declined proposals, removed tracks and failed or bad requests never write', () => {
  const root = rootWithModel()
  const dry = runOp(root, 'track_propose', { id: 'ops', name: 'AI operations' }, { ...W, dryRun: true })
  assert.equal(dry.dry_run, true)
  assert.equal(existsSync(join(root, 'campaign', 'tracks.json')), false, 'a dry run writes no proposals file')
  runOp(root, 'track_propose', { id: 'ops', name: 'AI operations' }, W)
  runOp(root, 'track_decline', { id: 'ops' }, W)
  assert.equal(readTrackProposals(root).proposals.length, 1)
  assert.equal(readTrackProposals(root).proposals[0].state, 'declined')
  // A declined id cannot be proposed again until reopened.
  assert.throws(() => runOp(root, 'track_propose', { id: 'ops', name: 'AI operations' }, W), /was declined; reopen it/)
  // No model track file is written by a proposal, a decline or a failed op.
  assert.equal(existsSync(join(root, 'model', 'track')), false)
  assert.match(readFileSync(join(root, 'campaign', 'tracks.json'), 'utf8'), /"schema": "hax.tracks\/1"/)
})

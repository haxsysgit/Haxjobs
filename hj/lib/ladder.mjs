// Plan 048: the job-search half of a strategy: the one ladder every sign is read against, what HaxJobs can do, and which
// lines on the timeline can prove something. The engine (strategyclock, strategyproof) knows none of these words.
import { readFileSync } from 'node:fs'
import { EVENTS } from './timeline.mjs'

export const LADDER = Object.freeze(['talk', 'interview', 'offer', 'job'])
export const LADDER_LABELS = Object.freeze({ talk: 'A real conversation with someone who can hire', interview: 'An interview or trial', offer: 'An offer', job: 'The job' })

let cached = null
export function abilities() {
  cached ??= JSON.parse(readFileSync(new URL('../data/abilities.json', import.meta.url), 'utf8')).abilities
  return cached
}
export const abilityOf = (id) => abilities().find((a) => a.id === id) ?? null
export const abilityForTool = (tool) => (tool ? abilities().find((a) => a.tools.some((t) => tool.includes(t)))?.id ?? null : null)
export const recordEvents = () => Object.keys(EVENTS)

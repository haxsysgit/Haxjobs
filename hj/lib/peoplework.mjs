// Plan 048 slice 8 / Plan 058: whether HaxJobs looks for people and writes to them about a job. The person's own no
// comes first. After that the agreed strategy decides, whatever kind of work it is: a chef may be hired by writing to a
// kitchen. With no strategy that covers the job the answer is null, and no older profile-kind fallback opens people work.
import { agreedStrategies, readStrategyVersion, stepsOf } from './strategy.mjs'
import { loadProfiles } from './profile.mjs'
import { readJob } from './jobteam.mjs'

const plain = (v) => String(v ?? '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
const PEOPLE = ['people', 'message']

/** The agreed strategies a job comes under: those it started on, and any whose kinds of work name this one. */
export function strategiesOfJob(root, { appId, profile = null, track = null, profiles = undefined } = {}) {
  const agreed = agreedStrategies(root)
  if (!agreed.length) return []
  const loaded = profiles === undefined ? (() => { try { return loadProfiles(root) } catch { return null } })() : profiles
  const pinned = readJob(root, appId)?.strategies ?? []
  const names = new Set([profile, loaded?.profiles.find((p) => p.id === profile)?.name, track?.id ?? track, track?.name].map(plain).filter(Boolean))
  return agreed.flatMap((s) => {
    const pin = pinned.find((x) => x.id === s.id)
    if (pin) return [readStrategyVersion(root, pin.id, pin.version) ?? s]
    return s.tracks.some((t) => names.has(plain(t))) ? [s] : []
  })
}

/** true: a strategy uses people for this job. false: the person said no, or its strategies do without. null: none covers it. */
export function peopleWork(root, job) {
  const loaded = job.profiles === undefined ? (() => { try { return loadProfiles(root) } catch { return null } })() : job.profiles
  if (loaded?.profiles.find((p) => p.id === job.profile)?.people === false) return false
  const strategies = strategiesOfJob(root, { ...job, profiles: loaded })
  if (!strategies.length) return null
  return strategies.some((s) => stepsOf(s).some((x) => PEOPLE.includes(x.ability)))
}

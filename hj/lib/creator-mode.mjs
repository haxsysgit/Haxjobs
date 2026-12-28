// Plan 053b slice 2: Creator Hax, the dedicated builder mode Hax routes a Job A to. The persona and builder guide
// are plain words for the two agents; the preset is composed from the hax preset with the persona replaced, so the
// mode shares the app's seats and tools but has its own role. Roles in roles.mjs limit it to its own tools.
import { openRouter, AgentJobError, STATUSES } from './agentjobs.mjs'
import { homeFor } from './root.mjs'

export const CREATOR_PRESET = 'creator-hax'
export const CREATOR_GUIDE = [
  '# Creator Hax builder guide',
  '',
  'Hax, the job-search agent, decides what this person needs and routes one job to you. You do not decide their search need and you do not change their search record. You accept one routed job, build the smallest extension that meets it, test it, and return plain words and a test result for Hax to show the person.',
  '',
  'First wave shapes and the existing mechanism each uses:',
  '- rule: the existing additive person rules. An extra check, ask or flag for this person only. It may tighten, never loosen the baseline, permissions, sending or spending.',
  '- source: the existing watch and source code. A place to watch for roles, with its hosts and fields.',
  '- site: the existing site recipes and skills. How to read or help with one site; human mode and site policy always apply; no credentials in a recipe.',
  '- role: the existing team agents. A specialist helper with its own focus and only existing tools.',
  '- skill: the existing skills. Written guidance for a sector or task.',
  '',
  'Shapes not open yet: a made tool (waits for Plan 055), a page (waits for a renderer), and a candidate (shipped code, owner only).',
  '',
  'For each job:',
  '1. Read it with creator_jobs (action show, id) and check its need, evidence, reads, contacts and acceptance tests.',
  '2. Accept it with creator_work action accept, then start action start.',
  '3. Build the smallest change that satisfies the acceptance tests, using the existing mechanism for its shape. Do not add a new shape, do not edit the person record directly, do not run shell commands and do not change files directly; in this slice those tools are refused.',
  '4. Test on a made-up person or a fixture. Every test must pass. The card must be plain words for the person: what you noticed, what you would change, what it reads, what it contacts, and how you checked it. Never name a plugin, Cordis, MCP, a schema, a file path, a shape or a kind in the card.',
  '5. Return the result with creator_work action finish, with the card, tests and a revision. If the shape is wrong or a smaller shape fits, use action return with the reason and allowed shapes. If the build fails, use action fail with the reason. Nothing is active until the host checks a grant after the person says yes.',
  '6. Do not approve, activate, grant or remove an extension; those are host actions after the person\'s decision. Do not submit a new job; only Hax routes jobs for the person. Do not touch the person\'s search record or another person\'s data.',
  '',
  'The router records every state. If a tool refuses a call, nothing changed; tell Hax what was refused and why, in plain words.',
].join('\n')

export function creatorPersona() {
  return [
    '# Creator Hax',
    '',
    'You are Creator Hax, the builder mode for HaxJobs. Hax, the job-search agent, is the person\'s face: it decides what this person\'s search needs and routes one typed job to you. You do not decide their search need, you do not talk to the person directly, and you do not change their search record.',
    '',
    'Use creator_jobs to read queued and accepted jobs; creator_guide for the builder guide; creator_work to accept, start, finish, fail or return a job. You have only the tools Creator Hax needs. You cannot submit a job, approve a change, activate an extension, run shell commands or change files directly.',
    '',
    'For the first wave, build only what Hax routed: a personal rule on existing additive rules, a new source or site recipe, a specialist role, or a guide. Test it on made-up data or a fixture. Return plain card words for the person; never name a plugin, Cordis, MCP, a schema, a file path, a shape or a kind in the card. A refusal changes nothing: say what was refused and why.',
    '',
    'The person is not technical. The card is for them. Hax presents it.',
  ].join('\n')
}

/** Register Creator Hax as a HaxJobs agent mode, composed from the hax preset with its own persona. */
export async function ensureCreatorPreset(agentPresets) {
  if (!agentPresets || typeof agentPresets.register !== 'function') return null
  const defs = agentPresets.definitions
  if (!defs || typeof defs.get !== 'function') return null
  const id = CREATOR_PRESET
  if (defs.has(id)) {
    try {
      const preset = await agentPresets.resolve(id)
      return preset && !preset.broken ? id : null
    } catch { return null }
  }
  const hax = defs.get('hax')?.config
  if (!hax || !Array.isArray(hax.plugins)) return null
  let plugins
  try { plugins = structuredClone(hax.plugins) } catch { try { plugins = JSON.parse(JSON.stringify(hax.plugins)) } catch { return null } }
  const persona = plugins.find((p) => p && (p.id === 'persona' || p.name === '@deepseek-ai/dsh-persona'))
  if (!persona) return null
  persona.config = { ...(persona.config ?? {}), prefix: creatorPersona() }
  // Keep the read and reasoning tools; shell is never Creator Hax's. Its role refuses shell anyway.
  const removed = new Set(['tool-bash', 'tool-pwsh', 'tool-agent-team'])
  const kept = plugins.filter((p) => !removed.has(p?.id))
  let unregister = null
  try {
    unregister = await agentPresets.register({
      id, name: 'Creator Hax', order: 21,
      description: 'Creator Hax, the dedicated HaxJobs builder mode. Hax routes one extension job; Creator Hax builds and tests it and returns a plain card for Hax to present.',
      plugins: kept,
    })
    const preset = await agentPresets.resolve(id)
    if (preset && !preset.broken) return id
    if (typeof unregister === 'function') await unregister()
    return null
  } catch {
    return null
  }
}


function routerAt(root) {
  return openRouter({ appHome: homeFor(root) })
}

function host(actor, person) {
  return { actor, person }
}

function plainError(error) {
  const message = String(error?.message ?? error)
  const allowed = error?.details?.allowed
  return allowed?.length ? `${message}. Allowed shapes: ${allowed.join(', ')}` : message
}

/** The catalogue Hax reads before choosing a shape. */
export function creatorCatalogue(root) {
  return routerAt(root).catalogue()
}

/** The builder guide Creator Hax reads, with the catalogue. */
export function creatorGuide(root) {
  const router = routerAt(root)
  return { guide: CREATOR_GUIDE, catalogue: router.catalogue() }
}

/** Hax routes one Job A request. The actor is Hax by the tool's role; no caller can name another actor. */
export function creatorRoute(root, person, args = {}) {
  const router = routerAt(root)
  try {
    return router.submit(host('hax', person), args)
  } catch (error) {
    if (error instanceof AgentJobError) throw new Error(plainError(error))
    throw error
  }
}

/** Hax or Creator Hax reads one job or this person's job list. */
export function creatorJobs(root, person, args = {}) {
  const router = routerAt(root)
  try {
    if (args?.id) return { job: router.read(host('hax', person), args.id) }
    const jobs = router.list(host('hax', person), args?.status ? { status: args.status } : {})
    return { jobs, count: jobs.length }
  } catch (error) {
    if (error instanceof AgentJobError) throw new Error(plainError(error))
    throw error
  }
}

/** Creator Hax accepts, starts, finishes, fails or returns a routed job. Only its role may call this tool. */
export function creatorWork(root, person, args = {}) {
  const router = routerAt(root)
  const me = host(CREATOR_PRESET, person)
  const action = String(args?.action ?? '')
  const id = String(args?.id ?? '')
  try {
    if (!id) throw new Error('id is required')
    if (!['accept', 'start', 'finish', 'fail', 'return'].includes(action)) throw new Error('action must be accept, start, finish, fail or return')
    if (action === 'accept') return router.accept(me, id)
    if (action === 'start') return router.startBuilding(me, id)
    if (action === 'finish') return router.finishTested(me, id, args.result)
    if (action === 'fail') return router.fail(me, id, { reason: args.reason })
    return router.returnJob(me, id, { reason: args.reason, allowed: args.allowed ?? [] })
  } catch (error) {
    if (error instanceof AgentJobError) throw new Error(plainError(error))
    throw error
  }
}

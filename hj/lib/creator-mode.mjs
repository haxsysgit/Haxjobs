// Plan 053b slice 2: Creator Hax, the dedicated builder mode Hax routes a Job A to. The persona and builder guide
// are plain words for the two agents; the preset is composed from the hax preset with the persona replaced, so the
// mode shares the app's seats and tools but has its own role. Roles in roles.mjs limit it to its own tools.
import { openRouter, AgentJobError, STATUSES } from './agentjobs.mjs'
import { homeFor } from './root.mjs'
import { requestApproval, readApprovals, verifyGrant as verifyApprovalGrant, consumeGrant } from './approvals.mjs'
import { draftRule, agreeRule } from './person-rules.mjs'
import { applyExtension, checkExtension } from './creator-extension.mjs'
import { recordExtensionActivated } from './creator-extensions.mjs'
import { normaliseToolDraft } from './made-tools.mjs'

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
  '- tool: a made tool behind haxjobs.tool/1. A small program in the person\'s folder, in its own box, with a manifest and its own test. It never loads into the app or DSH and it adds no client code.',
  '- role: the existing team agents. A specialist helper with its own focus and only existing tools.',
  '- skill: the existing skills. Written guidance for a sector or task.',
  '',
  'Shapes not open yet: a page (waits for a renderer), and a candidate (shipped code, owner only).',
  '',
  'For each job:',
  '1. Read it with creator_jobs (action show, id) and check its need, evidence, reads, contacts and acceptance tests.',
  '2. Accept it with creator_work action accept, then start action start.',
  '3. Build the smallest change that satisfies the acceptance tests, using the existing mechanism for its shape. For a rule, write the draft in the existing person-rule form and check it with creator_rule_check. Do not add a new shape, do not edit the person record directly, do not run shell commands and do not change files directly; in this slice those tools are refused.',
  '4. Test on a made-up person or a fixture. Every test must pass. The card must be plain words for the person: what you noticed, what you would change, what it reads, what it contacts, and how you checked it. Never name a plugin, Cordis, MCP, a schema, a file path, a shape or a kind in the card.',
  '5. Return the result with creator_work action finish, with the card, tests and a revision, and the draft for the shape: a rule, recipe, site, role, skill (its guide words go in skill.guide) or tool (its manifest, source lines and test lines). Hax presents a tested extension with creator_present, and the host puts it in force only after the person presses Yes. If the shape is wrong or a smaller shape fits, use action return with the reason and allowed shapes. If the build fails, use action fail with the reason. Nothing is active until the host checks a grant after the person says yes.',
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
    'Use creator_jobs to read queued and accepted jobs; creator_guide for the builder guide; creator_rule_check to check a rule draft; creator_work to accept, start, finish, fail or return a job. You have only the tools Creator Hax needs. You cannot submit a job, approve a change, activate an extension, run shell commands or change files directly. A made tool is written through the creator_work finish result; the host writes and boxes it after the person\'s yes.',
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


const RESULT_FIELD = { rule: 'rule', source: 'recipe', site: 'site', role: 'role', skill: 'skill', tool: 'tool' }
const SHAPE_NOUN = { rule: 'rule', source: 'source', site: 'site', role: 'role', skill: 'guide', tool: 'tool' }

function routerAt(root, appHome = homeFor(root)) {
  return openRouter({ appHome })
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

/** Check one rule draft against the existing person-rule rules without saving it. Creator Hax uses it before finish. */
export function creatorRuleCheck(root, args = {}, { now = new Date() } = {}) {
  const spec = args?.rule ?? args
  if (!spec || typeof spec !== 'object' || Array.isArray(spec)) throw new Error('rule is needed: a draft in the existing person-rule form')
  const out = draftRule(root, spec, { now, dryRun: true })
  return { ok: true, rule: out.rule, said: out.said }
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
    if (action === 'finish') {
      const job = router.read(host('hax', person), id)
      const field = RESULT_FIELD[job.shape]
      if (field) {
        let spec = args.result?.[field]
        if (!spec) throw new Error(`a ${job.shape} result needs ${field}`)
        if (job.shape === 'tool') spec = normaliseToolDraft(root, { tool: spec })
        if (job.shape === 'rule') creatorRuleCheck(root, { rule: spec })
        else checkExtension(root, job.shape, { [field]: spec })
        args.result = { ...args.result, [field]: spec }
      } else if (['rule', 'recipe', 'site', 'role', 'skill', 'tool'].some((f) => args.result?.[f] !== undefined)) {
        throw new Error(`shape "${job.shape}" has no extension result in this first wave`)
      }
      return router.finishTested(me, id, args.result)
    }
    if (action === 'fail') return router.fail(me, id, { reason: args.reason })
    return router.returnJob(me, id, { reason: args.reason, allowed: args.allowed ?? [] })
  } catch (error) {
    if (error instanceof AgentJobError) throw new Error(plainError(error))
    throw error
  }
}


/** Hax asks the host to put the tested card on the owner's Needs you. Hax presents it; it does not approve it. */
export function creatorPresent(root, person, { id, now = new Date(), appHome = homeFor(root) } = {}) {
  const jobId = String(id ?? '')
  if (!jobId) throw new Error('id is required')
  const router = routerAt(root, appHome)
  let job
  try { job = router.read(host('hax', person), jobId) } catch (error) {
    if (error instanceof AgentJobError) throw new Error(plainError(error))
    throw error
  }
  const field = RESULT_FIELD[job.shape]
  if (!field) throw new Error(`shape "${job.shape}" cannot be presented in this first wave`)
  const spec = job.result?.[field]
  if (!spec) throw new Error(`the job has no ${field} draft to present`)
  if (job.shape === 'rule') creatorRuleCheck(root, { rule: spec }, { now })
  else checkExtension(root, job.shape, { [field]: spec }, { now })
  const existing = readApprovals(root, { now }).requests.find((r) => r.type === 'standing_rule' && r.payload?.creator_job?.job === job.id && r.state === 'pending')
  let request = existing
  if (!request) {
    const card = job.result.card
    const reads = Array.isArray(card.reads) ? card.reads.join('; ') : String(card.reads ?? '')
    const payload = {
      creator_job: { job: job.id, person: job.person, extension: job.extension, shape: job.shape, reads: job.reads, contacts: job.contacts },
      [field]: spec,
      title: `Add this ${SHAPE_NOUN[job.shape]} for you?`,
      sub: card.noticed,
      covers: card.change,
      limits: `It reads: ${reads || 'your record'}. It contacts: ${card.contacts}`,
      not_covered: 'Other work outside these limits; applications, messages and spending always ask.',
      lasts: 'Until you turn it off; Hax asks again at review.',
      note: card.checked,
      allow: 'Yes, add it',
      deny: 'No, not now',
      card,
    }
    const summary = `Add a ${SHAPE_NOUN[job.shape]}: ${card.change}`.slice(0, 220)
    try { request = requestApproval(root, { type: 'standing_rule', summary, payload, by: 'hax', ttl_ms: 86400000, now }).request } catch (error) {
      throw new Error(String(error?.message ?? error))
    }
  }
  let current = job
  if (job.status === 'tested') {
    try { current = router.awaitYes(host('host', person), jobId) } catch (error) {
      if (error instanceof AgentJobError) throw new Error(plainError(error))
      throw error
    }
  } else if (job.status === 'awaiting_yes') current = job
  else throw new Error(`job ${job.id} is ${job.status}; only a tested job or one already waiting can be presented`)
  return { card: job.result.card, request_id: request.id, waiting: true, job: current }
}

/** On the person's Allow, the host verifies the grant, activates the job and applies the extension. */
export function creatorActivateRule(root, person, { jobId, approval, grantId, now = new Date() } = {}) {
  const id = String(jobId ?? '')
  if (!id || !grantId) throw new Error('job and grant are required')
  if (!approval || approval.creator_job?.job !== id || approval.creator_job?.person !== person) throw new Error('the approval card does not match this job')
  const shape = approval.creator_job?.shape
  const field = RESULT_FIELD[shape]
  if (!field || !approval[field]) throw new Error('the approval card does not hold the extension draft')
  if (shape === 'rule') creatorRuleCheck(root, { rule: approval.rule }, { now })
  else checkExtension(root, shape, { [field]: approval[field] }, { now })
  const verifyGrant = (grant, scope) => verifyApprovalGrant(root, { grant_id: grant?.id, type: 'standing_rule', payload: approval, now }).ok === true
  const router = openRouter({ appHome: homeFor(root), verifyGrant, now: () => now })
  const job = router.read(host('hax', person), id)
  if (job.status !== 'awaiting_yes') throw new Error(`job ${id} is ${job.status}, not waiting for the person's yes`)
  let active
  try { active = router.activate(host('host', person), id, { grant: { id: grantId } }) } catch (error) {
    if (error instanceof AgentJobError) throw new Error(plainError(error))
    throw error
  }
  consumeGrant(root, { grant_id: grantId, type: 'standing_rule', payload: approval, now })
  let applied
  let target
  if (shape === 'rule') {
    const drafted = draftRule(root, approval.rule, { now, by: 'hax' })
    const agreed = agreeRule(root, drafted.rule.id, { words: 'Yes, add it', now, by: 'hax' })
    applied = { rule: agreed.rule, said: agreed.said }
    target = { id: agreed.rule.id }
  } else {
    applied = applyExtension(root, shape, { [field]: approval[field] }, { now })
    target = shape === 'source' ? { id: applied?.recipe?.id ?? null }
      : shape === 'site' ? { name: applied?.site ?? null }
        : shape === 'role' ? { id: applied?.agent?.id ?? null }
          : shape === 'skill' ? { id: applied?.skill?.id ?? null }
          : shape === 'tool' ? { id: applied?.tool?.id ?? null } : null
  }
  recordExtensionActivated(homeFor(root), {
    person, extension: job.extension, job: active.id, shape,
    title: job.result?.card?.change ?? job.need ?? '',
    target, reads: job.result?.card?.reads ?? [], contacts: job.result?.card?.contacts ?? '',
    at: now,
  })
  return { job: active, ...applied }
}

/** On the person's No, the host marks the job declined and leaves the rules alone. */
export function creatorDeclineRule(root, person, { jobId, reason = 'No, not now', now = new Date() } = {}) {
  const router = routerAt(root)
  try {
    return router.decline(host('host', person), String(jobId ?? ''), { reason })
  } catch (error) {
    if (error instanceof AgentJobError) throw new Error(plainError(error))
    throw error
  }
}

// Plan 024 slice 7: HaxJobs gives Hax a site's guidance for the action in hand. A host plugin listens to tool results,
// reads the page's URL from a browser result, maps it through the shared registry (Plan 023), and injects the action's
// guidance once per agent. The same guidance is registered as an embedded skill, so the catalogue and the injection
// cannot disagree. Unknown hosts are named once, with site-classify. The pure half is lib.mjs.
import { appendFileSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { randomUUID } from 'node:crypto'
import { createRequire } from 'node:module'
import { loadRegistry, matchUrl } from '@haxsys/hj/lib/sites.mjs'
import { shippedSkillFile } from '@haxsys/hj/lib/skill-install.mjs'
import { strategySummary } from '@haxsys/hj/lib/strategyhax.mjs'
import { improvementSummary } from '@haxsys/hj/lib/modelimprove.mjs'
import { recordSummary } from '@haxsys/hj/lib/freshness.mjs'
import { decide, urlFromCall } from './lib.mjs'

export const name = 'hj-context'
// The skills service is present in the app; a test profile may lack it, and the injection must still work.
export const inject = []

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..')
const require = createRequire(import.meta.url)
const REGISTRY_PATH = (() => { try { return require.resolve('@haxsys/hj/data/sites/registry.json') } catch { return join(REPO, 'hj', 'data', 'sites', 'registry.json') } })()
const descriptionOf = (text) => (String(text).match(/^description:\s*(.+)$/m)?.[1] ?? '').trim()

export function apply(ctx, config = {}) {
  const registryPath = config.registry ?? REGISTRY_PATH
  const code = config.code ?? process.env.HJ_CODE ?? REPO
  const workspace = config.workspace ?? process.env.HAXJOBS_WORKSPACE ?? null
  const home = config.home ?? process.env.HAXJOBS_HOME ?? null
  const trace = (row) => { if (config.trace) appendFileSync(config.trace, JSON.stringify({ at: new Date().toISOString(), ...row }) + '\n') }

  // Every guidance skill the registry names, registered so the skill catalogue Hax sees and the injection agree.
  const guidance = new Map()
  for (const site of loadRegistry().sites ?? []) {
    for (const skill of [...(site.skills ?? []), ...Object.values(site.actions ?? {}).flatMap((a) => a.skills ?? [])]) {
      if (guidance.has(skill)) continue
      // The app home's installed copy first, then the shipped source the running code carries.
      const file = shippedSkillFile(skill, { home, code })
      if (!file) { trace({ missingSkill: skill }); continue }
      const text = readFileSync(file, 'utf8')
      guidance.set(skill, text)
      const skills = ctx.get('skills')
      if (skills) ctx.effect(() => skills.register({ name: skill, description: descriptionOf(text) || `${skill} guidance`, content: text, source: 'custom' }))
    }
  }

  const states = new Map() // agent id -> { seen: Set, unknown: Set }
  const stateOf = (id) => {
    let state = states.get(id)
    if (!state) { state = { seen: new Set(), unknown: new Set() }; states.set(id, state) }
    return state
  }

  const onResult = (exec, result) => {
    const url = urlFromCall(exec, result)
    if (!url) return
    if (!exec.agent) return trace({ skipped: 'no agent', url })
    let host = null
    try { host = new URL(url).hostname } catch { return }
    const match = matchUrl(url, { root: workspace, registry: loadRegistry() })
    const state = stateOf(exec.agent.id)
    const decision = decide(state, match, { host, unknownHostsSeen: state.unknown, skills: guidance })
    const parent = !!exec.parent
    if (!decision) return trace({ url, agent: exec.agent.id, parent, platform: match?.platform ?? null, action: match?.action ?? null, nothing: true })
    try {
      exec.agent.inject({ role: 'user', id: randomUUID(), content: [{ type: 'text', text: decision.text }], source: { kind: 'hj-context' } })
    } catch (error) {
      return trace({ url, agent: exec.agent.id, parent, key: decision.key, injectFailed: String(error?.message ?? error).slice(0, 300) })
    }
    trace({ injected: decision.key, url, agent: exec.agent.id, parent, bytes: decision.text.length })
  }

  // Plan 048: every chat knows the strategies the person agreed, so work is tied to one of them.
  if (workspace && ctx.inject) {
    ctx.inject(['systemPrompt'], (inner) => {
      inner.systemPrompt.section({
        name: 'haxjobs:strategies',
        order: 51,
        interpolate: false,
        replacement: 'The strategies changed. This version replaces the earlier one.',
        text: () => [strategySummary, improvementSummary, recordSummary].map((line) => { try { return line(workspace, { inApp: true }) } catch { return null } }).filter(Boolean).join('\n\n'),
      })
    })
  }

  ctx.on('tools/result', onResult)
  trace({ loaded: true, skills: guidance.size })
}

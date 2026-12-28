// Plan 047: the agents' roles, enforced by the host. For every tool call it works out which agent the chat belongs to
// from the chat's preset (a helper counts as the agent that started it), then refuses work outside that agent's role
// before the tool runs. It stamps the agent's name on every shell command, where `hj` applies the same rules, and gives
// a running agent the instructions saved on the Team page, read again at each step. The rules are hj/lib/roles.mjs.
import { teamTools } from './talk.mjs'
import { AGENT_ENV, CREATOR_NATIVE_TOOLS, CREATOR_PRESET, agentOfPreset, fileRefusal, roleText, shellRefusal, toolRefusal } from '../../../../hj/lib/roles.mjs'

export const name = 'hj-roles'
export const inject = ['agents', 'tools']

const FILE_TOOLS = new Set(['write', 'edit', 'multi_edit', 'notebook_edit', 'apply_patch'])
const SHELL_TOOLS = new Set(['bash', 'pwsh'])

/** Which agent a session belongs to, and whether it is a helper. A helper of an agent is that agent, however deep. */
export function sessionAgent(session, lookup = () => null) {
  let at = session
  const helper = session?.header?.origin === 'subagent'
  for (let depth = 0; at && depth < 12; depth++) {
    const agent = agentOfPreset(at.header?.agentPreset)
    if (agent !== 'hax') return { agent, helper }
    if (at.header?.origin !== 'subagent' || !at.header.parentSession) break
    at = lookup(at.header.parentSession)
  }
  return { agent: 'hax', helper }
}

/** Whether the turn under way was started by a teammate's message, so the person has said nothing in it. */
export async function relayedTurn(session, lookup = () => null) {
  let at = session
  for (let depth = 0; at?.header?.origin === 'subagent' && at.header.parentSession && depth < 12; depth++) at = lookup(at.header.parentSession) ?? at
  const events = typeof at?.readEvents === 'function' ? await at.readEvents() : at?.snapshotEvents?.() ?? []
  const last = events.findLast((e) => e?.type === 'user/message' && ['user', 'haxjobs-team'].includes(e.data?.source?.kind))
  return last?.data.source.kind === 'haxjobs-team'
}

const SAYS_OWNER = (tool, args) => args.owner_directed === true || (SHELL_TOOLS.has(String(tool)) && /--owner-directed\b/.test(String(args.command ?? '')))

/** The role's answer to one tool call: the refusal, or null. */
export function decide(root, { agent, tool, args = {}, cwd = null }) {
  const id = String(tool ?? '')
  if (id.startsWith('mcp__hj__')) return toolRefusal(root, { agent, tool: id.slice('mcp__hj__'.length), args })
  if (id === 'site_fill') return toolRefusal(root, { agent, tool: id, args })
  if (SHELL_TOOLS.has(id)) return shellRefusal(root, { agent, command: args.command, cwd: args.workdir ?? cwd })
  if (FILE_TOOLS.has(id)) return fileRefusal(root, { agent, file: args.file_path ?? args.path ?? args.filePath, cwd })
  if (agent === CREATOR_PRESET && !CREATOR_NATIVE_TOOLS.has(id)) return { rule: 'role-creator', reason: `${id} is not one of Creator Hax's tools. It builds through its own router tools and returns a job result. Nothing was changed.` }
  return null
}

export function apply(ctx, config = {}) {
  const root = config.workspace
  if (!root) return
  const lookup = (id) => ctx.agents.get(id)?.session ?? null
  const who = (session) => sessionAgent(session, lookup)

  ctx.effect(() => { for (const tool of teamTools(root, who)) ctx.tools.register(tool) })

  ctx.on('tools/pre-execute', async (exec, next) => {
    const { agent } = who(exec.agent?.session)
    const no = decide(root, { agent, tool: exec.name, args: exec.arguments ?? {}, cwd: exec.agent?.session?.header?.cwd ?? null })
    // Waiting is for helpers. A teammate's answer comes as a new turn, so waiting for one here would only hold it up.
    if (!no && exec.name === 'wait_agent') {
      const id = exec.agent?.session?.header?.id
      const helpers = ctx.agents.list().some((a) => a.session?.header?.origin === 'subagent' && a.session.header.parentSession === id && a.status === 'running')
      if (!helpers) return { kind: 'deny', reason: 'No helper of yours is running, so there is nothing to wait for. If you wrote to a teammate, finish your turn: their answer starts a new one.' }
    }
    // A teammate repeating the person's words is not the person's yes.
    if (!no && SAYS_OWNER(exec.name, exec.arguments ?? {}) && await relayedTurn(exec.agent?.session, lookup)) {
      return { kind: 'deny', reason: 'Refused (role-relayed): a teammate asked for this, not the person, so it cannot be recorded as the person\'s own word. Nothing was changed. Hax can do it when the person tells Hax, or the person can do it on the job\'s page.' }
    }
    return no ? { kind: 'deny', reason: `Refused (${no.rule}): ${no.reason}` } : next()
  })

  ctx.inject(['shellEnv'], (inner) => {
    inner.shellEnv.register({
      name: 'haxjobs-agent',
      variables: { [AGENT_ENV]: { description: 'Which HaxJobs agent is running this command.' } },
      resolve: (execution) => (execution.agent ? { [AGENT_ENV]: who(execution.agent.session).agent } : {}),
    })
  })

  ctx.inject(['systemPrompt'], (inner) => {
    inner.systemPrompt.section({
      name: 'haxjobs:role',
      order: 50,
      interpolate: false,
      replacement: 'Your role was changed on the Team page. This version replaces the earlier one.',
      text: ({ session }) => (session ? roleText(root, who(session)) : ''),
    })
  })
}

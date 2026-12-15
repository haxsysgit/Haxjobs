// Plan 022 slice 4: the contract plugin. It proves a HaxJobs host plugin against real DSH services: it sees a browser
// tool result, writes what it saw to the trace file named in its config, and injects one complete user message with a
// fresh id, the two mistakes the spike's first live run taught (DESIGN.md A.3).
import { appendFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'

export const name = 'haxjobs-contract-echo'
export const inject = ['agents']

export function apply(ctx, config) {
  const trace = (row) => {
    if (!config?.trace) return
    try { appendFileSync(config.trace, `${JSON.stringify({ at: new Date().toISOString(), ...row })}\n`) } catch { /* a trace write must not break the run */ }
  }
  ctx.on('tools/result', (exec) => {
    const args = exec?.arguments ?? {}
    const url = typeof args.url === 'string' ? args.url : null
    trace({ name: exec?.name ?? null, url, parent: !!exec?.parent, agent: exec?.agent?.id ?? null })
    if (!/(^|__)navigate_page$/.test(String(exec?.name ?? ''))) return
    const agent = exec?.agent
    if (!url || !agent) return trace({ skipped: 'no url or agent' })
    try {
      agent.inject({ role: 'user', id: randomUUID(), content: [{ type: 'text', text: `[contract] saw ${url}` }], source: { kind: 'contract' } })
      trace({ injected: url })
    } catch (error) {
      trace({ injectFailed: String(error?.message ?? error).slice(0, 300) })
    }
  })
}

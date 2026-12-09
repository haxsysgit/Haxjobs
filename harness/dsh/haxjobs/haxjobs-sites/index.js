// haxjobs-sites: the site adapters as one HaxJobs tool (Plan 024). Slice 1 proves the shape: site_fill reads the open
// page by calling the browser's MCP tools through DSH's own tool registry, then returns what it found. Later slices put
// the per-platform adapters in hj/sites/<platform>.mjs and have this plugin run them.
//
// The tool is a plain structural ToolDefinition: DSH's dsh-tools package is inside the app archive, out of reach of a
// file-URL plugin's bare imports, and defineTool only normalises a schema into the same JSON Schema this declares.
import { randomUUID } from 'node:crypto'
import { appendFileSync } from 'node:fs'

export const name = 'haxjobs-sites'
export const inject = ['tools']

const textOf = (result) => (result?.content ?? []).filter((c) => c?.type === 'text').map((c) => c.text).join('\n')

/** One browser MCP call through DSH's registry, as if Hax had called it. */
async function callTool(ctx, exec, tool, args) {
  const controller = new AbortController()
  const batch = await ctx.tools.execute({
    calls: [{ type: 'tool-call', id: randomUUID(), name: tool, arguments: JSON.stringify(args) }],
    signal: exec?.signal ?? controller.signal,
    ...(exec?.agent ? { agent: exec.agent } : {}),
  })
  const result = batch?.results?.[0]?.result
  return { text: textOf(result), isError: result?.isError === true, result }
}

/** The selected page in list_pages' text, else the last one; null when none is open. */
export function selectedPageId(text) {
  const rows = [...String(text ?? '').matchAll(/^(\d+):\s+(\S+)(\s+\[selected\])?/gm)]
    .map((m) => ({ pageId: Number(m[1]), url: m[2], selected: !!m[3] }))
  return (rows.find((r) => r.selected) ?? rows.at(-1)) ?? null
}

/** The page title from a take_snapshot result: the RootWebArea line's quoted name. */
export function titleOfSnapshot(text) {
  const line = String(text ?? '').split('\n').find((l) => l.includes('RootWebArea'))
  return line?.match(/RootWebArea\s+"([^"]*)"/)?.[1] ?? null
}

export function apply(ctx, config = {}) {
  const trace = (row) => {
    if (!config?.trace) return
    try { appendFileSync(config.trace, `${JSON.stringify({ at: new Date().toISOString(), ...row })}\n`) } catch { /* a trace write must not fail the tool */ }
  }

  const siteFill = {
    name: 'site_fill',
    description: 'Fill one job application on a known site from the person\'s answer bank, then read every field back and stop at the review page (Plan 024). It reads the open page through the browser itself; Hax gives the role\'s app_id and the answers it decided. Slice 1 reads the page only.',
    parameters: {
      type: 'object',
      properties: {
        app_id: { type: 'string', description: 'The role in the timeline, YYYY-MM-DD-company-role' },
        url: { type: 'string', description: 'The form URL, when the page is not already open' },
        submit: { type: 'boolean', description: 'Press Submit once, only for a role the person named for sending' },
        reason: { type: 'string', description: 'The person\'s words naming the role for sending' },
        answers: { type: 'object', description: 'Answers Hax decided for questions the bank did not hold' },
      },
      required: ['app_id'],
      additionalProperties: false,
    },
    output: {
      schema: { type: 'object', additionalProperties: true },
      render: (_args, value) => [{ type: 'text', text: JSON.stringify(value, null, 2) }],
    },
    async execute(args, exec) {
      if (!args?.app_id) throw new Error('site_fill needs the role\'s app_id')
      trace({ tool: 'site_fill', phase: 'enter', app_id: args.app_id, url: args.url ?? null })
      let listed = await callTool(ctx, exec, 'mcp__browser__list_pages', {})
      if (listed.isError) { trace({ tool: 'site_fill', phase: 'list_failed' }); return { ok: false, stopped: 'browser', error: listed.text, questions: [] } }
      let page = selectedPageId(listed.text)
      if (!page && args.url) {
        // The tool may be called before Hax opens the page: its url argument opens it, in the HaxJobs group.
        const made = await callTool(ctx, exec, 'mcp__browser__new_page', { url: args.url })
        trace({ tool: 'site_fill', phase: 'opened', url: args.url, ok: !made.isError, error: made.isError ? made.text.slice(0, 300) : null })
        listed = await callTool(ctx, exec, 'mcp__browser__list_pages', {})
        page = selectedPageId(listed.text)
      }
      if (!page) { trace({ tool: 'site_fill', phase: 'no_page' }); return { ok: false, stopped: 'no_page', error: 'no page is open in the HaxJobs group; open the form first', questions: [] } }
      const snapshot = await callTool(ctx, exec, 'mcp__browser__take_snapshot', { pageId: page.pageId })
      if (snapshot.isError) { trace({ tool: 'site_fill', phase: 'snapshot_failed', pageId: page.pageId }); return { ok: false, stopped: 'browser', error: snapshot.text, questions: [] } }
      const title = titleOfSnapshot(snapshot.text)
      trace({ tool: 'site_fill', phase: 'read', app_id: args.app_id, pageId: page.pageId, url: page.url, title, bytes: snapshot.text.length })
      return { ok: true, app_id: args.app_id, page: 'unknown', url: page.url, title, filled: 0, mismatches: [] }
    },
  }

  ctx.effect(() => ctx.tools.register(siteFill))
}

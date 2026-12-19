// Renders a page's accessibility tree in the text shape chrome-devtools-mcp's take_snapshot gives
// (`uid=<snapshot>_<n> role "name" attributes`, two spaces per level), so the skills read it the same
// way and hj-policy learns element labels with the same pattern. Each uid maps back to the backend's
// own reference for that node (in slice 3, the node's backend DOM id).

const HIDDEN = new Set(['file']) // the backend's own markers, not shown to the agent
const q = (s) => JSON.stringify(String(s))

export function render(snapNo, tree) {
  const lines = ['## Latest page snapshot']
  const uids = new Map()
  const rows = [] // each line with its node and depth, for the filtered views (Plan 012.6)
  let i = 0
  const walk = (node, depth) => {
    const uid = `${snapNo}_${i++}`
    uids.set(uid, { ref: node.ref, node })
    const props = node.props ?? {}
    const attrs = []
    const flags = []
    for (const [k, v] of Object.entries(props)) {
      if (HIDDEN.has(k) || v === false || v === null || v === undefined || v === '') continue
      if (v === true) flags.push(k)
      else attrs.push(`${k}=${q(v)}`)
    }
    // Text is shown as its words alone, as chrome-devtools-mcp shows it (`uid=1_6 "London"`).
    const parts = [`uid=${uid}`, ...(node.role === 'StaticText' ? [] : [node.role]),...(node.name !== undefined && node.name !== '' ? [q(node.name)] : []), ...attrs, ...flags]
    lines.push(`${'  '.repeat(depth)}${parts.join(' ')}`)
    rows.push({ uid, depth, node, line: parts.join(' ') })
    for (const c of node.children ?? []) walk(c, depth + 1)
  }
  walk(tree, 0)
  return { text: lines.join('\n'), uids, rows }
}

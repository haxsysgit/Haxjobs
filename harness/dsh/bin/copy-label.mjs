// copy-label.mjs: the strip that says a window is a copy (live-copy.mjs loads it). The copy looks exactly like the person's own app,
// so without this one could be taken for the other. A style rule and nothing else, so it works with any version, even a locked one.
export const name = 'copy-label'

export function apply(ctx, config = {}) {
  const says = JSON.stringify(String(config.says ?? 'A copy of your app')).replaceAll('<', '\\3c ')
  ctx.on('webserver/index-inject', (table) => {
    table.push({ kind: 'style', text: `body::after { content: ${says}; position: fixed; top: 0; left: 50%; transform: translateX(-50%); z-index: 2147483647; pointer-events: none;
  padding: 3px 14px 4px; border-radius: 0 0 9px 9px; background: #b45309; color: #fff; font: 600 12px/1.4 'Public Sans', system-ui, sans-serif; }` })
  })
}

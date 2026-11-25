// haxapp-shell, Host half (Plan 017a S5): publishes the row's config to the page before it boots, the way hax-label
// publishes its label. Two values:
// - held: the roles the owner put on hold, by app_id prefix, each with his words. Only a role still to send is held;
//   an interview or a reply from the same employer stays in view (client.js isHeld). A stand-in until holds become
//   timeline events (Plan 014.5).
// - callKey: the key that calls Hax. Unset (root decision 15); read and unused.
// - appName: the name the window shows (017b S1). The only place it is set is the row's config, so a rename is one line
//   (owner, 2026-11-24: "we will rename the app later btw").
// - sandbox: the folder of the sandbox copy Hax works in from HaxApp (017b S2); the column adds it as a workspace.
// Nothing here reads the campaign: the page reads it through haxapp-data's route.
export const name = 'haxapp-shell'
export const GLOBAL_NAME = '__HAXAPP_CONFIG__'

export function apply(ctx, config = {}) {
  const held = Array.isArray(config.held) ? config.held.filter((h) => h && typeof h.match === 'string' && h.match !== '') : []
  const callKey = typeof config.callKey === 'string' && config.callKey !== '' ? config.callKey : null
  const appName = typeof config.appName === 'string' && config.appName !== '' ? config.appName : null
  const sandbox = typeof config.sandbox === 'string' && config.sandbox !== '' ? config.sandbox : null
  ctx.on('webserver/index-inject', (table) => {
    table.push({ kind: 'global', name: GLOBAL_NAME, value: { held, callKey, appName, sandbox } })
  })
}

// haxjobs-shell, Host half (Plan 017a S5): publishes the row's config to the page before it boots, the way hax-label
// publishes its label. Two values:
// - held: the roles the owner put on hold, by app_id prefix, each with his words. Only a role still to send is held;
//   an interview or a reply from the same employer stays in view (client.js isHeld). A stand-in until holds become
//   timeline events (Plan 014.5).
// - callKey: the key that calls Hax. Unset (root decision 15); read and unused.
// - appName: the name the window shows (017b S1). The only place it is set is the row's config, so a rename is one line
//   (owner, 2026-11-24: "we will rename the app later btw").
// - workspace: the folder Hax works in from the app: the campaign folder in Haxjobs, the sandbox copy in HaxjobsDev
//   (owner, 2026-12-07: "yes, write the real search through hj"). The column adds it as a workspace.
// - brand (Plan 017j S2): the Hax box and the HaxJobs logo, read once from `../brand/` and sent inline, so the rail, the
//   empty chat and the favicon need no route. Files the repo holds; a missing one is left out, never invented.
// Nothing here reads the campaign: the page reads it through haxjobs-data's route.
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const name = 'haxjobs-shell'
export const inject = ['webServer']
export const BRAND_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'brand')
export const BRAND_FILES = Object.freeze({ mark: 'hax-mascot.svg', logo: 'haxjobs-logo.svg', logoDark: 'haxjobs-logo-on-dark.svg' })

/** The brand SVGs as text, by role; only files that exist and look like an SVG. */
export function readBrand(dir = BRAND_DIR) {
  const out = {}
  for (const [role, file] of Object.entries(BRAND_FILES)) {
    try {
      const text = readFileSync(join(dir, file), 'utf8')
      if (/^\s*<svg[\s>]/.test(text) && !/<script/i.test(text)) out[role] = text
    } catch {}
  }
  return out
}
export const GLOBAL_NAME = '__HAXJOBS_CONFIG__'
export function apply(ctx, config = {}) {
  // Plan 029: the prototype's own fonts, served from this row so its CSS keeps the same faces without a CDN. Only the
  // bundled woff2 files answer, by name; no path from the request is joined to the folder.
  const fonts = join(dirname(fileURLToPath(import.meta.url)), 'app', 'fonts')
  ctx.effect(() => ctx.webServer.register({
    kind: 'prefix', path: '/haxjobs/fonts',
    handler: (req, res) => {
      const name = String(req.url ?? '').split('?')[0].split('/').pop() ?? ''
      if (!/^[a-z0-9-]+\.woff2$/.test(name)) { res.statusCode = 404; res.end('not found'); return }
      try {
        const body = readFileSync(join(fonts, name))
        res.statusCode = 200
        res.setHeader('content-type', 'font/woff2')
        res.setHeader('cache-control', 'public, max-age=86400')
        res.end(body)
      } catch { res.statusCode = 404; res.end('not found') }
    },
  }))
  const held = Array.isArray(config.held) ? config.held.filter((h) => h && typeof h.match === 'string' && h.match !== '') : []
  const callKey = typeof config.callKey === 'string' && config.callKey !== '' ? config.callKey : null
  const appName = typeof config.appName === 'string' && config.appName !== '' ? config.appName : null
  const workspace = typeof config.workspace === 'string' && config.workspace !== '' ? config.workspace : null
  const brand = readBrand()
  ctx.on('webserver/index-inject', (table) => {
    table.push({ kind: 'global', name: GLOBAL_NAME, value: { held, callKey, appName, workspace, brand } })
  })
}

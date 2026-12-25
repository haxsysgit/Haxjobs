// fork-build.mjs: builds one of HaxJobs' forks of a DSH client plugin (Plan 018) from its src/ into lib/client.js, in
// the shape DSH's page loads: one `window.__ModuleLoader__.load({ id, factory: require => ... })` call, with the modules
// the page shares (React, Cordis, slots, primitives, store, zod) taken from the page through `require`, and its CSS
// injected as one style tag. Each fork's build.mjs passes its own esbuild (pinned in its package.json) and the DSH
// packages its source imports; those are read from the DSH that HaxJobs runs on (dsh-app.mjs) into the fork's
// git-ignored .vendor/ with DSH's own binary, which can read its app.asar.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { dshFolder } from './dsh-app.mjs'

/** The page's shared modules: never bundled, taken through the loader's require, exactly as DSH's own build. */
export const SHARED = [
  'react', 'react/jsx-runtime', 'react-dom', 'zod',
  '@deepseek-ai/cordis', '@deepseek-ai/dsh-client-ui-slots', '@deepseek-ai/dsh-client-ui-primitives',
  '@deepseek-ai/dsh-client-store',
]

function vendor({ here, app, fromDsh }) {
  const VENDOR = join(here, '.vendor', 'node_modules')
  rmSync(join(here, '.vendor'), { recursive: true, force: true })
  mkdirSync(VENDOR, { recursive: true })
  const script = `
    const fs = require('fs'), p = require('path')
    const from = p.join(${JSON.stringify(app)}, 'resources', 'app.asar', 'node_modules')
    const to = ${JSON.stringify(VENDOR)}
    function cp(s, d) { fs.mkdirSync(d, { recursive: true }); for (const n of fs.readdirSync(s)) { if (n === 'node_modules' || n === 'src') continue; const f = p.join(s, n), t = p.join(d, n); if (fs.statSync(f).isDirectory()) cp(f, t); else fs.writeFileSync(t, fs.readFileSync(f)) } }
    const skip = new Set(${JSON.stringify(SHARED)}), seen = new Set(), queue = [...${JSON.stringify(fromDsh)}]
    while (queue.length) {
      const name = queue.shift(); if (seen.has(name) || skip.has(name)) continue; seen.add(name)
      const s = p.join(from, name); if (!fs.existsSync(s)) { console.error('build: not in DSH: ' + name); process.exit(3) }
      cp(s, p.join(to, name))
      const j = JSON.parse(fs.readFileSync(p.join(s, 'package.json'), 'utf8'))
      for (const d of Object.keys({ ...j.dependencies, ...j.peerDependencies })) if (fs.existsSync(p.join(from, d))) queue.push(d)
    }
    console.log('build: ' + seen.size + ' packages read from DSH')
  `
  execFileSync(join(app, 'dsh-desktop-next'), ['-e', script], { env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, stdio: 'inherit' })
  return VENDOR
}

/** Build the fork in `here` with the given esbuild `build` function. `define` adds build-time constants. */
export async function compileFork({ here, build, fromDsh, define = {}, outFile = join(here, 'lib', 'client.js') }) {
  const app = dshFolder()
  if (!existsSync(join(app, 'dsh-desktop-next'))) throw new Error(`build: DSH not found at ${app} (set DSH_APP)`)
  const PKG = JSON.parse(readFileSync(join(here, 'package.json'), 'utf8'))
  const VENDOR = vendor({ here, app, fromDsh })
  const result = await build({
    entryPoints: [join(here, 'src', 'client', 'index.ts')],
    bundle: true,
    write: false,
    outdir: join(here, '.out'),
    format: 'cjs',
    platform: 'browser',
    target: 'es2022',
    jsx: 'automatic',
    external: SHARED,
    nodePaths: [VENDOR, join(here, 'node_modules')],
    conditions: ['browser', 'import', 'default'],
    loader: { '.module.css': 'local-css', '.css': 'css' },
    define: { 'process.env.NODE_ENV': '"production"', ...define },
    legalComments: 'none',
    logLevel: 'warning',
  })
  const js = result.outputFiles.find((f) => f.path.endsWith('.js')).text
  const css = result.outputFiles.filter((f) => f.path.endsWith('.css')).map((f) => f.text).join('\n')
  const id = PKG.name
  const style = css.trim()
    ? `if(typeof document!=='undefined'&&!document.querySelector('style[data-plugin-css=${JSON.stringify(id)}]')){const tag=document.createElement('style');tag.dataset.plugin=${JSON.stringify(id)};tag.dataset.pluginCss=${JSON.stringify(id)};tag.textContent=${JSON.stringify(css)};document.head.appendChild(tag)}\n`
    : ''
  const out = `window.__ModuleLoader__.load({id:${JSON.stringify(id)},factory:require=>{var module={exports:{}};var exports=module.exports;\n${style}${js}\nreturn module.exports}});\n`
  mkdirSync(dirname(outFile), { recursive: true })
  writeFileSync(outFile, out)
  return { outFile, bytes: out.length, cssBytes: css.length }
}

/** Run as a fork's build script: build, then say what was written. */
export function main(url, opts) {
  compileFork(opts).then((r) => console.log(`built ${r.outFile} (${r.bytes} bytes, css ${r.cssBytes})`)).catch((e) => { console.error(e.message); process.exit(1) })
}

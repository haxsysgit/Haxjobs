#!/usr/bin/env node
// Plan 029 B1: the window's source is one file per page, and the module is built with the forks' pinned esbuild so
// framer-motion is bundled into it. React, react/jsx-runtime and react-dom stay `require` calls answered by DSH's page,
// never a second copy. The output is still one `window.__ModuleLoader__.load({ id, factory })` module with the same id.
// `--check` proves the built file is current. The motion runtime is created on first use, inside the factory, so the
// tests that only load the factory never initialise it.
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const HERE = dirname(fileURLToPath(import.meta.url))
export const FILES = ['parts.js', 'pages/rail.js', 'pages/roles.js', 'pages/people.js', 'pages/onboarding.js', 'pages/today.js', 'pages/search.js', 'pages/you.js', 'pages/work.js', 'pages/running.js', 'pages/profile.js', 'pages/views.js', 'pages/deck.js', 'pages/apply.js']
export const ID = '@local/dsh-haxjobs-shell'
/* The page's shared modules: never bundled, taken through the loader's require, exactly as DSH's own build. */
const SHARED = ['react', 'react/jsx-runtime', 'react-dom', 'react-dom/client']

/**
 * The two-halves wrapper: the module opens here, the page files are the factory's body, and pages/apply.js closes the
 * factory's returned plugin object (but not the factory).
 */
const OPEN = `window.__ModuleLoader__.load({\n  id: '${ID}',\n  factory(require) {\n`
const CLOSE = `  },\n})\n`

/** framer-motion as a CommonJS body, evaluated inside the factory so its React require is the factory's. */
async function motionBody() {
  const result = await build({
    absWorkingDir: HERE,
    stdin: { contents: "export * from 'framer-motion'\n", resolveDir: HERE, sourcefile: 'hax-motion.js', loader: 'js' },
    bundle: true,
    write: false,
    format: 'cjs',
    platform: 'browser',
    target: 'es2022',
    external: SHARED,
    nodePaths: [join(HERE, 'node_modules')],
    define: { 'process.env.NODE_ENV': '"production"' },
    legalComments: 'none',
    logLevel: 'silent',
  })
  return result.outputFiles[0].text
}

const LIB = `    // Plan 029 B1: framer-motion, bundled into this module, made once on first use.
    let __haxMotion = null
    function motionLib() {
      if (__haxMotion) return __haxMotion
      __haxMotion = (function (require) {
        var module = { exports: {} }
        var exports = module.exports
%s
        return module.exports
      })(require)
      return __haxMotion
    }
`

export async function source(dir = HERE) {
  return OPEN + LIB.replace('%s', await motionBody()) + FILES.map((f) => readFileSync(join(dir, f), 'utf8')).join('') + CLOSE
}
const built = join(HERE, 'client.js')
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const next = await source()
  if (process.argv.includes('--check')) {
    const now = readFileSync(built, 'utf8')
    if (now !== next) { console.error('haxjobs-shell: client.js is stale; run node harness/dsh/haxjobs/haxjobs-shell/build.mjs'); process.exit(1) }
    console.log('haxjobs-shell: client.js is current')
  } else {
    writeFileSync(built, next)
    console.log(`haxjobs-shell: built client.js from ${FILES.length} source files, ${(next.length / 1024).toFixed(0)} KiB with framer-motion`)
  }
}

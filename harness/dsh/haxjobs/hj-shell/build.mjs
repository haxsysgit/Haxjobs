#!/usr/bin/env node
// Plan 029: the window is the prototype's own React app, bundled into the one ModuleLoader module the page loads.
//
// The prototype (deliverables/029-the-app/prototype-react/src) is the source of the look and its components live in
// app/proto. The app's own entry is app/entry.jsx. esbuild reads JSX, bundles react-router-dom and inlines the CSS as
// text; React and react-dom stay `require` calls answered by DSH's page, exactly as DSH's own build. framer-motion is
// bundled once, inside the factory, and handed to the app through a small lazy facade, so the tests that only load the
// factory never initialise the motion runtime. GSAP is bundled for the active v3 motion. `--check` proves client.js is current.
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const HERE = dirname(fileURLToPath(import.meta.url))
export const ID = '@local/dsh-hj-shell'
/** The page's shared modules: never bundled, taken through the loader's require, exactly as DSH's own build. */
const SHARED = ['react', 'react/jsx-runtime', 'react-dom', 'react-dom/client']
const FONT_BASE = '/haxjobs/fonts/'

/** CSS is a string the app puts in a style tag; fonts are served by the host half from /haxjobs/fonts. */
const cssText = {
  name: 'css-text',
  setup(b) {
    b.onLoad({ filter: /\.css$/ }, async (args) => {
      let text = readFileSync(args.path, 'utf8')
      // The prototype's font CSS names its files beside itself; the page asks the host half for them.
      text = text.replace(/url\('([^']+\.woff2)'\)/g, (_m, file) => `url('${FONT_BASE}${file}')`)
      return { contents: `module.exports = ${JSON.stringify(text)}`, loader: 'js' }
    })
  },
}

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

/** The app's own tree as one CommonJS body; framer-motion is a require the wrapper answers from motionLib. */
async function appBody() {
  const result = await build({
    absWorkingDir: HERE,
    entryPoints: [join(HERE, 'app', 'entry.jsx')],
    bundle: true,
    write: false,
    format: 'cjs',
    platform: 'browser',
    target: 'es2022',
    external: [...SHARED, 'framer-motion'],
    nodePaths: [join(HERE, 'node_modules')],
    // The mascot's Blender export is inlined as bytes: no extra host route, and the built client is self-contained.
    loader: { '.js': 'jsx', '.jsx': 'jsx', '.glb': 'binary' },
    plugins: [cssText],
    define: { 'process.env.NODE_ENV': '"production"' },
    legalComments: 'none',
    logLevel: 'silent',
  })
  return result.outputFiles[0].text
}

const OPEN = `window.__ModuleLoader__.load({\n  id: '${ID}',\n  factory(require) {\n`
const CLOSE = `  },\n})\n`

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
    // The app imports framer-motion; its exports must not be made until a component renders, because the tests load
    // this factory with a stand-in React that has no motion runtime.
    function haxRequire(name) {
      if (name === 'framer-motion') {
        return new Proxy({ __esModule: true }, {
          get(target, key) {
            if (key === '__esModule') return true
            return motionLib()[key]
          },
        })
      }
      return require(name)
    }
`

export async function source(dir = HERE) {
  const motion = await motionBody()
  const app = await appBody()
  return OPEN
    + LIB.replace('%s', motion)
    + `    var __haxModule = { exports: {} }\n`
    + `    ;(function (require, module, exports) {\n${app}\n    })(haxRequire, __haxModule, __haxModule.exports)\n`
    + `    return __haxModule.exports.default || __haxModule.exports\n`
    + CLOSE
}

const built = join(HERE, 'client.js')
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const next = await source()
  if (process.argv.includes('--check')) {
    const now = readFileSync(built, 'utf8')
    if (now !== next) { console.error('hj-shell: client.js is stale; run node harness/dsh/haxjobs/hj-shell/build.mjs'); process.exit(1) }
    console.log('hj-shell: client.js is current')
  } else {
    writeFileSync(built, next)
    console.log(`hj-shell: built client.js, ${(next.length / 1024).toFixed(0)} KiB with framer-motion, GSAP and the prototype's React tree`)
  }
}

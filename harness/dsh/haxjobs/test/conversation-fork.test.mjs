// Plan 018 slice 3: HaxJobs' fork of DSH's conversation plugin (harness/dsh/haxjobs-conversation) is what the web
// bundle loads, registers under its own package name, and takes from the page only the modules DSH's build shares.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'

const DSH = join(import.meta.dirname, '..', '..')
const FORK = join(DSH, 'haxjobs-conversation')
const pkg = JSON.parse(readFileSync(join(FORK, 'package.json'), 'utf8'))
const SHARED = ['react', 'react/jsx-runtime', 'react-dom', 'zod', '@deepseek-ai/cordis', '@deepseek-ai/dsh-client-ui-slots',
  '@deepseek-ai/dsh-client-ui-primitives', '@deepseek-ai/dsh-client-store']

test('the web bundle loads the fork in the ui-conversation row', () => {
  const yml = readFileSync(join(DSH, 'haxjobs-web', 'cordis.patch.yml'), 'utf8')
  assert.match(yml, /- id: ui-conversation\n\s+name: '@local\/dsh-haxjobs-conversation'/)
  assert.doesNotMatch(yml, /name: '@deepseek-ai\/dsh-client-ui-conversation'/)
})

test('the built client registers under the package name and requires only the shared modules', () => {
  const file = join(FORK, 'lib', 'client.js')
  assert.ok(existsSync(file), 'run npm run build in harness/dsh/haxjobs-conversation')
  const src = readFileSync(file, 'utf8')
  let got
  const window = { __ModuleLoader__: { load: (o) => { got = o } } }
  new Function('window', src)(window)
  assert.equal(got.id, pkg.name)
  assert.equal(typeof got.factory, 'function')
  const required = new Set([...src.matchAll(/require\("([^"]+)"\)/g)].map((m) => m[1]))
  for (const r of required) assert.ok(SHARED.includes(r), `unexpected require ${r}`)
})

test('the host half and the package keep DSH\'s client contract', () => {
  assert.equal(pkg.exports['./client'], './lib/client.js')
  assert.equal(pkg.dsh.client.platform, 'web')
  assert.ok(pkg.dsh.client.inject.includes('@deepseek-ai/dsh-api-session-controller'))
  assert.ok(existsSync(join(FORK, 'src', 'client', 'index.ts')), 'the source the fork builds from')
  assert.equal(pkg.devDependencies.lexical, '0.49.0')
})

// Plan 018 slice 4: the composer, the empty chat and the brand are the fork's own, with no override left in the shell.
const SKELETON = join(FORK, 'src', 'client', 'skeleton')
async function composerModule() {
  const { build } = await import(join(FORK, 'node_modules', 'esbuild', 'lib', 'main.js'))
  const out = await build({
    entryPoints: [join(SKELETON, 'HaxComposer.tsx')], bundle: true, write: false, format: 'cjs', platform: 'node',
    jsx: 'automatic', external: ['react', 'react/jsx-runtime'], loader: { '.module.css': 'local-css' }, outdir: '/tmp/x', logLevel: 'silent',
  })
  const module = { exports: {} }
  const stub = { useState: (v) => [v, () => {}], useRef: () => ({ current: null }), useEffect: () => {} }
  new Function('module', 'exports', 'require', out.outputFiles.find((f) => f.path.endsWith('.js')).text)(module, module.exports, (n) => n.startsWith('react') ? { ...stub, jsx: () => null, jsxs: () => null } : {})
  return module.exports
}

test('slice 4: a draft sends only when it has words and the bar is neither disabled nor blocked', async () => {
  const { composerReady } = await composerModule()
  assert.equal(composerReady(''), false)
  assert.equal(composerReady('   '), false)
  assert.equal(composerReady('hello'), true)
  assert.equal(composerReady('hello', { disabled: true }), false)
  assert.equal(composerReady('hello', { blocked: { reason: 'Wait' } }), false)
})

test('slice 4: the empty chat hands its first message to the app in one event, and says so when nothing answers', async () => {
  const { startChat, START_CHAT_EVENT } = await composerModule()
  assert.equal(START_CHAT_EVENT, 'haxjobs:start-chat')
  const target = new EventTarget()
  await assert.rejects(startChat('hi', target), /Open a chat with Hax first/)
  target.addEventListener(START_CHAT_EVENT, (e) => e.detail.respond(Promise.resolve({ sessionId: 's1', text: e.detail.text })))
  assert.deepEqual(await startChat('hello', target), { sessionId: 's1', text: 'hello' })
})

test('slice 4: the fork registers the composer, keeps the box usable in the empty chat, and drops DSH\'s hero parts', () => {
  const apply = readFileSync(join(FORK, 'src', 'client', 'apply.ts'), 'utf8')
  assert.match(apply, /\}, HaxComposer\)/)
  assert.doesNotMatch(apply, /\}, InputBar\)/)
  const comp = readFileSync(join(SKELETON, 'HaxComposer.tsx'), 'utf8')
  assert.match(comp, /const off = sessionId \? Boolean\(disabled\) : false/)
  assert.match(comp, /placeholder="Tell Hax what you need"/)
  const hero = readFileSync(join(SKELETON, 'EmptyHero.tsx'), 'utf8')
  const shell = hero.slice(hero.indexOf('export function HeroShell('))
  assert.doesNotMatch(shell, /titleGroup|previewBadge|HeroFish/)
  const content = readFileSync(join(SKELETON, 'ConversationContent.tsx'), 'utf8')
  assert.doesNotMatch(content, /\{hero && heroWorkspaceRow\}/)
  const web = readFileSync(join(DSH, 'haxjobs-web', 'cordis.patch.yml'), 'utf8')
  assert.doesNotMatch(web, /name: '@deepseek-ai\/dsh-client-ui-brand-official'/)
})

// Plan 018, the last overrides; Plan 029 B1 moved the colours: the fork keeps the reading feel and the shell owns the
// theme layer (five skins mapped onto DSH's aliases), so a registered theme cannot be overridden by a fork stylesheet.
test('the fork keeps the reading chrome, and the shell owns the colours for DSH\'s chrome', () => {
  const css = readFileSync(join(FORK, 'src', 'client', 'haxjobs-theme.css'), 'utf8')
  assert.doesNotMatch(css, /--dsw-alias-bg-base:#/, 'the fork no longer hardcodes the palette')
  assert.match(css, /data-chat-flow-kind="assistant"/, 'Hax\'s messages still read like a letter')
  assert.match(readFileSync(join(FORK, 'src', 'client', 'index.ts'), 'utf8'), /^import '\.\/haxjobs-theme\.css'/)
  assert.match(readFileSync(join(FORK, 'lib', 'client.js'), 'utf8'), /data-chat-flow-kind.assistant/)
  const composer = readFileSync(join(FORK, 'src', 'client', 'skeleton', 'HaxComposer.module.css'), 'utf8')
  assert.match(composer, /--accent: var\(--dsw-alias-brand-primary/, 'the composer takes the theme accent')
  const shell = readFileSync(join(DSH, 'haxjobs', 'haxjobs-shell', 'client.js'), 'utf8')
  assert.match(shell, /--bg: #f6f5f1/, 'the shell carries the prototype\'s light palette')
  assert.match(shell, /--accent: #1c9ce5/, 'the shell carries the logo blue as the one accent')
  assert.match(shell, /data-skin/, 'Appearance\'s skins are wired into the app')
})

test('the layout fork titles the window HaxJobs and the shell keeps no title watcher or sidebar priority', () => {
  const LAYOUT = join(DSH, 'haxjobs-layout')
  const lpkg = JSON.parse(readFileSync(join(LAYOUT, 'package.json'), 'utf8'))
  assert.equal(lpkg.name, '@local/dsh-haxjobs-layout')
  assert.equal(lpkg.devDependencies.esbuild, '0.28.2')
  const src = readFileSync(join(LAYOUT, 'lib', 'client.js'), 'utf8')
  let got
  new Function('window', src)({ __ModuleLoader__: { load: (o) => { got = o } } })
  assert.equal(got.id, lpkg.name)
  for (const m of src.matchAll(/require\("([^"]+)"\)/g)) assert.ok(SHARED.includes(m[1]), `unexpected require ${m[1]}`)
  assert.match(src, /const productTitle = "HaxJobs"/)
  assert.doesNotMatch(src, /DeepSeek Harness/)
  const web = readFileSync(join(DSH, 'haxjobs-web', 'cordis.patch.yml'), 'utf8')
  assert.match(web, /- id: ui-layout\n\s+name: '@local\/dsh-haxjobs-layout'/)
  assert.doesNotMatch(web, /- id: ui-sidebar\n/)
  const shell = readFileSync(join(DSH, 'haxjobs', 'haxjobs-shell', 'client.js'), 'utf8')
  assert.doesNotMatch(shell, /keepTitle|MutationObserver|priority: -1/)
})

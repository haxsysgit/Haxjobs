#!/usr/bin/env node
// Plan 046: one palette. `app/v3/themes.js` holds every HaxJobs colour. The theme blocks at the top of the page, dialog
// and conversation stylesheets (what shows before the app has set a theme on the document) are written from it, and no
// other stylesheet rule may type a colour in.
//
//   node harness/dsh/haxjobs/hj-shell/tokens/check-palettes.mjs            check; exits 1 on any problem
//   node harness/dsh/haxjobs/hj-shell/tokens/check-palettes.mjs --write    rewrite the generated blocks, then check
//   add --json for the problems as data, and --app <dir> to read another copy of hj-shell/app (the tests do)
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const args = process.argv.slice(2)
const APP = args.includes('--app') ? resolve(args[args.indexOf('--app') + 1]) : join(HERE, '..', 'app')
const { themeVars, themeOf, FIXED, THEME_IDS, DEFAULT_THEME, normaliseTheme } = await import(pathToFileURL(join(APP, 'v3', 'themes.js')).href)

const START = '/* themes:start. Written from v3/themes.js by `node tokens/check-palettes.mjs --write`. Do not edit by hand. */'
const END = '/* themes:end */'

// What a stylesheet reads from the theme. Each name is a key of themeVars().
const names = (list) => list.trim().split(/\s+/).map((n) => `--${n}`)
const PAGE = names(`paper paper-2 paper-3 card ink ink-2 ink-3 rule rule-2 wash line rail rail-2 rail-ink rail-muted rail-rule
  blue action action-hover on-action blue-ink blue-wash red red-wash green green-wash amber amber-wash
  raw-bg raw-ink raw-rule shadow on-ink scrim danger selected page`)
const DIALOG = names(`paper paper-2 paper-3 card ink ink-2 ink-3 rule rule-2 wash selected action action-hover on-action
  blue blue-ink blue-wash red green amber danger scrim`)
const TALK = names(`paper paper-2 paper-3 card ink ink-2 ink-3 rule rule-2 wash blue action action-hover on-action
  blue-ink blue-wash red green amber shadow`)
const BRAND = Object.keys(FIXED).filter((n) => n.startsWith('--mark-'))

// Before a theme is set: light is what a stored 'light' means, dark is what a stored 'dark' means.
const LIGHT = normaliseTheme('light')
const DARK = DEFAULT_THEME

/** For each stylesheet: the rules its generated block holds. */
export const FILES = {
  'v3/v3.css': [
    { selector: '.hj3', theme: LIGHT, names: [...PAGE, ...Object.keys(FIXED)], scheme: true },
    { selector: ".hj3[data-theme='dark']", theme: DARK, names: PAGE, scheme: true },
    ...THEME_IDS.map((id) => ({ selector: `.hj3[data-hj-theme='${id}']`, theme: id, names: PAGE, scheme: true })),
  ],
  'v3/settings.css': [
    { selector: '.hjs-scrim', theme: DARK, names: DIALOG },
    { selector: ".hjs-scrim[data-theme='light']", theme: LIGHT, names: DIALOG },
    ...THEME_IDS.map((id) => ({ selector: `.hjs-scrim[data-hj-theme='${id}']`, theme: id, names: DIALOG })),
  ],
  'v3/chat.css': [
    { selector: 'html.hax-conversation', theme: LIGHT, names: [...TALK, ...BRAND], scheme: true },
    { selector: "html.hax-conversation[data-ds-theme-source='dark'],\nhtml.hax-conversation:has(body[data-ds-dark-theme])", theme: DARK, names: TALK, scheme: true },
  ],
}

// Stylesheets written as text inside a script file.
const IN_SCRIPTS = ['Place.jsx', 'v3/Rail.jsx']

export function render(file) {
  const rules = FILES[file].map(({ selector, theme, names: wanted, scheme }) => {
    const vars = themeVars(theme)
    const lines = []
    let line = ''
    for (const name of wanted) {
      if (vars[name] === undefined) throw new Error(`themes.js has no ${name}`)
      const decl = `${name}: ${vars[name]};`
      if (line && line.length + decl.length > 114) { lines.push(line); line = '' }
      line = line ? `${line} ${decl}` : decl
    }
    lines.push(scheme ? `${line} color-scheme: ${themeOf(theme).scheme};` : line)
    return `${selector} {\n${lines.map((l) => `  ${l}`).join('\n')}\n}`
  })
  return `${START}\n${rules.join('\n')}\n${END}`
}

function span(src) {
  const from = src.indexOf(START)
  const to = src.indexOf(END)
  return from < 0 || to < from ? null : [from, to + END.length]
}

const read = (f) => readFileSync(join(APP, f), 'utf8')
export const stylesheets = () => [
  ...readdirSync(APP).filter((f) => f.endsWith('.css')),
  ...readdirSync(join(APP, 'v3')).filter((f) => f.endsWith('.css')).map((f) => `v3/${f}`),
].sort()

// A colour typed in as a value. A mask is a cut-out, not a colour. A shadow may be a near-black tint; a coloured glow
// must come from a token. Black and white may be mixed into a theme colour for a highlight.
const COLOUR = /#[0-9a-f]{3,8}(?![\w-])|\b(?:rgba?|hsla?|oklch|oklab)\([^()]*\)|(?<![\w-])(?:white|black)(?![\w-])/gi
const MASK_PROPS = /^(?:-webkit-)?(?:mask|mask-image)$/
const SHADOW_PROPS = /^(?:box-shadow|text-shadow|filter)$/
/** black, or an rgb() whose three parts are all near black */
const darkTint = (colour) => /^(?:black|#000|#000000)$/i.test(colour) || (/^rgba?\(/i.test(colour) && colour.match(/[\d.]+/g).slice(0, 3).every((n) => Number(n) <= 40))
const PURE = /^(?:#fff|#ffffff|#000|#000000|white|black)$/i

/** The declarations of a stylesheet, each with the line it starts on. Comments are blanked, brackets are respected. */
function declarations(css) {
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
  const out = []
  let start = 0, depth = 0, quote = ''
  for (let i = 0; i <= clean.length; i++) {
    const c = clean[i]
    if (quote) { if (c === quote) quote = ''; continue }
    if (c === "'" || c === '"') { quote = c; continue }
    if (c === '(') depth++
    else if (c === ')') depth--
    if (depth > 0 || !(c === '{' || c === '}' || c === ';' || c === undefined)) continue
    const chunk = clean.slice(start, i)
    const at = chunk.indexOf(':')
    if (c !== '{' && at > 0) {
      const lead = chunk.length - chunk.trimStart().length
      out.push({ prop: chunk.slice(0, at).trim(), value: chunk.slice(at + 1).trim(), line: clean.slice(0, start + lead).split('\n').length })
    }
    start = i + 1
  }
  return out
}

/** Remove the bracketed call that opens at each match of `name(`, so what is left can be searched. */
function without(value, name) {
  let out = value
  for (let at = out.indexOf(`${name}(`); at >= 0; at = out.indexOf(`${name}(`)) {
    let depth = 0, i = at + name.length
    for (; i < out.length; i++) {
      if (out[i] === '(') depth++
      else if (out[i] === ')' && --depth === 0) break
    }
    out = out.slice(0, at) + out.slice(i + 1)
  }
  return out
}

export function typedColours(css) {
  const found = []
  for (const d of declarations(css)) {
    if (MASK_PROPS.test(d.prop)) continue
    const searched = without(d.value, 'url')
    const mixed = []
    let rest = searched
    for (let at = rest.indexOf('color-mix('); at >= 0; at = rest.indexOf('color-mix(')) {
      const kept = without(rest.slice(at), 'color-mix')
      mixed.push(rest.slice(at, rest.length - kept.length))
      rest = rest.slice(0, at) + kept
    }
    const hits = [...(rest.match(COLOUR) ?? []), ...mixed.flatMap((m) => (m.match(COLOUR) ?? []).filter((h) => !PURE.test(h)))]
    for (const colour of hits) {
      if (SHADOW_PROPS.test(d.prop) && darkTint(colour)) continue
      found.push({ line: d.line, prop: d.prop, colour })
    }
  }
  return found
}

const tokensIn = (block) => {
  const out = {}
  let selector = ''
  for (const line of block.split('\n')) {
    if (/\{\s*$/.test(line)) selector = line.replace(/\s*\{\s*$/, '')
    for (const m of line.matchAll(/(--[a-z0-9-]+):\s*([^;]+);/g)) out[`${selector} ${m[1]}`] = m[2].trim()
  }
  return out
}

export function check({ write = false } = {}) {
  const problems = []
  for (const file of Object.keys(FILES)) {
    let src = read(file)
    const at = span(src)
    if (!at) { problems.push({ file, what: 'no generated block (the two themes: marker lines are missing)' }); continue }
    const want = render(file)
    const have = src.slice(...at)
    if (have === want) continue
    if (write) { writeFileSync(join(APP, file), src.slice(0, at[0]) + want + src.slice(at[1])); continue }
    const a = tokensIn(have), b = tokensIn(want)
    const diffs = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => a[k] !== b[k])
    if (!diffs.length) problems.push({ file, what: 'the generated block was edited by hand; run --write' })
    for (const k of diffs) problems.push({ file, what: `${k}: ${a[k] ?? 'missing'}, themes.js says ${b[k] ?? 'no such token'}` })
  }
  for (const file of [...stylesheets(), ...IN_SCRIPTS]) {
    let css = read(file)
    if (file.endsWith('.jsx')) {
      // Keep the line numbers: blank everything that is not inside a stylesheet string.
      const keep = [...css.matchAll(/const [A-Z_]*CSS[A-Z_]* = `([^`]*)`/g)].map((m) => [m.index + m[0].indexOf('`') + 1, m[1].length])
      let only = css.replace(/[^\n]/g, ' ')
      for (const [from, length] of keep) only = only.slice(0, from) + css.slice(from, from + length) + only.slice(from + length)
      css = only
    } else {
      const at = span(css)
      if (at) css = css.slice(0, at[0]) + css.slice(...at).replace(/[^\n]/g, ' ') + css.slice(at[1])
    }
    for (const h of typedColours(css)) problems.push({ file, line: h.line, what: `${h.prop}: ${h.colour} is typed in; use a token from v3/themes.js` })
  }
  return problems
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const problems = check({ write: args.includes('--write') })
  if (args.includes('--json')) console.log(JSON.stringify(problems, null, 2))
  else {
    for (const p of problems) console.log(`${p.file}${p.line ? `:${p.line}` : ''}  ${p.what}`)
    console.log(problems.length ? `\n${problems.length} problem(s)` : `\nOne palette: ${Object.keys(FILES).length} generated blocks match themes.js and ${stylesheets().length + IN_SCRIPTS.length} stylesheets type no colour in.`)
  }
  process.exit(problems.length ? 1 : 0)
}

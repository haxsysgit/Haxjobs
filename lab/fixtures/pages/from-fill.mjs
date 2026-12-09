// Plan 022 slice 3: a recorded page from a fill record. Only the questions' labels and kinds are copied; no value, no
// email address, no answer ever reaches the page. Values stay empty so a scenario fills them itself.
//
//   node lab/fixtures/pages/from-fill.mjs <fill.json> --platform <platform> --name <name> --match <host-glob/path>
//
// The match is the page index's pattern (Plan 023's host glob plus a path prefix); it is added to pages.json beside the
// page. Generate a page once, read it, commit it.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const INDEX = join(HERE, 'pages.json')

/** The role and props one fill-record field gets in the accessibility tree. */
export function elementFor(field, i) {
  const label = String(field.label ?? field.name ?? `Field ${i + 1}`)
  const ref = `f${i}`
  const kind = String(field.kind ?? 'text')
  if (kind === 'file') return { ref, role: 'button', name: label, props: { file: true } }
  if (kind === 'checkbox') return { ref, role: 'checkbox', name: label, props: { checked: false } }
  if (kind === 'choice') return { ref, role: 'combobox', name: label, props: {} }
  if (kind === 'yes_no') {
    return {
      ref, role: 'radiogroup', name: label, props: {},
      children: [
        { ref: `${ref}a`, role: 'radio', name: 'Yes', props: { checked: false } },
        { ref: `${ref}b`, role: 'radio', name: 'No', props: { checked: false } },
      ],
    }
  }
  if (kind === 'textarea') return { ref, role: 'textbox', name: label, props: { multiline: true, value: '' } }
  return { ref, role: 'textbox', name: label, props: { value: '' } }
}

/** The whole recorded page for one fill record. */
export function pageFromFill(fill) {
  if (!fill?.url) throw new Error('from-fill: the fill record names no url')
  const title = String(fill.page_title ?? 'Application')
  const fields = Array.isArray(fill.fields) ? fill.fields : []
  return {
    url: String(fill.url),
    title,
    root: {
      ref: 'root',
      role: 'RootWebArea',
      name: title,
      props: { url: String(fill.url) },
      children: [
        { ref: 'h1', role: 'heading', name: title, props: { level: 1 } },
        ...fields.map(elementFor),
        { ref: 'submit', role: 'button', name: 'Submit', props: {} },
      ],
    },
  }
}

/** Writes the page file and adds or replaces its entry in pages.json. */
export function writePage({ fill, platform, name, match }) {
  if (!platform || !name) throw new Error('from-fill: --platform and --name are needed')
  const page = pageFromFill(fill)
  const dir = join(HERE, platform)
  mkdirSync(dir, { recursive: true })
  const rel = `${platform}/${name}.json`
  writeFileSync(join(dir, `${name}.json`), `${JSON.stringify(page, null, 2)}\n`)
  const index = existsSync(INDEX) ? JSON.parse(readFileSync(INDEX, 'utf8')) : { pages: [] }
  index.pages = (index.pages ?? []).filter((p) => p.file !== rel)
  index.pages.push({ match: match ?? `${new URL(page.url).hostname}${new URL(page.url).pathname}`, file: rel })
  writeFileSync(INDEX, `${JSON.stringify(index, null, 2)}\n`)
  return { file: join(dir, `${name}.json`), rel, match: index.pages.find((p) => p.file === rel).match }
}

function main(argv) {
  const pos = []
  const opt = {}
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (!a.startsWith('--')) { pos.push(a); continue }
    opt[a.slice(2)] = argv[++i]
  }
  if (!pos[0]) {
    console.error('usage: node lab/fixtures/pages/from-fill.mjs <fill.json> --platform <p> --name <n> [--match <host/path>]')
    process.exit(2)
  }
  const fill = JSON.parse(readFileSync(resolve(pos[0]), 'utf8'))
  const out = writePage({ fill, platform: opt.platform, name: opt.name, match: opt.match })
  console.log(`${out.rel} (match ${out.match})`)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2))

#!/usr/bin/env node
// rules-check: prove that a rules split lost nothing (HaxJobs Plan 007, slice 4).
//
//   node campaign/bin/rules-check.mjs --before <old AGENTS.md> --after <file> [<file> ...]
//
// Every non-blank, non-heading line outside a fenced code block is a rule line. The check
// normalises whitespace, then asks of every rule line in the old file: does it appear exactly
// once across the new files? A line found twice is a duplicate, a line found nowhere is lost.
// New lines in the new files are listed as additions; they are allowed and not a failure.
//
// Exit codes: 0 every old rule line found exactly once, 1 missing or duplicated, 2 usage.
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs'
import { basename, resolve, join } from 'node:path'
import { fileURLToPath } from 'node:url'

/** The rule lines of a file: { line, text }, whitespace-normalised, code blocks skipped. */
export function ruleLines(source) {
  const out = []
  let fence = false
  const rows = String(source).replace(/^\uFEFF/, '').split(/\r?\n/)
  for (let index = 0; index < rows.length; index += 1) {
    const line = rows[index].trim()
    if (/^```/.test(line)) { fence = !fence; continue }
    if (fence) continue
    if (line === '') continue
    if (/^#{1,6}\s/.test(line)) continue
    if (/^-{3,}$/.test(line)) continue
    out.push({ line: index + 1, text: line.replace(/\s+/g, ' ') })
  }
  return out
}

const counts = (entries) => {
  const map = new Map()
  for (const entry of entries) {
    const row = map.get(entry.text) ?? { text: entry.text, count: 0, where: [] }
    row.count += 1
    row.where.push(`${entry.file}:${entry.line}`)
    map.set(entry.text, row)
  }
  return map
}

/**
 * Compares the old file with the new ones.
 * `after` is [{ file, text }]. `amendments` is [{ old, new, why }]: an owner-approved rewrite,
 * where the old line may be gone if its replacement appears exactly once.
 * Returns every old rule line with its count, plus new lines.
 */
export function compare(beforeText, afterFiles, amendments = []) {
  const before = ruleLines(beforeText)
  const after = afterFiles.flatMap(({ file, text }) => ruleLines(text).map((entry) => ({ ...entry, file })))
  const beforeCount = counts(before)
  const afterCount = counts(after)
  const oldDuplicates = [...beforeCount.values()].filter((row) => row.count > 1)
  const found = []
  const missing = []
  const duplicated = []
  const amended = []
  const unmatchedAmendments = []
  for (const row of beforeCount.values()) {
    const hit = afterCount.get(row.text)
    if (!hit) missing.push(row.text)
    else if (hit.count > 1) duplicated.push({ text: row.text, count: hit.count, where: hit.where })
    else found.push({ text: row.text, where: hit.where[0] })
  }
  for (const change of amendments) {
    const oldText = String(change.old ?? '').replace(/\s+/g, ' ').trim()
    const newText = String(change.new ?? '').replace(/\s+/g, ' ').trim()
    const at = missing.indexOf(oldText)
    const hit = afterCount.get(newText)
    if (at === -1) { unmatchedAmendments.push({ ...change, why: 'the old line was not missing (already present or empty)' }); continue }
    if (!hit || hit.count !== 1) { unmatchedAmendments.push({ ...change, why: `the replacement line is not present exactly once (${hit?.count ?? 0})` }); continue }
    missing.splice(at, 1)
    amended.push({ old: oldText, new: newText, why: change.why ?? '' })
  }
  const oldTexts = new Set(beforeCount.keys())
  const newLines = after.filter((entry) => !oldTexts.has(entry.text))
  return {
    before: before.length,
    after: after.length,
    found,
    missing,
    duplicated,
    amended,
    unmatchedAmendments,
    oldDuplicates,
    newLines,
    ok: missing.length === 0 && duplicated.length === 0 && unmatchedAmendments.length === 0,
  }
}

/**
 * Plan 013.5 C: one home per rule. `registry` is campaign/rules-homes.json: the rule files to scan, and for each rule
 * its home, the words that show it (`match`, a regular expression), the words that count as pointing home
 * (`pointers`), and for a rule that holds a number, the home's `value` (a paragraph that marks itself as history by
 * `history` is left alone). A rule with `allowed` is drift only where its words appear without those words (a floor
 * that is said to be gone is fine). `read(file)` gives a file's text or null. A finding names the rule, the file, the
 * line and why.
 */
export function drift(registry, read) {
  const findings = []
  const files = expand(registry.files ?? [], read)
  for (const rule of registry.rules ?? []) {
    const re = new RegExp(rule.match, 'gi')
    for (const file of files) {
      if (file === rule.home) continue
      const text = read(file)
      if (text == null) continue
      const paras = paragraphs(text)
      for (const p of paras) {
        const hits = [...p.text.matchAll(re)]
        if (!hits.length) continue
        if (rule.allowed && new RegExp(rule.allowed, 'i').test(p.text)) continue
        const pointed = (rule.pointers ?? []).some((x) => p.text.includes(x))
        if (rule.value !== undefined) {
          if (rule.history && new RegExp(rule.history, 'i').test(p.text)) continue
          const wrong = hits.map((h) => h.slice(1).find((g) => g !== undefined)).filter((n) => n !== undefined && Number(n) !== Number(rule.value))
          if (wrong.length) { findings.push({ rule: rule.id, file, line: p.line, why: `a different number: ${wrong.join(', ')} where the home (${rule.home}) says ${rule.value}`, text: p.text.slice(0, 160) }); continue }
        }
        if (!pointed) findings.push({ rule: rule.id, file, line: p.line, why: `no pointer to its home: ${rule.home}${rule.section ? `, ${rule.section}` : ''}`, text: p.text.slice(0, 160) })
      }
    }
  }
  return { files: files.length, rules: (registry.rules ?? []).length, findings, ok: findings.length === 0 }
}

/** Paragraphs (runs of non-blank lines, list items each their own) with the line each starts on; fenced code is skipped. */
function paragraphs(text) {
  const out = []
  let cur = null, fence = false, front = /^---\s*$/.test(String(text).split(/\r?\n/)[0] ?? '')
  String(text).split(/\r?\n/).forEach((l, i) => {
    if (front) { if (i > 0 && /^---\s*$/.test(l)) front = false; return } // a skill's front matter is its summary, not a rule
    if (/^\s*```/.test(l)) { fence = !fence; cur = null; return }
    if (fence || !l.trim()) { cur = null; return }
    if (!cur || /^\s*(?:[-*]|\d+\.)\s/.test(l) && !/^\s{2,}/.test(l) || /^#/.test(l)) { cur = { line: i + 1, text: l.trim() }; out.push(cur) } else cur.text += ' ' + l.trim()
  })
  return out
}

/** The registry's file list with `dir/*\/NAME` globs expanded, through `read.list` when given. */
function expand(list, read) {
  const out = []
  for (const f of list) {
    const m = f.match(/^(.*)\/\*\/([^/]+)$/)
    if (!m) { out.push(f); continue }
    for (const d of (read.list?.(m[1]) ?? [])) out.push(`${m[1]}/${d}/${m[2]}`)
  }
  return out
}

/** A reader over a folder, for drift(): text or null, and list(dir) for the globs. */
export function readFrom(root) {
  const read = (f) => { const p = join(root, f); return existsSync(p) ? readFileSync(p, 'utf8') : null }
  read.list = (dir) => { const p = join(root, dir); return existsSync(p) ? readdirSync(p).sort() : [] }
  return read
}

function mainDrift(argv, log) {
  const root = resolve(fileURLToPath(import.meta.url), '..', '..', '..')
  const registry = JSON.parse(readFileSync(join(root, 'campaign', 'rules-homes.json'), 'utf8'))
  const r = drift(registry, readFrom(root))
  if (argv.includes('--json')) { log(JSON.stringify(r, null, 2)); return r.ok ? 0 : 1 }
  log(`Rule homes: ${r.rules} rules over ${r.files} files, ${r.findings.length} drifted.`)
  for (const f of r.findings) log(`  ${f.file}:${f.line} [${f.rule}] ${f.why}\n      ${f.text}`)
  return r.ok ? 0 : 1
}

const usage = () => {
  console.error('usage: node campaign/bin/rules-check.mjs --before <old file> --after <file> [<file> ...] [--amend <json file>] [--out <file>] [--json]\n       node campaign/bin/rules-check.mjs --drift [--json]   (Plan 013.5 C: copies of a rule outside its home)')
  process.exit(2)
}

export function main(argv = process.argv.slice(2), { log = console.log } = {}) {
  if (argv.includes('--drift')) return mainDrift(argv, log)
  const beforeAt = argv.indexOf('--before')
  const afterAt = argv.indexOf('--after')
  if (beforeAt === -1 || afterAt === -1 || !argv[beforeAt + 1]) usage()
  const beforeFile = argv[beforeAt + 1]
  const outAt = argv.indexOf('--out')
  const outFile = outAt !== -1 && argv[outAt + 1] ? argv[outAt + 1] : null
  const amendAt = argv.indexOf('--amend')
  const amendFile = amendAt !== -1 && argv[amendAt + 1] ? argv[amendAt + 1] : null
  // The after list ends at --out, --amend or --json; their values are not input files.
  const stops = [outAt, amendAt, argv.indexOf('--json')].filter((i) => i > afterAt).sort((a, b) => a - b)
  const afterFiles = argv.slice(afterAt + 1, stops[0] ?? argv.length).filter((a) => !a.startsWith('--'))
  if (!afterFiles.length) usage()
  let result
  try {
    const amendments = amendFile ? JSON.parse(readFileSync(amendFile, 'utf8')) : []
    if (!Array.isArray(amendments)) throw new Error(`${amendFile} must hold a JSON array`)
    result = compare(readFileSync(beforeFile, 'utf8'), afterFiles.map((file) => ({ file, text: readFileSync(file, 'utf8') })), amendments)
  } catch (err) {
    console.error(`rules-check: ${err.message}`)
    return 2
  }
  if (argv.includes('--json')) {
    const json = JSON.stringify({ before: beforeFile, after: afterFiles, ...result }, null, 2) + '\n'
    if (outFile) writeFileSync(outFile, json, 'utf8')
    log(json.trimEnd())
    return result.ok ? 0 : 1
  }
  const lines = []
  const names = afterFiles.map((f) => basename(f)).join(', ')
  lines.push(`Rules check: ${result.before} rule lines before (${basename(beforeFile)}), ${result.after} after (${names}).`)
  lines.push(`  found exactly once: ${result.found.length}`)
  lines.push(`  missing: ${result.missing.length}`)
  lines.push(`  duplicated: ${result.duplicated.length}`)
  if (result.amended.length) lines.push(`  amended by the owner: ${result.amended.length}`)
  if (result.oldDuplicates.length) lines.push(`  already duplicated in the old file: ${result.oldDuplicates.length}`)
  lines.push(`  new lines in the new files: ${result.newLines.length}`)
  for (const text of result.missing) lines.push(`  MISSING: ${text}`)
  for (const row of result.duplicated) lines.push(`  DUPLICATED (${row.count}): ${row.text}  [${row.where.join(', ')}]`)
  for (const row of result.amended) lines.push(`  AMENDED: ${row.old}  ->  ${row.new}${row.why ? `  (${row.why})` : ''}`)
  for (const row of result.unmatchedAmendments) lines.push(`  BAD AMENDMENT: ${row.old}  (${row.why})`)
  for (const row of result.oldDuplicates) lines.push(`  OLD DUPLICATE (${row.count}): ${row.text}`)
  for (const entry of result.newLines) lines.push(`  new: ${entry.file}:${entry.line}: ${entry.text}`)
  lines.push(result.ok
    ? 'Every rule line of the old file appears once, or is an owner-approved amendment.'
    : 'The split lost or repeated a rule line; nothing is safe to move.')
  const text = lines.join('\n') + '\n'
  if (outFile) writeFileSync(outFile, text, 'utf8') // UTF-8 without a BOM, for git and every harness
  log(text.trimEnd())
  return result.ok ? 0 : 1
}

const isMain = process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) process.exitCode = main()

#!/usr/bin/env node
// Plan 012: check the source records and say how far each kind of source is trusted.
//   node campaign/bin/sources.mjs          counts by kind and trust, then any problems; exit 1 if there are some
import { readFileSync, readdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { trustOf, checkRegistry, checkEmployers } from './lib/sources.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const read = p => JSON.parse(readFileSync(join(ROOT, p), 'utf8'))
const registry = read('campaign/sites/registry.json')
const employers = read('campaign/sites/employers.json')
const skills = readdirSync(join(ROOT, '.agents', 'skills'))

const count = (items, key) => items.reduce((m, x) => (m[key(x)] = (m[key(x)] ?? 0) + 1, m), {})
const line = m => Object.entries(m).map(([k, n]) => `${k} ${n}`).join(', ')

console.log(`sites: ${registry.sites.length} (${line(count(registry.sites, s => s.kind))})`)
console.log(`  trust: ${line(count(registry.sites, s => trustOf(s)))}`)
console.log(`employers.json: ${employers.employers.length} (${line(count(employers.employers, e => e.kind))})`)
const checked = employers.employers.filter(e => e.verified)
console.log(`  checked: ${checked.length} (${line(count(checked, e => e.verified.verdict)) || 'none'})`)

const errs = [
  ...checkRegistry(registry, skills).map(e => `registry.json: ${e}`),
  ...checkEmployers(employers, registry.sites.map(s => s.platform)).map(e => `employers.json: ${e}`),
]
if (errs.length) { console.log(`${errs.length} problem(s):`); for (const e of errs) console.log(`  ${e}`); process.exit(1) }
console.log('no problems')

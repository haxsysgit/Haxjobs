#!/usr/bin/env node
// Builds a person's applicant model file (named by hax.person.json, paths.applicant_model) from the objects in
// model/<type>/*.json (Plan 010; moved out of the person folder by Plan 021). The objects are the source of truth;
// the built file is what every tool reads, with the reverse links added (which details evidence a skill, which
// achievements belong to a job).
//   node hj/model/build.mjs [<person folder>]           check everything, then write the built file
//   node hj/model/build.mjs [<person folder>] --check   exit 1 if the built file is not exactly what the objects build
//   node hj/model/build.mjs [<person folder>] --force   overwrite a hand edit (after moving that edit into the objects)
//   node hj/model/build.mjs [<person folder>] --usable  print only the values outgoing text may use
// Without a folder it builds the one `hj` finds: HJ_ROOT, the nearest hax.person.json, or the open person under
// HAXJOBS_HOME. The stamp that catches a hand edit is kept in the person's own model folder, never in the code.
//
// Before writing it refuses: an object that breaks its type, a reference to nothing, a change log out of step with
// model.json, an answer bank that breaks its rules, and any of the person's private values written into a skill
// (skills/, the code's shipped set) or the bank. It prints, for each correction in the latest revision, the files that
// cited the corrected path, marking those already sent (B3 break 9).
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadPerson } from '../lib/person.mjs'
import { findRoot } from '../lib/root.mjs'
import { loadObjects, checkObjects, checkChanges, buildModel, formOnlyValues, scanForValues, usableValues } from './lib/objects.mjs'
import { SOURCE_SCHEMA } from './schema/types.mjs'
import { checkBank } from './lib/bank.mjs'
import { citedBy } from './lib/cited.mjs'
import { shippedSkillsSource } from '../lib/skill-install.mjs'

const dir = dirname(fileURLToPath(import.meta.url))
/** The checkout: where the code, the schema and the skills are (hj/model is two below it). */
export const CODE = join(dir, '..', '..')
const readJson = (f) => JSON.parse(readFileSync(f, 'utf8').replace(/^﻿/, ''))

export const themes = () => readJson(join(dir, 'schema', 'themes.json')).themes.map((t) => t.id)

/** Every file under a folder, recursively. */
function filesUnder(d) {
  if (!existsSync(d)) return []
  return readdirSync(d).flatMap((n) => {
    const f = join(d, n)
    return statSync(f).isDirectory() ? filesUnder(f) : [f]
  })
}

/** Builds and checks one person's model; returns { text, model, problems }. */
export function build({ root, modelDir = null, bank = undefined, skillsDir = null } = {}) {
  const person = loadPerson(root)
  const sourceDir = modelDir ?? person.paths.model_sources
  const header = readJson(join(sourceDir, 'model.json'))
  const changes = readFileSync(join(sourceDir, 'CHANGES.jsonl'), 'utf8').split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l))
  const list = loadObjects(sourceDir)
  const t = themes()
  const problems = header.schema === SOURCE_SCHEMA ? [] : [`model/model.json is ${header.schema ? `"${header.schema}"` : 'from before the schema field'}; it needs "${SOURCE_SCHEMA}" (run hj model migrate)`]
  problems.push(...checkObjects(list, { themes: t }), ...checkChanges(changes, header.revision))
  if (problems.length) return { problems }
  const model = buildModel({ header, list, changes, themes: t })
  const bankData = bank !== undefined ? bank : (existsSync(person.paths.answer_bank) ? readJson(person.paths.answer_bank) : null)
  if (bankData) for (const p of checkBank(bankData, model)) problems.push(`answer bank: ${p}`)
  const values = formOnlyValues(model)
  const scanDir = skillsDir ?? shippedSkillsSource({ code: CODE })
  for (const f of filesUnder(scanDir).filter((x) => /\.(md|json|mjs)$/.test(x))) {
    for (const path of scanForValues(readFileSync(f, 'utf8'), values)) problems.push(`${relative(CODE, f)} holds the value of ${path}: a skill names the path, never the person's value`)
  }
  return { text: JSON.stringify(model, null, 2) + '\n', model, problems }
}

const sha = (s) => createHash('sha256').update(s).digest('hex')

function main(args) {
  const folder = args.find((a) => !a.startsWith('--'))
  const root = folder ? resolve(folder) : findRoot()
  const person = loadPerson(root)
  const out = person.paths.applicant_model
  const stamp = join(person.paths.model_sources, '.built.sha256')
  const { text, model, problems } = build({ root })
  if (problems.length) {
    console.error(`model: ${problems.length} problem${problems.length === 1 ? '' : 's'} (hj/model/README.md says how each is fixed):`)
    for (const p of problems) console.error(`  ${p}`)
    return 1
  }
  if (args.includes('--usable')) {
    process.stdout.write(JSON.stringify(usableValues(model), null, 1) + '\n')
    return 0
  }
  const current = existsSync(out) ? readFileSync(out, 'utf8').replace(/\r\n/g, '\n') : null
  if (args.includes('--check')) {
    if (current === text) { console.log('model: built file matches the objects'); return 0 }
    console.error(`model: ${relative(root, out)} differs from the objects under ${relative(root, person.paths.model_sources)}/; run hj model build`)
    return 1
  }
  const lastBuilt = existsSync(stamp) ? readFileSync(stamp, 'utf8').trim() : null
  if (current !== null && current !== text && lastBuilt && sha(current) !== lastBuilt && !args.includes('--force')) {
    console.error(`model: ${relative(root, out)} was edited by hand since the last build.`)
    console.error(`Move that edit into the objects under ${relative(root, person.paths.model_sources)}/, then rerun, or use --force.`)
    return 1
  }
  writeFileSync(out, text)
  writeFileSync(stamp, sha(text) + '\n')
  const n = Object.keys(model.objects).length
  console.log(`model: built revision ${model.revision}, ${n} objects`)
  for (const c of model.changes.filter((x) => x.revision === model.revision && x.action === 'corrected')) {
    for (const p of c.paths ?? []) {
      const hits = citedBy(root, p)
      console.log(`  corrected ${p}: ${hits.length ? hits.map((h) => `${h.file}${h.sent ? ' (sent)' : ''}`).join(', ') : 'no file cites it'}`)
    }
  }
  return 0
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) process.exitCode = main(process.argv.slice(2))

// node --test "model/test/*.test.mjs"
// Plan 010 B4: the checks lint runs on a cited sentence (design.md section 8), on the Ada example.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { loadObjects, buildModel } from '../lib/objects.mjs'
import { checkCitations } from '../lib/cites.mjs'

const ADA = join(import.meta.dirname, 'fixtures', 'ada')
const SCHEMA = join(import.meta.dirname, '..', 'schema')
const themes = JSON.parse(readFileSync(join(SCHEMA, 'themes.json'), 'utf8')).themes.map((t) => t.id)
const technologies = JSON.parse(readFileSync(join(SCHEMA, 'technologies.json'), 'utf8')).names
const model = buildModel({ header: { revision: 2 }, list: loadObjects(ADA), themes })
const check = (text, opts = {}) => checkCitations(text, model, { technologies, ...opts })

test('a sentence citing a usable detail that backs the skill it names passes', () => {
  assert.deepEqual(check('- Built the invoice API in FastAPI and Python. <!-- claims: achievement/acme-billing#invoice-api -->'), { errors: [], warnings: [] })
  assert.deepEqual(check('Python 3 at Acme. <!-- claims: experience/acme -->').errors, [])
  assert.deepEqual(check('FastAPI. <!-- claims: skill/fastapi -->').errors, [])
})

test('a path that is missing, history-only, unknown or form-only is refused; an old id is named with its new path', () => {
  assert.match(check('X. <!-- claims: achievement/acme-billing#nope -->').errors[0], /unknown path/)
  assert.match(check('X. <!-- claims: achievement/acme-billing#old-report -->').errors[0], /is history_only/)
  assert.match(check('X. <!-- claims: person/equality.disability -->').errors[0], /is unknown/)
  assert.match(check('X. <!-- claims: person/contact.phone -->').errors[0], /is form_only/)
  assert.deepEqual(check('X. <!-- claims: a01 -->', { renamed: { a01: 'achievement/acme-billing#invoice-api' } }).errors,
    ['old claim id: a01 is now achievement/acme-billing#invoice-api'])
})

test('a technology the cited paths do not back is refused, and so is one the person has no skill for', () => {
  assert.match(check('Wrote reports in FastAPI. <!-- claims: person/identity.full_name -->').errors[0], /"FastAPI" is named, but no cited path backs skill\/fastapi/)
  assert.match(check('Ran it on Kubernetes. <!-- claims: achievement/acme-billing#invoice-api -->').errors[0], /"Kubernetes" is named, but the model has no skill for it/)
})

test('each tag covers only its own sentence, and untagged text is not checked', () => {
  const text = 'Built the API in FastAPI. <!-- claims: achievement/acme-billing#invoice-api --> I use Kubernetes daily.\n\nI like Kubernetes.'
  assert.deepEqual(check(text).errors, [])
  const two = 'Built the API. <!-- claims: achievement/acme-billing#invoice-api --> Also FastAPI. <!-- claims: person/identity.full_name -->'
  assert.match(check(two).errors[0], /FastAPI/)
})

test('names match whole words with their case: JavaScript is not Java, Postgres is not PostgreSQL, "python" is not Python', () => {
  const t = (s) => check(`${s} <!-- claims: person/identity.full_name -->`).errors
  assert.deepEqual(t('I like the python snake.'), [])
  assert.match(t('JavaScript.')[0], /JavaScript/)
  assert.equal(t('JavaScript.').length, 1)
  assert.equal(t('PostgreSQL.').length, 1)
})

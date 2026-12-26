// Plan 024 slice 11: every adapter reads its site's recorded real page once the owner has recorded one. Until then the
// test is skipped, not passed; the recorder refuses personal data, and the live recording is the owner's step.
import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import * as ashby from '../ashby.mjs'
import * as eploy from '../eploy.mjs'
import * as greenhouse from '../greenhouse.mjs'
import * as lever from '../lever.mjs'
import * as ownPage from '../own-page.mjs'
import * as smartrecruiters from '../smartrecruiters.mjs'
import * as workable from '../workable.mjs'
import * as workday from '../workday.mjs'

const REAL = join(import.meta.dirname, '..', '..', '..', 'lab', 'fixtures', 'pages', 'real')
const ADAPTERS = { ashby, eploy, greenhouse, lever, own_page: ownPage, smartrecruiters, workable, workday }
const files = existsSync(REAL) ? readdirSync(REAL).filter((f) => f.endsWith('.json') && f !== 'pages.json').sort() : []

test('024: every adapter reads its real recorded page', { skip: files.length ? false : 'no real pages recorded yet' }, () => {
  for (const file of files) {
    const site = file.split('-')[0]
    const adapter = ADAPTERS[site]
    assert.ok(adapter, `${file}: no adapter for the prefix ${site}`)
    const page = JSON.parse(readFileSync(join(REAL, file), 'utf8'))
    const form = adapter.readForm(page.root)
    assert.notEqual(form.page, 'unknown', `${file}: the adapter did not read the page`)
    if (form.page === 'form') {
      assert.ok(form.fields.length > 0, `${file}: no fields`)
      for (const field of form.fields) {
        assert.ok(field.label, `${file}: a field has no label`)
        assert.ok(field.kind, `${file}: ${field.label} has no kind`)
      }
    }
  }
})

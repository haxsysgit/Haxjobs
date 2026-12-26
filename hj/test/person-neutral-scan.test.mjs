// The person-neutral scan tool: it finds a planted term in a repository and passes a clean one. The terms stay in a
// temporary file outside the repository; nothing here names a real person.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'

const SCAN = join(import.meta.dirname, '..', '..', 'scripts', 'person-neutral-scan.mjs')
const made = []
test.after(() => { for (const dir of made) rmSync(dir, { recursive: true, force: true }) })

function repo(files) {
  const root = mkdtempSync(join(tmpdir(), 'hj-neutral-'))
  made.push(root)
  for (const [name, body] of Object.entries(files)) {
    mkdirSync(join(root, name, '..'), { recursive: true })
    writeFileSync(join(root, name), body)
  }
  const git = spawnSync('git', ['init', '-q'], { cwd: root, encoding: 'utf8' })
  assert.equal(git.status, 0, git.stderr)
  const add = spawnSync('git', ['add', '.'], { cwd: root, encoding: 'utf8' })
  assert.equal(add.status, 0, add.stderr)
  return root
}

test('person-neutral scan: finds a planted employer name and a job id, and passes a clean tree', () => {
  const dir = mkdtempSync(join(tmpdir(), 'hj-neutral-terms-'))
  made.push(dir)
  const terms = join(dir, 'terms.txt')
  writeFileSync(terms, '# one synthetic person\nZebra Works\nva9001\n')
  const dirty = repo({
    'src/copy.mjs': "export const note = 'Ask Zebra Works about va9001'\n",
    'fixtures/va9001/readme.md': 'a fixture with no personal words inside\n',
    'lab/fixtures/pages/recorded.json': '{"name":"Zebra Works","id":"va9001"}\n',
  })
  const bad = spawnSync(process.execPath, [SCAN, '--root', dirty, '--terms', terms], { encoding: 'utf8' })
  assert.equal(bad.status, 1)
  assert.match(bad.stderr, /src\/copy\.mjs:1: Zebra Works/)
  assert.match(bad.stderr, /fixtures\/va9001\/readme\.md:0: va9001/, 'a personal term in a path is reported too')
  assert.match(bad.stderr, /3 personal hits/, 'the recorded public page is skipped')
  assert.ok(!bad.stderr.includes('recorded.json'))
  const clean = repo({ 'src/copy.mjs': "export const note = 'Ask the employer about the role'\n" })
  const good = spawnSync(process.execPath, [SCAN, '--root', clean, '--terms', terms], { encoding: 'utf8' })
  assert.equal(good.status, 0, good.stderr)
  assert.match(good.stdout, /person-neutral scan: clean/)
})

test('person-neutral scan: a missing terms file and a missing root are refused', () => {
  const empty = spawnSync(process.execPath, [SCAN, '--root', process.cwd()], { encoding: 'utf8' })
  assert.equal(empty.status, 2)
  assert.match(empty.stderr, /--terms/)
  const missing = spawnSync(process.execPath, [SCAN, '--terms', join(tmpdir(), 'no-such-terms-file')], { encoding: 'utf8' })
  assert.equal(missing.status, 2)
  assert.match(missing.stderr, /could not be read/)
})

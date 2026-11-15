// Plan 005.5 slice 3: hj try. Written before the code. The DeepSeek run itself is replaced by
// a fake runner here (no model calls, no cost); slice 6 runs it for real.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync, existsSync, rmSync, appendFileSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { isPeak, findRole, briefFor, parseStory, tryRun, tryChildEnv } from '../lib/try.mjs'
import { writePerson } from './helpers.mjs'

const PRICES = { peak_hours_utc_weekdays: [[1, 4], [6, 10]] }

test('isPeak: weekday peak windows only', () => {
  assert.equal(isPeak(new Date('2026-11-04T02:30:00Z'), PRICES), true) // Wednesday
  assert.equal(isPeak(new Date('2026-11-04T04:00:00Z'), PRICES), false)
  assert.equal(isPeak(new Date('2026-11-04T09:59:00Z'), PRICES), true)
  assert.equal(isPeak(new Date('2026-11-04T12:00:00Z'), PRICES), false)
  assert.equal(isPeak(new Date('2026-11-07T02:30:00Z'), PRICES), false) // Saturday
})

function fakeRoot() {
  const root = mkdtempSync(join(tmpdir(), 'hj-tryroot-'))
  writePerson(root)
  writeFileSync(join(root, 'campaign', 'timeline.jsonl'), JSON.stringify({ ts: '2026-11-02T10:00:00Z', event: 'role/scored', app_id: '2026-11-02-acme-ai-engineer', url: 'https://jobs.ashbyhq.com/acme/123?utm=x' }) + '\n')
  return root
}

test('findRole: matches a known posting URL, ignoring query and trailing slash', () => {
  const root = fakeRoot()
  assert.equal(findRole(root, 'https://jobs.ashbyhq.com/acme/123/'), '2026-11-02-acme-ai-engineer')
  assert.equal(findRole(root, 'https://jobs.ashbyhq.com/acme/999'), null)
  rmSync(root, { recursive: true, force: true })
})

test('briefFor: fit, draft, pack, never the form, and the name comes from the manifest', () => {
  const b = briefFor('https://jobs.example.com/1', { full_name: 'Ada Example' })
  assert.match(b, /deepseek-flash/)
  assert.match(b, /Ada Example's job campaign folder/)
  assert.match(b, /https:\/\/jobs\.example\.com\/1/)
  assert.match(b, /Do not open or fill the application form/)
  assert.match(b, /do not write a work-log entry/)
  assert.throws(() => briefFor('https://jobs.example.com/1'), /needs the person from hax\.person\.json/)
})

const STORY = `00:01  DeepSeek starts.
03:39  DeepSeek's final report:
        Verdict APPLY 80.
03:39  Finished, 03:39 long: 41 actions, 1 blocked by the safety rules, 0 failed, 44 model steps, $0.035 (off-peak prices of 2026-11-03).
`

test('parseStory: actions, blocks, failures, steps, cost, time and the final report', () => {
  assert.deepEqual(parseStory(STORY), { minutes: '03:39', actions: 41, blocked: 1, failed: 0, steps: 44, cost_usd: 0.035, prices: 'off-peak', report: 'Verdict APPLY 80.' })
  assert.equal(parseStory('nothing').actions, null)
})

// A fake DeepSeek run: scores and packs the role in the copy, writes a story.
const fakeMaker = (calls) => async (ws, hide) => {
  calls.push(['make', hide])
  writePerson(ws) // the copy carries the manifest, as lab/dsh-test/make-workspace.sh does
  writeFileSync(join(ws, 'campaign', 'timeline.jsonl'), '{"event":"old"}\n')
}
const fakeRunner = (calls) => async ({ ws, name, runs }) => {
  calls.push(['run', name])
  const app = '2026-11-04-acme-ai-engineer'
  appendFileSync(join(ws, 'campaign', 'timeline.jsonl'), JSON.stringify({ event: 'role/scored', app_id: app, company: 'Acme', role: 'AI Engineer', verdict: 'APPLY', score: 80 }) + '\n'
    + JSON.stringify({ event: 'application/staged', app_id: app }) + '\n')
  const send = join(ws, 'campaign', 'applications', app, 'send')
  mkdirSync(send, { recursive: true })
  writeFileSync(join(send, 'cv.md'), 'x')
  writeFileSync(join(send, 'Test_Person_CV.pdf'), '%PDF << /Type /Page >>')
  mkdirSync(runs, { recursive: true })
  writeFileSync(join(runs, `${name}.story.txt`), STORY)
  return 0
}

test('tryRun: throwaway copy, one tries.jsonl line, copy deleted, nothing else in the campaign changes', async () => {
  const root = fakeRoot()
  const before = readFileSync(join(root, 'campaign', 'timeline.jsonl'), 'utf8')
  const calls = []
  const r = await tryRun(root, 'https://jobs.ashbyhq.com/acme/123', { now: new Date('2026-11-04T12:00:00Z'), prices: PRICES, maker: fakeMaker(calls), runner: fakeRunner(calls), quiet: true })
  assert.equal(r.ok, true, r.error)
  assert.deepEqual(calls.map((c) => c[0]), ['make', 'run'])
  assert.equal(calls[0][1], '2026-11-02-acme-ai-engineer') // the known role is hidden from the copy
  assert.equal(r.verdict, 'APPLY')
  assert.equal(r.score, 80)
  assert.equal(r.staged, true)
  assert.deepEqual(r.send_files, ['Test_Person_CV.pdf', 'cv.md'])
  assert.equal(r.pdf_pages, 1)
  assert.equal(r.cost_usd, 0.035)
  assert.equal(existsSync(r.copy), false) // the copy is gone
  const lines = readFileSync(join(root, 'logs', 'tries.jsonl'), 'utf8').trim().split('\n')
  assert.equal(lines.length, 1)
  const l = JSON.parse(lines[0])
  assert.equal(l.verdict, 'APPLY')
  assert.equal(l.narration, null)
  assert.equal(readFileSync(join(root, 'campaign', 'timeline.jsonl'), 'utf8'), before)
  assert.deepEqual(readdirSync(join(root, 'logs')).sort(), ['tries.jsonl']) // no marker left behind
  rmSync(root, { recursive: true, force: true })
})

test('tryRun --keep saves the narration; a peak-time run is refused unless allowed', async () => {
  const root = fakeRoot()
  const calls = []
  const peak = await tryRun(root, 'https://jobs.example.com/1', { now: new Date('2026-11-04T02:30:00Z'), prices: PRICES, maker: fakeMaker(calls), runner: fakeRunner(calls), quiet: true })
  assert.equal(peak.ok, false)
  assert.match(peak.error, /peak/)
  assert.equal(calls.length, 0)
  const r = await tryRun(root, 'https://jobs.example.com/1', { now: new Date('2026-11-04T02:30:00Z'), prices: PRICES, peakOk: true, keep: true, maker: fakeMaker(calls), runner: fakeRunner(calls), quiet: true })
  assert.equal(r.ok, true, r.error)
  assert.ok(r.narration && existsSync(join(root, r.narration)))
  assert.equal(calls[0][1], null) // unknown URL: nothing to hide
  rmSync(root, { recursive: true, force: true })
})

test('tryRun refuses a URL that is not http(s)', async () => {
  const r = await tryRun(fakeRoot(), 'file:///etc/passwd', { quiet: true })
  assert.equal(r.ok, false)
  assert.match(r.error, /http/)
})

// Plan 007 slice 7: a try through the hax bundle's rows. Written before the code.
test('briefFor --hax: the brief comes first, then fit, draft and pack', () => {
  const plain = briefFor('https://jobs.example.com/1', { full_name: 'Ada Example' })
  const hax = briefFor('https://jobs.example.com/1', { full_name: 'Ada Example' }, { hax: true })
  assert.doesNotMatch(plain, /hj\/bin\/hj\.mjs brief/)
  assert.match(hax, /Start from the campaign brief/)
  assert.match(hax, /hj\/bin\/hj\.mjs brief/)
  assert.match(hax, /Run fit on it/)
})

test('tryRun --hax: the copy is given the bundle patch and a copy-cwd override for the hj tools', async () => {
  const root = fakeRoot()
  const dir = join(root, 'harness', 'dsh', 'hax')
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'cordis.patch.yml'), '# the hax bundle\n')
  const seen = {}
  const runner = async ({ hax, haxOverride, haxBundle, ws }) => {
    Object.assign(seen, { hax, haxOverride, haxBundle, ws, patch: haxOverride ? readFileSync(haxOverride, 'utf8') : null })
    return 0
  }
  const r = await tryRun(root, 'https://jobs.example.com/1', { now: new Date('2026-11-04T12:00:00Z'), prices: PRICES, maker: fakeMaker([]), runner, quiet: true, hax: true })
  assert.equal(r.ok, true, r.error)
  assert.equal(seen.hax, true)
  assert.equal(seen.haxBundle, join(dir, 'cordis.patch.yml'))
  assert.ok(seen.haxOverride && existsSync(seen.haxOverride) === false) // the copy is deleted after the run
  // The patch restates every field, because a patch replaces the whole config.
  assert.match(seen.patch, /- id: mcp-hj\n/)
  assert.match(seen.patch, /serverName: hj\n/)
  assert.match(seen.patch, /args:\n\s+- .*hj\/bin\/hj-mcp\.mjs\n/)
  assert.match(seen.patch, /toolCallTimeoutMs: 180000\n/)
  assert.match(seen.patch, /failOnStartupError: true\n/)
  assert.ok(seen.patch.includes(`cwd: ${seen.ws.replace(/\\/g, '/')}`), seen.patch)
  rmSync(root, { recursive: true, force: true })
})

test('a hax try points the policy at its copy, so the copy is judged as the campaign folder', () => {
  // Review R33: the bundle pins the campaign folder; a try must override it or the policy would
  // refuse deletes in the copy as outside the workspace, and judge the copy's files against
  // the real campaign folder.
  const ws = 'C:/Users/example/AppData/Local/Temp/hj-try-abc/ws'
  const hax = tryChildEnv({ ws, hax: true, haxBundle: 'b.yml', haxOverride: 'o.yml', cdm: 'cdm.js', base: {} })
  assert.equal(hax.HJ_WORKSPACE, ws)
  assert.equal(hax.HJ_TRY_HAX, '1')
  assert.equal(hax.HJ_CDM, 'cdm.js')
  const plain = tryChildEnv({ ws, cdm: 'cdm.js', base: {} })
  assert.equal(plain.HJ_WORKSPACE, undefined)
})

test('a try tags its run and keeps the policy log in the campaign (R30)', () => {
  // Review R30: a try's evidence must stay in the campaign's logs, tagged with the try id, so a
  // refusal inside a rehearsal can still be read after the copy is deleted. The policy log used
  // to be written inside the copy, which went with it.
  const ws = 'C:/Users/example/AppData/Local/Temp/hj-try-abc/ws'
  const env = tryChildEnv({ ws, id: 'try-20261104-130909', root: 'C:/Users/example/HJharness', now: new Date('2026-11-04T13:09:09Z'), base: {} })
  assert.equal(env.HJ_TRY_ID, 'try-20261104-130909')
  assert.equal(env.HJ_POLICY_LOG, 'C:/Users/example/HJharness/logs/policy/2026-11-04.jsonl')
  // The tag is for rehearsals only: a plain shell has neither.
  const plain = tryChildEnv({ ws, base: {} })
  assert.equal(plain.HJ_TRY_ID, undefined)
  assert.equal(plain.HJ_POLICY_LOG, undefined)
})

test('run.sh keeps a policy log it is given, so a try writes into the campaign (R30)', () => {
  const sh = readFileSync(join(import.meta.dirname, '..', '..', 'lab', 'dsh-test', 'run.sh'), 'utf8')
  assert.match(sh, /export HJ_POLICY_LOG="\$\{HJ_POLICY_LOG:-/)
})

test('tryRun --hax refuses when the bundle patch is missing', async () => {  const r = await tryRun(fakeRoot(), 'https://jobs.example.com/1', { now: new Date('2026-11-04T12:00:00Z'), prices: PRICES, quiet: true, hax: true })
  assert.equal(r.ok, false)
  assert.match(r.error, /cordis\.patch\.yml/)
})

test('run.sh and the CLI carry the hax route', () => {
  const sh = readFileSync(join(import.meta.dirname, '..', '..', 'lab', 'dsh-test', 'run.sh'), 'utf8')
  assert.match(sh, /HJ_TRY_HAX/)
  assert.match(sh, /HJ_HAX_BUNDLE/)
  assert.match(sh, /HJ_HAX_OVERRIDE/)
  const cli = readFileSync(join(import.meta.dirname, '..', 'bin', 'hj.mjs'), 'utf8')
  assert.match(cli, /hj try <url> \[--hax\]/)
  assert.match(cli, /hax: opt\.hax === true/)
})

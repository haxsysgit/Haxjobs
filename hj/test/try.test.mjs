// Plan 005.5 slice 3: hj try. Written before the code. The DeepSeek run itself is replaced by
// a fake runner here (no model calls, no cost); slice 6 runs it for real.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync, existsSync, rmSync, appendFileSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { isPeak, findRole, briefFor, parseStory, tryRun } from '../lib/try.mjs'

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
  writeFileSync(join(root, 'Sam_Applicant_Model.json'), JSON.stringify({ revision: 18 }))
  mkdirSync(join(root, 'campaign'))
  writeFileSync(join(root, 'campaign', 'ledger.jsonl'), JSON.stringify({ ts: '2026-11-02T10:00:00Z', event: 'role/scored', app_id: '2026-11-02-acme-ai-engineer', url: 'https://jobs.ashbyhq.com/acme/123?utm=x' }) + '\n')
  return root
}

test('findRole: matches a known posting URL, ignoring query and trailing slash', () => {
  const root = fakeRoot()
  assert.equal(findRole(root, 'https://jobs.ashbyhq.com/acme/123/'), '2026-11-02-acme-ai-engineer')
  assert.equal(findRole(root, 'https://jobs.ashbyhq.com/acme/999'), null)
  rmSync(root, { recursive: true, force: true })
})

test('briefFor: fit, draft, pack, never the form', () => {
  const b = briefFor('https://jobs.example.com/1')
  assert.match(b, /deepseek-flash/)
  assert.match(b, /https:\/\/jobs\.example\.com\/1/)
  assert.match(b, /Do not open or fill the application form/)
  assert.match(b, /do not write a work-log entry/)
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
  mkdirSync(join(ws, 'campaign'), { recursive: true })
  writeFileSync(join(ws, 'campaign', 'ledger.jsonl'), '{"event":"old"}\n')
}
const fakeRunner = (calls) => async ({ ws, name, runs }) => {
  calls.push(['run', name])
  const app = '2026-11-04-acme-ai-engineer'
  appendFileSync(join(ws, 'campaign', 'ledger.jsonl'), JSON.stringify({ event: 'role/scored', app_id: app, company: 'Acme', role: 'AI Engineer', verdict: 'APPLY', score: 80 }) + '\n'
    + JSON.stringify({ event: 'application/staged', app_id: app }) + '\n')
  const send = join(ws, 'campaign', 'applications', app, 'send')
  mkdirSync(send, { recursive: true })
  writeFileSync(join(send, 'cv.md'), 'x')
  writeFileSync(join(send, 'Sam_Okafor_CV.pdf'), '%PDF << /Type /Page >>')
  mkdirSync(runs, { recursive: true })
  writeFileSync(join(runs, `${name}.story.txt`), STORY)
  return 0
}

test('tryRun: throwaway copy, one tries.jsonl line, copy deleted, nothing else in the campaign changes', async () => {
  const root = fakeRoot()
  const before = readFileSync(join(root, 'campaign', 'ledger.jsonl'), 'utf8')
  const calls = []
  const r = await tryRun(root, 'https://jobs.ashbyhq.com/acme/123', { now: new Date('2026-11-04T12:00:00Z'), prices: PRICES, maker: fakeMaker(calls), runner: fakeRunner(calls), quiet: true })
  assert.equal(r.ok, true, r.error)
  assert.deepEqual(calls.map((c) => c[0]), ['make', 'run'])
  assert.equal(calls[0][1], '2026-11-02-acme-ai-engineer') // the known role is hidden from the copy
  assert.equal(r.verdict, 'APPLY')
  assert.equal(r.score, 80)
  assert.equal(r.staged, true)
  assert.deepEqual(r.send_files, ['Sam_Okafor_CV.pdf', 'cv.md'])
  assert.equal(r.pdf_pages, 1)
  assert.equal(r.cost_usd, 0.035)
  assert.equal(existsSync(r.copy), false) // the copy is gone
  const lines = readFileSync(join(root, 'logs', 'tries.jsonl'), 'utf8').trim().split('\n')
  assert.equal(lines.length, 1)
  const l = JSON.parse(lines[0])
  assert.equal(l.verdict, 'APPLY')
  assert.equal(l.narration, null)
  assert.equal(readFileSync(join(root, 'campaign', 'ledger.jsonl'), 'utf8'), before)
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

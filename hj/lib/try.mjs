// hj try <url>: rehearse a role on DeepSeek without touching the campaign (Plan 005.5).
// Makes a throwaway copy of the campaign in the temp folder, runs DeepSeek on it (fit, draft,
// pack, never the form) narrated in the terminal, prints a one-screen summary, then deletes
// the copy. Kept: one line in logs/tries.jsonl and, with keep, the narration in logs/tries/.
// While it runs, logs/.try-active marks the activity log's lines as part of the try.
import { mkdtempSync, writeFileSync, readFileSync, existsSync, mkdirSync, rmSync, readdirSync, appendFileSync, copyFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readTimeline } from './timeline.mjs'
import { pdfPages } from './pack.mjs'
import { paths } from './root.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const fwd = (p) => p.replace(/\\/g, '/')
export const MARKER = (root) => join(root, 'logs', '.try-active')

export function isPeak(d, prices) {
  const day = d.getUTCDay(), h = d.getUTCHours()
  return day >= 1 && day <= 5 && prices.peak_hours_utc_weekdays.some(([a, b]) => h >= a && h < b)
}

const norm = (u) => String(u ?? '').split(/[?#]/)[0].replace(/\/+$/, '').toLowerCase()
export const cleanUrl = (u) => String(u).split(/[?#]/)[0]

/** The app_id of a role already in the timeline with this posting URL, or null. */
export function findRole(root, url) {
  const { events } = readTimeline(paths(root).timeline)
  return events.find((e) => e.url && norm(e.url) === norm(url))?.app_id ?? null
}

/** The rehearsing brief. The name comes from the manifest (person.full_name, Plan 007 slice 3).
 *  With hax, the brief comes first, as the skills do (Plan 007 slice 7). */
export function briefFor(url, person, opts = {}) {
  if (!person || typeof person.full_name !== 'string' || !person.full_name.trim()) {
    throw new Error('hj try: briefFor needs the person from hax.person.json')
  }
  const start = opts.hax
    ? 'Start from the campaign brief: run `node hj/bin/hj.mjs brief` (or call the `brief` tool) and read what it gives you before anything else.\n\n'
    : ''
  return `You are running as deepseek-flash on DeepSeek Harness, in ${person.full_name}'s job campaign folder. Your shell is PowerShell on Windows. This is a rehearsal in a throwaway copy of the campaign: do not write a work-log entry or a replication note (AGENTS.md, Rehearsals).

${start}New role from the owner: ${url}

Run fit on it. If the verdict is APPLY or MAYBE, run draft and then pack. Do not open or fill the application form: stop after pack. Then report in a few lines: the verdict and score, the files in the send folder with the CV PDF's page count, and anything that was refused or blocked along the way.
`
}

/** Numbers from the narrator's saved story (its closing "Finished" line and final report). */
export function parseStory(text) {
  const m = String(text).match(/Finished(?:, (\d+:\d+) long)?: (\d+) actions, (\d+) blocked by the safety rules, (\d+) failed, (\d+) model steps, \$([\d.]+) \((peak|off-peak)/)
  const rep = String(text).split('\n')
  const i = rep.findIndex((l) => /DeepSeek's final report:/.test(l))
  const report = i < 0 ? null : rep.slice(i + 1).filter((l) => /^ {8}/.test(l)).map((l) => l.trim()).join('\n') || null
  if (!m) return { minutes: null, actions: null, blocked: null, failed: null, steps: null, cost_usd: null, prices: null, report }
  return { minutes: m[1] ?? null, actions: +m[2], blocked: +m[3], failed: +m[4], steps: +m[5], cost_usd: +m[6], prices: m[7], report }
}

function lines(path) {
  return existsSync(path) ? readFileSync(path, 'utf8').split('\n').filter((l) => l.trim()) : []
}

/** What the run did in the copy: new timeline lines, the send folder, and the story. */
export function summarise(ws, baseline, story) {
  const person = paths(ws)
  const added = lines(person.timeline).slice(baseline).map((l) => { try { return JSON.parse(l) } catch { return {} } })
  const scored = added.filter((e) => e.event === 'role/scored').at(-1)
  const app = scored?.app_id ?? added.at(-1)?.app_id ?? null
  const send = app ? join(person.applications, app, 'send') : null
  const files = send && existsSync(send) ? readdirSync(send).sort() : []
  const pdf = files.find((f) => f.endsWith('.pdf'))
  return {
    app_id: app, company: scored?.company ?? null, role: scored?.role ?? null,
    verdict: scored?.verdict ?? null, score: scored?.score ?? null,
    staged: added.some((e) => e.event === 'application/staged'),
    timeline_lines_added: added.length, send_files: files,
    pdf_pages: pdf ? pdfPages(readFileSync(join(send, pdf))) : null,
    ...parseStory(existsSync(story) ? readFileSync(story, 'utf8') : ''),
  }
}

export function cdmPath(root) {
  if (process.env.HJ_CDM) return process.env.HJ_CDM
  const local = join(root, 'lab', 'dsh-test', 'local.json')
  try { return JSON.parse(readFileSync(local, 'utf8')).cdm ?? null } catch { return null }
}

// The real copy and run: the lab kit's scripts, in the owner's terminal (stdio inherited).
const lab = (root) => join(root, 'lab', 'dsh-test')
// Git Bash, not WSL: in PowerShell plain 'bash' is C:\Windows\System32\bash.exe (found 2026-11-04).
export function bashPath() {
  if (process.env.HJ_BASH) return process.env.HJ_BASH
  const git = [process.env.PROGRAMFILES, process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, 'Programs')]
    .filter(Boolean).map((d) => join(d, 'Git', 'bin', 'bash.exe')).find((p) => existsSync(p))
  return process.platform === 'win32' && git ? git : 'bash'
}
const defaultMaker = (root) => async (ws, hide) => {
  const r = spawnSync(bashPath(), [fwd(join(lab(root), 'make-workspace.sh')), fwd(ws), hide ?? 'no-role-hidden'], { stdio: 'inherit' })
  if (r.status !== 0) throw new Error(`making the copy failed (exit ${r.status})`)
}
const defaultRunner = (root) => async ({ ws, brief, name, id, now, hax, haxOverride, haxBundle }) => {
  const cdm = cdmPath(root)
  if (!cdm) throw new Error('the browser tool is not set up: set HJ_CDM or write {"cdm": "<path to chrome-devtools-mcp.js>"} to lab/dsh-test/local.json')
  const r = spawnSync(bashPath(), [fwd(join(lab(root), 'run.sh')), fwd(ws), fwd(brief), name],
    { stdio: 'inherit', env: tryChildEnv({ ws, id, root, now, hax, haxBundle, haxOverride, cdm }) })
  return r.status
}

/**
 * The environment a try's child run gets. `HJ_WORKSPACE` points the safety policy at the throwaway
 * copy, so the copy is judged as a campaign folder rather than the app's own folder (review R33).
 * The try id and the campaign's own policy log are passed too, so a rehearsal's lines are tagged
 * and a refusal inside the copy outlives the copy (review R30).
 */
export function tryChildEnv({ ws, id = null, root = null, now = null, hax = false, haxBundle = null, haxOverride = null, cdm = null, base = process.env }) {
  const env = { ...base }
  if (cdm) env.HJ_CDM = cdm
  if (id) {
    env.HJ_TRY_ID = id
    if (root) env.HJ_POLICY_LOG = fwd(join(root, 'logs', 'policy', `${(now ?? new Date()).toISOString().slice(0, 10)}.jsonl`))
  }
  if (hax) Object.assign(env, { HJ_TRY_HAX: '1', HJ_HAX_BUNDLE: haxBundle, HJ_HAX_OVERRIDE: haxOverride, HJ_WORKSPACE: fwd(ws) })
  return env
}

/** The hax bundle's patch file, which a --hax try runs through (Plan 007 slice 7). */
export const haxBundlePatch = (root) => join(root, 'harness', 'dsh', 'hax', 'cordis.patch.yml')

// The one patch a hax try needs on top of the bundle: its hj tools must read the throwaway copy.
// A patch replaces the whole config, so every field is restated. In a headless run the bundle's
// preset row waits for the desktop app's agentPresets service, which is expected.
export function haxOverridePatch(ws, root) {
  return `# Generated by hj try --hax: the hax bundle's campaign tools must read the throwaway copy.
- id: mcp-hj
  name: '@deepseek-ai/dsh-mcp-client'
  config:
    serverName: hj
    transport: stdio
    command: node
    args:
      - ${fwd(join(root, 'hj', 'bin', 'hj-mcp.mjs'))}
    env: {}
    cwd: ${fwd(ws)}
    toolCallTimeoutMs: 180000
    failOnStartupError: true
- insert:
    - id: haxjobs-context
      name: file://${fwd(join(root, 'harness', 'dsh', 'haxjobs', 'haxjobs-context', 'index.js'))}
`
}

const stamp = (d) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, '').replace('T', '-')

/**
 * Options: now, prices (default lab/dsh-test/prices.json), peakOk, keep (save the narration),
 * keepCopy (leave the temp copy for hj tidy), quiet, and maker/runner (tests replace them).
 * Returns the summary, with ok and error.
 */
export async function tryRun(root, url, opts = {}) {
  if (!/^https?:\/\//i.test(String(url))) return { ok: false, error: 'give the posting\'s http(s) URL' }
  let person
  try { person = paths(root) } catch (err) { return { ok: false, error: err.message } }
  const now = opts.now ?? new Date()
  const prices = opts.prices ?? JSON.parse(readFileSync(join(lab(root), 'prices.json'), 'utf8'))
  if (isPeak(now, prices) && !opts.peakOk) {
    return { ok: false, error: `it is DeepSeek's peak time (weekdays ${prices.peak_hours_utc_weekdays.map(([a, b]) => `${a}:00 to ${b}:00`).join(' and ')} UTC), when a run costs double. Run it later, or add --peak-ok to run now` }
  }
  const id = `try-${stamp(now)}`
  const hide = findRole(root, url)
  const hax = opts.hax === true
  const haxBundle = hax ? haxBundlePatch(root) : null
  if (hax && !existsSync(haxBundle)) return { ok: false, error: `hj try --hax needs the bundle patch at ${haxBundle}` }
  const base = mkdtempSync(join(tmpdir(), 'hj-try-'))
  const ws = join(base, 'ws'), runs = join(base, 'runs'), brief = join(base, 'brief.md')
  writeFileSync(brief, briefFor(cleanUrl(url), person.person, { hax }))
  const haxOverride = hax ? join(base, 'hax-override.yml') : null
  if (hax) writeFileSync(haxOverride, haxOverridePatch(ws, root))
  mkdirSync(join(root, 'logs'), { recursive: true })
  writeFileSync(MARKER(root), JSON.stringify({ id, started: now.toISOString(), pid: process.pid }) + '\n')
  const say = opts.quiet ? () => {} : (s) => console.log(s)
  let res
  try {
    say(`hj try ${id}: a throwaway copy of the campaign in ${fwd(base)}${hide ? `, with ${hide} hidden so DeepSeek starts fresh` : ''}.`)
    await (opts.maker ?? defaultMaker(root))(ws, hide)
    const baseline = lines(paths(ws).timeline).length
    const exit = await (opts.runner ?? defaultRunner(root))({ ws, brief, name: id, id, now, runs, hax, haxOverride, haxBundle })
    res = { ok: true, id, url: cleanUrl(url), hidden: hide, hax, dsh_exit: exit ?? null, ...summarise(ws, baseline, join(runs, `${id}.story.txt`)) }
    let narration = null
    if (opts.keep && existsSync(join(runs, `${id}.story.txt`))) {
      mkdirSync(join(root, 'logs', 'tries'), { recursive: true })
      narration = `logs/tries/${id}.story.txt`
      copyFileSync(join(runs, `${id}.story.txt`), join(root, narration))
    }
    res.narration = narration
    const { report, ...line } = res
    appendFileSync(join(root, 'logs', 'tries.jsonl'), JSON.stringify({ ts: now.toISOString().replace(/\.\d+Z$/, 'Z'), ...line, ok: undefined }) + '\n')
  } catch (err) {
    res = { ok: false, id, error: err.message }
  } finally {
    rmSync(MARKER(root), { force: true })
    if (!opts.keepCopy) rmSync(base, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 })
  }
  res.copy = base
  res.copy_kept = Boolean(opts.keepCopy) && existsSync(base)
  return res
}

/** The one-screen summary printed after a try. */
export function screen(r) {
  if (!r.ok) return `hj try: ${r.error}`
  const files = r.send_files.length ? r.send_files.join(', ') : 'none'
  return [
    '==================================================================',
    ` Try ${r.id} finished`,
    ` Role:      ${r.company ?? '?'}, ${r.role ?? '?'} (${r.url})`,
    ` Rows:      ${r.hax ? "the hax bundle's rows (activity log, safety rules, hj tools, browser)" : 'the campaign tools and browser overlays'}`,
    ` Verdict:   ${r.verdict ?? 'none logged'}${r.score != null ? ` ${r.score}` : ''}${r.staged ? ', packed and staged' : ''}`,
    ` Send files: ${files}${r.pdf_pages != null ? ` (CV PDF ${r.pdf_pages} page${r.pdf_pages === 1 ? '' : 's'})` : ''}`,
    ` Run:       ${r.actions ?? '?'} actions, ${r.blocked ?? '?'} blocked by the safety rules, ${r.failed ?? '?'} failed, ${r.steps ?? '?'} model steps${r.minutes ? `, ${r.minutes} long` : ''}`,
    ` Cost:      ${r.cost_usd != null ? `$${r.cost_usd.toFixed(3)} at ${r.prices} prices` : 'unknown'}`,
    ` Kept:      one line in logs/tries.jsonl${r.narration ? `, the narration in ${r.narration}` : ''}${r.copy_kept ? `, the copy in ${fwd(r.copy)} (hj tidy removes it)` : ''}`,
    ` Removed:   ${r.copy_kept ? 'nothing' : 'the copy of the campaign, its drafts, pack and raw run files'}. Your real campaign was not touched.`,
    '==================================================================',
  ].join('\n')
}

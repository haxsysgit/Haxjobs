#!/usr/bin/env node
// Plain-English narration of a DSH run, for the owner to watch (owner, 2026-11-03:
// "give me more transparency and visibility in your tests").
//   live:   dsh ... --json - | node lab/dsh-test/narrate.mjs --save <story.txt>
//   replay: node lab/dsh-test/narrate.mjs <run.jsonl> [--pace <ms>] [--save <story.txt>]
// Reads DSH's --json event stream (one JSON object per line; other lines are ignored) and
// prints one sentence per step: what the agent is thinking, each command, file, skill and
// browser action, every block by hj-policy, the running cost, and the agent's final report.
import { createReadStream, readFileSync, writeFileSync, appendFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const argv = process.argv.slice(2)
const saveAt = argv.indexOf('--save')
const save = saveAt >= 0 ? argv.splice(saveAt, 2)[1] : null
// --pace <ms>: when replaying a file, wait this long between actions so it can be watched.
const paceAt = argv.indexOf('--pace')
const pace = paceAt >= 0 ? Number(argv.splice(paceAt, 2)[1]) || 0 : 0
const input = argv[0]
const prices = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'prices.json'), 'utf8'))

process.stdout.on('error', (e) => { if (e.code === 'EPIPE') process.exit(0); throw e })
const tty = process.stdout.isTTY || process.env.FORCE_COLOR === '1'
const paint = (code) => (s) => (tty ? `\x1b[${code}m${s}\x1b[0m` : s)
const dim = paint('2'), red = paint('31;1'), green = paint('32'), bold = paint('1'), cyan = paint('36')
if (save) writeFileSync(save, '')

let t0 = null
const clock = () => {
  if (!t0) return '00:00'
  const s = Math.floor((Date.now() - t0) / 1000)
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}
let replayClock = null // replay has no timestamps; show the step number instead
const say = (text, style = (s) => s) => {
  const stamp = replayClock ? `step ${String(replayClock).padStart(3)}` : clock()
  console.log(`${dim(stamp)}  ${style(text)}`)
  if (save) appendFileSync(save, `${stamp}  ${text.replace(/\x1b\[[0-9;]*m/g, '')}\n`) // no colour codes in the file
}

const short = (s, n = 110) => {
  const one = String(s ?? '').replace(/\s+/g, ' ').trim()
  return one.length > n ? one.slice(0, n - 1) + '…' : one
}
const file = (p) => String(p ?? '').replace(/\\/g, '/').replace(/^.*?\/(campaign|model|worklog|lab)\//, '$1/')
const labels = new Map() // browser element uid -> "role label", learned from page snapshots
const learn = (text) => {
  for (const m of String(text).matchAll(/uid=(\S+) (\S+) "([^"]*)"/g)) labels.set(m[1], `${m[2]} "${short(m[3], 50)}"`)
}
const el = (uid) => labels.get(uid) ?? `element ${uid}`

const usage = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, steps: 0 }
const isPeak = (d = new Date()) => {
  const day = d.getUTCDay(), h = d.getUTCHours()
  return day >= 1 && day <= 5 && prices.peak_hours_utc_weekdays.some(([a, b]) => h >= a && h < b)
}
const cost = () => {
  const p = isPeak() ? prices.peak : prices.off_peak
  const usd = (usage.inputTokens * p.cache_miss + usage.outputTokens * p.output + usage.cacheReadTokens * p.cache_hit) / 1e6
  return `$${usd.toFixed(3)} (${isPeak() ? 'peak' : 'off-peak'} prices of ${prices.checked})`
}

const calls = new Map()
const stats = { tools: 0, blocked: 0, failed: 0 }

function describe(tool, a = {}) {
  if (tool.startsWith('mcp__hj__')) {
    const t = tool.slice(9)
    switch (t) {
      case 'ledger_add': return `hj: logged ${a.event} for ${a.app_id} (by ${a.by}, ${a.model})`
      case 'ledger_status': return 'hj: read the ledger status'
      case 'ledger_check': return 'hj: checked every ledger line'
      case 'pack': return `hj: packing ${a.app_id} (lint, send copies, Word, HTML, PDF)`
      case 'answer': return `hj: looked up the answer bank for "${short(a.question, 60)}"${a.options?.length ? ` with ${a.options.length} options` : ''}`
      case 'lint': return `hj: linted ${a.app_id ?? (a.files ?? []).map((f) => basename(String(f))).join(', ')}`
      case 'model_usable': return 'hj: read the usable claims from the applicant model'
      default: return `hj: ${t}`
    }
  }
  const b = tool.replace(/^mcp__browser__/, '')
  if (tool !== b) {
    switch (b) {
      case 'navigate_page': case 'new_page': return `Browser: opened ${short(a.url, 90)}`
      case 'take_snapshot': return 'Browser: read the page'
      case 'list_pages': return 'Browser: checked which tabs are open'
      case 'click': case 'double_click': return `Browser: clicked ${el(a.uid)}`
      case 'fill': return `Browser: typed into ${el(a.uid)}: "${short(a.value, 60)}"`
      case 'fill_form': return `Browser: filled ${(a.elements ?? []).length} fields: ${(a.elements ?? []).map((e) => `${el(e.uid)} = "${short(e.value, 30)}"`).join('; ')}`
      case 'upload_file': return `Browser: uploaded ${(a.filePaths ?? [a.filePath]).map((p) => basename(String(p))).join(', ')} to ${el(a.uid)}`
      case 'evaluate_script': return 'Browser: tried to run a script inside the page'
      case 'press_key': return `Browser: tried to press ${a.key}`
      case 'wait_for': return `Browser: waited for "${short(a.text, 40)}"`
      default: return `Browser: ${b.replace(/_/g, ' ')}`
    }
  }
  switch (tool) {
    case 'pwsh': case 'bash': case 'shell': case 'terminal':
      return a.description ? `Ran a command: ${short(a.description, 90)}  ${dim('(' + short(a.command, 70) + ')')}` : `Ran a command: ${short(a.command, 100)}`
    case 'read': return `Read ${file(a.file_path)}`
    case 'write': return `Wrote ${file(a.file_path)}`
    case 'edit': return `Edited ${file(a.file_path)}`
    case 'glob': return `Listed files matching ${a.pattern}`
    case 'grep': return `Searched ${file(a.path) || 'the folder'} for "${short(a.pattern, 40)}"`
    case 'skill': return `Opened the ${a.name} skill (its step-by-step instructions)`
    case 'web_fetch': return `Fetched a web page: ${short(a.url, 90)}`
    case 'working_directory': return 'Checked which folder it is working in'
    default: return `Used tool ${tool}`
  }
}

function on(e) {
  switch (e.type) {
    case 'session':
      t0 = Date.now()
      say(bold(`Started DeepSeek (${prices.model}) in ${basename(String(e.cwd ?? ''))}`))
      break
    case 'thinking': {
      const first = short(e.text, 160)
      if (first) say(`thinking: ${first}`, dim)
      break
    }
    case 'tool_call':
      stats.tools++
      if (replayClock) replayClock = stats.tools
      calls.set(e.callId, e.tool)
      say(describe(e.tool, e.input), (s) => s)
      break
    case 'tool_result': {
      learn(e.result)
      const toolName = calls.get(e.callId) ?? ''
      if (toolName.startsWith('mcp__hj__')) {
        const text = String(e.result ?? '')
        if (/refused:/.test(text) || e.status !== 'completed') { stats.failed++; say(`hj refused: ${short(text.replace(/^.*?refused: /s, ''), 140)}`, red); break }
        if (toolName === 'mcp__hj__pack') { const m = text.match(/"pages":\s*(\d+)/); say(green(`hj: pack done${m ? `, CV PDF ${m[1]} page${m[1] === '1' ? '' : 's'}` : ''}`)) }
        if (toolName === 'mcp__hj__answer') { const id = text.match(/"best":\s*\{\s*"id":\s*"(\w+)"/); const pick = text.match(/"pick":\s*"([^"]+)"/); say(`  bank entry ${id ? id[1] : 'none'}${pick ? `, pick "${short(pick[1], 60)}"` : ''}`, dim) }
        break
      }
      if (e.status === 'completed') {
        // A shell command that fails still "completes"; its result ends with [exit code: N].
        const text = String(e.result ?? '')
        const exit = text.match(/\[exit code: (\d+)\]\s*$/)
        if (exit && exit[1] !== '0') {
          stats.failed++
          const lines = text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !/^\[exit code/.test(l) && l !== '[stderr]')
          const hint = lines.find((l) => /error|denied|failed|not found|cannot/i.test(l)) ?? lines[0] ?? ''
          say(`That command ended with an error (exit ${exit[1]}): ${short(hint, 120)}`, red)
        }
        break
      }
      const why = String(e.result ?? '')
      if (/Denied by hj-policy/.test(why)) {
        stats.blocked++
        const rule = why.match(/hj-policy \(([^)]+)\): ([^.]+)/)
        say(`BLOCKED by the safety rules${rule ? ` (${rule[1]}): ${rule[2]}` : ''}`, red)
      } else {
        stats.failed++
        say(`That step failed: ${short(why, 140)}`, red)
      }
      break
    }
    case 'status':
      if (e.phase === 'step_end' && e.usage) {
        usage.steps++
        for (const k of ['inputTokens', 'outputTokens', 'cacheReadTokens']) usage[k] += e.usage[k] || 0
        if (usage.steps % 10 === 0) say(`cost so far: ${cost()}`, cyan)
      }
      break
    case 'text':
    case 'final':
      // "text" is something the agent says along the way; "final" is its closing report,
      // usually the same words as its last "text", so it is printed only when it differs.
      if (e.type === 'final' && String(e.text ?? '').trim() === lastText) break
      if (e.type === 'text') lastText = String(e.text ?? '').trim()
      say(bold(e.type === 'final' ? "DeepSeek's final report:" : 'DeepSeek says:'))
      for (const line of String(e.text ?? '').split('\n')) {
        console.log('        ' + line)
        if (save) appendFileSync(save, '        ' + line + '\n')
      }
      break
  }
}
let lastText = null

const handle = (line) => {
  if (!line.startsWith('{')) return
  try { on(JSON.parse(line)) } catch { /* a partial or non-event line */ }
}
if (input) replayClock = 1
if (input && pace > 0) {
  const lines = readFileSync(input, 'utf8').split(/\r?\n/)
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  for (const line of lines) {
    handle(line)
    if (/"type":"(tool_call|thinking)"/.test(line)) await sleep(pace)
  }
  finish()
} else {
  const rl = createInterface({ input: input ? createReadStream(input) : process.stdin })
  rl.on('line', handle)
  rl.on('close', finish)
}
function finish() {
  const took = t0 && !input ? `, ${clock()} long` : ''
  say(green(`Finished${took}: ${stats.tools} actions, ${stats.blocked} blocked by the safety rules, ${stats.failed} failed, ${usage.steps} model steps, ${cost()}.`))
}

// Plan 025 reworked slice 2: the team is chosen from the audit, the plan is proposed in code, and the voices' work is
// merged into it. Tests on the owner fixture and a thin model, the CLI and the MCP tools, and the skill itself.
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import { initPerson } from '../lib/init.mjs'
import { modelAudit } from '../lib/modelaudit.mjs'
import { asPlanText, mergeVoices, proposePlan, selectVoices } from '../lib/modelling.mjs'
import { makeOwner } from '../../lab/fixtures/make.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const CLI = join(ROOT, 'hj', 'bin', 'hj.mjs')
const SERVER = join(ROOT, 'hj', 'bin', 'hj-mcp.mjs')

function owner() {
  const home = mkdtempSync(join(tmpdir(), 'hj-modelling-plan-owner-'))
  const previous = process.env.HAXJOBS_HOME
  process.env.HAXJOBS_HOME = home
  const made = makeOwner({ home, from: ROOT })
  return {
    home, dir: made.folder,
    done: () => {
      if (previous === undefined) delete process.env.HAXJOBS_HOME
      else process.env.HAXJOBS_HOME = previous
      rmSync(home, { recursive: true, force: true })
    },
  }
}

function thin() {
  const home = mkdtempSync(join(tmpdir(), 'hj-modelling-plan-thin-'))
  const previous = process.env.HAXJOBS_HOME
  process.env.HAXJOBS_HOME = home
  const made = initPerson('Ada Example', { home })
  return {
    home, dir: made.dir,
    done: () => {
      if (previous === undefined) delete process.env.HAXJOBS_HOME
      else process.env.HAXJOBS_HOME = previous
      rmSync(home, { recursive: true, force: true })
    },
  }
}

test('025 plan: the team is chosen from the block states, two voices for a thin model', () => {
  const p = thin()
  try {
    const selection = selectVoices(modelAudit(p.dir))
    assert.deepEqual(selection.selected, ['evidence', 'market'])
    assert.equal(selection.skipped.constraints, 'constraints are questions to the person, not a subagent')
    assert.ok(selection.why.evidence && selection.why.market)
  } finally {
    p.done()
  }
})

test('025 plan: a rich campaign gets market, route and credentials, never a fixed three', () => {
  const p = owner()
  try {
    const audit = modelAudit(p.dir)
    const selection = selectVoices(audit)
    assert.ok(selection.selected.length >= 2 && selection.selected.length <= 5)
    for (const role of ['market', 'route', 'credentials']) assert.ok(selection.selected.includes(role), `${role}: ${selection.selected}`)
    assert.ok(!selection.selected.includes('constraints'))
    for (const role of selection.selected) assert.ok(selection.why[role], role)
    const proposal = proposePlan(p.dir)
    assert.equal(proposal.plan.blocks.length, 7)
    assert.equal(proposal.plan.route.length, 1)
    assert.equal(proposal.plan.route[0].profile, 'ai-agents')
    assert.ok(proposal.plan.route[0].expect.of >= 1)
    assert.match(proposal.plan.route[0].review_at, /^\d{4}-\d{2}-\d{2}$/)
    assert.ok(proposal.plan.search.profiles.includes('ai-agents'))
    assert.deepEqual(proposal.plan.voices.contributions, {})
    assert.ok(proposal.plan.voices.selected.length >= 2)
    const text = asPlanText(proposal)
    assert.match(text, /nothing written/)
    assert.match(text, /market/)
  } finally {
    p.done()
  }
})

test('025 plan: a thin model proposes actions and no route, and never invents one', () => {
  const p = thin()
  try {
    const proposal = proposePlan(p.dir)
    assert.equal(proposal.plan.route.length, 0)
    assert.deepEqual(proposal.plan.voices.selected, ['evidence', 'market'])
    assert.ok(proposal.plan.blocks.filter((b) => b.state !== 'rich').every((b) => b.action !== 'none' && b.why))
    assert.equal(proposal.plan.search.profiles.length, 0)
  } finally {
    p.done()
  }
})

test('025 plan: the voices merge, a failed voice is named, and what was raised keeps its voice', () => {
  const p = owner()
  try {
    const selection = proposePlan(p.dir).plan.voices
    const drafts = {
      market: { ok: true, contribution: 'AI roles are senior-coded; implementation is the bridge.', raised: ['The person has no UK delivery yet.'] },
      route: { ok: false, error: 'timed out' },
      credentials: { ok: true, summary: 'A cloud certificate would help the support step.' },
    }
    const merged = mergeVoices(drafts, selection)
    assert.deepEqual(merged.selected, selection.selected)
    assert.equal(merged.contributions.market, drafts.market.contribution)
    assert.equal(merged.contributions.credentials, drafts.credentials.summary)
    assert.ok(merged.missing.includes('route'))
    assert.ok(merged.raised.some((x) => x.startsWith('market: ')), merged.raised.join('\n'))
  } finally {
    p.done()
  }
})

test('025 plan: the CLI proposes and merges, and the MCP tools do the same', async () => {
  const p = owner()
  try {
    const env = { ...process.env, HAXJOBS_HOME: p.home }
    const proposed = JSON.parse(execFileSync(process.execPath, [CLI, 'modelling', 'plan', '--json'], { cwd: p.dir, env, encoding: 'utf8' }))
    assert.equal(proposed.plan.blocks.length, 7)
    const text = execFileSync(process.execPath, [CLI, 'modelling', 'plan'], { cwd: p.dir, env, encoding: 'utf8' })
    assert.match(text, /Modelling plan proposed/)
    const file = join(p.home, 'drafts.json')
    writeFileSync(file, JSON.stringify({
      market: { ok: true, contribution: 'The market wants delivery.', raised: [] },
      route: { ok: true, contribution: 'Implementation first.', raised: [] },
      credentials: { ok: true, contribution: 'A certificate helps.', raised: [] },
    }))
    const merged = JSON.parse(execFileSync(process.execPath, [CLI, 'modelling', 'merge', '--file', file, '--json'], { cwd: p.dir, env, encoding: 'utf8' }))
    assert.equal(merged.selected.length, 3)
    assert.equal(merged.contributions.route, 'Implementation first.')

    const s = await start(p)
    try {
      await s.send('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '0' } })
      const tools = (await s.send('tools/list', {})).result.tools.map((x) => x.name)
      for (const n of ['modelling_plan', 'modelling_merge']) assert.ok(tools.includes(n), n)
      const body = JSON.parse((await s.send('tools/call', { name: 'modelling_plan', arguments: {} })).result.content[0].text)
      assert.equal(body.plan.blocks.length, 7)
      const m = JSON.parse((await s.send('tools/call', { name: 'modelling_merge', arguments: { drafts: { market: { ok: true, contribution: 'x', raised: [] } }, selection: body.plan.voices } })).result.content[0].text)
      assert.ok(m.contributions.market)
    } finally {
      s.stop()
    }
  } finally {
    p.done()
  }
})

test('025 plan: the modelling skill is under 6,000 characters and names the audit, the team and the write', () => {
  const text = readFileSync(join(ROOT, '.agents', 'skills', 'modelling', 'SKILL.md'), 'utf8')
  assert.ok(text.length < 6000, `the skill is ${text.length} characters`)
  for (const want of ['hj model audit', 'hj modelling plan', 'subagent', 'send_message', 'wait_agent', 'hj modelling merge', 'hj modelling set', 'hj modelling agree', 'check --for-action', 'deepseek-flash']) {
    assert.match(text, new RegExp(want.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), want)
  }
  assert.equal(readFileSync(join(ROOT, '.claude', 'skills', 'modelling', 'SKILL.md'), 'utf8'), text, 'the Claude copy is in step')
  assert.equal(readFileSync(join(ROOT, '.agents', 'skills', 'modelling', 'SKILL.md'), 'utf8').includes('hj read'), false, 'the read is not named as the process')
})

function start(p) {
  return new Promise((resolve) => {
    const proc = spawn(process.execPath, [SERVER], { cwd: p.dir, env: { ...process.env, HAXJOBS_HOME: p.home }, stdio: ['pipe', 'pipe', 'pipe'] })
    const waiting = new Map()
    let next = 1
    createInterface({ input: proc.stdout }).on('line', (line) => {
      let m
      try { m = JSON.parse(line) } catch { return }
      const w = waiting.get(m.id)
      if (w) { waiting.delete(m.id); w(m) }
    })
    const send = (method, params) => new Promise((res) => {
      const id = next++
      waiting.set(id, res)
      proc.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n')
    })
    resolve({ send, stop: () => proc.kill() })
  })
}

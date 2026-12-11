// Plan 025 reworked: the modelling plan is small, checked against the model audit, agreed by the person, and enforced
// for unwatched action. Tests on a rich model (the owner fixture) and a thin one (a new person).
import assert from 'node:assert/strict'
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import { createInterface } from 'node:readline'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import { initPerson } from '../lib/init.mjs'
import { modelAudit } from '../lib/modelaudit.mjs'
import { modellingAgree, modellingCheck, modellingSet, modellingShow } from '../lib/modelling.mjs'
import { makeOwner } from '../../lab/fixtures/make.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const CLI = join(ROOT, 'hj', 'bin', 'hj.mjs')
const SERVER = join(ROOT, 'hj', 'bin', 'hj-mcp.mjs')

/** The plan the audit implies, with the actions and voices filled in. */
function planFor(folder, over = {}) {
  const audit = modelAudit(folder)
  const blocks = audit.blocks.map((b) => ({
    block: b.block,
    state: b.state,
    action: b.state === 'rich' ? 'none' : b.action,
    ...(b.state === 'rich' ? {} : { why: `fill the ${b.block} block from the material` }),
  }))
  const rich = audit.blocks.every((b) => b.state === 'rich')
  const base = {
    schema: 'haxjobs.modelling/1',
    headline: rich ? 'A builder whose delivery is the bridge to the agent work' : 'A first plan for a thin model',
    blocks,
    voices: {
      selected: rich ? ['market', 'route'] : ['evidence', 'market'],
      why: rich ? { market: 'the direction needs its market evidence', route: 'the step from here to the aim needs a route' } : { evidence: 'the model has no facts yet', market: 'the market is not known yet' },
      contributions: rich ? { market: 'AI roles are senior-coded; implementation is the bridge', route: 'implementation first, agent work later' } : { evidence: 'the CV is the only material', market: 'the local entry market' },
      missing: [],
      raised: [],
    },
    route: rich ? [{
      step: 1, aim: 'An implementation or associate forward-deployed role', profile: 'ai-agents',
      from: ['experience/vigilis', 'market: AI Engineer roles ask for production tenure'],
      why: 'The delivered pharmacy system is the evidence that implementation teams buy.',
      expect: { kind: 'positive', at_least: 1, of: 10, days: 42 },
      review_at: '2027-01-20', status: 'testing',
    }] : [],
    search: rich ? { profiles: ['ai-agents'], titles: ['Implementation Specialist'], places: ['London'] } : { profiles: [], titles: [], places: [] },
    gaps: rich ? ['gap/usage-metrics'] : [],
    would_change: rich ? ['A junior agent role that interviews on shipped work would move the aim forward'] : ['A first role would give the model its evidence'],
  }
  return { ...base, ...over }
}

function owner() {
  const home = mkdtempSync(join(tmpdir(), 'hj-modelling-owner-'))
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
  const home = mkdtempSync(join(tmpdir(), 'hj-modelling-thin-'))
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

test('025 modelling: a rich plan is written, checked, agreed, and can gate action', () => {
  const p = owner()
  try {
    const plan = planFor(p.dir)
    const r = modellingSet(p.dir, plan, { by: 'agent', model: 'deepseek-flash' })
    assert.equal(r.ok, true, r.error)
    assert.equal(r.revision, 1)
    assert.equal(modellingShow(p.dir).agreed.by, null)
    const check = modellingCheck(p.dir)
    assert.equal(check.ok, true, check.problems.join('\n'))
    const gate = modellingCheck(p.dir, { forAction: true })
    assert.equal(gate.ok, false)
    assert.match(gate.problems.join('\n'), /not agreed/)
    const agreed = modellingAgree(p.dir, { corrections: ['Implementation first is right.'], model: 'deepseek-flash' })
    assert.equal(agreed.revision, 2)
    assert.equal(agreed.plan.agreed.by, 'person')
    assert.equal(agreed.plan.agreed.corrections[0], 'Implementation first is right.')
    const after = modellingCheck(p.dir, { forAction: true })
    assert.equal(after.ok, true, after.problems.join('\n'))
    assert.equal(after.plan.route[0].expect.of, 10)
  } finally {
    p.done()
  }
})

test('025 modelling: a thin model gets actions and two voices, with no route invented', () => {
  const p = thin()
  try {
    const plan = planFor(p.dir)
    assert.equal(plan.route.length, 0)
    const r = modellingSet(p.dir, plan, { by: 'agent', model: 'deepseek-flash' })
    assert.equal(r.ok, true, r.error)
    const check = modellingCheck(p.dir)
    assert.equal(check.ok, true, check.problems.join('\n'))
    assert.equal(check.plan.voices.selected.length, 2)
    assert.ok(check.plan.blocks.filter((b) => b.state !== 'rich').every((b) => b.action !== 'none'))
  } finally {
    p.done()
  }
})

test('025 modelling: a thin block with no action, a silent voice and a route without a test are refused', () => {
  const p = thin()
  try {
    const base = planFor(p.dir)
    const noAction = JSON.parse(JSON.stringify(base))
    noAction.blocks.find((b) => b.block === 'evidence').action = 'none'
    assert.throws(() => modellingSet(p.dir, noAction, { by: 'agent', model: 'deepseek-flash' }), /action is none/)
    const silent = JSON.parse(JSON.stringify(base))
    silent.voices.contributions.evidence = ''
    assert.throws(() => modellingSet(p.dir, silent, { by: 'agent', model: 'deepseek-flash' }), /must contribute/)
    const o = owner()
    try {
      const noTest = JSON.parse(JSON.stringify(planFor(o.dir)))
      noTest.route[0].expect = undefined
      assert.throws(() => modellingSet(o.dir, noTest, { by: 'agent', model: 'deepseek-flash' }), /expect/)
      const badPath = JSON.parse(JSON.stringify(planFor(o.dir)))
      badPath.route[0].from = ['nothing/here']
      assert.throws(() => modellingSet(o.dir, badPath, { by: 'agent', model: 'deepseek-flash' }), /nothing\/here/)
      const badProfile = JSON.parse(JSON.stringify(planFor(o.dir)))
      badProfile.route[0].profile = 'sales'
      assert.throws(() => modellingSet(o.dir, badProfile, { by: 'agent', model: 'deepseek-flash' }), /not in the person's profiles/)
    } finally {
      o.done()
    }
    const visa = JSON.parse(JSON.stringify(base))
    visa.headline = 'A plan about the visa route'
    assert.throws(() => modellingSet(p.dir, visa, { by: 'agent', model: 'deepseek-flash' }), /visa/)
    const year = JSON.parse(JSON.stringify(base))
    year.headline = 'A plan for 2027'
    assert.throws(() => modellingSet(p.dir, year, { by: 'agent', model: 'deepseek-flash' }), /year/)
  } finally {
    p.done()
  }
})

test('025 modelling: a dry run writes nothing and a stale block state is refused', () => {
  const p = owner()
  try {
    const plan = planFor(p.dir)
    const dry = modellingSet(p.dir, plan, { by: 'agent', model: 'deepseek-flash', dryRun: true })
    assert.equal(dry.dry_run, true)
    assert.equal(existsSync(join(p.dir, 'model', 'modelling.json')), false)
    const set = modellingSet(p.dir, plan, { by: 'agent', model: 'deepseek-flash' })
    assert.equal(set.ok, true)
    const stale = JSON.parse(JSON.stringify(plan))
    stale.blocks[0].state = 'empty'
    assert.throws(() => modellingSet(p.dir, stale, { by: 'agent', model: 'deepseek-flash' }), /recompute the plan/)
  } finally {
    p.done()
  }
})

test('025 modelling: the CLI and the MCP tools write, check and agree', async () => {
  const p = owner()
  try {
    const file = join(p.home, 'plan.json')
    writeFileSync(file, JSON.stringify(planFor(p.dir), null, 2))
    const env = { ...process.env, HAXJOBS_HOME: p.home }
    const set = execFileSync(process.execPath, [CLI, 'modelling', 'set', '--file', file, '--model', 'deepseek-flash'], { cwd: p.dir, env, encoding: 'utf8' })
    assert.match(set, /revision 1/)
    const shown = JSON.parse(execFileSync(process.execPath, [CLI, 'modelling', 'show', '--json'], { cwd: p.dir, env, encoding: 'utf8' }))
    assert.equal(shown.plan.revision, 1)
    const check = execFileSync(process.execPath, [CLI, 'modelling', 'check'], { cwd: p.dir, env, encoding: 'utf8' })
    assert.match(check, /sound/)
    const gate = spawnSync(process.execPath, [CLI, 'modelling', 'check', '--for-action'], { cwd: p.dir, env, encoding: 'utf8' })
    assert.equal(gate.status, 1)
    const agree = execFileSync(process.execPath, [CLI, 'modelling', 'agree', '--correction', 'Good.', '--model', 'deepseek-flash'], { cwd: p.dir, env, encoding: 'utf8' })
    assert.match(agree, /agreed, revision 2/)
    const gate2 = execFileSync(process.execPath, [CLI, 'modelling', 'check', '--for-action'], { cwd: p.dir, env, encoding: 'utf8' })
    assert.match(gate2, /agreed for action/)

    const q = owner()
    try {
      const s = await start(q)
      try {
        await s.send('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '0' } })
        const tools = (await s.send('tools/list', {})).result.tools.map((x) => x.name)
        for (const n of ['modelling_show', 'modelling_set', 'modelling_agree', 'modelling_check']) assert.ok(tools.includes(n), n)
        const set2 = body(await s.send('tools/call', { name: 'modelling_set', arguments: { plan: planFor(q.dir), by: 'agent', model: 'deepseek-flash' } }))
        assert.equal(set2.revision, 1, set2.error)
        assert.equal(body(await s.send('tools/call', { name: 'modelling_check', arguments: {} })).ok, true)
        assert.equal(body(await s.send('tools/call', { name: 'modelling_agree', arguments: { corrections: ['Yes.'], model: 'deepseek-flash' } })).revision, 2)
      } finally {
        s.stop()
      }
    } finally {
      q.done()
    }
  } finally {
    p.done()
  }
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

const body = (r) => JSON.parse(r.result.content[0].text)

test('025 review: a route rests only on grounds that exist and may be used', () => {
  const o = owner()
  try {
    const opts = { by: 'agent', model: 'deepseek-flash' }
    const withFrom = (from) => { const x = JSON.parse(JSON.stringify(planFor(o.dir))); x.route[0].from = from; return x }
    // A profile that is not the person's, a rule that is not in the person's rules, a history-only value: refused.
    assert.throws(() => modellingSet(o.dir, withFrom(['profile:sales']), opts), /profile:sales/)
    assert.throws(() => modellingSet(o.dir, withFrom(['rules:99']), opts), /rules:99/)
    assert.throws(() => modellingSet(o.dir, withFrom(['gap/usage-metrics']), opts), /gap\/usage-metrics.*history_only|history_only.*gap\/usage-metrics/)
    // A real profile, a numbered rule of the person's and a usable model path are accepted.
    const ok = modellingSet(o.dir, withFrom(['profile:ai-agents', 'rules:26', 'experience/vigilis', 'market: AI roles ask for tenure']), opts)
    assert.equal(ok.revision, 1)
  } finally {
    o.done()
  }
})

test('025: a voice may propose a SKIP rule, but only for the person to review, and the plan waits for their answer', () => {
  const o = owner()
  try {
    const opts = { by: 'agent', model: 'deepseek-flash' }
    const rule = 'A hard upper second with no equivalent clause is a SKIP'
    // A SKIP rule slipped into the voices' notes is refused: it belongs in proposed_rules.
    const hidden = JSON.parse(JSON.stringify(planFor(o.dir)))
    hidden.voices.raised = [`route: ${rule}`]
    assert.throws(() => modellingSet(o.dir, hidden, opts), /proposed_rules/)
    // Proposed for review, it is written unanswered.
    const proposed = planFor(o.dir, { proposed_rules: [{ text: rule, why: 'schemes filter on the class', raised_by: 'route' }] })
    const w = modellingSet(o.dir, proposed, opts)
    assert.equal(w.plan.proposed_rules[0].answer, null)
    // The person cannot agree the plan while a proposed rule is unanswered.
    assert.throws(() => modellingAgree(o.dir, {}), /proposed rule/)
    // Answered, the plan is agreed and the answer kept in their words.
    const a = modellingAgree(o.dir, { rules: [{ index: 0, answer: 'no', words: 'rule 2 covers the 2:1 ask' }] })
    assert.equal(a.plan.agreed.by, 'person')
    assert.deepEqual([a.plan.proposed_rules[0].answer, a.plan.proposed_rules[0].words], ['no', 'rule 2 covers the 2:1 ask'])
    // A later revision keeps the answer for the same rule, so it is not asked twice.
    const again = modellingSet(o.dir, proposed, opts)
    assert.equal(again.plan.proposed_rules[0].answer, 'no')
  } finally {
    o.done()
  }
})

test('029 C4: agreement is per rule; a partial answer is written and the plan waits for the rest', () => {
  const o = owner()
  try {
    const opts = { by: 'agent', model: 'deepseek-flash' }
    const proposed = planFor(o.dir, { proposed_rules: [
      { text: 'A hard upper second with no equivalent clause is a SKIP', why: 'schemes filter on the class', raised_by: 'route' },
      { text: 'A role below the pay floor is a SKIP', why: 'the floor', raised_by: 'route' },
    ] })
    modellingSet(o.dir, proposed, opts)
    const first = modellingAgree(o.dir, { rules: [{ index: 0, answer: 'yes', words: 'yes, the class matters' }], partial: true })
    assert.equal(first.plan.agreed.by, null, 'not agreed while one rule is open')
    assert.equal(first.plan.proposed_rules[0].answer, 'yes')
    assert.equal(first.plan.proposed_rules[1].answer, null)
    const second = modellingAgree(o.dir, { rules: [{ index: 1, answer: 'no' }], partial: true })
    assert.equal(second.plan.agreed.by, 'person', 'agreed once every rule is answered')
    assert.equal(second.plan.proposed_rules[0].answer, 'yes', 'the first answer is kept')
    assert.equal(second.plan.proposed_rules[1].answer, 'no')
  } finally {
    o.done()
  }
})


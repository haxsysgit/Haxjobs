// Plan 058 slice 4: every job tool is on an ability contract with its needs and a run path; every other tool has its
// own non-job reason; an unmapped new tool fails the check.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { abilities } from '../lib/ladder.mjs'
import { contractProblems } from '../lib/requirements.mjs'
import { listOps } from '../lib/ops.mjs'
import { JOB_ABILITIES, JOB_TOOL_ABILITIES, NON_JOB_TOOLS, coverageProblems } from '../lib/toolcoverage.mjs'

const HERE = import.meta.dirname
const SOURCE = readFileSync(join(HERE, '..', 'bin', 'hj-mcp.mjs'), 'utf8')
const MCP_TOOLS = [...SOURCE.matchAll(/^    name: '([a-z0-9_]+)'/gm)].map((m) => m[1])

test('058: every tool and job operation has an ability contract and a run path, and an unmapped new tool fails', () => {
  const tools = [...new Set(MCP_TOOLS)]
  assert.ok(tools.length > 150, `read the MCP tool list (${tools.length})`)
  assert.deepEqual(coverageProblems({ tools, ops: listOps() }), [])
  assert.ok(tools.includes('assess_facts') && tools.includes('mail_live'))
  assert.ok(JOB_TOOL_ABILITIES.site_fill.includes('apply'))
  assert.ok(NON_JOB_TOOLS.model_set && NON_JOB_TOOLS.strategy_list)
  assert.ok(Object.keys(JOB_TOOL_ABILITIES).length > 60)
  assert.deepEqual(coverageProblems({ tools: [...tools, 'new_job_tool'] }), ['tool new_job_tool has no ability mapping and no non-job reason'])
})

test('058: every ability has a complete contract, and its named tools map to a run path', () => {
  const contract = new Map(abilities().map((a) => [a.id, a]))
  for (const id of JOB_ABILITIES) {
    const ability = contract.get(id)
    assert.ok(ability, `ability ${id} exists`)
    assert.deepEqual(contractProblems(ability), [], `ability ${id} is complete`)
    assert.ok(Array.isArray(ability.needs) && ability.needs.length > 0, `ability ${id} declares its needs`)
  }
  const jobTools = Object.keys(JOB_TOOL_ABILITIES).filter((t) => t !== 'op_run')
  for (const [id, ability] of contract) {
    if (!ability.tools.length) continue
    const mapped = new Set()
    for (const token of ability.tools) {
      for (const tool of jobTools) {
        if (tool === token || tool.startsWith(token) || tool.includes(token)) {
          if ((JOB_TOOL_ABILITIES[tool] ?? []).includes(id)) mapped.add(tool)
        }
      }
    }
    assert.ok(mapped.size > 0, `ability ${id} tools ${JSON.stringify(ability.tools)} map to at least one job tool`)
  }
  // A job tool's allowed abilities must all exist, and none may be missing its needs.
  for (const [tool, allowed] of Object.entries(JOB_TOOL_ABILITIES)) {
    assert.ok(allowed.length > 0, `${tool} has an ability`)
    for (const id of allowed) assert.ok(contract.has(id), `${tool} names known ability ${id}`)
  }
})

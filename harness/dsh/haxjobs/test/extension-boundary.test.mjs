// Plan 055 slice 6: the extension boundary is explicit. Cordis plugin management stays cut from the HaxJobs bundle,
// no HaxJobs route installs, enables or removes a Cordis plugin, and a made tool cannot add client code.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { writePerson } from '../../../../hj/test/helpers.mjs'
import { applyTool, listMadeTools, toolDir } from '../../../../hj/lib/made-tools.mjs'

const HERE = import.meta.dirname
const read = (...parts) => readFileSync(join(HERE, ...parts), 'utf8')
const rows = (text) => [...text.matchAll(/^\s*- id: ([a-z0-9-]+)\s*$/gm)].map((m) => m[1])

test('Cordis plugin management stays cut from the HaxJobs bundle and the Hax preset', () => {
  const web = read('..', '..', 'haxjobs-web', 'cordis.patch.yml')
  assert.match(web, /# Cut by HaxJobs \(Plan 018\.5 S1\): ui-plugin-manager/, 'the Plugins page is cut from the web bundle')
  assert.doesNotMatch(web, /^\s*- id: ui-plugin-manager\s*$/m, 'no active Plugins page row')
  assert.match(web, /- id: tool-plugin-manager\s*\n\s+disabled: true/, 'the plugin manager tool is disabled in the web bundle')
  assert.doesNotMatch(web, /^\s*- id: plugin-manager\s*$/m, 'no plugin manager host row')

  const hax = read('..', '..', 'hax', 'cordis.patch.yml')
  for (const row of ['tool-plugin-manager', 'tool-plugin-market', 'tool-cordis']) {
    assert.equal(rows(hax).includes(row), false, `${row} must not be in the Hax preset`)
  }

  const app = read('..', 'cordis.patch.yml')
  for (const row of ['tool-plugin-manager', 'ui-plugin-manager', 'plugin-manager']) {
    assert.equal(rows(app).includes(row), false, `${row} must not be in the HaxJobs bundle`)
  }
})

test('no HaxJobs route installs, enables or removes a Cordis plugin', () => {
  const sources = [read('..', 'hj-data', 'index.js'), read('..', 'hj-guard', 'index.js')]
  const routes = [...new Set(sources.flatMap((text) => [...text.matchAll(/['"](\/haxjobs\/[a-z-]+)['"]/g)].map((m) => m[1])))]
  assert.ok(routes.includes('/haxjobs/read') && routes.includes('/haxjobs/settings'), 'the HaxJobs routes are present')
  for (const route of routes) {
    assert.doesNotMatch(route, /plugin|install|manager|bundle/i, `no route for managing extensions: ${route}`)
  }
  for (const [name, text] of [['hj-data', sources[0]], ['hj-guard', sources[1]]]) {
    assert.doesNotMatch(text, /pluginManager|plugin_manager|install_bundle/, `${name} does not call plugin management`)
  }
})

test('a made tool is not a Cordis plugin and cannot add client code', () => {
  const root = mkdtempSync(join(tmpdir(), 'haxjobs-boundary-'))
  try {
    writePerson(root)
    const draft = {
      id: 'plain-tool', name: 'Plain tool', purpose: 'Counts words.',
      reads: [], contacts: [],
      tools: [{ name: 'count', description: 'Count words.', inputSchema: { type: 'object', properties: {}, additionalProperties: false } }],
      source: ['export const tools = {', '  count: async () => ({ ok: true }),', '}'],
      test: ['export async function run({ tools }) {', '  const out = await tools.count()', "  if (!out.ok) throw new Error('bad')", '}'],
      // Fields that would make a Cordis or browser plugin, if the frame accepted them.
      client: 'export default function () {}', ui: { page: 'tools' }, assets: ['client.js'], entry: 'client.js', plugin: './index.js',
    }
    const result = applyTool(root, { tool: draft })
    assert.equal(result.tool.id, 'plain-tool')
    const dir = toolDir(root, 'plain-tool')
    assert.deepEqual(readdirSync(dir).sort(), ['activation.json', 'manifest.json', 'test.mjs', 'tool.mjs'])
    const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'))
    assert.equal(manifest.schema, 'haxjobs.tool/1')
    assert.equal(manifest.entry, 'tool.mjs')
    assert.deepEqual(Object.keys(manifest).sort(), ['contacts', 'entry', 'frame', 'id', 'name', 'purpose', 'reads', 'schema', 'test', 'tools'].sort())
    for (const name of ['client.js', 'client.mjs', 'index.js', 'plugin.json', 'ui.js']) assert.equal(existsSync(join(dir, name)), false, `${name} is not written`)
    assert.deepEqual(readdirSync(join(root, 'tools')), ['plain-tool'])
    const listed = listMadeTools(root)
    assert.equal(listed.length, 1)
    assert.equal('client' in listed[0] || 'ui' in listed[0] || 'assets' in listed[0], false, 'client fields are not loaded')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

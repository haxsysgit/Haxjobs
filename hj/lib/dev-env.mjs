// Plan 055 slices 2 to 4: the synthetic development app. HaxjobsDev gets made-up people, test services at the
// edges, a visible development mark and one-command reset. No real search, mailbox, browser profile or secret file.
import { createServer } from 'node:http'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { basename, join, resolve, sep } from 'node:path'
import { initPerson } from './init.mjs'
import { addAgent } from './agents.mjs'
import { applyTool, listMadeTools } from './made-tools.mjs'
import { paths } from './root.mjs'

export const DEV_MARK = 'Development, made-up data'
export const DEV_SERVICES_PORT = 3190
export const DEV_SCHEMA = 'haxjobs.dev/1'
const liveHome = () => resolve(join(homedir(), '.haxjobs'))
const defaultHome = () => resolve(join(homedir(), '.haxjobs-dev'))

/** Refuse the live home or a folder under it. Tests name a temporary folder with test:true. */
export function assertDevHome(home = defaultHome(), { test = false } = {}) {
  const at = resolve(home), live = liveHome()
  if (at === live || at.startsWith(live + sep)) throw new Error('development must never use the live search folder')
  if (!test && basename(at) !== '.haxjobs-dev') throw new Error(`development home must be ${defaultHome()}, not ${at}`)
  return at
}

const jobBoard = Object.freeze([
  { id: 'example-support-analyst', title: 'Support Analyst', employer: 'Exampleco', place: 'Manchester', pay: '£32,000', kind: 'Operations', url: '/jobs/example-support-analyst', apply: '/apply/example-support-analyst', fake: true },
  { id: 'example-graduate-engineer', title: 'Graduate Engineer', employer: 'Example Works', place: 'Remote', pay: '£34,000', kind: 'Engineering', url: '/jobs/example-graduate-engineer', apply: '/apply/example-graduate-engineer', fake: true },
])

/** A local service with the app's test edges: job feed, mailbox view, form shell, send sink and submit sink. */
export async function startDevServices({ home = defaultHome(), port = DEV_SERVICES_PORT, now = new Date() } = {}) {
  const root = assertDevHome(home, { test: true })
  const sinks = join(root, 'dev', 'sinks')
  mkdirSync(sinks, { recursive: true })
  const sink = (name, entry) => {
    const file = join(sinks, `${name}.jsonl`)
    writeFileSync(file, `${existsSync(file) ? readFileSync(file, 'utf8') : ''}${JSON.stringify({ ...entry, at: new Date(now).toISOString() })}\n`)
    return file
  }
  const readBody = (req, limit = 20000) => new Promise((resolveBody, reject) => {
    let raw = ''
    req.on('data', (chunk) => { raw += chunk; if (raw.length > limit) reject(new Error('too large')) })
    req.on('end', () => { try { resolveBody(raw ? JSON.parse(raw) : {}) } catch { resolveBody({}) } })
  })
  const html = (title, body) => `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>body{font:16px system-ui;margin:2rem;max-width:46rem}label{display:block;margin:.8rem 0}input,textarea{width:100%;padding:.4rem}button{padding:.5rem 1rem;margin-top:1rem}</style><p><strong>${DEV_MARK}</strong></p><h1>${title}</h1>${body}`
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1')
    const json = (status, value) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(value)) }
    const page = (status, value) => { res.writeHead(status, { 'content-type': 'text/html; charset=utf-8' }); res.end(value) }
    if (req.method === 'GET' && url.pathname === '/health') return json(200, { ok: true, service: 'haxjobs-dev-services', mark: DEV_MARK, synthetic: true })
    if (req.method === 'GET' && url.pathname === '/jobs') return json(200, { synthetic: true, jobs: jobBoard })
    const job = /^\/jobs\/([a-z0-9-]+)$/.exec(url.pathname)
    if (req.method === 'GET' && job) {
      const found = jobBoard.find((j) => j.id === job[1])
      return found ? page(200, html(found.title, `<p>${found.employer} · ${found.place} · ${found.pay}</p><p>This is a made-up role for development.</p><p><a href="${found.apply}">Apply on the test form</a></p>`)) : page(404, html('Not found', '<p>No such made-up role.</p>'))
    }
    const apply = /^\/apply\/([a-z0-9-]+)$/.exec(url.pathname)
    if (req.method === 'GET' && apply) {
      const found = jobBoard.find((j) => j.id === apply[1])
      if (!found) return page(404, html('Not found', '<p>No such made-up role.</p>'))
      return page(200, html(`Apply for ${found.title}`, `<form method="post" action="/submit"><input type="hidden" name="job" value="${found.id}"><label>Name<input name="name" required></label><label>Email<input name="email" type="email" required></label><label>Why this role?<textarea name="answer" rows="3"></textarea></label><button type="submit">Send test application</button></form><p>This test form records only. Nothing is submitted anywhere.</p>`))
    }
    if (req.method === 'POST' && url.pathname === '/submit') {
      const body = await readBody(req)
      const stored = sink('submissions', { job: String(body.job ?? 'unknown'), name: String(body.name ?? 'Synthetic Person'), answer: String(body.answer ?? '') })
      return json(200, { ok: true, recorded: true, submitted: false, synthetic: true, file: stored })
    }
    if (req.method === 'POST' && url.pathname === '/send') {
      const body = await readBody(req)
      const stored = sink('mail', { to: Array.isArray(body.to) ? body.to.map(String) : [String(body.to ?? '')], subject: String(body.subject ?? ''), delivered: false, synthetic: true })
      return json(200, { ok: true, recorded: true, delivered: false, synthetic: true, file: stored })
    }
    if (req.method === 'GET' && url.pathname === '/mail') return json(200, { synthetic: true, account: 'apply', user: 'dev@example.test', messages: [{ id: 'synthetic-welcome', from: 'Example Works <jobs@example.test>', subject: 'Your made-up application is ready', text: 'This is a made-up message in the test mailbox.' }] })
    if (req.method === 'GET' && url.pathname === '/sent') return json(200, { synthetic: true, sends: existsSync(join(sinks, 'mail.jsonl')) ? readFileSync(join(sinks, 'mail.jsonl'), 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [] })
    if (req.method === 'GET' && url.pathname === '/submissions') return json(200, { synthetic: true, submissions: existsSync(join(sinks, 'submissions.jsonl')) ? readFileSync(join(sinks, 'submissions.jsonl'), 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [] })
    return page(404, html('Not found', '<p>The development test service has no such page.</p>'))
  })
  await new Promise((done, fail) => { server.once('error', fail); server.listen(port, '127.0.0.1', done) })
  const actual = server.address().port
  const url = `http://127.0.0.1:${actual}`
  const file = join(root, 'dev', 'services.json')
  writeFileSync(file, JSON.stringify({ schema: DEV_SCHEMA, synthetic: true, url, port: actual, started_at: new Date(now).toISOString(), mark: DEV_MARK }, null, 2) + '\n')
  return { server, url, port: actual, home: root, close: () => new Promise((done) => { server.closeAllConnections(); server.close(done) }) }
}

const sampleTool = {
  id: 'echo-note', name: 'Echo note', purpose: 'Returns a made-up note so development can try a made tool.',
  reads: [], contacts: [],
  tools: [{ name: 'say', description: 'Say the made-up note back.', inputSchema: { type: 'object', properties: { value: { type: 'string' } }, required: ['value'], additionalProperties: false } }],
  source: ["export const tools = {", "  say: async (input) => ({ said: String(input.value ?? '') })", "}"],
  test: ["export async function run({ tools }) {", "  const out = await tools.say({ value: 'ok' })", "  if (out.said !== 'ok') throw new Error('the sample tool did not answer')", "}"],
}

/** One command: rebuild HaxjobsDev with made-up people, test services metadata, a made tool and a visible mark. */
export function resetDev({ home = defaultHome(), now = new Date(), test = false } = {}) {
  const root = assertDevHome(home, { test })
  rmSync(root, { recursive: true, force: true })
  mkdirSync(root, { recursive: true, mode: 0o700 })
  const complete = initPerson('Dev Example', { home: root, id: 'dev-example', now })
  const fresh = initPerson('Sam New', { home: root, id: 'sam-new', now })
  const settingsFile = join(root, 'haxjobs.json')
  const settings = JSON.parse(readFileSync(settingsFile, 'utf8'))
  settings.open = 'dev-example'
  writeFileSync(settingsFile, JSON.stringify(settings, null, 2) + '\n')
  const dev = join(root, 'people', 'dev-example')
  const mailDir = paths(dev).mail
  mkdirSync(mailDir, { recursive: true })
  writeFileSync(join(mailDir, 'accounts.json'), JSON.stringify({ accounts: [{ label: 'apply', user: 'dev@example.test', provider: 'stub' }] }, null, 2) + '\n')
  addAgent(dev, { id: 'example-helper', name: 'Example helper', purpose: 'Helps the made-up person with ordinary work.', instructions: 'Use only existing tools. This is a made-up role for development.', area: 'Synthetic work', why: 'The development seed needs a made-up role.', by: 'person', now })
  applyTool(dev, { tool: sampleTool }, { now })
  const mark = { schema: DEV_SCHEMA, mark: DEV_MARK, synthetic: true, open: settings.open, complete: complete.id, new_person: fresh.id, tools: listMadeTools(dev).map((t) => t.id), services: `http://127.0.0.1:${DEV_SERVICES_PORT}`, seeded_at: new Date(now).toISOString() }
  writeFileSync(join(root, 'dev.json'), JSON.stringify(mark, null, 2) + '\n')
  return { home: root, people: [complete.id, fresh.id], open: settings.open, mark: DEV_MARK, tools: mark.tools, services: mark.services }
}

export function devStatus({ home = defaultHome(), test = false } = {}) {
  const root = assertDevHome(home, { test })
  let mark = null
  try { mark = JSON.parse(readFileSync(join(root, 'dev.json'), 'utf8')) } catch { mark = null }
  const people = existsSync(join(root, 'people')) ? readdirSafe(join(root, 'people')) : []
  return { home: root, synthetic: mark?.synthetic === true, mark: mark?.mark ?? null, people, open: mark?.open ?? null, tools: mark?.tools ?? [] }
}
function readdirSafe(dir) { try { return readdirSync(dir) } catch { return [] } }

// Plan 022 slice 4: boot DSH headless with patches and a brief, and return the event stream.
//
// It spawns the installed DSH under Electron's Node, as lab/dsh-test/run.sh does, always with the lab's model overlay
// (deepseek-flash). A run that cannot sign in rejects with one sentence; every other outcome returns its exit code and
// events so the caller can assert on them.
import { spawnSync } from 'node:child_process'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(HERE, '..', '..', '..', '..')
export const OVERLAY = join(REPO, 'lab', 'dsh-test', 'overlay.yml')
const ELECTRON = '/opt/DSH NEXT/dsh-desktop-next'
const BIN = '/opt/DSH NEXT/resources/app.asar/node_modules/@deepseek-ai/dsh/lib/bin.js'

export function runHeadless({ patches = [], brief, cwd, env = {}, timeoutMs = 300000 } = {}) {
  if (!brief || typeof brief !== 'string') throw new Error('contract: a brief is needed')
  if (!cwd) throw new Error('contract: a working folder is needed')
  const all = [OVERLAY, ...patches].map((p) => resolve(p))
  const args = [BIN, '--profile', 'headless', ...all.flatMap((p) => ['--patch', p]), '--json', '-']
  const run = spawnSync(ELECTRON, args, {
    cwd,
    env: { ...process.env, ELECTRON_RUN_AS_NODE: '1', ...env },
    input: brief,
    encoding: 'utf8',
    timeout: timeoutMs,
    maxBuffer: 128 << 20,
  })
  if (run.error) throw new Error(`contract: DSH did not run: ${run.error.message}`)
  const stdout = run.stdout ?? ''
  const stderr = run.stderr ?? ''
  const events = stdout.split('\n').filter(Boolean).flatMap((line) => {
    try { return [JSON.parse(line)] } catch { return [] }
  })
  // A run that never got a model step and mentions the account is the no-account case. A run that did work and
  // merely printed the words later is returned for the test to judge.
  const hadSteps = events.some((e) => e?.phase === 'step_end' && e.usage)
  if (!hadSteps && /not signed in|sign in to DeepSeek|ACCOUNT_SIGN_IN_REQUIRED/i.test(`${stderr}\n${stdout}`)) {
    throw new Error('DSH is not signed in to DeepSeek')
  }
  const final = [...events].reverse().find((e) => e?.type === 'final')?.text ?? ''
  return { code: run.status, events, stderr, final }
}

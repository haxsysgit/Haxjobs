#!/usr/bin/env node
// Plan 055: one-command reset for HaxjobsDev.   node harness/dsh/bin/dev-env.mjs reset|status|services|stop
import { spawn } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { devStatus, resetDev, startDevServices } from '../../../hj/lib/dev-env.mjs'

const home = process.env.HAXJOBS_DEV_HOME || join(homedir(), '.haxjobs-dev')
const pidFile = () => join(home, 'dev', 'services.pid')
const [cmd = 'status', ...rest] = process.argv.slice(2)
const stop = () => {
  try { const pid = Number(readFileSync(pidFile(), 'utf8')); if (pid > 1) process.kill(pid, 'SIGTERM') } catch { /* not running */ }
}
const wait = async (url) => { for (let i = 0; i < 50; i++) { try { const r = await fetch(`${url}/health`); if (r.ok) return true } catch {} await new Promise((r) => setTimeout(r, 100)) } return false }
try {
  if (cmd === 'reset') {
    stop()
    const out = resetDev({ home })
    if (!rest.includes('--no-services')) {
      mkdirSync(join(home, 'dev'), { recursive: true })
      const child = spawn(process.execPath, [new URL(import.meta.url).pathname, 'services'], { detached: true, stdio: 'ignore', env: { ...process.env, HAXJOBS_DEV_HOME: home } })
      child.unref()
      writeFileSync(pidFile(), String(child.pid))
      await wait(out.services)
    }
    console.log(JSON.stringify(out, null, 2))
  } else if (cmd === 'services') {
    const running = await startDevServices({ home })
    console.log(`development test services on ${running.url}`)
    const shut = () => { running.close().finally(() => process.exit(0)) }
    process.on('SIGTERM', shut); process.on('SIGINT', shut)
  } else if (cmd === 'stop') {
    stop(); console.log('development test services stopped')
  } else if (cmd === 'status') {
    console.log(JSON.stringify(devStatus({ home }), null, 2))
  } else { throw new Error('use reset, status, services or stop') }
} catch (error) { console.error(String(error?.message ?? error)); process.exit(1) }

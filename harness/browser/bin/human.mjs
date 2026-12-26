#!/usr/bin/env node
// Human mode (Plan 012.5) for the owner: what today's counts, waits and stops are, and clearing a stop.
//   node harness/browser/bin/human.mjs status
//   node harness/browser/bin/human.mjs clear <site>     only on the owner's word, after the owner has dealt with the check
//   node harness/browser/bin/human.mjs open-hours <site|all> --until HH:MM [--reason "..."]   the owner's one-off exception
import { createHuman } from '../lib/human.mjs'
import { readPlace } from '../../../hj/lib/place.mjs'
import { findRoot } from '../../../hj/lib/root.mjs'

const [cmd = 'status', site] = process.argv.slice(2)
let root = process.env.HAXJOBS_WORKSPACE || process.cwd()
try { root = findRoot(root) } catch { /* no person folder nearby: UTC */ }
let zone = 'UTC'
try { zone = readPlace(root).timeZone || 'UTC' } catch { /* no saved place: UTC */ }
const h = createHuman({ zone })
if (cmd === 'status') {
  const s = h.status()
  for (const x of h.sites) {
    const c = s.counts[x.platform]?.day ?? {}
    const stop = s.stops[x.platform]
    const caps = x.pace ? h.capsNow(x).day : {}
    console.log(`${x.platform}: ${['actions', 'page_views', 'profiles', 'searches'].map((k) => `${k.replace('_', ' ')} ${c[k] ?? 0}/${caps[k] ?? '-'}`).join(', ')}${stop ? `; STOPPED at ${stop.at}: ${stop.reason}${stop.cleared ? ` (cleared by ${stop.cleared.by})` : ''}` : ''}`)
  }
  const last = s.events.slice(-5)
  if (last.length) console.log('recent:', ...last.map((e) => `\n  ${e.at} ${e.site} ${e.kind}${e.reason ? `: ${e.reason}` : ''}`))
} else if (cmd === 'clear') {
  if (!site) { console.error('usage: human.mjs clear <site>'); process.exit(2) }
  console.log(h.clear(site, 'owner') ? `${site}: the stop is cleared; human mode carries on` : `${site}: not stopped today`)
} else if (cmd === 'open-hours') {
  const arg = (k) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : undefined }
  if (!site || !arg('until')) { console.error('usage: human.mjs open-hours <site|all> --until HH:MM [--reason "..."]'); process.exit(2) }
  const until = h.openHours(site, arg('until'), 'owner', arg('reason') ?? '')
  const clock = new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(until)
  console.log(`${site}: open outside the usual hours until ${until.toISOString()} (${clock} ${zone}); every other rule still holds`)
} else { console.error('usage: human.mjs status | clear <site> | open-hours <site|all> --until HH:MM'); process.exit(2) }

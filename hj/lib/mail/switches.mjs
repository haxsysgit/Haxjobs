// Plan 011.5 M0: the switches that say what Hax may do with mail, kept in campaign/mail/switches.json.
//
// Every write starts off. Only the exact value "on" turns a switch on; a missing file, a missing key or any other
// value (including "ON", true or another word) is off. The read path never asks here: reading mail needs no switch.
// Write tools call requireSwitch before they touch the provider, so a switch that is off means no provider call and
// no mailbox change at all.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { paths } from '../root.mjs'

export const SWITCHES_FILE = 'switches.json'
export const SWITCH_KEYS = ['filing', 'drafts', 'notify']
export const SWITCH_DEFAULTS = Object.freeze({ filing: 'off', drafts: 'off', notify: 'off' })

/** The switches file for a campaign root. */
export const switchesPath = (root) => join(paths(root).mail, SWITCHES_FILE)

/**
 * Reads the switches for `root`: always an object with every known key as "on" or "off". A missing file means all
 * off. A file that cannot be parsed stops writes with a clear error rather than guessing.
 */
export function mailSwitches(root) {
  const file = switchesPath(root)
  const out = { ...SWITCH_DEFAULTS }
  if (!existsSync(file)) return out
  let raw
  try {
    raw = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))
  } catch (err) {
    throw new Error(`mail: ${SWITCHES_FILE} is not valid JSON (${err.message}); every switch stays off until it is fixed`)
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error(`mail: ${SWITCHES_FILE} must hold a JSON object of switch names to "on" or "off"`)
  }
  for (const key of SWITCH_KEYS) out[key] = typeof raw[key] === 'string' && raw[key].trim() === 'on' ? 'on' : 'off'
  return out
}

/** Whether one switch is on. Unknown switch names are always off. */
export function isSwitchOn(root, key) {
  if (!SWITCH_KEYS.includes(key)) return false
  return mailSwitches(root)[key] === 'on'
}

/** Throws unless `key` is on. `what` names the action in the refusal (for example "file mail in Gmail"). */
export function requireSwitch(root, key, what) {
  if (isSwitchOn(root, key)) return
  const shown = what ? ` ${what} is refused` : ''
  throw new Error(`mail:${shown}: the "${key}" switch is off in campaign/mail/${SWITCHES_FILE}; only the person can turn it on`)
}

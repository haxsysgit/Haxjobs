// Plan 041 audit: a person's optional automation and voice choices, kept in their pack rather than baked into shared
// code. Missing or invalid config means the safe plain defaults: no automatic overdue binning, no rule 29 platform
// skip, and no owner voice or cover-shape rules. The owner's live pack carries the settings they chose.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { paths } from './root.mjs'

export const AUTOMATION_FILE = 'campaign/surfaces/automation.json'
export const AUTOMATION_SCHEMA = 'hax.automation/1'
const FLAGS = ['cover_shape', 'timing', 'colon_list', 'contrast', 'windup', 'age_degree', 'right_to_work_section']
const PLAIN = Object.freeze({ enabled: false, ...Object.fromEntries(FLAGS.map((f) => [f, false])) })
const DEFAULTS = Object.freeze({ overdue_bin: false, rule29: Object.freeze({ enabled: false, titles: [], employers: [] }), voice: PLAIN, browser: Object.freeze({ sites: Object.freeze({}) }) })

function cleanList(value) { return Array.isArray(value) ? value.map((x) => String(x).trim().toLowerCase()).filter(Boolean) : [] }

/** Reads the person's optional automation config; never throws. Invalid or missing config falls back to plain defaults. */
export function readAutomation(root) {
  const file = join(paths(root).root, ...AUTOMATION_FILE.split('/'))
  if (!existsSync(file)) return { ...DEFAULTS, error: null }
  try {
    const doc = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))
    if (!doc || typeof doc !== 'object' || Array.isArray(doc)) throw new Error('automation config must be a JSON object')
    if (doc.schema !== AUTOMATION_SCHEMA) throw new Error(`automation schema must be "${AUTOMATION_SCHEMA}"`)
    if (doc.overdue_bin !== undefined && typeof doc.overdue_bin !== 'boolean') throw new Error('overdue_bin must be true or false')
    if (doc.rule29 !== undefined && (typeof doc.rule29 !== 'object' || doc.rule29 === null || Array.isArray(doc.rule29))) throw new Error('rule29 must be an object')
    for (const key of ['titles', 'employers']) if (doc.rule29?.[key] !== undefined && !Array.isArray(doc.rule29[key])) throw new Error(`rule29.${key} must be a list`)
    const voiceDoc = doc.voice && typeof doc.voice === 'object' && !Array.isArray(doc.voice) ? doc.voice : {}
    const voice = { enabled: voiceDoc.enabled === true, ...Object.fromEntries(FLAGS.map((f) => [f, voiceDoc[f] === true])) }
    const r29 = doc.rule29 && typeof doc.rule29 === 'object' && !Array.isArray(doc.rule29) ? doc.rule29 : {}
    const browserDoc = doc.browser && typeof doc.browser === 'object' && !Array.isArray(doc.browser) ? doc.browser : {}
    const sitesDoc = browserDoc.sites && typeof browserDoc.sites === 'object' && !Array.isArray(browserDoc.sites) ? browserDoc.sites : {}
    const sites = {}
    for (const [platform, raw] of Object.entries(sitesDoc)) {
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error(`browser.sites.${platform} must be an object`)
      if (raw.owner_presses !== undefined && (!Array.isArray(raw.owner_presses) || raw.owner_presses.some((x) => typeof x !== 'string'))) throw new Error(`browser.sites.${platform}.owner_presses must be a list of patterns`)
      if (raw.pace !== undefined && (!raw.pace || typeof raw.pace !== 'object' || Array.isArray(raw.pace))) throw new Error(`browser.sites.${platform}.pace must be an object`)
      sites[platform] = { ...(raw.owner_presses ? { owner_presses: [...raw.owner_presses] } : {}), ...(raw.pace ? { pace: { ...raw.pace } } : {}) }
    }
    return {
      overdue_bin: doc.overdue_bin === true,
      rule29: { enabled: r29.enabled === true, titles: cleanList(r29.titles), employers: cleanList(r29.employers) },
      voice,
      browser: { sites },
      error: null,
    }
  } catch (error) {
    return { ...DEFAULTS, error: String(error?.message ?? error) }
  }
}

/** Whether this role or employer is one the person asked to leave out (empty list by default). */
export function rule29Match(config, { role = '', company = '', url = '' } = {}) {
  if (!config?.enabled) return false
  const host = (() => { try { return new URL(String(url ?? '')).hostname.toLowerCase() } catch { return '' } })()
  const c = String(company ?? '').toLowerCase(), r = String(role ?? '').toLowerCase()
  if ((config.employers ?? []).some((t) => c.includes(t) || host.includes(t))) return true
  if ((config.titles ?? []).some((t) => r.includes(t))) return true
  return false
}

// Plan 053b slices 4 and 5: the existing source, site, role and guide mechanisms Creator Hax may build through. Hax
// routes a typed job; Creator Hax returns the draft in the shape's existing form; the host checks it before the card and
// applies it only after the person's yes and a verified grant. Nothing here creates a new tool, plugin or permission.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { addRecipe, proposeRecipe, readRecipe, updateRecipe } from './watchrecipes.mjs'
import { siteSet } from './write.mjs'
import { addAgent, readRoster } from './agents.mjs'
import { paths } from './root.mjs'
import { withLock } from './lock.mjs'

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const ROLE_FIELDS = ['id', 'name', 'team_name', 'purpose', 'instructions', 'area']
const SKILL_FIELDS = ['id', 'name', 'description', 'guide']
const SITE_FIELDS = ['name', 'add', 'sets']
const plain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const text = (v) => typeof v === 'string' && v.trim().length > 0
const clean = (v) => String(v ?? '').replace(/\s+/g, ' ').trim()
const sourceFields = ['title', 'purpose', 'sources', 'searches', 'filters', 'limits', 'stop_rules', 'evidence', 'runs_for']

function checkTextFields(value, fields, where) {
  if (!plain(value)) throw new Error(`${where} must be a plain object`)
  const extra = Object.keys(value).filter((k) => !fields.includes(k))
  if (extra.length) throw new Error(`${where}: unknown field${extra.length > 1 ? 's' : ''} ${extra.map((k) => `"${k}"`).join(', ')}`)
  return value
}

function recipeOf(payload) {
  const recipe = payload?.recipe
  if (!plain(recipe)) throw new Error('a source result needs recipe: the existing watch recipe in its saved shape')
  return recipe
}

/** Check a source recipe through the existing watch recipe code, without saving it. */
export function checkSource(root, payload, { now = new Date() } = {}) {
  const recipe = recipeOf(payload)
  const out = proposeRecipe(root, recipe, { by: 'hax', model: 'haxjobs-creator', now })
  return { ok: true, action: out.action, id: out.id, recipe: out.recipe, said: out.summary }
}

function applySource(root, payload, { now = new Date() } = {}) {
  const checked = checkSource(root, payload, { now })
  const recipe = payload.recipe
  if (checked.action === 'add') {
    const saved = addRecipe(root, recipe, { by: 'hax', model: 'haxjobs-creator', now, summary: `Added source "${clean(recipe.title)}" for this person.` })
    return { recipe: saved, said: `Added the watch source "${saved.title}". It is read when the person's strategy asks for it.` }
  }
  if (checked.action === 'update') {
    const id = recipe.id
    const changes = {}
    for (const field of sourceFields) if (Object.hasOwn(recipe, field)) changes[field] = recipe[field]
    const saved = updateRecipe(root, id, changes, { by: 'hax', model: 'haxjobs-creator', now, summary: `Updated source "${clean(recipe.title)}" for this person.` })
    return { recipe: saved, said: `Updated the watch source "${saved.title}".` }
  }
  return { recipe: checked.recipe ?? readRecipe(root, recipe.id), said: checked.said, unchanged: true }
}

/** Check a person's site record through the existing site-record code, without saving it. */
export function checkSite(root, payload) {
  const site = checkTextFields(payload?.site, SITE_FIELDS, 'the site result')
  if (!text(site.name)) throw new Error('a site result needs name: the employer or site name')
  if (site.platform) throw new Error('a site recipe may not change the shared platform registry; name this person\'s employer')
  if (site.add !== undefined && site.add !== null && !['employer', 'agency', 'job_board'].includes(site.add)) throw new Error('site add must be employer, agency or job_board')
  if (site.sets !== undefined && !Array.isArray(site.sets)) throw new Error('site sets must be a list of key=value changes')
  const out = siteSet(root, { name: site.name, add: site.add ?? null, sets: (site.sets ?? []).map(String), dryRun: true })
  return { ok: true, entry: out.entry, changes: out.changed, added: out.added }
}

function applySite(root, payload) {
  checkSite(root, payload)
  const site = payload.site
  mkdirSync(paths(root).sites, { recursive: true })
  const out = siteSet(root, { name: site.name, add: site.add ?? null, sets: (site.sets ?? []).map(String) })
  return { site: out.entry, additions: out.changed, said: `${out.added ? 'Added' : 'Updated'} the site record for "${out.entry}".` }
}

/** Check a specialist role through the existing team agent roster, without adding it. */
export function checkRole(root, payload) {
  const role = checkTextFields(payload?.role, ROLE_FIELDS, 'the role result')
  if (!SLUG.test(String(role.id ?? ''))) throw new Error('the role needs an id of lower-case letters, numbers and single hyphens')
  for (const field of ['name', 'purpose', 'instructions', 'area']) if (!text(role[field])) throw new Error(`the role needs ${field} in plain words`)
  if (role.name.length > 80 || role.team_name?.length > 80 || role.purpose.length > 400 || role.instructions.length > 8000 || role.area.length > 120) throw new Error('the role fields are too long')
  if (role.team_name !== undefined && !text(role.team_name)) throw new Error('the role team_name must be plain words when given')
  const roster = readRoster(root)
  if (roster.agents.some((a) => a.id === role.id)) throw new Error(`the team already has an agent with id "${role.id}"`)
  if (role.team_name && roster.agents.some((a) => (a.team_name ?? a.name) === role.team_name)) throw new Error(`the team already has an agent shown as "${role.team_name}"`)
  return { ok: true, role: { ...role } }
}

function applyRole(root, payload, { now = new Date() } = {}) {
  checkRole(root, payload)
  const r = payload.role
  const out = addAgent(root, {
    id: r.id, name: r.name, ...(r.team_name !== undefined ? { team_name: r.team_name } : {}), purpose: r.purpose,
    instructions: r.instructions, area: r.area, by: 'person', why: 'The person said yes to the role card', now,
  })
  return { agent: out.agent, said: `Added the ${out.agent.name} role to this person's team.` }
}

function skillOf(payload) {
  const skill = checkTextFields(payload?.skill, SKILL_FIELDS, 'the guide result')
  if (!SLUG.test(String(skill.id ?? ''))) throw new Error('the guide needs an id of lower-case letters, numbers and single hyphens')
  if (!text(skill.name) || skill.name.length > 80) throw new Error('the guide needs a short name')
  if (!text(skill.description) || skill.description.length > 400) throw new Error('the guide needs a short description of when to use it')
  if (!text(skill.guide)) throw new Error('the guide needs guide words for the person\'s own skill')
  if (skill.guide.length > 20000) throw new Error('the guide is too long')
  return skill
}

/** Check a person's guide as the existing SKILL.md form, without writing it. */
export function checkGuide(root, payload) {
  const skill = skillOf(payload)
  return { ok: true, skill: { id: skill.id, name: clean(skill.name), description: clean(skill.description) } }
}

function skillFile(root, id) {
  return join(paths(root).root, '.agents', 'skills', id, 'SKILL.md')
}

function applyGuide(root, payload, { now = new Date() } = {}) {
  checkGuide(root, payload)
  const skill = skillOf(payload)
  const file = skillFile(root, skill.id)
  mkdirSync(dirname(file), { recursive: true })
  const textOut = `---\nname: ${clean(skill.name)}\ndescription: ${clean(skill.description)}\n---\n\n${String(skill.guide).trim()}\n`
  withLock(file, () => {
    const old = existsSync(file) ? readFileSync(file, 'utf8') : null
    if (old === textOut) return
    writeFileSync(`${file}.new`, textOut)
    renameSync(`${file}.new`, file)
  })
  return { skill: { id: skill.id, name: clean(skill.name), description: clean(skill.description), file: `.agents/skills/${skill.id}/SKILL.md`, updated_at: now.toISOString() }, said: `Saved the guide "${clean(skill.name)}" for this person.` }
}

/** Run the existing check for one open extension shape; no writes. */
export function checkExtension(root, shape, payload, { now = new Date() } = {}) {
  if (shape === 'source') return checkSource(root, payload, { now })
  if (shape === 'site') return checkSite(root, payload)
  if (shape === 'role') return checkRole(root, payload)
  if (shape === 'skill') return checkGuide(root, payload)
  throw new Error(`no existing extension check for shape "${shape}"`)
}

/** Apply one checked extension through its existing mechanism. The host calls this only after the person's yes. */
export function applyExtension(root, shape, payload, { now = new Date() } = {}) {
  if (shape === 'source') return applySource(root, payload, { now })
  if (shape === 'site') return applySite(root, payload, { now })
  if (shape === 'role') return applyRole(root, payload, { now })
  if (shape === 'skill') return applyGuide(root, payload, { now })
  throw new Error(`no existing extension mechanism for shape "${shape}"`)
}

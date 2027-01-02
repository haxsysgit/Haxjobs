// Plan 053b slices 4 and 5: the existing source, site, role and guide mechanisms Creator Hax may build through. Hax
// routes a typed job; Creator Hax returns the draft in the shape's existing form; the host checks it before the card and
// applies it only after the person's yes and a verified grant. Nothing here creates a new tool, plugin or permission.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { addRecipe, proposeRecipe, readRecipe, removeRecipe, updateRecipe } from './watchrecipes.mjs'
import { siteSet } from './write.mjs'
import { addAgent, readRoster, setAgentState } from './agents.mjs'
import { homeFor, paths } from './root.mjs'
import { isShippedSkillName } from './skill-install.mjs'
import { withLock } from './lock.mjs'
import { rulesList, retireRule } from './person-rules.mjs'
import { checkEmployers } from './campaign-sources.mjs'
import { loadRegistry } from './sites.mjs'
import { checkTool, applyTool, turnOffTool, normaliseToolDraft } from './made-tools.mjs'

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
export function checkGuide(root, payload, { home = homeFor(root) } = {}) {
  const skill = skillOf(payload)
  if (isShippedSkillName(skill.id, { home })) throw new Error(`the guide id "${skill.id}" is a shipped skill name; choose another id`)
  return { ok: true, skill: { id: skill.id, name: clean(skill.name), description: clean(skill.description) } }
}

function skillFile(home, id) {
  return join(home, '.agents', 'skills', id, 'SKILL.md')
}

function applyGuide(root, payload, { now = new Date(), home = homeFor(root) } = {}) {
  checkGuide(root, payload, { home })
  const skill = skillOf(payload)
  const file = skillFile(home, skill.id)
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
export function checkExtension(root, shape, payload, { now = new Date(), home = homeFor(root) } = {}) {
  if (shape === 'source') return checkSource(root, payload, { now })
  if (shape === 'site') return checkSite(root, payload)
  if (shape === 'role') return checkRole(root, payload)
  if (shape === 'skill') return checkGuide(root, payload, { home })
  if (shape === 'tool') return checkTool(root, payload, { now })
  throw new Error(`no existing extension check for shape "${shape}"`)
}

/** Apply one checked extension through its existing mechanism. The host calls this only after the person's yes. */
export function applyExtension(root, shape, payload, { now = new Date(), home = homeFor(root) } = {}) {
  if (shape === 'source') return applySource(root, payload, { now })
  if (shape === 'site') return applySite(root, payload, { now })
  if (shape === 'role') return applyRole(root, payload, { now })
  if (shape === 'skill') return applyGuide(root, payload, { now, home })
  if (shape === 'tool') return applyTool(root, payload, { now })
  throw new Error(`no existing extension mechanism for shape "${shape}"`)
}


/** Turn one active extension off through its existing store, keeping a way back where that store already does. */
export function turnOffExtension(root, shape, payload, { now = new Date(), home = homeFor(root) } = {}) {
  if (shape === 'rule') {
    const spec = payload?.rule
    if (!plain(spec) || !text(spec.says)) throw new Error('the rule result has no rule words to turn off')
    const found = rulesList(root).rules.find((r) => r.state === 'active' && clean(r.says) === clean(spec.says))
    if (!found) throw new Error('that rule is not in force for this person')
    retireRule(root, found.id, { words: 'Turned off in the Workshop', now, by: 'person' })
    return { target: { id: found.id }, said: `Turned off the rule: ${found.says}` }
  }
  if (shape === 'source') {
    const recipe = payload?.recipe
    if (!plain(recipe) || !text(recipe.id)) throw new Error('the source result has no saved source to turn off')
    const removed = removeRecipe(root, recipe.id, { by: 'person', model: 'haxjobs-host', now, summary: `Turned off the source "${clean(recipe.title)}" in the Workshop.` })
    return { target: { id: recipe.id }, said: `Turned off the watch source "${removed.title}".` }
  }
  if (shape === 'site') {
    const site = checkTextFields(payload?.site, SITE_FIELDS, 'the site result')
    const file = join(paths(root).sites, 'employers.json')
    const removed = withLock(file, () => {
      if (!existsSync(file)) throw new Error('that site record is not saved for this person')
      const doc = JSON.parse(readFileSync(file, 'utf8'))
      const list = Array.isArray(doc.employers) ? doc.employers : []
      const at = list.findIndex((e) => String(e?.name ?? '').trim().toLowerCase() === clean(site.name).toLowerCase())
      if (at < 0) throw new Error('that site record is not saved for this person')
      const [gone] = list.splice(at, 1)
      const problems = checkEmployers(list, loadRegistry().sites.map((x) => x.platform))
      if (problems.length) throw new Error(`the site record cannot be turned off safely: ${problems.join('; ')}`)
      writeFileSync(file, JSON.stringify({ ...doc, employers: list }, null, 2) + '\n')
      return gone
    })
    return { target: { name: clean(site.name) }, said: `Turned off the site record for "${clean(removed.name)}".` }
  }
  if (shape === 'role') {
    const role = checkTextFields(payload?.role, ROLE_FIELDS, 'the role result')
    setAgentState(root, { id: role.id, state: 'paused', why: 'Turned off in the Workshop', by: 'person', now })
    return { target: { id: role.id }, said: `Paused the ${clean(role.name)} role.` }
  }
  if (shape === 'skill') {
    const skill = skillOf(payload)
    if (isShippedSkillName(skill.id, { home })) throw new Error('a shipped skill cannot be turned off here')
    const from = dirname(skillFile(home, skill.id))
    if (!existsSync(from)) throw new Error('that guide is not saved for this person')
    const off = join(home, '.agents', 'creator-off', 'skills')
    mkdirSync(off, { recursive: true })
    let to = join(off, skill.id)
    if (existsSync(to)) to = `${to}-${Date.now()}`
    renameSync(from, to)
    return { target: { id: skill.id }, said: `Turned off the guide "${clean(skill.name)}".` }
  }
  if (shape === 'tool') {
    const draft = normaliseToolDraft(root, payload)
    return turnOffTool(root, draft.id, { now })
  }
  throw new Error(`no existing extension mechanism for shape "${shape}"`)
}

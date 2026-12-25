// Plan 042 S6: a careful bridge from the old watch files to saved recipes. It only imports what the generic readers
// already understand (sitemap careers sites), reports everything else plainly, and writes nothing unless asked. Live
// migration is an owner gate: run this dry first and review the report.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { paths } from './root.mjs'
import { addRecipe } from './watchrecipes.mjs'

export const MIGRATE_SCHEMA = 'hax.watchImport/1'
const readJson = (file) => { try { return JSON.parse(readFileSync(file, 'utf8')) } catch { return null } }
const clean = (v) => (typeof v === 'string' ? v.trim() : '')
const slug = (v) => clean(v).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40)
const dayOf = (d) => new Date(d).toISOString().slice(0, 10)
// Old filters are regular expressions; recipe filters are literal words and places. This keeps the plain alternatives
// as keywords, drops regex-only constructs, and says plainly that the old rules were approximated.
function oldFilterWords(value, { max = 60 } = {}) {
  const text = clean(value)
  if (!text) return []
  const out = []
  for (const part of text.split('|')) {
    let word = part.replace(/\\b/g, ' ').replace(/\\/g, ' ').replace(/\(\?[^)]*\)/g, ' ').replace(/[()\[\]{}^$*+?]/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase()
    if (word.length < 2 || word.length > 40) continue
    if (!/^[a-z0-9][a-z0-9 .&/-]*$/.test(word)) continue
    if (word === 'u s' || word === 'gb') continue
    if (!out.includes(word)) out.push(word)
    if (out.length >= max) break
  }
  return out
}

const BOARD_FEED = {
  ashby: (slug) => `https://api.ashbyhq.com/posting-api/job-board/${slug}`,
  greenhouse: (slug) => `https://boards-api.greenhouse.io/v1/boards/${slug}/jobs`,
  lever: (slug) => `https://api.lever.co/v0/postings/${slug}?mode=json`,
  workable: (slug) => `https://apply.workable.com/api/v1/widget/accounts/${slug}`,
  pinpoint: (slug) => `https://${slug}.pinpointhq.com/postings.json`,
  recruitee: (slug) => `https://${slug}.recruitee.com/api/offers/`,
  smartrecruiters: (slug) => `https://api.smartrecruiters.com/v1/companies/${slug}/postings?limit=100`,
  bamboohr: (slug) => `https://${slug}.bamboohr.com/careers/list`,
  workday: (slug) => { const [host, tenant, site] = slug.split('/'); return host && tenant && site ? `https://${host}.myworkdayjobs.com/wday/cxs/${tenant}/${site}/jobs` : null },
  eploy: (slug) => `https://${slug}/vacancies/vacancy-search-results.aspx`,
  teamtailor: (slug) => `https://${slug.includes('.') ? slug : `${slug}.teamtailor.com`}/jobs.rss`,
}



/**
 * Read the old watch files and build recipe drafts for the parts a generic reader can run. Returns
 * `{ drafts, unsupported, counts, old_files }`; writes nothing. Every draft keeps a plain evidence link and date.
 */
export function buildWatchImport(root, { now = new Date(), model = 'deepseek-flash' } = {}) {
  const dir = join(paths(root).root, 'campaign', 'watch')
  const at = new Date(now)
  const files = ['sources.json', 'boards.json', 'sweep.json', 'careers-sites.json', 'notices.json', 'recon.json']
  const old = Object.fromEntries(files.map((f) => [f, readJson(join(dir, f))]))
  const unsupported = []
  const drafts = []
  const oldFilters = old['sources.json']?.filters && typeof old['sources.json'].filters === 'object' ? old['sources.json'].filters : {}
  const includeKeywords = oldFilterWords(oldFilters.title_include)
  const excludeKeywords = oldFilterWords(oldFilters.title_exclude)
  const places = oldFilterWords(oldFilters.location_include, { max: 30 })
  const hadOldFilters = Boolean(clean(oldFilters.title_include) || clean(oldFilters.title_exclude) || clean(oldFilters.location_include) || clean(oldFilters.remote_not_uk) || oldFilters.seed_max_age_hours !== undefined || oldFilters.remote !== undefined)
  if (hadOldFilters) unsupported.push({ file: 'sources.json', what: 'old board filter rules', why: 'title and place regex filters are approximated as literal keywords and places in the imported recipes; per-board min hours, driving licence, remote-not-UK and age windows are not carried, so review before any live run' })
  const careers = Array.isArray(old['careers-sites.json']?.sites) ? old['careers-sites.json'].sites : []
  const usable = []
  for (const site of careers) {
    const id = slug(site?.id ?? site?.employer)
    const sitemap = clean(site?.sitemap ?? site?.location)
    const reader = clean(site?.reader) || 'sitemap-jsonld'
    if (!id || !/^https?:\/\//i.test(sitemap)) { unsupported.push({ file: 'careers-sites.json', id: clean(site?.id) || null, why: 'no usable site id or sitemap address' }); continue }
    if (reader !== 'sitemap-jsonld') { unsupported.push({ file: 'careers-sites.json', id, why: `reader "${reader}" is not a recipe reader yet` }); continue }
    usable.push({ id, sitemap, reader, job_url: clean(site?.job_url) || null, employer: clean(site?.employer) || null })
  }
  for (let i = 0; i < usable.length; i += 20) {
    const group = usable.slice(i, i + 20)
    const n = Math.floor(i / 20) + 1
    const sources = group.map((s) => ({ type: 'sitemap-jsonld', id: s.id, location: s.sitemap, reader: 'sitemap-jsonld', ...(s.job_url || s.employer ? { hints: { ...(s.job_url ? { job_url: s.job_url } : {}), ...(s.employer ? { employer: s.employer } : {}) } } : {}) }))
    drafts.push({
      schema: 'hax.watchrecipe/1', version: 1, id: `old-careers-sites-${n}`, title: `Old careers sites, group ${n}`, purpose: 'Watch the employer careers sites that were already in the old watch list.',
      sources, searches: [], filters: { include_keywords: includeKeywords, exclude_keywords: excludeKeywords, places, rules: [] },
      limits: { max_results: 200, search_budget: 20 }, stop_rules: { max_empty_reads: null, stop_at_max_results: true },
      evidence: group.map((s) => ({ why: `Imported from the old careers sites list for ${s.employer || s.id}. The reader still needs review before this recipe goes live.`, url: s.sitemap, date: dayOf(at), source_id: s.id })),
      by: 'hax', model: clean(model) || 'deepseek-flash',
    })
  }
  // Employer boards: one ats-board recipe per supported system (up to 20 boards a recipe). ATS systems that need a POST
  // or form postback stay unsupported and are listed once.
  const rawCompanies = old['sources.json']?.companies
  const companies = Array.isArray(rawCompanies) ? rawCompanies : (rawCompanies && typeof rawCompanies === 'object' ? Object.entries(rawCompanies).map(([key, value]) => ({ name: key, ...(value && typeof value === 'object' ? value : {}) })) : [])
  const bySystem = new Map()
  const skippedBoards = []
  for (const company of companies) {
    const ats = clean(company?.ats).toLowerCase()
    const board = clean(company?.slug ?? company?.board)
    const make = BOARD_FEED[ats]
    if (!ats || !board || typeof make !== 'function' || !make(board)) { skippedBoards.push({ name: clean(company?.name) || board || 'board', ats: ats || null }); continue }
    if (!bySystem.has(ats)) bySystem.set(ats, [])
    bySystem.get(ats).push({ system: ats, board, name: clean(company?.name) || board, location: make(board) })
  }
  let boardsImported = 0
  for (const [system, boards] of [...bySystem.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    for (let i = 0; i < boards.length; i += 20) {
      const group = boards.slice(i, i + 20)
      const n = Math.floor(i / 20) + 1
      boardsImported += group.length
      const sources = group.map((b) => ({ type: 'ats-board', id: slug(`${b.system}-${b.board}`), location: b.location, reader: 'ats-board', hints: { system: b.system, board: b.board, employer: b.name } }))
      drafts.push({
        schema: 'hax.watchrecipe/1', version: 1, id: `old-ats-${system}-${n}`.slice(0, 60), title: `Old ${system} boards, group ${n}`, purpose: `Watch the ${system} employer boards that were already in the old watch list.`,
        sources, searches: [], filters: { include_keywords: includeKeywords, exclude_keywords: excludeKeywords, places, rules: [] },
        limits: { max_results: 200, search_budget: 20 }, stop_rules: { max_empty_reads: null, stop_at_max_results: true },
        evidence: group.map((b) => ({ why: `Imported from the old ${system} board list for ${b.name}. Dry run before this recipe goes live.`, url: b.location, date: dayOf(at), source_id: slug(`${b.system}-${b.board}`) })),
        by: 'hax', model: clean(model) || 'deepseek-flash',
      })
    }
  }
  const counts = {
    careers_sites: careers.length, careers_imported: usable.length,
    boards: companies.length, boards_imported: boardsImported, boards_skipped: skippedBoards.length,
    sweep_systems: old['sweep.json']?.systems && typeof old['sweep.json'].systems === 'object' ? Object.keys(old['sweep.json'].systems).length : 0,
    notices_queries: Array.isArray(old['notices.json']?.queries) ? old['notices.json'].queries.length : 0,
    recon_questions: Array.isArray(old['recon.json']?.questions) ? old['recon.json'].questions.length : 0,
  }
  if (skippedBoards.length > 0) { const systems = [...new Set(skippedBoards.map((b) => b.ats).filter(Boolean))].sort(); unsupported.push({ file: 'sources.json', what: `${skippedBoards.length} employer board${skippedBoards.length === 1 ? '' : 's'}`, why: `ATS systems${systems.length ? ` ${systems.join(', ')}` : ''} need a POST or form postback, or have no board slug, so they stay on the old watch for now` }) }
  if (counts.sweep_systems > 0) unsupported.push({ file: 'sweep.json', what: `${counts.sweep_systems} sweep systems`, why: 'sweep is discovery research, not a scheduled recipe; keep it as Hax research that records source findings and recipe updates' })
  if (counts.notices_queries > 0) unsupported.push({ file: 'notices.json', what: `${counts.notices_queries} notice queries`, why: 'notices name employers to watch, not roles; they stay research until a separate employer-watch path exists' })
  if (counts.recon_questions > 0) unsupported.push({ file: 'recon.json', what: `${counts.recon_questions} recon questions`, why: 'recon runs browser searches at the person\'s pace; keep it as Hax research, not a scheduled recipe' })
  return { schema: MIGRATE_SCHEMA, at: at.toISOString().replace(/\.\d{3}Z$/, 'Z'), drafts, unsupported, counts, old_files: files.filter((f) => existsSync(join(dir, f))) }
}

/** Dry run by default. With `write: true`, adds each draft as a saved recipe and returns what was added or refused. */
export function importOldWatch(root, { now = new Date(), model = 'deepseek-flash', write = false, by = 'hax' } = {}) {
  const plan = buildWatchImport(root, { now, model })
  if (!write) return { ...plan, dry_run: true, added: [], refused: [] }
  const added = []
  const refused = []
  for (const draft of plan.drafts) {
    try { const saved = addRecipe(root, draft, { now: new Date(now), by, model: draft.model, summary: 'Imported from the old watch files; dry run first.' }); added.push({ id: saved.id, version: saved.version }) } catch (error) { refused.push({ id: draft.id, error: String(error?.message ?? error).slice(0, 240) }) }
  }
  return { ...plan, dry_run: false, added, refused }
}

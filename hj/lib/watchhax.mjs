// Plan 048 slice 8: the job boards a strategy reads, written by Hax. Boards are tried before they are saved, so Hax and
// the person see what would be kept, what would be left out, and why. Saving starts nothing: they are read only once an
// agreed strategy names them.
import { dryRunRecipe, proposeRecipe, readRecipe, readRecipeRuns, readRecipes, addRecipe, updateRecipe } from './watchrecipes.mjs'
import { readerAsk } from './watchloop.mjs'
import { READER_TYPES, readSources, toRecipeInput } from './watchreaders.mjs'
import { makeFetchText } from './watchfetch.mjs'
import { readStrategyRecords, stepsOf } from './strategy.mjs'

const SHOWN = 15
const BODY = ['title', 'purpose', 'sources', 'searches', 'filters', 'limits', 'stop_rules', 'evidence']
const fail = (message) => { throw new Error(`boards: ${message}`) }

/** What each kind of place needs, for whoever writes the boards. */
export const PLACES = Object.freeze({
  'ats-board': 'one employer\'s own hiring system; give its feed address, one of hiring_systems, with their name for BOARD',
  'json-feed': 'a public JSON list of jobs',
  rss: 'an RSS or Atom feed, which many job boards offer for a search',
  'html-list': 'a page that lists links to jobs; hints name the parts of the page if the plain read finds nothing',
  'jsonld-page': 'a page holding job details marked up for search engines',
  'sitemap-jsonld': 'an employer\'s site map, whose job pages are then read',
})

/** The public feeds of the hiring systems HaxJobs can read. The address alone says which system and whose board it is. */
export const HIRING_SYSTEMS = Object.freeze({
  ashby: 'https://api.ashbyhq.com/posting-api/job-board/BOARD',
  greenhouse: 'https://boards-api.greenhouse.io/v1/boards/BOARD/jobs',
  lever: 'https://api.lever.co/v0/postings/BOARD?mode=json',
  workable: 'https://apply.workable.com/api/v1/widget/accounts/BOARD',
  pinpoint: 'https://BOARD.pinpointhq.com/postings.json',
  recruitee: 'https://BOARD.recruitee.com/api/offers/',
  smartrecruiters: 'https://api.smartrecruiters.com/v1/companies/BOARD/postings?limit=100',
  bamboohr: 'https://BOARD.bamboohr.com/careers/list',
  teamtailor: 'https://BOARD.teamtailor.com/jobs.rss',
  // Workday's BOARD is in three parts, all in the employer's own careers address: HOST.myworkdayjobs.com, TENANT and SITE.
  workday: 'https://HOST.myworkdayjobs.com/wday/cxs/TENANT/SITE/jobs',
  // Only the newest dozen or so can be read; look often.
  eploy: 'https://BOARD/vacancies/vacancy-search-results.aspx',
})
const WORKDAY_RE = /^https:\/\/([a-z0-9-]+\.wd\d+)\.myworkdayjobs\.com\/wday\/cxs\/([^/?#]+)\/([^/?#]+)\/jobs/i
const SYSTEM_RE = Object.entries(HIRING_SYSTEMS).filter(([system]) => system !== 'workday').map(([system, address]) => [system, new RegExp(`^${address.replace(/[?].*$/, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace('BOARD', '([A-Za-z0-9._-]+)')}`, 'i')])
function known(source) {
  if (source?.type !== 'ats-board' || (source.hints?.system && source.hints?.board)) return source
  const workday = String(source.location ?? '').match(WORKDAY_RE)
  if (workday) return { ...source, hints: { ...source.hints, system: 'workday', board: workday.slice(1).join('/') } }
  for (const [system, re] of SYSTEM_RE) {
    const board = String(source.location ?? '').match(re)?.[1]
    if (board) return { ...source, hints: { ...source.hints, system, board } }
  }
  return source
}

/** The draft as it would be saved: whole words unless it says otherwise, and only ever for a strategy. */
function shaped(root, draft) {
  if (draft === null || typeof draft !== 'object') fail('give the boards to try')
  const current = draft.id ? readRecipe(root, draft.id) : null
  const body = Object.fromEntries(BODY.filter((k) => (draft[k] ?? current?.[k]) !== undefined).map((k) => [k, draft[k] ?? current[k]]))
  const filters = body.filters ?? {}
  if (Array.isArray(body.sources)) body.sources = body.sources.map(known)
  return {
    current,
    draft: {
      id: draft.id, searches: [], ...body,
      filters: { ...filters, match: filters.match ?? (current ? current.filters.match ?? 'part' : 'words') },
      limits: body.limits ?? { max_results: 25, search_budget: 10 },
      ...((current ? current.runs_for : 'strategy') ? { runs_for: 'strategy' } : {}),
    },
  }
}

/** Read the places now and show what would be kept and left out. Writes nothing. */
export async function tryBoards(root, input, { now = new Date(), by = 'hax', model = null, fetchText = null } = {}) {
  const { draft } = shaped(root, input)
  const { recipe } = proposeRecipe(root, draft, { now, by, model })
  const { sources, limit } = readerAsk(recipe)
  const read = await readSources(sources, { fetchText: fetchText ?? makeFetchText({}), limit })
  const out = await dryRunRecipe(root, recipe, { input: toRecipeInput(read) })
  const line = (x, why) => ({ title: x.title, employer: x.employer, place: x.evidence?.place ?? x.place ?? null, url: x.url, why })
  return {
    id: recipe.id,
    read: { places: recipe.sources.length, could_not_read: read.errors.map((e) => ({ place: e.source_id, why: e.message })), jobs_seen: out.candidates.length + out.dropped.length + out.duplicates.length },
    kept_count: out.candidates.length, kept: out.candidates.slice(0, SHOWN).map((c) => line(c, c.evidence.why)),
    left_out_count: out.dropped.length, left_out: out.dropped.slice(0, SHOWN).map((d) => line(d, d.reason)),
  }
}

/** Try the boards, then save them. Refused when nothing at all could be read. */
export async function saveBoards(root, input, { now = new Date(), by = 'hax', model = null, summary = null, fetchText = null, dryRun = false } = {}) {
  const { current, draft } = shaped(root, input)
  const tried = await tryBoards(root, input, { now, by, model, fetchText })
  if (!tried.read.jobs_seen && tried.read.could_not_read.length) fail(`none of these places could be read, so nothing was saved: ${tried.read.could_not_read.map((x) => `${x.place}: ${x.why}`).join('; ')}`)
  const options = { now, by, model, ...(summary ? { summary } : {}) }
  const { id, ...changes } = draft
  const saved = dryRun ? proposeRecipe(root, draft, options).recipe : current ? updateRecipe(root, id, changes, options) : addRecipe(root, draft, options)
  const warning = tried.kept_count ? null : tried.read.jobs_seen ? 'It read jobs but kept nothing. Look at what was left out and why before relying on it.' : 'It read the places but found no jobs in them.'
  return { saved: { id: saved.id, version: saved.version, title: saved.title }, tried, ...(warning ? { warning } : {}), then: `Name "${saved.id}" in the recipes of the strategy's look step. It is not read until that strategy is agreed.` }
}

export function listBoards(root) {
  const strategies = readStrategyRecords(root)
  const runs = readRecipeRuns(root)
  return {
    kinds_of_place: Object.fromEntries(READER_TYPES.map((t) => [t, PLACES[t]])),
    hiring_systems: HIRING_SYSTEMS,
    shape: { id: 'lower-case-with-hyphens', title: 'plain words', purpose: 'why these places', sources: [{ type: 'one of kinds_of_place', id: 'short-name', location: 'https://...' }], filters: { include_keywords: ['whole words, any one of them'], exclude_keywords: [], places: [], remote_except: ['only for someone who takes remote work: remote jobs count too, unless tied to one of these places they cannot work from'], rules: [{ field: 'title', include: ['looks at the job title alone'], exclude: [], unless: ['titles to keep although an exclude word is in them'] }] }, limits: { max_results: 25, search_budget: 10 }, evidence: [{ why: 'how you know jobs for this person are posted here', url: 'https://...', date: 'YYYY-MM-DD' }] },
    boards: readRecipes(root).map((r) => {
      const last = runs.filter((x) => x.recipe_id === r.id).at(-1)
      return { id: r.id, version: r.version, title: r.title, purpose: r.purpose, sources: r.sources, filters: r.filters, used_by: strategies.filter((s) => stepsOf(s).some((x) => x.recipes.includes(r.id))).map((s) => ({ id: s.id, title: s.title, status: s.status })), last_look: last ? { at: last.at, kept: last.counts.candidates, left_out: last.counts.dropped, failed: last.counts.failed + last.counts.missing } : null }
    }),
  }
}

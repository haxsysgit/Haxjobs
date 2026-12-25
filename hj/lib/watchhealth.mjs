// Plan 042 S6: source health for the saved watch recipes. Maps recipe run records into the shared sourceHealth
// measures so the Watch sheet, CLI and bounded report can see which sources are working, empty, failing or stale.
import { readRecipes, readRecipeRuns } from './watchrecipes.mjs'
import { sourceHealth } from './team-metrics.mjs'

export const WATCH_HEALTH_SCHEMA = 'hax.watchHealth/1'

/** Per-source runs from recipe run records, with the source type taken from the current recipe. */
export function sourceRunsFromRecipes(root) {
  let recipes = []
  try { recipes = readRecipes(root) } catch { recipes = [] }
  const typeOf = new Map()
  for (const recipe of recipes) for (const source of recipe.sources ?? []) if (!typeOf.has(source.id)) typeOf.set(source.id, source.type)
  let runs = []
  try { runs = readRecipeRuns(root) } catch { runs = [] }
  const flat = []
  for (const run of runs) {
    const reads = Array.isArray(run?.reads) ? run.reads : []
    for (const read of reads) {
      const status = String(read?.status ?? '')
      if (status === 'not_run') continue
      const empty = status === 'empty'
      const errors = status === 'failed' || status === 'missing' ? 1 : 0
      const kept = Number.isInteger(read?.kept) ? read.kept : 0
      flat.push({
        at: run.at, recipe_id: run.recipe_id, source_id: String(read?.source_id ?? 'unknown'), source_type: typeOf.get(read?.source_id) ?? 'unknown',
        empty, found: kept, candidates: Number.isInteger(read?.roles) && read.roles >= 0 ? read.roles : kept, errors,
      })
    }
  }
  return flat
}

/** Source health for the current saved recipes, with plain counts and per-source rows. */
export function watchHealth(root, { now = new Date(), staleDays = 14 } = {}) {
  const runs = sourceRunsFromRecipes(root)
  const health = sourceHealth(runs, { now, staleDays })
  const sources = Object.entries(health.by_source ?? {}).map(([key, s]) => ({
    source_id: s.source_id ?? key, source_type: s.source_type ?? 'unknown', runs: s.runs, errors: s.errors, empty_runs: s.empty_runs,
    candidates: s.candidates, last_run_at: s.last_run_at ?? null, last_success_at: s.last_success_at ?? null,
    days_since_success: s.days_since_success ?? null, stale: s.stale === true,
  })).sort((a, b) => (a.source_id < b.source_id ? -1 : a.source_id > b.source_id ? 1 : 0))
  // A place is judged by its latest look: one bad morning does not mark it as failing for ever.
  const failing = (s) => s.errors > 0 && s.last_success_at !== s.last_run_at
  const healthy = sources.filter((s) => !s.stale && !failing(s) && s.runs > 0).length
  const withErrors = sources.filter(failing).length
  const stale = sources.filter((s) => s.stale).length
  return {
    schema: WATCH_HEALTH_SCHEMA,
    at: health.as_of,
    totals: { ...health.totals, healthy_sources: healthy, sources_with_errors: withErrors, stale_sources: stale },
    empty_rate: health.empty_rate,
    error_rate: health.error_rate,
    by_source_type: health.by_source_type ?? {},
    sources,
    stale_sources: health.stale_sources ?? [],
    note: runs.length ? 'Source health comes from saved recipe runs only.' : 'No recipe run has been recorded yet, so there is no source health to show.',
  }
}

/** Plain one-line health summary for the Watch sheet, CLI and report. */
export function watchHealthLine(health) {
  if (!health || typeof health !== 'object') return 'Source health could not be read.'
  const t = health.totals ?? {}
  if (!t.runs) return 'No recipe runs recorded yet.'
  return `${t.healthy_sources ?? 0} healthy, ${t.sources_with_errors ?? 0} with errors, ${t.stale_sources ?? 0} stale, ${t.runs} run${t.runs === 1 ? '' : 's'} across ${t.sources ?? 0} source${t.sources === 1 ? '' : 's'}.`
}

// Plan 015 slice 12: the company facts, quoted from the employer's own pages.
//
// The agent reads the employer's site, newsroom or product pages and saves each with hj assess source. Code checks that the
// source is on the employer's own domain (not a job board), that the quote is in it, that it does not repeat eight or more
// words of the advert, and that at least one fact is about the product or the work.
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { basename, join } from 'node:path'
import { paths } from '../root.mjs'
import { writeRecord, readChain, requireExtra } from '../assess/records.mjs'
import { normalise } from '../assess/facts.mjs'

const KINDS = new Set(['product', 'customer', 'work', 'news', 'people'])

/** The company facts input, as the tool shows it. */
export const COMPANY_INPUT = Object.freeze({
  type: 'object', required: ['facts'],
  properties: { facts: {
    type: 'array', items: { type: 'object', required: ['id', 'kind', 'text', 'quote', 'source'], properties: {
      id: { type: 'string', description: 'Such as c1, each one different' }, kind: { type: 'string', enum: [...KINDS] },
      text: { type: 'string', description: 'The fact in your own words' }, quote: { type: 'string', description: 'Copied word for word from the saved source' },
      source: { type: 'string', description: 'The file assess_source saved, such as sources/1-about.md' },
    } },
  } },
})
const BOARD = /(^|\.)(ashbyhq\.com|greenhouse\.io|lever\.co|workable\.com|smartrecruiters\.com|recruitee\.com|teamtailor\.com|pinpointhq\.com|workday\.com)$/i
const hostOf = (u) => { try { return new URL(u).hostname.toLowerCase().replace(/^www\./, '') } catch { return null } }
const grams = (s, n = 8) => { const w = normalise(s).replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(Boolean); const out = new Set(); for (let i = 0; i + n <= w.length; i++) out.add(w.slice(i, i + n).join(' ')); return out }
const sourceUrl = (text) => String(text).match(/^URL:\s*(\S+)/m)?.[1] ?? null

/** Checks a company facts input against the posting and the saved sources. Returns { problems, data }. */
export function checkCompany({ posting, facts, sources = {}, domain = null } = {}) {
  const problems = []
  const list = Array.isArray(facts?.facts) ? facts.facts : null
  if (!list) return { problems: ['company: the input needs a "facts" list'], data: null }
  if (!domain) problems.push('company: the facts record names no employer domain to check the sources against')
  const postingGrams = grams(posting)
  const seen = new Set()
  for (const [i, f] of list.entries()) {
    const at = 'facts[' + i + ']'
    if (!f?.id || typeof f.id !== 'string') problems.push(at + '.id is required')
    else if (seen.has(f.id)) problems.push(at + '.id is used more than once')
    else seen.add(f.id)
    if (!KINDS.has(f?.kind)) problems.push(at + '.kind must be one of ' + [...KINDS].join(', '))
    if (typeof f?.text !== 'string' || !f.text.trim()) problems.push(at + '.text is required')
    if (typeof f?.quote !== 'string' || !f.quote.trim()) problems.push(at + '.quote is required')
    const name = f?.source ? basename(f.source) : null
    const text = name ? sources[name] : null
    if (!name || !text) { problems.push(at + '.source must name a saved source under assess/sources/'); continue }
    const url = sourceUrl(text)
    const host = hostOf(url)
    if (!url || !host) { problems.push(at + '.source has no URL, so its domain cannot be checked'); continue }
    if (BOARD.test(host)) problems.push(at + '.source is the job board (' + host + '), not the employer\'s own page')
    else if (domain && host !== domain.replace(/^www\./, '') && !host.endsWith('.' + domain.replace(/^www\./, ''))) problems.push(at + '.source is ' + host + ', not the employer\'s domain (' + domain + ')')
    if (f.quote && !normalise(text).includes(normalise(f.quote))) problems.push(at + '.quote is not in ' + name + ': "' + String(f.quote).slice(0, 100) + '"')
    if (f.quote) {
      const shared = [...grams(f.quote)].find((g) => postingGrams.has(g))
      if (shared) problems.push(at + '.quote repeats eight words of the advert: "' + shared + '"')
    }
  }
  if (!list.some((f) => f.kind === 'product' || f.kind === 'work')) problems.push('company: at least one fact must be about the product or the work')
  if (problems.length) return { problems, data: null }
  return { problems: [], data: { employer_domain: domain, facts: list, sources: [...new Set(list.map((f) => basename(f.source)))] } }
}

/** Reads the posting, facts and sources, checks the company facts and writes draft/company.json. */
export function saveCompany(root, appId, input, { by = 'agent', model = null, dryRun = false } = {}) {
  const chain = readChain(root, appId)
  requireExtra(root, appId, 'draft-plan')
  const role = join(paths(root).applications, appId)
  const facts = JSON.parse(readFileSync(join(role, 'assess', 'facts.json'), 'utf8')).data
  const posting = readFileSync(join(role, 'posting.md'), 'utf8')
  const sources = {}
  const dir = join(role, 'assess', 'sources')
  if (existsSync(dir)) for (const f of readdirSync(dir).filter((x) => x.endsWith('.md'))) sources[f] = readFileSync(join(dir, f), 'utf8')
  const r = checkCompany({ posting, facts: input, sources, domain: facts.employer?.domain ?? null })
  if (r.problems.length) throw new Error('company: the input was refused, nothing written:\n- ' + r.problems.join('\n- '))
  const rec = writeRecord(root, appId, 'draft-company', r.data, { by, model, dryRun })
  return { ...rec, data: r.data }
}

export function asCompanyText(r) {
  return [r.dry_run ? 'dry run: would write draft/company.json; nothing written' : 'wrote ' + r.file, '  ' + r.data.facts.length + ' fact(s) from ' + r.data.sources.join(', ')].join('\n')
}

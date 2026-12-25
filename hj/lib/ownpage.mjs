// The owner, 24 December 2026: "i dont even need to say yes, as long as it's linked". A page the person's record links to
// speaks for them. The app reads it itself: the words quoted must be on the page, and every number must be in them.
import { loadModel } from './model.mjs'
import { modelConfirm, modelSet } from './modelset.mjs'
import { fetchPage } from './watchfetch.mjs'
import { pageWords } from './strategyhax.mjs'

const fail = (message) => { throw new Error(`own page: ${message}`) }
const isUrl = (v) => typeof v === 'string' && /^https?:\/\//i.test(v)
const clean = (u) => { try { const x = new URL(u); return { host: x.host.replace(/^www\./, '').toLowerCase(), path: x.pathname.replace(/\/+$/, '').toLowerCase() } } catch { return null } }

/** Every web address held in a links field of the person's facts, with the fact it belongs to. */
export function linkedPages(model) {
  return Object.values(model?.objects ?? {}).filter((o) => !o.id.startsWith('source/'))
    .flatMap((o) => Object.values(o.values?.links ?? {}).filter(isUrl).map((url) => ({ id: o.id, url })))
}
/** The page itself or one below it. On a shared site the person's own part of the path must match, not just the site. */
export function linkFor(model, url) {
  const want = clean(url)
  if (!want) return null
  return linkedPages(model).find(({ url: u }) => { const l = clean(u); return l && l.host === want.host && (want.path === l.path || want.path.startsWith(`${l.path}/`)) }) ?? null
}

const numbers = (text) => String(text).replace(/(\d),(?=\d{3}\b)/g, '$1').match(/\d+(?:\.\d+)?/g) ?? []

/** Change a fact to what the person's own page says, or with no value confirm the page still says it. No yes is needed. */
export async function modelFromPage(root, { path, value, url, quote, expect, why } = {}, { now = new Date(), fetchText = null, dryRun = false } = {}) {
  const model = loadModel(root)
  const link = linkFor(model, url)
  if (!link) fail(`${url} is not linked in their record. Pages that are: ${linkedPages(model).map((l) => l.url).join(', ') || 'none'}. Ask them about anything else`)
  const id = String(path ?? '').split(/[.#]/)[0]
  if (link.id !== id && !link.id.startsWith('person/')) fail(`${url} is linked to ${link.id}, so it can speak for that and not for ${id}`)
  if (/^(person|preference)\//.test(id)) fail('a page cannot say what they want, or who they are; ask them')
  if (pageWords(quote ?? '').split(' ').length < 2) fail('give the words on the page that show it, copied exactly')
  let page
  try { page = await (fetchText ?? ((address) => fetchPage(address)))(url) } catch (error) { fail(`${url} could not be read (${String(error?.message ?? error).slice(0, 120)}). The record was not changed`) }
  // Words from different parts of a page can be given with ... between them.
  const missing = String(quote).split(/\s*(?:\.\.\.|\u2026)\s*/).filter(Boolean).find((q) => !pageWords(page).includes(pageWords(q)))
  if (missing) fail(`"${missing}" is not on that page; copy the words exactly`)
  const date = now.toISOString().slice(0, 10)
  if (value === undefined) return modelConfirm(root, { path, words: `Their page still says so: ${url}`, date, dryRun })
  const [field] = String(path).split('.').slice(1)
  const old = model.objects?.[id]?.values?.[field]
  const known = new Set([...numbers(quote), ...numbers(JSON.stringify(old ?? ''))])
  const said = new Set(numbers(quote))
  const guess = numbers(JSON.stringify(value)).find((n) => !known.has(n))
  if (guess) fail(`the number ${guess} is not in the words you quoted`)
  const left = numbers(JSON.stringify(value)).filter((n) => !said.has(n))
  const out = modelSet(root, { path, value, expect, source: `${url} says: ${String(quote).trim()}`, page: url, why: why ?? 'Their own page says so.', status: 'document_reported', date, dryRun })
  if (out?.ok === false) fail(out.error)
  return { ...out, from: url, ...(left.length ? { note: `Not on the page, kept from before: ${left.join(', ')}` } : {}) }
}

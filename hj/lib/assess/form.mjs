// Plan 015 slice 3: the application form and the extra sources.
//
// hj assess form saves the form's questions as assess/form.md, one question a line with its options; an Ashby form is read
// through the same GraphQL the watch tower uses, a Greenhouse form through its questions API, anything else from the
// browser's page text with --file. hj assess source saves a pay listing, a review page or the employer's own pages under
// assess/sources/, with the URL, the day and the text unchanged, to be quoted by a fact by its file name.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { paths } from '../root.mjs'
import { postingBoard, readPosting } from '../posting.mjs'
import { postingUrl } from '../source.mjs'

const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36'
const KNOCKOUT = /long[- ]term|permanent(?:ly)? right|indefinite|settled|unrestricted|without (?:visa )?sponsorship|5 years|five years|security clearance|currently enrolled|enrolled in/i
const APP_ID = /^\d{4}-\d{2}-\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*$/
const slug = (s) => String(s ?? '').toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50).replace(/-$/, '') || 'source'
const oneLine = (s) => String(s ?? '').replace(/\s+/g, ' ').trim()

/** True when a field asks a question that would knock the person out (targeting section 1). */
export function isKnockout(field) {
  return KNOCKOUT.test([field?.title, ...(field?.selectableValues ?? [])].join(' '))
}

async function getJson(fetchImpl, url, init = {}) {
  let res
  try { res = await fetchImpl(url, { ...init, signal: init.signal ?? AbortSignal.timeout(20e3), headers: { 'user-agent': UA, accept: 'application/json', ...(init.headers ?? {}) } }) }
  catch (err) { throw new Error('form: ' + new URL(url).hostname + ' did not answer (' + err.message + '); read the form in the browser and pass --file') }
  if (!res.ok) throw new Error('form: ' + url + ' answered ' + res.status + '; read the form in the browser and pass --file')
  return res.json()
}

/** Every field on an Ashby application form: { title, type, isRequired, selectableValues }. */
export async function ashbyForm(org, jobId, { fetchImpl = fetch } = {}) {
  if (!org || !jobId) throw new Error('form: the Ashby URL needs an organisation and a posting id')
  const query = 'query ApiJobPosting($organizationHostedJobsPageName: String!, $jobPostingId: String!) { jobPosting(organizationHostedJobsPageName: $organizationHostedJobsPageName, jobPostingId: $jobPostingId) { applicationForm { sections { fieldEntries { field } } } } }'
  const d = await getJson(fetchImpl, 'https://jobs.ashbyhq.com/api/non-user-graphql?op=ApiJobPosting', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ operationName: 'ApiJobPosting', variables: { organizationHostedJobsPageName: org, jobPostingId: jobId }, query }),
  })
  if (!d || typeof d !== 'object' || !('data' in d)) throw new Error('form: the Ashby form API answered without a form; read it in the browser and pass --file')
  const fields = d.data?.jobPosting?.applicationForm?.sections?.flatMap((s) => (s.fieldEntries ?? []).map((e) => e.field)) ?? []
  return fields.filter(Boolean).map((f) => ({
    title: oneLine(f.title),
    type: f.type ?? 'text',
    isRequired: f.isNullable === false,
    selectableValues: (f.selectableValues ?? []).map((v) => oneLine(v.label ?? v.value)).filter(Boolean),
  }))
}

/** Every question on a Greenhouse posting: { title, type, isRequired, selectableValues }. */
export async function greenhouseForm(board, jobId, { fetchImpl = fetch } = {}) {
  if (!board || !jobId) throw new Error('form: the Greenhouse URL needs a board and a posting id')
  const d = await getJson(fetchImpl, 'https://boards-api.greenhouse.io/v1/boards/' + board + '/jobs/' + jobId + '?questions=true')
  const questions = d?.questions ?? []
  return questions.map((q) => {
    const fields = q.fields ?? []
    return {
      title: oneLine(q.label ?? fields[0]?.label ?? q.name),
      type: fields[0]?.type ?? 'text',
      isRequired: q.required === true,
      selectableValues: fields.flatMap((f) => (f.values ?? []).map((v) => oneLine(v.label ?? v.value))).filter(Boolean),
    }
  })
}

/** The fields of a form at a URL: { fields, how }. Anything but Ashby or Greenhouse needs --file. */
export async function readForm(url, { fetchImpl = fetch } = {}) {
  const b = postingBoard(url)
  if (!b) throw new Error('form: ' + url + ' is not an Ashby or Greenhouse posting; read the form in the browser and pass --file')
  if (!b.id) throw new Error('form: the URL names no posting id; open the posting itself, or pass --url to that page')
  if (b.system === 'ashby') return { fields: await ashbyForm(b.board, b.id, { fetchImpl }), how: 'Ashby application form' }
  if (b.system === 'greenhouse') return { fields: await greenhouseForm(b.board, b.id, { fetchImpl }), how: 'Greenhouse questions API' }
  throw new Error('form: ' + b.system + ' has no public form API; read the form in the browser and pass --file')
}

/** The form as assess/form.md: one numbered question a line, each option on its own line under it. */
export function formText(fields, { url = null, how = 'the application form', day = new Date().toISOString().slice(0, 10) } = {}) {
  const head = ['# Application form', '', 'Source: ' + (url ?? 'not given'), 'Read: ' + day + ' (' + how + '; wording unchanged)', '', '---', '']
  if (!fields.length) return [...head, 'No readable application form: ' + how + ' gives none.'].join('\n') + '\n'
  const body = [fields.length + ' questions', '']
  fields.forEach((f, i) => {
    body.push((i + 1) + '. ' + f.title + ' (' + f.type + (f.isRequired ? ', required' : ', optional') + ')')
    if (f.selectableValues?.length) {
      body.push('   options:')
      for (const o of f.selectableValues) body.push('   - ' + o)
    }
  })
  return [...head, ...body].join('\n') + '\n'
}

function doc(source, how, day, body) {
  return ['# Application form', '', 'Source: ' + (source ?? 'not given'), 'Read: ' + day + ' (' + how + '; wording unchanged)', '', '---', '', String(body).trimEnd()].join('\n') + '\n'
}

/** Saves the application form as assess/form.md. With text, it is the browser's page text; otherwise it is read from the URL. */
export async function saveForm(root, appId, { url = null, text = null, how = null, dryRun = false, now = new Date(), fetchImpl = fetch } = {}) {
  if (!APP_ID.test(String(appId ?? ''))) throw new Error('form: app_id must look like YYYY-MM-DD-company-role')
  const role = join(paths(root).applications, appId)
  if (!existsSync(join(role, 'posting.md'))) throw new Error('form: no posting.md for ' + appId + '; save the posting first (hj posting save)')
  const source = url ?? postingUrl(readFileSync(join(role, 'posting.md'), 'utf8'))
  const day = now.toISOString().slice(0, 10)
  let body, fields = null, read = how
  if (text != null) {
    body = String(text).trim()
    if (!body) throw new Error('form: the text passed with --file is empty')
    read = how ?? 'the form text as read in the browser'
  } else {
    if (!source) throw new Error('form: the posting has no Source line; pass --url <the form URL>')
    const r = await readForm(source, { fetchImpl })
    fields = r.fields
    read = how ?? r.how
    body = fields.length ? formText(fields, { url: source, how: read, day }) : 'No readable application form: ' + read + ' gives none.'
  }
  const file = join(role, 'assess', 'form.md')
  const out = fields ? body : doc(source, read, day, body)
  if (!dryRun) { mkdirSync(join(role, 'assess'), { recursive: true }); writeFileSync(file, out) }
  return { file, fields, how: read, chars: out.length, dry_run: dryRun }
}

function urlLabel(url) {
  try { return new URL(url).hostname.replace(/^www\./, '') } catch { return null }
}

/** Saves one extra source under assess/sources/<n>-<label>.md: URL, day, and the text unchanged. */
export async function saveSource(root, appId, { url = null, file = null, name = null, text = null, how = null, dryRun = false, now = new Date(), fetchImpl = fetch } = {}) {
  if (!APP_ID.test(String(appId ?? ''))) throw new Error('source: app_id must look like YYYY-MM-DD-company-role')
  const role = join(paths(root).applications, appId)
  if (!existsSync(join(role, 'posting.md'))) throw new Error('source: no posting.md for ' + appId + '; save the posting first (hj posting save)')
  const day = now.toISOString().slice(0, 10)
  let body = text, read = how
  if (body == null && file) {
    if (!existsSync(file)) throw new Error('source: ' + file + ' is not there')
    body = readFileSync(file, 'utf8')
    read = how ?? 'read in the browser'
    if (!name) throw new Error('source: --name <label> names the file when the text comes from --file')
  } else if (body == null && url) {
    const r = await readPosting(url, { fetchImpl })
    body = r.text
    read = how ?? r.how
  }
  if (body == null) throw new Error('source: name a URL with --url, or a text file with --file and --name')
  body = String(body).replace(/^\uFEFF/, '').trimEnd()
  if (!body.trim()) throw new Error('source: the text came back empty; read the page in the browser and pass --file')
  const label = slug(name ?? urlLabel(url) ?? 'source')
  const dir = join(role, 'assess', 'sources')
  let n = (existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.md')).length : 0) + 1
  let out = join(dir, n + '-' + label + '.md')
  while (existsSync(out)) { n++; out = join(dir, n + '-' + label + '.md') }
  const content = ['# Source', '', 'URL: ' + (url ?? 'not given'), 'Read: ' + day + ' (' + (read ?? 'read in the browser') + '; wording unchanged)', '', '---', '', body].join('\n') + '\n'
  if (!dryRun) { mkdirSync(dir, { recursive: true }); writeFileSync(out, content) }
  return { file: out, name: label, chars: content.length, how: read ?? 'read in the browser', dry_run: dryRun }
}

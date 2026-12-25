// The owner, 23 December 2026: an employer had offered the job and asked for the form again in its new system, and Hax
// began scoring the job and writing a new CV. A hiring carried on (role/linked continues) has been judged and its CV has
// been sent. Its pack is that same CV and the form as filled, staged under the same checks as any other pack.
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { modelRevision, paths } from '../root.mjs'
import { append, effective, linksOf, readTimeline } from '../timeline.mjs'
import { readFill } from '../fill.mjs'
import { claimStatesUsed, sendSha, verifyPack } from './commit.mjs'

const cell = (s) => String(s ?? '').replace(/\s+/g, ' ').replace(/\|/g, '\\|').slice(0, 300)

/** The earlier application this one carries on, when it was sent; null otherwise. */
export function carriedFrom(root, appId) {
  const events = readTimeline(paths(root).timeline).events
  const link = linksOf(events, appId).find((l) => l.direction === 'from' && l.relation === 'continues')
  if (!link) return null
  const mine = effective(events)
  if (!mine.some((e) => e.app_id === link.app_id && e.event === 'application/submitted')) return null
  return { app_id: link.app_id, reason: link.reason, events: mine }
}

/** Stages the CV already sent, for a hiring carried on. Refuses, writing nothing, when any part is missing. */
export function commitCarried(root, appId, { by = 'agent', model = 'deepseek-flash', now = new Date() } = {}) {
  const from = carriedFrom(root, appId)
  if (!from) throw new Error(`pack carry: ${appId} does not carry on an application that was sent`)
  const scored = from.events.filter((e) => e.app_id === appId && e.event === 'role/scored').at(-1)
  if (!scored || !['APPLY', 'MAYBE'].includes(scored.verdict)) throw new Error(`pack carry: ${appId} is not marked worth applying`)
  const fill = readFill(root, appId)
  if (!fill?.fields?.length) throw new Error(`pack carry: the form for ${appId} has not been filled yet`)
  const p = paths(root), old = join(p.applications, from.app_id), dir = join(p.applications, appId)
  if (!existsSync(join(dir, 'posting.md'))) throw new Error(`pack carry: ${appId} has no saved advert`)
  // The CV on the form must be a file that went with the earlier application, by name.
  const files = [old, join(old, 'send')].flatMap((d) => (existsSync(d) ? readdirSync(d).filter((f) => /\.(pdf|docx)$/i.test(f)).map((f) => ({ f, path: join(d, f) })) : []))
  const cv = files.find(({ f }) => fill.fields.some((x) => String(x.value).includes(f)))
  if (!cv) throw new Error(`pack carry: the CV on the form is not one that was sent with ${from.app_id}`)
  mkdirSync(join(dir, 'send'), { recursive: true })
  copyFileSync(cv.path, join(dir, 'send', cv.f))
  writeFileSync(join(dir, 'SEND.md'), [
    `# Send: ${scored.company} ${scored.role}`, '', `- URL: ${fill.url}`, `- Carries on: ${from.app_id} (${from.reason})`, `- CV: ${cv.f}, the one sent before`, '',
    '## Form fields', '', '| Field | Answer |', '|---|---|', ...fill.fields.map((x) => `| ${cell(x.label)} | ${cell(x.value)} |`), '',
  ].join('\n'))
  const profile = scored.profile ?? from.events.filter((e) => e.app_id === from.app_id && e.profile).at(-1)?.profile
  const states = claimStatesUsed(root, from.app_id)
  const line = {
    ts: now.toISOString().replace(/\.\d{3}Z$/, 'Z'), event: 'application/staged', app_id: appId, campaign_id: p.campaign.id, model_revision: modelRevision(root), by, model,
    company: scored.company, role: scored.role, url: fill.url, profile, cv_variant: profile, claim_states_used: states.length ? states : ['user_reported'],
    pack_sha: sendSha(root, appId), note: `The same CV as ${from.app_id}: this carries on that application`,
  }
  return JSON.parse(append(p.timeline, line, { campaignId: p.campaign.id, verifyPack: (x) => verifyPack(root, x) }))
}

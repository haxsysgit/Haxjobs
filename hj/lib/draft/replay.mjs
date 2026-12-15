// Plan 015 slice 18: the draft and pack replay, read-only.
//
// Every answers.md, cover.md, outreach.md and cv.md already in the applications folder is read by the new voice rules;
// every CV line is compared with the base CVs. The owner sees each hit with its sentence, so he can say which are right
// and which are a rule too strict.
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { basename, join } from 'node:path'
import { paths } from '../root.mjs'
import { voiceProblems } from '../../../campaign/bin/lib/voice.mjs'

const strip = (s) => String(s).replace(/<!--[\s\S]*?-->/g, '').replace(/\s+/g, ' ').trim()
const cut = (s) => String(s).split(/^##\s+Questions for owner\s*$/m)[0]
const sentences = (s) => String(s).split(/(?<=[.!?])\s+|\n+/).map((x) => x.trim()).filter((x) => x.length > 3)

/** The voice hits on one role's outgoing text, each with its sentence. */
function voiceHits(root, app, name) {
  const file = join(paths(root).applications, app, name)
  if (!existsSync(file)) return []
  const body = cut(readFileSync(file, 'utf8'))
  const out = []
  for (const s of sentences(strip(body))) {
    for (const p of voiceProblems(s, { cover: false })) if (!/\(warning\)/.test(p)) out.push({ app, file: name, rule: p, sentence: s })
  }
  const cover = name === 'cover.md'
  if (cover) for (const p of voiceProblems(strip(body), { cover: true })) if (/cover shape/.test(p)) out.push({ app, file: name, rule: p, sentence: '(the cover as a whole)' })
  const sections = String(body).split(/^## /m).filter((x) => x.trim())
  for (const section of sections) {
    const [heading, ...rest] = section.split('\n')
    if (/right to work|authorised to work|eligible to work|sponsorship|visa/i.test(rest.join('\n')) && !/right to work|sponsorship|visa|work authorisation|authorised to work/i.test(heading ?? '')) out.push({ app, file: name, rule: 'right to work: said in a section that does not ask for it', sentence: heading + ': ' + strip(rest.join(' ')).slice(0, 160) })
  }
  return out
}

/** Every cv.md line that is in no base CV. */
function cvHits(root) {
  const base = new Set()
  const dir = paths(root).cvDir
  if (existsSync(dir)) for (const f of readdirSync(dir).filter((x) => x.endsWith('.md'))) for (const line of readFileSync(join(dir, f), 'utf8').split(/\r?\n/)) { const t = strip(line); if (t) base.add(t.toLowerCase()) }
  const out = []
  for (const app of readdirSync(paths(root).applications).sort()) {
    const file = join(paths(root).applications, app, 'cv.md')
    if (!existsSync(file)) continue
    for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
      const t = strip(line)
      if (!t || /^#/.test(t)) continue
      if (!base.has(t.toLowerCase())) out.push({ app, line: t })
    }
  }
  return out
}

export function replayDraft(root) {
  const apps = readdirSync(paths(root).applications).filter((a) => existsSync(join(paths(root).applications, a))).sort()
  const hits = []
  for (const app of apps) for (const name of ['answers.md', 'cover.md', 'outreach.md']) hits.push(...voiceHits(root, app, name))
  const cv = cvHits(root)
  const byRule = new Map()
  for (const h of hits) byRule.set(h.rule, (byRule.get(h.rule) ?? 0) + 1)
  const L = ['# Plan 015 draft replay: the new voice rules and the CV lines', '']
  L.push('Read-only. Written by `hj draft replay` on ' + new Date().toISOString().slice(0, 10) + '. Every answers.md, cover.md and outreach.md in the applications folder was read by the new voice rules; every cv.md line was compared with every base CV. The owner decides which hits are right and which are a rule too strict.', '')
  L.push('## Summary', '', '- ' + apps.length + ' roles read.', '- ' + hits.length + ' voice hit(s) in ' + byRule.size + ' rule(s).', '- ' + cv.length + ' CV line(s) in no base CV.', '')
  L.push('## Voice hits', '')
  if (!byRule.size) L.push('None.')
  for (const [rule, n] of [...byRule.entries()].sort((a, b) => b[1] - a[1])) {
    L.push('### ' + rule + ' (' + n + ')', '')
    for (const h of hits.filter((x) => x.rule === rule).slice(0, 40)) L.push('- `' + h.app + '/' + h.file + '`: ' + h.sentence)
    L.push('')
  }
  L.push('## CV lines in no base CV', '')
  if (!cv.length) L.push('None.')
  for (const h of cv) L.push('- `' + h.app + '/cv.md`: ' + h.line)
  L.push('', '## Method and limits', '')
  L.push('- The voice rules run sentence by sentence; right to work is checked per section, the cover shape on the whole file.', '- A line is "in a base CV" when its text, with claim tags removed and case folded, is a line of one of the base CV files. A reworded line is therefore listed.', '- Nothing here writes to a role folder or the timeline.')
  return { text: L.join('\n') + '\n', hits, cv, apps: apps.length }
}

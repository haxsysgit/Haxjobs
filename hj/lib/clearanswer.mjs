// The owner, 24 December 2026: a vague remark should never change a clear answer; Hax asks one question instead.
import { loadModel } from './model.mjs'

const LOOSE = /\b(?:(?:pretty|fairly|quite|reasonably|kind of|sort of|generally|mostly) (?:flexible|open|easy|relaxed|happy)|flexible,? (?:i (?:guess|suppose)|really|to be honest)|(?:i'?m |am )?(?:pretty )?easy,? really|whatever(?:'s| is)? (?:fine|easiest|works|goes)?|i (?:guess|suppose|reckon)|maybe|perhaps|probably|not (?:really |too |that )?(?:sure|fussed|bothered)|don'?t (?:really )?mind|it depends|(?:any(?:thing|time|where)?|all)(?:'s| is| would be)? (?:fine|good|ok|okay)|more or less|i think so|dunno)\b/i
export const isLoose = (words) => LOOSE.test(String(words ?? '').replace(/[\u2018\u2019]/g, "'"))

/** What Hax is told when a loose remark would change something the person said clearly, or null. */
export function keepClearAnswer(root, { path, value, source }) {
  if (value === undefined || !/^(person|preference)\//.test(String(path ?? '')) || !isLoose(source)) return null
  const [id, field] = String(path).split('.')
  const o = loadModel(root)?.objects?.[id]
  const now = o?.values?.[field]
  if (now === undefined || now === null || now === '') return null
  const from = o.meta?.[field]?.source ?? o.meta?.default?.source
  const day = loadModel(root).objects?.[from]?.values?.date
  return `Nothing was changed. ${day ? `On ${day} they` : 'They'} said ${JSON.stringify(now)}. What they have just said is looser than that, so it does not replace it and is not added to it. Keep the answer you have and ask one question: model_improve, kind "conflict", about ${path}. In the question, say what they told you before and ask what has changed, if anything.`
}

const show = (v) => { const s = JSON.stringify(v); return s.length > 300 ? `${s.slice(0, 300)}...` : s }
/** A change has to name what it replaces, so two chats cannot write over each other without seeing it. */
export function mustNameOld(root, { path, value, expect }) {
  if (value === undefined || expect !== undefined || String(path).includes('#')) return null
  const [id, ...rest] = String(path ?? '').split('.')
  const now = rest.reduce((v, k) => v?.[k], loadModel(root)?.objects?.[id]?.values)
  return now === undefined || now === null || now === '' ? null : `Nothing was changed. ${path} already says ${show(now)}. If your change should replace that, send it again with expect set to exactly that value.`
}

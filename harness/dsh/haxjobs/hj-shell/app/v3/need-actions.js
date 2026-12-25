// Plan 047 (owner, 22 December): what one Needs you card offers. At most two answers, Hax's own when it has worded the
// card (need_frame), else the item's plain ones; everything else waits behind More, in words that say what it does.
const words = (v) => String(v ?? '').replace(/\s+/g, ' ').trim()
const MENU_LABEL = { done: 'I have dealt with this', later: 'Keep the job for later' }

/** An offer the person can record an answer to. Recording is only a note in the app; it writes to nobody. */
export function isOffer(item) {
  return Boolean(item?.app_id) && (item?.mail?.kind === 'offer' || /^offer not answered/i.test(words(item?.urgent_why)) || /^an offer\b/i.test(words(item?.title)))
}

/** The card's one question and one line on why. */
export function needWords(item = {}) {
  const f = item.framed
  const title = words(f?.ask) || words(item.ask) || words(item.title || item.say || item.work)
  const say = words(f?.why) || words(item.full) || words(item.say)
  return { title, say: say && say !== title ? say : '' }
}

export function needActions(item = {}) {
  const plain = (Array.isArray(item.answers) ? item.answers : []).filter((a) => words(a?.label ?? a?.reply))
  const framed = (Array.isArray(item.framed?.options) ? item.framed.options : []).slice(0, 2)
    .map((o, i) => ({ label: words(o?.label), reply: words(o?.reply), primary: i === 0 })).filter((o) => o.label && o.reply)
  const aside = (a) => Object.hasOwn(MENU_LABEL, words(a.label).toLowerCase())
  const ranked = plain.filter((a) => !aside(a)).sort((a, b) => Number(b.primary === true) - Number(a.primary === true))
  const main = framed.length ? framed : ranked.length ? ranked.slice(0, 2) : plain.slice(0, 1)
  const more = plain.filter((a) => !main.includes(a)).map((a) => ({ ...a, menu: MENU_LABEL[words(a.label).toLowerCase()] ?? words(a.label ?? a.reply) }))
  return { main, more, offer: isOffer(item) }
}

// Plan 047 S3: the words and states on Needs you cards, as the approved drawing has them. Plain functions with no
// screen in them: nothing here approves, sends or presses anything.

const pad = (n) => String(n).padStart(2, '0')
const who = (card) => card?.employer || 'this employer'
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`
const sentence = (text) => {
  const t = String(text ?? '').trim()
  return t ? `${t[0].toUpperCase()}${t.slice(1)}${/[.!?]$/.test(t) ? '' : '.'}` : ''
}

/** A clock time, so it still makes sense after a break. */
export function clock(value) {
  const d = new Date(value ?? '')
  return Number.isNaN(d.getTime()) ? '' : `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** How long a card still waits: the clock time, counting down in the last three minutes. */
export function waitingWhen(expiresAt, now = new Date()) {
  const left = Date.parse(expiresAt) - now.getTime()
  if (!Number.isFinite(left)) return { when: '', soon: false, out: false }
  if (left <= 0) return { when: 'ran out', soon: false, out: true }
  if (left <= 180000) return { when: `${Math.ceil(left / 60000)} min left`, soon: true, out: false }
  return { when: `until ${clock(expiresAt)}`, soon: false, out: false }
}

export const sendTitle = (employer) => `Send your application to ${employer || 'this employer'}?`

/** The short row in the queue for a waiting send card. */
export function waitingRow(request = {}, now = new Date()) {
  const p = request.payload ?? {}
  const sheet = request.sheet
  const check = sheet ? `${plural((sheet.answers ?? []).length, 'answer')} and ${plural((sheet.files ?? []).length, 'file')} to check.` : 'Ready for you to check.'
  return { ask: sendTitle(p.employer), why: [p.role ? sentence(p.role) : '', check].filter(Boolean).join(' '), ...waitingWhen(request.expires_at, now) }
}

/** The send card's answers: what Hax wrote or chose first, then the rest. */
export function sheetGroups(sheet = {}) {
  const answers = sheet.answers ?? []
  const check = answers.filter((a) => a.why)
  const rest = answers.filter((a) => !a.why)
  const banked = rest.every((a) => a.from === 'bank' || a.from === 'earlier')
  return { check, rest, restTitle: banked ? 'From your answer bank' : 'The other answers', files: sheet.files ?? [], ticked: sheet.ticked ?? [], blank: sheet.blank ?? [] }
}

/** The cards that have left the waiting list and still need the person. The rest are only there to read. */
const NEEDS = ['sending', 'ran_out', 'yes_ran_out', 'not_sent', 'unconfirmed', 'press_yourself']
export const countedSends = (sends) => (Array.isArray(sends) ? sends : []).filter((c) => NEEDS.includes(c?.state))

export function queueSummary(count, waiting) {
  const things = `${plural(count, 'thing')}.`
  return waiting ? `${things} ${waiting} ${waiting === 1 ? 'waits' : 'wait'} for your yes.` : things
}

/** Only a web address is ever opened from a card. */
export const webAddress = (url) => (/^https?:\/\//i.test(String(url ?? '')) ? String(url) : null)

const act = (id, label, primary = false) => ({ id, label, ...(primary ? { primary: true } : {}) })

/** What one card says once it has left the waiting list, and what can be done with it. */
export function sendCardWords(card = {}, now = new Date()) {
  const name = who(card)
  const at = clock(card.at)
  const statement = card.type === 'declaration'
  const open = webAddress(card.url) ? act('open_form', 'Open the form') : null
  const out = (words) => ({ tone: '', icon: 'clock', actions: [], say: '', ...words, actions: (words.actions ?? []).filter(Boolean) })
  const title = statement ? `The statement for ${name}` : sendTitle(card.employer)
  switch (card.state) {
    case 'sending': return out({ tone: 'blue', icon: 'send', ask: `Sending to ${name}`, why: `You said yes at ${at}.`, ...(card.told === false ? { say: 'Hax has not been told yet. Ask it in the chat to carry on.' } : { working: 'Hax is sending it' }), actions: [act('stop', 'Stop, do not send')] })
    case 'sent': return out({ tone: 'good', icon: 'check', ask: `Sent to ${name}`, why: `${at}. Their page said it arrived.`, actions: [act('see', 'See what was sent')] })
    case 'unconfirmed': return out({ tone: 'amber', hot: true, ask: `Check whether ${name} got it`, why: card.unsure ? `Hax tried to press Submit at ${at}. It is not known whether it went through.` : `Submit was pressed at ${at}. Their page did not say.`, say: card.unsure ? 'Look for their email, or open the form, before you let Hax try again.' : 'Hax will not press it twice. Look for their email, or open the form.', actions: [open && { ...open, primary: true }, act('arrived', 'It arrived')] })
    case 'not_sent': return out({ tone: 'red', icon: 'x', ask: statement ? `${title} was not ticked` : `Not sent to ${name}`, why: `${at}. Submit was never pressed.`, say: [sentence(card.why), 'Trying again asks for your yes again.'].filter(Boolean).join(' '), actions: [act('ask_again', 'Try again', true), open] })
    case 'stopped': return out({ icon: 'x', ask: statement ? title : `Stopped before sending to ${name}`, why: `You pressed Stop at ${at}. Nothing was sent.`, actions: [act('say', 'Change something first')] })
    case 'not_yet': return out({ icon: 'x', ask: 'Nothing was sent', why: statement ? `The statement for ${name} was not ticked.` : `${name}: the job stays in Getting ready.`, say: `Hax cannot ask about this one again until ${clock(card.until)}.`, actions: [act('say', 'Change something first')] })
    case 'ran_out': return out({ dashed: true, when: 'ran out', ask: title, why: `Ran out at ${at}. ${statement ? 'Nothing was ticked.' : 'Nothing was sent.'}`, say: `A yes is only good for 15 minutes, so an old form is never sent. Your answers are saved.`, actions: [act('ask_again', 'Ask me again', true)] })
    case 'yes_ran_out': return out({ dashed: true, ask: statement ? `${title} was not ticked` : `Not sent to ${name}`, why: `You said yes at ${at}. Hax did not ${statement ? 'tick' : 'send'} it in time.`, actions: [act('ask_again', 'Ask me again', true)] })
    case 'press_yourself': return out({ tone: 'amber', hot: true, icon: 'send', ask: `Press Submit on your ${name} form`, why: 'This site only lets you press it.', say: 'Hax filled it in and stopped at the last page. Check the same list of answers, then press Submit there.', actions: [card.sheet ? act('check', 'Check the answers', true) : null, open, act('arrived', "I've sent it")] })
    default: return out({ ask: title, why: '' })
  }
}

/** Waiting cards in their last three minutes that have not been warned about. */
export function warnDue(pending, now = new Date(), warned = new Set()) {
  return (Array.isArray(pending) ? pending : [])
    .filter((r) => (r.type === 'submit' || r.type === 'declaration') && !warned.has(r.id) && waitingWhen(r.expires_at, now).soon)
    .map((r) => ({ id: r.id, text: `${who(r.payload)} runs out at ${clock(r.expires_at)}.` }))
}

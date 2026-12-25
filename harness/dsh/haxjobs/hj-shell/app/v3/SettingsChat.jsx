// Plan 047 (owner, 24 December: "we need to make proper settings"): how the chat behaves, each choice with what it does and
// a small picture of a turn that follows the choices as they are pressed.
import React, { useEffect, useState } from 'react'
import { CHAT_CHOICES } from '../chat-view.js'
import { Mark } from './icons.jsx'
import { Row } from './Settings.jsx'
import { chatSettings, reloadV3, setChat } from './store.js'

const ABOUT = {
  updates: {
    few: 'Hax works quietly and speaks up only for something you would want to know straight away.',
    normal: 'Hax says what it is finding every so often, in a sentence.',
    many: 'Hax says something at every step. Answers take a little longer.',
  },
  work: {
    hidden: 'Only your list and what Hax says.',
    short: 'One line for each run of steps. Press it to see them.',
    detailed: 'Each step gets its own line while Hax works.',
    everything: 'Every step, with what went in and what came back.',
  },
  fold: {
    done: 'As the answer arrives, the work folds behind one line above it.',
    next: 'The work stays until you send your next message.',
    never: 'The work always stays on show.',
  },
  keep: { answer: 'Only the answer stays. One press brings the rest back.', all: "Hax's updates stay too. Only the steps fold." },
  usage: { hidden: 'Kept out of the way.', shown: 'How much of the model each answer used, on a line under it. Press it for the detail.' },
  busy: {
    wait: 'Your message goes when Hax has finished. Ctrl+Enter tells it now instead.',
    now: 'Hax reads your message at its next step. Ctrl+Enter makes it wait instead.',
  },
}

function Choice({ field, label, value, onPick }) {
  return (
    <span className="hjs-seg hjs-chat-seg" role="radiogroup" aria-label={label}>
      {Object.entries(CHAT_CHOICES[field]).map(([id, words]) => (
        <button key={id} type="button" role="radio" aria-checked={value === id} className={value === id ? 'on' : ''} onClick={() => onPick(field, id)}>{words}</button>
      ))}
    </span>
  )
}

const SAID = [
  ['Your three strongest jobs all close this week.', 'Read your saved jobs, and 2 more steps', ['Read your saved jobs', 'Checked the closing dates', 'Read the Example Ltd advert'], true],
  ['The advert asks for weekend shifts.', 'Checked your working hours', ['Checked your working hours'], false],
  ['Your hours allow it, so I am checking the pay.', 'Checked the pay', ['Checked the pay'], true],
]
const sayings = (updates) => (updates === 'few' ? SAID.map((s) => [null, ...s.slice(1)]) : updates === 'many' ? SAID : SAID.map((s) => [s[3] ? s[0] : null, ...s.slice(1)]))

/** A made-up turn, at work and then done, drawn by the same rules as the chat. */
function Preview({ chat }) {
  const [done, setDone] = useState(false)
  const folded = done && chat.fold === 'done'
  const says = !folded || chat.keep === 'all'
  return (
    <div className="hjs-chat-demo" aria-label="What a turn looks like with these choices">
      <div className="hjs-chat-tabs" role="tablist" aria-label="Show the example">
        {[[false, 'While Hax works'], [true, 'When it is done']].map(([v, words]) => <button key={words} type="button" role="tab" aria-selected={done === v} className={done === v ? 'on' : ''} onClick={() => setDone(v)}>{words}</button>)}
      </div>
      <div className="hjs-chat-turn">
        <p className="hjs-chat-who"><Mark size={16} /> <b>Hax</b>{done ? <span>Done in 2 min</span> : null}</p>
        {sayings(chat.updates).map(([said, run, steps]) => (
          <React.Fragment key={run}>
            {says && said ? <p className={done ? 'is-past' : ''}>{said}</p> : null}
            {folded || chat.work === 'hidden' ? null : chat.work === 'short' || (done && chat.work === 'detailed') ? <p className="hjs-chat-step">{run}</p>
              : steps.map((s) => <p key={s} className="hjs-chat-step">{s}{chat.work === 'everything' ? <span>{'what went in, what came back'}</span> : null}</p>)}
          </React.Fragment>
        ))}
        {done ? <p className="hjs-chat-answer">Example Ltd is the one to go for first. It fits your hours and closes on Friday.</p> : <p className="hjs-chat-live"><i /><i /><i /> Comparing the last two</p>}
        {done && chat.usage === 'shown' ? <p className="hjs-chat-used">Usage 48k tok</p> : null}
      </div>
    </div>
  )
}

export function ChatSection() {
  const chat = chatSettings()
  const [err, setErr] = useState(null)
  useEffect(() => { reloadV3(['settings']).catch(() => {}) }, [])
  const pick = async (field, id) => {
    setErr(null)
    try { await setChat({ [field]: id }) } catch (e) { setErr('That was not saved. Try again.'); console.warn('haxjobs: could not save a chat setting', e) }
  }
  const row = (field, title) => <Row id={`chat-${field}`} title={title} desc={ABOUT[field][chat[field]]}><Choice field={field} label={title} value={chat[field]} onPick={pick} /></Row>
  return (
    <>
      <Preview chat={chat} />
      {err ? <p className="hjs-error" role="alert">{err}</p> : null}
      <div className="hjs-rows">
        {row('updates', 'Updates while Hax works')}
        {row('work', 'Work details')}
        {row('fold', 'Fold the work away')}
        {row('keep', 'What stays after it folds')}
        {row('usage', 'Tokens used')}
        {row('busy', 'Sending while Hax is busy')}
      </div>
      <p className="hjs-note">You can also ask Hax in the chat: "say less while you work" or "show me every step".</p>
    </>
  )
}

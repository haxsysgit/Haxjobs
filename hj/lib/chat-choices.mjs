// Plan 047: the chat's settings and what each choice is called. No node modules here: the window reads it too.
/** The chat's choices, each with what the person reads. hj-shell/app/chat-view.js says what each one does on the page. */
export const CHAT_CHOICES = Object.freeze({
  updates: Object.freeze({ few: 'Only when it matters', normal: 'Now and then', many: 'Step by step' }),
  work: Object.freeze({ hidden: 'Hidden', short: 'Short', detailed: 'Detailed', everything: 'Everything' }),
  fold: Object.freeze({ done: 'When Hax finishes', next: 'When I write next', never: 'Never' }),
  keep: Object.freeze({ answer: 'The final answer', all: 'All Hax said' }),
  usage: Object.freeze({ hidden: 'Hidden', shown: 'Shown' }),
  busy: Object.freeze({ wait: 'Wait its turn', now: 'Tell Hax now' }),
})
export const CHAT_DEFAULTS = Object.freeze({ updates: 'normal', work: 'short', fold: 'done', keep: 'answer', usage: 'hidden', busy: 'wait' })

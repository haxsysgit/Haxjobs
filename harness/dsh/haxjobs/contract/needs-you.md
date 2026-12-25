# Needs you: what goes on it, and its shape

Needs you is the person's list of things only they can move. The rule is code in `hj/lib/needs-rule.mjs`; every card goes
through it, whichever part of the app made it.

## A card belongs there only when all four hold

1. **Only the person can do it.** One of five: decide, approve, answer, do something by hand, fix a connection.
2. **It is open now.** What the records already settled is set aside, with the reason. A message that arrives after a job
   closed is open again. A promise or date that has passed stays in view: someone may still owe it.
3. **It is one matter.** An offer seen in the mail and in the job's record is one card. Finishing, snoozing or putting
   away the card does it for both.
4. **An answer moves it on.** Something to do always offers "I've done it"; any other card with nothing to answer
   is not shown.

Not on it: what Hax is doing or has done, new jobs found, profile checks, proposed tracks, anything to read and nothing
more. Those are updates, behind the bell.

## The shape of a card

| Part | What it is |
|---|---|
| `matter` | What it is about. One card each |
| `wants` | decide, approve, answer, do or fix |
| `ask` | One question or instruction, never a bare job name |
| `say` | Why it matters, in a line |
| `answers` | At most two are shown; the rest wait behind More |
| `due` | A date, only when there is a real one |
| `framed` | Hax's own ask, why and answers (`need_frame`), which lead when present |
| `aside` | Why it is not shown, when it is not |

A new source of cards adds its row to `FORYOU_SOURCES` in `hj/lib/foryou-post.mjs`, gives its matter in `matterOf` when
another source can speak of the same thing, and needs no change on the screen.

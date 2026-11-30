---
name: site-linkedin-message
description: Write and send a first message to one of the owner's 1st-degree LinkedIn connections, in the owner's signed-in Chrome in human mode, and log it with hj contact stage. Use for Plan 013 S4, or when the owner asks to message a connection. The agent presses Send itself (person rules 20, from 2026-11-22).
metadata:
  site: www.linkedin.com
  platform: linkedin
  kind: job_board
  process: message
  bot_sensitivity: high
  browser: HaxJobs extension in human mode (Plan 012.5)
  version: 4
  proven:
    - date: 2026-11-23
      run: Hax in DSH (deepseek-flash) sent seven messages by the compose route, one read-back each, 120 browser calls, no check
    - date: 2026-11-22
      run: Femi Adedayo (profile route, sent once the hax-browser server reconnected), Abshir Ahmed and Jag Dhaliwal (compose route), Dylan Chapman typed by the agent, a dropped chunk caught on read-back, sent by the owner; no check
---

# LinkedIn: a first message to a connection

Since 2026-11-22 the agent sends these itself (person rules 20: "send it yourself, make sure you actually sound
human"). Still the owner's: Easy Apply's Submit, posts and comments, and anything on Indeed. Caps are in
`campaign/network/network.json` (15 messages a day) and `hj contact stage` refuses past them.

## Write the message

One file a day, `campaign/network/messages/<date>-first-messages.md`, one section per person, the contact id and the
project in an HTML comment under the heading (lint reads everything outside comments, so no dates or plan numbers in
the visible text). Each message:

- **The first line is the inbox preview**, the only thing they see before deciding to open it. Write it for that
  person: for an engineer or founder, a question about their own work (Richard Bedwell: "how do you stop your review
  agents agreeing with the author?"); for a recruiter, the plain ask ("are you hiring engineers who build agents at
  Wordsmith?"). Never how they were found: "I was going through my connections" opened all eleven messages of
  2026-11-22 and told each reader they were one of a batch (owner, 2026-11-23). No two messages in a file open the same
  way. Lint refuses both.
- Then one piece of the owner's work that answers it, from `hj model find` or `hj model get`, with
  `<!-- claims: ... -->` after the sentence. Something real about them or their company, read that day, never a guess.
- The ask last, plainly: whether they are hiring, or a question they can answer in a line. Give before asking.
- Two or three sentences, under about 300 characters, contractions, one bracket aside at most. No colons, no "X, not
  Y", no triads, no flattery, no single language or city (person rules, Voice). The place of the owner's work goes on
  the CV only. Never the right-to-work end date ("full right to work in the UK" for an agency).
- `node campaign/bin/lint.mjs <file>` exits 0 before anything is typed.

Advice that agrees with this (career-centre guides, read 2026-11-22): name the shared link first, ask for something
small, do not ask a stranger for a referral in the first message, and expect most messages to go unanswered.

## Send (the short route, proven 2026-11-22)

Use LinkedIn's compose box, not the profile: it costs no search (searches have a daily cap) and loads no profile page
(whose Featured text floods every `find`). One person, one call at a time, each waiting for the last:

0. Get to messaging by clicking: open `https://www.linkedin.com/feed/` and click the "Messaging" link in the top bar.
   Human mode refuses to open `/messaging/` directly. If the page opens on an old thread with two "Write a message"
   boxes (a layer left from an earlier run), reload it before anything else.
1. `find` "button Close your conversation" and click it, if one is open (so only one box is ever open).
2. `find` "button Compose", click the one compose button it names ("Compose a new message" matched one element and
   never misfired on 2026-11-23). The recipient box takes focus by itself.
3. `type_text` the full name. `find` "option <Name> 1st" and click that option (several people share a name; the
   `• 1st` one with the right headline).
4. `find` "textbox Write a message" and call `compose` with that uid, the message (claim comments removed) and
   `send: "Send"`. One call clicks the box, requires focus (a second click if it did not take it), types key by key,
   reads the box back against the text, clears it and types once more on a mismatch, and clicks the one button named
   exactly "Send" only after the read-back matches (never "Open send options"). It answers "Read back: matches" and
   "Clicked button \"Send\"", or says it stopped and what the box holds; on a stop, nothing was sent (Plan 013.5 H,
   2026-11-30, replacing the click, focus check, type, read-back and send steps that cost Hax 68 finds on seven messages).
5. `hj contact stage <id> messaged --kind message --channel linkedin --project <path> --model <id>` (the owner's press
   is `--by owner --model owner`).

About five browser calls a person. What wasted calls on 2026-11-22, so do not do it:

- A click on a uid from an older find. Any `find` or snapshot replaces the uids, so the click's uid comes from the find
  just before it (Hax, 2026-11-23: a `find "focused"` in between made the Send uid stale).
- Sending a click and the typing after it in one parallel batch. The click failed on a stale uid and the 504
  characters went into the page itself. Every uid comes from the find just before it.
- Checking the recipient with a separate `find` "Remove" and checking the send with a phrase search: the option click
  and the read-back already prove both.
- Opening the profile's Message link after a compose box had been used: the page ended up with two layers and focus on
  neither. A reload of the page clears it.
- `take_snapshot` of a profile page: 400 lines, too big to read. Use `find` with exact words.
- Chrome covered or minimised: human mode refuses every click until it is on screen again.

LinkedIn keeps no draft for a conversation that has not started, so a message left unsent lives only in its open box.
Keep messages under about 300 characters: shorter reads as a person and types with fewer drops.

## When Send is refused

Human mode reads `owner_presses` from `campaign/sites/registry.json`. Since 2026-11-22 it re-reads the file when it
changes, but a hax-browser server started before that change still runs the old code and the old list until it is
reconnected or a new session starts. A refusal is final for the session: leave the message typed, tell the owner, and
never press Enter or use another browser to get round it.

## Stop signs

Any check, warning, restriction or limit notice: human mode stops LinkedIn for the day; tell the owner in one line.

---
name: site-linkedin-apply
description: Fill a LinkedIn Easy Apply form through the HaxJobs extension in human mode, in the owner's Chrome, up to the review step, with the owner doing the CV upload and pressing Submit. Use when a role's apply button on LinkedIn is Easy Apply and the owner has asked for the form.
metadata:
  site: www.linkedin.com/jobs
  platform: linkedin
  kind: job_board
  process: apply
  bot_sensitivity: high
  version: 3
  proven:
    - date: 2026-11-02
      app_id: 2026-11-02-ec1-agentic-ai-platform-engineer
      outcome: submitted by the owner (recruiter, T4)
---

# LinkedIn: Easy Apply

Human mode since 2026-11-20 (Plan 012.5): the HaxJobs extension's tools run at the site's pace, type key by key, refuse uploads, and leave Submit to the owner. Not proven end to end in human mode yet; the 2026-11-02 proof ran in Claude in Chrome.

## Before the browser

- Easy Apply is a submission on the owner's account: the owner's yes is needed for the exact role
  (AGENTS.md). Opening the form needs it too.
- Read the screeners before investing: recruiters add years-of-experience questions that work as
  knock-outs (Sure Exec, 2026-11-02: three "3+ years" screeners, scored SKIP).

## Procedure

Before Submit: if `hj next` says "trace again" for this role, run `node hj/bin/hj.mjs source posting <app_id> --traced-to "<the employer's posting>" --write`; a gone or changed role goes back to fit.

1. Open the posting in one tab at a human pace (`site-linkedin-browse`); click **Easy Apply** only with the
   owner's yes.
2. **Contact:** the email offered is the LinkedIn account's (pentacker@gmail.com, retired for outgoing
   text) and the phone is prefilled. The owner checks both; the form may not allow the canonical email.
3. **Resume:** LinkedIn preselects an old stored CV. The upload input appears only after "Upload resume",
   which opens the system file dialog: the owner uploads the tailored PDF.
4. **Screeners:** years questions take whole numbers and come prefilled with LinkedIn's guesses (it
   showed 5 for Python): replace them from bank question/years-of-experience. Other screeners: `hj answer` with the options.
5. **Review:** read the page text; compare with `SEND.md`. The owner presses Submit.

**Record the fill.** As soon as the review page appears, record what went in with
`node hj/bin/hj.mjs fill record <app_id> --url "<apply url>" --title "<page title>" --site <site>
--skill site-linkedin-apply --skill-version <v> --field "<label>=<value>" ...` (or MCP `fill_record`), one
`--field` per field filled. That record is what `hj refill` brings back after a restart, so a
restart costs one step instead of retyping the form; a value missing from it stays blank and is
named rather than guessed. Never record a field you did not fill.
Say how each field was answered (owner, 2026-11-05: the bank must show whether an answer was typed or picked
from the form's options): pass the fields as objects (MCP `fill_record` `fields`, or `--fields-file` with a JSON
list) with `kind` (text, choice, yes_no, checkbox, number, file ...), every `options` the form offered for a
choice, `bank` (the entry `answer` named) and `by` (agent, or owner when the owner gave the answer); `given_as`
(typed, picked, ticked, uploaded, left_blank) is worked out when left out. After the fill, or after "sent",
run `hj bank seen <app_id>` (MCP `bank_seen`) to write them into the bank and add any question it names as
unknown.


## Pitfalls

- Short recruiter forms have no cover-note field; keep the cover letter for a follow-up message.
- Not yet seen here: a "follow company" box at review. If one is ticked, leave it for the owner.

## Safety

- Human pace; one tab; no messages, connections or follows.
- Any security check: hand it to the owner.
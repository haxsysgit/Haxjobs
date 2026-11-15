---
name: site-indeed-apply
description: Fill an Indeed Apply form in the owner's signed-in Chrome, step by step, up to "Review your application", the safe way. Use when a role is applied for through Indeed and the owner has asked for the form. Never submits without the owner's yes.
metadata:
  site: uk.indeed.com
  platform: indeed
  kind: job_board
  process: apply
  bot_sensitivity: high
  version: 2
  proven:
    - date: 2026-11-01
      app_id: 2026-11-01-rwa-ai-product-engineer
      outcome: filled by Claude to Review; submitted by the owner
---

# Indeed: apply

## Before the browser

- The owner is signed in to Indeed in their Chrome. The built-in browser blocks Indeed's sign-in pop-up;
  use Claude in Chrome.
- One Indeed tab only. A second tab met a Cloudflare check (MetaMindz, 2026-11-01).

## Procedure

1. Open the posting link, read it once, then click **Apply now**. Indeed Apply opens in steps.
2. **Contact:** name and email come prefilled from the account. Phone: leave it unless the owner says.
3. **CV:** Indeed preselects a stored CV. The stored one (`Sam_Okafor_TCS_CV.pdf`, 31 Aug) names a
   removed employer: always replace it with the role's `send/Sam_Okafor_CV.pdf`, then check the
   parsed text Indeed shows matches the tailored CV.
4. **Screeners:** look each up with `hj answer`. Seen: authorised to work in the UK (Yes, question/right-to-work), highest
   education (Bachelor's), commute or relocate to a London area (Yes).
5. **Supporting documents / cover letter:** only if the form asks. The box can be prefilled with unrelated
   text: clear it (ctrl+a, Delete), then type the cover letter as plain paragraphs.
6. Stop at **Review your application**. Leave the job-alert toggle off.
7. Submit only on the owner's yes for that role.

**Record the fill.** As soon as the review page appears, record what went in with
`node hj/bin/hj.mjs fill record <app_id> --url "<apply url>" --title "<page title>" --site <site>
--skill site-indeed-apply --skill-version <v> --field "<label>=<value>" ...` (or MCP `fill_record`), one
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


## Stop signs

- Any CAPTCHA or check: touch nothing; hand it to the owner, wait, carry on after.
- A sign-in prompt: the owner signs in.

## Pitfalls

- The owner's Indeed profile shows an old pay preference; the owner updates it (bank platform notes).
- Recruiter roles (T4) on Indeed often come with a recruiter message afterwards; check the inbox.

## Safety

- Human pace: a few seconds between steps; no page scripts; one tab.

## Verification

- At Review, read the page text and compare each answer with `SEND.md`.

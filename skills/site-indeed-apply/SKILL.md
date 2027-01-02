---
name: site-indeed-apply
description: Apply through Indeed Apply where site_fill fills at a human pace; this is the judgement around the adapter. Use when a role's apply is on Indeed.
platform: indeed
bot_sensitivity: high
mode: human
sign_in: account
adapter: hj/sites/indeed.mjs
---

# Indeed Apply: what the adapter leaves to you

Call `site_fill` with the role's `app_id` and your answers. It fills the form and the screeners at the site's pace, never
uploads the CV, follows Next to Review and stops there. This is for when it stops.

## How this site is worked

Mode **human** (bot sensitivity high): human mode turns on automatically; no scripts, batch, fast typing or automated uploads; work at the site's pace within its caps and stop on any check. Sign-in: account. The owner is already signed in in their Chrome; a sign-in wall stops the run. The owner presses Send/Submit.

## When the adapter stops

- `owner_presses`: Review reached; the owner uploads the CV and presses Submit. Name the CV file in the handover.
- `sign_in`: a password-only page; the person signs in, then call `site_fill` again. Never type a password.
- `question`: answer from the model, the pack and the bank; only a fact only the person holds, or a binding declaration,
  goes to them. Record it with `bank_add`, then call again.
- `unknown_page`: read it, use the rules, keep going, and tell the owner.
- `mismatch`: read the field and the page; fix or ask; never submit through it.
- `declaration`: a credit or fraud check, a scheme or licence eligibility, a contract or a fee. Stop and ask.
- `upload`: not Hax's on Indeed; the owner uploads the role's CV.

## What this site never allows

- A password, a CAPTCHA or a security check worked around (AGENTS.md, Sending: signed-in sites).
- An upload, or the stored CV accepted: the old stored CV is the wrong CV; the owner attaches the tailored one.
- Submit, the job-alert toggle, a save or a message on the owner's account.
- An equality answer other than "prefer not to say" unless the person said otherwise (rules 9).

## What a strange page means

- Screeners prefilled by Indeed are guesses; answer from the bank and the model, not the prefilled number.
- The review page's job-alert toggle stays off; read every answer back against `SEND.md` before handing over.
- A check page stops the day for that site and goes to the owner; a check is not a form.

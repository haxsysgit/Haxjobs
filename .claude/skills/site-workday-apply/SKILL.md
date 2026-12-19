---
name: site-workday-apply
description: Apply on a Workday employer site where site_fill fills and pages the form; this is the judgement around the adapter. Use when a role's apply URL is on Workday.
platform: workday
bot_sensitivity: low
mode: fast
sign_in: account
adapter: hj/sites/workday.mjs
---

# Workday: what the adapter leaves to you

Call `site_fill` with the role's `app_id` and your answers. It signs in with Google where offered, fills page by page up
to Review, ticks the terms box and reads every field back. This is for when it stops.

## How this site is worked

Mode **fast** (bot sensitivity low): fill quickly with `fill_form`, batch and scripts; no human pacing. Sign-in: account. The owner must be signed in on this site; never type a password; if a sign-in page appears, stop and ask. Read every field back; a role the owner named may be submitted once; never send an unnamed role. Pay: optional free text takes `preference/pay.on_forms`; a required number without a band asks the owner; never invent a number.

## When the adapter stops

- `sign_in`: account; the owner signs in per employer, then call `site_fill` again. Never type a password.
- `question`: answer from the model, the pack and the bank; only a fact only the person holds, or a binding declaration,
  goes to them. Record it with `bank_add`, then call again.
- `unknown_page`: a page shape the adapter has not met; read it, use the rules, and tell the owner.
- `declaration`: credit/fraud, eligibility/licence, contract/fee or a binding consent: stop, ask. Tick only the form's own truth/privacy declaration after clean read-back (rule 19).
- `submit`: only for a role the owner named; after a clean read-back and any owner-approved declaration, click Submit once. Never send an unnamed role.
- `mismatch`: a dropdown or phone field shows another value than typed; read both, fix or ask. Never submit through it.
- `upload`: the CV path was refused; fix it or ask; never send without the CV.

## What this site never allows

- A password, a CAPTCHA or a security check worked around (AGENTS.md, Sending: signed-in sites).
- A role the person has not named for sending; a marketing or third-party box ticked.
- Equality monitoring other than "prefer not to say" unless the person said otherwise (rules 9); disability and other
  monitoring left for them.

## What a strange page means

- The session expires between pages: the adapter returns `sign_in`; the person signs in and you call it again.
- "Use My Last Application" pre-fills old data: read every field back.
- A lost page (Workday's own error) is not a submission: restart the application, and do not send it twice.

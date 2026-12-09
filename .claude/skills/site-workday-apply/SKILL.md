---
name: site-workday-apply
description: Apply on a Workday employer site where site_fill fills and pages the form; this is the judgement around the adapter. Use when a role's apply URL is on Workday.
adapter: hj/sites/workday.mjs
---

# Workday: what the adapter leaves to you

Call `site_fill` with the role's `app_id` and your answers. It signs in with Google where offered, fills page by page up
to Review, ticks the terms box and reads every field back. This is for when it stops.

## When the adapter stops

- `sign_in`: a password-only page; the person signs in, then call `site_fill` again. Never type a password.
- `question`: answer from the model, the pack and the bank; only a fact only the person holds, or a binding declaration,
  goes to them. Record it with `bank_add`, then call again.
- `unknown_page`: a page shape the adapter has not met; read it, use the rules, and tell the owner.
- `declaration`: a credit or fraud check, an eligibility or licence declaration, a contract or a fee. Stop and ask.
- `owner_presses`: Submit is the person's press. Never click it.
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

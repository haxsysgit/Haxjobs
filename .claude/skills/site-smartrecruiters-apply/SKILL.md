---
name: site-smartrecruiters-apply
description: Apply on SmartRecruiters where site_fill fills the one-click form; this is the judgement around the adapter.
adapter: hj/sites/smartrecruiters.mjs
---

# SmartRecruiters: what the adapter leaves to you

Call `site_fill` with the role's `app_id` and your answers. The one-click form has a profile page and a screening page;
the adapter follows Next, fills the fields and questions, ticks the privacy notice and reads back. This is for when it
stops.

## When the adapter stops

- `question`: answer from the model, the pack and the bank; only a fact only the person holds, or a binding declaration,
  goes to them. Record it with `bank_add`, then call again.
- `unknown_page`: the form or a screening page changed; read it, use the rules, and tell the owner.
- `mismatch`: a list shows another value than typed (the lists are searchable); read both, fix or ask. Never submit
  through it.
- `declaration`: a credit or fraud check, an eligibility or licence declaration, a contract or a fee. Stop and ask.
- `owner_presses`: Submit is the person's press. Never click it.
- `upload`: the CV path was refused; fix it or ask; never send without the CV.

## What this site never allows

- A password (no account for Easy apply), a CAPTCHA or a security check worked around (AGENTS.md, Sending: signed-in
  sites); never use "Easy Apply" or "Apply with Indeed".
- A role the person has not named for sending; a marketing or third-party box ticked.
- Equality monitoring other than "prefer not to say" unless the person said otherwise (rules 9); a salary with no band
  is the person's (rules 7).

## What a strange page means

- A field the snapshot cannot see (the shadow roots): use the browser's own tools; if the adapter cannot read the page,
  it stops with `unknown_page`.
- Success is the URL ending `/success` with "Application submitted!"; a validation message is not.
- A posting gone or changed: keep it saved, flag it, and tell the owner.

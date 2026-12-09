---
name: site-ashby-apply
description: Apply on an Ashby application form where site_fill fills it; this is the judgement around the adapter. Use when a role's apply URL is jobs.ashbyhq.com/<board>/<id>/application.
adapter: hj/sites/ashby.mjs
---

# Ashby: what the adapter leaves to you

Call `site_fill` with the role's `app_id` and your answers. The adapter reads the form's questions, fills every field,
uploads the CV, reads each field back and stops at Submit. This is for when it stops.

## When the adapter stops

- `question`: answer from the model, the pack and the bank; only a fact only the person holds, or a binding declaration,
  goes to them. Record it with `bank_add`, then call again.
- `unknown_page`: read it, use the rules, and tell the owner.
- `mismatch`: the form shows a value other than typed; read both, fix or ask; never submit through it.
- `declaration`: a credit or fraud check, an eligibility or licence declaration, a contract or a fee. Stop and ask.
- `owner_presses`: Submit is the person's press. Never click it.
- `upload`: the CV path was refused; fix it or ask; never send without the CV.

## What this site never allows

- A password (there is no account), a CAPTCHA or a security check worked around (AGENTS.md, Sending: signed-in sites).
- A role the person has not named for sending; a marketing or third-party box ticked.
- An equality answer other than "prefer not to say" unless the person said otherwise (rules 9); a declaration that binds
  them.

## What a strange page means

- Custom questions beyond the usual fields: answer from the bank and the model; the radio and yes/no defaults are the
  site's guesses, not answers.
- The browser extension can reload mid-fill; the values survive, but read every field back before trusting them.
- Success is the confirmation page (and an acknowledgement email); a validation message is not success.

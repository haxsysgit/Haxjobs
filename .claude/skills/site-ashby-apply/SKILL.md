---
name: site-ashby-apply
description: Apply on an Ashby application form where site_fill fills it; this is the judgement around the adapter. Use when a role's apply URL is jobs.ashbyhq.com/<board>/<id>/application.
platform: ashby
bot_sensitivity: low
mode: fast
sign_in: none
adapter: hj/sites/ashby.mjs
---

# Ashby: what the adapter leaves to you

Call `site_fill` with the role's `app_id` and your answers. The adapter reads the form's questions, fills every field,
uploads the CV, reads each field back and stops at Submit. This is for when it stops.

## How this site is worked

Mode **fast** (bot sensitivity low): fill quickly with `fill_form`, batch and scripts; no human pacing. Sign-in: none; the form opens directly. Read every field back; a role the owner named may be submitted once; never send an unnamed role. Pay: optional free text takes `preference/pay.on_forms`; a required number without a band asks the owner; never invent a number.

## When the adapter stops

- `question`: answer from the model, the pack and the bank; only a fact only the person holds, or a binding declaration,
  goes to them. Record it with `bank_add`, then call again.
- `unknown_page`: read it, use the rules, and tell the owner.
- `mismatch`: the form shows a value other than typed; read both, fix or ask; never submit through it.
- `declaration`: credit/fraud, eligibility/licence, contract/fee or a binding consent: stop, ask. Tick only the form's own truth/privacy declaration after clean read-back (rule 19).
- `submit`: only for a role the owner named; after a clean read-back and any owner-approved declaration, click Submit once. Never send an unnamed role.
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

---
name: site-lever-apply
description: Apply on Lever (jobs.lever.co) where site_fill fills the form; this is the judgement around the adapter. Use when a role's apply URL is on Lever.
platform: lever
bot_sensitivity: low
mode: fast
sign_in: none
adapter: hj/sites/lever.mjs
---

# Lever: what the adapter leaves to you

Call `site_fill` with the role's `app_id` and your answers. No account; one form page. The adapter uploads the CV, fills
the text fields and the questions and reads everything back. This is for when it stops.

## How this site is worked

Mode **fast** (bot sensitivity low): fill quickly with `fill_form`, batch and scripts; no human pacing. Sign-in: none; the form opens directly. Read every field back; a role the owner named may be submitted once; never send an unnamed role. Pay: optional free text takes `preference/pay.on_forms`; a required number without a band asks the owner; never invent a number.

## When the adapter stops

- `question`: answer from the model, the pack and the bank; only a fact only the person holds, or a binding declaration,
  goes to them. Record it with `bank_add`, then call again.
- `unknown_page`: the board or form changed; read it, use the rules, and tell the owner.
- `mismatch`: Lever can re-parse the CV and overwrite a typed field; read both, fix or ask. Never submit through it.
- `declaration`: credit/fraud, eligibility/licence, contract/fee or a binding consent: stop, ask. Tick only the form's own truth/privacy declaration after clean read-back (rule 19).
- `submit`: only for a role the owner named; after a clean read-back and any owner-approved declaration, click Submit once. Never send an unnamed role.
- `upload`: the CV path was refused; fix it or ask; never send without the CV.

## What this site never allows

- A password (there is no account), a CAPTCHA or a security check worked around (AGENTS.md, Sending: signed-in sites).
- A role the person has not named for sending; the "future job opportunities" consent ticked (leave it).
- Equality monitoring other than "prefer not to say" unless the person said otherwise (rules 9); the demographic survey
  is voluntary and is left as prefer not to say.

## What a strange page means

- Low bot sensitivity: fast mode; batch fills are allowed, but read every field back before Submit.
- Success is the `/thanks` page (and an acknowledgement email); a validation message is not success.
- A board that has gone or changed: keep the role saved, flag it, and tell the owner.

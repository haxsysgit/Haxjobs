---
name: site-greenhouse-apply
description: Apply on a Greenhouse job board where site_fill fills the form; this is the judgement around the adapter. Use when a role's apply page is a Greenhouse board.
platform: greenhouse
bot_sensitivity: low
mode: fast
sign_in: none
adapter: hj/sites/greenhouse.mjs
---

# Greenhouse: what the adapter leaves to you

Call `site_fill` with the role's `app_id` and your answers. The form is one page under the posting; it fills the fields,
the CV and the custom questions and reads them back. This is for when it stops.

## How this site is worked

Mode **fast** (bot sensitivity low): fill quickly with `fill_form`, batch and scripts; no human pacing. Sign-in: none; the form opens directly. Read every field back; a role the owner named may be submitted once; never send an unnamed role. Pay: optional free text takes `preference/pay.on_forms`; a required number without a band asks the owner; never invent a number.

## When the adapter stops

- `question`: answer from the model, the pack and the bank; only a fact only the person holds, or a binding declaration,
  goes to them. Record it with `bank_add`, then call again.
- `unknown_page`: the board or form changed; read it, use the rules, and tell the owner.
- `mismatch`: a dropdown shows another value than typed (the phone reformats with a leading 0, which is right); a real
  difference is not.
- `declaration`: credit/fraud, eligibility/licence, contract/fee or a binding consent: stop, ask. Tick only the form's own truth/privacy declaration after clean read-back (rule 19).
- `submit`: only for a role the owner named; after a clean read-back and any owner-approved declaration, click Submit once. Never send an unnamed role.
- `upload`: the CV path was refused; fix it or ask; never send without the CV.

## What this site never allows

- A password (there is no account), a CAPTCHA or a security check worked around (AGENTS.md, Sending: signed-in sites).
- A role the person has not named for sending; a marketing SMS or email consent (answer No unless they asked for it).
- An equality answer other than "prefer not to say" unless the person said otherwise (rules 9); disability and other
  monitoring questions are left blank for them.

## What a strange page means

- The form is under the posting; read the interactive view. The filled form with "Submit application" is the review;
  there is no separate page.
- A confirmation URL ends `/confirmation` with "Thank you for applying"; a validation message is not a confirmation.
- A board gone or changed: keep the role saved, flag it, and tell the owner.

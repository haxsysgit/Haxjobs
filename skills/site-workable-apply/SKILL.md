---
name: site-workable-apply
description: Apply on Workable where site_fill fills the form; this is the judgement around the adapter. Use when a role's apply URL is on Workable.
platform: workable
bot_sensitivity: low
mode: fast
sign_in: none
adapter: hj/sites/workable.mjs
---

# Workable: what the adapter leaves to you

Call `site_fill` with the role's `app_id` and your answers. One form per role, no candidate account; it fills the fields,
the CV and the questions and reads them back. This is for when it stops.

## How this site is worked

Mode **fast** (bot sensitivity low): fill quickly with `fill_form`, batch and scripts; no human pacing. Sign-in: none; the form opens directly. Read every field back; a role the owner named may be submitted once; never send an unnamed role. Pay: optional free text takes `preference/pay.on_forms`; a required number without a band asks the owner; never invent a number.

## When the adapter stops

- `question`: answer from the model, the pack and the bank; only a fact only the person holds, or a binding declaration,
  goes to them. Record it with `bank_add`, then call again.
- `unknown_page`: the form or board changed; read it, use the rules, and tell the owner.
- `mismatch`: a styled yes/no button shows one value while its radio is another; read both, fix or ask. Never submit
  through it.
- `declaration`: credit/fraud, eligibility/licence, contract/fee or a binding consent: stop, ask. Tick only the form's own truth/privacy declaration after clean read-back (rule 19).
- `submit`: only for a role the owner named; after a clean read-back and any owner-approved declaration, click Submit once. Never send an unnamed role.
- `upload`: the CV path was refused; fix it or ask; never send without the CV.

## What this site never allows

- A password (there is no account), a CAPTCHA or a security check worked around (AGENTS.md, Sending: signed-in sites).
- A role the person has not named for sending; a marketing or third-party box ticked.
- An equality answer other than "prefer not to say" unless the person said otherwise (rules 9).

## What a strange page means

- The cookie banner over the foot: decline all cookies before reading the form.
- The form is long and lazy: fields appear as they are scrolled; the adapter reads the whole page, Hax reads the
  interactive view.
- Forms vary: some have a "Details" block of `QA_<id>` questions; ask `answer` for each.
- Success is the same URL with `?success` and "Your application has been submitted successfully"; a validation message
  is not success.

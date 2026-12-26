---
name: site-own-page-apply
description: Apply on an employer's own careers site where site_fill fills the form; this is the judgement around the adapter. Use when a role is on an employer's own page named in the person's employers file.
platform: own_page
bot_sensitivity: medium
mode: medium
sign_in: google
adapter: hj/sites/own-page.mjs
---

# An employer's own page: what the adapter leaves to you

Call `site_fill` with the role's `app_id` and your answers. It signs in with Google where offered, fills the quick-apply or corporate form (following Next), ticks the terms,
privacy and right-to-work boxes and reads back. This is for when it stops.

## How this site is worked

Mode **medium** (bot sensitivity medium): the browser paces actions; scripts, `fill_form` and uploads are allowed, one step at a time, letting the page settle. Sign-in: Google. Click the Google sign-in/registration control in the owner's Chrome (rule 18); never type a password; if no Google control is shown, the owner signs in. Read every field back; a role the owner named may be submitted once; never send an unnamed role. Pay: optional free text takes `preference/pay.on_forms`; a required number without a band asks the owner; never invent a number.

## When the adapter stops

- `sign_in`: use Google where offered (rule 18); a password-only page is the owner's; never type a password; call again after.
- `question`: answer from the model, the pack and the bank; only a fact only the person holds, or a binding declaration,
  goes to them. Record it with `bank_add`, then call again.
- `declaration`: credit/fraud, eligibility/licence, contract/fee or a binding consent: stop, ask. Tick only the form's own truth/privacy declaration after clean read-back (rule 19).
- `unknown_page`: read it, use the person's rules, keep going, and tell the owner.
- `submit`: only for a role the owner named; after a clean read-back and any owner-approved declaration, click Submit once. Never send an unnamed role.
- `mismatch`: the page shows something other than what was typed; read both, fix or ask; never submit through it.
- `upload`: the CV path was refused; fix it or ask; never send without the CV.

## What this site never allows

- A password, a CAPTCHA or a security check worked around (AGENTS.md, Sending: signed-in sites).
- A marketing or "other vacancies" box ticked; a role the person has not named; a scheme or licence eligibility ticked.
- An equality answer other than "prefer not to say" unless the person said otherwise (rules 9).

## What a strange page means

- The Apply Now modal stuck on Loading: reload the advert and try again.
- "Access Denied" while the owner works somewhere: stop for that role.
- The submit page's "This application has ..." line means it is in; do not send it twice. If a form is still there
  after Submit, stop and tell the owner.

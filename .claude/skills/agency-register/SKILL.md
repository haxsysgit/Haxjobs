---
name: agency-register
description: Use when the person wants to register with a recruitment agency, or a plan or conversation reaches an agency's registration step. It makes the registration a real piece of work with the browser, saved sign-ins and the person's permissions, then records the state with the agency tool.
---

# Register with an agency

Read the person's permissions, the actual tool list in this session and the agency's `site_find`/`site_set` record first. If the browser or credential tool you need is absent, say so and do the parts you can. Check `agency list` and the agency's `agency show` entry before opening the site. A branch can be recorded before a form exists.

1. Find the agency's registration or candidate page with `site_find` and the browser. Do not use a directory, a scraper or the person's other accounts.
2. Follow the site's sign-in rule. Use `site_identity` (kind `signin`) for a saved login, and `credential_list` to see what is saved. If no login is saved, ask whether the person already has an account before opening a password card. Use `signup` only when they need a new account; never make sign-in the shortcut for signing up. If a password is missing, call `credential_request`; the person answers in the HaxJobs prompt, not in the chat. Never ask for a password in the chat and never reveal one. If the site is human-mode or requires the owner's account, stop at the correct step and say exactly what is needed.
3. Read the form and fill only facts in the applicant model and the person's rules. Ask only for facts only they own. Stop at declarations, consent, fees and Submit when the person's rules require their decision. A registration still has to be named or approved where the rules say so.
4. Read the form back. After it is submitted or saved, record the real state with `agency` action `register` (status `started` or `registered`), the branch id and a plain observation. Do not mark `registered` unless the site says so. Put any follow-up date or call reminder in the same tool only when the person has chosen it.

If the browser, credential or site rule blocks you, say the exact blocker at that step. Do not end the task by telling the person to register themselves unless the rule requires them to do it.

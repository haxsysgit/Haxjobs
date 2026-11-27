---
name: site-mitie-apply
description: Fill and, on the owner's instruction, submit a Mitie quick apply (careers.mitie.com/jobs/vacancy/<slug>-<id>/<id2>/description/) in the owner's Chrome. Use when a packed or named role is on Mitie's own careers site. Version 2, proven 2026-11-23 (four sent) and 2026-11-27 (nine sent by quick apply; the corporate full form learned, not yet sent).
---

# Mitie: quick apply

Mitie runs its own careers system (eArcu, kind `company_careers`, platform `mitie_careers` in
`campaign/sites/registry.json`). One modal form per role. `bot_sensitivity: medium`: fill the text fields in one call,
upload and tick deliberately, read back, submit.

## Before the browser

- The search page answers plain requests with an empty page: read adverts in a browser. The search form posts
  `filter_text_control` and `filter_locationradius_control`; a postcode (EC2V 7HH for the City) sorts by distance.
- Each advert gives pay, hours, contract and site in its first block, though some leave them blank (Canary Wharf
  108543 and 108545: "Contract: Type: Hours: Pay: Location:" all empty). Save it with `hj posting save --file` from
  the text read in the browser.
- Gates: `hj profile gate cleaning ... --site office` for a client's offices (person rules 23).

## Signing in

- The account is the owner's, made by the first quick apply on 2026-11-23 with no password. Its profile holds his
  legal name, address, mobile, CV and owner@example.test as the contact email; the login name may differ
  (pentacker@gmail.com since 2026-11-27, set by the owner).
- Signed out, the quick apply with the owner's email answers "This account already exists ... click here" and "Save
  Failed". "Continue with Google" on /jobs/login/ fails ("Your data could not be retrieved from the third party").
  So signing in is the owner's: he types the password. The agent never does (AGENTS.md, Sending; person rules 18).
- One Mitie tab at a time. Opening a second Mitie page (My Details) expires the first tab's form: "Oops. It looks like
  you've clicked on a expired link". Reload the advert and fill again.

## Procedure (signed in)

1. Open the advert, click `link "Apply Now"`. The modal shows "Your application for <title>"; name and email come from
   the profile and are not shown.
2. Click `Enter address manually`, then run `find` once (the uids move per advert: the mobile box was uid 114, 119,
   128 or 140 on different adverts). Fill Mobile (`person/contact.phone`), Address 1, Address 2, City, Country `United
   Kingdom`, Post Code from `person/contact`, the passport or share code select `Yes`.
3. Where heard: `Other` reveals `Please Specify?*` (`Mitie careers website`) for roles the watch tower found;
   `Referral - friend/family` for a role a relative sent (no extra field). `Referred*` `No` (no employee referred him).
4. Upload the cleaning CV (`upload_file` on `button "Choose file"`).
5. Tick with real clicks: "I agree with the statement above" (the application's own terms and truth declaration,
   person rules 19), "I confirm that I am eligible to work in the UK", "I agree" (privacy processing). Leave "I am happy
   to be considered for other vacancies" unticked.
6. Read back every field with one script over `form[action*=apply]`, record the fill (`hj fill record`, the same
   17 or 18 fields each time), then press `button "Apply Now"`.
7. Success is "Thank you for your application" after several seconds with no change on screen: wait up to 45 seconds
   for that text, never press twice. Then `hj timeline add application/submitted --field submitted_time=now
   --field source=mitie_careers` and `hj bank seen <app_id>`.

The modal sometimes stays on "Loading" after Apply Now (Events Concierge 109391, 2026-11-27): reload the advert and
click Apply Now once more.

## Corporate roles: the full application form (learned 2026-11-27)

Office and corporate adverts (Corporate Receptionist 109393, Central Services Administrator 105644) skip the quick
apply. Apply Now goes to `/jobs/vacancy/<id>/questions/1/`:

1. Some open with a screening page ("Do you meet these requirements?": no unsettled bankruptcy or IVA, no debt plan or
   CCJ over £10,000, no more than four CCJs, never dismissed for fraud or gross misconduct; an overseas criminal check
   for anyone who lived outside the UK). The model's `person/background.declarations` answers it: Yes.
2. A confirmation page: right to work, the information is true, background checks if successful, privacy terms. Tick
   "I confirm I have read and understood" (the application's standard declaration, person rules 19) and "Are you a
   current Mitie Employee?" No. Then "Start Application".
3. An application at `/jobs/app/<n>/home/` with six sections, each saved with its Save button (Next is hidden):
   - Personal Details: Title `Mr.`, the passport or share code select `Yes`, Latest Company and Most Recent Job Title
     from the newest experience (Excellerate Services, Cleaner), where heard `Other` plus `Mitie careers website`. Leave
     Required Salary empty: "Open to discussion" there makes Save fail with no message.
   - CV: "Upload CV" opens a hidden file input elsewhere on the page (txt, rtf, doc or docx). The new application takes
     the CV last uploaded through a quick apply; deleting it there removes it for later applications too. `upload_file`
     on the link reaches the input since 2026-11-27 (it takes the page's only file input); the extension must be
     reloaded once for that. Use the profile's base CV as `.docx` from `campaign/cv/send/<profile>/`.
   - Supporting Information stays empty until the CV is in. It asked "Do you require Sponsorship to work for Mitie in
     the UK?" (now only: No; the page says a visa route independent of the job needs none) and "worked for us before"
     (No). Its answers are kept only at the final page.
   - Referral: No.
   - Equality & Diversity: the bank's answers (`hj answer`); religion is the "Christian (including Church of England,
     and all other Christian denominations)" option (Protestant shares an option with "Other, including not
     specified"); veteran, first civilian employer, unemployed and rehabilitating young offender: No, from the model.
   - Declarations & submission: read it, tick only what person rules 19 allows, then submit.

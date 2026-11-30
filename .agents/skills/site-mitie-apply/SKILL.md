---
name: site-mitie-apply
description: Fill and, on the owner's instruction, submit a Mitie quick apply (careers.mitie.com/jobs/vacancy/<slug>-<id>/<id2>/description/) in the owner's Chrome. Use when a packed or named role is on Mitie's own careers site. Version 5, proven 2026-11-29 with Google sign-in, after 2026-11-23 (four sent) and 2026-11-27 (nine sent by quick apply; six corporate full forms sent, four of them with a CV the agent put in itself, three by a drop on the CV box and one carried from the last drop).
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

- Always use "Continue with Google" / "sign in/register with Google" first. On the account chooser pick
  owner@example.test, not pentacker@gmail.com. This is a standing owner rule, not a fallback.
- Owner, 2026-11-29: "for mitie or any site that has log in with google, YOU USE IT ... STOP LETTING LOGINS SLOW US
  DOWN". The old note that Google failed on /jobs/login/ is retired: on 2026-11-29 it worked on
  /helpinghand/login/, signed in, and the HMRC Croydon application was already there.
- Only when a site offers no Google button, ask the owner to type the password. The agent never types one
  (AGENTS.md, Sending; person rules 18).
- One Mitie tab at a time. Opening a second Mitie page (My Details) expires the first tab's form: "Oops. It looks like
  you've clicked on a expired link". Reload the advert and fill again.
  The same holds when the owner works in his own Mitie tab: each page the agent loads expires his, and his submit page
  then reads "Access Denied" (2026-11-27). Stop while he works there. The submit page's line "This application has
  already been submitted in accordance with our Privacy Policy" shows on every application, sent or not; "New
  Application Submitted" on /finished/ is the only proof of a send.

## Procedure (signed in)

Before Submit: if `hj next` says "trace again" for this role, run `node hj/bin/hj.mjs source posting <app_id> --traced-to "<the employer's posting>" --write`; a gone or changed role goes back to fit.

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
   - CV: a new application carries the CV last uploaded on the account (a PDF is accepted, though the page asks for
     txt, rtf, doc or docx); the list loads late ("Loading files"), so wait for "KB" before deciding what is there. If
     it is the role's CV, press the CV page's Next. If not, put the right one in by a drop, then delete the wrong one:
     the "Upload CV" button (AjaxUpload 3.1) creates its file input only for the moment of the click, so `upload_file`
     cannot use it (three tries on 105644, 2026-11-27), but the "Uploaded Files" box takes a file dropped anywhere on it
     (its jQuery `drop` handler posts `myfile` to the button's `data-uploadurl`). Drop on the box's visible file link
     with `upload_file` and `drop: true` (the "Drop files here" line is hidden until a drag, so it has no uid). Until a
     session starts with the `drop` option (built 2026-11-27), a page script does the same through the site's own
     handler: the file's base64 checked against its SHA-256 from disk, a `File` in a `DataTransfer`, one `DragEvent('drop')`
     dispatched on `#fileupload_Files_formRow .uploadedFilesContainer`. Reload and read the box (the new file listed
     with its size), then delete the old one: its "Delete file (<name>)" link, then `button "Remove"` in the dialog.
     Then the CV page's Next.
   - Supporting Information has two pages and keeps answers only at the end: page 1 "Do you require Sponsorship to
     work for Mitie in the UK?" (now only: No; the page says a visa route independent of the job needs none) and
     "worked for us before" (No); page 2 "convicted of a Criminal Offence which is not spent" (No, from
     `person/background.declarations`). Next is slow and the page looks unchanged for up to a minute; then "Answers
     Saved" lists the three, and its Next completes the section.
   - Declarations & submission needs the account's email verified first ("Please verify your email address before
     proceeding", with Resend Verification Email). Verifying is the owner's: the link is in his inbox.
   - Referral: No.
   - Equality & Diversity: the bank's answers (`hj answer`); religion is the "Christian (including Church of England,
     and all other Christian denominations)" option (Protestant shares an option with "Other, including not
     specified"); veteran, first civilian employer, unemployed and rehabilitating young offender: No, from the model.
   - Declarations & submission: read it, tick only what person rules 19 allows, then submit.

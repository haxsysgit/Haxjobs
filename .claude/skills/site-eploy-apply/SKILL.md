---
name: site-eploy-apply
description: Fill and, on the owner's instruction, submit an Eploy job application (OCS Group, jobs.ocs.com/vacancies/<id>/<slug>.html) in the owner's signed-in Chrome. Use when a role's apply page is on an Eploy careers site and the owner has an account there.
---

# Eploy: apply (OCS Group)

Eploy is a careers system (kind `ats`, platform `eploy`) on the employer's own host. OCS Group runs it at
jobs.ocs.com. Applying needs a candidate account: the owner registers and signs in; the agent never does.
Last proven 2026-11-19 (OCS, Cleaning Operative 69077 and Cleaner 70043, Claude in Chrome; 70043 submitted by the agent, success page checked).

## Speed

`bot_sensitivity: low`. Set fields by script, read back, then move on. Claude in Chrome dropped the connection
on every `browser_batch` (2026-11-19): use single calls.

## Before the browser

- New roles come from the watch tower (`node campaign/bin/watch.mjs --only jobs.ocs.com`, Eploy reader in
  `campaign/bin/lib/feeds.mjs`), filtered to London cleaning and kitchen porter roles of 30 hours or more. The sitemap
  `/live-jobs.xml` lags; the reader pages the results instead. Each vacancy page is
  plain HTML: the place is in the title, and the card gives pay, hours and the driving-licence field.
- Apply only to roles of 30 hours or more (person rules 16, 2026-11-20; was 35). The card's hours can disagree
  with the advert's shift pattern (Barking 68727 said 37.5 for about 17.5): fit reads the pattern and none that require a driving licence or an SIA
  licence (gap/driving-licence, gap/sia-licence).

## Procedure

1. Open `https://jobs.ocs.com/vacancies/<id>/<slug>.html`, check the header shows the owner's name (signed in),
   click `link "Apply"`. The form opens at `complete-form.aspx` with three pages.
2. **Employee Status**: three Yes/No radios, already No: employed by OCS, worked for OCS before, employed by an
   agency at an OCS site (bank question/previously-employed, question/agency-at-employer-site). Click `Next`.
3. **Diversity & Inclusion**: ten selects. Set each through its own `div_Question_9_<n>` block: a lookup by
   label text matched a parent block on 2026-11-19 and set the wrong select. Answers from the bank (`hj answer` with the options): question/gender, question/gender-identity (prefer not to say), question/sexual-orientation, question/age (prefer not to say), question/religion, question/ethnic-origin (prefer not to say), question/nationality (check the spelling of the option picked), question/disability, question/neurodiversity, question/military-service. The profile prefills these from the last application and has carried wrong ones forward (gender identity and age, 2026-11-19): read all ten back on every form. Click `Next`.
4. **Your Application** (ids `ctl00_ContentContainer_ctl01_fcQuestionGroup_<field>`): `VacVA_CanC_Address1`,
   `Address2`, `Town`, `County` (Greater London, question/county), `CountryID` (already United Kingdom),
   `PostCode`, `Mobile_txtPhone`; radios `Question_3_1197` Flexible Shift Cover (No), `Question_3_321` driving
   licence (No), `Question_3_253` right to work (Yes), `Question_3_894` sponsorship (No), `Question_3_895` visa
   restrictions (No; never write the word in free text); `VacVA_CanC_RemunerationRequired` "Open to discussion";
   `VacVA_CanC_NoticeRequired` "1 week"; CV select `MIQuestion_23_101666_2_CVID`, pick the uploaded
   `Sam_Okafor_CV.pdf`. Radio and select ids (the number after `Question_`) may differ per vacancy: read
   them first. The form changes per vacancy: 70043 (2026-11-19) also asked about a drug and alcohol test
   (question/drug-alcohol-test), contact from the Resourcing Team (question/future-contact-consent, No) and, after the
   right-to-work Yes, a "Please specificy" select of the kind of right to work (question/right-to-work-type). Notice is
   a select there, a text box on 69077. List every visible field after each answer: answers reveal new ones. Client-site roles (69703, 2026-11-19) add vetting
   questions: a background check (question/background-check-willing) and 3 years living in the UK
   (question/uk-residence-3-years). The owner has under 3 years, so such a role is a SKIP: leave the form unsubmitted.
   Read the vetting questions before filling anything else.
5. Read back every value, then submit only for a role the owner has named. Success is
   `application-complete.aspx?VacancyID=<id>`, "Thank you for your application". "Print Profile" there
   (`profile/applicationdata.aspx?VacancyID=<id>`) lists every answer as sent: use it as the proof.
6. Record: `hj fill record`, `hj timeline add application/submitted` (source eploy, treatment T1),
   `hj bank seen`.

## Uploading a new CV

Choose "Upload New" in the CV select, then click `button "Upload CV"`. A fancybox dialog opens with the file input
`ctl00_FormContent_ctl00_radUploadfile0` inside a same-site iframe, which `find` and `read_page` cannot reach.
Proven 2026-11-19: add a temporary `<input type=file>` to the main page, `file_upload` the PDF into it, then copy the
file into the iframe's input with the iframe window's `DataTransfer` (rename it there so it differs from older CVs,
e.g. `Sam_Okafor_Cleaning_CV.pdf`), dispatch `change`, click "Upload File", remove the temporary input. The form
then shows the file under the select with "Edit CV", and later forms list it in the CV select. Print Profile confirms
which CV went.

## Pitfalls

- 2026-11-20: OCS signs the candidate out overnight; Apply then opens a Register / Log in box. Signing in is the
  owner's. After sign-in the role shows "Continue with your application" instead of Apply. Some forms also ask
  "How did you hear about this vacancy?" (Our Careers Website for roles found by the watch tower). Submit can take
  over 3 seconds: check the page again before pressing anything twice.

- Record the fill (`hj fill record`) before pressing Submit: it refuses a role already submitted (68653, 2026-11-19).

- 2026-11-19: the first form was submitted while the agent waited on the owner's answers to notice period and
  visa restrictions; the sent answers matched the owner's, so the owner most likely finished and submitted it.
  Not proven whether choosing the CV posts the page. Set the CV last, after everything else is read back.
- Setting a value with the plain `HTMLInputElement` setter threw "Illegal invocation" once; use the element's
  own prototype setter and dispatch input, change and blur.
- `javascript_tool` output that contains the page URL is blocked ("Cookie/query string data"): return field
  values only.

## Bidvest Noonan (careers.bidvestnoonan.com), proven 2026-11-20

Same Eploy system, different skin. Applying needs a candidate profile, which this person allows the agent to create
(person rules 18).

1. The advert page's Apply is a JavaScript link: `OpenBox('registration.aspx?vacancyID=<id>&modal=true', ...)`.
   Opening `https://careers.bidvestnoonan.com/registration.aspx?vacancyID=<id>&modal=true` directly works: it lives at
   the site root. Under `/vacancies/` it returns filenotfound (Hax's fill test, 2026-11-22).
2. **Registration.** Use "Register with Google": it goes to Google's account chooser in the same tab, picking the
   owner's `owner@example.test` returns to the form with forenames and email filled and no password asked.
   Fill: How did you hear (Bidvest Noonan Careers Website), Title, Surname, Date Of Birth (RadDatePicker textbox),
   Address 1 and 2, Town, County, Postcode, Mobile, confirm email, "Do you currently work for us" No,
   "Have you previously worked for us" No, job alerts No, Preferred Department (Cleaning), Preferred Location
   (Greater London), I Agree, then upload the CV.
   - The two "Preferred" fields are searchable dropdowns, not selects: press the "Select" button, type "Cleaning" or
     "Greater London" into the box with placeholder "Search...", then click the matching `li[role=option]`. Their
     values land in hidden `...PreferredPosition1_hdnValue` / `...PreferredLocation1_hdnValue` fields.
   - CV: click "Upload CV", then `upload_file` into the "Select or drop file here" button of the fancybox iframe, then
     click "Upload File". The file must sit inside the campaign applications folder.
3. **Application.** After registering you land on `complete-form.aspx?VacancyID=<id>&PageID=<page>`. Address fields
   come from the profile. Five yes/no questions, one distance band, gender identity and the CV select.
4. **The trap, 2026-11-20.** Setting radios or selects from JavaScript (`element.click()`, `select.value=...`) looks
   right on the page and every read-back agrees, then Submit posts nothing: the answers vanish and the page returns
   "You must complete the following" for all of them. Answer with the browser tools' own click on the radio label and
   `fill` on each select, read back, then Submit. With real clicks the same form submitted first time.
5. Success: `application-complete.aspx?VacancyID=<id>`, "Thank you for your application". Record the fill with
   `hj fill record`, then `hj timeline add application/submitted`, then `hj bank seen <app_id>`.
6. **Distance band with no postcode** (2026-11-22, 26825 names only "Thorlands Estate"). Locate the site by its name
   and borough with one map or web search, take its postcode, and band the distance from `person/contact.postal_address`
   as `question/distance-from-vacancy` says. If two searches do not place it, leave the field blank and name it in the
   report; never pick a band without a place.
7. Watch the vacancy's own requirements: 27286 (Cleaning Operative, Greater London) is bus depot work and demands a
   category D (CPC bus) licence, so it is a SKIP for a person with no licence even though the title says Cleaning.

---
name: site-eploy-apply
description: Fill and, on the owner's instruction, submit an Eploy job application (OCS Group at jobs.ocs.com, Bidvest Noonan, Alzheimer's Society and other employers' own careers hosts with /vacancies/<id>/<slug>.html and registration.aspx) in the owner's Chrome. Use when a role's apply page is on an Eploy careers site. The agent may register with Google (person rules 18).
---

# Eploy: apply (OCS Group)

Eploy is a careers system (kind `ats`, platform `eploy`) on the employer's own host. OCS Group runs it at
jobs.ocs.com; Bidvest Noonan and Alzheimer's Society run their own skins (sections below). Applying needs a
candidate account. Since 2026-11-20 the agent may register and sign in with "Register with Google" as
owner@example.test (person rules 18); a password-only sign-in stays the owner's. Record each new account in
`campaign/sites/accounts.json`.
Proven: OCS 2026-11-19 (69077 and 70043, Claude in Chrome; 70043 submitted by the agent); Bidvest Noonan 2026-11-20
(agent registered and submitted) and 2026-11-22 (Hax fill test, 3.6 minutes, stopped before Submit); Alzheimer's
Society 2026-11-22 (vacancy 4213, HaxJobs extension, registered by the agent, submitted by the owner).

## Speed

`bot_sensitivity: low`. Set fields by script, read back, then move on. Claude in Chrome dropped the connection
on every `browser_batch` (2026-11-19): use single calls.

## Before the browser

- New roles come from the watch tower (`node campaign/bin/watch.mjs --only jobs.ocs.com`, Eploy reader in
  `campaign/bin/lib/feeds.mjs`), filtered to London cleaning and kitchen porter roles of 20 hours or more. The sitemap
  `/live-jobs.xml` lags; the reader pages the results instead. Each vacancy page is
  plain HTML: the place is in the title, and the card gives pay, hours and the driving-licence field.
- Apply only to roles of 20 hours or more (person rules 16, 2026-11-23; was 30, and 35 before that). The card's hours can disagree
  with the advert's shift pattern (Barking 68727 said 37.5 for about 17.5): fit reads the pattern and none that require a driving licence or an SIA
  licence (gap/driving-licence, gap/sia-licence).

## Procedure

Before Submit: if `hj next` says "trace again" for this role, run `node hj/bin/hj.mjs source posting <app_id> --traced-to "<the employer's posting>" --write`; a gone or changed role goes back to fit.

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
   restrictions (No; never write the word in free text); `VacVA_CanC_RemunerationRequired` "Open to discussion" (question/salary-expectations);
   `VacVA_CanC_NoticeRequired` "1 week"; CV select `MIQuestion_23_101666_2_CVID`, pick the uploaded
   `Sam_Okafor_CV.pdf`. Radio and select ids (the number after `Question_`) may differ per vacancy: read
   them first. The form changes per vacancy: 70043 (2026-11-19) also asked about a drug and alcohol test
   (question/drug-alcohol-test), contact from the Resourcing Team (question/future-contact-consent, No) and, after the
   right-to-work Yes, a "Please specificy" select of the kind of right to work (question/right-to-work-type). Notice is
   a select there, a text box on 69077. List every visible field after each answer: answers reveal new ones. Client-site roles (69703, 2026-11-19) add vetting
   questions: a background check (question/background-check-willing) and 3 years living in the UK
   (question/uk-residence-3-years, No), then an overseas police check (question/overseas-police-check, Yes). These are
   not a gate: the owner sent 69703 and 68947 with them on 2026-11-19 after the agent had stopped at the 3-year question
   (found 2026-11-23). Answer them truthfully and carry on.
5. Read back every value, then submit only for a role the owner has named. Success is
   `application-complete.aspx?VacancyID=<id>`, "Thank you for your application". "Print Profile" there
   (`profile/applicationdata.aspx?VacancyID=<id>`) lists every answer as sent: use it as the proof.
6. Record: `hj fill record`, `hj timeline add application/submitted` (source eploy, treatment T1, `--field
   submitted_time=now` straight after each Submit, never one batch of lines at the end),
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

## Alzheimer's Society (careers.alzheimers.org.uk), proven 2026-11-22

The longest Eploy form met so far: registration, then six pages (About You, Equal Opportunities, Application
Questions 1 to 3, Submit Your Application). Allow for written answers drafted from the model.

1. Open `https://careers.alzheimers.org.uk/registration.aspx?vacancyID=<id>&modal=true` directly (site root, as at
   Bidvest). Click `Register with Google`; the account chooser returns to the form with name and email filled.
2. **Registration.** How did you hear (`Job Board`, which reveals `Which One?`: `Indeed` for a role found there),
   Title (Mr, question/prefix), Surname, "Do you currently work or volunteer for" No, job alerts No
   (question/job-alerts-from-employer), Preferred Team (a searchable list: Technology > IT for a technical role),
   `I Agree` (privacy processing, the agent's under rule 6), CV upload through the fancybox iframe (as at Bidvest).
   Answering No to the first employee question reveals "Have you previously worked or volunteered for" after the
   first Register press: answer No and press `Register` again. The validation summary keeps stale messages; trust the
   radios you read back, not the summary.
3. **About You** (`complete-form.aspx`). A "What motivated you to apply" multi-tick list: pick from the role and the
   work, never "A personal connection to dementia" (owner's fact). Address 1 and 2, County (Greater London), Country
   (England), Postcode, Mobile, right-to-work type (`I have a VISA or permit to work with an expiration date`,
   question/right-to-work-type; never type the word in free text), unspent convictions No, the CV select (the file
   uploaded at registration). Employment history is parsed from the CV: check the Vigilis title and dates against
   `experience/vigilis`. "Please provide details of any gaps in your employment history" is optional: leave it
   blank (question/employment-gaps). The first `Next` did not move the page on 2026-11-22 and showed no error; a
   second `Next` did. Read the page heading after each `Next`.
4. **Equal Opportunities.** The agent's answers (person rules 5 and 9): age and ethnic group Prefer not to say,
   disability and neurodivergent No, gender Male, sexual orientation, religion and household occupation at 14 from
   `preference/equality-answers`. The owner's: "same as sex registered at birth", caring responsibilities, school
   type, free school meals, parents' degree, and the dementia connection box (question/connection-to-cause). Fill the
   agent's, then hand the page over in one line and work another tab meanwhile.
5. **Application Questions 2** is the owner's page (motivation ticks and short answers he gave on the day).
6. **Application Questions 3**: three scored written answers with word limits shown under each box (100 to 500,
   100 to 250, 100 to 250 on vacancy 4213). Draft them with the `draft` skill into `answers.md`, lint, check the
   word counts, then `fill_form`. The page's word counter only updates on a key event: after filling, click into
   each box, press End, type a space and Backspace, and read the counter (it said 0 for the third box until then).
7. **Submit Your Application**: the final declaration is the agent's since 2026-11-22 (person rules 19), after the
   read-back shows every answer came from the model, this pack or the owner. Then Submit (named roles only).
8. Success: `application-complete.aspx`, "Thank you for your application". Add the written answers to the fill
   record, then `hj timeline add application/submitted` and `hj bank seen`.


## Anabas (careers.anabas.co.uk), proven 2026-11-23

Same Eploy system. Anabas also posts some roles on an Access PeopleHR board (anabas.peoplehr.net, no account; see the
`peoplehr` entry in `campaign/sites/registry.json`).

1. **Registration** (first role only): `https://careers.anabas.co.uk/registration.aspx?vacancyID=<id>&modal=true`,
   `Register with Google`, pick owner@example.test. Fill How did you hear (Our Careers Website), Surname, Personal
   Phone No, "Do you currently work for us" No (it reveals "Have you previously worked for us": No), job alerts No, then
   three searchable lists: Preferred Function (Operations Management), Department (Cleaning), Location (London). The first
   choice in How did you hear posts the page back and clears Surname: fill it after. Tick the privacy box, upload the CV
   through the fancybox iframe (wait for the dialog's "Upload File" button to enable), Register. Signed in, later roles
   open from the vacancy's `Apply` link (`vacancy-apply.aspx?VacancyID=<id>`); the registration URL lands on the profile.
2. **Your Application**: address (Address 1, Address 2, Town, County Greater London, Postcode), right to work "Yes I
   have a valid work permit", which reveals Work Permit Type (the current permit, question/right-to-work-type) and
   restrictions (No); unspent convictions No; clean full UK driving licence No; commute Yes; a personal statement up to
   500 words (question/personal-statement-hands-on; after `fill`, click into the box, Ctrl+End, type a space and
   Backspace so the counter counts); the CV select; the declaration (person rules 19). Later applications prefill all of
   it except the CV.
3. **Equality, Diversity and Inclusion**: eight selects and a caring-responsibilities tick list. The agent's answers
   (person rules 5 and 9); "same as sex registered at birth" and caring responsibilities get "Prefer not to say".
4. **Qualifications**: a tick list of cleaning certificates; the model holds none, so `N/A`.
5. **Submit your Application**: record the fill, then `Submit`. Success: `application-complete.aspx?VacancyID=<id>`,
   "Thank you". VA111 and VA104 went through this way.

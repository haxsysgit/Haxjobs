---
name: site-workday-apply
description: Fill a Workday job application (any employer on *.myworkdayjobs.com) in the owner's signed-in Chrome, page by page, up to the Review page. Use when a role's apply URL is on myworkdayjobs.com and the owner has asked for the form to be filled. Signs in with "Sign in with Google" as owner@example.test where offered (person rules 18); a password-only account is the owner's.
metadata:
  site: "*.myworkdayjobs.com"
  platform: workday
  kind: ats
  process: apply
  bot_sensitivity: low
  version: 5
  proven:
    - date: 2026-11-22
      app_id: 2026-11-22-clarion-software-engineer
      outcome: submitted by Claude through the HaxJobs browser after Sign in with Google made the account; six pages, 26 fields, three written answers; one VPS error lost page 4 (retyped after a Google sign-in); the owner ticked the terms box, then made it the agent's (person rules 19); Candidate Home shows R0020859 In Process
    - date: 2026-11-16
      app_id: 2026-11-16-lloyds-data-science-ai-graduate-manchester
      outcome: submitted by Claude on the owner's instruction through Claude in Chrome (the HaxJobs browser was held by the Stop bug); six pages, 61 fields, the owner answered the declarations and some monitoring questions; status Unsuccessful within a minute (the right-to-work knock-out fit predicted)
    - date: 2026-11-14
      app_id: 2026-11-14-williams-lea-office-services-operator
      outcome: rehearsal by Hax (DSH, HaxJobs profile, deepseek-flash) through the HaxJobs extension; Use My Last Application, 6 pages, 25 fields, CV kept, stopped at Voluntary Disclosures (required terms box is the owner's); 52 browser calls, 6.8 s of browser time, 0 failed; not submitted
    - date: 2026-11-06
      run: RELX / LexisNexis Risk Solutions Tech Accelerate graduate programme (RiskSolutions site, R119818) submitted by Claude; five steps
    - date: 2026-11-05
      app_id: 2026-11-04-williams-lea-ai-workflow-engineer
      outcome: submitted (Claude pressed Submit on the owner's instruction); status In Process
---

# Workday: apply

Workday is a careers system many large employers use (kind `ats`). One account per employer tenant:
the owner signs in or creates it, never the agent. The posting itself reads without sign-in from the
public JSON (see References), so fit and draft do not need the browser.

## When to use

- The apply URL is `https://<tenant>.wd<N>.myworkdayjobs.com/<site>/job/<location>/<slug>`.
- The role has a pack (`SEND.md`, `send/Sam_Okafor_CV.pdf`) and the owner asked for the form.

## Speed

`bot_sensitivity: low`. Work page by page: batch that page's text fields in one `fill_form` call, verify, then
move on. The account sign-in stays the owner's.

## Before the browser

1. `brief`, then read the role's `SEND.md` and `answers.md`.
2. Sign in with "Sign in with Google" (it makes the candidate account, person rules 18) and record the account
   in `campaign/sites/accounts.json`. A tenant that offers only email and password is the owner's to sign in to.

## Procedure

Before Submit: if `hj next` says "trace again" for this role, run `node hj/bin/hj.mjs source posting <app_id> --traced-to "<the employer's posting>" --write`; a gone or changed role goes back to fit.

Claude in Chrome: `tabs_context_mcp`, then a new tab. Work by `find` refs and `data-automation-id`;
screen positions only to confirm.

1. **Job page.** Navigate to the job URL. Signed in shows the owner's email top right. Click **Apply**.
2. **Start Your Application** dialog: **Autofill with Resume**, **Apply Manually**, **Use My Last
   Application**. Pick **Apply Manually**: autofill parses the CV into wrong guesses that then need
   undoing. URL becomes `.../apply/applyManually`.
3. **Read the steps** from the progress bar (`progressBar`, `progressBarActiveStep`). Williams Lea had
   six: My Information, My Experience, Application Questions 1 of 2, Application Questions 2 of 2,
   Voluntary Disclosures, Review. Other tenants differ; read them, do not assume.
4. **My Information.**
   - How Did You Hear About Us: a button that opens a listbox. The list is the employer's own and may
     have no "careers site" or "LinkedIn" option (Williams Lea had none). It is the honest channel
     where the owner found the role (bank question/how-did-you-hear); if unknown, leave it for the owner.
   - Previously employed here: radios `candidateIsPreviousWorker` (Yes, No). No, unless the model
     says otherwise (owner confirms).
   - Country is preset to United Kingdom. Legal name: `legalName--firstName`, `legalName--lastName`.
   - Prefix (question/prefix, person/identity.prefix), address line 1 and 2, city, postcode (question/address-line-1, question/address-line-2, question/postcode, question/address-city, question/county, person/contact.postal_address), phone code United Kingdom
     and the number without spaces (question/phone, person/contact.phone): **agent_fills** since 2026-11-05/06 (person rules 5). Never in
     public text. Email is fixed by the account. Given name "Sam", family "Okafor" (the owner's choice on
     RELX; person/identity.middle_name notes the middle name).
   - How Did You Hear: a two-level list (RELX: Career Fair, Direct Sourcing, Job Board > named boards
     with "Job Board - *OTHER*", Our Web Site, Social Network, University Recruiting...). The owner chose
     "Corporate Recruiter/HR" on RELX; ask once per employer if the channel is unclear.
   - **Save and Continue** (`pageFooterNextButton`) validates the page: it will not move on with a
     required field empty.
5. **My Experience.** Resume/CV upload (5 MB), Websites, Social Network URLs; some tenants (RELX) add
   Work Experience, Education, Languages and Skills, all optional. Education: Middlesex University London,
   "Bachelor's Degree or Equivalent Degree", To 2026, From blank (not in the model), grade blank; Field of
   Study: the owner picked "Computer Science" (no Information Technology option on RELX).
   - CV: the owner uploads `send/Sam_Okafor_CV.pdf` unless they ask the agent to.
   - Websites: **Add**, then the new `URL` box: `https://github.com/haxsysgit` (person/contact.links).
   - LinkedIn: `https://www.linkedin.com/in/sam-okafor` (person/contact.links). Facebook: leave empty.
   - No work-history or education sections at Williams Lea (some tenants have them).
6. **Application Questions** (one or more pages). Look each up with `hj answer`, passing the options.
   Watch for a years-of-experience minimum: if it asks for 3 or more, stop and tell the owner
   (bank question/years-of-experience; fit.md).
7. **Voluntary Disclosures.** Gender (question/gender, person/equality.gender) and ethnic origin (question/ethnic-origin, person/equality.ethnic_origin) are
   **agent_fills** since 2026-11-06 (owner). Ethnic origin is "Prefer not to say" where offered, otherwise the
   option closest to person/equality.ethnic_origin; never a Mixed option (person rules 9; the RELX fill used a Mixed option before the
   bank was corrected on 2026-11-14). Disability (None), religion, sexual orientation, gender identity (prefer not
   to say), age (prefer not to say), household occupation, adjustments, neurodiversity and Disability Confident
   Scheme questions are **agent_fills** since 2026-11-16 (person rules 5; look each up with `hj answer`). Other
   monitoring questions (question/caring-responsibilities, question/school-type, question/free-school-meals, question/first-generation-university, question/parents-qualification) and binding terms (question/scheme-eligibility, question/fraud-prevention-consent) stay the owner's. The "I have read and consent to the terms and conditions" box and its truth declaration (question/terms-and-conditions, question/final-declaration) are **agent_fills** since 2026-11-22 (person rules 19): tick it once every answer on the page reads back right. RELX made Gender required.
8. **Review.** Read the whole page with `get_page_text` and check every answer against `SEND.md`.
   Submit on the owner's instruction for that role (person rules 6).

**Record the fill.** As soon as the review page appears, record what went in with
`node hj/bin/hj.mjs fill record <app_id> --url "<apply url>" --title "<page title>" --site <site>
--skill site-workday-apply --skill-version <v> --field "<label>=<value>" ...` (or MCP `fill_record`), one
`--field` per field filled. That record is what `hj refill` brings back after a restart, so a
restart costs one step instead of retyping the form; a value missing from it stays blank and is
named rather than guessed. Never record a field you did not fill.
Say how each field was answered (owner, 2026-11-05: the bank must show whether an answer was typed or picked
from the form's options): pass the fields as objects (MCP `fill_record` `fields`, or `--fields-file` with a JSON
list) with `kind` (text, choice, yes_no, checkbox, number, file ...), every `options` the form offered for a
choice, `bank` (the entry `answer` named) and `by` (agent, or owner when the owner gave the answer); `given_as`
(typed, picked, ticked, uploaded, left_blank) is worked out when left out. After the fill, or after "sent",
run `hj bank seen <app_id>` (MCP `bank_seen`) to write them into the bank and add any question it names as
unknown.


## Field map

| Workday field | Answer | Bank | Whose |
|---|---|---|---|
| How Did You Hear About Us | where the owner found it | question/how-did-you-hear | agent_fills if known |
| Previously employed here | No | question/previously-employed | owner_confirms |
| Legal name | Sam Okafor | person/identity.full_name | agent_fills |
| Prefix | Mr | question/prefix (person/identity.prefix) | agent_fills |
| Address line 1, line 2, postcode | person/contact.postal_address line1, line2, postcode | question/address-line-1, question/address-line-2, question/postcode, question/address-city, question/county (person/contact.postal_address) | agent_fills |
| Phone code, number | United Kingdom, then the number without spaces | question/phone (person/contact.phone) | agent_fills |
| Gender, ethnic origin | person/equality.gender; Prefer not to say, else the option closest to person/equality.ethnic_origin (never Mixed) | question/gender, question/ethnic-origin | agent_fills |
| Restrictions on right to work | Yes (time-limited to Oct 2028) | question/right-to-work-restrictions | agent_fills |
| Commitments to other employers | No | question/commitments-to-other-employers | agent_fills |
| City | London | person/contact.city | agent_fills |
| Resume/CV | the pack's PDF | | owner (upload) |
| Websites / LinkedIn | GitHub / LinkedIn URLs | person/contact.links | agent_fills |
| Basis of right to work (choice of three) | the "not requiring sponsorship" option | question/right-to-work-basis | agent_fills |
| Disability, religion, orientation, gender identity, age, household occupation, adjustments | from the model and preference/equality-answers | question/disability, question/religion, question/sexual-orientation, question/gender-identity, question/age, question/household-occupation-at-14, question/reasonable-adjustments, question/neurodiversity, question/disability-confident-scheme | agent_fills |
| Other equality monitoring | | question/caring-responsibilities, question/school-type, question/free-school-meals, question/first-generation-university, question/parents-qualification | owner_only |
| Terms and conditions box, with its truth declaration | Tick | question/terms-and-conditions, question/final-declaration | agent_fills (person rules 19) |
| Scheme eligibility, fraud-prevention consent | | question/scheme-eligibility, question/fraud-prevention-consent | owner_only |

## Pitfalls

- **The sign-in does not last.** A tenant signed in earlier in the day showed Create Account / Sign In after
  Apply (Williams Lea, 2026-11-14). Stop there and ask the owner to sign in on that tab; the next run carries on.
- **"Use My Last Application"** restores the last answers and the CV at that tenant; keep what still matches the
  model and fix the rest. Each page's Save and Continue saves a draft to the owner's account: that is not a send.
- **Monitoring questions can all be required** (Williams Lea: race, gender, disability, religion, orientation,
  age). Race and gender follow person rules 5 and 9; the other four are the owner's (bank question/age, question/sexual-orientation, question/religion, question/disability, question/caring-responsibilities, question/school-type, question/free-school-meals, question/first-generation-university, question/parents-qualification). In a rehearsal
  Hax picked "Prefer not to say" for them to reach the next page; in a real application ask the owner first.
- **The terms box on Voluntary Disclosures is required** and blocks Review. Tick it (person rules 19, 2026-11-22) after the page reads back right; before 2026-11-22 it was the owner's.
- **"Something went wrong" (VPS error code) on Save and Continue** (Clarion, 2026-11-22) loses that page's answers, and a reload signs the candidate out. Sign in again (Google), Save and Continue through the kept pages reading each back, and retype the lost page.
- **Multi-select lists** (sexual orientation, gender identity, disability at Clarion) tick only through the checkbox inside the option: clicking the option row or pressing Enter does nothing. Take the option's snapshot (`root_uid`, verbose) and click its `checkbox`; read the pill back. The list shows only the options in view to `find`; scroll or search by the option's words.
- **The page title stays "Create Account - Logo"** on every step at some tenants; record the URL, not the title.

- **Dropdowns are buttons**, not `<select>`. Click the button, then read options with
  `document.querySelectorAll('[role="option"]')`; the open listbox also lists the phone country
  code options. `form_input` does not set them; click the option.
- **Text inputs are React-controlled.** Click, then type; setting `.value` from a script is lost on save.
- **Radios** show their state only in `checked`; read back with a script after clicking.
- **Basis of right to work** (Williams Lea, 2026-11-05) offered: "permanent basis", "I have or will
  obtain a work visa not requiring sponsorship by <employer>", "I will require sponsorship by
  <employer>". Pick the second (bank question/right-to-work-basis, owner decision 2026-11-05): it is the current basis, as in
  question/sponsorship-now. The third reads as needing sponsorship today and can filter the application out.
- **Back** from Review keeps every answer; each page needs Save and Continue again.
- **A dropdown list can move under the click.** On RELX the Degree click landed on "Associate's Degree"
  instead of "Bachelor's". After every dropdown pick, read the button text back (or zoom) before moving on.
- **Pick by the question's words, never by its place** (Lloyds, 2026-11-16: answering No to the right-to-work
  question inserted "Will you require sponsorship from Lloyds Banking Group" below it, a scripted run picking by index
  then put "No" on the disciplinary question and "Yes" on the vetting consent, both the owner's). Before each pick,
  check the field's label holds the words expected; after the page, read every label with its answer.
- **A pick cannot be undone.** "Select One" is disabled once a Workday answer is chosen: a wrong pick can only be
  changed, never cleared. Tell the owner which field it is before Save and Continue.
- **Answers open new questions.** RELX: "Yes" to "eligible to work" inserted a second sponsorship question
  above the others, shifting every field below. Re-read the page after each answer.
- **Phone code** is a searchable list: open it, type "United Kingdom", Enter; the pill reads
  "United Kingdom (+44)". Type the number without the leading 0.
- RELX answers: eligible Yes; sponsorship now or future Yes (asked twice); restrictions Yes; commitments No.

## Safety

- Normal pace is fine (public careers system, signed in, bot sensitivity low). One tab.
- Never press Submit without the owner's yes for that role. Equality answers and the terms box follow the bank (person rules 5, 9 and 19); scheme eligibility and fraud or credit consents stay the owner's.

## Verification

- Before Review: a script read of the page's inputs and the progress bar step.
- At Review: `get_page_text`, compared line by line with `SEND.md`.
- After Submit: the page moves to Candidate Home (`.../jobTasks/completed/application`) with an
  "Application Submitted" dialog, and My Applications lists the role as In Process with the
  requisition id. Its date is in US time (Williams Lea showed November 4 for a UK 5 November submit).
  Record the submission, then add a `proven` entry here.

## References

- Posting without sign-in: `https://<tenant>.wd<N>.myworkdayjobs.com/wday/cxs/<tenant>/<site>/job/<location>/<slug>`
  returns JSON (`jobPostingInfo.jobDescription`, `location`, `postedOn`, `startDate`, `jobReqId`).

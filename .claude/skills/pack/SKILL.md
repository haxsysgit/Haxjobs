---
name: pack
description: Assemble a send-ready application pack for one role (tailored CV as .docx and .pdf, answers, any cover note, and a checklist for the owner to submit by hand), lint it, and log it as staged. Use when drafts for a role are done, or when the owner says "pack it" or "get X ready to send". Never submits anything.
argument-hint: <app_id>
---

# pack

Input: $ARGUMENTS (if your harness does not fill this in, the input is the `app_id` the
owner named). Needs `posting.md`, `fit.md` and the drafts in
`campaign/applications/<app_id>/`; if drafts are missing, run draft. The rules in
`AGENTS.md` apply, including the stop rule.

1. **Base CV.** Use `campaign/cv/<track_id>.md`. If it does not exist, build it from the
   model first, then tell the owner it is new and needs their review before its first use.
   Layout:
   - Name, then "London, England", the canonical email, and the LinkedIn URL (DECISIONS §2
     and §4). No phone number, no address, no visa wording.
   - Headline from targeting §3, never "Junior" or "Graduate".
   - Two or three summary lines from `positioning.core`.
   - Experience: Vigilis, then Aptech, worded as in
     `campaign/surfaces/linkedin/packs/2026-10-22-xelix.md`.
   - Projects as DECISIONS §1 allows them (Haxaml / FRAME, HaxJobs; never Pharmax).
   - Skills ordered by evidence; education.
   - A `<!-- claims: ... -->` tag on every bullet. Lint it.
2. **Tailor.** Copy the base CV to `<app_id>/cv.md` and reorder bullets and skills toward
   the posting. Only reorder or trim within sections; keep the section order of the base;
   never add a claim that is not in the base.
3. **Lint the pack:** `node campaign/bin/lint.mjs campaign/applications/<app_id>/*.md`; the
   outgoing files (cv, answers, cover, outreach) must be `ok`.
4. **Make send copies** in `<app_id>/send/`, with the claim tags stripped:

   ```bash
   cd campaign/applications/$APP && mkdir -p send
   for f in cv cover answers outreach; do [ -f $f.md ] && awk '/^## Questions for owner/{exit} 1' $f.md | sed -E 's/ ?<!--[^>]*-->//g' | cat -s > send/$f.md; done
   FROM=markdown+hard_line_breaks+lists_without_preceding_blankline   # CV lines have no blank lines between them
   pandoc -f $FROM send/cv.md -o "send/Sam_Okafor_CV.docx"
   [ -f send/cover.md ] && pandoc -f $FROM send/cover.md -o "send/Sam_Okafor_Cover_Letter.docx"
   pandoc -f $FROM send/cv.md -s -H ../../cv/cv-style.html --metadata pagetitle="Sam Okafor CV" -o send/cv.html
   "$CHROME" --headless --no-pdf-header-footer --print-to-pdf="send/Sam_Okafor_CV.pdf" send/cv.html
   ```

   `$CHROME` is `google-chrome` on Linux and
   `C:\Program Files\Google\Chrome\Application\chrome.exe` on Windows. Aim for one page
   and read the PDF before handing it over. If Chrome cannot print (some sandboxes block
   it), stop: hand the owner `send/cv.html` and the .docx, and report the blocker. Do not
   look for other PDF tools or install anything.

5. **Write `<app_id>/SEND.md`**, the owner's checklist: where to apply (URL), the
   treatment, which file to upload, what to paste into which field, the deadline
   (`first_seen_at` + 72 hours), and the line to say afterwards: `sent <app_id> via
   <treatment>`. Fill the form-field answers (right to work, start date, education,
   commute, declarations, salary) from `Sam_Answer_Bank.json`, and mark each field with
   its autonomy level so the owner sees which ones are theirs (`owner_confirms`,
   `owner_only`). The autonomy level comes from the bank, not from your own caution.
6. **Log `application/staged`** (targeting §7) with `company`, `role`, `url`, `track`,
   `cv_variant`, and `claim_states_used` (the distinct statuses of every cited claim),
   using the ledger pattern in `AGENTS.md` with `by: "agent"` and your `model`.
7. **After "sent <app_id>"**, add the app_id to `seen_in` on every bank entry the form
   used, and add any question the bank did not have.

Reply with the path to `SEND.md` and the deadline, then stop. Filling the form is a
separate step, done only when the owner asks; submitting is always the owner's.

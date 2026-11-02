---
name: draft
description: Draft the text for one scored role (cover note, screening answers, or an outreach message) using only usable claims from the applicant model, each sentence tagged with its claim ids. Use after /fit returns APPLY or MAYBE, or when the owner asks for a cover letter, an application answer, or a message for a specific role.
argument-hint: <app_id> [cover|answers|outreach]
---

# /draft

Input: $ARGUMENTS. With no piece named, draft `cover`, plus `outreach` if the
treatment is T2.

The claim rules in `CLAUDE.md` apply to every sentence. Read
`campaign/applications/<app_id>/posting.md` and `fit.md` first; if either is
missing, run /fit.

1. **Pick evidence.** Choose a small subset (`positioning.selection_policy`),
   in targeting §5's lead order, matched to the posting's top requirements from
   `fit.md`. Broader model depth does not mean a longer letter.
2. **Write** into `campaign/applications/<app_id>/`:
   - `cover.md`: at most 250 words. The first sentence mirrors the posting's
     title (targeting §3), then states the capability. Vigilis is the lead
     evidence. One line on why this company, drawn only from the posting.
     Never invent company facts.
   - `answers.md`: one section per screening question, with the question text
     as its heading. Keep within any stated limit. The owner can paste
     questions in. First look the question up in `Sam_Answer_Bank.json`
     (match by meaning against `question_variants`): reuse its
     `answer_sentences` and claim ids, tailoring only the first and last
     sentence to the employer. Questions marked `owner_only` go under
     `## Questions for owner`.
   - `outreach.md` (T2): at most 90 words to an engineer or hiring manager,
     naming one specific project. Ask for a short conversation, not a job. No
     attachments.
3. **Tag** every claim-bearing sentence with `<!-- claims: id id -->`. Voice
   samples (DECISIONS §6) may be used verbatim, tagged `<!-- voice -->`.
4. **Do not guess.** Anything the posting asks that the model cannot answer
   goes under `## Questions for owner` at the end of the file. A reframing that
   would help but is not in the model goes there too, as a proposed `derived`
   claim (text, basis ids, rationale). Use it only once the owner approves it
   and it is added to the model.
5. **Lint:** `node campaign/bin/lint.mjs campaign/applications/<app_id>/*.md`.
   Fix and re-run until it exits 0. Warnings about `usage` notes need a look,
   not a pass.
6. **Grow the bank.** For each new question, add an entry to
   `Sam_Answer_Bank.json` (variants, sentences with claim ids, autonomy
   `agent_drafts`) once the owner has seen the draft. Bump the bank's
   `revision` and add a `change_log` line.

Show the owner the draft text without the comments, and list their open
questions. Next step: `/pack <app_id>`.

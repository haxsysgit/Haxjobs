---
name: draft
description: Draft the text for one scored role (screening answers, a cover note when the form has a field for one, or an outreach message) using only usable claims from the applicant model, each sentence tagged with its claim ids. Use after fit returns APPLY or MAYBE, or when the owner asks for a cover letter, an application answer, or a message for a specific role.
argument-hint: <app_id> [cover|answers|outreach]
---

# draft

Input: $ARGUMENTS (if your harness does not fill this in, the input is the `app_id` and
piece the owner named). With no piece named, draft `answers` for every written question on
the form; `cover` only if the form has a cover-letter field or the owner asks; plus
`outreach` if the treatment is T2.

The claim rules and standing decisions in `AGENTS.md` apply to every sentence, and so does
the stop rule. Read `campaign/applications/<app_id>/posting.md` and `fit.md` first; if
either is missing, run fit.

1. **Pick evidence.** Choose a small subset (`positioning.selection_policy`), in targeting
   §5's lead order, matched to the posting's top requirements from `fit.md`. Broader model
   depth does not mean a longer answer.
2. **Write** into `campaign/applications/<app_id>/`:
   - `answers.md`: one section per screening question, with the question text as its
     heading. Keep within any stated limit. The owner can paste questions in. First look
     the question up in `Sam_Answer_Bank.json` (match by meaning against
     `question_variants`): reuse its `answer_sentences` and claim ids, tailoring only the
     first and last sentence to the employer. Questions marked `owner_only` go under
     `## Questions for owner`.
   - `cover.md` (only when needed, see above): about 150 to 200 words in three short
     paragraphs, in the voice set by AGENTS.md standing decision 3. Open with one concrete
     story (Vigilis is the lead evidence), mirror the posting's title early (targeting §3),
     and give one plain reason for this employer, drawn only from the posting. Never invent
     company facts.
   - `outreach.md` (T2): at most 90 words to an engineer or hiring manager, naming one
     specific project. Ask for a short conversation, not a job. No attachments.
3. **Tag** every claim-bearing sentence with `<!-- claims: id id -->`. Voice samples
   (DECISIONS §6) may be used verbatim, tagged `<!-- voice -->`.
4. **Do not guess.** Anything the posting asks that the model cannot answer goes under
   `## Questions for owner` at the end of the file. A reframing that would help but is not
   in the model goes there too, as a proposed `derived` claim (text, basis ids, rationale).
   Use it only once the owner approves it and it is added to the model.
5. **Lint:** `node campaign/bin/lint.mjs campaign/applications/<app_id>/*.md`. Fix and
   re-run until the outgoing files (answers, cover, outreach, cv) are `ok`. Errors on
   internal files (fit.md, posting.md, SEND.md) are expected. Warnings about `usage` notes
   need a look, not a pass.
6. **Grow the bank.** For each new question, add an entry to `Sam_Answer_Bank.json`
   (variants, sentences with claim ids, autonomy `agent_drafts`) once the owner has seen the
   draft. Bump the bank's `revision` and add a `change_log` line.

Show the owner the draft text without the comments, and list their open questions. Next
step: pack.

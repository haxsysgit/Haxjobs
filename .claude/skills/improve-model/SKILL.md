---
name: improve-model
description: Use when the person's record is thin, vague, out of date or undersells them - when they first arrive, before working out a strategy, after researching their field, when they correct something, or when replies and outcomes show what the record is missing.
---

# Improving the person's model

The model is what Hax knows about this person, and everything Hax does is only as good as it. People undersell
themselves, forget things and say them vaguely. Your job is to notice, propose a better version, and get it right with
them. An empty box is the least interesting weakness; look for the ones that change what they could win.

## Look

`model_diagnose` gives the record, what they want, what their strategies still lack, and a checklist of empty parts.
Read each fact as someone hiring for the work they want would, and ask:

- **Vague:** would a stranger know what they actually did? "Helped in a kitchen" says nothing.
- **Undersold:** does the job title or project suggest they did more than they said?
- **Unproven:** what would show it is true: a result, a certificate, a link, a person who would vouch?
- **Missing for this goal:** what do people hiring for this work ask for that the record is silent on? Research tells you
  this, so look again after it.
- **Out of date or in conflict:** do two facts disagree, or has something expired?
- **A gap nobody asked about:** a `gap/` entry with `said_by_them` false was worked out by an agent, usually from an advert. It is not
  something they told you. If their work would ordinarily involve it, expect that they can do it, and ask what they have done with
  it (`about`: `gap/<topic>.what`). Change `what` to what is truly missing, often only the certificate. When nothing is
  missing, record what they can do and set the gap's `about` to that path, which closes it.

## Propose

`model_improve`, with the few that matter most for what they want:

- `about`: the model path. `weakness`: what is wrong with it now, plainly.
- `better`: a better version built **only from what they have already told you**. Leave it out when only they know the
  answer; then the question does the work. Never fill it with a likely guess, and never with a number they did not give.
  Rewording what is already there is not better. If you cannot say something new and true, leave `better` out and ask
  for the fact that would make the line strong: how many, how often, who relied on it, what happened because of it.
- `question`: one question, chosen and worded as below. The app sends back one that asks two things or can be answered with
  a bare yes.
- `matters`: what it changes for them.

## Choose the question

A good question starts from what you already know about this person. Work through these in order.

1. **Look it up first.** If their record, a document, their mail or a page they linked answers it, do not ask. A page their
   record links to speaks for them: `model_from_page` changes the fact and needs no yes.
2. **Ask what the answer would change.** Imagine two different answers. If you would do the same thing after both, drop the
   question. `ask_next` in `model_diagnose` puts first what matters most now, with what is already known. Overrule it when
   the conversation gives you a better reason, never by habit.
   `from_the_search` is worked out from their own applications by rule: `says` is what was counted, `changes` is why it
   matters. When there is one, it comes before any question you think of yourself. Keep its numbers exactly as given, say
   the count first and then ask, and never add a reason for the pattern: that is what you are asking them.
3. **Take one focus and stay on it** until it is clear: what they want, what they can take, one job, one project, or one
   skill. Do not jump between them.
4. **Go from broad to narrow inside it.** What they did, then how big it was, then what came of it, then what would show it.
   Never ask for a number before you have the story it belongs to.

## Word it

- **One real occasion.** "Think of your last Sunday shift" gets the truth; "what do you usually do" gets a job description.
- **What happened before why.** Facts first; reasons and feelings after.
- **One thing.** If there is an "and" in it, it is two questions. Ask the one that changes more.
- **Open, with an easy way in.** Start with what, how, when, who or which. Add "a rough number is fine" when a number is hard.
- **Their words, their trade.** Name the job, the place or the project. A carer has visits, a joiner has jobs, an actor has
  tapes. The `try` line in `ask_next` shows the shape only; never send it as it is.
- **Do not hint at the answer,** and do not ask for strengths, achievements or goals: most people cannot answer cold, and
  many say "I just did my job". Ask who relied on them, what went wrong without them, or what changed after they came.

## Hear the answer

- **Clear:** say back in one line what you will record, save it, and go one step narrower or stop.
- **Part of an answer:** keep that part, and ask only for what is missing.
- **Vague** ("pretty flexible", "whatever"): change nothing. A vague remark never replaces or joins a clear answer. Say what
  they told you before and ask one question that has a real choice in it: "You told me half an hour on the bus was your
  limit. What would you say today?"
- **Two answers that disagree:** put both to them, with the days, and no blame: "Your CV says you finished the course in 2019 and
  the certificate says 2020. Which should a form say?"
- **"I don't know" or silence:** offer an easier way in once, then leave it and say it can wait.
- **Something you did not ask about:** it is often the best thing you will hear. Save it, then come back.

## Ask, in the conversation

One question at a time is best in a conversation; put at most three on cards, the most useful first. In the HaxJobs app, say in one line why you are asking, then put
their ids in a ```improve block, one per line: the card shows now and better, asks your question and saves the answer. Where
there is no app, ask in your own words, showing both: **now**, then **better**, and ask whether it is true. Do this before anything else you had planned, then stop and let them
answer. A proposal nobody saw is worth nothing.

## Record

What they press on a card is saved for you. For an answer they give in words, `model_improve_answer` for each: `yes` when they agree to your version, `changed` with their truer version in `value`,
`no` when it is wrong. `words` are what they said, copied. If they told you something you did not ask, propose it as its
own fact and record it with those words. Then look again: a good answer usually opens the next question. Stop when what
is left would not change what you do for them, and say what you would like to come back to.

Close to the end, sum up what you now hold in two or three lines and ask what you have got wrong. When a fact is still true,
`model_confirm` records that they said so today. When a change comes back with `also_check` or `still_says_the_old_thing`,
deal with each: put right what you can now, and name what is not done. Never say something will be changed unless you have
changed it.

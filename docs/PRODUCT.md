# The HaxJobs product

<!-- impeccable:product-schema 1 -->

HaxJobs is a domain harness for job search and career work. It is not a job board, a tracker, a CV generator or a
mass-application bot. It is the system that connects finding roles, checking them, preparing applications, acting in
the person's browser and mail under their rules, following up and learning.

The person using HaxJobs is called the owner in the code, data and docs. They decide what leaves the house.

## Who it is for

The primary user is one person running a serious, sustained search, often across more than one kind of work at once,
while holding a job and managing documents, forms, email, agencies and people. They are not developers. They want the
work of the search handled with judgement, and they want to stay in charge of anything that leaves the house.

A secondary user is a power user who wants to inspect the detail, or a developer working on HaxJobs itself.

## The shape of the app

**Hax** is the lead agent and the person's representative: it reads the brief, sets the day's work, prepares owner
decisions and reports back. One **track agent** runs for each active line of work. A **track** is a kind of work the
person is going for; its branches are the job families inside it.

Places in the app:

- **For you:** what is happening in the search and what needs the person.
- **Hax:** the conversation with the lead agent.
- **Team:** Hax, the track agents and their lines of work. **Under the desk** sits under Team and shows runs, tool
  actions and the trail.
- **Jobs** and **A job:** the roles and one role's story: why it fits, what was prepared, what happened.
- **Network:** contacts, agencies, events and the ways into a role.
- **You:** the applicant model, settings, permissions and model health.
- **Needs you:** the owner's decision queue, a button beside **Notifications** in the top bar. Notifications is the
  general activity feed.

The applicant model is the centre. It holds the person's work history, claims and evidence, preferences, constraints,
answers and history. The model is built from source files, not edited as generated JSON; every value carries its source,
status and how an agent may use it.

## How a role moves

1. **Watch and find.** HaxJobs watches public sources: employer careers systems, job boards, agencies, notices and
   people. It filters for the person's tracks, places and constraints.
2. **Save, gate and check.** A role is saved before it is scored. Right-to-work, clearance, residence, place, pay,
   hours, seniority and legitimacy are checked first. A hard gate failure is a named skip.
3. **Assess.** The role is scored against the person's evidence and constraints. Every score has its points and reasons.
4. **Case.** For a role or a recruiter lead, Hax builds the hiring case: the employer's need, an evidence map,
   positioning, narrative, honest gaps and questions only the owner can answer.
5. **Draft and pack.** Hax drafts answers, cover notes and messages from the person's evidence and voice, then packs
   the application: posting, send material, CV, answers and declarations.
6. **Apply.** Forms are filled at the site's pace with checked answers and read-back. A host-issued approval boundary and
   a prepared pack sit before any submit.
7. **Follow up.** Mail is read as data. Interviews, tasks, rejections, offers and replies update the job state; Hax
   brings the person only what needs them.
8. **Learn.** New evidence, answers and outcomes feed the model, the answer bank and the playbooks.

## Safety and control

- **Owner-named and host-approved.** The model cannot approve its own submit, declaration or sensitive mail. Approval
  comes from the person's own action in the app and is bound to the action, role, site, pack and expiry.
- **Truth gates.** Claims in outgoing text are checked against the model; the evidence auditor and a blind recruiter
  critic review prepared work before it is called ready.
- **Append-only history.** The timeline records what happened; corrections are new lines, never quiet rewrites.
- **Human mode.** Bot-sensitive sites run one human action at a time, with no scripts, batch or submit keys, and stop on
  a security check.
- **Secrets and data.** Secrets live outside person folders, git and logs. Real campaign data stays out of this public
  repository.

## Current stage

HaxJobs is in active development. This repository carries the working product code and the public tests. The app is
installed from source today, not as a signed desktop app. Clean-slate onboarding and packaging are still being built.
The maintainer's own search and private plans stay outside this repository. The roadmap and current gaps are in
[ROADMAP.md](ROADMAP.md).

## Platform

web

## Positioning

HaxJobs is a host-governed, evidence-backed personal job-search harness, not a job board, tracker, CV generator or mass-application bot. Hax leads one sustained search for one person, works within that person's rules, evidence and permissions, and keeps the person in charge of anything that leaves the house.

## Operating Context

One person runs a sustained search across roles, employers, agencies, mail, application forms and people, often while working and often across more than one kind of work. They work in the HaxJobs app. Hax is the conversation and lead adviser; track agents carry active lines of work; the applicant model and its evidence sit at the centre. Anything binding, such as a submit, a declaration, a sensitive send or a standing extension, waits for the person's own host-approved yes. The public repository carries no live campaign data, mail, secrets or real person's search.

## Evidence on Hand

The repository carries the product code, public tests, product and architecture documents, plans, records of work and lab notes. Public tests and fixtures are synthetic. The maintainer's own search, private plans and live campaign records stay outside this repository. There are no real customer testimonials, live campaign records or private data here to reuse.

## Product Principles

- The person decides what leaves the house; binding actions need the person's own host-enforced yes.
- Evidence over invention: claims come from the applicant model and dated sources, and missing facts stay unknown.
- One person, one sustained search: Hax leads, track agents carry their own work, and the app keeps one coherent record.
- Judge every change by whether it helps this person get employed; plain evidence and honest gaps beat volume.
- Keep the person in clear sight of what is happening, what was prepared and what changed, with a safe way back.


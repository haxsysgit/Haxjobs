# Roadmap and current status

HaxJobs is being built in public from a private working product. This page is the public summary of where the work
stands. Detailed engineering plans stay in the private planning workspace; the public repository shows the code and the
story.

## Now: a public product repository and a safe base

1. **Public product repository (Plan 044, in progress).** `haxsysgit/Haxjobs` is now the canonical public product home:
   the current product tree, public story, synthetic fixtures, a public test baseline, boundary scan and CI are live, and
   `main` is protected with PRs. Relocatable DSH bundle rows and a source-linked developer install (`scripts/install-profile.mjs`
   and `scripts/doctor.mjs`) are the current packaging step.
2. **Trust boundary and domain integrity (Plan 041).** Make owner-only actions host-enforced, make submit ordering and
   preflight safe, isolate mail and secrets, harden the browser helper and human mode, unify the permissions schema and
   strengthen the timeline and evidence chain. The first safety slice is in; the host approval boundary and the rest of
   the plan are next. Live submissions stay frozen until the approval boundary is proven.
3. **Open a safe public base.** Keep the product story, code and roadmap in this repository; keep real campaign data
   private; add synthetic fixtures so contributors and CI never need a real person's search.

## Next

4. **Hax stays on the search (Plan 042).** One job state and a reliable team loop, a durable Hax-led job search, a
   truthful Needs you queue, Hax-controlled watch, a scheduled proactive run and a plain-language report.
5. **Clean-slate onboarding and a growing model (Plan 043).** A new person can start in the app, answer Hax's questions
   with their documents, and see their model grow through small cards in the places where they work.
6. **Packaging and distribution (Plan 044, later slices).** Third-party notices are in [../THIRD-PARTY.md](../THIRD-PARTY.md);
   a supported DSH version matrix, a packaged installer and a pilot follow. The public test baseline now also covers the app bundle rows, headless overlay wiring, browser registration and wiring, the DSH upgrade-loop pure parts, a synthetic demo person (`lab/fixtures/demo`) and core manifest/review/instruction/site-find tests with synthetic fixtures. A branded desktop shell versus a thin launcher is an owner decision; hosted
   multi-user comes later.

## What is deliberately not being built yet

- Hosted, multi-user SaaS. HaxJobs is local-first; accounts, multi-tenant isolation, hosting and compliance need their
  own design.
- Mass applications or unattended sends. The product prepares; the person names and approves what leaves.
- A marketing site and public launch announcement. The public repository is the first public home; the site follows.
- Real campaign data in public. Never.

## How to follow

Watch this repository, its pull requests and releases. The public story starts in [README.md](../README.md) and
[VISION.md](VISION.md). Contributions follow [CONTRIBUTING.md](../CONTRIBUTING.md).

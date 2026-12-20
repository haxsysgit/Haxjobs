# Roadmap and current status

HaxJobs is an open-source product developed from a private working product. This page summarises where the work
stands. Detailed engineering plans stay in the private planning workspace; this repository holds the code and the story.

## Now: a product repository and a safe base

1. **Product repository (Plan 044, in progress).** `haxsysgit/Haxjobs` is the canonical repository: the current product
   tree, product story, synthetic fixtures, public test baseline, boundary scan and CI are live, and `main` is
   protected with PRs. Relocatable DSH bundle rows, third-party notices and a source-linked developer install
   (`scripts/install-profile.mjs` and `scripts/doctor.mjs`) are in place; packaging follows the approval boundary and
   onboarding.
2. **Trust boundary and domain integrity (Plan 041).** Make owner-only actions host-enforced, make submit ordering and
   preflight safe, isolate mail and secrets, harden the browser helper and human mode, unify the permissions schema and
   strengthen the timeline and evidence chain. The first safety slice is in; the host approval boundary and the rest of
   the plan are next. Live submissions stay frozen until the approval boundary is proven.
3. **A safe open-source base.** Keep the product story, code and roadmap in this repository; keep real campaign data
   out; add synthetic fixtures so contributors and CI never need a real person's search.

## Next

4. **Hax stays on the search (Plan 042).** One job state and a reliable team loop, a durable Hax-led job search, a
   truthful Needs you queue, Hax-controlled watch, a scheduled proactive run and a plain-language report.
5. **Clean-slate onboarding and a growing model (Plan 043).** A new person can start in the app, answer Hax's questions
   with their documents, and see their model grow through small cards in the places where they work.
6. **Packaging and distribution (Plan 044, later slices; owner direction, 20 December 2026).** A standalone HaxJobs
   desktop app with its own shell and installers, independent of the DSH Next desktop app, plus public npm packages
   under `@haxjobs/*` published from GitHub Actions. Packaging starts after Plan 041 S1 and clean-slate onboarding
   (Plan 043); when it starts, npm and the developer install come first, across Linux, macOS and Windows. Notices,
   relocatable bundles and the source-linked developer install are already in place, and the test baseline also covers
   the app bundle rows, headless overlay wiring, browser registration and wiring, the DSH upgrade-loop pure parts, a
   synthetic demo person (`lab/fixtures/demo`) and core manifest/review/instruction/site-find tests with synthetic
   fixtures. Hosted multi-user comes later.

## What is deliberately not being built yet

- Hosted, multi-user SaaS. HaxJobs is local-first; accounts, multi-tenant isolation, hosting and compliance need their
  own design.
- Mass applications or unattended sends. The product prepares; the person names and approves what leaves.
- A marketing site or launch campaign. The repository is where the product lives; a site can come later.
- Real campaign data in this repository. Never.

## How to follow

Watch this repository, its pull requests and releases. The story starts in [README.md](../README.md) and
[VISION.md](VISION.md). Contributions follow [CONTRIBUTING.md](../CONTRIBUTING.md).

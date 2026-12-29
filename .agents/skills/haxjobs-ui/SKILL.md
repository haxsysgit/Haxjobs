---
name: haxjobs-ui
description: Use before changing any HaxJobs page, panel, card, button, empty state or conversation surface. Applies the Anthropic frontend-design skill and the UI UX Pro Max priorities to HaxJobs' own product and architecture, not to a generic dashboard.
---

# HaxJobs UI

Read the upstream `frontend-design` skill, the project `taste-skill`, `taste-copywriting` and `web-design-guidelines` skills, `docs/DESIGN.md` and the product docs before touching UI. Use the GSAP skills for new interaction motion and useEffect cleanup; useGSAP/context and prefers-reduced-motion are the default. Existing Framer Motion code stays in the legacy drag and prototype surfaces until it is migrated; do not add new Framer Motion code. HaxJobs is a career workspace for one person. The conversation is the main surface; the places are quiet rooms around it. The subject is a person's working life, not a SaaS dashboard.

## Start with the whole product

- Read `docs/PRODUCT.md`, `docs/current-state.md`, `plans/discussion/haxjobs-v3/` (historical, not current behaviour), and the flow of the page you are changing. The five questions are: what is the person trying to get done, what can they do here, what happens next, how do they undo or change it, and how does this page connect to Hax and the other places?
- The places are For you, Hax, Workshop, Team, Jobs, Network, You, A job and Under the desk. Hax leads; the places are not equal-weight dashboard tiles.
- A change that only styles a surface without fixing the action, state, data read or empty state is not done. Do not add a cosmetic card without a real action or a real fact.

## Direction

- The visual world is editorial and concrete: warm paper, ink, one clear action colour; Archivo display and Public Sans body; quiet rules, short sentences, real counts only. It should read like a person's working desk, not a generic assistant app.
- Open with the most characteristic real content. Do not use hero-metric templates, uppercase eyebrows, numbered steps that are not a sequence, gradient text, glass panels, or repeated fade-up cards.
- One page has one main job. One section has one main action. Empty states are one short line and one next action. Errors say what failed and how to recover.
- Cut static explanation. A card headline, a short line and a control is the default; move the longer rationale to Hax, docs or tooltips. Do not restate the page title, describe how the interface works, or repeat a rule in a footer. Every sentence in the UI must change what the person does or knows.
- Use the tokens in `v3/themes.js` and `v3.css` inside `.hj3`; inside DSH conversation chrome use the DSH conversation tokens. Never put `.hj3` on a small card: it is the page root and sets overflow and background.
- Hide native file inputs. Give every control a visible label and a working focus style. Keyboard, touch and screen-reader states are part of the design. Minimum touch target is 44px on touch surfaces.

## Apply it to HaxJobs

- For you: show the next real thing, a live summary of Hax's work and a small set of real actions. Do not show fake counts, a wall of cards, or a fallback error before Setup.
- Hax: the start card is only for the first message; hide it when an elicitation record exists. The learning panel opens from For you or the person's place, not as a permanent top-bar button. The panel is a full-height side sheet, not a floating card.
- Workshop, Jobs, Team and Network: each has a clear heading, a real empty state with one action, and a compact list once there is work. Never draw a generic dashboard shell around no data.
- You: the record is not a document dump. Lead with the few facts that drive the current work; changing, confirming and undoing a fact must be visible where the fact is shown. Changes must have undo where the source allows it and disappear or collapse sensibly, not present as permanent cosmetic cards.
- Setup: full-screen, no broken background, a real form with visible labels, readable contrast, clear progress and recovery. A fresh app must show a fresh Setup, never another person's workspace.

## Verify

- Use `impeccable` for rendering and screenshot checks, and read `reference/craft-floor.md` before editing. Use the running app at 1440 and 1280 wide, light and dark, with no failed-plugin banner and no console error.
- Check the rendered result at desktop and 390px mobile. Check focus, keyboard, hover, disabled, loading, error and empty states. Look at the screenshot, not only the tests.
- Use the clean-person flow and the fresh Setup flow. Never use the live search as a fixture.

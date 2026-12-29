---
name: haxjobs-ui
description: Use before changing any HaxJobs page, panel, card, button, empty state or conversation surface. It sets the HaxJobs layout, typography, theme token, surface and verification rules so UI work is designed and checked in the running app, not patched as raw HTML.
---

# HaxJobs UI

HaxJobs is a career workspace for one person. The conversation is the main surface; the places are quiet rooms around it. The interface should feel editorial and concrete, not like a generic dashboard.

## Rules

- Use the HaxJobs theme tokens (`--paper`, `--card`, `--ink`, `--rule`, `--font-display`, `--font-ui`) inside a `.hj3` page root. Inside DSH's conversation chrome use the DSH conversation tokens (`--dsw-alias-label-*`, `--dsw-alias-bg-layer-*`). Never put `.hj3` on a small card: the `.hj3` root is a page root and clips content.
- Every page has a clear title, one lead line, and one main action. Do not stack cards with equal visual weight.
- No kicker or eyebrow above a heading. No native controls visible unless they are the action. Hide file inputs and use a labelled button.
- A card earns its place: it carries one action or one fact. No decorative cards, no fake counts, no progress meters. Facts that can change need a visible way to change, undo or ask Hax about them.
- Empty states say what the place is for and what happens next. They do not repeat the page title.
- Conversation surfaces: the start card is only for the first message. Never show it when an elicitation record, goal or strategy exists. The learning sheet opens from the person's place or from For you, not as a permanent top-bar button.
- Panels are full-height side sheets or inline sections, not floating generic cards. They use the same type scale and rules as the page.
- Motion is one calm entrance, never a repeated fade on every element. Reduced motion is respected.
- Verify the rendered result with Playwright at 1242x552 and 390x844, in the running app. Check console errors, overflow, focus, and the clean-person path. Code tests are not a substitute for looking at the screenshot.

## Current world

Reference tokens and components: `harness/dsh/haxjobs/hj-shell/app/v3/v3.css`, the theme files, and the existing places. Read `docs/PRODUCT.md` for the product's voice and rules. The design should be quiet, warm and direct: Archivo for display, Public Sans for reading, monospace for measurement only.

# Playwright MCP for lab runs

Local and pinned: `@playwright/mcp` 0.0.87, which carries Playwright 1.66.0-alpha-2026-12-10.
Nothing is installed globally. Only `playwright-mcp.sh`, this README, `package.json` and
`package-lock.json` are tracked; the browser download (`browsers/`), `node_modules/`, the
persistent profile (`profile/`) and screenshots (`output/`, `export*/`, `*.png`) stay on this
machine and are gitignored.

## What it is for

Public pages, the app's own screens, screenshots, console and network checks on a public site.
The launcher starts headed Chromium at 1280x800 with a 10 s action timeout, a persistent
profile and screenshots under `output/`. It is started by the `playwright` entry in `.mcp.json`
for Claude Code and by the DSH desktop profile's MCP manager.

## What it is not for

Never a signed-in site, and never a site marked `bot_sensitivity: high` (LinkedIn, Indeed,
Glassdoor, Totaljobs and the rest). The HaxJobs browser is the tool for those. No password is
typed with this browser and nothing here replaces the campaign's own browser rules.

## Install or repair

From this folder:

```sh
npm install --no-audit --no-fund
PLAYWRIGHT_BROWSERS_PATH="$PWD/browsers" ./node_modules/.bin/playwright install chromium
```

Try the server without a client:

```sh
printf '%s\n' '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"smoke","version":"0"}}}' '{"jsonrpc":"2.0","method":"notifications/initialized"}' '{"jsonrpc":"2.0","id":2,"method":"tools/list"}' | ./playwright-mcp.sh
```

`--headless` can be passed through for a run without a display. The browser is only launched
on a tool call, so `tools/list` works without a window.

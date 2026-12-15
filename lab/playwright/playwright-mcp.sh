#!/bin/sh
# The Playwright MCP server for lab runs (Plan 029 / clean-up A6). One entry for Claude Code
# (.mcp.json) and the DSH desktop profile: headed Chromium at 1280x800, a 10 s action timeout,
# and the persistent profile and screenshots inside this folder.
# Never a signed-in or bot_sensitivity: high site; the HaxJobs browser is the tool for those.
set -eu

DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)

# Find node without depending on the caller's PATH (the GNOME-menu case).
NODE=${NODE:-}
if [ -z "$NODE" ] && command -v node >/dev/null 2>&1; then
  NODE=$(command -v node)
fi
if [ -z "$NODE" ]; then
  NODE=$(ls -d "$HOME"/.local/share/fnm/node-versions/*/installation/bin/node 2>/dev/null | sort -V | tail -1 || true)
fi
if [ -z "$NODE" ] || [ ! -x "$NODE" ]; then
  for candidate in /usr/local/bin/node /usr/bin/node /opt/homebrew/bin/node; do
    if [ -x "$candidate" ]; then NODE=$candidate; break; fi
  done
fi
if [ -z "$NODE" ] || [ ! -x "$NODE" ]; then
  echo "playwright-mcp.sh: node was not found; install it or set NODE to its path" >&2
  exit 1
fi

if [ ! -f "$DIR/node_modules/@playwright/mcp/cli.js" ]; then
  echo "playwright-mcp.sh: the pinned @playwright/mcp is missing; run npm install in $DIR" >&2
  exit 1
fi

export PLAYWRIGHT_BROWSERS_PATH="$DIR/browsers"
exec "$NODE" "$DIR/node_modules/@playwright/mcp/cli.js" \
  --viewport-size "1280x800" \
  --timeout-action 10000 \
  --user-data-dir "$DIR/profile" \
  --output-dir "$DIR/output" \
  "$@"

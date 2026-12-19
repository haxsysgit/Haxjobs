#!/usr/bin/env bash
# Run one brief on DSH in a test workspace, visibly (owner, 2026-11-03: "give me more
# transparency and visibility in your tests").
#   bash lab/dsh-test/run.sh <workspace> <brief file> <run name>   (model: deepseek-flash, set in overlay.yml)
# Shows each step as a plain sentence while it runs (narrate.mjs) and opens the agent's Chrome
# as a normal window. HJ_VISIBLE=0 hides the browser (only when the owner asks).
# Writes <workspace>/../runs/<name>.jsonl (raw events), .story.txt (the narration), .err
# (diagnostics) and policy-<name>.jsonl (every safety decision).
set -uo pipefail
WS=$1; NAME=$3
BRIEF="$(cd "$(dirname "$2")" && pwd)/$(basename "$2")"   # absolute: the run changes into the workspace
LAB=$(cd "$(dirname "$0")" && pwd -W 2>/dev/null || pwd)
RUNS="$WS/../runs"; mkdir -p "$RUNS"
BROWSER_OVERLAY=${HJ_BROWSER_OVERLAY:-overlay-browser.yml}
# The chrome overlay needs the tool; a recorded overlay (Plan 022) does not.
if [ "$BROWSER_OVERLAY" = "overlay-browser.yml" ]; then
  : "${HJ_CDM:?set HJ_CDM to chrome-devtools-mcp/build/src/bin/chrome-devtools-mcp.js}"
fi
export HJ_VISIBLE=${HJ_VISIBLE:-1}
# The owner's own Chrome is no longer reached from here: Plan 006's --autoConnect route was retired on
# 2026-11-14 (Plan 009); Hax drives it through the HaxJobs extension instead (hax-live.sh).
# Every safety decision goes to this run's own file, next to the narration. A rehearsal started
# by `hj try` passes its own HJ_POLICY_LOG (the campaign's logs/policy, tagged with HJ_TRY_ID),
# so a refusal inside the throwaway copy is not deleted with the copy (review R30).
export HJ_POLICY_LOG="${HJ_POLICY_LOG:-$RUNS/policy-$NAME.jsonl}"

echo "=================================================================="
echo " DeepSeek test run: $NAME"
echo " Task:      $(head -c 300 "$BRIEF" | tr '\n' ' ')..."
echo " Model:     deepseek-flash, on your DeepSeek account"
echo " Folder:    a copy of the campaign ($WS); your real files are not touched"
echo " Browser:   $([ "$HJ_VISIBLE" = 1 ] && echo 'a separate Chrome window will open (no sign-ins)' || echo 'hidden')"
echo " Tools:     hj campaign tools (ledger, pack, answer, lint, model) as mcp__hj__*"
echo " Safety:    no policy plugin (owner, 2026-11-14); Ashby submit requests are blocked in Chrome"
echo " Records:   $RUNS/$NAME.story.txt (this narration) and $NAME.jsonl (raw)"
echo "=================================================================="

cd "$WS"
start=$(date +%s)
# The default route is the lab's own overlays. HJ_TRY_HAX=1 (hj try --hax, Plan 007 slice 7) runs
# through the hax bundle's rows instead: the bundle, the account rows the app provides, a patch
# that points the bundle's hj tools at this copy, and the browser.
if [ "${HJ_TRY_HAX:-0}" = 1 ]; then
  : "${HJ_HAX_BUNDLE:?set HJ_HAX_BUNDLE to harness/dsh/hax/cordis.patch.yml}"
  : "${HJ_HAX_OVERRIDE:?set HJ_HAX_OVERRIDE to the generated mcp-hj cwd patch}"
  PATCHES=(--patch "$HJ_HAX_BUNDLE" --patch "$LAB/overlay.yml" --patch "$HJ_HAX_OVERRIDE" --patch "$LAB/$BROWSER_OVERLAY")
else
  PATCHES=(--patch "$LAB/overlay.yml" --patch "$LAB/$BROWSER_OVERLAY" --patch "$LAB/overlay-hj.yml")
fi
dsh --profile headless "${PATCHES[@]}" --json - < "$BRIEF" 2> "$RUNS/$NAME.err" \
  | tee "$RUNS/$NAME.jsonl" | node "$LAB/narrate.mjs" --save "$RUNS/$NAME.story.txt"
code=${PIPESTATUS[0]}
echo "run $NAME: DSH exit $code, $(( $(date +%s) - start ))s. Narration saved to $RUNS/$NAME.story.txt"

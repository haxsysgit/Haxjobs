#!/usr/bin/env bash
# Run Hax from Claude Code on the live campaign, visibly (Plan 009 slice 7, owner 2026-11-14: "can you
# confirm you can run hax in dsh from here"). The same Hax as in the app: the HaxJobs bundle (persona,
# hj tools, the HaxJobs browser; hj-policy unmounted since 2026-11-14) on DSH Next's headless profile, deepseek-flash, in the real
# campaign folder, driving the owner's own Chrome through the extension (HJ_BROWSER=owner).
#   bash lab/dsh-test/hax-live.sh <brief file> <run name>
# HJ_BROWSER=harness picks Hax's own Chrome instead (Plan 009 slice 8, the comparison); owner is the default.
# Narrated step by step (narrate.mjs); the narration is kept in logs/hax-live/<date>-<name>.story.txt.
set -uo pipefail
BRIEF="$(cd "$(dirname "$1")" && pwd)/$(basename "$1")"; NAME=$2
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
LAB="$ROOT/lab/dsh-test"; OUT="$ROOT/logs/hax-live"; mkdir -p "$OUT"
STORY="$OUT/$(date -u +%F)-$NAME.story.txt"
export HJ_BROWSER=${HJ_BROWSER:-owner} HJ_BROWSER_APP=chrome HJ_WORKSPACE="$(cd "$ROOT" && pwd -W 2>/dev/null || pwd)"
echo "=================================================================="
echo " Hax live run: $NAME"
echo " Task:     $(head -c 300 "$BRIEF" | tr '\n' ' ')..."
echo " Model:    deepseek-flash, on your DeepSeek account"
echo " Folder:   the real campaign ($ROOT)"
if [ "$HJ_BROWSER" = owner ]; then echo " Browser:  YOUR Chrome, through the HaxJobs extension (today's blue group; Stop on the pill works)"; else echo " Browser:  Hax's own Chrome window (no sign-ins; close the window to stop it)"; fi
echo " Safety:   no policy plugin (owner, 2026-11-14); every call is in logs/hax/"
echo " Record:   $STORY"
echo "=================================================================="
cd "$ROOT"
start=$(date +%s)
# Windows: the dsh-next.cmd shim; Linux (2026-11-26): harness/dsh/bin/dsh-next, the desktop app's own packaged CLI.
DSH_ARGS=(--profile headless --patch harness/dsh/hax/cordis.patch.yml --patch lab/dsh-test/overlay.yml --patch lab/dsh-test/overlay-sites.yml --json -)
run_dsh() { if command -v cmd >/dev/null 2>&1; then cmd //c "dsh-next.cmd ${DSH_ARGS[*]}"; else "$ROOT/harness/dsh/bin/dsh-next" "${DSH_ARGS[@]}"; fi; }
run_dsh < "$BRIEF" 2> "$OUT/$NAME.err" \
  | node "$LAB/narrate.mjs" --save "$STORY"
code=${PIPESTATUS[0]}
echo "run $NAME: DSH exit $code, $(( $(date +%s) - start ))s. Narration saved to $STORY"
[ -s "$OUT/$NAME.err" ] && { echo "Diagnostics (last lines):"; tail -5 "$OUT/$NAME.err"; } || rm -f "$OUT/$NAME.err"

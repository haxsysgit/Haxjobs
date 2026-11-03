#!/usr/bin/env bash
# Build a blind copy of the campaign for a DSH test run.
#   bash lab/dsh-test/make-workspace.sh <workspace dir> <app_id to hide>
# The hidden role's folder and ledger lines are left out, so the model cannot copy
# Claude's answers. Skills go to .agents/skills (where DSH looks). Nothing in the
# real campaign folder is touched.
set -euo pipefail
WS=$1; HIDE=$2
SRC=$(cd "$(dirname "$0")/../.." && pwd)
[ -e "$WS" ] && { echo "refusing: $WS exists" >&2; exit 1; }
mkdir -p "$WS"/campaign/applications "$WS"/campaign/surfaces "$WS"/campaign/bin "$WS"/.agents
cd "$SRC"
cp AGENTS.md CLAUDE.md Sam_Applicant_Model.json Sam_Answer_Bank.json "$WS"/
cp -r model "$WS"/
cp campaign/targeting.md campaign/companies.md "$WS"/campaign/
cp campaign/surfaces/DECISIONS.md campaign/surfaces/policy.json "$WS"/campaign/surfaces/
cp -r campaign/surfaces/linkedin "$WS"/campaign/surfaces/ 2>/dev/null || true
cp -r campaign/bin/. "$WS"/campaign/bin/
cp -r campaign/cv "$WS"/campaign/
grep -v -- "$HIDE" campaign/ledger.jsonl > "$WS"/campaign/ledger.jsonl
for d in campaign/applications/*/; do
  case "$d" in *"$HIDE"*) continue ;; esac
  cp -r "$d" "$WS"/campaign/applications/
done
cp -r .agents/skills "$WS"/.agents/skills
cd "$WS" && git init -q && git add -A && git -c user.name=test -c user.email=test@invalid commit -qm "workspace baseline" && echo "workspace ready: $WS (hidden: $HIDE)"

#!/usr/bin/env bash
# Build a blind copy of the campaign for a DSH test run.
#   bash lab/dsh-test/make-workspace.sh <workspace dir> <app_id to hide>
# The hidden role's folder and timeline lines are left out, so the model cannot copy
# Claude's answers, and its app_id is removed from the answer bank's seen_in and change_log
# (Plan 004 review R5). Shipped skills go to the workspace's .agents/skills (the open person's notes folder the lab Hax
# run loads); the hj tools are copied so the command form works too. hax.person.json comes along: the hj tools read the
# person and every path from it, so a copy without it cannot run (Plan 007 slice 3).
# The eval (lab/evals) also needs the files its tasks name: the timeline, profiles, the
# network's agencies, the site records and the applications folders, plus the answer bank,
# model/ and the built model. Nothing in the real campaign folder is touched.
set -euo pipefail
WS=$1; HIDE=$2
SRC=$(cd "$(dirname "$0")/../.." && pwd)
[ -e "$WS" ] && { echo "refusing: $WS exists" >&2; exit 1; }
mkdir -p "$WS"/campaign/applications "$WS"/campaign/surfaces "$WS"/campaign/bin "$WS"/campaign/network "$WS"/campaign/sites "$WS"/.agents
cd "$SRC"
cp AGENTS.md CLAUDE.md hax.person.json Sam_Applicant_Model.json "$WS"/
jq --arg h "$HIDE" 'walk(if type == "array" then map(select((type == "object" and .app_id == $h) or (type == "string" and contains($h)) | not)) else . end) | .change_log |= map(select(tostring | contains($h) | not))' \
  Sam_Answer_Bank.json > "$WS"/Sam_Answer_Bank.json
cp -r hj "$WS"/
cp -r model "$WS"/
cp campaign/targeting.md campaign/companies.md campaign/person-rules.md campaign/owner-actions.md campaign/profiles.json "$WS"/campaign/
cp -r campaign/watch "$WS"/campaign/
cp -r campaign/network/. "$WS"/campaign/network/
cp -r campaign/sites/. "$WS"/campaign/sites/
cp -r campaign/positioning "$WS"/campaign/
cp campaign/surfaces/DECISIONS.md campaign/surfaces/policy.json "$WS"/campaign/surfaces/
cp -r campaign/surfaces/linkedin "$WS"/campaign/surfaces/ 2>/dev/null || true
cp -r campaign/bin/. "$WS"/campaign/bin/
cp -r campaign/cv "$WS"/campaign/
grep -vF -- "$HIDE" campaign/timeline.jsonl > "$WS"/campaign/timeline.jsonl || true
for d in campaign/applications/*/; do
  case "$d" in *"$HIDE"*) continue ;; esac
  cp -r "$d" "$WS"/campaign/applications/
done
cp -r skills "$WS"/.agents/skills
cd "$WS" && git init -q && git add -A && git -c user.name=test -c user.email=test@invalid commit -qm "workspace baseline" && echo "workspace ready: $WS (hidden: $HIDE)"

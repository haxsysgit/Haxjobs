#!/bin/sh
# HaxJobs standalone installer (Plan 044). Called on install and again when a new version starts, so the native browser
# helper always points at the version folder that is running.
set -eu
APP_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd -P)
DATA="${XDG_DATA_HOME:-$HOME/.local/share}/haxjobs/standalone"
mkdir -p "$DATA/dsh-home/profiles" "$DATA/chats" "$DATA/runtime" "$DATA/browser" "${HAXJOBS_HOME:-$HOME/.haxjobs}"
PROFILE="$DATA/dsh-home/profiles/HaxjobsSolo"
if [ ! -d "$PROFILE" ]; then cp -a "$APP_DIR/resources/profile" "$PROFILE"; fi
export HAXJOBS_HOME="${HAXJOBS_HOME:-$HOME/.haxjobs}"
export HAXJOBS_PROFILE=HaxjobsSolo
export HAXJOBS_PROFILE_DIR="$PROFILE"
unset HJ_ROOT ELECTRON_RUN_AS_NODE
VERSION=$(cat "$APP_DIR/VERSION" 2>/dev/null || true)
echo "Registering the HaxJobs browser helper for Chrome, Edge and Brave..."
if ELECTRON_RUN_AS_NODE=1 "$APP_DIR/electron/electron" "$PROFILE/node_modules/@haxsys/hax-browser/host/register.mjs" --browser all --out "$DATA/browser"; then
  if [ -n "$VERSION" ]; then printf '%s\n' "$VERSION" > "$DATA/helper-version"; fi
else
  echo "The browser helper will be registered again when HaxJobs starts with a person set up." >&2
  rm -f "$DATA/helper-version"
fi
echo "Extension folder: $APP_DIR/resources/extension"
echo "Load it in each browser with Developer mode, Load unpacked."

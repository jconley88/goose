#!/usr/bin/env bash
# Claude Code Stop hook: don't let a session stop while it has commits on jc-main that
# aren't recorded in the intent manifest (jon.conley/intents/, see .claude/skills/record-intent).
# A commit counts as this session's by its "Session:" trailer, and as recorded when its short SHA
# appears in an intent file. Housekeeping commits ("Intent: none") aren't recorded.
set -euo pipefail
input=$(cat)
read -r session active < <(printf '%s' "$input" | python3 -I -c '
import json,sys
d=json.load(sys.stdin)
print(d.get("session_id") or "-", "yes" if d.get("stop_hook_active") else "no")')
[ "$active" = yes ] && exit 0

cd "${CLAUDE_PROJECT_DIR:-$(pwd)}"
git rev-parse -q --verify refs/heads/jc-main >/dev/null || exit 0
base=$(git describe --tags --abbrev=0 --match 'v*' jc-main 2>/dev/null) || exit 0

missing=""
while IFS=$'\t' read -r sha sess intent subject; do
  [ "$sess" = "$session" ] || continue
  [ -n "$intent" ] && [ "$intent" != none ] || continue
  grep -qsF "${sha:0:7}" jon.conley/intents/*.md && continue
  missing+="- ${sha:0:9} (Intent: $intent) $subject"$'\n'
done < <(git log --format='%H%x09%(trailers:key=Session,valueonly,separator=%x2C)%x09%(trailers:key=Intent,valueonly,separator=%x2C)%x09%s' "$base..jc-main")

[ -z "$missing" ] && exit 0
MISSING=$missing python3 -I -c '
import json,os
print(json.dumps({"decision":"block","reason":
  "This session made commits on jc-main that are not recorded in the intent manifest yet:\n"
  + os.environ["MISSING"] +
  "Run /record-intent for them before stopping."}))'

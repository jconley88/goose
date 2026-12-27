#!/usr/bin/env bash
# One-time setup of the dedicated worktree that scripts/jc/build-deb.sh builds in.
# Only run this by hand, when the worktree needs to be (re)created.
#
# Env override: GOOSE_BUILD_WORKTREE (default: <repo>/.worktrees/jc-build)
set -euo pipefail

SCRIPT_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
MAIN=$(cd "$(git -C "$SCRIPT_DIR" rev-parse --path-format=absolute --git-common-dir)/.." && pwd)
WT=${GOOSE_BUILD_WORKTREE:-$MAIN/.worktrees/jc-build}

if [ -e "$WT" ]; then
  echo "$WT already exists."
  exit 1
fi

# Worktrees live under the main checkout; keep them out of its git status.
exclude="$MAIN/.git/info/exclude"
grep -qxF '/.worktrees/' "$exclude" 2>/dev/null || echo '/.worktrees/' >> "$exclude"

mkdir -p "$(dirname "$WT")"
git -C "$MAIN" worktree add --detach "$WT" jc-main

# Seed the Rust build cache so the first build isn't cold. Copy, never hardlink: cargo rewrites files in place.
if [ -d "$MAIN/target" ]; then
  echo "Seeding $WT/target from $MAIN/target"
  cp -a "$MAIN/target" "$WT/target"
fi

echo "Created $WT. JS dependencies are installed by the first build."

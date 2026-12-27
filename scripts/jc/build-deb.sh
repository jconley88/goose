#!/usr/bin/env bash
# Build a .deb of jc-main in a dedicated worktree and publish it to the fork build folder,
# where the desktop app's updater picks it up. See jon.conley/deb-build-and-install.md.
#
# Env overrides:
#   GOOSE_BUILD_WORKTREE  build worktree (default: <repo>/.worktrees/jc-build)
#   GOOSE_FORK_BUILDS     publish folder (default: ~/.local/share/goose-fork-builds)
#   GOOSE_BUILD_FORCE=1   rebuild even if jc-main's tip already has a jc-build tag
#   GOOSE_BUILDS_KEEP     how many of the newest .debs to keep (default 3; the installed one and the one installed before it are always kept)
set -euo pipefail

# Hooks run with GIT_DIR and friends set; they would point git -C at the wrong repo.
unset GIT_DIR GIT_WORK_TREE GIT_INDEX_FILE GIT_PREFIX

BRANCH=jc-main
SCRIPT_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
MAIN=$(cd "$(git -C "$SCRIPT_DIR" rev-parse --path-format=absolute --git-common-dir)/.." && pwd)
WT=${GOOSE_BUILD_WORKTREE:-$MAIN/.worktrees/jc-build}
OUT=${GOOSE_FORK_BUILDS:-$HOME/.local/share/goose-fork-builds}

mkdir -p "$OUT/logs"
date +%s%N > "$OUT/.requested"

exec 9>"$OUT/.lock"
if ! flock -n 9; then
  echo "A build is already running; it will rebuild once it finishes."
  exit 0
fi

# Moves to the desktop trash rather than deleting, so a pruned build can still be recovered.
# The build installed before the current one is kept too, as the rollback target.
prune_old_builds() {
  local keep=${GOOSE_BUILDS_KEEP:-3} installed previous f
  installed=$(dpkg-query -W -f='${Version}' goose 2>/dev/null || true)
  previous=$(grep -hs ' status installed goose:' /var/log/dpkg.log.1 /var/log/dpkg.log \
    | awk -v cur="$installed" '$NF != cur {v=$NF} END {print v}')
  command ls -t "$OUT"/goose_*.deb | tail -n +$((keep + 1)) | while read -r f; do
    [ "$(basename "$f")" = "goose_${installed}_amd64.deb" ] && continue
    [ -n "$previous" ] && [ "$(basename "$f")" = "goose_${previous}_amd64.deb" ] && continue
    echo "Moving old build to trash: $(basename "$f")"
    gio trash "$f"
  done
}

notify() {
  command -v notify-send >/dev/null && notify-send "Goose fork build" "$1" || true
}

build_once() {
  local sha stamp base version deb deb_version file
  sha=$(git -C "$MAIN" rev-parse "$BRANCH")

  if [ "${GOOSE_BUILD_FORCE:-}" != 1 ] && git -C "$MAIN" tag --points-at "$sha" | grep -q '^jc-build/'; then
    echo "$BRANCH ($sha) is already built; skipping."
    return 0
  fi

  if [ ! -d "$WT" ]; then
    echo "No build worktree at $WT. Create it with scripts/jc/create-build-worktree.sh."
    return 1
  fi

  git -C "$WT" checkout --detach --force "$sha"

  stamp=$(date -u +%Y%m%d%H%M%S)
  base=$(sed -n 's/^  "version": "\(.*\)",$/\1/p' "$WT/ui/desktop/package.json")
  version="$base+jc.$stamp"
  echo "Building $version from $sha"

  trap 'git -C "$WT" checkout -- ui/desktop/package.json' EXIT
  sed -i "s/^  \"version\": \"$base\",$/  \"version\": \"$version\",/" "$WT/ui/desktop/package.json"

  (
    cd "$WT"
    # shellcheck disable=SC1091
    source bin/activate-hermit
    (cd ui && pnpm install --frozen-lockfile)
    just release-binary
    cd ui/desktop
    pnpm run make --platform=linux --arch=x64 --targets=@electron-forge/maker-deb
  )

  deb=$(command ls -t "$WT"/ui/desktop/out/make/deb/x64/*.deb | head -1)
  deb_version=$(dpkg-deb -f "$deb" Version)
  case "$deb_version" in
    *"$stamp"*) ;;
    *) echo "Newest .deb ($deb, $deb_version) is not this build"; return 1 ;;
  esac

  file=$(basename "$deb")
  cp "$deb" "$OUT/$file.tmp"
  mv "$OUT/$file.tmp" "$OUT/$file"

  cat > "$OUT/latest.json.tmp" <<EOF
{
  "version": "$version",
  "debVersion": "$deb_version",
  "buildStamp": "$stamp",
  "commit": "$sha",
  "builtAt": "$(date -u +%Y-%m-%dT%H:%M:%SZ)",
  "file": "$file",
  "sha256": "$(sha256sum "$OUT/$file" | cut -d' ' -f1)"
}
EOF
  mv "$OUT/latest.json.tmp" "$OUT/latest.json"

  git -C "$MAIN" tag "jc-build/$stamp" "$sha"
  echo "Published $OUT/$file"
  prune_old_builds
  notify "Built $version"
}

while :; do
  seen=$(cat "$OUT/.requested")
  log="$OUT/logs/$(date -u +%Y%m%d%H%M%S).log"
  # A subshell, not `if ! build_once`: bash ignores set -e inside a function used as a condition.
  set +e
  (set -e; build_once) 2>&1 | tee "$log"
  rc=${PIPESTATUS[0]}
  set -e
  if [ "$rc" != 0 ]; then
    notify "Build failed; see $log"
    exit "$rc"
  fi
  [ "$(cat "$OUT/.requested")" = "$seen" ] && break
  echo "New build requested while building; going again."
done

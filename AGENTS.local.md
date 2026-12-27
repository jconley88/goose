# Local fork notes

Personal fork for my own use (`origin` = jconley88/goose). Changes are local, so the Ready-issue workflow in AGENTS.md doesn't apply. We won't be making contributing PRs to the original repo.
The toolchain and deps are installed and the app has been built.

## Decisions
- Toolchain: Hermit. `mise.toml` puts the repo's `bin/` first on PATH (absolute, so it survives `cd`), and Hermit's wrappers there set up their own tools, so no activation is needed. Check with `command -v node`: it should point into the repo's `bin/`. If it doesn't (e.g. the session's shell snapshot predates the `mise.toml` change; restart the session), fall back to starting commands with `source bin/activate-hermit && ` (exactly, to match the allow rule). mise is active globally (incl. node 24) and may shadow Hermit's node; suspect that first on node version errors.
- Dev loop: `just run-ui` (or `just run-ui-only` for UI-only changes). `GOOSE_PATH_ROOT=~/.local/share/goose-dev` (set on directory entry by `mise.toml`) so dev builds keep one persistent data dir separate from the installed app's config/sessions.
- Dev builds rename themselves `goose-dev` (`ui/desktop/src/devAppName.ts`, imported first in `main.ts`; unpackaged only). Electron user data goes to `~/.config/goose-dev` instead of `~/.config/Goose`, which also gives a separate single-instance lock, so dev and installed Goose run side by side.
- Daily use: my own `.deb`, installed with `dpkg -i` over the official `goose` package. Built by `scripts/jc/build-deb.sh`, which versions each build `<upstream version>+jc.<UTC stamp>` and publishes it to `~/.local/share/goose-fork-builds/`. Full steps: `jon.conley/deb-build-and-install.md`.
- In-app updater on Linux (`ui/desktop/src/utils/forkBuildUpdater.ts`): installs fork builds from `~/.local/share/goose-fork-builds/` (reads `latest.json`, checks the sha256, runs `pkexec dpkg -i`, relaunches). Upstream stable releases are only announced (once per version), never installed.
- Dev Electron crashing with "The SUID sandbox helper binary was found, but is not configured correctly": ask me to run `sudo chown root:root ui/node_modules/electron/dist/chrome-sandbox && sudo chmod 4755 ui/node_modules/electron/dist/chrome-sandbox` (from the repo root). Needed again after pnpm reinstalls Electron. A more thorough AppArmor-based fix, for later: https://remiesmith.com/blog/electron-appimage-ubuntu-apparmor
- UI strings need translations: a new or changed `defineMessages` string in `ui/desktop` must be added to every locale file in `ui/desktop/src/i18n/messages/` (run `pnpm run i18n:extract` for `en.json`, then add the key to each other locale by hand), or `pnpm run i18n:check` (part of `lint:check`) fails.

## Preferences
- Docker where convenient, not for running the desktop GUI.

## Branches
- `main` mirrors upstream `aaif-goose/goose` main (remote `upstream`); never commit to it.
- `jc-main` is the long-running fork branch: all my changes live here, rebased onto upstream stable release tags (currently `v1.64.0`), not `upstream/main`. Builds for daily use come from `jc-main`.
- Commits and merges on `jc-main` start a `.deb` build automatically (hooks; see `jon.conley/deb-build-and-install.md`), but rebases don't: after rebasing onto upstream, run `scripts/jc/build-deb.sh` by hand (outside the sandbox).
- `jc-main` is one commit per intent (plus one housekeeping commit), with each intent's product goals in `jon.conley/intents/`. A commit on `jc-main` needs an `Intent: <id>` trailer in its last paragraph (`Intent: none` for notes, metadata and workflow setup); the `commit-msg` hook rejects it otherwise and adds `Session:` itself. Changes to an existing intent go in as ordinary commits with that intent's id (subjects are free, so `[skip build]` works); the sync squashes them into the intent's commit. See `jon.conley/upstream-sync-strategy.md`.

## Worktrees
- Work in the main checkout when possible; avoid worktrees.
- Put worktrees under `.worktrees/` in the main checkout (ignored through `.git/info/exclude`). The build worktree is `.worktrees/jc-build`.
- When a worktree is needed, make it persistent and reuse it for later work rather than creating one per feature. Each worktree has its own `target/`, so a new one starts with a cold Rust build.
- Right after creating one, seed its build: copy the main checkout's `target/` into it with `cp -a` (never hardlink; cargo rewrites files in place) and/or kick off a cold `cargo build` straight away.

## Claude Code
- The Bash sandbox hides most of `/home/jonathan` outside the repo (`~/.cache/hermit`, `~/.rustup`, `~/.local/share/mise`), so in the sandbox they look missing and `bin/cargo` tries to re-bootstrap Hermit from github.com. Run `cargo` (fmt, build, test, clippy), `pnpm` and `just` with the sandbox disabled. A "missing" toolchain in the sandbox is not evidence that it's missing.
- JS deps are installed at the pnpm workspace level: `ui/node_modules` (and `ui/node_modules/.bin`), not `ui/desktop/node_modules`.

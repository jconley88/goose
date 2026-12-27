---
name: record-intent
description: Record what a fork commit on jc-main is for, in the intent manifest under jon.conley/intents/. Run when the Stop hook says this session has commits without a manifest entry, when a sync's record check resumes this session, or when a chat changes what an intent should do. Not for upstream commits.
---

# Record intent

The intent manifest is the product spec for each fork feature: what the user asked for. The upstream sync agent reads it to keep each feature doing what the user wanted after a rebase. It works out the implementation from the code itself, so the manifest doesn't describe it.

## What goes in an entry
- **The goal**, in the user's terms.
- **Every directional detail the user gave**, at the level they gave it: how a workflow should behave, what should happen in an error case, what must not change. A small feature with one ask gets one line; a feature the user steered a lot gets all of that steering.- **Product decisions the user turned down**, with the reason. These are choices about behavior ("the `.deb` shouldn't change name"), not technical approaches.
- Nothing about implementation: no files, functions, mechanisms or technical approaches, unless the user asked for one specifically.
- Only what the commits contain. Something discussed but not built goes in only as a decision the user turned down.

Notes, metadata and general workflow setup (`AGENTS.local.md`, fork docs, toolchain config) aren't intents. Changes to them inside a feature commit go with that commit's intent. A commit that contains only such changes is a housekeeping commit (`Intent: none`): don't record it.

## Which commits
The ones the Stop hook or caller names. Otherwise, fork commits in `jc-main/synced..jc-main` with no log entry yet. Each commit carries `Intent:`, `Change-Id:` and `Session:` trailers. If something is unclear, ask.

If the user changes what an intent should do without committing anything, update the entry and log it with `Change-Id: none`.

## What to do
- Create or update `jon.conley/intents/<intent>.md`.
- Add a log entry per `Change-Id`: the commit, the session, and a sentence on what changed and why.
- Set a lighthouse ref for each feature commit: `git update-ref refs/jc/origin/<intent>/<change-id> <sha>` (don't push).
- Copy your transcript (`~/.claude/projects/<project>/<session-id>.jsonl`) to `jon.conley/intents/transcripts/`.
- Keep `jon.conley/intents/index.md` listing the intents in commit order.
- Don't change code, commit or push.

## Review with the user
After writing the files, post the entry's content (the goal and anything turned down, not lighthouses, source chats or the log) in your reply, as written, and ask the user to change it. Apply their changes to the file. When they approve it, set `Status: reviewed`. If you're running in the background, stop there and wait: the user will attach to answer.

## Entry shape

```markdown
# <intent id>: <title>

Status: unreviewed

## Goal
...

## Turned down
...

## Lighthouses
- `refs/jc/origin/<intent>/<change-id>`, base `<upstream tag>`

## Source chats
- `<session-id>` ("<title>")

## Log
### <change-id>, <date>
- Commit `<sha>`, session `<session-id>`: <what changed and why>
```

Add a section on generated or shared files only if the intent touches them. Leave out sections that would be empty.

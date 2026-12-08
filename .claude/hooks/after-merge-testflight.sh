#!/usr/bin/env bash
# After a `gh pr merge` in this repo, remind Claude to start the iOS TestFlight build, so the
# owner doesn't have to ask each time (owner request, 2026-12-08). It only adds context: the
# build itself is still started by Claude, from a clean worktree of origin/main.
set -euo pipefail

cmd=$(jq -r '.tool_input.command // ""')

case "$cmd" in
  *"gh pr merge"*) ;;
  *) exit 0 ;;
esac

# A merge in the web repo (bookhushly/BookHushly) ships no app build.
case "$cmd" in
  *BookHushly*|*"/web"*) exit 0 ;;
esac

# --auto only queues the merge; the build waits until the PR has really merged.
jq -n '{
  hookSpecificOutput: {
    hookEventName: "PostToolUse",
    additionalContext: "A mobile-app PR merge just ran. Standing owner rule: after every merge to main, start a new iOS TestFlight build without being asked. First confirm the PR state is MERGED (gh pr view <n> --json state); if it was only queued with --auto, wait until it merges. Then from a clean worktree of origin/main (never the working copy with the owner'\''s uncommitted files) run: EAS_SKIP_AUTO_FINGERPRINT=1 npx eas-cli@latest build --platform ios --profile production --auto-submit --non-interactive --no-wait. Hand the owner the build link and do not poll it. Remove the worktree afterwards."
  }
}'

#!/usr/bin/env bash
# After a `gh pr merge` in this repo, have Claude ask the owner whether to start the iOS
# TestFlight build now. Never build on its own: in a long session the owner often wants one
# build at the end, not one per merge (owner request, 2026-12-08).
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
    additionalContext: "A mobile-app PR merge just ran. Do NOT start a TestFlight build on your own. Ask the owner with AskUserQuestion whether to start one now or wait until later in the session, unless they already said in this session to build after this merge. If they say build: first confirm the PR state is MERGED (gh pr view <n> --json state; a --auto merge may only be queued), then from a clean worktree of origin/main (never the working copy with the owner'\''s uncommitted files) run EAS_SKIP_AUTO_FINGERPRINT=1 npx eas-cli@latest build --platform ios --profile production --auto-submit --non-interactive --no-wait, hand over the build link without polling, and remove the worktree."
  }
}'

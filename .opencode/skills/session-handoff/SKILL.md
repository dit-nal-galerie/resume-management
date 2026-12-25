---
name: session-handoff
description: Use when a session context is near its limit (>=100k), compaction is refused, or a
  task must continue in a new session. Writes a handoff state file and starts a fresh session
  that resumes from it without redoing completed work.
---

# Session Handoff (task unfinished -> new session)

Trigger: context-warning fired, /compact unavailable or task spans sessions, or the user says
"continue in a new session".

1. Reach a safe boundary first:
   - finish or revert partial file edits; run a targeted test on touched files
   - list uncommitted files explicitly; ask the user before committing (AGENTS: never commit
     without explicit request) - uncommitted state IS part of the handoff
2. Write `.opencode/handoff/<JIRA-KEY-or-slug>.md`, max 60 lines:
   - Task + Jira key + branch + commit SHA (or "uncommitted: <file list>")
   - DONE - bullets with verification (which command, which result)
   - NEXT - exact steps: commands, file paths with line references
   - Blockers, decisions already made, PR number + CI status, links
3. Update the task status in ROADMAP_TASKS.md.
4. Start the new session with exactly this prompt shape:
   "Continue <JIRA-KEY>. First read .opencode/handoff/<file>.md and AGENTS.md, then execute
   only the NEXT steps. Do not redo DONE work. Report when the task completes."
5. Never mark the task Done/complete from the handoff - completion belongs to the new session
   after verification.

Prefer /compact for short tasks: a new session loses all implicit context and costs a fresh
read of AGENTS.md + handoff file.
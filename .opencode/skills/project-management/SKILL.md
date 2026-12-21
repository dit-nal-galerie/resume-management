---
name: Project Management
description: Project-management workflow for resume-management - Jira status, priorities and sprints, the ROADMAP_TASKS.md backlog, feature PRs, verification and sprint reporting. Use for backlog planning, Jira coordination, sprint management and delivery tracking.
---

# Project Management: resume-management

## Sources of truth

- Jira project `SCRUM` at `https://resume-management.atlassian.net` is the source
  for current issue statuses, priorities and sprint membership. Check Jira rather
  than relying on stale snapshots; report when access or a requested update fails.
- `ROADMAP_TASKS.md` is the only file-based backlog. Maintain tasks, planned
  priorities, dependencies and decisions there; do not continuously duplicate
  live Jira counters or create `roadmap.json` or another backlog file.
- Distinguish planned priorities in the roadmap from current Jira priorities.
  Reconcile meaningful discrepancies rather than assuming either was updated.

## Feature workflow

1. Check the relevant Jira issue and roadmap entry. When work starts, assign the
   issue to the project owner's existing Jira account; leave unstarted issues
   unassigned. Include its key in the branch name, commit message or PR title.
2. Use a separate branch and PR to `main` for each feature. Never push directly
   to `main`. Preserve unrelated working-tree changes.
3. Use checks appropriate to the change; see below. CI must be green on the PR
   head before merge and on `main` after merge.
4. Do not commit without an explicit user request. Do not merge or deploy without
   the necessary approval. Do not add unnecessary approval steps beyond those
   required by the task and project rules.
5. Move the issue to Done only after the PR is merged and required checks pass.
   Confirm Jira assignments and transitions from the actual response; if Jira is
   unavailable or an update fails, report what remains to be done, never claim
   success. Update the backlog for substantive changes and decisions.

## Verification by change

- **Markdown-only:** locally review the diff and check that the content is current
  and consistent with the relevant sources; a full E2E run is not needed solely
  for documentation. Required CI checks still apply.
- **User-visible code:** run relevant changed-layer tests and pre-PR E2E for the
  affected flows. Follow the development skill and project test requirements;
  report tests that could not be run.
- **Database changes:** follow the roadmap's local migration verification and
  backup procedure, as well as the database and deployment rules in `AGENTS.md`
  and the development/deploy skills. Never apply migrations to an environment
  without the required authorization.

## Sprint reporting and closure

- Use current Jira data for sprint scope, issue states and priorities; use the
  roadmap for planned work, dependencies and decisions. Report completed and
  open work, blockers, relevant PRs, checks and any evidence gaps.
- Update the backlog and prepare a sprint report with links or references to
  Jira and PR evidence. Confirm Jira changes instead of assuming they succeeded.
- Do not close a sprint while even one PR remains open. Check PR state
  before closure and report any open PRs or unavailable evidence as blockers.

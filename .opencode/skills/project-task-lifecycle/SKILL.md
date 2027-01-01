---
name: project-task-lifecycle
description: Repeatable start-to-finish workflow for SCRUM tasks in resume-management, including Jira, local branches, MAMP/DB configuration, QA, PRs, merge gates and cleanup.
---

# Project task lifecycle

Use this workflow for every implementation task in `resume-management`.

## Start

1. Check the Jira issue, `ROADMAP_TASKS.md`, current sprint and dependencies.
2. Keep unstarted Jira issues unassigned. When work starts:
   - assign the issue to the project owner's existing Jira account;
   - transition it to `In Arbeit` / `In Progress`;
   - confirm both operations from Jira responses.
3. Check the local Git working tree before changing branches. If there are
   uncommitted files, stop and ask whether they belong to the current task.
4. Use the existing checkout
   `C:\Users\tarno\git\resume-management-github`; do not create a worktree or
   workspace unless the user explicitly requests one.
5. Create a separate branch from the current local `main`, using the Jira key
   in the branch name. Never push directly to `main`.
6. Before database-backed work, run one cheap preflight:
   verify the installed MAMP executable and service status, configured Apache
   and MySQL ports, effective `APP_ENV`, and the actual database target.
   `DB_DATABASE` overrides `DB_NAME`.
7. For KI work use the ignored `config/ki.json` with `APP_ENV=ki`. Do not edit
   the tracked `config/dev.json`.
8. Use `bewerbungs_work` for development/manual checks and `bewerbungs_test`
   for tests. The persistent local `bewerbungs1` baseline is updated only by
   approved versioned migrations after a verified backup and target check; never
   apply ad-hoc schema edits, reset an ambiguous target, or update demo/
   production as part of local development.

## Development

- Split work larger than one day into ordered steps in `ROADMAP_TASKS.md`.
- One feature gets one branch and one PR.
- The Jira key must be in the branch name, commit message or PR title.
- Backend changes require unit/integration tests; user-visible changes require
  the relevant E2E coverage.
- New UI strings go into both German and English translation files.
- Feature documentation stays bilingual: update `README.md` and `README.en.md`.
- Database changes require the migration, both schema files and `db/sql.uml`.
- New migration scripts should be safely repeatable: a second application must
  not fail or change existing data unexpectedly. Verify the resulting schema
  and data on repeat; do not silently accept an incompatible existing schema.
- Use the project formatters for touched files; do not hand-reformat unrelated
  files.
- Keep secrets out of Git.

## Database and `.htaccess` sequence

For a DB task:

1. Verify the exact target and inspect the SQL for hard-coded database names or
   `USE` statements.
2. Back up the approved target.
3. Apply only the versioned migration to `bewerbungs1` after explicit target
   confirmation, so it matches the current `main` baseline for the next task.
4. Verify the resulting schema and backup evidence.
5. Restore the local `.htaccess` to its original `APP_ENV=dev`.
6. Re-check the effective application configuration and target after restoring
   `.htaccess`.

Never claim a DB update without confirming the actual target and result.
Restoring `APP_ENV=dev` may point at the protected recovery database: verify
the effective target before any subsequent request and do not use that target
for development, manual testing, or test writes.

## Verification and QA

Before the PR is ready:

1. Run the required targeted checks while developing.
2. At hand-off, dispatch exactly one QA/security review for the PR. Reuse a
   green verdict for the same commit; do not request the same review again.
3. Run the full required checks once before the implementation commit/PR
   update:
   - `npx tsc -p frontend --noEmit`
   - `npx eslint .`
   - `npm run test:all`
   - `cd backend-php && composer test`
   - `npm run check:php`
   - the applicable Prettier checks
   - `npm run test:e2e`
4. Before the first E2E run, perform the single cheap MAMP/DB/server
   preflight. Use the standard project command; use CLI/MCP only when urgently
   needed for diagnostics or a targeted investigation, never as a replacement
   for the required E2E run.
5. For frontend changes, the user manually checks the changed scenario at
   `375x667` and `768x1024`; record the result in the PR.

## Commit, PR and merge

1. Obtain the user's explicit permission before commit and push.
2. The PR must include:
   - Jira key;
   - description;
   - acceptance criteria;
   - test notes;
   - QA result and known risks.
3. Require green CI on the PR head before merge.
4. Before merge, verify read-only that the protected local `bewerbungs1` schema
   has the applicable approved baseline and required versioned updates for the
   PR. Identify the actual MAMP server and target first; record evidence and
   stop the merge if the schema is missing, incompatible, or cannot be verified.
   Never assume updates were applied or infer this from another database.
   Any update requires explicit target confirmation, a verified backup, SQL
   inspection and authorization; use only the appropriate versioned migration.
5. Obtain the user's explicit approval before merge or deployment.
6. Never merge or deploy without that approval.
7. After merge, check CI on `main`.
8. Only after merge and successful `main` CI:
   - transition Jira to `Fertig` / `Done`;
   - confirm the transition;
   - delete the remote and local feature branches;
   - fast-forward local `main` from `origin/main`;
   - leave local `main` checked out.
9. End the sprint with a report covering completed and pending work, tests,
   risks, PR/CI evidence and Jira status.

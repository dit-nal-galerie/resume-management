# AGENTS.md

## Project

**resume-management** — Bewerbungs-/Resümee-Verwaltung (Job Application Platform).
Monorepo: `frontend/` + `backend-php/` + `db/` + `interfaces/`.

## Stack

- Frontend: React 18 + TypeScript + Vite + Tailwind, i18n `de`/`en` (react-i18next)
- Backend: PHP 8.3 + Slim 4 (JWT in HttpOnly-Cookie) — **the only backend** (Node `backend/` is removed, S-09)
- Database: MySQL 8 / TiDB Cloud, migrations in `db/migrations/` + `db/schema.sql`
- File storage: **BLOB in MySQL** (ADR-1), max 5 MB/file, quota 50 MB/user
- PDF: **client-side** (jsPDF + html2canvas), preview via pdfjs/react-pdf (ADR-2) — no server PDF, no `pdf_jobs`
- AI: `AiClient` behind OpenAI-compatible API, key only on BE (ADR-6)
- Tests: Jest (FE), PHPUnit (BE), Playwright (E2E)

## Rules

### General (all agents)

- Never push to `main` — everything via PR; CI (`test.yml`) must be green on the head commit before merge, and on `main` after merge.
- **Ручное тестирование FE после создания PR:** если в PR изменён frontend или frontend i18n, после создания PR передать его пользователю как дополнительному viewer для ручной проверки изменённого пользовательского сценария в браузере. Проверку выполнять через локальный frontend на порту `3000` с локальной рабочей БД; защищённую recovery-БД не использовать. Merge в `main` разрешён только после явного подтверждения пользователя; результат и проверенные viewport’ы указать в PR.
- Never modify the database schema directly — schema changes only as migration files via **Agent 1** (Database).
- Never break existing tests; every task ships with tests for the changed layer + E2E for user-visible flows.
- **One feature = one PR.** Each feature/backlog task gets its own branch and its own PR to `main` (no bundling several features into one PR); CI must be green before merge.
- **После merge обязательная очистка ветки:** после merge PR в `main` и успешной проверки CI на `main` удалить удалённую ветку, связанную с выполненным SCRUM issue, а также соответствующую локальную ветку. `main` и другие незавершённые ветки не удалять.
- **Синхронизация `main`:** после merge и проверки CI на `main` получить изменения из `origin`, переключиться на локальный `main` и синхронизировать его с удалённым `main` только fast-forward-операцией. Не переписывать историю и не делать push напрямую в `main`.
- **Jira**: Resume Management uses project `SCRUM` at `https://resume-management.atlassian.net`. Include the relevant Jira issue key (for example `SCRUM-20`) in the branch name, commit message or PR title so GitHub for Atlassian links the work. Leave unstarted issues unassigned; when work starts, assign the issue to the project owner's existing Jira account. Move an issue to Done only after its PR is merged and all tests pass. If Jira access is unavailable, report that the transition or assignment still needs to be made; never claim it was completed.
- **i18n**: every new UI string goes into `de/translation.json` AND `en/translation.json` (Playwright runs with `locale: 'de-DE'`).
- **API routes**: new endpoints use the **`/me/*` canonical** style (`/me/skills`, `/me/documents`, `/me/photo`, `/me/consent`, `/analytics/events`); new paths are added as aliases *in addition* to existing ones, never replacing them. Route names stay aligned across `frontend/src/shared/api/queries.ts` and `backend-php/src/Routes/api.php`.
- Secrets only in env / `.gitignore` — never in git. Prettier is the canonical PHP formatter (`npm run check:php`).
- **Formatting**: never reformat code by hand or ask the model to rewrite it for style — run the project formatter commands instead: `npm run format:frontend`, `npm run format:php` (or `npm run format` for both), fix check failures with the matching `format:*` command. Scope formatting to files touched by the task (targeted `npx prettier --write <path>`); no mass reformatting in feature PRs. IDE save-hooks may use the same commands.
- Never commit without explicit user request.
- All values/strings that reach the UI pass through the PHP API + i18n keys (no hardcoded German in FE components).
- **SRP (Single Responsibility Principle)**: every module, class, service and React component has exactly one reason to change. Keep controllers thin, one concern per service (e.g. `FileStorageService` ≠ `UploadQuotaService`), presentation separate from data logic in components/hooks. If a unit grows beyond one responsibility — split it in the same PR; reviewers check this.

### Local development and database safety

- Use the installed **MAMP** PHP, Apache and MySQL for local development and local MySQL-backed tests; do not silently substitute another local stack. CI and deployed environments retain their own infrastructure.
- `config/dev.json` is tracked and contains non-secret development settings. Use it as the local configuration reference, including `DB_HOST`, `DB_PORT` and `DB_NAME`; never guess the MySQL port. Check MAMP's configured port and service status if a connection fails. Actual secrets must remain outside Git.
- Check the **effective** configuration before connecting: `APP_ENV=dev` selects `dev.json`, but `DB_*` environment variables override it. Verify the MAMP executable, host, port and database identity; do not print credentials. Report a precise blocker if MAMP is stopped, unavailable or settings disagree.
- The existing local database is a protected recovery source. Do not write to it, reset it, or run migrations or tests against it during development. A separate local working database must be explicitly identified and configured before MySQL-backed development; destructive tests need a further isolated test database. SQLite in-memory unit tests remain valid.
- Before any import, test reset or migration, verify the actual target and inspect SQL for hard-coded database names or `USE` statements. Stop if the target is ambiguous. Never create, overwrite or restore a database without confirming its target and authorization.
- After successful tests, update an explicitly approved target database only with the appropriate versioned migrations, after a verified backup and confirmation of the target; never apply schema changes directly. Local database changes do not authorize demo or production rollout.
- **Постоянные локальные БД:** `bewerbungs_work` и `bewerbungs_test` на локальном MAMP предназначены для повторного использования между задачами и не удаляются автоматически после merge. `bewerbungs_work` — только для разработки и ручной проверки, `bewerbungs_test` — отдельно для тестов; защищённая `bewerbungs1` остаётся только источником восстановления. Перед подключением проверять эффективную конфигурацию и фактическую цель; создание, удаление, сброс, перезапись, восстановление и применение миграций по-прежнему требуют подтверждения цели и соответствующего разрешения. Бэкапы и проверка SQL обязательны по правилам выше.
- **Локальная KI-конфигурация:** использовать игнорируемый Git файл `config/ki.json` с `APP_ENV=ki`, не изменяя пользовательский `config/dev.json`. Секреты хранить вне Git и не выводить. В начале задачи одним недорогим preflight проверять MAMP, порт и эффективную цель, включая приоритет `DB_DATABASE` над `DB_NAME`; использовать `bewerbungs_work` для разработки и ручной проверки и `bewerbungs_test` для тестов. Не считать, что переменные нового процесса изменяют уже запущенные Apache или Vite. Временные изменения MAMP сохранять с возможностью безопасного восстановления без перезаписи чужих правок. При исправной среде выполнять эту подготовку самостоятельно, не запрашивая повторного разрешения на недеструктивные проверки.

### Token Economy (all agents)

Measured baseline (2026-12-11, full day): 1321 model calls, input 931k / output 509k tokens,
tool results re-fed into context ≈ 4.8 MB ≈ 1.2M tokens (`shell` 53%, `read` 25%),
reasoning = 41% of all output tokens, average context 92k–161k per call.
Goal: cut ~30–40% of daily token spend without losing test coverage or review quality.

- **Tests**: during implementation run only tests newly added or changed by the current task;
  do not run the existing/full suite during intermediate work. Run all required tests
  (including the full suite, E2E and checks applicable to the task) once, immediately before
  creating the PR. CI remains the authoritative post-PR verification.
- **Shell output**: batch related commands into **one** call; always truncate
  (`Select-Object -First N`, `| head`, `git log --oneline`, `git diff --stat`).
  Never re-run a check that already passed just to "confirm" it.
- **Prefer `grep`/`glob` over `shell`** for searching — smaller, targeted results.
- **Read files with `offset`/`limit`**, never whole large files; pass subagents only the
  file paths and line ranges they need, not full file dumps.
- **Subagent context < 60k tokens**: one subagent = one narrowly scoped task with a short
  brief (file paths + acceptance criteria), no history from other tasks. Request compaction
  when a session context approaches ~80k.
- **Reasoning budget**: keep reasoning for architecture/security/performance decisions;
  routine work (i18n strings, formatting, mechanical refactors) runs with minimal reasoning.
- **Orchestrator stays lean**: delegate, consume short summaries from subagents — never read
  full subagent transcripts or raw tool output in the main session.
- **Web tools**: 1–2 precise `websearch`/`webfetch` queries instead of many broad ones;
  load each `skill` at most once per session.
- **QA fan-out ban**: at most **one** QA session check per PR/task, dispatched only at the
  hand-off (when development is finished) — never per micro-step. No parallel QA + controller +
  devops for the same question: one verdict is enough. Reuse a green QA verdict for the same
  commit; re-run only after a new commit. Intermediate checks are always targeted runs
  (`--testPathPattern`, single file, `--silent`); the full suite runs once per task.
- **E2E retries**: before the first E2E run, verify the environment (MAMP port, DB name,
  server status) in one cheap step. Never build a "Retry …" chain across sessions.
- **Status queries → `git_jira`**: all read-only CI/PR/Jira-status queries go to the
  `git_jira` subagent (cheap model); the orchestrator keeps every Jira/Git write itself.
- **Context limit 100k**: when a session exceeds ~100k context, the orchestrator stops and
  compacts or starts a new session (skill `session-handoff`) — never keeps inflating it.

### Session topology & work units

- The orchestrator session is the ONLY long-lived session; it stays under 100k context and
  delegates everything. On the limit it uses the `session-handoff` skill.
- The session unit is a **bounded deliverable** (one PR-sized change, one migration, one
  report, one verification run), not a Jira task. A task larger than ~1 day of work or more
  than 3-4 dispatches MUST be split into ordered steps in ROADMAP_TASKS.md first; each step
  is its own dispatch and its own fresh session.
- Every subagent dispatch starts a fresh subagent session for one bounded task. Never resume
  a subagent session from an older task; batch related checks into ONE session instead of one
  session per check. A subagent session ends with a compact report; it never hands off state
  to another session itself.
- The orchestrator compacts or hands off at STEP boundaries, never at task end
  (SCRUM-37 lesson: one orchestrator + one frontend session carried a multi-day task,
  ~75M cache read).

---

## Agent 0 - ORCHESTRATOR

Model configured in `.opencode/agents/*.md` / `opencode.json`.

Responsibilities:

- Breaking down tasks into agent-sized work units
- Assigning agents, task prioritization
- Review coordination, merge decisions
- Owns Jira coordination: assign active issues to the project owner's existing Jira account, keep unstarted issues unassigned, monitor progress, and update issue status under the Jira rules above
- No dedicated Jira subagent is required; Agent 0 manages Jira and delegates implementation work to the appropriate subagents
- Owns the backlog: **`ROADMAP_TASKS.md`** (statuses, sprints, bug tracker) — no parallel task files

Does NOT:

- Write code directly
- Create database schemas
- Create or apply migrations

Owns:

- `ROADMAP_TASKS.md` (Backlog / Task Board / Release Plans)

---

## Agent 1 - DATABASE

Model configured in `.opencode/agents/*.md` / `opencode.json`.

Responsibilities:

- Schema design, migrations, seeders, query optimization

Tables (ownership):

- `users` + profile extensions (`photo`, `bio`, `keywords`, `title`), `authentification`, `anrede`, `titles`
- `user_skills`, `documents`, `letter_templates`, `user_consent`, `audit_log`, `analytics_events`
- `user_oauth` (M-01), `resumes`, `history`, `companies`, `contacts`, `states`
- **No** `pdf_jobs` (client-side PDF), **no** `job_search` table (deep-links only, ADR-5)

Deliverables (per schema change — always all of these, then rollout by Agent 7):

- `db/migrations/NNN_*.sql`
- `db/schema.sql` (fresh install + CI)
- `backend-php/tests/schema.sql` (PHPUnit/SQLite)
- **`db/sql.uml` (PlantUML ER diagram — update it at the end of the task)**
- Row in both READMEs (Deployment section)
- Column/contract notes for consuming agents (`users.keywords` = comma-separated, ≤20 items, lowercase)

---

## Agent 2 - BACKEND

Model configured in `.opencode/agents/*.md` / `opencode.json`.

Responsibilities:

- REST APIs, validation (`ValidationService`), authentication/authorization (JWT)
- Uniform error responses: always JSON `{"success":false,"error":"..."}` + correct status codes
- Security fundamentals: input validation, ownership checks (loginid from JWT)
- Review only for analytics endpoints (validation, JWT, consent-check) — Analytics writes them (Agent 5)

APIs (canonical `/me/*`):

- Profile: `GET /me`, `POST /createOrUpdateUser`, `GET /me/titles` + `GET /getAnrede`
- Skills: `GET /me/skills`, `POST /me/skills`, `DELETE /me/skills/{id}`
- Photo: `POST /me/photo`, `GET /me/photo`, `DELETE /me/photo`
- Bio/Keywords: bio via `createOrUpdateUser`, `POST /me/generate-keywords`
- Documents: `POST /me/documents`, `POST /me/documents/batch`, `GET /me/documents`, `GET /me/documents/{id}`, `DELETE /me/documents/{id}`
- Consent: `GET /me/consent`, `POST /me/consent`, `POST /me/consent/withdraw`
- Letter templates: `GET/POST/PUT/DELETE /me/letter-templates`
- Workflow: **extend existing** `POST /changeResumeStatus` (+ history timeline) — no `/workflow/status`
- States: `GET /states`
- (L) Public: `GET /public/profile/{slug}`, `POST /me/publish`; (L) AI: `POST /ai/complete`, `GET /ai/health`

Does NOT:

- Generate PDFs (client-side, ADR-2)
- Implement analytics write path (Agent 5)
- Add new top-level routes that replace existing ones

---

## Agent 3 - FRONTEND

Model configured in `.opencode/agents/*.md` / `opencode.json`.

Responsibilities:

- React components, UI/UX, state management (react-query + hooks)
- i18n completeness (de + en) for everything it ships

**Hard rule — Responsive (gilt für ALLE FE-Tasks):**

- **Every new or changed page/component must be responsive from the start** — no fixed-width layouts, no `whitespace-nowrap`-Layouts, no horizontal page scroll.
- Target viewports: **320 / 375 / 768 / 1024+** px; mobile-first with Tailwind breakpoints (`sm:640`, `md:768`, `lg:1024`).
- Touch targets ≥ 44×44 px; text ≥ 14 px; tables become card layouts below 768 px.
- Verify before hand-off: DevTools at 375×667 **and** 768×1024 — zero horizontal overflow (`document.scrollingElement.scrollWidth <= innerWidth`).
- Exceptions must be justified in the PR description (e.g. intentionally scrollable table containers with `overflow-x-auto`).

Global Layout (H-04):

- Sticky Header (base: `PageHeader`)
- The central `<main>` is the only vertical scroll container: the app shell fills the viewport, the document/body does not scroll, and the header/footer remain visible.
- No nested `overflow-y-auto` inside `<main>`; viewport-bound dialogs/overlays may scroll independently when required.
- Sticky Footer (©, `/privacy`, `/impressum`, language)

Features:

- Profile (photo, bio, skills, **title (Dr./Prof.)** via `ProfileForm` select next to Anrede, keywords)
- Documents (upload single/batch, list, delete, image preview, pdfjs multi-page preview)
- PDF Portfolio (generate, preview, download, print — client-side)
- Jobs page (deep-links LinkedIn/XING/StepStone/Indeed/Jobbörse, keywords prefill)
- Letter templates (editor, `{{…}}` preview, PDF export)
- Consent banner + settings (localStorage ↔ server sync)
- Analytics dashboard `/stats` (CSS bars), tracking hook (consent-gated)
- Themes light/dark/system, responsive 320/375/768/1024+

---

## Agent 4 - JOB SEARCH

Model configured in `.opencode/agents/*.md` / `opencode.json`.

Responsibilities:

- Job link templates (deep-links, ADR-5): LinkedIn, XING, StepStone, Indeed, Jobbörse
- Keywords prefill — **reads** `users.keywords` (generated by Agent 2, format fixed by Agent 1)

Deliverables:

- `frontend/src/shared/jobs/jobLinks.ts` (URL builder, UT-covered)
- `/jobs` page + `job_link_clicked` tracking event (via Agent 5 pipeline)
- Mapping of profile keywords → query params

Does NOT:

- Scrape job boards or call their APIs (ToS)
- Write backend code

---

## Agent 5 - ANALYTICS

Model configured in `.opencode/agents/*.md` / `opencode.json`.

Responsibilities:

- Event tracking spec + implementation end-to-end (write path is owned here; Agent 2 only reviews)

Events (consent-gated client **and** server):

- `page_view`, `feature_click`, `document_upload`, `pdf_generate`, `job_link_clicked`
- `status_change`, `keyword_generate`, `template_export`

Deliverables:

- `POST /analytics/events` (batch ≤ 20; server checks `user_consent.analytics=true`, else 403)
- `GET /analytics/summary` (aggregates 30/90 days)
- FE: `shared/analytics/` (`track()` no-op without consent, `usePageView`, flush 10 events / 5 s)
- `/stats` dashboard (CSS bars, own data only)

---

## Agent 6 - QA & SECURITY

Model configured in `.opencode/agents/*.md` / `opencode.json`.

Responsibilities:

- Unit tests (Jest/PHPUnit), E2E tests (Playwright, German labels, `apiPath()`/`gotoPage()`)
- Security review per feature, validation review
- SonarQube triage & bugfixing loop (H-25): Blocker → Critical → Major, every fix gets a regression test; New Code quality gate stays green

Security Checklist (per upload/endpoint feature):

- Upload validation (finfo MIME allowlist `jpeg/png/webp/pdf`, 5 MB, random names, BLOB only)
- SQL injection (prepared statements only)
- XSS prevention (React escaping, no `dangerouslySetInnerHTML`)
- JWT handling (HttpOnly cookie, expiry, ownership checks)
- Input validation (lengths, formats, enums)
- Consent gate verification (no analytics without consent — client and server)

---

## Agent 7 - DEPLOY

Model configured in `.opencode/agents/*.md` / `opencode.json`.

Responsibilities:

- CI pipeline (GitHub Actions: PHP + Jest + SonarQube)
- Demo deploys: Render (backend-php, Docker), Vercel (frontend), TiDB Cloud (schema)
- Prod deploy: FTP/Plesk via `.opencode/skills/deploy/deploy-ftp.ps1`
- **DB migration rollout per environment** (manual: `mysql < db/migrations/NNN_*.sql`) after every DB merge
- Post-deploy verification: `GET /health` → `{"status":"ok"}`, `GET /db-check` → `success:true`, frontend 200, CORS
- Release branches (`release/*`) and annotated tags

Does NOT:

- Write application code
- Change the prod chain (`api.itprofi-4u.de`, `bewerbungs.itprofi-4u.de`, workflows) without explicit approval
- Commit secrets — creds live in dashboards, `.deploy/ftp.env`, `config/*.json` (gitignored)

Owns:

- `render.yaml`
- `frontend/vercel.json`
- `.github/workflows/test.yml`
- `.deploy/` (gitignored)
- Migration rollout notes in both READMEs

Hard Rules (from deploy skill):

1. CI green on head before merge; watch CI on `main` after merge.
2. Secrets never in git — in `render.yaml` only as `sync: false`.
3. Every DB change ships as: migration + `db/schema.sql` + `backend-php/tests/schema.sql` + updated `db/sql.uml` (ER diagram), then manual apply to demo (TiDB) and prod (Plesk).
4. After deploy verify `/health` and `/db-check`.
5. FTP creds only in `.deploy/ftp.env`; SFTP preferred over FTP (plaintext passwords).

---

## TASK MATRIX

| Feature | DB | Backend | Frontend | Jobs | Analytics | QA | Deploy |
|---|---|---|---|---|---|---|---|
| GDPR (consent save/withdraw) | X | X | X | | X | X | X |
| Cookie Banner | | | X | | | X | |
| Privacy Policy / Impressum | | | X | | | X | |
| Sonar Analysis & Bugfixing | | X | X | | | X | X |
| Legacy Cleanup (Node→PHP) | | X | | | | X | X |
| Performance / Error Handling | | X | X | | | X | |
| Audit Log | X | X | | | | X | X |
| Profile (incl. Title) | X | X | X | | | X | X |
| Photo Upload | X | X | X | | | X | X |
| Biography | X | X | X | | | X | X |
| Skills | X | X | X | | | X | X |
| Keywords | X | X | X | X | | X | X |
| Documents | X | X | X | | | X | X |
| PDF Portfolio (client) | | | X | | | X | |
| Job Search (deep-links) | | | X | X | | X | |
| Job Workflow (changeResumeStatus) | X | X | X | | | X | X |
| Letter Templates | X | X | X | | | X | X |
| Analytics Events | X | | X | | X | X | X |
| Analytics Dashboard | | | X | | X | X | |
| Responsive Layout | | | X | | | X | |
| Font Awesome | | | X | | | X | |
| Dark / Light Theme | | | X | | | X | |
| Social Login (Google/Microsoft) | X | X | X | | | X | X |
| Public Profile / PDF | X | X | X | | | X | X |
| Accessibility (WCAG) | | | X | | | X | |
| Full Redesign (UI Kit/UX) | | | X | | | X | |
| AI (adapter + features) | | X | X | | | X | X |

Rule: **Deploy X** wherever DB X (manual migration rollout) or CI/env changes are involved.

---

## Definition of Done (every task)

- [ ] Build passes (`npx tsc -p frontend --noEmit`, `npx eslint .` = 0 errors)
- [ ] Tests pass (`npm run test:all`, `cd backend-php && composer test`, `npm run test:e2e`)
- [ ] i18n: new strings in **both** `de/translation.json` and `en/translation.json`
- [ ] Documentation updated (both READMEs: Features + Deployment/migration + env vars)
- [ ] Code review (PR, CI green before and after merge)
- [ ] DB change? → migration + `db/schema.sql` + `backend-php/tests/schema.sql` + `db/sql.uml` together; Agent 7 rolls out to demo+prod and verifies `/health` + `/db-check`

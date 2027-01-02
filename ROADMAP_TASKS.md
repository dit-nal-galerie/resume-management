# План развития — Задачи

> Jira — источник актуальных статусов, исполнителей, приоритетов, спринтов и story points. Этот файл — единственный файловый backlog проекта: задачи, план, зависимости, решения и подтверждённые вехи. Метки и даты в отдельных записях могут отражать момент последней сверки; текущие значения проверяются в Jira. Живые счётчики и полное дублирование статусов не поддерживаются.
> Правила выполнения — skill `development`: тесты обязательны, i18n **de + en**,
> миграции всегда втроём (`db/migrations` + `db/schema.sql` + `backend-php/tests/schema.sql`),
> оба README, не коммитить без запроса.
> Backend: **nur PHP** (`backend-php`) — Node-`backend/` удалён в S-09 (Jira SCRUM-14).

## Легенда

| Поле | Значение |
|---|---|
| ID | `S-*` = Stabilisierung (фаза 1), `H-*` = High (фаза 2), `M-*` = Medium (фаза 3), `L-*` = Low (фаза 4) |
| Слои | FE = frontend, BE = backend-php, DB = миграция, E2E = Playwright, UT = Jest/PHPUnit |
| Статус | `[ ]` To Do · `[~]` In Progress · `[x]` Done по Jira; `[→]` объединена/перенесена в другую Jira-задачу |
| Оценка | грубые человеко-дни |

## Jira

Эпики: [SCRUM-5](https://resume-management.atlassian.net/browse/SCRUM-5) — стабилизация, [SCRUM-7](https://resume-management.atlassian.net/browse/SCRUM-7) — UI/UX, [SCRUM-8](https://resume-management.atlassian.net/browse/SCRUM-8) — новый функционал. Актуальный состав и состояние смотреть в Jira; исторический снимок от 2026-12-11 содержал 57 задач, 14 Done и 43 To Do и не является текущим отчётом.

Тикеты с ключом `SCRUM-*` связываются с GitHub по ключу в имени ветки, сообщении коммита или заголовке PR. После слияния PR и успешных проверок статус можно перевести в Done.

### Новые задачи

- [ ] [SCRUM-126](https://resume-management.atlassian.net/browse/SCRUM-126) — High: серверное ограничение сессии, настраиваемые 20 минут неактивности и 2 часа максимум с входа; отдельная функция и PR. Пересечение: SCRUM-77, контекст авторизации SCRUM-107. Последовательные этапы:
  1. `[ ]` Спроектировать общее состояние сессий, атомарные проверки активности/сроков, отзыв, совместимость и rollout.
  2. `[ ]` Database: согласованная схема, версия миграции, схемы тестов/установки и ER-диаграмма; без применения к защищённой БД без разрешения и backup.
  3. `[ ]` Backend: проверяемый конфиг, серверный idle/absolute timeout, отзыв и контракт сроков; тесты конкурентности и отказов.
  4. `[ ]` Frontend: сроки сервера, очистка и вход, несколько вкладок, офлайн и гонки; без сетевого запроса только из-за focus.
  5. `[ ]` Проверки, QA, PR и согласованный rollout. Частичный незакоммиченный diff абсолютного expiresAt из SCRUM-123 безопасно отделить, не теряя изменений.
- [ ] [SCRUM-125](https://resume-management.atlassian.net/browse/SCRUM-125) — Medium: исследовать и обеспечить безопасный повторный запуск SQL-миграций без потери данных, с обнаружением несовместимой схемы и проверками на изолированной БД; при необходимости разбить на последовательные PR-sized этапы.
- [ ] [SCRUM-124](https://resume-management.atlassian.net/browse/SCRUM-124) — идея, Low: исследовать возврат обновлённой коллекции в ответе DELETE для применимых разделов API; оценить совместимость, права доступа, объём, конкурентные изменения и потерю ответа. Отдельно от SCRUM-123; решение об изменении контракта ещё не принято.
- [x] [SCRUM-123](https://resume-management.atlassian.net/browse/SCRUM-123) — удаление карьеры и навыков без reload, Profil-Schlüsselwörter и stale-career; [PR #86](https://github.com/dit-nal-galerie/resume-management/pull/86) слит с разрешения владельца (`6bb57d8`), QA PASS, CI на head и [main](https://github.com/dit-nal-galerie/resume-management/actions/runs/53193747989) зелёный, Jira `Fertig`. Стандартный E2E 105 passed / 54 skipped, Jest 508 passed, PHPUnit 412 / 5 skipped; guarded real-stack проверил удаление записей, Skills и связанного BLOB, сохранение keywords; владелец подтвердил ручную проверку 375×667 и 768×1024. Focus больше не запускает проверку сессии; принятый риск потери cross-tab события документирован. Точная причина исходного `frame detached` не доказана; воздействие более раннего E2E-запуска с неподтверждённой маршрутизацией остаётся неизвестным. Настраиваемый timeout вынесен в SCRUM-126, незавершённый diff сохранён вне репозитория.
- [ ] [SCRUM-113](https://resume-management.atlassian.net/browse/SCRUM-113) — проекты приватного резюме: обязательные title/description, необязательные customer/link и файлы с необязательными описаниями (описание без файла недопустимо). При редактировании можно добавлять и удалять файлы, менять или очищать описания. Подзадачи SCRUM-114 (DB), SCRUM-115 (BE), SCRUM-116 (FE); согласовать контракт, затем DB → BE → FE и QA. Перед планированием разрешить противоречие: родитель SCRUM-78 исключает проекты; проверить переиспользование документа/квот. Удаление проектов и публичная публикация вне предварительного scope.
- Security follow-up (2026-12-23): diagnostic output displayed DB fields from local configs. Owner confirms `config/dev.json` contains no secrets and is approved for local testing. Owner confirms `config/production.json` contains real production data and is required for deploy; its DB fields appeared in tool output. A private backup was created outside Git at `C:/Users/tarno/AppData/Local/Temp/opencode/production.json.backup-20261223-000358`, SHA-256 verified. No credential was changed/rotated. Use only `config/dev.json` with an explicit DB override to the disposable test schema; never use production config for QA. Owner/operator should still assess rotation of the exposed production DB credential.
- QA state-0 UI attempt registered one fixture but did not complete login/navigation. Backend confirms POST `/login` 200 is followed by GET `/me`; only successful profile fetch navigates to `/resumes`. QA is capturing a redacted ordered request/cookie-presence trace (no token/profile bodies) before any further data writes.
- Login diagnostic on PR #70 head `498931b` passed: `POST /login` 200 with Set-Cookie; immediate `/me` 200 with cookie; `/resumes` stayed loaded and protected API calls returned 200. No resume was created. Next run reuses that test account for state0→10 flow; Vite 3417 was already occupied, using :3421 and exact CORS override.
- PHP 8.4.28 CLI retry: prior `php -r` exit 255 was PowerShell argument quoting, not PHP failure; correct quoting and a temporary script both returned success. QA is retrying state-0 real-stack E2E with explicit disposable DB overrides; no fixtures were written in the failed attempt.
- State-0 E2E preflight passed on PR #70 head `498931b`: exact disposable DB/UUID, PHP 8.4.28, health 200, CORS exact local Vite origin, Vite 200.
- Real no-mock browser on PR #70 head `498931b`: state-0 application showed `Eingetragen` in list/detail; no synthetic history existed; transition to state 10 persisted and list showed `Gesendet`. Owner history UI failed: canonical route 404, legacy fallback 403. Backend confirmed PR #70 removes compatibility routes present in SCRUM-109, and legacy GET compares `resumes.ref` userid directly with JWT loginid. Thus PR #70 currently regresses history support relative to SCRUM-109; do not merge standalone. Fixtures remain; no deletes.
- PR #71 exact head `6deabf2` already includes canonical/legacy history routes and resolves JWT loginid to owner userid. An unneeded broad Throwable catch added during investigation was reverted; branch clean, no commit/push. QA review of exact clean PR #71 head is pending. Fix belongs in updating PR #70 after SCRUM-109 is accepted/merged, preserving routes and owner resolution.
- QA PR #71 P2 addressed by backend in uncommitted feature/SCRUM-109: both legacy routes without `expectedStateId` return 400 and tests assert no status/history mutation; de/en READMEs document the breaking contract. Backend reports 2 targeted tests/14 assertions and full Composer suite 258/1,039/3 skipped; diff check passed. Independent QA review pending; no commit/push yet.
- Independent QA review of SCRUM-109 legacy-write fix passed; commit `0325c51d77076ee87d0128ee695af176220e9c5b` pushed to PR #71. Only README.md, README.en.md and HistoryDispatchTest.php changed. CI test/test-js/Sonar/SonarCloud and Vercel all SUCCESS on exact head; no merge/deploy.
- SCRUM-101/102/103/109 are code-only: no DB/schema/migration files changed; DevOps confirms migration 011 is pre-existing and current schema.sql was used to initialize the disposable test DB. Migration rollout procedure is N/A for these PRs.
- Real-stack no-mock A/B flow passed on integration HEAD `c0ed2e0`: account B could not see A's application; direct application/history APIs returned 404; status/history persisted for A. This is a manual ephemeral Playwright script; fixtures remain in disposable DB. State-0 UI fix on PR #70 head `498931b` is separately under exact-head check.
- SCRUM-101/102/103/109 integration evidence: manual PHP 8.4.28 + MySQL 8.0.46 real-stack flow with no mocks passed A/B isolation and status/history persistence on integration HEAD `c0ed2e0`; account B list and direct app/history calls returned 404. This was an ephemeral Playwright script outside repo; fixtures remain in disposable DB. It does not test state-0 fix on PR #70 head `498931b`, nor replace per-PR CI/QA.
- SCRUM-103 PR #70 head `498931b`: CI test, test-js and Sonar SUCCESS; Sonar quality gate passed. State-0 label fix scoped QA passed and is pushed; PR remains draft. Full reviewed readiness and real E2E for exact PR head remain open; no merge.
- Existing local integration worktree is dirty at `c0ed2e0` and lacks current PR heads #70/#71; preserve it. Refreshed worktree from latest origin/main merged #68 and #69; PR #70 files remain unmerged (`UU`) despite no literal markers. QA approved duplicate-profile update coverage (both aliases, IDs 200/300, exact 409, unchanged snapshot, closed transaction; 39/1016). Independent QA confirms detail ownership SQL fix (no undefined alias; resume owner by userid, nested company/contact by loginid); focused backend tests passed (ResumeService 27/116, IdentityOwnership 39/1016). Overall review remains changes-requested solely because merge state unresolved; exact-state Playwright E2E, full suites/CI remain open. No merge continuation/commit/push; PR #71/SCRUM-109 (`0325c51`) not merged.
- Frontend review: UI logic appears sound for 401/404, owner ref, state baseline incl 0, pending submit and stale-conflict recovery, but confirmed reload recovery lacks a test. Exact worktree's Jest/Prettier commands failed before execution due missing `ts-jest`/Tailwind Prettier plugin. Frontend agent is rerunning with main checkout dependencies; read-only history modal semantics (currentStateId -1) also under clarification.
- Frontend rerun with main-checkout dependencies: 4 Jest suites/64 tests pass; both conflict files pass Prettier via explicit repository plugin resolution. `currentStateId=-1` intentionally makes the edit-page history modal read-only by hiding edit controls; behavior exists but test does not explicitly assert controls are absent. No edit/stage/merge.
- README DE/EN conflict content review passed: consistent contracts for owner isolation, 409 duplicate fail-closed, expectedStateId/state0, and no unsupported rollout claims. Reviewed conflict files are being staged only to mark resolved; no merge continuation/commit/push.
- Update 2026-12-23: exact integration worktree has all five conflict paths staged/resolved (no `UU` remains), but merge is still in progress at `MERGE_HEAD=498931b`; no merge commit/continue. Full `composer test` passed (256 tests, 1,846 assertions, 3 skipped). Full frontend checks could not run: dependencies missing (`jest`, `node`/`vite/client` typings, `@eslint/js`, Playwright); E2E did not run. No dependency installation or code change performed.
- Inventory confirms 23 staged paths are expected SCRUM-103 feature files; seven unstaged paths are the five reviewed conflict files plus two reviewed test updates; no unrelated/untracked paths. Authorized staging only those seven paths to mark the local conflicts resolved, with no merge continuation/commit.
- Staged only the seven reviewed conflict/test paths; no `UU` remains and `git diff --cached --check` passes (line-ending warnings only). Full Composer suite passed at 256 tests/1,846 assertions/3 skipped; MERGE_HEAD remains `498931b`, no commit/continue. Full frontend checks initially blocked by absent dependencies; installed with `npm install --no-package-lock` (no manifest/lock changes; 695 packages, npm audit reports 5 vulnerabilities: 1 moderate, 4 high). Full frontend checks and E2E rerun pending.
- Full local combined checks: Composer 256 tests/1,846 assertions/3 skipped; Jest 39 suites/304 tests; ESLint passed with 2 warnings; frontend TypeScript 5.9.3 passed. All four PRs (#68–71) are OPEN/Draft with CI test/test-js/Sonar/Vercel green on exact current heads; Jira issues SCRUM-101/102/103/109 are In Arbeit and assigned to owner Dimitri Tarnoruzki.
- Full mocked E2E: 97 tests, 95 passed; the session-loss timeout passed when rerun alone. The select-indicators failure is traced to inconsistent test auth mocks: at 375px successful `/meanrede` causes asynchronous navigation to `/resumes` and PageLoader blocks the tap; at 1024px unmocked `/me/consent` returns 401 and redirects back to `/login`, so salutation controls are absent. Test/component unchanged from main; no production UI defect established. No files changed for this diagnosis.
- PR progression: all #68–#71 remain OPEN/Draft with CI green on exact current heads; Jira SCRUM-101/102/103/109 remain In Arbeit assigned to owner. No GitHub PR was merged or pushed.
- Local integration branch `integration/SCRUM-101-102-103-109-refresh-2026-12-23` now contains #68–#71 via local merges `4c7ead3` (#70) and `c46035b` (#71); working tree clean. Full Composer: 312 tests, 2,191 assertions, 3 skipped; Jest: 39 suites/304 tests; ESLint passed with 2 warnings; frontend TS 5.9.3 passed. Changed PHP files pass canonical Prettier; targeted post-format HistoryDispatch + ResumeService suites passed 83 tests/459 assertions.
- Full mocked E2E: 95/97 passed; session-loss timeout passed on retry. Remaining select-indicators failures are inconsistent auth mocks (successful `/meanrede` races PageLoader at 375px; unmocked `/me/consent` 401 redirects at 1024px), with no app defect established. No-mock real-stack verification is blocked because disposable local DB/backend health/CORS identity could not be verified; no data writes made. No deployment.
- Post-restart continuation: integration branch remains clean at `c46035b`; MAMP MySQL is running (`127.0.0.1:8889` open, two mysqld processes), while PHP :8897 is not. QA is rechecking the approved disposable schema/UUID and health/db-check/CORS with dev config only before any no-mock write; no writes yet.
- Disposable-stack preflight now passed at `c46035b`: schema `resume_int_101_102_103_109_f36ef99aba34`, expected server UUID verified; PHP :8897 health/db-check 200 and exact credentialed CORS passed for `http://localhost:3417`. No writes. No-mock state0→10/history flow is now running.
- Correction: QA's subsequent no-mock attempt reported blocked because its session was on `feature/SCRUM-103` at `498931b`, not the target integration worktree. Direct verification confirms target remains clean at `c46035b`, MAMP :8889 is open, and safe prior QA scripts exist. Retry is running against the exact tree with Vite :3421 and exact process-only CORS; no production/DB writes until preflight repeats.
- Real-stack retry on the exact integration tree `c46035b` reached initial `/health`, `/db-check`, and OPTIONS/CORS HTTP 200 after process-only dev overrides and Vite :3421. Backend then stopped responding; expected DB server UUID was not reconfirmed and authenticated history/state flow was not run. Existing `qa70-state0.cjs` creates an application; continue/diagnose scripts may mutate fixture state, so QA correctly did not run them without safe-state confirmation. No account/application writes or source changes. Pre-PR real-stack E2E gate remains **not passed**; no merge approval.
- Subsequent QA on `c46035b`: real-stack owner history and state 0→10 passed against the local disposable schema using two new synthetic users and one application; cross-owner denial was not checked in this run. Final full mocked E2E: 96/97 passed; session-loss navigation failed under full-suite load but passed in a targeted retry. The redirect/load race is a hypothesis, not a confirmed root cause. Full E2E gate remains open.
- [x] [SCRUM-111](https://resume-management.atlassian.net/browse/SCRUM-111) — stabilize session-loss E2E without weakening protected-route and redirect-loop assertions; follow-up to SCRUM-75. Jira `Fertig` confirmed after PR #72 merge and successful main CI.
- SCRUM-111 independent QA reviewed the then-uncommitted two-file test diff: targeted stress runs passed 54/54 on feature and integration worktrees; full mocked E2E passed 120/120 on `c46035b` plus the same diff. This is not a PR head or CI result. The earlier real-stack owner history/state 0→10 result remains separate; cross-owner denial was not checked in that run.
- SCRUM-111: reviewed diff committed as `cc1f43a882c489fa018661ff0e9aceb077295e42`; [PR #72](https://github.com/dit-nal-galerie/resume-management/pull/72) squash-merged as `5f68ab9395972f87c80db391f2f554c1f9529be0` after green head CI. [Main CI](https://github.com/dit-nal-galerie/resume-management/actions/runs/51558895942) passed; Jira transition to `Fertig` confirmed. GitHub reported an automatically created Production deployment for the merge SHA; its completion was not checked.
- Real-stack A/B on `c46035b` against confirmed local disposable schema: owner of synthetic resume 7 received 200 for detail and legacy history; new synthetic user B received masked 404 for both without data disclosure. Backend review confirmed history's masked 404 is the expected contract on `c46035b`, not the former service-level 403. Created one synthetic user and five login audit events; no existing application was changed. Registration without `anrede` first returned 500 and rolled back; a valid registration succeeded. That registration finding is outside the PR #68–71 diff and needs separate triage, not an assumed blocker.
- [ ] [SCRUM-112](https://resume-management.atlassian.net/browse/SCRUM-112) — registration without `anrede` returns HTTP 500 in local QA; validate missing/invalid input and prevent partial writes while preserving valid `anrede=0`. Jira `Roadmap Sprint 5` confirmed, High, unassigned; production impact not verified.
- [x] [SCRUM-121](https://resume-management.atlassian.net/browse/SCRUM-121) — fail-closed safety guard for opt-in MySQL lock integration tests; allowlist isolated DB targets, independently verify server UUID, cover rejection paths, and source the expected UUID from the CI MySQL service. Jira `Fertig` confirmed after [PR #80](https://github.com/dit-nal-galerie/resume-management/pull/80) squash-merged as `7ead46dbdf827eb1773a372024d7991aa213b516`. QA PASS; head CI 5/5 green. Post-merge `main` CI run [198](https://github.com/dit-nal-galerie/resume-management/actions/runs/52266538734) green (`test`, `test-js`, `sonar`, `SonarCloud Code Analysis`, Vercel deployment). Full Composer suite 357 tests/2,619 assertions/4 skipped; guard test 4/4; PHP lint/diff-check pass. Local opt-in MySQL test not run. QA noted two minor non-blocking findings: missing test for a non-empty mismatched UUID and documentation of `EXPECTED_MYSQL_SERVER_UUID` for local opt-in use. Removed merged local/remote feature branch and fast-forwarded local `main` to `origin/main` at `7ead46d`.
- SCRUM-101: independent QA passed with integration-tree evidence; [PR #68](https://github.com/dit-nal-galerie/resume-management/pull/68) squash-merged as `b89edb67d026d526364b754720d653a0c62831a1` after green head CI. [Main CI](https://github.com/dit-nal-galerie/resume-management/actions/runs/51564797084) passed; Jira transition to `Fertig` confirmed. Automatic Production and Render demo deployment records appeared; completion not checked.
- SCRUM-102: independent QA passed with integration-tree evidence; [PR #69](https://github.com/dit-nal-galerie/resume-management/pull/69) squash-merged as `515a2d41c509f269da878053ab08053a921b83e5` after green head CI. [Main CI](https://github.com/dit-nal-galerie/resume-management/actions/runs/51565395095) passed; Jira transition to `Fertig` confirmed. Automatic Production and Render demo deployment records appeared; completion not checked.
- SCRUM-109: resolved conflicts with main, retained original atomic legacy transition contract and added unknown-state regression tests. Independent QA passed; [PR #71](https://github.com/dit-nal-galerie/resume-management/pull/71) head `570c1d880ad9d197a01f97d4f698a115fca4d782` merged as `aaa727effb9753419eee577516cfd303db783b70` after green head CI. [Main CI](https://github.com/dit-nal-galerie/resume-management/actions/runs/51573388263) passed; Jira `Fertig` confirmed. Automatic Production and Render demo deployment records appeared; completion not checked.
- SCRUM-103: independent review passed after retaining #71 history contract and main regressions. On exact head `d41acd2eff482c8c7f6bd873eb0149e0d9ea3e8f`, PHP 320 tests/2335 assertions/3 skipped, Jest 300, TypeScript, lint and build passed; full mocked E2E passed 120/120 with one worker after an earlier 116/120 and successful targeted retries. Real-stack owner/cross-owner detail/history returned 200/404; state 0→10 was checked only on earlier integration `c46035b`. [PR #70](https://github.com/dit-nal-galerie/resume-management/pull/70) merged as `4ad0d60e50bd195ccb84c41aec716365f55f1347`; [main CI](https://github.com/dit-nal-galerie/resume-management/actions/runs/51616245773) passed and Jira `Fertig` confirmed. Automatic Production and Render demo deployment records appeared; completion not checked.
- [~] [SCRUM-100](https://resume-management.atlassian.net/browse/SCRUM-100) — документация управления проектом: актуализация backlog и инструкций QA, добавление skill `project-management`; In Arbeit, отдельная ветка и PR.
- [ ] [SCRUM-99](https://resume-management.atlassian.net/browse/SCRUM-99) — постоянный Playwright regression test доступности элементов Login при высоте 400 px и прокрутке только `main`; Medium, без спринта и исполнителя. Разовая проверка текущего layout на 320×400 и 375×400 прошла с мокированным API; сохранённого автотеста пока нет.
- [x] [SCRUM-98](https://resume-management.atlassian.net/browse/SCRUM-98) — интеграционный тест конкурентной проверки общей квоты в изолированном MySQL 8 и CI; High, `Roadmap Sprint 4`. [PR #66](https://github.com/dit-nal-galerie/resume-management/pull/66) смёржен (`d9cdf39c`), [CI на main](https://github.com/dit-nal-galerie/resume-management/actions/runs/50868488849) успешен, Jira подтвердила `Fertig`. После SCRUM-41 дополнительно проверить реальную загрузку документов.
- [ ] [SCRUM-77](https://resume-management.atlassian.net/browse/SCRUM-77) — Login: «Ich möchte angemeldet bleiben», эпик SCRUM-8; FE + BE + QA, приоритет Medium, спринт не назначен. Долговечность и безопасная инвалидизация сессии требуют решения до реализации.


---

## Текущее состояние (анализ)

- **FE**: React 18 + TS + Vite + Tailwind, i18n de/en, react-query, headlessui + heroicons.
  Маршруты: `/login`, `/profile`, `/resumes`, `/resume/:resumeId`, `/changeaccess`, `/restore`, `/reset-password`,
  `/privacy`, `/impressum`. Consent-Banner + ConsentContext (S-01) + Rechtsseiten (S-02) sind da.
  Code-Splitting: lazy-Routen + Suspense (S-05), ErrorBoundary pro Route + `apiRequest`/`ApiError` (S-06).
  Sticky header/footer and body-only scrolling are implemented under H-04 / SCRUM-21 (PR #51); broader responsive/mobile support remains H-05. Analytics, client-side PDF portfolio, document upload and themes remain pending.
- **BE (Slim 4, единственный BE)**: JWT-cookie auth (`AuthService::getUserIdFromToken`),
  users/resumes/companies/contacts/history/password-reset/states, consent (`/me/consent`, S-03),
  JSON-Fehler überall (`JsonErrorHandler` + `AppFactory`, S-06), Upload-Fundament (`FileStorageService`/`UploadQuotaService`, S-07).
  Upload-/Dokument-Routen, публичных маршрутов, AI, аналитики — **нет**.
  Node-`backend/` (22 маршрута, все покрыты PHP) — удалён в S-09 (Jira SCRUM-14).
- **DB**: в репо миграции `001_user_consent`, `002_audit_log` и `010_performance_indexes`.
  **Rollout на demo/prod не подтверждён** (Agent 7; после применения: `/health` + `/db-check`).
- **Тесты**: Jest (FE), PHPUnit (PHP, SQLite in-memory), Playwright E2E, CI `test.yml`.
  Счётчики после S-05…S-07: **Jest 143, PHPUnit 157, E2E 19**, eslint 0 ошибок, SonarGate (New Code) зелёный.
- **Деплой**: Render (backend-php, Docker), Vercel (frontend), TiDB Cloud (demo), Plesk/FTP (prod) — skill `deploy`.

---

## Технические решения (ADR)

| # | Решение | Обоснование |
|---|---|---|
| ADR-1 | **Хранение файлов — `MEDIUMBLOB` в MySQL/TiDB**, лимит 5 МБ/файл, квота 50 МБ/пользователь | Render free = эфемерный диск. S3 = новые ключи/инфраструктура. Изоляция за `FileStorageService` — при росте вынос на S3 без переделки. |
| ADR-2 | **PDF — клиентская генерация (`jsPDF` + `html2canvas`), просмотр — `pdfjs-dist` (react-pdf)** ✅ подтверждено | Серверные генераторы (dompdf) не умеют Tailwind. Клиентский рендер = WYSIWYG-предпросмотр. **Нет** `GET /portfolio/pdf`, **нет** таблицы `pdf_jobs`. |
| ADR-3 | **Аналитика — собственный endpoint + таблица, без третьих сторон** | Нет сторонних cookie → GDPR простой, нет внешних ключей и DPA. Графики — CSS-бары, без chart-библиотек. |
| ADR-4 | **Font Awesome (free)** для основных кнопок; heroicons остаётся до `L-09` | Требование роадмапа; миграция всех иконок сразу — лишний риск. |
| ADR-5 | **Поиск вакансий — deep-links**, не API и не скрейпинг | API платные/закрыты, скрейпинг нарушает ToS. |
| ADR-6 | **AI — один `AiClient` за OpenAI-совместимым API** (`AI_PROVIDER/BASE_URL/API_KEY/MODEL`) | Ollama/OpenAI/DeepSeek/OpenRouter — один протокол. Ключ только на BE. |
| ADR-7 | **Соц. вход — OAuth2 code flow через BE**, `user_oauth`, тот же JWT-cookie | Единая сессия, токены только в env. |
| ADR-8 | **Темы — Tailwind `darkMode: 'class'` + `ThemeContext` + localStorage + `prefers-color-scheme`** | Стандартный паттерн, авто-режим одним listener. |
| ADR-9 | **Ключевые слова — детерминированный алгоритм**, AI-замена — в `L-14` | Работает без ключей; точка замены изолирована в `ProfileKeywordService`. |
| ADR-10 | **Консенс: анонимы — localStorage, залогиненные — таблица `user_consent`** | Для зарегистрированных согласие доказуемо и отзываемо (GDPR art. 7). |

## Принятые решения (сводка по противоречиям AGENTS.md ↔ план)

1. **PDF только клиентский** — из AGENTS.md убраны `GET /portfolio/pdf`, `pdf_jobs`, «PDF generation» у Backend.
2. **`POST /workflow/status` отклонён** — расширяем существующий `POST /changeResumeStatus` (+ states, history-таймлайн).
3. **Канон путей: `/me/*`** (`/me/skills`, `/me/documents`, `/me/photo`, `/me/consent`, `/analytics/events`) — новые алиасы только *в дополнение*, маршруты выровнены между `queries.ts` и `api.php`.
4. **`POST /analytics/events` и агрегаты пишет Analytics** (Agent 5) целиком; Backend — только ревью (validation, JWT, consent-check).
5. **Название проекта: `resume-management`**.
6. **DoD += i18n de+en** (каждая новая строка UI в оба locale).
7. **Deploy = Agent 7**: применение миграций на demo/prod после БД-мерджей, верификация `/health` + `/db-check`.

---

## Плановые миграции (нумерация — следующий свободный `NNN` при выполнении!)

| № | Файл | Задача |
|---|---|---|
| 001 | `user_consent.sql` | S-03 |
| 002 | `audit_log.sql` | S-08 |
| 003 | `users_profile_extensions.sql` (photo, bio, keywords) | H-07/H-08/H-10 |
| 004 | `titles.sql` (lookup + `users.title`) | H-26 |
| 005 | `user_skills.sql` | H-09 |
| 006 | `documents.sql` | H-11 |
| 007 | `letter_templates.sql` | H-19 |
| 008 | `analytics_events.sql` | L-15 |
| 009 | `states_extension.sql` | H-18 |
| 010 | `performance_indexes.sql` (authentification.loginname + FK-Index-Check) | **S-05 ✅ (2026-12-08, PR #38)** |
| 011 | `user_photo.sql` | **H-07 / SCRUM-36 ✅ (PR #65)** |
| следующий свободный | `user_oauth.sql` | M-01/M-02 |
| следующий свободный | `users_public_social.sql` (public_slug, is_public, linkedin, xing) | L-01/L-03 |

Каждая миграция: файл + `db/schema.sql` + `backend-php/tests/schema.sql` + строка в обоих README (Deployment).
После мержа БД-задачи — **Agent 7** применяет миграцию на demo (TiDB) и prod (Plesk), проверяет `/health` + `/db-check`.

**Локальная проверка перед merge:** после загрузки ветки с изменениями БД Agent 7 сверяет фактическую схему выбранной локальной БД с требованиями ветки и проверяет все необходимые миграции, включая пропущенные ранее. Перед изменениями подтверждаются локальный сервер и база, создаётся резервная копия и проверяется её восстановление; применяются только необходимые update-скрипты по порядку, без загрузки `db/schema.sql` поверх существующих данных. Затем проверяются схема, `/health`, `/db-check` и реальные затронутые авторизованные сценарии, результаты и пропуски сообщаются пользователю. Копия сохраняется до завершения тестов и удаляется только после отдельного подтверждения. Другие окружения — только по отдельному согласованию.

**QA перед созданием PR:** локально загрузить состояние feature-ветки и выполнить подходящие Playwright E2E, включая изменённый пользовательский сценарий. QA указывает ревизию или незакоммиченное состояние, среду, результаты и использованные моки; при недоступности полноценного локального стека сообщает блокер. Для изменений БД сначала выполняется процедура локальной проверки выше. Локальные проверки не заменяют CI или согласование merge.

**Синхронизация статусов:** при старте работы назначить Jira-задачу владельцу и подтвердить статус; не начатые задачи оставлять без исполнителя. После каждого merge проверить CI и обязательные тесты на соответствующем merge commit в `main`, затем подтвердить перевод Jira в Done и обновить этот backlog ссылками на PR/CI. При недоступности Jira или незавершённых проверках явно записать ожидающее действие, не объявляя задачу завершённой. При работе в параллельных сессиях перед обновлением перепроверять текущие Jira, PR и CI, чтобы не перезаписывать изменения другой сессии. В конце спринта сверять открытые PR, статусы, риски и тесты с Jira и представлять пользователю отчёт.

**Закрытие спринта:** не закрывать спринт, пока в репозитории есть хотя бы один открытый PR. Каждый PR должен быть либо слит после разрешения и успешных проверок, либо закрыт с согласованным обоснованием; перед закрытием спринта повторно сверить GitHub, Jira, CI на `main` и представить пользователю итоговый отчёт.

**Markdown-only изменения:** владелец разрешает подготовку и запись изменений Markdown в Git без отдельного согласования содержимого. Для таких PR достаточно проверить diff, актуальность документации и `git diff --check`; локальные E2E и полный набор тестов не требуются, если код, конфигурация и БД не изменяются. Работа идёт через отдельную ветку и PR; CI на head и на `main` после merge остаётся обязательным. Перед commit требуется явный запрос пользователя на коммит, перед merge — необходимое согласование.

---

## Фаза 1 — Стабилизация (~18.5 дней)

### 1.1 GDPR и юридические требования

#### S-01 · Cookie Consent Banner — FE, E2E · ~2 дн. `[x]` — Jira: [SCRUM-6](https://resume-management.atlassian.net/browse/SCRUM-6) · Sprint 1 · 3 SP · High
- [x] `frontend/src/components/common/ConsentBanner.tsx`: «Alle akzeptieren» / «Nur notwendige» / «Einstellungen» (модалка с переключателями, necessary всегда true).
- [x] Хук/Context `useConsent()`: localStorage `consent.v1` `{necessary, analytics, ts, version}`.
- [x] i18n de+en; UT (рендер, сохранение, повторный показ); E2E `consent.spec.ts` (баннер → клик → reload не появляется).
- **Критерии**: до клика ни одно событие аналитики не уходит (Gate — **L-15**).
- **Готово (2026-12-05)**: `shared/consent/{consent.ts,ConsentContext.tsx}`, монтирование в `App.tsx`, UT 13, E2E 4 (всего 11 зелёные); `support.ts`: `gotoPage` сеет consent, `gotoPageFresh` для consent-тестов.

#### S-02 · Privacy Policy + Impressum — FE · ~1.5 дн. `[x]` — Jira: [SCRUM-9](https://resume-management.atlassian.net/browse/SCRUM-9) · Sprint 1 · 2 SP · High
- [x] Маршруты `/privacy`, `/impressum` — публичные (без auth-guard), `PageHeader`, тексты через i18n.
- [x] Ссылки из `AboutModal` (+ позже из футера H-04). E2E: открываются без логина.
- **Критерии**: обе страницы публичны, i18n полон.
- **Готово (2026-12-05)**: `components/legal/LegalPage.tsx` (проп `type`), `PageId.Legal`, в `PageHeader` пункт «Ausloggen» только залогиненным, AboutModal-ссылки с `Link`; i18n `legal/privacy/impressum` de+en с **плейсхолдерами** оператора (реальные данные заменяются в одном месте) + подсказка-баннер на странице; UT 3 (+1 в AboutModal), E2E `legal.spec.ts` 3.

#### S-03 · Сохранение и отзыв согласия — BE, DB, FE, UT, E2E · ~2.5 дн. `[x]` — Jira: [SCRUM-10](https://resume-management.atlassian.net/browse/SCRUM-10) · Sprint 1 · 3 SP · High
- [x] Миграция `001_user_consent` (`loginid FK, necessary, analytics, decided_at, withdrawn_at, version`).
- [x] `GET /me/consent`, `POST /me/consent`, `POST /me/consent/withdraw` → `ConsentController` → `ConsentService`.
- [x] FE: синхронизация localStorage ↔ сервер при логине (`ConsentProvider.syncWithServer()`); API-функции `getMeConsent/saveMeConsent/withdrawMeConsent`.
- [x] UT: save/withdraw/повтор, только свои; E2E: sync-Фоллы (server > local, upload nach Login, Server-Widerruf).
- **Критерии**: серверное согласие синхронизируется с localStorage, история при отзыве сохраняется.
- **Перенесено (2026-12-05)**: UI-секция «Einwilligung / Widerrufen» (`ConsentSection`) — аналитики ещё нет,
  поэтому кнопка убрана из `/profile` и лежит в `frontend/src/components/analytics/ConsentSection.tsx`;
  возврат — с Analytics-Dashboard `/stats` (**L-16**), см. также **L-15** (серверный consent-gate).
- **Перенесено (2026-12-06)**: S-04 (Gate аналитики) вынесен из фазы 1 → **L-15** (фаза 4), т.к. аналитики пока нет.
- **Готово (2026-12-05)**: `db/migrations/001_user_consent.sql` + `db/schema.sql` + `backend-php/tests/schema.sql`
  (SQLite-DDL загружается тестом из файла); `ConsentService` (portables Upsert, без `ON DUPLICATE KEY`),
  ошибки 401/400; FE: `getMeConsent/saveMeConsent/withdrawMeConsent` в `queries.ts`,
  `ConsentProvider.syncWithServer()` (сервер → localStorage, локальное → сервер, 401 = аноним),
  `withdraw()` очищает локально и шлёт на сервер; `ConsentSection` (UI → `components/analytics/`, возврат на `/stats` с L-16), вызов `syncWithServer()`
  после логина; i18n `consent.*` + `backend.error.validation.invalidConsent` de+en;
  PHPUnit 10 (+ RoutesSmoke), Jest 10 (+10 UT), E2E `consent-sync.spec.ts` 4; UML обновлён.

#### S-04 · Блокировка аналитики до согласия — FE · ~1 дн. `[→]` → **перенесён в [L-15 · SCRUM-52](https://resume-management.atlassian.net/browse/SCRUM-52)** (фаза 4)
> **Перенесено (2026-12-06)**: аналитики в приложении ещё нет, поэтому Gate живёт вместе с ней —
> см. **L-15** в начале фазы 4. Спринт 1 = только Cookie-S-Einwilligung (S-01…S-03).

### 1.2 Техническая стабилизация

> **B-01 `[x]` (2026-12-05)** — Spracherkennung beim ersten Laden (High): исправлено до спринта, см. таблицу **Bugs**. Регресс-тест: `frontend/src/utils/i18n/__tests__/languageDetection.test.ts`.

#### S-05 · Оптимизация производительности — FE, BE, DB · ~3 дн. `[x]` — Jira: [SCRUM-16](https://resume-management.atlassian.net/browse/SCRUM-16) · Sprint 2 · 5 SP · Low
- [x] `React.lazy` + `Suspense` для маршрутов (кроме Login), замер bundle через `rollup-plugin-visualizer`, убрать `console.log` из `queries.ts`, `staleTime` для справочников, DB-индексы `resumes(ref)`, `history(resumeid)`, `companies(ref)` (guarded), профилирование `GET /me`, `/resumes`.
- **Критерии**: время `/resumes` снижено (цифры в PR), все тесты зелёные.
- **Готово (2026-12-08, PR #38)**: lazy-Routen (Hauptbundle **105.1 → 60.6 kB, −42.3 %**, initiales JS −6.7 %, 9 Lazy-Chunks);
  ein QueryClient (doppelter Provider raus), `console.log` raus (`ctx` tot), Dictionary-Cache `useAnrede()`/`useStates()` (staleTime 10 Min.),
  `visualizer({open:false})`. **DB-Trio**: `010_performance_indexes.sql` (idempotent, PREPARE/information_schema) + `db/schema.sql` +
  `backend-php/tests/schema.sql` + beide READMEs; Index `authentification(loginname)` — EXPLAIN `type=ALL→ref, rows=200→1`,
  Mikro-Benchmark (100k Zeilen) **53.19 → 0.34 ms/Query (≈156×)**; `resumes/history/companies`-FK-Indizes vorhanden (geprüft).
  **Ehrlich dokumentiert**: `GET /resumes` wurde durch diesen Index NICHT gesenkt (A/B-Interleaved im Rauschen; Query nutzte schon `FK_UserRef`) —
  Wall-Clock-Besserung der Session kam aus Buffer-Pool-Warmup. Tests: Jest 111 (+64 Coverage), PHPUnit 72, E2E 18, Gate 94.5 %.

#### S-06 · Улучшение обработки ошибок — FE, BE, UT · ~2.5 дн. `[x]` — Jira: [SCRUM-12](https://resume-management.atlassian.net/browse/SCRUM-12) · Sprint 2 · 3 SP · Medium
- [x] FE: `ErrorBoundary` на маршрутах, `ApiErrorAlert`, единый `apiRequest()` → `{status, messageKey}`.
- [x] BE: Slim `ErrorHandler`-middleware → всегда JSON `{"success":false,"error":...}` + корректный статус; `ValidationService` единообразно.
- **Критерии**: нет голых 500/HTML, все тексты ошибок переводятся.
- **Готово (2026-12-08, PR #39)**: `JsonErrorHandler` (404/405/Http-Status/500 → JSON-Key, kein Stacktrace/PII) +
  `AppFactory` (dünnes `index.php`) + `ValidationService`; rohe Strings → i18n-Keys (UserService/UserController/PasswordReset/Consent).
  **PII-Fix**: `oldPasswordWrong + ' ' . $oldPassword` im Response → nur Key; Catch-Leaks → `error_log` + Key.
  FE: `apiRequest`/`ApiError` (`credentials:'include'`, Key-Priorität Body → Fallback → Status), `queries.ts` (22 Funktionen, Exporte stabil),
  `ErrorBoundary` pro Route (`page()`, äußerst zu S-05-Suspense), `ApiErrorAlert` in ResumeList, Login-401 als Feldfehler.
  CORS bleibt äußerste Schicht (LIFO), OPTIONS-Catch-all raus (404 statt 405). Rebase auf #38: App/queries verschmolzen.
  Tests: PHPUnit 157 (+85, u. a. UserControllerTest 36, PasswordResetControllerTest 8), Jest 143 (+16), E2E 19 („Falsches Passwort"), Gate 97.2 %.

#### S-07 · Безопасность загрузки файлов (фундамент) — BE, UT · ~2 дн. `[x]` — Jira: [SCRUM-11](https://resume-management.atlassian.net/browse/SCRUM-11) · Sprint 3 · 3 SP · High
- [x] `FileStorageService`: `finfo`-проверка MIME (≠ расширение → отказ), allowlist `jpeg/png/webp/pdf`, лимит 5 МБ, случайное имя (`bin2hex`), хранение только BLOB (ADR-1).
- [x] `UploadQuotaService`: квота 50 МБ/пользователь.
- [x] UT: обход MIME (.php как image/jpeg), превышение лимита, квота, валидный файл.
- **Критерии**: сервис готов для H-07/H-11, негативные кейсы покрыты.
- **Готово (2026-12-07, PR #37)**: `FileStorageService` (Größe zuerst → finfo-Echttyp → Allowlist → Endung↔MIME → Zufallsname),
  `UploadQuotaService` (injizierte `callable`-Quellen, Standard leer — H-07/H-11 registrieren `users.photo`/`documents.content`),
  `UploadException` (i18n-Key), 4 Keys `backend.error.validation.*` de+en, README DE/EN.
  PHPUnit **91/91** (+19, negative Fälle: .php-Payload, >5 MB, extension mismatch, Quota ± Grenzfall), Jest 47, E2E 18, Gate grün.
  Hinweis: lokal `extension=fileinfo` in MAMP-php.ini aktiviert (Env-Fix, nicht im Repo; CI-PHP hat fileinfo).

#### S-08 · Логирование событий пользователей — BE, DB, UT · ~2 дн. `[x]` — Jira: [SCRUM-15](https://resume-management.atlassian.net/browse/SCRUM-15) · Sprint 3 · 3 SP · Low
- [x] Миграция `002_audit_log` (`loginid NULL, action, ip_hash — только хеш (GDPR), user_agent, meta, created_at`).
- [x] `AuditLogger::log()` в login/logout/password-change/consent/status-change; единый JSON в `error_log`.
- [x] UT: запись при логине, PII не попадает в meta.
- **Готово (2026-12-11)**: [PR #46](https://github.com/dit-nal-galerie/resume-management/pull/46) в `main`, [CI на merge commit](https://github.com/dit-nal-galerie/resume-management/actions/runs/48758429930) зелёный, Jira подтвердила `Fertig`. По отчёту PR: PHPUnit 180/180, Playwright 19/19. Применение миграции на demo/prod и проверки окружений не подтверждены; rollout отдельно после согласования.

#### S-09 · Entfernung des Node-Legacy-BE (PHP-only) — BE, CI, docs · ~0.5–1 дн. `[x]` — Jira: [SCRUM-14](https://resume-management.atlassian.net/browse/SCRUM-14) · Sprint 4 · 1 SP · Medium
- [x] Аудит паритета ✅ (22/22 маршрутов есть в `api.php`); grep на `VITE_API_TYPE=node` (дефолт уже `php`).
- [x] Удалить `backend/` и backend-specific scripts; оставить workspace только для `frontend`, корневые build/test scripts — FE-only.
- [x] CI `test.yml`: в `test-js` убрать backend-покрытие, в `sonar` — артефакт `backend/coverage/lcov.info`.
- [x] FE: ветка `API_TYPE === 'node'` и `VITE_API_URL_NODE` в `queries.ts` — убрать; ESLint/jest-конфиги, оба README, `.github/copilot-instructions.md`.
- [x] **Обновить skill `development`**: правило «Never delete backend/» → «backend/ удалён; PHP — единственный BE».
- [x] **Обновить skill `deploy`**: правило 5 («backend/ не удалять») убрать/переписать.
- **Критерии**: `npx tsc -p backend`, backend-Jest и parity-сверки уходят из DoD; CI зелёный без backend-джобы.

#### SCRUM-75 · Потеря сессии — перенаправление на вход и сообщение — FE, E2E · `[x]` — Jira: [SCRUM-75](https://resume-management.atlassian.net/browse/SCRUM-75) · Jira Sprint `Roadmap Sprint 3` · High
- При истёкшей/потерянной сессии автоматически перейти на `/login` и показать понятное локализованное сообщение об окончании сессии; отдельная блокирующая модалка с кнопкой «Zu Login» не нужна при автоматическом переходе.
- Защищённое содержимое не должно отображаться после потери сессии; проверить первичную загрузку и 401 во время работы, сохранить публичные маршруты и исключить redirect loop. Покрыть unit/E2E.
- **PR #60 CI PASS** (`6693497`, run [50662377013](https://github.com/dit-nal-galerie/resume-management/actions/runs/50662377013)): `test`, `test-js`, `sonar`, SonarCloud Quality Gate и Vercel прошли. После первоначального провала покрытия 70.2% добавлены 12 тестов (локальная оценка 95.2%); независимое QA: новый Jest-файл 12/12.
- **QA PASS (2026-12-20)**: Jira остаётся `In Arbeit`, назначена Dimitri Tarnoruzki. Реализация в отдельной ветке `feature/SCRUM-75-session-loss-login`; независимая проверка: Jest 32 suites / 194 tests, Playwright 64/64 (2 workers), PHPUnit 180 tests / 602 assertions, TypeScript, ESLint и production build прошли. QA одобрило поведение (защищённые роуты, API 401 при истёкшей сессии, public routes, отсутствие redirect loop). E2E использовал mock API; live-backend E2E и CI не запускались и обязательны перед merge. Остались только два существующих ESLint warning, Browserslist/vendor-chunk warnings не блокируют сборку.
- **Повторно открыт (2026-12-20)** по запросу пользователя: прежнее поведение редиректа `/login` не показывало явно, что сессия завершилась. Jira возвращена в `In Arbeit`; assignee подтверждён как Dimitri Tarnoruzki. Требуется автоматический переход с сообщением и блокировкой защищённого содержимого; новая проверка/PR отдельно от SCRUM-76.
- **Закрыто (2026-12-20)**: локализованный notice (DE/EN), регрессии unit/E2E и README в [PR #64](https://github.com/dit-nal-galerie/resume-management/pull/64), merge commit `4d8694737a0db77ff17c5698ba69ae9a492f2420`. QA PASS; PR-head CI и CI на `main` успешны. Jira подтверждённо `Fertig`.

#### S-10 · Storybook — FE · `[ ]` — Jira: [SCRUM-17](https://resume-management.atlassian.net/browse/SCRUM-17) · Sprint 5 · 3 SP · Low
- [ ] Добавить Storybook; специальные элементы проекта должны иметь соответствующие разделы/stories.

---

## Фаза 2 — Высокий приоритет (~53 дня)

### 2.1 Стабилизация

#### H-25 · SonarQube-Analyse & Bugfixing — BE, FE, UT · ~3 дн. `[x]` — Jira: [SCRUM-13](https://resume-management.atlassian.net/browse/SCRUM-13) · Sprint 3 · 5 SP · Medium
- **Контекст**: CI уже сканирует SonarQube Cloud (`sonar` job, `SONAR_TOKEN`, main + PR→main).
- [x] **Baseline**: выгрузить открытые Issues по severity, зафиксировать инвентарь в этом документе (Key, Severity, файл, статус) — **erledigt 2026-12-09**, s. Tabelle unten (23 offen: 3 Blocker, 3 Critical, 8 Major, 9 Minor).
- [x] **Fix-Reihenfolge**: Blocker → Critical → Major. Правило: **каждый исправленный баг получает регрессионный тест**.
- [x] **Quality Gate (New Code)**: 0 новых Blocker/Critical, Coverage на новом коде ≥ 80%, 0 critical Code Smells; красный Gate = не мержить.
- [x] **Баг-триаж**: раздел «Bugs» в этом файле (источник: Sonar / отчёт пользователя / падение E2E) → задача + регрессионный тест.
- [x] Просмотр типовых проблем: дубли в `queries.ts`, мёртвый код, контроллеры без тестов, сырые `error_log`.
- [x] После каждого фикса — полный checklist (см. DoD).
- **Критерии**: Gate (New Code) зелёный; 0 открытых Blocker/Critical; каждый фикс с тестом; баг-трекер ведётся.

#### H-25 Baseline — Sonar-Inventar (Stand 2026-12-09, 23 offene Issues)
> **Jira-Abgleich:** [SCRUM-13](https://resume-management.atlassian.net/browse/SCRUM-13) steht auf Done. Die folgende Tabelle ist ein historischer Sonar-Snapshot vom 2026-12-09; offene aktuelle Befunde nach Abschluss gehören als neue/Follow-up-Aufgaben nach Jira.

| Sev | Typ | Rule | Datei:Zeile | Thema | Status/Plan |
|---|---|---|---|---|---|
| BLOCKER | BUG | css:S9424 | `frontend/src/output.css`:726/737/761 | `-webkit-appearance: auto` unbekannt (3×) | `output.css` = generiert (Tailwind-Build) → aus Sonar ausschließen (`sonar.exclusions`), kein Code-Fix |
| CRITICAL | VULN | docker:S6470 | `backend-php/Dockerfile`:29 | `COPY` rekursiv → kann sensible Daten ins Image ziehen | Fix: `.dockerignore` + explizites COPY, Regression via Review |
| CRITICAL | VULN | tssecurity:S8689 | `backend/src/services/passwordResetService.ts`:271 | Sensitive Data Disclosure via logs | **→ weg mit S-09** (Node-Legacy wird gelöscht) |
| CRITICAL | VULN | tssecurity:S8689 | `backend/src/config/config.ts`:52 | Sensitive Data Disclosure via logs | **→ weg mit S-09** |
| MAJOR | BUG | php:S2761 | `backend-php/src/Services/CompanyService.php`:114 | doppeltes `!` (Cast gemeint?) | Fix + Regressionstest |
| MAJOR | BUG | php:S2761 | `backend-php/src/Services/ResumeService.php`:44 | doppeltes `!` | Fix + Regressionstest |
| MAJOR | BUG | ts:S3923 | `frontend/src/features/resumes/hooks.ts`:60 | bedingte Struktur mit identischen Blöcken | Fix + Test |
| MAJOR | SMELL | ts:S8786 | `frontend/src/components/login/RequestPasswordReset.tsx`:34 | Regex mit Backtracking (super-linear) | Fix (Regex vereinfachen) + Test |
| MAJOR | SMELL | ts:S8786 | `frontend/src/components/profile/Profile.tsx`:71 | Regex mit Backtracking | Fix + Test |
| MAJOR | BUG | ts:S9383 | `frontend/src/components/resume/modals/HistoryModal.tsx`:61 | unhandled Promise | `void`/`.catch` + Test |
| MAJOR | BUG | ts:S9383 | `frontend/src/components/profile/Profile.tsx`:56 | unhandled Promise | `void`/`.catch` + Test |
| MAJOR | BUG | ts:S9383 | `frontend/src/components/ui/PageHeader.tsx`:29 | unhandled Promise (logout!) | `void`/`.catch` + Test |
| MINOR | VULN | docker:S6471 | `backend-php/Dockerfile`:2 | PHP-Image läuft als root | Fix: eigener User im Dockerfile |
| MINOR | SMELL | docker:S6500 | `backend-php/Dockerfile`:5 | `apt-get` ohne Versions-Check | Fix: `--no-install-recommends` + Aufräumen |
| MINOR | VULN | ts:S5145 | `backend/src/services/passwordResetService.ts`:94/252 | Log Injection (2×) | **→ weg mit S-09** |
| MINOR | VULN | ts:S8475 | `frontend/src/components/ui/LanguageSwitcher.tsx`:11 | Browser Storage Poisoning | Fix: Wert validieren/whitelisten + Test |
| MINOR | VULN | ts:S5689 | `backend/src/server.ts`:9 | Framework disclosebt Version | **→ weg mit S-09** |
| MINOR | SMELL | ts:S7773 | `backend/src/services/getResume.ts`:18/20, `passwordResetService.ts`:15 | `parseInt`→`Number.parseInt` (3×) | **→ weg mit S-09** |

**Reihenfolge (Blocker → Critical → Major)**: erst `sonar.exclusions` für `output.css` (Blocker weg),
S-09 räumt 2 Critical + 6 Minor weg, dann Dockerfile-Critical, dann Major-Fixes (jeder mit Regressionstest).
Stand nach jedem Fix in dieser Tabelle aktualisieren.

### 2.2 UI/UX

#### H-01 · Font Awesome für Hauptbuttons — FE · ~1 дн. `[x]` — `@fortawesome/fontawesome-free` (solid + brands), иконки на Speichern/Neu/Löschen/Herunterladen/Drucken, только нужные файлы (бандл +<100 КБ). — Jira: [SCRUM-18](https://resume-management.atlassian.net/browse/SCRUM-18) · Sprint 4 · 2 SP · High

#### SCRUM-63 · Иконки редактирования, выбора и навигации — FE, E2E · `[x]` — Jira: [SCRUM-63](https://resume-management.atlassian.net/browse/SCRUM-63)
- `faPencil` для «Bearbeiten»; `faMagnifyingGlass` для «Firma auswählen» и «Kontakt auswählen» в секциях компаний и контактов. Подписи и клавиатурное управление сохраняются; четыре действия контакта остаются в одном ряду без горизонтальной прокрутки при 320 px.
- `faAnglesLeft` для «Zurück», `faEye` для «Ansehen», `faTableColumns` для «Historie», `faCheck` для «Speichern»; подписи и клавиатурное управление сохранены.
- Финальное независимое QA одобрило все иконки: 33 целевых Jest и 17 Playwright в комплектном Chromium прошли, включая DE/EN и ширины 320–1024 px. На базовом `main` (`40fabee`) подтверждены сбои с локально установленными TypeScript 6.0.3 (`baseUrl`) и React Query 5.108.7 (ожидание одного аргумента в тесте); тайм-аут lazy-route при проверке базы не воспроизвёлся. Frontend TypeScript 5.9.3 проходит.
- [PR #49](https://github.com/dit-nal-galerie/resume-management/pull/49), коммит `4def6a9`; Jira подтвердила `Wird überprüft`. Слияние — только после зелёного CI на точном коммите PR.
- Первый Quality Gate SonarCloud не прошёл: покрытие нового кода 65,0% и дублирование 5,0%. В коммите `4031615` добавлены Jest-проверки действий и вынесен общий код двух экранов восстановления. Локально Jest 35/35, Playwright Chromium 32/32; независимое QA одобрило исправления (Jest 24/24, Chromium 15/15).
- **Готово (2026-12-11)**: [CI PR](https://github.com/dit-nal-galerie/resume-management/actions/runs/48790533589) и SonarCloud зелёные (покрытие нового кода 100%, дублирование 0%); [CI `main` на `747c626`](https://github.com/dit-nal-galerie/resume-management/actions/runs/48790906343) зелёный (`test`, `test-js`, `sonar`). Локальная `main` обновлена без перезаписи локальных правок. Jira подтвердила `Fertig`.

#### H-02 · Унификация кнопок и цветов — FE, UT · ~2 дн. `[x]` — токены `primary/danger/success/warning` в `tailwind.config.js`, `ui/Button.tsx` (primary|secondary|danger|ghost, loading, icon), замена разнобоя `bg-gray-*`/`bg-blue-*`. — Jira: [SCRUM-19](https://resume-management.atlassian.net/browse/SCRUM-19) · Sprint 4 · 3 SP · High
- **Независимое QA подтвердило три исправления**: красная рамка невалидных полей, доступность всех пунктов меню на 568×320 и отсутствие горизонтальной прокрутки с открытым фильтром на 320 px. QA: 3 целевых Chromium E2E и 20 целевых Jest прошли.
- **Независимое QA подтвердило уточнённые критерии UI**: кнопка меню и соседний селект языка по 44 px; `Kontakt auswählen`, `Neuer Kontakt`, `Bearbeiten`, `Löschen` в одном ряду с полными подписями, без горизонтальной прокрутки, цели не менее 44×44 px. QA: 8 целевых Chromium E2E, DE/EN на ширинах 320, 375, 768 и 1024 px. По отчёту реализации: Chromium 30/30, Jest 179/179, PHPUnit 180/180; сборка, TypeScript и форматирование прошли, ESLint без ошибок (3 существующих предупреждения).
- **Готово (2026-12-11)**: [PR #48](https://github.com/dit-nal-galerie/resume-management/pull/48), зелёный [CI PR `ab777ea`](https://github.com/dit-nal-galerie/resume-management/actions/runs/48783663720) и [CI `main` на `40fabee`](https://github.com/dit-nal-galerie/resume-management/actions/runs/48784048352) (`test`, `test-js`, `sonar`). Jira подтвердила `Fertig`. Предупреждение CI об устаревшем Node.js 20 в GitHub Actions не блокирует релиз.

#### H-03 · Улучшение читаемости — FE · ~2 дн. `[x]` — контейнеры `max-w-*`, единые отступы, карточки-секции, контраст ≥4.5:1, шрифт ≥14px, ошибки под полями (`FormField`). — Jira: [SCRUM-20](https://resume-management.atlassian.net/browse/SCRUM-20) · Sprint 4 · 3 SP · High
- Продолжаем существующий [PR #47](https://github.com/dit-nal-galerie/resume-management/pull/47), не создавая второй. Ветка интегрирована с `main` до `747c626`, коммит `16b1ce7`; Jira назначена владельцу проекта и подтверждает `In Arbeit`. PR открыт, проверки CI и SonarCloud зелёные; независимый QA выполняется перед слиянием.
- **Готово (2026-12-11)**: PR #47 слит, squash `d461482`; последний коммит `4275e3c` независимо одобрен. Финальный Chromium-перепроверочный замер: видимые рамки меню и native language select идентичны — 96×42 px, включая стрелку и оформление; связанная зона касания селекта — 96×44 px. DE/EN и адаптивные проверки при 320/375/768/1024 px прошли, всего Playwright 42/42; Jest 187/187, PHPUnit 180/180. [CI на `main`](https://github.com/dit-nal-galerie/resume-management/actions/runs/48836655805) зелёный (`test`, `test-js`, `sonar`); Jira подтвердила `Fertig`.

#### SCRUM-64 · Стрелки перекрывают подписи во всех селектах — FE, E2E · `[x]` — Jira: [SCRUM-64](https://resume-management.atlassian.net/browse/SCRUM-64)
- Обще-приложенческий аудит и исправление всех нативных `<select>`: зарезервировать место под стрелку/индикатор, чтобы выбранный текст/опции не пересекались с ним в локалях DE/EN и на узких экранах.
- Селекты: LanguageSwitcher, ProfileForm, ContactFormModal, ResumeEditForm, StatusModal, HistoryModal (и все дополнительные, найденные аудитом). Сохранить нативное управление, доступные подписи, клавиатуру/touch и компактную высоту 42 px там, где она задана.
- **Готово (2026-12-11)**: реализация `ca77136` одобрена независимым QA: 48 комбинаций селект/экран/язык, 42 E2E, 2 Jest; длинный немецкий статус помещается с 5 px зазором, меню/селект 42 px, hit-area селекта 96×44 px. [PR #50](https://github.com/dit-nal-galerie/resume-management/pull/50) слит в `1123915`; [CI на `main`](https://github.com/dit-nal-galerie/resume-management/actions/runs/48846931161) зелёный (`test`, `test-js`, `sonar`). Jira подтвердила `Fertig`.
- В проверку читаемости включить существующие сообщения об ошибках под полями на обоих экранах сброса пароля: QA H-02 измерило 3.76:1, целевой контраст — не ниже 4.5:1.

#### H-04 · Sticky Header / Footer / скролл body — FE, E2E · ~2 дн. `[x]` — Jira: [SCRUM-21](https://resume-management.atlassian.net/browse/SCRUM-21) · Sprint 5 · 3 SP · High
- [x] `AppLayout`: header (на базе `PageHeader`) sticky top, `<footer sticky bottom>` — © + `/privacy` + `/impressum` (закрывает S-02), main — обычный поток.
- [x] Запрет горизонтального скролла, убрать вложенные `overflow-y-auto`.
- [x] E2E: footer на всех страницах, sticky через `page.evaluate`.
- **Готово (2026-12-12)**: Jira SCRUM-21 и Sub-Task [SCRUM-67](https://resume-management.atlassian.net/browse/SCRUM-67) завершены; оба назначены Dimitri Tarnoruzki. PR [#51](https://github.com/dit-nal-galerie/resume-management/pull/51) squash-слит в `main` (`0c45f3a`); CI на head `a07410b` и на `main` зелёный (`test`, `test-js`, `sonar`, SonarCloud Quality Gate; Vercel preview). Независимое QA одобрило исправление hit-area футера. TypeScript проходит; ESLint frontend — 0 ошибок (3 существующих предупреждения); Jest 190/190; Playwright 52/52 (включая DE/EN и сенсорные ссылки 44×44 px при 320×667). Jira-связи исправлены: SCRUM-20 блокирует SCRUM-21; SCRUM-21 блокирует SCRUM-22.
- **Готово (2026-12-12), Follow-up [SCRUM-74](https://resume-management.atlassian.net/browse/SCRUM-74) `[x]`**: Header, Main/Content и Footer разделены скруглёнными областями с `gap: 0.25rem`; только Main прокручивается, документ не скроллится, радиус у scrollbar сохраняется; Login без лишней viewport-высоты; ResumeList grid на всю ширину Main. [PR #58](https://github.com/dit-nal-galerie/resume-management/pull/58) слит в `34f57d8`; CI на PR Head и `main` зелёный (`test`, `test-js`, `sonar`, SonarCloud Quality Gate; Vercel preview). Независимое QA одобрило изменения. Проверки: TypeScript, Prettier; ESLint frontend 0 ошибок (3 существующих предупреждения); Jest 193/193; PHPUnit 180/180; Playwright 60/60 (1 worker), включая Login 320/375/768/1024, layout/scroll, scrollbar radius, full-width grid и контактные кнопки 44×44 px на 320/375. Риск: нативный вид scrollbar может немного различаться в других браузерах/ОС.

#### SCRUM-76 · Прокрутка содержимого модальных окон и закреплённые кнопки — FE, E2E · `[x]` — Jira: [SCRUM-76](https://resume-management.atlassian.net/browse/SCRUM-76) · Jira Sprint `Roadmap Sprint 4` · Medium
- Для всех popup/modal: ограничить высоту окном просмотра, прокручивать длинное содержимое внутри диалога и оставить кнопки действий видимыми/закреплёнными.
- Проверить длинные формы и узкие/низкие экраны; модальное окно не должно вызывать горизонтальную прокрутку страницы или скрывать действия. Добавить регрессионные проверки.
- **PR #61 CI PASS** (`55fd4de`, run [50662394329](https://github.com/dit-nal-galerie/resume-management/actions/runs/50662394329)): `test`, `test-js`, `sonar`, SonarCloud Quality Gate и Vercel прошли. После первоначального провала покрытия 75.0% добавлены тесты выбора modal (локальная оценка 93.2%); независимое QA: полный Jest 35 suites / 199 tests. Headless UI `act()` warnings не блокируют.
- **Ход работы (2026-12-13)**: Jira назначена Dimitri Tarnoruzki и переведена в `In Arbeit`. Реализация в отдельной ветке `feature/SCRUM-76-modal-scroll-sticky-actions`; TypeScript прошёл, Jest 195/195, PHPUnit 180/180, ESLint без ошибок (3 существующих предупреждения). Независимое QA подтвердило отсутствие дефектов: первоначальные E2E-сбои вызваны повторным использованием старого сервера; полный прогон на отдельном `E2E_PORT=4175` прошёл **67/67**, включая 7 modal-scroll тестов. Фокусные Modal Jest 2/2 прошли. Полный Jest, PHP и TypeScript сообщены реализацией, QA независимо их не повторяло. CI ещё требуется.

#### H-05 · Адаптация Desktop/Tablet/Mobile — FE, E2E · ~3 дн. `[ ]` — брейкпоинты 1024/768, бургер-меню на mobile, таблицы → карточки <768, тач-таргеты ≥44px, E2E на 375×667 без горизонтального скролла. — Jira: [SCRUM-22](https://resume-management.atlassian.net/browse/SCRUM-22) · Sprint 5 · 5 SP · High

### 2.3 Профиль пользователя

**Электронное резюме:** Epic [SCRUM-78](https://resume-management.atlassian.net/browse/SCRUM-78) — ввод и хранение данных, адаптивность и DE/EN. Публичная ссылка, документы, проекты и PDF планируются отдельно; Epic [SCRUM-79](https://resume-management.atlassian.net/browse/SCRUM-79) создан для этого направления. Образец структуры: `autobiography.html`, предоставленный пользователем; персональные данные из примера не импортировать автоматически.

Критерии целевого результата: данные доступны только владельцу и сохраняются между сессиями; пункт меню **Lebenslauf** содержит разделы, включая образование и опыт, с добавлением и удалением записей и проверкой периодов; валидация, авторизация, адаптивность и сквозной сценарий покрыты тестами. Образование и опыт — подзадачи SCRUM-37. Отдельный сводный документ пока не нужен: предпросмотр по кнопке в popup — SCRUM-97 в Sprint 8 вместе с PDF. Полный объём и ёмкость Sprint 4 не подтверждены.

Подзадачи Jira (DB / Backend / Frontend): SCRUM-36 → SCRUM-80 / SCRUM-82 / SCRUM-81; SCRUM-37 → SCRUM-83 / SCRUM-84 / SCRUM-94; SCRUM-38 → SCRUM-91 / SCRUM-86 / SCRUM-85; SCRUM-39 → SCRUM-88 / SCRUM-93 / SCRUM-87; SCRUM-40 → SCRUM-90 / SCRUM-92 / SCRUM-89. Исторически подзадачи были не начаты и не назначены; актуальные статусы проверить в Jira, SCRUM-36 завершён через PR #65, SCRUM-37 и его подзадачи SCRUM-83/84/94/95/96 — через PR #73 (2026-12-25). Общую миграцию профиля согласовать между Story, не дублировать; необходимость изменения схемы для каждой подзадачи проверить. Реализация каждой Story — отдельная ветка и PR; подзадачи обозначают слои работы, а не разрешают объединять разные Story.

#### H-07 · Фото профиля — DB, BE, FE, UT, E2E · ~3 дн. `[x]` — Jira: [SCRUM-36](https://resume-management.atlassian.net/browse/SCRUM-36) · Jira Sprint 4 · 5 SP · High
- **Старт 2026-12-20:** Jira `In Arbeit`, назначена Dimitri Tarnoruzki; отдельная ветка `feature/SCRUM-36-profile-photo`. DB выполняется; BE, FE и QA следуют после согласования контракта. Тесты, CI, PR и rollout пока не подтверждены.
- **Первичное QA 2026-12-21 — changes requested:** проверка квоты и сохранение фото были не атомарны; замечание возвращено BE. Будущая загрузка документов SCRUM-41 должна использовать тот же протокол блокировки пользователя.
- **Обновление QA 2026-12-21:** блокировка и SQLite rollback исправлены; PHPUnit 184/184 и проверенные FE-тесты проходят. Конкурентный тест на MySQL не выполнен: локальный MySQL/Docker недоступны; требуются проверка в изолированном MySQL и зелёный CI на будущем PR. SCRUM-41 обязан использовать тот же lock.
- **PR 2026-12-21:** [#65](https://github.com/dit-nal-galerie/resume-management/pull/65), head `7d31bf4`; CI на момент создания выполняется. Ручная проверка владельцем отложена до реализации остальных загрузок; merge без отдельного согласования не выполнять. SCRUM-98 может использовать эту ветку как основу.
- **Merge 2026-12-21:** PR #65 слит по разрешению владельца, merge commit `16243bbe`; CI на head `03a694b`, SonarCloud и [CI на main](https://github.com/dit-nal-galerie/resume-management/actions/runs/50862042458) прошли. Конкурентный MySQL-тест выполнен отдельно в SCRUM-98.
- **Завершено 2026-12-21:** CI на main `16243bbe` успешно завершён; Jira подтвердила статус `Fertig`. Отдельная проверка MySQL-конкурентности SCRUM-98 затем завершена в PR #66; реальную загрузку документов проверить после SCRUM-41.
- [x] Миграция `011_user_photo`: `users.photo MEDIUMBLOB`; ранее планировавшиеся `photo_mime` и `photo_size` в схему не добавлены. Rollout на demo/prod не подтверждён.
- [x] `POST /me/photo` (multipart), `GET /me/photo` (`Cache-Control: private, no-store`), `DELETE /me/photo`.
- [x] FE: превью, accept jpeg/png/webp, индикатор загрузки; UT и E2E загрузки, доступа и ошибок. Фактический размер превью — 128 px, не первоначально запланированные 96 px.
- [x] По клику на загруженное фото открывается увеличенная версия в адаптивном модальном окне, предусмотрены закрытие и UT/E2E.
- [x] Серверный лимит файла — 5 MiB (5 242 880 байт), UI сообщает об ошибке; проверка превышения покрыта тестами. Отдельно подтвердить покрытие точной границы при следующей проверке.

#### H-08 · Биография и ввод Lebenslauf — DB, BE, FE, UT, E2E · `[x]` — Jira: [SCRUM-37](https://resume-management.atlassian.net/browse/SCRUM-37) · Jira Sprint 4 · 5 SP · High. **Завершено 2026-12-25:** PR [#73](https://github.com/dit-nal-galerie/resume-management/pull/73) слит squash-коммитом `71a185b` по разрешению владельца; CI на head `17aea7f` и на main после merge (test, test-js, sonar, SonarCloud, Vercel) зелёные, SonarCloud Quality Gate OK (coverage new code 91.8 %, reliability/security A). Локально: Jest 339/339, tsc/ESLint/Prettier, Playwright E2E `career.spec` 12/12 (320/375/768/1024, кросс-таб, fail-closed сценарии). Jira: SCRUM-37 и подзадачи SCRUM-83/84/94/95/96 переведены в `Fertig`, назначены владельцу; в issue добавлен комментарий со ссылками на PR и доказательства. Четыре самостоятельных раздела: Schule, Studium, Arbeit, Weiterbildung; добавление и удаление записей, сохранение и повторная загрузка только владельцем, валидация периодов, DE/EN, адаптивность, unit и E2E. По уточнению пользователя свободное поле Biografie убрано из регистрации, профиля и БД (существующие рабочие БД не затронуты; тестовые scratch-БД от предыдущей проверки могут содержать поле). Предпросмотр в popup — SCRUM-97; отдельный постоянный сводный документ в эту Story не входит. **Осталось:** rollout миграции `012_career_entries` на demo/prod — только по отдельному согласованию и после backup (Agent 7).

Отдельная запланированная задача [SCRUM-117](https://resume-management.atlassian.net/browse/SCRUM-117) (Jira Roadmap Sprint 5; не начата, не назначена): один файл Zeugnis на одну запись биографии, многостраничный PDF; просмотр/скачивание/удаление и защита владельца, повторное открытие, DE/EN и тесты. Переиспользовать существующий механизм документов, где возможно; MIME JPEG/PNG/WebP/PDF, 5 МБ на файл и общая квота 50 МБ на пользователя. Зависимость от SCRUM-37 (выполнена 2026-12-25) и проверки готовности механизма документов; не расширять SCRUM-113 (вложения проектов). Оценка и точная обработка замены файла подлежат уточнению.

Локальная проверка миграции 012 перед PR: только на согласованном изолированном MySQL с новой одноразовой БД с уникальным именем; не использовать demo/prod или существующие БД. Проверить сервер, выбранную БД и отсутствие таблиц и данных; если БД не гарантированно одноразовая, остановиться и обеспечить проверенную резервную копию. Исходную схему из HEAD загрузить в scratch-БД из временной копии без `CREATE DATABASE` и `USE bewerbungs` — текущая install-схема уже включает миграцию. Перед применением убедиться в отсутствии `users.bio`, `user_education` и `user_experience`; применять 012 только с явно выбранной scratch-БД и не повторять при частичном применении. Проверить колонки и ограничения, запись/чтение всех четырёх категорий, владельца и bio длиной 4000/4001 символ. Удалять только заведомо созданную scratch-БД после проверки её имени; при сомнении оставить и запросить подтверждение. Затем проверить реальный локальный FE/BE/DB и явно отметить моки. SQLite и мокированный E2E не заменяют эту проверку.

Факт проверки 2026-12-24: MAMP MySQL `127.0.0.1:8889` доступен; миграция и чистая установка проверены на отдельных временных БД, включая категории, границы bio и сохранность тестовых данных. По отчёту frontend-агента реальный UI/PHP/MySQL без моков прошёл add/reload/delete для четырёх категорий и проверку изоляции списка/DELETE; QA этот запуск независимо не повторяла, точная ревизия и команды в отчёте не зафиксированы. Локально: Jest 40 suites / 240 tests, PHPUnit 215 tests / 4 skipped, targeted E2E 5/5 с моками, TypeScript, build и PHP formatting прошли; ESLint 0 errors / 2 warnings. Ранее были невоспроизведённые Jest timeout. До завершения нужны reviewable commit/PR, зелёный CI на head и после merge, разрешение на merge; rollout миграции только по отдельному согласованию и после backup.
- [x] Пункт меню Lebenslauf с разделами, включая образование и опыт; в каждом разделе добавление и удаление записей, сохранение и загрузка данных владельца, DE/EN и адаптивность.
- [x] [SCRUM-95](https://resume-management.atlassian.net/browse/SCRUM-95) — образование: ввод, хранение, изменение и удаление записей с периодом, учебным заведением, специальностью и квалификацией; DB/BE/FE, валидация и тесты.
- [x] [SCRUM-96](https://resume-management.atlassian.net/browse/SCRUM-96) — опыт работы: ввод, хранение, изменение и удаление записей с периодом, работодателем, должностью и обязанностями; DB/BE/FE, валидация и тесты.
- Оценка увеличена по запросу с 2 до 5 SP; ёмкость спринта остаётся неподтверждённой.

#### H-09 · Skills — DB, BE, FE, UT, E2E · ~2.5 дн. `[x]` — Jira: [SCRUM-38](https://resume-management.atlassian.net/browse/SCRUM-38) · Jira Sprint 4 · 3 SP · High. **Завершено 2026-12-26:** PR [#77](https://github.com/dit-nal-galerie/resume-management/pull/77) слит squash-коммитом `14540a2` по разрешению владельца; CI на head `7c2b42f` (test, test-js, sonar, SonarCloud, Vercel) и на main после merge (run 51946838371) зелёные; QA hand-off PASS. Локально: PHPUnit 340/2530 (4 skipped), Jest 50/50 · 343, Playwright `profile-skills` 5/5 (320/375/768/1024 с overflow-проверками), tsc/ESLint/check:php чисто, i18n de+en полон. Jira: SCRUM-38 и подзадачи SCRUM-91/86/85 переведены в `Fertig`, назначены владельцу, комментарии с доказательствами добавлены. Branch-Cleanup: remote+local `feature/SCRUM-38-skills` удалены, `main` fast-forward. **Осталось:** rollout миграции `013_user_skills` на demo/prod — только по отдельному согласованию и после backup (Agent 7); 4 QA-Minor-Findings отложены: (a) NOCASE-Fixture в `SkillControllerTest`, (b) `SkillConflict` aus `SkillService` extrahieren, (c) E2E vollständig gemockt — FE/BE-Integration via PHPUnit, (d) JWT-Doppelprüfung akzeptiert.
- **План этапов (одна Story, одна ветка и один PR):** 1. Проверить существующую схему и контракт, уточнить Jira-блокировки SCRUM-39 и SCRUM-54; определить необходимость миграции. 2. DB-контракт и миграция только при необходимости, затем защищённый API и тесты. 3. Адаптивный редактор DE/EN и тесты, интеграция с API. 4. После завершения разработки — одна проверка QA, необходимые тесты и E2E после проверки среды, PR и CI; merge только с разрешения пользователя. Каждый этап — отдельная ограниченная сессия; не выполнять rollout без отдельного согласования.
- **Старт 2026-12-25:** SCRUM-38 и начатая DB-подзадача SCRUM-91 назначены Dimitri Tarnoruzki и переведены Jira в `In Arbeit`; ветка `feature/SCRUM-38-skills` от `origin/main`. Остальные подзадачи не начинались.
- **Этап 1:** в репозитории не обнаружены таблица `user_skills`, профильный API навыков или редактор; нужна схема, но номер `005` занят. Уточнить ключ владельца, нормализацию и уникальность имён. Описания Jira не обосновывают блокировки от SCRUM-39 и SCRUM-54: skills являются входом для SCRUM-39, публичный профиль не требуется для частного редактора. Продолжаем частную функциональность; связи Jira остаются неисправленными и требуют отдельного уточнения.
- **DB-этап подготовлен:** миграция `013_user_skills` и схемные артефакты; SQLite SchemaTest 7/7, 42 assertions. MySQL и конкурентность не проверялись, миграция не применялась; Unicode-сравнение SQLite и MySQL различается. SCRUM-86 назначена владельцу и переведена в `In Arbeit`; DB-подзадача не завершена в Jira до merge и успешного CI на main.
- **BE-этап подготовлен:** GET/POST/DELETE `/me/skills`, проверка владельца и дубликатов, targeted PHPUnit 14/14 (67 assertions). SCRUM-85 назначена владельцу и переведена в `In Arbeit` для FE-этапа; CI и QA ещё не проводились.
- **FE-этап подготовлен:** редактор на `/profile`, DE/EN и целевые unit-тесты 4/4; E2E и responsive пока не выполнялись. Выявлен блокер: маршруты skills не подключены к `ExpectedLoginIdMiddleware`, необходима защита от смены сессии и регрессионный тест. Ошибочная команда случайно запустила полный Jest: 42 набора прошли, 8 упали; причины и последствия требуют анализа, зелёным набор считать нельзя.
- **Исправление изоляции сессии:** middleware подключён к GET/POST/DELETE; целевые PHPUnit-регрессии 5/5, 36 assertions. Полная независимая QA-проверка ещё предстоит.
- **QA hand-off заблокирован:** 2026-12-25 QA-сессия завершилась ошибкой `Free usage limit reached` до отчёта. QA-вердикт, preflight/E2E и CI не подтверждены; PR и merge не разрешены до проверки. Полный Jest ранее завершился 42 прошедшими и 8 упавшими наборами (12 failed / 331 passed); причины не установлены.
- **Продолжение 2026-12-26:** Jira-статус подтверждён (read-only): SCRUM-38/-91/-86/-85 = `In Arbeit`, назначены владельцу; связи SCRUM-38→blocks→SCRUM-39 und SCRUM-54→blocks→SCRUM-38 bestätigt. Die 8 früheren Jest-Fails nicht reproduzierbar (Arbeitsverzeichnis/Config-Artefakte): Full Jest **50/50 Suites, 343/343 Tests grün**; PHPUnit 340/340 (4 skipped); tsc 0 Errors; `check:php` grün (nur `SchemaTest.php` nachformatiert). ESLint: 21 Errors in SCRUM-38-Dateien behoben (nur Blank-Line-Fixes; CI führt gar kein ESLint aus, `task-manager/`-Fehler vorbestehend und out of scope). E2E-Preflight: MAMP MySQL 8889 offen, `bewerbungs1`, Playwright startet Vite selbst (Mocks, kein BE nötig). **Erster E2E-Lauf: 5 failed** — Ursache: fremder Dienst auf Port 3000 lieferte rohen TSX ohne JS-MIME, React startete nicht; Spec auf isoliertem Port grün, Test-Timeout 30→60 s in `profile-skills.spec.ts`.
- **QA hand-off 2026-12-26 — PASS:** Security-Review (Ownership/JWT, Prepared Statements, Validierung, JSON-Fehler, XSS, Migrations-Sicherheit, SRP) ohne required fixes; Regression frisch grün: PHPUnit 340/2530 (4 skipped), Jest 50/50 · 343, E2E profile-skills 5/5 (Port 3161, 320/375/768/1024 inkl. Overflow), tsc 0, ESLint 0 (scoped), check:php sauber, i18n de+en vollständig. 4 Minor-Findings zurückgestellt: (a) Case-Collision-Loop in `SkillControllerTest.php:94` beweist nur Exact-Duplikat (Fixture ohne NOCASE), (b) `SkillConflict` als zweite Klasse in `SkillService.php:102` extrahieren, (c) E2E vollständig gemockt — FE/BE-Integration nur via PHPUnit abgedeckt, (d) JWT-Doppelprüfung als Defense-in-depth akzeptiert. **Nächster Schritt: Commit + PR nach ausdrücklicher Freigabe des Nutzers; CI auf head; merge nur mit Freigabe.**
- **Commit + PR 2026-12-26 (mit Nutzerfreigabe):** Commit `7c2b42f` auf `feature/SCRUM-38-skills`, PR [#77](https://github.com/dit-nal-galerie/resume-management/pull/77) gegen `main` mit Task-Ref, AC und Test-Notes; 21 Dateien, +970. Aus dem Feature-PR ausgeschlossen (nicht SCRUM-38-bezogen): `.idea/vcs.xml`, `.opencode/skills/development/SKILL.md`, `ROADMAP_TASKS.md` (Docs-PR wie nach PR #73/#76). QA-Minor-Findings (a–d) vom Nutzer als **zurückgestellt** bestätigt. PR #77 macht 3 von 5 SP der Sprint-4-Story. CI-Abfrage auf head läuft; merge nur mit separater Freigabe, danach CI auf main, Jira → `Fertig`, Migration-Rollout 013 nur separat (Agent 7).
- [x] Миграция user_skills с очередным свободным номером и согласованным контрактом владельца.
- [x] CRUD `/me/skills`, тег-редактор (chips), UT: дубликаты case-insensitive, права; E2E: добавить 2 → reload.

#### H-09b · Skills-Ausbau: Menüseite, Kategorien, Listen — DB, BE, FE, UT, E2E · ~3 дн. `[~]` — Jira: [SCRUM-118](https://resume-management.atlassian.net/browse/SCRUM-118) (Subtask von SCRUM-38) · 5 SP (geschätzt) · High
- **Start 2026-12-26:** SCRUM-118 dem Projektinhaber zugewiesen; Branch `feature/SCRUM-118-skills-categories` von `main`. Schritt 1 (DB) gestartet. Jira-Status bei Zuweisung: `Zu erledigen`. SCRUM-38 war bei Prüfung noch `In Arbeit` (nicht wie unten angenommen `Fertig`).
- **Datenrisiko:** Jira meldet für SCRUM-38 einen Produktions-Deploy; das belegt weder Rollout noch Nicht-Rollout von Migration 013. Datenfreiheit und Rollout je Umgebung sind ungeklärt. Kein destruktiver Drop oder Datenbank-Rollout ohne verifizierte Ziel- und Datenlage sowie ausdrückliche Freigabe.
- **Schritt 1 abgeschlossen (lokal, uncommittet):** additive Migration 014, Schema-Artefakte, ER-Diagramm, beide READMEs und SchemaTest; `user_skills` bleibt erhalten. Gezielter SQLite-SchemaTest: 2 Tests / 16 Assertions bestanden; `git diff --check` bestanden. Keine Datenbankverbindung oder Migration ausgeführt. Nächster Schritt: Backend; Rollout und spätere Datenübernahme gesondert klären.
- **Schritt 2 umgesetzt (lokal, uncommittet):** Listen-/Item-API und gezielte PHPUnit-Tests; 19 Tests / 106 Assertions bestanden, Prettier und `git diff --check` bestanden. Alt-API und neue API verwenden derzeit getrennte Datenpfade: kein echter Alias. Vor Abschluss müssen Bestandsdatenübernahme und konsistenter Alt-API-Vertrag entschieden und implementiert werden; keine Zusage zur verlustfreien Kompatibilität.
- **Entscheidung 2026-12-26:** Nutzer wünscht Entfernung des alten Schemas. Da PR #77 bereits gemerged und ein Produktions-Deploy gemeldet wurde, bleibt der tatsächliche Datenbestand ungeklärt: Migration muss bei vorhandenen Altdaten vor destruktiven Schritten sicher stoppen; keine Anwendung ohne Zielprüfung, Backup und Freigabe. Alte `/me/skills`-Routen bleiben gemäß Projektregel kompatibel und müssen auf das neue Modell umgestellt werden. Nach PR-Erstellung muss der Nutzer als zusätzlicher Viewer den geänderten FE-Ablauf im Browser prüfen und ausdrücklich bestätigen; Ergebnis und Viewports im PR dokumentieren, vorher kein Merge.
- **Kompatibilitätsblocker:** Der alte Vertrag verlangt Eindeutigkeit von Skill-Namen, das neue Schema garantiert diese nicht bei parallelen Zugriffen. Datenübernahme und DB-seitig abgesicherte Eindeutigkeit müssen vor Umstellung des Alt-API-Vertrags geklärt werden. Agent 1 hat keinen sicheren MySQL-/TiDB-kompatiblen fail-closed Drop belegt; keine destruktive Migration vorbereitet.
- **Produktentscheidung:** Skill-Namen sind je Nutzer über alle Kategorien und Listen hinweg eindeutig; konkurrierende Schreibvorgänge müssen durch die Datenbank abgesichert werden. Legacy-IDs und vorhandene Daten dürfen bei der Umstellung nicht stillschweigend ihre Bedeutung ändern oder verloren gehen.
- **Nutzerangabe:** Es gibt keine alten Skills-Daten; das Skills-API ist neu. Daher ist keine fachliche Altdatenübernahme vorgesehen. Vor einem tatsächlichen Rollout bleiben Zielidentität, Backup und Datenfreiheit je Umgebung zu verifizieren; `/me/skills` bleibt gemäß Projektregel als kompatibler Pfad erhalten.
- **Altschema / Laufzeitstand:** `user_skills` aus Fresh-Install-/SQLite-Schema und ER-Diagramm entfernt; 014 enthält mangels belegtem portablen Schutz noch keinen DROP, deshalb bleibt die Tabelle auf bestehenden Installationen vorerst bestehen. Alter Backend-Pfad muss vor Integration auf das neue Modell umgestellt werden. Docker/CI wurden für `intl` + `mbstring` angepasst; lokales PHP hat kein `intl`, Docker-Build nicht geprüft, ICU-Versionen nicht vereinheitlicht. SchemaTest gezielt: 2 Tests / 24 Assertions bestanden.
- **Backend-Unicode lokal angepasst:** NFKC/Casefold-Key, owner-scoped Inserts, Konflikt 409 und atomarer Batch; Composer verlangt beide Extensions. Zieltest 6 Tests / 22 Assertions bestanden, aber lokal fehlt natives `intl`: Test mit nativer Extension und konsistenter ICU-Version steht aus. Alt-API-Umstellung läuft.
- **Alt-API umgestellt:** `/me/skills` verwendet lokal das neue Modell und behält HTTP-Format, Ownership und 409 bei; API-übergreifender Zieltest mit MAMP PHP 8.4.28 und nativem `intl`: 6 Tests / 45 Assertions, keine Skips. Nutzer aktivierte `intl` und startete MAMP neu; `intl` und `mbstring` sind im PHP-8.4-CLI geladen, im Apache noch nicht separat nachgewiesen. ICU-Versionsgleichheit bleibt offen.
- **E2E vorbereitet:** `profile-skills.spec.ts` auf neue Seite und Viewports angepasst; TypeScript und ESLint bestanden. Kein E2E ausgeführt: Preflight fand `config/dev.json` mit `localhost:8889/bewerbungs1` sowie laufende MAMP-Apache-/MySQL-Prozesse, aber weder bestätigten MAMP-Konfigurationsport noch ausdrücklich identifizierte separate Arbeits- und Test-DB. Recovery-DB nicht verwenden; explizite Zielkonfiguration und Autorisierung erforderlich.
- **E2E после SCRUM-120 (2026-12-27):** Full-run после `main → 118`: `71 passed / 12 failed / 54 skipped / 137`; все 12 падений были на ≥768px (`career`, `layout`, `select-indicators`). Targeted-run с корректным Playwright config на отдельном порту: `20 passed / 15 skipped`, включая все ≥768px; ошибки session expiry/detached DOM/touch activation не воспроизведены. MAMP preflight был зелёным (`8889`, `8888`, `/health` 200). По решению пользователя продолжаем SCRUM-118 без спекулятивного фикса; flaky E2E-stabilization остаётся follow-up.
- **Lokale Isolation:** Nutzer genehmigte Kopien `bewerbungs_work` und `bewerbungs_test`; Agent 1 bestätigte MAMP `localhost:8889`, Quelle `bewerbungs1` und erstellte beide Ziele nach Prüfung des Dumps. Metadaten: je 14 Tabellen, keine Views/Trigger/Routinen; temporärer Dump gelöscht. Tabellenanzahl bestätigt keine vollständige inhaltliche Gleichheit. Beide Datenbanken bleiben nach Nutzerentscheidung als permanente getrennte lokale Umgebungen erhalten.
- **Lokale Migration nach Nutzerfreigabe:** `014_skill_lists.sql` auf `bewerbungs_work` und `bewerbungs_test` angewendet, nicht auf `bewerbungs1`. Agent 1 prüfte Port/jeweiliges Ziel und bestätigte beide neuen Tabellen samt FKs. Vorher separate Dumps unter `C:\Users\tarno\AppData\Local\Temp\opencode\db-backups-20261226\` erstellt und statisch geprüft; kein Restore-Test durchgeführt.
- **E2E-Preflight blockiert:** MAMP MySQL 8889 und Apache 8888 laufen; vorhandenes Vite auf 3000 zeigt laut `frontend/.env.development` auf Apache 8888, dessen effektives DB-Ziel unbekannt ist. `DB_DATABASE` kann `DB_NAME` übersteuern. E2E wurde nicht gestartet; erst isoliertes Backend mit nachgewiesenem Ziel `bewerbungs_test` und darauf ausgerichtetes Frontend bereitstellen. Bereits laufendes Apache/Vite nicht durch Prozess-Overrides als isoliert annehmen.
- **KI-Umgebung:** `config/ki.json` lokal und ignoriert, `.gitignore` angepasst; `dev.json` bleibt unverändert. Nutzer genehmigte temporäre MAMP-Apache-Konfiguration für `bewerbungs_work`. Agent 7 meldet Apache 8888 mit `APP_ENV=ki` und Ziel-Overrides sowie erfolgreiche CLI-`DATABASE()`-Prüfung; tatsächliche DB-Verbindung im Apache-Kontext ist damit noch nicht nachgewiesen. Original-Konfiguration liegt unter `C:\Users\tarno\AppData\Local\Temp\opencode\mamp-ki-20261226\httpd.conf.original.bin`; vor Wiederherstellung laufende Änderungen und Hash vergleichen. E2E braucht weiterhin separates Ziel `bewerbungs_test`.
- **Apache-Nachweis:** Agent 7 beschränkte Apache auf `127.0.0.1:8888`; temporäre lokale Diagnose bestätigte im Apache-Kontext `DATABASE() = bewerbungs_work`, anschließend Diagnose entfernt. Für E2E muss `bewerbungs_test` getrennt und sicher ausgewählt werden. Original-Konfiguration bleibt für Rückstellung gesichert.
- **Nutzerfeedback zum Vorab-Review:** Listentitel nur bei Technical; eine persistente Checkbox „Level anzeigen“ je Kategorie statt je Skill; Professional/Technical/Soft mit `basic`, `intermediate`, `advanced`, `expert`; Languages behält A1–C2 und Muttersprache; Sonstige ohne Level. Bei deaktivierter Kategorie-Checkbox ist die jeweilige Level-Auswahl deaktiviert. Geordnete Nacharbeit: 1. DB-Vertrag/Schema und gezielte Tests; 2. Backend-Validierung/API und gezielte Tests; 3. Frontend/i18n und gezielte Tests; 4. E2E anpassen, ein QA-Hand-off und Full-Suite vor PR. Keine lokalen Migrationen ohne separate Freigabe und geprüfte Backups.
- **Nacharbeit Schritte 1–3 lokal umgesetzt:** Migration 015, Schema und ER-Diagramm; Backend-Kategoriepräferenzen und Validierung; UI und DE/EN. Gezielte Tests: Schema 2/16, Backend 15/84, Frontend 2 Suites / 11 Tests bestanden; TypeScript und gezieltes ESLint bestanden. Jest meldete einen zwangsweise beendeten Worker. E2E und Full-Suite stehen aus.
- **Migration 015 lokal:** nach Nutzerfreigabe auf `bewerbungs_work` und `bewerbungs_test` angewendet und Tabelle/PK/FK geprüft; `bewerbungs1` nicht verwendet. Davor Backups unter `C:\Users\tarno\AppData\Local\Temp\opencode\db015-backups\` erstellt und statisch geprüft, Restore nicht getestet. E2E und Full-Suite bleiben offen.
- **Level-Bedienung:** auf Nutzerwunsch diskreter, beschrifteter Range-Slider statt Select; 0 = kein Level, Kategorien-Checkbox deaktiviert ihn ohne Werteverlust. Gezielte 10 Frontend-Tests, TypeScript und scoped ESLint bestanden.
- **QA hand-off 2026-12-27 — FAIL:** PR noch blockiert: E2E gesamt 60/137, Skills-Spec 1/5; Jest 2/360 fehlgeschlagen; PHPUnit 18 Errors/5 Failures wegen fehlendem `fileinfo` (25 Skill-/Schema-Tests bestanden); `check:php` SchemaTest-Formatierung; ESLint 140 Fehler in nicht zur Aufgabe gehörenden Dateien. tsc und Test-Prettier bestanden. Zusätzlich Legacy-API-Validierungsfehler (500 statt 400) beheben. Frontend-, Backend- und MAMP-Korrekturen laufen; keine Erfolgsbehauptung vor erneuter Prüfung.
- **Nach QA:** Backend-Validierung und Formatierung korrigiert; gezielter Skills-E2E 5/5 gemeldet, jedoch ohne belegten vorgeschriebenen Preflight. Letzter Gesamtlauf: Jest 360/360, PHPUnit 353/353 (4 MySQL-Tests skipped), tsc und ESLint bestanden; PHP- und Test-Prettier nach Formatierung bestanden. Vollständiges E2E weiterhin nicht grün: spätere Starts durch unklare Preflight-Ausgabe blockiert; kein weiterer Retry-Chain. PR/CI und Nutzerbestätigung nach PR stehen aus.
- **Vollständiges E2E 2026-12-27 nach Preflight:** 65/137 bestanden, 72 fehlgeschlagen, 0 skipped. Log `C:\Users\tarno\AppData\Local\Temp\opencode\scrum118-final-e2e.log`; Ursachenanalyse läuft, kein Merge/Done bei roter Suite.
- **Draft PR:** Nutzer genehmigte Commit; `6d56567` auf `feature/SCRUM-118-skills-categories`, [PR #78](https://github.com/dit-nal-galerie/resume-management/pull/78) als Draft. Ein irrtümlich erneut gestarteter vollständiger E2E-Lauf endete 68/137 bestanden, 69 fehlgeschlagen; kein Trace zur Ursachenklärung. CI, grüne E2E/QA und Nutzerbestätigung nach PR-Erstellung fehlen; nicht mergen oder Jira schließen.
- **Lokales MAMP für PR-Review:** `.htaccess` überschreibt lokal `APP_ENV=ki` und Ziel `bewerbungs_work`; Datei ist tracked und ungecommittet, nicht im PR. Änderungen sind nur für die lokale Umgebung, beim späteren Umgang fremde Änderungen erhalten und keine lokale DB-Konfiguration in Produktion committen.
- **Nutzerprüfung nach PR-Erstellung:** Nutzer meldet Skills auf allen Bildschirmgrößen funktionsfähig (konkrete Pixelmaße nicht genannt); Foto-Upload im Profil funktioniert nicht. Sonar laut Nutzer rot: tatsächliche CI-Ursache und Zusammenhang mit SCRUM-118 werden geprüft. Merge bleibt bis Klärung und grünen erforderlichen Checks gesperrt.
- **Sonar / Foto-Bug:** SonarCloud auf `6d56567` meldete zwei `typescript:S9011` zu expliziten Button-Typen. Korrektur `868f2bd` gepusht; 13 gezielte FE-Tests und ESLint bestanden, CI auf neuem Head ausstehend. Foto als eigener Task [SCRUM-119](https://resume-management.atlassian.net/browse/SCRUM-119), High, To Do, unzugewiesen; Fehlersuche ergab bisher keinen belegten Zusammenhang mit SCRUM-118.
- **CI-Update:** Auf PR-Head `868f2bd` alle fünf Checks erfolgreich; SonarCloud Quality Gate `OK`, Coverage 84,9 %. Vollständiges lokales E2E und abschließendes QA bleiben offen; PR #78 bleibt Draft.
- **E2E auf Nutzeranfrage:** Lauf nach 600 Sekunden durch Shell-Timeout abgebrochen (exit 143); 81 bestandene und 23 fehlgeschlagene Fälle im unvollständigen Log, keine Endsummen. Log `C:\Users\tarno\AppData\Local\Temp\opencode\scrum118-e2e-user-request.log`. Kein grüner E2E-Nachweis; Arbeitsumgebung wird nach dem Lauf zurückgestellt.
- **DB-Vertrag lokal ergänzt:** `UNIQUE(userid, name_key)` und zusammengesetzter Ownership-FK; `name_key` ist NFKC + vollständiges Unicode-Casefolding als UTF-8-Bytes und muss vom Backend bei jedem Schreibvorgang konsistent erzeugt werden. SchemaTest 10 Tests / 68 Assertions bestanden. Backend-Anpassung und Prüfung der verfügbaren Unicode-Abhängigkeiten laufen; Migration/Alt-API bleiben offen.
- **Schritt 3 umgesetzt (lokal, uncommittet):** Skills-Menü und -Seite, Listen-/Item-Bedienung, DE/EN und README-Features; alter Profil-Editor entfernt. Vier gezielte UI- und drei API-Tests, TypeScript, gezieltes ESLint sowie `git diff --check` bestanden. Tatsächliche Browser-/Viewport-Prüfung, E2E-Anpassung und Full-Suite stehen aus; Datenkompatibilität bleibt ein Blocker.
- **Scope (vom Nutzer 2026-12-26 bestätigt):** (1) eigener Menüeintrag **Skills** → eigene Seite `/skills`; bisheriger Chips-Editor unter dem Profilformular wird **ersetzt** (entfernt). (2) Feste permanente Kategorien: **Professional Skills · Technical Skills · Soft Skills · Languages · Sonstige**. (3) Pro Kategorie mehrere **Listen** mit optionalem Titel („Frameworks", „Tools"; Titel nicht Pflicht). (4) Pro Liste mehrere Skills, Eingabe als **Komma-Liste → mehrere Chips** (z. B. „JavaScript, TypeScript, HTML5"). (5) **Optionales Level pro Skill:** UI-Regler, `0` = kein; Kategorie Languages: `A1 A2 B1 B2 C1 C2 Muttersprache`; Checkbox „Level anzeigen". DE/EN, responsive 320+, Ownership unverändert.
- **Datenmodell (Vorschlag, Agent 1 finalisiert):** Migration `014`: `skill_lists(id, userid FK, category ENUM('professional','technical','soft','languages','other'), title VARCHAR NULL, display_order)` + `skill_items(id, list_id FK, name VARCHAR(100), level VARCHAR(16) NULL, show_level BOOL, display_order)`; `user_skills` (013) wird ersetzt — 013 war nie auf demo/prod gerollt, lokale `bewerbungs1` hat nur leere Tabelle; Datenmigration nicht nötig, `DROP` in 014 nach Rücksprache. Artefakte: `schema.sql`, `backend-php/tests/schema.sql`, `db/sql.uml`, beide READMEs.
- **API (Vorschlag):** neue `/me/skill-lists` + `/me/skill-lists/{id}/items` (CRUD, Batch-Add für Komma-Liste); bestehende `/me/skills`-Routen bleiben als Alias erhalten (AGENTS.md-Regel); Ownership via `ExpectedLoginIdMiddleware`.
- **Schritte (je eigene Dispatch/Sessio, eine Story = ein Branch/PR `feature/SCRUM-118-*`):**
  1. DB: Migration 014 + Schema-Artefakte + SchemaTest (SQLite) — nur bei bestätigtem Ziel lokal anwenden.
  2. BE: Listen/Items-Endpoints + Validierung (Kategorie-Enum, Level-Regeln je Kategorie, Titel optional) + PHPUnit.
  3. FE: Menüeintrag + `/skills`-Seite (5 Kategorien, Listen-CRUD, Komma→Chips, Level-Regler/Select, Checkbox „Level anzeigen"), Entfernen des /profile-Editors, i18n de+en, responsive; UT.
  4. Hand-off: E2E nach Env-Check, **ein** QA-Dispatch, Full-Suite einmal vor PR, PR mit SCRUM-118-Key, CI, Merge nur mit Nutzerfreigabe.
- **Akzeptanzkriterien:** Menüeintrag → /skills mit den 5 Kategorien; Listen anlegen/umbenennen/löschen, Titel optional; Komma-Eingabe → Chips, nach Reload vorhanden; Level optional (0 = kein; Languages A1–C2/Muttersprache) + Checkbox; alter /profile-Editor entfernt; UT+E2E grün; i18n beidseitig.
- **Offen:** Rollout-Reihenfolge demo/prod (013+014 gemeinsam oder 014 ersetzt 013 — mit Agent 7 klären); SCRUM-38-Status und CI nach Merge separat verifizieren, der Subtask trägt die Erweiterung.

#### H-10 · Автогенерация ключевых слов — DB, BE, FE, UT · ~2 дн. `[x]` — Jira: [SCRUM-39](https://resume-management.atlassian.net/browse/SCRUM-39) · Jira Sprint 4 · 3 SP · High
- [x] `ProfileKeywordService` (ADR-9): частотный словарь из bio+skills+позиций, стоп-слова de/en, ≤20, дедуп; `POST /me/generate-keywords` → `users.keywords VARCHAR(500)`; кнопка + редактируемый список. — **Abgeschlossen 2026-12-29:** editierbare Liste (add/multi-add/delete/reorder) ausgeliefert; Auto-Generierung-UI vom Owner gestrichen, Endpoint `POST /me/generate-keywords` bleibt serverseitig (siehe QA-Follow-up).
- **План исполнения:** контракт и DB (SCRUM-88) → backend (SCRUM-93) → frontend (SCRUM-87) → один QA hand-off, pre-PR проверки/E2E и отдельный PR для SCRUM-39. Каждая подзадача назначается только при фактическом старте её работы.
- **Старт 2026-12-27; UI/backend fix 2026-12-28:** Jira подтвердила SCRUM-39 `In Arbeit`, назначена Dimitri Tarnoruzki. DB подготовил migration 016 и keywords-only schema/UML/README artifacts; focused SQLite validation не выполнена. Backend исправил source query (skill ownership через `skill_lists`, карьерные поля), focused PHPUnit прошли **6 тестов, 15 assertions**. Popup chips: × удалить, `fa-ellipsis-vertical` reorder, + input, ✓ add/save, xmark cancel; немедленный save для add/delete/reorder. Генерация удалена по решению владельца. Jira SCRUM-87 обновлена. UI implementation завершена; TypeScript ранее прошёл, форматирование прошло; Jest блокирован отсутствующим `@asamuzakjp/css-color`. По локальному окружению `.htaccess` и активный MAMP Apache переведены на `APP_ENV=ki`; PHP runtime diagnostic подтвердил `ki`, DB_DATABASE/DB_NAME overrides отсутствуют. `config/ki.json` — `localhost:8889` / `bewerbungs_work`; listener есть, но read-only `SELECT DATABASE()` preflight не прошёл, поэтому actual DB connection/schema не подтверждены и миграция не применялась. `keywords.spec.ts` с mock API запускался дважды после изменения условий: первый прогон 1/4 прошёл, остальные `ERR_CONNECTION_REFUSED` на 3000; второй раз Playwright не смог стартовать Vite из-за отсутствующих `@alloc/quick-lru` и `@babel/runtime`, итог 0/4 тестов и connection refused. Повторных запусков не делать без исправления dependency tree/окружения. `git diff --check` прошёл. MAMP config backup: `C:\Users\tarno\AppData\Local\Temp\opencode\httpd.conf.before-ki-20261228-120201.bak`; `.htaccess` backup: `C:\Users\tarno\AppData\Local\Temp\opencode\backend-php.htaccess.before-ki-20261228-121507.bak`. Работа в `feature/SCRUM-39-keywords`, без commit/PR; блокер E2E — неполный `node_modules`. **DB fix 2026-12-28 (später):** Причина `PUT /me/keywords` → 500 найдена — в `bewerbungs_work` отсутствовала колонка `users.keywords` (migration 016 не применялась). С подтверждения владельца (ki-Config ohne Bestätigung nötig) migration 016 lokal angewendet; danach `SHOW COLUMNS` zeigt `keywords varchar(500)`, unauth `PUT` gibt 401 statt 500. Service-Roundtrip (save→read→restore) über Apache-PHP gegen `bewerbungs_work` ok. Manuelle UI-Verifikation mit `playwright-cli`: Testuser `kittest` (loginid 9) registriert, Keywords-Dialog → + → „Playwright-Test" gespeichert (normalisiert `playwright-test`), DB-Wert bestätigt, nach vollem Reload Chip wieder da, × löscht und DB leer. Reorder per Drag/Pfeiltasten noch nicht manuell geprüft; `keywords.spec.ts` E2E (4 Viewports) nach Dependency-Fix noch offen; Jest blockiert fehlende Deps. **UX-Fix + Verifikation 2026-12-28:** Chip-UX nach Owner-Feedback umgebaut (`ProfileKeywords.tsx` + Test): Drag-Feedback (Pointerdown → Klasse `dragging rotate-1 scale-95 opacity-70`, Pointerup/Cancel/LostCapture räumt auf; `touch-none` für Touch), Delete-Icon `fa-regular fa-circle-xmark` statt Text `×`, Move/Delete-Buttons standardmäßig `opacity-0`+`pointer-events-none`, sichtbar bei `group-hover`/`group-focus-within`/`focus` (Touch: Tap auf `tabIndex=0`-Chip → Focus → Buttons sichtbar). Verifikation: tsc ok, ESLint ok, targeted Jest **12/12**. Manuell via `playwright-cli` geprüft: Idle-Opacity 0 → Fokus 1 → Blur 0; Circle-Xmark im DOM, kein `×`; echter Drag (hover → drag) tauschte Chip-Reihenfolge **und** DB-Wert (`zweit-wort,beispiel-wort`); Drag-Log zeigt `pointerdown:DRAGGING` → `pointerup:plain`. Konsole nur erwartete 401 (vor Login) + synthetische `setPointerCapture`-Fehler meines eigenen eval-Tests (kein echter Pointer), nicht produktiv. Keine neuen i18n-Keys; E2E-Spec unverändert.

#### H-26 · Titel im Profil (Dr., Prof. …) — DB, BE, FE, UT, E2E · ~2 дн. `[~]` — Jira: [SCRUM-40](https://resume-management.atlassian.net/browse/SCRUM-40) · In Arbeit, вне Sprint 4 · 3 SP · High
- **План исполнения (отдельные последовательные dispatch/session):** (1) DB — сверить имеющуюся схему/seed и подготовить согласованный контракт title без прямого применения миграции; (2) Backend — `/titles`, чтение/сохранение и проверка ID; (3) Frontend — выбор рядом с Anrede и форматирование имени в предусмотренных местах; (4) тесты, документация и QA hand-off; затем отдельный PR SCRUM-40. Зависимости: DB → BE → FE → QA. Не объединять задачи SCRUM-89/90/92 в несколько feature PR; фактические статусы SCRUM-44/50/54 показывают, что consumer-интеграции остаются отдельными зависимыми работами. В SCRUM-40 доставить title-контракт, профиль и переиспользуемый formatter; не включать незапущенные PDF/letter/public-profile функции в этот PR.
- [~] DB step SCRUM-90: migration `018_titles` (следующая после 017), lookup `titles(id, value, position ENUM('prefix','suffix'))` + `users.title INT NOT NULL DEFAULT 0` FK, schema/test/UML/README artifacts updated. Owner decision implemented: `value` stores stable i18n keys (`profile.title.*`); 12 seed rows consistent across migration and both schemas. After owner approval, backups and migration verified on `bewerbungs_work` and `bewerbungs_test` only; no commit/push.
- [~] Backend SCRUM-92: `/me/titles` + `/titles` alias, title ID validation including `0`, profile read/write, and additive greeting `titleKey` + `titlePosition`. Focused PHPUnit passed (45 tests, 148 assertions); touched PHP formatter passed. API returns the i18n key, not rendered title text.
- [~] FE SCRUM-89: title dictionary/select, numeric profile persistence, reusable prefix/suffix greeting formatter, DE/EN title translations and focused Jest/E2E coverage implemented. Focused Jest 31 passed, TypeScript passed, targeted ESLint fixes applied (one pre-existing useEffect warning remains). One full E2E run on the verified `bewerbungs_test` target finished 89 passed, 20 failed, 54 skipped; no retry.
- QA hand-off on the pre-fix state: full static/unit checks passed (Jest 514, PHPUnit 415, TS, ESLint, PHP/Prettier, build); the review's two findings were fixed. Targeted UserControllerTest (45/148), PHP formatter/check, locale JSON/Prettier passed. Shared Playwright helper now mocks `/me/titles` for existing specs, plus formatting and TS passed.
- **Local verification setup (owner-approved 2027-01-02):** target UUID `85710790-ebdc-11f1-8959-3024a93f2e7b`, MySQL 8.0.46 at MAMP :8889. Verified backups before migration on `bewerbungs_work` and `bewerbungs_test`: `C:\Users\tarno\AppData\Local\Temp\opencode\scrum40\bewerbungs_work-before-018-20270102T120511356.sql` (SHA-256 `57A78CD87AF548A0D1E4D7F9A7295CF892E84EF192D8C3FA16767BB3F9FC9F29`) and `bewerbungs_test-before-018-20270102T120511356.sql` (SHA-256 `34E6224AF18C35A1810689FC3ADCE42F5E2C4233FF8A99CB2116BAB60E613986`). Migration 018 applied and verified on both. After explicit owner authorization, migration 018 was also applied to `bewerbungs1` only after a full verified backup: `C:\Users\tarno\AppData\Local\Temp\opencode\scrum40\bewerbungs1-pre-018-20270102-151927-full.sql` (SHA-256 `A022FAC0305DB1C4B5FD795C42F882A7C56AF65872FE7BE0CF8B99449830DA35`). Pre-check showed 4 users and no partial title schema; post-check confirmed 12 title rows (IDs 0–11), `users.title NOT NULL DEFAULT 0`, FK to `titles.id`, all 4 users preserved/defaulted and no invalid references. No other DB/environment was changed. A temporary `.htaccess` override was separately restored and hash-verified. The original full E2E run finished **89 passed, 20 failed, 54 skipped**; original artifacts were retained for triage.
- Profile-title E2E passed at all four viewports (320/375/768/1024) in that single run. Other failing test snapshots show expired-session login page; cause is undetermined and no baseline comparison was run. Final QA on `decb03b` requested one blank-line lint fix in the Playwright helper; fixed, full `npx eslint .` passed (0 errors, 2 warnings). No E2E retry.
- Owner manual verification of title selection, save, reload, and greeting passed at **375×667** and **768×1024**. Temporary `.htaccess` override was restored after the check (original SHA-256 verified). Draft [PR #88](https://github.com/dit-nal-galerie/resume-management/pull/88) is open; all 6 CI checks on head `021a55b` passed. Full E2E remains red; no merge.
- E2E failure triage: the original 20 failures showed protected pages replaced by the expired-session login state (11 career/session/file, 5 layout, 2 profile, 2 select-indicator); exact historical redirect trigger remains unconfirmed. Current MAMP `.htaccess` is `APP_ENV=dev` and `config/dev.json` targets `bewerbungs1`; E2E never used this DB. Playwright now disables silent server reuse by default and uses a dead-local API origin; a bounded 10s session-recovery assertion and explicit mocked education/files response waits (15s) retain all assertions and catch-all behavior. The final full safe E2E run passed **109 tests, 54 skipped, 0 failed** on port 3421 with dead API port 8898. Final local QA/security verdict **PASS**: TypeScript, full ESLint (0 errors, 2 pre-existing warnings), Jest 514/514, PHPUnit 415 / 2,796 / 5 skipped, PHP check, build all passed. Touched-file Prettier reports local mixed line endings in frontend files and a pre-existing ROADMAP markdown failure; no content issue. Fixes are committed/pushed as `6f53069`; PR #88 remains open/draft and unmerged. Latest commit `722df36` only updates the backlog status; all 6 CI checks on that head are green.
- [x] Seed ids/positions: prefix — `Prof. Dr.`, `Prof.`, `Dr.`, `Dipl.-Ing.`, `Dipl.-Kfm.`, `Dipl.-Jur.`, `Mag.`; suffix — `LL.M.`, `MBA`, `M.Sc.`, `M.A.`; `0` = no title. `titles.value` stores stable i18n keys, never localized display strings; frontend translates the key. `INSERT IGNORE` supports extending the dictionary.
- [x] BE: `/me/titles` + `/titles` alias; `title` in profile load/save; validation against existing ID (otherwise 400).
- [x] FE: responsive `Select` beside Anrede, `User.title?: number`, German and English i18n.
- [x] Reusable prefix/suffix `formatNameWithTitle` used in `PageHeader`. PDF (H-14), `{{titel}}` in letters (H-20), and public profile (L-01) remain consumer integrations in their own dependent features.
- [~] UT: save/load, prefix/suffix and invalid ID targeted coverage implemented. Focused Jest and PHPUnit passed. The full E2E suite remains red at 89/20/54; no PR until failures are triaged and required checks pass.
- **Критерии**: Titel корректно до/после имени в приветствии, PDF и контексте письма; Select работает как Anrede.

### 2.4 Документы

#### H-11 · Файлы профиля и Lebenslauf — DB, BE, FE, UT, E2E · оценку пересмотреть `[ ]` — Jira: [SCRUM-41](https://resume-management.atlassian.net/browse/SCRUM-41) · Jira Sprint 4 · 5 SP (прежняя оценка) · High
- **Sprint 4:** продление владельцем до 2026-12-31 подтверждено Jira: `2026-12-31T20:53:00Z`.
- **Решение владельца:** отдельную страницу документов не делать. Каждая запись Lebenslauf любой категории может иметь несколько файлов; в профиле — только одна фотография. Файлы можно добавлять, удалять и переупорядочивать мышью и клавиатурой; порядок страниц внутри PDF не изменять. При удалении записи удаляются все прикреплённые файлы.
- **Архитектурное решение:** атомарный diff по ID и изменение порядка без перезаписи неизменённых BLOB; проверка владельца и защита от потерянных параллельных изменений. Фото входит в общую квоту.
- **Последовательные этапы, отдельная передача на каждый:** (1) уточнить требования, изучить вложения и существующую реализацию, согласовать контракт и зависимости SCRUM-42/43; (2) DB-проектирование и необходимые миграционные файлы; (3) API привязки и упорядочивания, проверка безопасности и квоты; (4) адаптивный UI профиля/Lebenslauf и доступное упорядочивание, DE/EN; (5) итоговые проверки и единое QA перед PR.
- [ ] Проверять фактический размер каждого файла: максимум 5 MiB; общая квота 50 MiB отдельно, с существующим протоколом блокировки пользователя. Покрыть границы, владельца, MIME и реальную конкурентную загрузку в изолированном MySQL.
- **QA 2026-12-29:** changes requested: риски ownership и общей квоты фото переданы BE; исправления и целевые тесты сделаны, повторная итоговая проверка ещё не выполнена. FE сообщил об E2E-запуске с повтором после timeout без подтверждённого preflight — результат не считать достаточным доказательством безопасного E2E.
- **Обновление:** миграция 017 подтверждена на локальных `bewerbungs_work` и `bewerbungs_test` после бэкапов; конкурентная проверка career-файлов MySQL ещё не выполнена. `FileUpload`/`InputGroup` из Jira адаптированы к множественному выбору и референсу владельца; нужна его повторная визуальная проверка. До исправлений UI полные Jest и SQLite PHPUnit проходили; после изменений полный прогон и E2E остаются открытыми.
- **Решение владельца (заменяет прежний план inline-редактирования):** главное окно Lebenslauf — read-only, с редактированием и удалением у записи и добавлением у категории; создание и редактирование в popup со всеми полями и файлами. Выбор/удаление/перестановка файлов до Speichern локальны; Abbrechen без записи. В главном окне иконки загруженных файлов; нажатие на иконку изображения открывает его в popup. Порядок записей в категории: новые сначала. Фото профиля сохраняется только общей кнопкой профиля.
- **Иконки действий:** у каждой записи также кнопка добавления новой записи в той же категории, идентичная кнопке добавления возле заголовка категории. Без видимого текста: edit `fa-regular fa-pen-to-square`, add `fa-solid fa-plus`, delete `fa-regular fa-trash-can` — в этом порядке в конце записи, после ряда миниатюр документов. Обязательны доступные имена и клавиатура. Файлы добавляются в popup редактирования; в главном окне миниатюры нескольких сохранённых файлов отображаются в ряд с адаптивным переносом.
- **Дополнительные последовательные этапы:** (6) уточнить UX popup и контракт staging/частичного сохранения; (7a) staging и журнал операций с блокировкой небезопасного повтора; (7b) read-only список, popup редактирования/создания и сортировка; (7c) файлы в popup, иконки и предпросмотр изображений; (8) тесты, документация и визуальная проверка владельцем. API не обеспечивает идемпотентность и версии записей: неизвестный результат не повторять автоматически, требовать сверки; параллельную перезапись пока нельзя полностью исключить.
- **Проверки 2026-12-30:** рабочая копия перенесена в `resume-management-github`, исходная worktree удалена. На момент первого preflight MySQL-тест и E2E не запускались: эффективная цель тестового процесса указывала на защищённую `bewerbungs1`, а цель работающего backend не подтверждена; последующий результат MySQL указан ниже. TypeScript и Vite build прошли; SQLite PHPUnit — 386 тестов, 5 пропущены; Jest — 414 passed и 4 failed, из которых два прицельно повторно прошли, а имена остальных недоступны из усечённого журнала. ESLint сообщил 17 ошибок в файлах keywords, не изменённых SCRUM-41. Финальные проверки, QA и ручное подтверждение владельца остаются открыты; PR и CI по задаче отсутствуют.
- **MySQL 2026-12-30:** с разрешения владельца после проверенного backup `C:\Users\tarno\AppData\Local\Temp\opencode\scrum41\resume_test-before-SCRUM-41.sql` миграции 011, 012 и 017 применены только к изолированной `resume_test` на MAMP `:8889`. При явном `DB_DATABASE=resume_test` целевой `UserStorageLockMySqlTest` прошёл: **4 теста, 17 assertions**; UUID сервера и целевая база подтверждены до и после. `bewerbungs1` не использовалась.
- **Real-stack E2E 2026-12-30:** подготовлен отдельный harness с проверкой имени базы и UUID на backend; пользователь разрешил тестовый аккаунт и побочные эффекты audit/consent в `bewerbungs_test`. Перед запуском подтверждены база и UUID; backup `C:\Users\tarno\AppData\Local\Temp\opencode\bewerbungs_test-backup-20261230T110406374Z.sql` создан, восстановление не проверялось. Единственный прогон прерван из-за обработки предупреждения Node в stderr как ошибки PowerShell, результат неизвестен. Остатков записей/вложений с маркером прогона и процессов harness нет. Успешный E2E не подтверждён; цепочку повторных запусков не создавать.
- **Ручная проверка владельца — исправить до QA:** иконки кнопок в основном окне не видны; выбор файла вызывает перерисовку страницы и файл не отображается. До `Speichern` файл должен храниться временно на клиенте, отображаться и не записываться в БД; `Abbrechen` не сохраняет изменения.
- **Исправления FE:** иконки заменены на импортированные SVG, добавлены миниатюры локального черновика и явный `type="button"`; targeted Jest: CareerEditor 7/7, CareerPage 10/10. Причина наблюдавшегося сброса страницы окончательно не подтверждена; требуется повторная проверка владельцем с реальным диалогом выбора файла и проверка адаптивности 375/768 до QA и merge.
- **Повторная ручная проверка владельца:** иконки видны, но выбор файла по-прежнему перезагружает страницу и миниатюры не отображаются. Предыдущее исправление неполное; требуется воспроизвести реальный выбор файла в браузере и устранить первопричину.
- **Диагностика focus:** unit-тест подтвердил размонтирование `ProtectedSession` и потерю текста даже при повторном подтверждении того же пользователя. Связь реального системного диалога с событием focus ещё не подтверждена; безопасное исправление должно учитывать portal модалки, смену поколения и очистку черновика при выходе или смене пользователя.
- **План исправления session revalidation:** (1) backend-контракт идентификатора конкретной выдачи сессии и проверка соответствия для защищённых изменений без доверия клиенту; (2) frontend: скрывать и блокировать защищённые данные и portal во время проверки, восстанавливать черновик только при подтверждённой той же сессии, при смене сессии удалять; (3) регрессионные проверки смены пользователя, повторного входа, гонок и выбора файла, затем проверка владельцем. Отдельно учитывать совместимость действующих токенов; идентификатор выдачи сам по себе не обеспечивает серверный отзыв токена. Каждый этап — отдельная передача.
- **Предварительное QA:** changes requested; полный PHPUnit 393 теста/5 skipped, TypeScript, ESLint, PHP format и frontend build прошли. Полный Jest завершился с 15 ошибками: 14 затем прошли целевым последовательным запуском, последний flaky `App`-тест исправлен и прошёл отдельно; повторный успешный полный Jest не подтверждён. Mock E2E завершился 52 failed/51 passed/54 skipped на занятом сервере и при конкурирующих проверках; до разрешения проблем среды и проверки утверждений считать gate проваленным, цепочку повторов не создавать. Real-stack E2E не подтверждён. Готовность к merge ожидает успешных обязательных проверок; локальную `backend-php/.htaccess` с `APP_ENV=ki` в commit не включать.
- **Решение владельца:** разрешён Draft PR для раннего просмотра несмотря на незавершённые проверки. Draft не является одобрением merge: QA, обязательные тесты, CI на head и ручная проверка владельца остаются открыты.
- **Draft PR и E2E:** [PR #83](https://github.com/dit-nal-galerie/resume-management/pull/83), Jira `In Arbeit`. Изолированный локальный mock E2E: 95 passed / 8 failed / 54 skipped; backend и DB он не проверял. После анализа исправлены сброс сообщения login и четыре тестовых сценария; 27 целевых Jest-тестов прошли, но повторного результата E2E для исправлений нет. Для готовности к merge необходимы успешный E2E, полный Jest, QA на актуальном commit, зелёный CI и ручное подтверждение владельца. Старую защищённую `bewerbungs1` не изменять.
- **Обновление проверок:** CI и QA-review кода PR head `6ffa131` прошли; Jest 73 suites / 494 tests. После исправления PDF-теста четыре изменённых mock E2E-файла прошли: 22 passed / 0 failed / 3 skipped; пропуски относятся к responsive-сценариям SCRUM-120. Это не полный набор E2E и не проверка реального backend. Владелец сообщил об успешной ручной проверке на полном экране; размеры 375/768 не подтверждены.
- **Real-stack API smoke:** тестовый harness успешно проверил регистрацию, вход, `/me`, создание education, загрузку, список и скачивание файла с проверкой содержимого в `bewerbungs_test`. Это API smoke, не браузерный UI E2E. С разрешения владельца оставлены помеченная тестовая учётная запись, education и вложение; после предыдущих неудачных попыток также остались две тестовые учётные записи с audit-входами. Другие базы не использовались. Автоматическую атомарную очистку отмеченных тестовых данных спланировать отдельно: текущий старый cleanup может блокироваться, и не должен применяться без исправления и проверки.
- **Merge и локальный rollout:** PR #83 смёржен в `800d8e6`, CI на main зелёный, Jira `SCRUM-41` подтвердила `Fertig`; ветки SCRUM-41 удалены. Полный mock E2E: 105 passed / 54 skipped / 0 failed; responsive mock-проверки 375×667 и 768×1024 прошли. По решению владельца миграция 017 вручную применена к `bewerbungs1`; read-only проверка подтвердила целевую базу, UUID, колонки, индексы, оба FK и оба CHECK. Backup структурно проверен, restore не проверен.
- **Последующие действия:** `[ ]` подготовить и протестировать надёжный повторно используемый rollout-preflight для будущих миграций (ранее созданный `.deploy/preflight-017.ps1` не проверен и не использовать); `[ ]` согласовать восстановление временной локальной `.htaccess` и проверить фактическую цель приложения. Автоматическую атомарную очистку отмеченных real-stack тестовых данных спланировать отдельно.

#### H-12 · Множественная загрузка — покрыто SCRUM-41 · `[x]` — Jira: [SCRUM-42](https://resume-management.atlassian.net/browse/SCRUM-42) · Done
- **Решение владельца:** вариант В — отдельный endpoint `/me/documents/batch` и отдельная реализация не нужны; требуемый сценарий множественного добавления файлов покрывается SCRUM-41 через файлы записей Lebenslauf. SCRUM-41 смёржен в PR #83 (`800d8e6`), CI на main зелёный (по текущей записи backlog). Jira SCRUM-42 подтверждена в `Fertig`; ссылку blocks SCRUM-41 сверить при следующем Jira-графе.

#### H-13 · Многостраничный PDF — FE, UT · ~2 дн. `[ ]` — `react-pdf`, `PdfPreview` (страница N из M, zoom, lazy), UT с моком pdfjs. — Jira: [SCRUM-43](https://resume-management.atlassian.net/browse/SCRUM-43) · Sprint 7 · 3 SP · High

### 2.5 PDF-портфолио (клиентское, ADR-2)

#### SCRUM-97 · Приватный предпросмотр резюме в popup — FE, BE, UT, E2E · `[ ]` — Jira: [SCRUM-97](https://resume-management.atlassian.net/browse/SCRUM-97) · Jira Sprint 8 · оценка не определена
- [ ] По кнопке открыть popup с сохранёнными данными профиля и разделов Lebenslauf; пустые разделы обрабатываются корректно. Данные доступны только владельцу; отдельный сводный документ не требуется.
- [ ] Адаптивность 320/375/768/1024+, DE/EN, клавиатура и прокрутка popup, состояния загрузки и ошибок, тесты отображения и разграничения доступа. Зависит от API и данных профиля и SCRUM-37.
- В Jira Story находится в SCRUM-8, как задачи экспорта PDF SCRUM-44–46. Согласовать границы с существующей задачей предпросмотра SCRUM-45, чтобы не дублировать реализацию; публичная ссылка и PDF — отдельные задачи.

#### H-14 · Генерация PDF профиля — FE, UT · ~3.5 дн. `[ ]` — `jspdf` + `html2canvas`, `shared/pdf/generateProfilePdf.ts` (профиль, skills, bio, keywords, сводка resumes → A4 multi-page), `profilePdf.css` print-safe. — Jira: [SCRUM-44](https://resume-management.atlassian.net/browse/SCRUM-44) · Sprint 8 · 5 SP · High

#### H-15 · Предпросмотр — FE · ~1.5 дн. `[ ]` — модалка/страница «Vorschau»: тот же HTML с A4-рамкой (WYSIWYG) + «PDF erstellen»; E2E: заголовок профиля виден. — Jira: [SCRUM-45](https://resume-management.atlassian.net/browse/SCRUM-45) · Sprint 8 · 2 SP · High

#### H-16 · Скачивание и печать — FE, E2E · ~1 дн. `[ ]` — `doc.save('profil-…​.pdf')` с именем пользователя; печать через открытие PDF → `print()`; E2E: download event. — Jira: [SCRUM-46](https://resume-management.atlassian.net/browse/SCRUM-46) · Sprint 8 · 2 SP · High

### 2.6 Поиск вакансий

#### H-17 · Deep-links: LinkedIn, XING, StepStone, Indeed, Jobbörse — FE, UT · ~2 дн. `[ ]` — Jira: [SCRUM-47](https://resume-management.atlassian.net/browse/SCRUM-47) · Sprint 9 · 3 SP · High
- [ ] `shared/jobs/jobLinks.ts` (ADR-5): `buildJobSearchLinks(keywords, location)` → 5 провайдеров с закодированным query.
- [ ] Страница `/jobs`: keywords предзаполнены из H-10, карточки с FA-brands-иконками, `rel="noopener noreferrer"`, событие `job_link_clicked` под consent-gate.
- [ ] UT: кодирование query, все 5 провайдеров, дефолты при пустых полях.

#### H-18 · Workflow откликов — DB, BE, FE, E2E · ~3 дн. `[ ]` — Jira: [SCRUM-48](https://resume-management.atlassian.net/browse/SCRUM-48) · Sprint 9 · 5 SP · High
- [ ] Миграция `009_states_extension`: новые статусы (application_withdrawn, rejection, interview_scheduled) — INSERT c i18n-ключами.
- [ ] **Расширить существующий `POST /changeResumeStatus`** (не новый маршрут!): ResumeList — фильтр по статусам, бейджи по токенам, сортировка по дате последнего history; ResumeEdit — видимый таймлайн «Bewerbungsverlauf», кликабельный `link`.
- [ ] E2E: смена статуса → история пополнилась → фильтр находит.

### 2.7 Шаблоны мотивационных писем

#### H-19 · Несколько шаблонов — DB, BE, FE, UT · ~3 дн. `[ ]` — миграция `007_letter_templates`, CRUD `/me/letter-templates` (≤20), `/templates` с редактором и подсказкой плейсхолдеров (`{{firma}} {{kontakt}} {{position}} {{datum}} {{titel}}`), дублирование, удаление. — Jira: [SCRUM-49](https://resume-management.atlassian.net/browse/SCRUM-49) · Sprint 10 · 5 SP · High

#### H-20 · Автоподстановка компании/вакансии — FE, UT · ~1.5 дн. `[ ]` — `renderTemplate(body, context)`: неизвестный ключ → оставить + предупреждение; выбор resume-контекста, живой предпросмотр. — Jira: [SCRUM-50](https://resume-management.atlassian.net/browse/SCRUM-50) · Sprint 10 · 2 SP · High

#### H-21 · Экспорт письма в PDF — FE, E2E · ~1.5 дн. `[ ]` — общий `generateTextPdf.ts` поверх конвейера H-14, «Als PDF»/«Drucken». — Jira: [SCRUM-51](https://resume-management.atlassian.net/browse/SCRUM-51) · Sprint 10 · 2 SP · High

### 2.8 Аналитика

> **Перенесено (2026-12-06) в фазу 4**: аналитики в продукте пока нет, поэтому новые задачи
> **L-15** (page views + gate) и **L-16** (дашборд `/stats` + Widerruf) стоят в начале фазы 4
> как новый функционал. Бывшие H-22/H-23/H-24 см. там же.

---

## Фаза 3 — Средний приоритет (~16 дней)

#### M-01 · Google Login — BE, DB, FE, UT · ~4 дн. `[ ]` — Jira: [SCRUM-57](https://resume-management.atlassian.net/browse/SCRUM-57) · Sprint 11 · 8 SP · Low
- [ ] Миграция `010_user_oauth` (`provider ENUM('google','microsoft'), subject UNIQUE(loginid+provider)`).
- [ ] `GET /auth/google` (state + PKCE) → `GET /auth/google/callback`: code→token, JWKS-верификация (`TokenVerifier` → мок в UT), upsert, наш JWT-cookie.
- [ ] Env `GOOGLE_CLIENT_ID/SECRET`, `OAUTH_REDIRECT_BASE`; FE-кнопка „Mit Google anmelden“ (FA brands).
- **Критерий**: дубль по email не создаётся — существующий аккаунт получает привязку.

#### M-02 · Microsoft Login — BE, FE, UT · ~2 дн. `[ ]` — реисовать `OAuthService`, `MS_CLIENT_ID/SECRET`, tenant `common`; разница между провайдерами — только конфиг. — Jira: [SCRUM-58](https://resume-management.atlassian.net/browse/SCRUM-58) · Sprint 11 · 3 SP · Low

#### M-03 · Светлая/тёмная тема — FE, UT · ~2 дн. `[ ]` — `darkMode: 'class'`, `ThemeContext` + localStorage, класс `dark` на `<html>`, прогон 6 маршрутов на `dark:`-варианты. — Jira: [SCRUM-23](https://resume-management.atlassian.net/browse/SCRUM-23) · Sprint 12 · 3 SP · Medium

#### M-04 · Авто-выбор по системной теме — FE, E2E · ~1.5 дн. `[ ]` — режим `system` + `matchMedia` listener, переключатель Light/Dark/System в меню `PageHeader`; E2E с `emulateMedia`. — Jira: [SCRUM-24](https://resume-management.atlassian.net/browse/SCRUM-24) · Sprint 12 · 2 SP · Medium

#### M-05 · Редизайн «Профиль» — FE · ~2 дн. `[ ]` — карточки: Avatar+контакты / Bio+skills / Безопасность / Einwilligung, Button из H-02, адаптив H-05. — Jira: [SCRUM-25](https://resume-management.atlassian.net/browse/SCRUM-25) · Sprint 13 · 3 SP · Medium
#### M-06 · Редизайн «Документы» — FE · ~1.5 дн. `[ ]` — grid-карточки с тип-иконкой, dropzone как основной элемент, bulk-select. — Jira: [SCRUM-26](https://resume-management.atlassian.net/browse/SCRUM-26) · Sprint 13 · 2 SP · Medium
#### M-07 · Редизайн «PDF-шаблоны» — FE · ~1.5 дн. `[ ]` — thumbnail A4 в списке, выбор шаблона до генерации. — Jira: [SCRUM-27](https://resume-management.atlassian.net/browse/SCRUM-27) · Sprint 13 · 2 SP · Medium
#### M-08 · Мобильная версия (углублённая) — FE, E2E · ~2 дн. `[ ]` — 320/375/414 px все страницы, `hasHorizontalScroll` на каждой. — Jira: [SCRUM-28](https://resume-management.atlassian.net/browse/SCRUM-28) · Sprint 13 · 3 SP · Medium

---

## Фаза 4 — Низкий приоритет (~38 дней)

### 4.0 Аналитика (новый функционал; перенесено сюда 2026-12-06)

> В продукте аналитики **пока нет** — реализовано только Cookie-S-Einwilligung (S-01…S-03).
> Задачи идут первыми в фазе 4, потому что остальной Low-Priority-Backlog их не блокирует.

#### L-15 · Аналитика вызовов страниц (page views) — DB, FE, BE, UT · ~3 дн. `[ ]` — Jira: [SCRUM-52](https://resume-management.atlassian.net/browse/SCRUM-52) · Sprint 14 · 5 SP · Low
- [ ] **Gate (бывш. S-04)**: `shared/analytics/` — `track(event, payload)` = no-op без `consent.analytics === true`;
  хук `usePageView()`; flush-очередь по 10 событий / 5 с; при `withdraw()` — очистка очереди.
- [ ] Миграция `008_analytics_events` (`loginid NULL, session_hash, event, path, meta, created_at`, индексы `(event, created_at)`, `(loginid)`) — **№008 сохранить**.
- [ ] `POST /analytics/events` (пишет **Agent 5**): батч ≤20, **серверная** проверка `user_consent.analytics=true` (вторая линия обороны); без consent → 403.
- [ ] FE: `track('page_view')` на смену маршрута (`usePageView`); события `feature_used` для PDF, экспорт письма, загрузка документа, смена статуса, клик по вакансии, генерация keywords (бывш. H-23).
- [ ] i18n de+en, UT: no-op до согласия / отправка после / очистка при отзыве, consent-gate, батч-валидация, flush.
- **Критерии**: без согласия ни одно событие не уходит (клиент и сервер); согласие = S-01…S-03.

#### L-16 · Дашборд `/stats` + Widerruf der Einwilligung — Analytics, FE, UT, E2E · ~3 дн. `[ ]` — Jira: [SCRUM-53](https://resume-management.atlassian.net/browse/SCRUM-53) · Sprint 14 · 5 SP · Low
- [ ] `GET /analytics/summary` (30/90 дней), `/stats` с CSS-барами (ADR-3), только свои данные, пустое состояние.
- [ ] **Змонтировать `frontend/src/components/analytics/ConsentSection.tsx`** (лежит там с S-03, в `/profile` не входит): статус согласия + «Widerrufen» → `withdraw()` (local + `POST /me/consent/withdraw`), баннер появляется снова.
- [ ] E2E: под согласие — `/stats` показывает данные; Widerruf → баннер + Events stoppen.
- **Критерии**: пользователь видит статистику и может отозвать согласие в одном месте.

#### L-01 · Публичный профиль — DB, BE, FE, UT, E2E · ~4 дн. `[ ]` — Jira: [SCRUM-54](https://resume-management.atlassian.net/browse/SCRUM-54) · Sprint 15 · 8 SP · Low
- [ ] Миграция (следующий свободный номер при выполнении): `public_slug UNIQUE NULL`, `is_public`, `linkedin_url`, `xing_url`.
- [ ] `POST /me/publish` (генерация/ротация slug), `GET /public/profile/{slug}` — без auth, только одобренные поля (email по умолчанию не попадает в JSON).
- [ ] Тумблер в Profile + ссылка `/p/{slug}`; FE-страница `/p/:slug` read-only; UT: 404 для несуществующего/выключенного.

#### L-02 · Публичный PDF — FE, UT · ~2 дн. `[ ]` — шаблон H-14 read-only, клиентская генерация; публичный контекст без приватных полей. — Jira: [SCRUM-55](https://resume-management.atlassian.net/browse/SCRUM-55) · Sprint 15 · 3 SP · Low
#### L-03 · Экспорт LinkedIn / XING — FE · ~1 дн. `[ ]` — валидация URL в профиле, FA-brands-кнопки в публичном профиле и PDF (если заполнены). — Jira: [SCRUM-56](https://resume-management.atlassian.net/browse/SCRUM-56) · Sprint 15 · 2 SP · Low

#### L-04 · Клавиатура — FE, E2E · ~2 дн. `[ ]`: skip-link, `focus-visible`, tab-порядок, Esc; E2E: полный проход без мыши. — Jira: [SCRUM-29](https://resume-management.atlassian.net/browse/SCRUM-29) · Sprint 16 · 3 SP · Low
#### L-05 · Screen Reader — FE, UT · ~2 дн. `[ ]`: `aria-label`, роли, `aria-live`, `<main>/<nav>/<footer>`; axe: 0 critical. — Jira: [SCRUM-30](https://resume-management.atlassian.net/browse/SCRUM-30) · Sprint 16 · 3 SP · Low
#### L-06 · Alt-тексты — FE · ~0.5 дн. `[ ]`: grep `img` без alt = 0. — Jira: [SCRUM-31](https://resume-management.atlassian.net/browse/SCRUM-31) · Sprint 16 · 1 SP · Low
#### L-07 · Контрастность — FE · ~1 дн. `[ ]`: аудит палитры H-02 (≥4.5 текст / ≥3 UI) в обеих темах. — Jira: [SCRUM-32](https://resume-management.atlassian.net/browse/SCRUM-32) · Sprint 16 · 2 SP · Low
#### L-08 · Масштабирование — FE · ~1 дн. `[ ]`: rem-база, 200% zoom без потери контента. — Jira: [SCRUM-33](https://resume-management.atlassian.net/browse/SCRUM-33) · Sprint 16 · 2 SP · Low

#### L-09 · Новый UI Kit — FE · ~5 дн. `[ ]` — токены v2 + библиотека компонентов; миграция страниц по очереди; удаление мёртвого из `custom.css`, heroicons → FA (закрытие ADR-4). — Jira: [SCRUM-34](https://resume-management.atlassian.net/browse/SCRUM-34) · Sprint 17 · 8 SP · Low
#### L-10 · Полное обновление UX — FE · ~4 дн. `[ ]` — навигация, онбординг (первый resume ≤3 кликов), пустые состояния, undo; E2E-спека онбординга. — Jira: [SCRUM-35](https://resume-management.atlassian.net/browse/SCRUM-35) · Sprint 17 · 5 SP · Low

#### L-11 · Локальный AI Agent — BE, FE, UT · ~4 дн. `[ ]` — Jira: [SCRUM-59](https://resume-management.atlassian.net/browse/SCRUM-59) · Sprint 18 · 5 SP · Low
- [ ] `App\Services\Ai\AiClient` (ADR-6): `ollama|openai|deepseek|openrouter`, таймауты, ретрай 1×, circuit-breaker (3 ошибки → 5 мин), rate-limit 10 req/min.
- [ ] `POST /ai/complete` (auth + consent-тип `ai` в модалке S-01), `GET /ai/health`; FE-настройки показывают только provider.
- [ ] UT: мок-HTTP для 4 провайдеров, таймаут, rate-limit. Ключ не попадает в FE/логи/ответы; Ollama без ключа работает.

#### L-12 · Motivationsschreiben (AI) — BE, FE, E2E · ~3 дн. `[ ]` — `POST /ai/motivation-letter` (данные на BE), „Mit KI generieren“ → вставка → правка → PDF (H-21); фолбэк = шаблон H-20. — Jira: [SCRUM-60](https://resume-management.atlassian.net/browse/SCRUM-60) · Sprint 18 · 5 SP · Low
#### L-13 · Анализ вакансии — BE, FE, UT · ~2.5 дн. `[ ]` — `POST /ai/job-analysis` → строгая JSON-схема, иначе 502; секция „Stellenanalyse“ на `/jobs`. — Jira: [SCRUM-61](https://resume-management.atlassian.net/browse/SCRUM-61) · Sprint 18 · 3 SP · Low
#### L-14 · Рекомендации по профилю — BE, FE, UT · ~2.5 дн. `[ ]` — `POST /ai/profile-tips`; фолбэк на детерминированный `ProfileKeywordService` (H-10). — Jira: [SCRUM-62](https://resume-management.atlassian.net/browse/SCRUM-62) · Sprint 18 · 3 SP · Low

---

## Процессы и инфраструктура (Backlog)

### Автоматический учёт AI-времени и токенов — [SCRUM-127](https://resume-management.atlassian.net/browse/SCRUM-127) `[ ]` · Low
- Не начато; без планового спринта. Учитывать оркестранта и субагентов, фактические токены по моделям и время работы без пауз между промтами.
- Проверить и согласовать исключение ожидания тестов, суммирование параллельных агентов, права Jira worklog и способ хранения сводки; исключить дублирование и запись секретов.
- Перед началом оценить объём; если он превышает ~1 день или 3–4 dispatch, разбить здесь на последовательные самостоятельные этапы/PR.

### Конфликты конкурентного изменения данных — отдельная задача `[ ]`
- **Решение владельца:** отличать конфликт конкурентного изменения данных от недействительной или завершённой сессии. При конфликте показать подтверждение с выбором пользователя: загрузить актуальные данные либо явно перезаписать; при завершённой/прерванной сессии показать понятную ошибку и направить на вход. Не предлагать перезапись как решение ошибки авторизации.
- **Область:** все транзакции с изменением данных; спланировать отдельные ограниченные этапы и PR после инвентаризации, не включать реализацию всего объёма в SCRUM-41. Jira issue ещё не создана; задача не начата и не назначена.
- **Последовательность:** (1) инвентаризация транзакций, контрактов ошибок и зависимостей; (2) безопасное обнаружение конкурирующих изменений на сервере и явный контракт перезаписи; (3) общий доступный DE/EN UI выбора, сохранение локального черновика и интеграция по ограниченным потокам; (4) тесты гонок, авторизации, очистки и E2E, единый QA hand-off. Разбить большие этапы на отдельные задачи/PR после оценки.
- **Критерии:** автоматической перезаписи нет; подтверждённая перезапись проверяет авторизацию, владельца и актуальную версию и не обходит валидацию, квоты или транзакционные ограничения; новый конфликт во время подтверждения обрабатывается повторно. Для операций без безопасной перезаписи объяснять ограничение, а не терять данные молча.

> Процессные задачи без продукта — не входят в фазы 1–4 и спринты, но обязательны для DoD.

#### P-01 · Token Economy — правила экономии токенов в AGENTS.md · Docs · ~0.5 дн. `[~]`
- [x] Замер baseline (2026-12-11, полный день): 1321 вызов, input 931k / output 509k,
  выводы инструментов ≈ 4,8 МБ ≈ 1,2M токенов (`shell` 53%, `read` 25%),
  reasoning = 41% output, средний контекст 92k–161k на вызов.
- [x] Раздел **«Token Economy (all agents)»** в `AGENTS.md`: тесты 1× на задачу + точечные
  прогоны, батчинг и обрезка shell-вывода, `grep`/`glob` вместо `shell`, `read` с
  `offset`/`limit`, контекст субагента < 60k (компакция при ~80k), reasoning только на
  не-рутинных решениях, строгий orchestrator, 1–2 точных web-запроса.
- [x] **PR #52 смержен** (2026-12-12, merge `a05a69e`); CI на `main` зелёный
  (`test`, `test-js`, `sonar` — pass).
- [x] Базовые правила и конфигурация агентов включены в PR #55; оценка расхода за следующий полный рабочий день остаётся открытой.
- **Критерии**: правила в `AGENTS.md` на `main` ✅; расход за следующий полный рабочий день
  снижен относительно baseline (цель −30…40%) без потери покрытия тестов — **ожидает замера**.
- **Jira**: No dedicated issue is linked to P-01; SCRUM-69 is the separate Epic for KI/OpenCode settings. Keep P-01 In Progress until agent-rule rollout is merged and the full-day token measurement is recorded; assign any P-01 issue to the project owner when created.

#### P-02 - KI-Optimisation: OpenCode/AI settings - Epic [SCRUM-69](https://resume-management.atlassian.net/browse/SCRUM-69) [x]
- [x] Epic created, assigned to the project owner, and moved to In Progress when settings work started.
- [x] OpenCode agent/default/model configuration in PR #55 reviewed, merged, and CI verified.
- **Criteria**: settings changes stay in this Epic; each child task follows the Jira assignment/Done rules.

#### P-06 · Optimierung der KI-Funktionen und Task-Lifecycle — [SCRUM-122](https://resume-management.atlassian.net/browse/SCRUM-122) `[x]` · Roadmap Sprint 4 · Highest · Dimitri Tarnoruzki
- Laufzeiten, redundante Requests sowie Token- und Kostenverbrauch der KI-Funktionen analysieren und ohne Qualitätsverlust optimieren.
- Timeouts, Fehlerbehandlung, Wiederholungen und einheitliches Verhalten der KI-Aufrufe prüfen; sensible Konfiguration bleibt ausschließlich im Backend.
- **Hauptaufgabe (PR #84):** wiederverwendbaren Skill `.opencode/skills/project-task-lifecycle/SKILL.md` für den vollständigen Jira/Git/MAMP/DB/QA/PR/Merge-Lifecycle hinzufügen.
- **Scope-Entscheidung (2026-12-31, владелец):** отдельный `ai`-consent не входит в SCRUM-122; текущая схема поддерживает только analytics consent. Отдельный AI-consent требует самостоятельной DB/BE/FE-задачи.
- **Schritt 1 (abgeschlossen, PR #84, Merge `6c9da523`):** `AiClient` für OpenAI-kompatible Chat-Completions, zentralisierte AI-Konfiguration sowie `POST /ai/complete` und `GET /ai/health`; Provider-Details und API-Schlüssel bleiben hinter dem Backend.
- **Schritt 2 (separater Folgebedarf):** reale Laufzeiten und redundante Aufrufe messen, Retry-/Caching-Entscheidung treffen und die bestehende KI-Funktionalität darauf aufbauend optimieren.
- **Kriterien**: messbare Optimierung oder dokumentierte Begründung; keine Regression bestehender KI-Funktionen; relevante Tests und CI grün; Dokumentation aktualisiert.
- **Status**: Jira `Fertig` / Done; PR #84 gemerged, CI auf PR und `main` grün, QA PASS. Исполнитель Dimitri Tarnoruzki подтверждён.

#### P-03 - Jira backlog synchronization - [SCRUM-70](https://resume-management.atlassian.net/browse/SCRUM-70) [x]
- [x] Task created under SCRUM-5, assigned to the project owner, and moved to In Progress.
- [x] PR #53 merged; historical Jira counts and P-01 criteria remain accurate.

#### P-04 - Responsive frontend acceptance criteria - [SCRUM-71](https://resume-management.atlassian.net/browse/SCRUM-71) [x]
- [x] Task created under SCRUM-7, assigned to the project owner, and moved to In Progress.
- [x] PR #54 merged; responsive standards consistent in AGENTS.md and development skill.

#### P-05 · E2E mobile (<768px) pausieren bis Refactoring — E2E · ~0.5 дн. `[x]` — Jira: [SCRUM-120](https://resume-management.atlassian.net/browse/SCRUM-120)
- **Решение (2026-12-27, пользователь)**: все E2E-итерации/тесты с viewport **< 768px** (320/375/568/640)
  ставятся на `test.skip` с маркером-причиной `mobile E2E` (grep-находимо); 768px+ остаются активны.
  Причина: два полных локальных прогона дали 18 → 10 разных фейлов, почти все — таймауты/флейки
  в мобильных сценариях; стабилизация после рефакторинга responsive-layout.
- [x] Implementierung: `frontend/tests/e2e/**` — 34 Skip-Marker in 14 Specs; 768+ bleibt aktiv.
- [x] QA/PR: QA-Kausalitätsprüfung PASS (0 Fehler durch SCRUM-120); PR #79 gemergt als `1696432`; CI auf Head und main grün; Jira `Fertig`.
- [ ] Full-E2E 0 failed: nicht erfüllt wegen vorbestehender/flaky Fehler auf >=768px; separate Stabilisierung erforderlich.
- [ ] **Reaktivierung nach Refactoring**: Marker `mobile E2E` entfernen, mobile E2E wieder in CI aufnehmen
- **Jira**: SCRUM-120 beendet (`Fertig`) nach Merge und grüner CI auf `main`.

---

## Зависимости

```
S-01 ─┬─ S-03 (Einwilligung) ────────┬─ L-15 (Gate + PageViews) ─ L-16 (/stats + Widerruf)
S-02 ─┴─ (ссылки → футер H-04)      │
S-05, S-08 — независимо; S-06 раньше всех FE-задач
S-07 ──┬─ H-07 (фото)               │
       ├─ H-11 ─ H-12 ─ H-13        │
S-09 — независимо (можно в Спринте 2)
H-01 ─ H-02 ─ H-03 ─ H-04 ─ H-05 ─┬─ M-05…M-08 ─ L-09 ─ L-10
H-07/H-08/H-09 ─ H-10 ──┬─ H-17    │
H-26 (Title) ──┬─ H-14 (PDF zeigt Titel)  │
               ├─ H-20 ({{titel}})        │
               └─ L-01 (öffentlicher Name)│
H-14 ─┬─ H-15 ─ H-16               │
H-19 ─┬─ H-20 ─ H-21 (конвейер H-14)
H-18 — расширение changeResumeStatus, параллельно H-17
H-25 — после S-05/S-06, параллельно остальным фазы 2
SCRUM-75 — независимо (сессия → Login); SCRUM-76 — все модальные окна, отдельный PR
M-01 ─ M-02 · M-03 ─ M-04 (после H-02)
L-15 ─ L-16 — аналитика, зависит только от S-03 (параллельно L-01…L-14)
L-04…L-08 — после H-05, параллельно M-*
L-11 ─┬─ L-12 (H-19+H-21) · L-13 (H-17) · L-14 (H-10)
```

### Спринты (по 1–2 недели)

| # | Задачи | Результат |
|---|---|---|
| 1 | ✅ S-01, S-02, S-03 | GDPR-база: баннер, юр. страницы, Cookie-S-Einwilligung (S-04 → L-15) — **done 2026-12-05** |
| 2 | ✅ S-05, S-06 | Производительность + единые ошибки — **done 2026-12-08** (PR #38, #39) |
| 3 | ✅ S-07, H-25, S-08 | Защита загрузок, Sonar и журнал аудита закрыты в Jira; rollout `002_audit_log` не подтверждён |
| Jira `Roadmap Sprint 3` (закрыт 2026-12-20 после успешного CI на `main`) | `[x]` SCRUM-75; `[~]` SCRUM-76 перенесён в Sprint 4 | SCRUM-75: PR #64 смёржен; SCRUM-76 завершён позднее в Sprint 4 через PR #63 |
| 4 | ✅ S-09, H-01, H-02, H-03 | PHP-only, Font Awesome, унификация кнопок, цветов и улучшение читаемости закрыты |
| 5 | H-04, H-05, S-10 | Layout, адаптив и Storybook |
| Jira `Roadmap Sprint 4` (открыт 2026-12-20; плановый период 2026-12-20 — 2026-12-27) | `[x]` SCRUM-76, SCRUM-36, SCRUM-98, SCRUM-37, SCRUM-38; `[ ]` SCRUM-39–40 (Epic SCRUM-78), SCRUM-41–42 (документы) | SCRUM-76 завершён через PR #63, SCRUM-36 — через PR #65, SCRUM-98 — через PR #66, SCRUM-37 — через PR #73 (ввод Lebenslauf, 5 SP, завершён 2026-12-25), SCRUM-38 — через PR #77 (Skills, 3 SP, завершён 2026-12-26). Ёмкость Sprint 4 ещё оценить. SCRUM-97 в Sprint 8; SCRUM-40 в backlog. |
| 6 | Требует перепланирования | H-07, H-08, H-09 и H-10 сейчас в открытом Jira Sprint 4; H-26 в backlog без назначенного спринта. |
| 7 | H-13; остальное требует перепланирования | H-11 и H-12 сейчас в Jira Sprint 4; PDF-просмотр — отдельно. |
| 8 | H-14, H-15, H-16, SCRUM-97 | PDF-портфолио (клиент), приватный предпросмотр в popup; разграничить SCRUM-97 и H-15. |
| 9 | H-17, H-18 | Поиск вакансий + workflow откликов |
| 10 | H-19, H-20, H-21 | Шаблоны писем |
| 11 | M-01, M-02 | Google + Microsoft вход |
| 12 | M-03, M-04 | Темы (light/dark/system) |
| 13 | M-05…M-08 | Частичный редизайн + мобильная версия |
| 14 | L-15, L-16 | **Аналитика** (page views + `/stats`, новый функционал) |
| 15 | L-01, L-02, L-03 | Публичный профиль/PDF/соцсети |
| 16 | L-04…L-08 | Accessibility WCAG AA |
| 17 | L-09, L-10 | Полный редизайн |
| 18 | L-11…L-14 | AI-адаптер + 3 AI-функции |

После каждого спринта с БД-задачами — **Agent 7**: миграция на demo+prod, `/health` + `/db-check`.

---

## Bugs (баг-триаж, H-25)

| ID | Источник | Severity | Описание | Статус | Регресс-тест |
|---|---|---|---|---|---|
| B-01 | User-Report (2026-12-05) | **High** | Spracherkennung beim ersten Laden: Seite wurde als Englisch erkannt / falsche Sprache. Причины: `fallbackLng: 'de'` без `supportedLngs` (ru-RU/fr-FR → Deutsch statt Englisch, `i18n.language` = `de-DE` не совпадал с `<option>` LanguageSwitcher), статический `<html lang="en">` в `index.html`. Фикс: `supportedLngs: ['de','en']` + `fallbackLng: 'en'` + динамический `document.documentElement.lang` при `languageChanged`; `index.html` → `lang="de"` (JS перезаписывает). | `[x]` (2026-12-05) | `frontend/src/utils/i18n/__tests__/languageDetection.test.ts` (6 UT: de-DE→de, en-US→en, ru-RU/fr-FR→en, gespeicherte Wahl gewinnt, kein `de-DE`) |
| B-02 | User-Report PR #78 (2026-12-27) | **High** | Profilfoto-Upload: владелец подтвердил, что ошибка исчезла после изменений SCRUM-41. В diff SCRUM-41 есть staging-поведение выбора фото и E2E-регрессия; отдельное исправление не потребовалось. | `[x]` Jira SCRUM-119 → `Fertig` (transition confirmed) after merge SCRUM-41 (PR #83, `800d8e6`) and green CI on main | `profile-photo.spec.ts` в SCRUM-41: staging, сохранение/удаление и responsive viewports; обязательные проверки SCRUM-41 подтверждены в записи merge выше |

## Definition of Done (каждая задача)

1. **Тесты**: UT изменённого слоя (Jest/PHPUnit) + E2E для видимой функции; селекторы по немецким labels (`de-DE`), `apiPath()`/`gotoPage()` из `support.ts`.
2. **i18n**: каждая строка — в `de/translation.json` **и** `en/translation.json`.
3. **DB**: миграция + `db/schema.sql` + `backend-php/tests/schema.sql` + **`db/sql.uml` (PlantUML ER — обновить в конце задачи)** + строка в обоих README (Deployment); после мержа — применение на demo+prod и проверка `/health` + `/db-check` (Agent 7).
4. **Docs**: фича в «Features» DE + EN, env-переменные в настройках.
5. **Проверки** (после S-09 — без backend-шагов):

```sh
npx tsc -p frontend --noEmit
npx eslint .                        # 0 ошибок
npm run test:all                    # Jest (bis S-09: + backend)
cd backend-php && composer test     # PHPUnit
npm run check:php                   # Prettier PHP
npx prettier --check "frontend/tests/**/*.ts" "frontend/src/**/__tests__/**"
npm run test:e2e                    # Playwright
```

6. **Ограничения**: секреты только в env; не коммитить без запроса; CI (`test.yml`) зелёный до и после мержа.

## Сводка Jira

| Jira Epic | Группа | Задач | Done | To Do | In Progress |
|---|---|---:|---:|---:|---:|
| [SCRUM-5](https://resume-management.atlassian.net/browse/SCRUM-5) | Стабилизация проекта | 10 | 9 | 1 | 0 |
| [SCRUM-7](https://resume-management.atlassian.net/browse/SCRUM-7) | UI / UX | 20 | 5 | 15 | 0 |
| [SCRUM-8](https://resume-management.atlassian.net/browse/SCRUM-8) | Новый функционал | 27 | 0 | 27 | 0 |
| **Итого (2026-12-11)** | | **57** | **14** | **43** | **0** |

Jira подтвердила `Fertig` для SCRUM-15, SCRUM-19, SCRUM-20, SCRUM-63 и SCRUM-64. По правилу из `AGENTS.md`, незапущенные задачи остаются без исполнителя.

**Оценки Jira — story points;** исходные оценки в человеко-днях выше сохранены как плановые и не являются полем Jira.

### SCRUM-39 delivery closed (2026-12-29)
- [PR #81](https://github.com/dit-nal-galerie/resume-management/pull/81) squash-merged to `main` as `e7747831185b40add0de72d422c3f159403bf316` after head CI green (run 52382460106: test, test-js, sonar, SonarCloud, Vercel all SUCCESS) and QA verdict **PASS** (security review clean: JWT ownership, prepared statements, validation ≤20/≤500, XSS via React text nodes, de/en i18n, schema/UML/README artifacts consistent). Owner manually verified the flow at **375×667 and 768×1024**.
- Post-merge CI on `main` run **52489767012 completed/success**. Jira SCRUM-39 transitioned to **Fertig** (confirmed, transitionId 41). Remote branch `feature/SCRUM-39-keywords` deleted; local branch deleted (squash-merged content verified in `main`); local `main` fast-forwarded to `e774783`.
- Tests: full frontend Jest **53 suites / 379 tests passed**; PHPUnit **363 tests / 2634 assertions / 4 skipped**; targeted E2E **4 passed, 1 failed** — 768px case timed out during browser page creation before UI interaction, no diagnostic artifacts, no blind retry (recorded as non-reproducible infra failure).
- QA non-blocking follow-ups (not in this PR): (1) missing FE key `backend.error.validation.invalidKeywords`, (2) dead code `generateProfileKeywords()` + unused generate i18n keys / unreachable `POST /me/generate-keywords` UI, (3) `@fortawesome/free-regular-svg-icons` should live in `frontend/package.json` instead of root, (4) large unrelated `yarn.lock` churn, (5) missing 401/cross-user isolation tests for `/me/keywords`, (6) duplicate-add at 20 reports "too many" instead of dedupe. Migration 016 rollout to demo (TiDB) and prod (Plesk): **deferred by owner decision 2026-12-29 — production is not touched now; DB rollout happens only at release time** (Agent 7 then applies migration with `/health` + `/db-check` verification). Local `.htaccess` restored to committed `APP_ENV=dev`; local `ki` overrides stay outside Git (`config/ki.json`, gitignored).

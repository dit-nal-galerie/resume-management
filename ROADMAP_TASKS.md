# План развития — Задачи

> Источник: `Project_Roadmap.md` (4 фазы). Рабочий документ: обновляй статусы по мере выполнения.
> Правила выполнения — skill `development`: тесты обязательны, i18n **de + en**,
> миграции всегда втроём (`db/migrations` + `db/schema.sql` + `backend-php/tests/schema.sql`),
> оба README, не коммитить без запроса.
> Backend: **nur PHP** (`backend-php`) — Node-`backend/` wird entfernt (S-09).

## Легенда

| Поле | Значение |
|---|---|
| ID | `S-*` = Stabilisierung (фаза 1), `H-*` = High (фаза 2), `M-*` = Medium (фаза 3), `L-*` = Low (фаза 4) |
| Слои | FE = frontend, BE = backend-php, DB = миграция, E2E = Playwright, UT = Jest/PHPUnit |
| Статус | `[ ]` открыта · `[~]` в работе · `[x]` готова (все критерии + тесты зелёные) |
| Оценка | грубые человеко-дни |

---

## Текущее состояние (анализ)

- **FE**: React 18 + TS + Vite + Tailwind, i18n de/en, react-query, headlessui + heroicons.
  Маршруты: `/login`, `/profile`, `/resumes`, `/resume/:resumeId`, `/changeaccess`, `/restore`, `/reset-password`,
  `/privacy`, `/impressum`. Consent-Banner + ConsentContext (S-01) + Rechtsseiten (S-02) sind da.
  Code-Splitting: lazy-Routen + Suspense (S-05), ErrorBoundary pro Route + `apiRequest`/`ApiError` (S-06).
  Footer, Layout, **Аналитика (нет — L-15/L-16)**, PDF, загрузка файлов, темы — **нет**.
- **BE (Slim 4, единственный BE)**: JWT-cookie auth (`AuthService::getUserIdFromToken`),
  users/resumes/companies/contacts/history/password-reset/states, consent (`/me/consent`, S-03),
  JSON-Fehler überall (`JsonErrorHandler` + `AppFactory`, S-06), Upload-Fundament (`FileStorageService`/`UploadQuotaService`, S-07).
  Upload-/Dokument-Routen, публичных маршрутов, AI, аналитики — **нет**.
  Node-`backend/` (22 маршрута, все покрыты PHP) — удалить в S-09.
- **DB**: 10 таблиц (`db/schema.sql`); в репо миграции `001_user_consent` + `010_performance_indexes`
  — **rollout на demo/prod ждёт Agent 7** (после: `/health` + `/db-check`).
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
| 011 | `user_oauth.sql` | M-01/M-02 |
| 012 | `users_public_social.sql` (public_slug, is_public, linkedin, xing) | L-01/L-03 |

Каждая миграция: файл + `db/schema.sql` + `backend-php/tests/schema.sql` + строка в обоих README (Deployment).
После мержа БД-задачи — **Agent 7** применяет миграцию на demo (TiDB) и prod (Plesk), проверяет `/health` + `/db-check`.

---

## Фаза 1 — Стабилизация (~18.5 дней)

### 1.1 GDPR и юридические требования

#### S-01 · Cookie Consent Banner — FE, E2E · ~2 дн. `[x]`
- [x] `frontend/src/components/common/ConsentBanner.tsx`: «Alle akzeptieren» / «Nur notwendige» / «Einstellungen» (модалка с переключателями, necessary всегда true).
- [x] Хук/Context `useConsent()`: localStorage `consent.v1` `{necessary, analytics, ts, version}`.
- [x] i18n de+en; UT (рендер, сохранение, повторный показ); E2E `consent.spec.ts` (баннер → клик → reload не появляется).
- **Критерии**: до клика ни одно событие аналитики не уходит (Gate — **L-15**).
- **Готово (2026-12-05)**: `shared/consent/{consent.ts,ConsentContext.tsx}`, монтирование в `App.tsx`, UT 13, E2E 4 (всего 11 зелёные); `support.ts`: `gotoPage` сеет consent, `gotoPageFresh` для consent-тестов.

#### S-02 · Privacy Policy + Impressum — FE · ~1.5 дн. `[x]`
- [x] Маршруты `/privacy`, `/impressum` — публичные (без auth-guard), `PageHeader`, тексты через i18n.
- [x] Ссылки из `AboutModal` (+ позже из футера H-04). E2E: открываются без логина.
- **Критерии**: обе страницы публичны, i18n полон.
- **Готово (2026-12-05)**: `components/legal/LegalPage.tsx` (проп `type`), `PageId.Legal`, в `PageHeader` пункт «Ausloggen» только залогиненным, AboutModal-ссылки с `Link`; i18n `legal/privacy/impressum` de+en с **плейсхолдерами** оператора (реальные данные заменяются в одном месте) + подсказка-баннер на странице; UT 3 (+1 в AboutModal), E2E `legal.spec.ts` 3.

#### S-03 · Сохранение и отзыв согласия — BE, DB, FE, UT, E2E · ~2.5 дн. `[x]`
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

#### S-04 · Блокировка аналитики до согласия — FE · ~1 дн. `[ ]` → **перенесён в L-15** (фаза 4)
> **Перенесено (2026-12-06)**: аналитики в приложении ещё нет, поэтому Gate живёт вместе с ней —
> см. **L-15** в начале фазы 4. Спринт 1 = только Cookie-S-Einwilligung (S-01…S-03).

### 1.2 Техническая стабилизация

> **B-01 `[x]` (2026-12-05)** — Spracherkennung beim ersten Laden (High): исправлено до спринта, см. таблицу **Bugs**. Регресс-тест: `frontend/src/utils/i18n/__tests__/languageDetection.test.ts`.

#### S-05 · Оптимизация производительности — FE, BE, DB · ~3 дн. `[x]`
- [x] `React.lazy` + `Suspense` для маршрутов (кроме Login), замер bundle через `rollup-plugin-visualizer`, убрать `console.log` из `queries.ts`, `staleTime` для справочников, DB-индексы `resumes(ref)`, `history(resumeid)`, `companies(ref)` (guarded), профилирование `GET /me`, `/resumes`.
- **Критерии**: время `/resumes` снижено (цифры в PR), все тесты зелёные.
- **Готово (2026-12-08, PR #38)**: lazy-Routen (Hauptbundle **105.1 → 60.6 kB, −42.3 %**, initiales JS −6.7 %, 9 Lazy-Chunks);
  ein QueryClient (doppelter Provider raus), `console.log` raus (`ctx` tot), Dictionary-Cache `useAnrede()`/`useStates()` (staleTime 10 Min.),
  `visualizer({open:false})`. **DB-Trio**: `010_performance_indexes.sql` (idempotent, PREPARE/information_schema) + `db/schema.sql` +
  `backend-php/tests/schema.sql` + beide READMEs; Index `authentification(loginname)` — EXPLAIN `type=ALL→ref, rows=200→1`,
  Mikro-Benchmark (100k Zeilen) **53.19 → 0.34 ms/Query (≈156×)**; `resumes/history/companies`-FK-Indizes vorhanden (geprüft).
  **Ehrlich dokumentiert**: `GET /resumes` wurde durch diesen Index NICHT gesenkt (A/B-Interleaved im Rauschen; Query nutzte schon `FK_UserRef`) —
  Wall-Clock-Besserung der Session kam aus Buffer-Pool-Warmup. Tests: Jest 111 (+64 Coverage), PHPUnit 72, E2E 18, Gate 94.5 %.

#### S-06 · Улучшение обработки ошибок — FE, BE, UT · ~2.5 дн. `[x]`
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

#### S-07 · Безопасность загрузки файлов (фундамент) — BE, UT · ~2 дн. `[x]`
- [x] `FileStorageService`: `finfo`-проверка MIME (≠ расширение → отказ), allowlist `jpeg/png/webp/pdf`, лимит 5 МБ, случайное имя (`bin2hex`), хранение только BLOB (ADR-1).
- [x] `UploadQuotaService`: квота 50 МБ/пользователь.
- [x] UT: обход MIME (.php как image/jpeg), превышение лимита, квота, валидный файл.
- **Критерии**: сервис готов для H-07/H-11, негативные кейсы покрыты.
- **Готово (2026-12-07, PR #37)**: `FileStorageService` (Größe zuerst → finfo-Echttyp → Allowlist → Endung↔MIME → Zufallsname),
  `UploadQuotaService` (injizierte `callable`-Quellen, Standard leer — H-07/H-11 registrieren `users.photo`/`documents.content`),
  `UploadException` (i18n-Key), 4 Keys `backend.error.validation.*` de+en, README DE/EN.
  PHPUnit **91/91** (+19, negative Fälle: .php-Payload, >5 MB, extension mismatch, Quota ± Grenzfall), Jest 47, E2E 18, Gate grün.
  Hinweis: lokal `extension=fileinfo` in MAMP-php.ini aktiviert (Env-Fix, nicht im Repo; CI-PHP hat fileinfo).

#### S-08 · Логирование событий пользователей — BE, DB, UT · ~2 дн. `[ ]`
- [ ] Миграция `002_audit_log` (`loginid NULL, action, ip_hash — только хеш (GDPR), user_agent, meta, created_at`).
- [ ] `AuditLogger::log()` в login/logout/password-change/consent/status-change; единый JSON в `error_log`.
- [ ] UT: запись при логине, PII не попадает в meta.

#### S-09 · Entfernung des Node-Legacy-BE (PHP-only) — BE, CI, docs · ~0.5–1 дн. `[ ]`
- [ ] Аудит паритета ✅ (22/22 маршрутов есть в `api.php`); grep на `VITE_API_TYPE=node` (дефолт уже `php`).
- [ ] Удалить `backend/`; из корневого `package.json`: workspaces, `start:backend`, `build:all`, `test:all`, `lint:backend`, `format:backend` (переопределить FE-only).
- [ ] CI `test.yml`: в `test-js` убрать backend-покрытие, в `sonar` — артефакт `backend/coverage/lcov.info`.
- [ ] FE: ветка `API_TYPE === 'node'` и `VITE_API_URL_NODE` в `queries.ts` — убрать; ESLint/jest-конфиги, оба README, `.github/copilot-instructions.md`.
- [ ] **Обновить skill `development`**: правило «Never delete backend/» → «backend/ удалён; PHP — единственный BE».
- [ ] **Обновить skill `deploy`**: правило 5 («backend/ не удалять») убрать/переписать.
- **Критерии**: `npx tsc -p backend`, backend-Jest и parity-сверки уходят из DoD; CI зелёный без backend-джобы.

---

## Фаза 2 — Высокий приоритет (~53 дня)

### 2.1 Стабилизация

#### H-25 · SonarQube-Analyse & Bugfixing — BE, FE, UT · ~3 дн. `[~]`
- **Контекст**: CI уже сканирует SonarQube Cloud (`sonar` job, `SONAR_TOKEN`, main + PR→main).
- [x] **Baseline**: выгрузить открытые Issues по severity, зафиксировать инвентарь в этом документе (Key, Severity, файл, статус) — **erledigt 2026-12-09**, s. Tabelle unten (23 offen: 3 Blocker, 3 Critical, 8 Major, 9 Minor).
- [ ] **Fix-Reihenfolge**: Blocker → Critical → Major. Правило: **каждый исправленный баг получает регрессионный тест**.
- [ ] **Quality Gate (New Code)**: 0 новых Blocker/Critical, Coverage на новом коде ≥ 80%, 0 critical Code Smells; красный Gate = не мержить.
- [ ] **Баг-триаж**: раздел «Bugs» в этом файле (источник: Sonar / отчёт пользователя / падение E2E) → задача + регрессионный тест.
- [ ] Просмотр типовых проблем: дубли в `queries.ts`, мёртвый код, контроллеры без тестов, сырые `error_log`.
- [ ] После каждого фикса — полный checklist (см. DoD).
- **Критерии**: Gate (New Code) зелёный; 0 открытых Blocker/Critical; каждый фикс с тестом; баг-трекер ведётся.

#### H-25 Baseline — Sonar-Inventar (Stand 2026-12-09, 23 offene Issues)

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

#### H-01 · Font Awesome für Hauptbuttons — FE · ~1 дн. `[ ]` — `@fortawesome/fontawesome-free` (solid + brands), иконки на Speichern/Neu/Löschen/Herunterladen/Drucken, только нужные файлы (бандл +<100 КБ).

#### H-02 · Унификация кнопок и цветов — FE, UT · ~2 дн. `[ ]` — токены `primary/danger/success/warning` в `tailwind.config.js`, `ui/Button.tsx` (primary|secondary|danger|ghost, loading, icon), замена разнобоя `bg-gray-*`/`bg-blue-*`.

#### H-03 · Улучшение читаемости — FE · ~2 дн. `[ ]` — контейнеры `max-w-*`, единые отступы, карточки-секции, контраст ≥4.5:1, шрифт ≥14px, ошибки под полями (`FormField`).

#### H-04 · Sticky Header / Footer / скролл body — FE, E2E · ~2 дн. `[ ]`
- [ ] `AppLayout`: header (на базе `PageHeader`) sticky top, `<footer sticky bottom>` — © + `/privacy` + `/impressum` (закрывает S-02), main — обычный поток.
- [ ] Запрет горизонтального скролла, убрать вложенные `overflow-y-auto`.
- [ ] E2E: footer на всех страницах, sticky через `page.evaluate`.

#### H-05 · Адаптация Desktop/Tablet/Mobile — FE, E2E · ~3 дн. `[ ]` — брейкпоинты 1024/768, бургер-меню на mobile, таблицы → карточки <768, тач-таргеты ≥44px, E2E на 375×667 без горизонтального скролла.

### 2.3 Профиль пользователя

#### H-07 · Фото профиля — DB, BE, FE, UT, E2E · ~3 дн. `[ ]`
- [ ] Миграция `003`: `users.photo MEDIUMBLOB, photo_mime, photo_size`.
- [ ] `POST /me/photo` (multipart, `FileStorageService`), `GET /me/photo` (`Cache-Control: private`), `DELETE /me/photo`.
- [ ] FE: превью 96px, accept jpeg/png/webp, прогресс; UT: неверный MIME → 400, квота, только владелец; E2E: загрузить → reload → на месте.

#### H-08 · Биография — DB, BE, FE, UT · ~1.5 дн. `[ ]` — `users.bio TEXT` (миграция 003), ≤4000 символов, Textarea со счётчиком, UT + E2E.

#### H-09 · Skills — DB, BE, FE, UT, E2E · ~2.5 дн. `[ ]`
- [ ] Миграция `005_user_skills` (`loginid, name, level, sort_order`).
- [ ] CRUD `/me/skills`, тег-редактор (chips), UT: дубликаты case-insensitive, права; E2E: добавить 2 → reload.

#### H-10 · Автогенерация ключевых слов — BE, FE, UT · ~2 дн. `[ ]`
- [ ] `ProfileKeywordService` (ADR-9): частотный словарь из bio+skills+позиций, стоп-слова de/en, ≤20, дедуп; `POST /me/generate-keywords` → `users.keywords VARCHAR(500)`; кнопка + редактируемый список.

#### H-26 · Titel im Profil (Dr., Prof. …) — DB, BE, FE, UT, E2E · ~2 дн. `[ ]`
- [ ] Миграция `004_titles`: lookup `titles(id, value, position ENUM('prefix','suffix'))` + `users.title INT NOT NULL DEFAULT 0` FK — **аналогично `anrede`**.
- [ ] Seed: prefix — `Prof. Dr.`, `Prof.`, `Dr.`, `Dipl.-Ing.`, `Dipl.-Kfm.`, `Dipl.-Jur.`, `Mag.`; suffix — `LL.M.`, `MBA`, `M.Sc.`, `M.A.`; `0 = ''` (kein Titel). Расширяемо INSERT'ом без деплоя.
- [ ] BE: `GET /titles` (аналог `/getAnrede`), поле `title` в `GET /me` и `createOrUpdateUser`; валидация — только существующий id (иначе 400).
- [ ] FE: `Select` в `ProfileForm` **рядом с Anrede**, `User.title?: number` в `interfaces/User.ts`, i18n „Akademischer Titel“ / „Academic title“.
- [ ] Хелпер `formatNameWithTitle(name, title)`: prefix → `Prof. Dr. Max Müller`; suffix → `Max Müller, M.Sc.` Применение: приветствие `PageHeader`, PDF (H-14), `{{titel}}` в письмах (H-20), публичный профиль (L-01).
- [ ] UT: сохранение/загрузка, prefix/suffix, чужой id → 400; E2E: выбрать → speichern → reload → виден в шапке.
- **Критерии**: Titel корректно до/после имени в приветствии, PDF и контексте письма; Select работает как Anrede.

### 2.4 Документы

#### H-11 · Дипломы и отзывы — DB, BE, FE, UT, E2E · ~3.5 дн. `[ ]`
- [ ] Миграция `006_documents` (`type ENUM('diploma','review','other'), title, original_name, mime, size, content MEDIUMBLOB`).
- [ ] `GET/POST/DELETE /me/documents`, `GET /me/documents/{id}` (файл); FE: маршрут `/documents` + пункт меню, скачать, удалить (confirm), превью картинок.
- [ ] UT: чужие → 404, MIME-обход → 400, квота; E2E: загрузить PDF → скачать (download event).

#### H-12 · Множественная загрузка — FE, BE, UT · ~1.5 дн. `[ ]` — `POST /me/documents/batch` с частичным успехом `{uploaded, failed[{name, reason}]}`, `<multiple>` + dropzone + прогресс, квота после каждого файла.

#### H-13 · Многостраничный PDF — FE, UT · ~2 дн. `[ ]` — `react-pdf`, `PdfPreview` (страница N из M, zoom, lazy), UT с моком pdfjs.

### 2.5 PDF-портфолио (клиентское, ADR-2)

#### H-14 · Генерация PDF профиля — FE, UT · ~3.5 дн. `[ ]` — `jspdf` + `html2canvas`, `shared/pdf/generateProfilePdf.ts` (профиль, skills, bio, keywords, сводка resumes → A4 multi-page), `profilePdf.css` print-safe.

#### H-15 · Предпросмотр — FE · ~1.5 дн. `[ ]` — модалка/страница «Vorschau»: тот же HTML с A4-рамкой (WYSIWYG) + «PDF erstellen»; E2E: заголовок профиля виден.

#### H-16 · Скачивание и печать — FE, E2E · ~1 дн. `[ ]` — `doc.save('profil-…​.pdf')` с именем пользователя; печать через открытие PDF → `print()`; E2E: download event.

### 2.6 Поиск вакансий

#### H-17 · Deep-links: LinkedIn, XING, StepStone, Indeed, Jobbörse — FE, UT · ~2 дн. `[ ]`
- [ ] `shared/jobs/jobLinks.ts` (ADR-5): `buildJobSearchLinks(keywords, location)` → 5 провайдеров с закодированным query.
- [ ] Страница `/jobs`: keywords предзаполнены из H-10, карточки с FA-brands-иконками, `rel="noopener noreferrer"`, событие `job_link_clicked` под consent-gate.
- [ ] UT: кодирование query, все 5 провайдеров, дефолты при пустых полях.

#### H-18 · Workflow откликов — DB, BE, FE, E2E · ~3 дн. `[ ]`
- [ ] Миграция `009_states_extension`: новые статусы (application_withdrawn, rejection, interview_scheduled) — INSERT c i18n-ключами.
- [ ] **Расширить существующий `POST /changeResumeStatus`** (не новый маршрут!): ResumeList — фильтр по статусам, бейджи по токенам, сортировка по дате последнего history; ResumeEdit — видимый таймлайн «Bewerbungsverlauf», кликабельный `link`.
- [ ] E2E: смена статуса → история пополнилась → фильтр находит.

### 2.7 Шаблоны мотивационных писем

#### H-19 · Несколько шаблонов — DB, BE, FE, UT · ~3 дн. `[ ]` — миграция `007_letter_templates`, CRUD `/me/letter-templates` (≤20), `/templates` с редактором и подсказкой плейсхолдеров (`{{firma}} {{kontakt}} {{position}} {{datum}} {{titel}}`), дублирование, удаление.

#### H-20 · Автоподстановка компании/вакансии — FE, UT · ~1.5 дн. `[ ]` — `renderTemplate(body, context)`: неизвестный ключ → оставить + предупреждение; выбор resume-контекста, живой предпросмотр.

#### H-21 · Экспорт письма в PDF — FE, E2E · ~1.5 дн. `[ ]` — общий `generateTextPdf.ts` поверх конвейера H-14, «Als PDF»/«Drucken».

### 2.8 Аналитика

> **Перенесено (2026-12-06) в фазу 4**: аналитики в продукте пока нет, поэтому новые задачи
> **L-15** (page views + gate) и **L-16** (дашборд `/stats` + Widerruf) стоят в начале фазы 4
> как новый функционал. Бывшие H-22/H-23/H-24 см. там же.

---

## Фаза 3 — Средний приоритет (~16 дней)

#### M-01 · Google Login — BE, DB, FE, UT · ~4 дн. `[ ]`
- [ ] Миграция `010_user_oauth` (`provider ENUM('google','microsoft'), subject UNIQUE(loginid+provider)`).
- [ ] `GET /auth/google` (state + PKCE) → `GET /auth/google/callback`: code→token, JWKS-верификация (`TokenVerifier` → мок в UT), upsert, наш JWT-cookie.
- [ ] Env `GOOGLE_CLIENT_ID/SECRET`, `OAUTH_REDIRECT_BASE`; FE-кнопка „Mit Google anmelden“ (FA brands).
- **Критерий**: дубль по email не создаётся — существующий аккаунт получает привязку.

#### M-02 · Microsoft Login — BE, FE, UT · ~2 дн. `[ ]` — реисовать `OAuthService`, `MS_CLIENT_ID/SECRET`, tenant `common`; разница между провайдерами — только конфиг.

#### M-03 · Светлая/тёмная тема — FE, UT · ~2 дн. `[ ]` — `darkMode: 'class'`, `ThemeContext` + localStorage, класс `dark` на `<html>`, прогон 6 маршрутов на `dark:`-варианты.

#### M-04 · Авто-выбор по системной теме — FE, E2E · ~1.5 дн. `[ ]` — режим `system` + `matchMedia` listener, переключатель Light/Dark/System в меню `PageHeader`; E2E с `emulateMedia`.

#### M-05 · Редизайн «Профиль» — FE · ~2 дн. `[ ]` — карточки: Avatar+контакты / Bio+skills / Безопасность / Einwilligung, Button из H-02, адаптив H-05.
#### M-06 · Редизайн «Документы» — FE · ~1.5 дн. `[ ]` — grid-карточки с тип-иконкой, dropzone как основной элемент, bulk-select.
#### M-07 · Редизайн «PDF-шаблоны» — FE · ~1.5 дн. `[ ]` — thumbnail A4 в списке, выбор шаблона до генерации.
#### M-08 · Мобильная версия (углублённая) — FE, E2E · ~2 дн. `[ ]` — 320/375/414 px все страницы, `hasHorizontalScroll` на каждой.

---

## Фаза 4 — Низкий приоритет (~38 дней)

### 4.0 Аналитика (новый функционал; перенесено сюда 2026-12-06)

> В продукте аналитики **пока нет** — реализовано только Cookie-S-Einwilligung (S-01…S-03).
> Задачи идут первыми в фазе 4, потому что остальной Low-Priority-Backlog их не блокирует.

#### L-15 · Аналитика вызовов страниц (page views) — DB, FE, BE, UT · ~3 дн. `[ ]`
- [ ] **Gate (бывш. S-04)**: `shared/analytics/` — `track(event, payload)` = no-op без `consent.analytics === true`;
  хук `usePageView()`; flush-очередь по 10 событий / 5 с; при `withdraw()` — очистка очереди.
- [ ] Миграция `008_analytics_events` (`loginid NULL, session_hash, event, path, meta, created_at`, индексы `(event, created_at)`, `(loginid)`) — **№008 сохранить**.
- [ ] `POST /analytics/events` (пишет **Agent 5**): батч ≤20, **серверная** проверка `user_consent.analytics=true` (вторая линия обороны); без consent → 403.
- [ ] FE: `track('page_view')` на смену маршрута (`usePageView`); события `feature_used` для PDF, экспорт письма, загрузка документа, смена статуса, клик по вакансии, генерация keywords (бывш. H-23).
- [ ] i18n de+en, UT: no-op до согласия / отправка после / очистка при отзыве, consent-gate, батч-валидация, flush.
- **Критерии**: без согласия ни одно событие не уходит (клиент и сервер); согласие = S-01…S-03.

#### L-16 · Дашборд `/stats` + Widerruf der Einwilligung — Analytics, FE, UT, E2E · ~3 дн. `[ ]`
- [ ] `GET /analytics/summary` (30/90 дней), `/stats` с CSS-барами (ADR-3), только свои данные, пустое состояние.
- [ ] **Змонтировать `frontend/src/components/analytics/ConsentSection.tsx`** (лежит там с S-03, в `/profile` не входит): статус согласия + «Widerrufen» → `withdraw()` (local + `POST /me/consent/withdraw`), баннер появляется снова.
- [ ] E2E: под согласие — `/stats` показывает данные; Widerruf → баннер + Events stoppen.
- **Критерии**: пользователь видит статистику и может отозвать согласие в одном месте.

#### L-01 · Публичный профиль — DB, BE, FE, UT, E2E · ~4 дн. `[ ]`
- [ ] Миграция `011`: `public_slug UNIQUE NULL`, `is_public`, `linkedin_url`, `xing_url`.
- [ ] `POST /me/publish` (генерация/ротация slug), `GET /public/profile/{slug}` — без auth, только одобренные поля (email по умолчанию не попадает в JSON).
- [ ] Тумблер в Profile + ссылка `/p/{slug}`; FE-страница `/p/:slug` read-only; UT: 404 для несуществующего/выключенного.

#### L-02 · Публичный PDF — FE, UT · ~2 дн. `[ ]` — шаблон H-14 read-only, клиентская генерация; публичный контекст без приватных полей.
#### L-03 · Экспорт LinkedIn / XING — FE · ~1 дн. `[ ]` — валидация URL в профиле, FA-brands-кнопки в публичном профиле и PDF (если заполнены).

#### L-04 · Клавиатура — FE, E2E · ~2 дн. `[ ]`: skip-link, `focus-visible`, tab-порядок, Esc; E2E: полный проход без мыши.
#### L-05 · Screen Reader — FE, UT · ~2 дн. `[ ]`: `aria-label`, роли, `aria-live`, `<main>/<nav>/<footer>`; axe: 0 critical.
#### L-06 · Alt-тексты — FE · ~0.5 дн. `[ ]`: grep `img` без alt = 0.
#### L-07 · Контрастность — FE · ~1 дн. `[ ]`: аудит палитры H-02 (≥4.5 текст / ≥3 UI) в обеих темах.
#### L-08 · Масштабирование — FE · ~1 дн. `[ ]`: rem-база, 200% zoom без потери контента.

#### L-09 · Новый UI Kit — FE · ~5 дн. `[ ]` — токены v2 + библиотека компонентов; миграция страниц по очереди; удаление мёртвого из `custom.css`, heroicons → FA (закрытие ADR-4).
#### L-10 · Полное обновление UX — FE · ~4 дн. `[ ]` — навигация, онбординг (первый resume ≤3 кликов), пустые состояния, undo; E2E-спека онбординга.

#### L-11 · Локальный AI Agent — BE, FE, UT · ~4 дн. `[ ]`
- [ ] `App\Services\Ai\AiClient` (ADR-6): `ollama|openai|deepseek|openrouter`, таймауты, ретрай 1×, circuit-breaker (3 ошибки → 5 мин), rate-limit 10 req/min.
- [ ] `POST /ai/complete` (auth + consent-тип `ai` в модалке S-01), `GET /ai/health`; FE-настройки показывают только provider.
- [ ] UT: мок-HTTP для 4 провайдеров, таймаут, rate-limit. Ключ не попадает в FE/логи/ответы; Ollama без ключа работает.

#### L-12 · Motivationsschreiben (AI) — BE, FE, E2E · ~3 дн. `[ ]` — `POST /ai/motivation-letter` (данные на BE), „Mit KI generieren“ → вставка → правка → PDF (H-21); фолбэк = шаблон H-20.
#### L-13 · Анализ вакансии — BE, FE, UT · ~2.5 дн. `[ ]` — `POST /ai/job-analysis` → строгая JSON-схема, иначе 502; секция „Stellenanalyse“ на `/jobs`.
#### L-14 · Рекомендации по профилю — BE, FE, UT · ~2.5 дн. `[ ]` — `POST /ai/profile-tips`; фолбэк на детерминированный `ProfileKeywordService` (H-10).

---

## Процессы и инфраструктура (Backlog)

> Процессные задачи без продукта — не входят в фазы 1–4 и спринты, но обязательны для DoD.

#### P-01 · Token Economy — правила экономии токенов в AGENTS.md · Docs · ~0.5 дн. `[~]`
- [x] Замер baseline (2026-12-11, полный день): 1321 вызов, input 931k / output 509k,
  выводы инструментов ≈ 4,8 МБ ≈ 1,2M токенов (`shell` 53%, `read` 25%),
  reasoning = 41% output, средний контекст 92k–161k на вызов.
- [x] Раздел **«Token Economy (all agents)»** в `AGENTS.md`: тесты 1× на задачу + точечные
  прогоны, батчинг и обрезка shell-вывода, `grep`/`glob` вместо `shell`, `read` с
  `offset`/`limit`, контекст субагента < 60k (компакция при ~80k), reasoning только на
  не-рутинных решениях, строгий orchestrator, 1–2 точных web-запроса.
- [ ] PR смержен; базовые правила дотащены до всех агентов (`.opencode/agents/*` при их
  коммите — отдельная задача, не в этом PR).
- **Критерии**: правила в `AGENTS.md` на `main`; расход за следующий полный рабочий день
  снижен относительно baseline (цель −30…40%) без потери покрытия тестов.
- **Jira**: тикет не создан (нет доступа к Jira из этой среды) — нужно завести вручную
  и привязать к ветке/PR по ключу `SCRUM-*`.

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
| 3 | ✅ S-07, S-08, H-25 | Upload-Sicherheit **done 2026-12-07 (PR #37)** + Audit-Log + SonarQube-Baseline & Bugfixing |
| 4 | S-09 + H-01, H-02, H-03 | PHP-only + иконки, токены, читаемость |
| 5 | H-04, H-05 | Layout (sticky header/footer) + адаптив |
| 6 | H-07, H-08, H-09, H-10, H-26 | Профиль: Titel, Foto, Bio, Skills, Keywords |
| 7 | H-11, H-12, H-13 | Документы: загрузка, батч, PDF-просмотр |
| 8 | H-14, H-15, H-16 | PDF-портфолио (клиент) |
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

## Сводка

| Фаза | Задач | Оценка (дни) |
|---|---|---|
| 1 — Стабилизация | 8 (S-01…S-09, без S-04 → L-15) | ~17.5 |
| 2 — Высокий приоритет | 22 (H-01…H-26, без H-06, H-22…H-24 → L-15/L-16) | ~47.5 |
| 3 — Средний приоритет | 8 (M-01…M-08) | ~16 |
| 4 — Низкий приоритет | 16 (L-01…L-16, аналитика L-15/L-16 в начале) | ~39.5 |
| **Итого** | **54 задачи** | **~120.5 чел.-день** |

**Оценка в токенах (PHP-only)**: итоговый дифф ~0.5–0.7M, расход агента ~9.5–15M
(фазы 1–3 ≈ 8–12M ≈ 42 задачи). Оценки грубые (±50%) — пересматривать после каждого спринта.

---
name: Development (PHP / React)
description: Feature-development workflow for the resume-management monorepo - new features always get unit + E2E tests, DB changes get an update script in db/migrations/ plus an updated install script db/schema.sql, documentation stays bilingual (README.md = Deutsch, README.en.md = English). Use for new features, API/UI changes, schema changes and doc updates.
---

# Development: resume-management (PHP / React)

## Monorepo at a glance

| Area           | Stack                                        | Tests                                                         |
| -------------- | -------------------------------------------- | ------------------------------------------------------------- |
| `frontend/`    | React + TS + Vite + Tailwind, i18n `de`/`en` | Jest (`npm test --workspace=frontend`), Playwright E2E        |
| `backend-php/` | Slim 4 PHP 8.3 (deployed to Render/Plesk)    | PHPUnit (`cd backend-php && composer test`)                   |
| `db/`          | MySQL schema                                 | `schema.sql` = install script, `migrations/` = update scripts |

Shared TS interfaces live in root `interfaces/`. API calls are centralized in
`frontend/src/shared/api/queries.ts` (base URL from `VITE_API_URL_PHP`, see
`frontend/src/shared/api/env.ts`). Route names must stay aligned across
`frontend/src/shared/api/queries.ts` and `backend-php/src/Routes/api.php`.
The Node `backend/` was removed in S-09 - `backend-php` is the only backend.

## Local MAMP and database preflight

Follow `AGENTS.md`'s local development and database safety rules. Use the
installed MAMP for local PHP, Apache and MySQL, and `config/dev.json` as the
tracked, non-secret development configuration. Read its host, port and database
name rather than guessing; verify MAMP is running and its configured port agrees.
`APP_ENV=dev` selects this file, but `DB_*` environment variables take precedence:
check the effective settings and target without exposing credentials.

The existing local database is a protected recovery source, not a development or
test target. An explicitly identified separate working database is required;
destructive MySQL tests require another isolated test database. Existing SQLite
in-memory tests are unaffected. Before creating databases, importing SQL, resetting
tests or applying migrations, confirm authorization and the exact target, including
hard-coded database names and `USE` statements in SQL. After successful tests,
apply versioned migrations to an approved target only after a verified backup and
target confirmation. Report missing setup as a blocker; do not silently switch
stacks or touch the recovery database.

## Workflow for a new feature

1. **Read context first**: `frontend/src/App.tsx`, `frontend/src/shared/api/queries.ts`,
   `backend-php/src/Routes/api.php`, `.github/copilot-instructions.md`.
2. **Backend**: route in `api.php` -> Controller -> Service. `backend-php` is the
   only backend (the Node `backend/` was removed in S-09).
3. **Frontend**: add the fetch function to `queries.ts`, wire it via hooks, reuse
   `FormField`, `PageHeader`, `CompanySection`, `ContactSection`.
4. **i18n**: every new UI string gets keys in **both**
   `frontend/src/utils/i18n/locales/de/translation.json` and `en/translation.json`.
   Playwright runs with `locale: 'de-DE'` - E2E assertions must match German labels.
5. **Tests are mandatory** (see below): unit tests for the changed layer + E2E spec
   for any user-visible flow.
6. **DB change?** Follow the "Database changes" section.
7. **Docs**: update `README.md` (Deutsch) **and** `README.en.md` (English).
8. Run the verification checklist at the end.

## Tests (mandatory for every feature)

| Type                 | Location                                         | Command (from repo root)                       |
| -------------------- | ------------------------------------------------ | ---------------------------------------------- |
| Frontend unit        | `frontend/src/**/__tests__/*.test.tsx`           | `npm test --workspace=frontend`                |
| PHP unit/integration | `backend-php/tests/{Unit,Services,Integration}/` | `cd backend-php && composer test`              |
| E2E                  | `frontend/tests/e2e/*.spec.ts`                   | `npm run test:e2e` (auto-starts Vite on :3000) |

Conventions learned the hard way:

- **E2E helpers**: import `apiPath()` and `gotoPage()` from `frontend/tests/e2e/support.ts`.
  - `apiPath('/login')` mocks **only the API origin** - never mock document navigation,
    otherwise the route returns JSON instead of HTML.
  - `gotoPage()` hides the React Query devtools overlay that otherwise blocks clicks.
- **E2E selectors**: labels come from `translation.json` (German). Use anchored regexes
  (`/^Name$/i`) - unanchored `/Name/i` matches `Loginname`, `Vorname`, ... and triggers
  strict-mode violations. Scope repeated sections (e.g. two "Firma" sections) with
  `page.locator('section').filter({ has: ... })`.
- **E2E success signals**: the app often confirms via `alert()` (auto-dismissed by
  Playwright) or a 3s redirect, not a visible toast - assert `toHaveURL()` then.
- **Frontend unit**: `src/setupTests.ts` provides `TextEncoder`/`ResizeObserver` jsdom
  shims; mock `shared/api/queries` and `useNavigate` in component tests.
- **PHP unit**: SQLite in-memory + real Slim PSR-7 requests via the `TestHelpers` trait
  (`makeRequest`/`makeAuthRequest`/`makeToken`/`makeResponse`/`jsonBody`).
  SQLite returns column names as declared (`stateId`) while MySQL returns them as
  written in the SELECT (`stateid`) - access both casings in assertions/logic.

## Database changes

The install script for fresh environments and CI is **`db/schema.sql`**
(CI: `.github/workflows/test.yml` loads it into the MySQL service).

For every schema change:

1. **Create an update script** `db/migrations/NNN_snake_case_name.sql`
   - `NNN` = next free 3-digit number (`001`, `002`, ...), one logical change per file.
   - Header comment in German: date, purpose, affected tables.
   - MySQL dialect (production = MySQL 8, `utf8mb4`), idempotent where possible
     (`CREATE TABLE IF NOT EXISTS`, guarded `ALTER`).
   - Applied manually per environment:
     `mysql -h <host> -P <port> -u <user> -p <db> < db/migrations/NNN_name.sql`
2. **Update the install script** `db/schema.sql` so a fresh install (and CI) already
   contains the change - never let install and migrations drift apart.
3. **Update the test schema** `backend-php/tests/schema.sql` when PHPUnit needs the
   new column/table (tests run SQLite in-memory from that schema).
4. Keep `frontend` queries and `backend-php` in sync with the new schema; add/adjust unit tests.
5. Re-run `composer test` (CI path) and the frontend Jest suite.
6. Document the migration in **both READMEs** (deployment section): file name + apply command.
7. **Update the ER diagram `db/sql.uml` (PlantUML) at the end of the task** —
   add/change classes, columns and relations so the diagram matches the new schema
   (mandatory for every DB change, even if only columns/FKs were added).

`db/seeds/` is reserved for optional seed data; `db/sql.uml` = the ER diagram (step 7).

## Documentation (Deutsch + English)

- `README.md` = **Deutsch** (primary), `README.en.md` = **English**.
- Both files keep the same section structure; put a language switch line directly
  under the H1: `[English](README.en.md) | Deutsch` / `[Deutsch](README.md) | English`.
- Every feature/DB/doc change updates **both** files in the same commit:
  - feature description under "Features",
  - new environment/setup steps under "Hinweise für Entwicklung" / "Development notes",
  - migration file + apply command under "Deployment".
- Code comments and commit messages stay in the language already used in the touched
  file; UI strings always in both i18n locales.

## Verification checklist (run before finishing)

```sh
npx tsc -p frontend --noEmit
npx eslint .                      # 0 errors (warnings tolerated)
npm run test:all                  # frontend Jest
cd backend-php && composer test   # PHPUnit
npm run check:php                 # Prettier check for PHP (canonical formatter)
npx prettier --check "frontend/tests/**/*.ts" "frontend/src/**/__tests__/**"
npm run test:e2e                  # Playwright (starts Vite itself)
```

Hard rules:

- **SRP (Single Responsibility Principle)** - one reason to change per module/class/component: thin controllers, one concern per service, presentation separated from data logic. Split units that outgrow a single responsibility in the same PR.
- **Responsive for every FE change** - new/changed pages and components must be mobile-first at 320/375/768/1024+ px with Tailwind breakpoints; avoid fixed-width and `whitespace-nowrap` layouts and prevent horizontal page overflow. Touch targets must be at least 44x44 px, text at least 14 px, and tables must become cards below 768 px. Verify at 375x667 and 768x1024 that `document.scrollingElement.scrollWidth <= innerWidth`; justify intentional scroll containers in the PR.
- No secrets in git (`.env`, DB/Mail creds, `JWT_SECRET` -> dashboards / `.gitignore`).
- Prettier is the canonical formatter for PHP (`lint:php` = `prettier --check`).
- Formatting runs as a project command, never by hand: `npm run format:frontend` / `npm run format:php` (or `npm run format`), limited to files changed in the task; `check` failures are fixed by re-running the matching `format:*` command.
- The Node `backend/` was removed in S-09 - `backend-php` is the only backend; never reintroduce a second Node API.
- Do not commit unless the user asks; leave the working tree reviewable.

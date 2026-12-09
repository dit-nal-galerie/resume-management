# Copilot Instructions

- This is a monorepo with three main app areas:
  - `frontend/`: React + TypeScript + Vite + Tailwind UI.
  - `backend-php/`: Slim PHP 8.3 backend with PHPUnit tests (the only backend —
    the Node `backend/` was removed in S-09).
  - `db/`: MySQL schema (`schema.sql`) and migrations.

- Use the root `package.json` scripts for development and cross-package workflows:
  - `npm install` / `npm run install:all`
  - `npm run start:frontend`
  - `npm run build:all`
  - `npm run test:all`
  - `npm run check:php`

- The frontend API layer is centralized in `frontend/src/shared/api/queries.ts`.
  - The base URL comes from `VITE_API_URL_PHP` (see `frontend/src/shared/api/env.ts`).
  - Keep route names aligned with `backend-php/src/Routes/api.php`.

- The backend is a separate application in `backend-php/`.
  - It has its own `composer.json` and `tests/` folder.
  - CI runs PHPUnit via `.github/workflows/test.yml` (MySQL service + `db/schema.sql`).
  - Deploys: Render (blueprint `render.yaml`, branch `main`, auto-deploy on push)
    for the demo backend; frontend deploys via Vercel's native Git integration.

- Shared domain types live at the repo root in `interfaces/`.
  - Frontend imports these shared interfaces directly (for example `Resume`, `Contact`, `Company`).

- Frontend conventions:
  - Prefer `useTranslation()` from `react-i18next` for all UI text.
  - Use `react-hook-form` + `yup` for form validation patterns.
  - Reuse UI wrappers such as `FormField`, `CompanySection`, `ContactSection`, and `PageHeader`.

- Tests and debugging:
  - Frontend unit tests: `npm test` in `frontend/`.
  - PHP tests: `composer test` in `backend-php/`.
  - End-to-end tests live under `frontend/tests/e2e/` and use Playwright.

- When updating UI or API features:
  - Keep frontend fetch clients and PHP route names consistent.
  - Update i18n keys in `frontend/src/utils/i18n/locales/{de,en}/translation.json`.
  - Avoid introducing duplicate route variants if the same endpoint already exists in `backend-php/src/Routes/api.php`.

- Recommended files to inspect for context before editing:
  - `frontend/src/App.tsx`
  - `frontend/src/shared/api/queries.ts`
  - `backend-php/src/Routes/api.php`
  - `frontend/src/vite-env.d.ts`
  - `.github/workflows/test.yml`

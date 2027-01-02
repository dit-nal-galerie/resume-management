# resume-management

[Deutsch](README.md) | English

[![CI](https://github.com/dit-nal-galerie/resume-management/actions/workflows/test.yml/badge.svg)](https://github.com/dit-nal-galerie/resume-management/actions/workflows/test.yml)
[![Quality Gate](https://sonarcloud.io/api/project_badges/measure?project=dit-nal-galerie_resume-management&metric=alert_status)](https://sonarcloud.io/summary/new_code?id=dit-nal-galerie_resume-management)
[![Coverage](https://sonarcloud.io/api/project_badges/measure?project=dit-nal-galerie_resume-management&metric=coverage)](https://sonarcloud.io/summary/new_code?id=dit-nal-galerie_resume-management)

**Demo:** [Frontend (Vercel)](https://resume-management-frontend-dimitri-tarnoruzkis-projects.vercel.app) · [Backend API (Render, /health)](https://resume-backend-php-demo.onrender.com/health) — auto-deployed from `main`

# 📄 Project: Application/Resume Management System

## 🌟 Goal

A web-based system that helps users keep track of their job applications. Every user can create and manage applications (resumes) and track the status up to the final response (e.g. accepted or rejected).

The application list endpoints `/getResumesWithUsers` and `/resumes` resolve ownership
using only the login ID in the valid JWT and include applications from all associated
profiles. Linked companies and contacts belonging to other users are not returned in
the list.

## 🚀 Tech Stack

- **Frontend:** React (with TypeScript)
- **Backend:** PHP 8.3 + Slim 4 (`backend-php`, JWT as HttpOnly cookie)
- **Database:** MySQL
- **Auth & Security:** bcrypt + LocalStorage
- **Internationalization:** `react-i18next` (German & English)

## ✨ Features

Session-aware career mutations: each successful login token has a fresh opaque `sid`, returned only by authenticated `/me`. `X-Expected-Session-Id` is optional and advisory: when supplied, the server compares it to the verified JWT claim; requests without the header remain accepted, including with legacy tokens. This is an optimistic stale-session guard, not server-side token revocation; concurrent requests already accepted cannot be recalled.

The separate real-stack career test (`frontend/playwright.real-stack.config.ts`) starts its own
frontend and PHP processes on localhost, checks the actually connected `bewerbungs_test` database
before every backend request, and only mutates randomly marked career data. It never reuses
servers and must run only against an explicitly authorized, isolated local test database
(`bewerbungs_test`). It is API-only (Playwright `request`; no browser). Each run registers a
new random user, so it overwrites `REAL_STACK_LOGIN` and `REAL_STACK_PASSWORD` with generated
credentials; do not provide these as inputs. It creates an education record and PDF attachment.
Login/consent synchronization may also write audit and consent data. These records persist
after the run: there is no reset or automatic cleanup. Use only an authorized test database;
manually clean marked records only after checking the marker. Before running, verify MAMP,
effective configuration, and the exact database target. Required environment settings are
`REAL_STACK_PHP` (absolute path to MAMP PHP CLI), `REAL_STACK_DB_PORT`, `REAL_STACK_DB_USER`,
`REAL_STACK_DB_PASSWORD`, and `REAL_STACK_DB_SERVER_UUID`. Run
`cd frontend && npx playwright test -c playwright.real-stack.config.ts`.
Before running, create the untracked local `config/ki.json` and start the harness with
`APP_ENV=ki`; it loads its database settings from that file. `DB_*` environment variables
override the file.
`REAL_STACK_DB_SERVER_UUID` must be the independently verified MySQL server UUID of the approved
local test server; missing, malformed, unreadable, or mismatching identity rejects every backend
request. Do not put the value in logs or files.
The UUID and actually connected database are checked for every request. An interruption can
leave user, education, file, audit, and consent records; verify the marker before manual cleanup.
Ports 43177 and 43178 must be free.

Profile photos and career attachments share an accessible file uploader: one profile photo
or multiple attachments per saved entry. Profile photo changes are staged locally and uploaded
or deleted only when the profile is saved. Profile and photo are saved sequentially, not
atomically; a failed photo change remains available for retry. Career attachments still use
separate confirmation.
An extra file title is not persisted because the current data model does not provide one.

- Education and experience entries support multiple attachments (PDF, JPEG, PNG, WebP). The dialog stages fields, file selection, removal and ordering locally, including for new entries; cancelling before saving discards these changes. Saving performs multiple steps sequentially and is not atomic. On failure the dialog shows confirmed steps and warns against retrying unknown outcomes or conflicts. Downloads and previews remain available in the list. The profile photo remains separate.
- In the list view, controls on saved thumbnails immediately delete individual files or move them left and right. A conflict or uncertain result triggers a list refresh; if that fails, changes remain disabled until a successful reload.
- If a save step fails, the dialog also identifies the unconfirmed step and names known size or quota rejections. An unknown outcome remains blocked against retry.
- Career files can still be deleted individually through the legacy DELETE contract. Clients deleting against a previously read list may additionally send `files: [{id, revision}, ...]`; the API checks the complete list under the user-storage lock and returns HTTP 409 if files were added, deleted, reordered, or otherwise changed.
- Saved images and PDFs can be opened on demand in a preview from their file card.
- Career attachments report the 5 MiB per-file limit and shared 50 MiB storage quota separately; both limits remain enforced by the server.
- PDF attachments have a visible preview button; saved and staged PDFs can be viewed in the career editor before saving.
- PDF attachments are rendered locally, page by page, as pixels using PDF.js, without executing embedded scripts or PDF links. Damaged and password-protected PDFs show an error. SVG and other unsupported file types are not previewed.
- For career attachments, the client rejects declared formats other than JPEG, PNG, WebP and PDF before staging. MIME declarations alone do not prove safety; the server still checks content and limits.
- In the career editor, saved and staged image thumbnails toggle an inline preview, including by keyboard.
- On `/skills`, users can manage lists in five categories and add comma-separated skills. Only Technical lists have an optional title. Level visibility is saved per category and disabling it preserves existing levels. Professional, Technical and Soft offer four proficiency levels, Languages offers A1–C2 and native speaker, and Other has no levels.
- Successfully removed skills disappear without reloading; the list is subsequently reconciled with the server.
- The previous `/me/skills` API and the new lists use separate data paths; migration of existing skills remains unresolved.
- Individual applications can be read through `/getResumeById/{resumeId}` and `/resume/{resumeId}` only by their authenticated owner; another user's and missing entries both return 404.

- Application history: read aliases including `/resume/{resumeId}/history` authorize the owner via `users.loginid` → `users.userid` → `resumes.ref`; request `ref`/`refId` values are not authorization. Foreign and missing applications return the same JSON 404; unauthenticated requests and missing profiles return 401, while an ambiguous login profile returns 409 with `backend.error.conflict.ambiguousProfile`.
- `/changeResumeStatus` accepts `resumeId`, `stateId`, `date` (`YYYY-MM-DD`) and **requires `expectedStateId`** (the last-read status), returning HTTP 200 with `{"success":true,"message":"backend.success.status.changed"}` on success. The existing write aliases `/addHistory` and `/history` accept `resume_id`, `description` (state ID), optional `date`, and also require `expectedStateId`; success is HTTP 201 with the same JSON. Older clients that omit `expectedStateId` receive HTTP 400 with `backend.error.validation.missingData`; neither the status nor history is mutated. Clients must read and send the current status before a transition—there is no unconditional legacy write path. A stale expected status or disagreement between resume status and the latest history entry returns HTTP 409 without a change; absent history is treated as status 0 for this check. All errors are JSON.
- History reads are ordered by date ascending, then `historyid` for ties; the consistency check instead uses the highest `historyid` as the most recently written entry. Backdating can make these orders differ: the product meaning of the authoritative order remains unresolved and should be decided before changing semantics. No migration is required.
- Shared dialogs, including About and company selection, fit within the viewport: only the body scrolls while the title and footer actions remain visible.
- Every page has three visibly separated, rounded areas: header, content and footer. Header and footer remain visible across the available width; footer privacy and imprint links provide at least 44 × 44 px touch targets. Only the central content area scrolls, not the document.
- The login form is centered within the available content area without adding an extra viewport height.
- The application filter and card grid use the available width; cards stack on narrow screens.
- Readable forms with associated field errors and consistent section cards.
- Native selects in the language switcher, profile, contact, application, and status/history dialogs reserve space for their indicator while retaining native keyboard and touch behavior.
- The menu and language selector match the 42 px height of single-line text fields and retain hit targets of at least 44 × 44 px on touch devices.

- File upload security: `FileStorageService` (finfo MIME allowlist jpeg/png/webp/pdf, 5 MB,
  random names, BLOB) + `UploadQuotaService` (50 MiB/user) — foundation for H-07/H-11
- Font Awesome (free, SVG) on the main buttons: save, new and delete/remove actions show a
  decorative icon next to the visible label (H-01, ADR-4); heroicons stay until L-09.
  In the application editor, a pencil marks “Edit” and a magnifying glass marks “Select company”
  and “Select contact” in the company and recruiter sections.
  An eye marks “View/Edit” in the application list and “View” in the editor’s development mode.
  A columns icon marks “History” in the list and editor. Double left chevrons mark Back actions
  in the application editor, on the account settings page, and in the password reset flow.
  A check mark identifies “Save” in the application editor, in company and contact forms,
  on the profile page, and on the account settings page.
- Consistent action buttons (H-02): `Button` offers `primary`, `secondary`, `danger`, and `ghost`
  variants, a loading state, and optional icons. Action targets are at least 44 × 44 px.
  Tailwind's `primary`, `danger`, `success`, and `warning` colors are used by meaning.
  On short viewports, the open header menu scrolls independently as an overlay.
  The language selector and menu have matching heights, and contact actions stay in one row
  on narrow screens.

### 🔑 Users & Authentication

- Registration & login (login name + password)
- Registration validates the salutation on the server; missing or unknown values return HTTP 400, while the valid value `0` is persisted.
- Protected pages check the session on entry; an HTTP 401 automatically redirects to `/login` with a localized session-expired notice. Public pages and registration remain accessible; network and server errors offer a retry.
- Password change with old-password verification
- E-mail must be unique
- Data is stored securely (password hashed)

### 👤 User Profile

- View & edit user data (name, address, contact)
- Signed-in users manage profile keywords as chips in the Keywords menu dialog: use plus and confirm to add, X to remove, and the handle to reorder. Each change is saved immediately via `PUT /me/keywords` (up to 20 lowercase terms). Each term starts with a letter or number and cannot contain spaces; subsequent characters may include letters, numbers, `+`, `#`, dots and hyphens (100 characters per term, 500 total). Invalid input is checked and preserved; server errors are reported.
- Manage entries under Career (`/career`) in School, Studies, Work and Further training. Profile and registration have no free-text biography field; existing biography text is preserved when saving the profile.
- Career requests bind the server-verified user identity using `X-Expected-Login-Id`; received session changes clear private data and trigger identity verification. A successful logout navigates to the login page.
- Deleting a career entry also sends the verified session identifier via `X-Expected-Session-Id` when available.
- The career editor displays saved image thumbnails; file selection, ordering and deletion remain staged until saving. Image fetches are bound to the verified session.
- Focus does not trigger session verification or file reloads. Lost cross-tab messages or session changes outside the app are not detected by focus; previously displayed data can remain visible until the next check.
- The career editor also requires a valid session identifier. If an older session lacks one, sign out and sign in again; existing attachments are loaded only when editing an existing entry.
- Career draft writes send their original session ID as `X-Expected-Session-Id`; a supplied value that does not match the verified session produces HTTP 409. Without the optional header, this comparison is skipped.
- Where Web Locks are available, a received abandoned sign-in or sign-out can be detected in a visible tab and the session is verified again before private content returns. Without Web Locks an unfinished signalled transition remains blocked until reload.
- Sign-in and sign-out require a secure random source. When it is unavailable the request is not sent; after a failed sign-out the current page warns that the session may still be active and offers a retry.
- If secure randomness is unavailable, the app sends a fixed, non-secret fail-closed signal over BroadcastChannel and storage: receiving tabs hide private content until reload and re-verification. If both transports are unavailable, other tabs cannot be notified; no authentication request is sent and their existing session remains unchanged.
- Sign-in and sign-out are also blocked when neither cross-tab transport accepts the start signal, even if secure randomness is available. Cross-tab delivery is best effort: a successful transport call indicates availability, not acknowledgement or guaranteed delivery to every tab.
- Open an existing profile photo in an enlarged view by click or keyboard, and close it with Escape or the close button.
- Access data (login name, password, e-mail) changeable separately
- Password change requires the old password

### 📄 Resumes

- Create new resumes
- Status tracking for every application (e.g. "created", "sent", "read", "rejected")
- History visible per application

### 🤖 AI API

- `POST /ai/complete` requires authentication via the JWT HttpOnly cookie and a
  JSON body `{"prompt":"…"}` (1–20,000 characters). Success returns HTTP 200 with
  `{"success":true,"content":"…"}`; invalid input returns 400, missing
  authentication 401, unavailable configuration 503, and provider failures 502
  (each as JSON with `success:false` and `error`).
- There is no separate AI-consent switch. The existing consent covers analytics
  and does not constitute AI consent.
- `GET /ai/health` reports local configuration readiness as
  `{"success":true,"available":true|false}`; missing or invalid configuration
  returns HTTP 503 with `available:false`. It does not call the provider.

### 🌐 Internationalization

- Multilingualism prepared (German/English)
- Use of `t('key')` for all texts
- Native German/English language selector

### 🍪 Consent & Legal

- Cookie banner on first visit ("Accept all" / "Necessary only" / "Settings")
- Consent is only stored (localStorage `consent.v1`), necessary cookies always active;
  the actual analytics events follow with the analytics dashboard `/stats` (backlog L-15/L-16)
- Public privacy policy at `/privacy` and imprint at `/impressum`
- Links in the "About" dialog – both legal pages reachable without login, texts are placeholders in `de` + `en`
- Server-side consent for logged-in users (table `user_consent`): synced with localStorage on
  start and after login; withdrawal comes with `/stats` (L-16) (history stays on the server,
  the cookie banner is shown again)

## 📂 Project Structure (excerpt)

```
project/
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── services/
│   │   └── i18n/           # Localization with react-i18next
├── backend-php/           # Slim 4 PHP API (the only backend, S-09: Node `backend/` removed)
│   ├── src/
│   │   ├── Routes/         # API routes (api.php)
│   │   ├── Controllers/
│   │   ├── Services/
│   │   └── Middleware/
│   └── tests/              # PHPUnit
```

## 🌐 Internationalization (i18n)

Usage of `react-i18next`. Example:

```tsx
import { useTranslation } from 'react-i18next';

const Component = () => {
  const { t } = useTranslation();

  return <h1>{t('welcome_message')}</h1>;
};
```

### Example: `de.json`

```json
{
  "welcome_message": "Willkommen",
  "login": "Anmelden",
  "logout": "Abmelden",
  "email": "E-Mail",
  "password": "Passwort",
  "profile": "Profil",
  "resume_list": "Meine Bewerbungen"
}
```

### Example: `en.json`

```json
{
  "welcome_message": "Welcome",
  "login": "Login",
  "logout": "Logout",
  "email": "Email",
  "password": "Password",
  "profile": "Profile",
  "resume_list": "My Applications"
}
```

## 🛎️ Deployment

**Current state (demo pipeline):**

- **Frontend:** Vercel — native Git integration (Root Directory `frontend`, Build `npm run build`);
  `frontend/vercel.json` proxies `/api/*` to the Render backend same-origin
  (otherwise the login cookie is a cross-site cookie and is never sent) and serves
  SPA deep links (`/reset-password`, `/profile`) via a fallback
- **Backend (demo):** Render free, blueprint `render.yaml`, branch `main`
  (Docker, `backend-php/Dockerfile`, health check `/health`)
- **Database (demo):** TiDB Cloud Starter (free, Frankfurt, TLS), schema from `db/schema.sql`
  (fresh installs/CI = `db/schema.sql`, updates = `db/migrations/NNN_*.sql`)
- **Migrations:** apply manually, then verify `/health` and `/db-check`:
  - `db/migrations/001_user_consent.sql` (S-03, table `user_consent`):
    `mysql -h <host> -P <port> -u <user> -p <db> < db/migrations/001_user_consent.sql`
  - `db/migrations/002_audit_log.sql` (S-08, table `audit_log`, IP stored only
    as a SHA-256 hash – GDPR; set env `AUDIT_IP_PEPPER` in production):
    `mysql -h <host> -P <port> -u <user> -p <db> < db/migrations/002_audit_log.sql`
  - `db/migrations/010_performance_indexes.sql` (S-05, index `authentification.loginname`
    plus check/back-fill of the FK indexes `resumes(ref)`, `history(resumeid)`, `companies(ref)`):
    `mysql -h <host> -P <port> -u <user> -p <db> < db/migrations/010_performance_indexes.sql`
  - `db/migrations/011_user_photo.sql` (SCRUM-36, nullable MEDIUMBLOB column `users.photo` for profile photos; 5 MB upload limit):
    `mysql -h <host> -P <port> -u <user> -p <db> < db/migrations/011_user_photo.sql`
  - `db/migrations/012_career_entries.sql` (SCRUM-37, private career entries; apply after 011):
    `mysql -h <host> -P <port> -u <user> -p <db> < db/migrations/012_career_entries.sql`
  - `db/migrations/013_user_skills.sql` (SCRUM-91, skills with level 1–5 and display order; apply after 012):
    `mysql -h <host> -P <port> -u <user> -p <db> < db/migrations/013_user_skills.sql`
    MySQL/TiDB enforces per-`userid` skill-name uniqueness with `utf8mb4_unicode_ci` (a Unicode collation, not byte-exact Unicode casefolding). SQLite tests use `NOCASE`, which is case-insensitive only for ASCII; Unicode equivalence must be evaluated with MySQL/TiDB tests/review. Concurrent duplicate inserts are rejected by the unique key. Display order is not unique: ties are allowed and can be resolved by `id`.
  - `db/migrations/014_skill_lists.sql` (SCRUM-118, categories, skill lists and items; after 013):
    `mysql -h <host> -P <port> -u <user> -p <db> < db/migrations/014_skill_lists.sql`
    The migration adds `skill_lists`/`skill_items` and leaves `user_skills` unchanged.
    Migration 013 rollout and existing data are unverified; DevOps must inspect each target's
    migration state and data before applying. No table replacement or data migration without
    verified data freedom/backup and explicit approval.
  - `db/migrations/015_skill_level_preferences.sql` (SCRUM-118, persisted level visibility per user and category; after 014):
    `mysql -h <host> -P <port> -u <user> -p <db> < db/migrations/015_skill_level_preferences.sql`
    `skill_level_preferences` stores exactly one Boolean setting per user and fixed category. A missing row means “show” by default for Professional/Technical/Soft/Languages and “hide” for Other; the backend materializes or updates these values. Level values remain backend-validated: skills use `basic`, `intermediate`, `advanced`, `expert`; Languages use `A1`–`C2` or `native`; Other has no level. List titles are allowed only for Technical. The existing `skill_items.show_level` column from 014 remains for compatibility but is no longer authoritative.
    Verify MySQL/TiDB compatibility and each target's migration state before manual application; DevOps coordinates rollout. This documentation does not claim that rollout has occurred.
  - `db/migrations/016_user_keywords.sql` (SCRUM-39, nullable `users.keywords VARCHAR(500)`; up to 20 comma-separated lowercase keywords):
    `mysql -h <host> -P <port> -u <user> -p <db> < db/migrations/016_user_keywords.sql`
  - `db/migrations/017_career_entry_files.sql` (SCRUM-41, ordered BLOB files attached to education/experience entries, 5 MB per file; after 012):
    `mysql -h <host> -P <port> -u <user> -p <db> < db/migrations/017_career_entry_files.sql`
    Each file references exactly one entry through a composite owner FK; deleting the entry cascades to its files. `revision` is actively used for optimistic conflict checks when reordering files. The shared 50 MiB per-user upload quota is enforced server-side for photos, documents, and career files; career files are stored as BLOBs. Agent 7 must verify migration state and MySQL/TiDB compatibility before rollout; this documentation does not claim application.

- `db/migrations/018_titles.sql` (SCRUM-40, `titles` lookup and `users.title`, default ID `0` = no title):
  `mysql -h <host> -P <port> -u <user> -p <db> < db/migrations/018_titles.sql`
  Includes the H-26 prefix/suffix titles. Verify migration state and MySQL/TiDB compatibility before applying; Agent 7 coordinates rollout. This documentation does not claim application.

- **Production:** `api.itprofi-4u.de` runs separately and will be connected later

### Biography API (SCRUM-37)

- Authenticated private entries: `{type}` is `education` or `experience`. `GET /me/{type}` returns `200 {"success":true,"entries":[...]}`; `POST /me/{type}` returns `201 {"success":true,"entry":{...}}`. `GET` or `PUT /me/{type}/{id}` returns `200 {"success":true,"entry":{...}}`; `DELETE` on the same path returns `200 {"success":true}`. Lists are ordered by `start_date`, then `id`, descending.
- POST and PUT require a complete JSON object: `category`, `start_date`, optional `end_date` (`null` or omitted for ongoing), for education `institution`, `field_of_study`, `qualification`, and for experience `employer`, `position`, `responsibilities`. Allowed categories are `Schule`, `Studium` and `Weiterbildung` for `education`, and only `Arbeit` for `experience`. Text fields must be nonempty; all except `responsibilities` have a 255-Unicode-character limit, while `responsibilities` is limited to 65535 UTF-8 bytes. Dates must be real calendar dates `YYYY-MM-DD` (year 1000–9999); end ≥ start. Responses include `id`, category, dates and the respective text fields, not `userid`.
- The owner is derived from the JWT login; client `userid` is ignored. Invalid input returns `400`, missing/invalid authentication `401`, and another user's or a missing entry `404`, with JSON `{"success":false,"error":"..."}`. Deleting a user cascades to their entries. `resumes`/`history` describe job applications, not CV entries.
- The UI provides separate lists and creation, editing and deletion of entries in School, Studies, Work and Further training via the career menu (`/career`). The Playwright CRUD test uses mocked API responses.

**Local development:**

- Backend: docroot `backend-php/` (root `index.php` forwards to `public/index.php`),
  DB config from `config/dev.json`, environment variables take precedence
- Frontend: `npm run dev` (see `frontend/.env.development`)

## 📊 Code Quality (SonarQube Cloud)

- **Project:** [dit-nal-galerie_resume-management](https://sonarcloud.io/dashboard?id=dit-nal-galerie_resume-management)
  (organization `dit-nal-galerie`, Free plan)
- **CI analysis:** The `sonar` job in `.github/workflows/test.yml` scans on every push to
  `main` and on PRs targeting `main`, importing the test coverage reports
- **Coverage sources:** PHPUnit with Clover (`backend-php`, pcov driver) and Jest with LCOV
  (`frontend`); report output goes to `coverage/` (gitignored)
- **Automatic analysis** by SonarQube Cloud is disabled so that only the CI analysis
  with coverage runs

## ⚠️ Development Notes

- AI requests are made only by the PHP backend. `AI_BASE_URL`,
  `AI_ALLOWED_HOSTS` (comma-separated exact hostname allowlist), `AI_API_KEY`,
  `AI_MODEL`, and `AI_TIMEOUT_SECONDS` are backend configuration (timeout: 1–120
  seconds, default 30); environment variables override `config/{APP_ENV}.json`.
  Locally, keep credentials only in an untracked, ignored configuration such as
  `config/ki.json` or in the local environment. Never put keys in frontend
  variables (`VITE_*`), source code, README files, logs, or Git. In production,
  configure the key only as a protected backend deployment secret and restrict
  access to it. `AI_BASE_URL` is accepted only when its host exactly matches
  `AI_ALLOWED_HOSTS` and resolves to public addresses; private, loopback,
  link-local, and reserved addresses are blocked. Redirects are not followed.
  There is no separate AI consent; the existing analytics consent does not
  authorize AI requests.
- Pay attention to `loginid` and the `authentification` table (login data kept separate)
- `changeAccessData` uses two tables: `users` + `authentification`
- For `updateUser`: if `loginid > 0`, only `users` is updated
- `useTranslate()` should be used for all texts
- Every new feature needs unit tests + E2E tests (see the `development` skill)
- Playwright arguments are forwarded: `npm run test:e2e -- layout.spec.ts --workers=1`
  runs the layout tests; `npm run test:e2e -- --workers=1` runs the full suite. If a
  PowerShell environment swallows options, run the same command with `cmd /c "..."`.
- Set `E2E_PORT=3100` to run Playwright against an isolated Vite port.
- `node frontend/tests/diagnostics/career-session.cjs` checks career saving,
  session headers, 401 sign-in and 375/768 layouts in isolation with a mocked API
  on local ports 49218/49219; no database is required.
- Schema changes: add an update script in `db/migrations/` **and** update the
  install script `db/schema.sql`

## ✅ ToDos

- [ ] Replace all texts with `t('key')`
- [ ] Make language settings selectable in the UI
- [ ] Add tests for password validation
- [x] Deployment prepared (frontend & backend) — demo pipeline Render + Vercel is up

---

With this system, users keep the entire application process in view – from creation to the final decision.

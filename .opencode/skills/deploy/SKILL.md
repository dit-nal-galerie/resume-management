---
name: Deploy
description: Deploy-Pipeline des Projekts resume-management - GitHub CI/PR, Render-Blueprint (Backend, backend-php), Vercel (Frontend), TiDB Cloud (MySQL). Verwenden fuer Deploys, Releases, Infra-Aenderungen und Checks der Demo/Prod-Umgebung.
---

# Deploy-Pipeline (resume-management)

## Ueberblick

| Komponente | Dienst | Quelle |
|---|---|---|
| Backend (Demo) | Render free, Docker, Service `resume-backend-php-demo` | `render.yaml`, Branch `main` |
| Frontend | Vercel (native Git-Integration) | Root Directory `frontend`, Branch `main` |
| Datenbank (Demo) | TiDB Cloud Starter (free, Frankfurt), DB `bewerbungs` | Schema: `db/schema.sql`, TLS via `DB_SSL_CA` |
| CI | GitHub Actions `.github/workflows/test.yml` | Workflow `CI`: PHP-Tests + Jest + SonarQube-Scan auf push/PR |
| Prod (FTP) | Plesk-Hosting: `api.itprofi-4u.de` (Backend) + `bewerbungs.itprofi-4u.de` (Frontend) | Kapitel **FTP-Deploy** unten; Creds: `.deploy/ftp.env` (gitignored) |

## Regeln (hart)

1. **Secrets nie in git.** `config/production.json`, `.env`, DB-/Mail-Credentials, `JWT_SECRET` gehoeren nur in Dashboards/`.gitignore`. In `render.yaml` stehen sie ausschliesslich als `sync: false`.
2. **Prod-Kette nicht aendern** (`api.itprofi-4u.de`, bestehende prod-Workflows), ohne explizite Freigabe.
3. **Vor jedem Merge:** Workflow `CI` muss auf dem Head-Commit gruen sein.
4. **Nach jedem Merge:** CI auf `main` beobachten, bis sie gruen ist.
5. **PHP-only:** `backend-php` ist das einzige Backend; das Node-`backend/` wurde in S-09 entfernt (nicht wieder einfuehren). Der Deploy umfasst nur `backend-php` + `frontend/dist`.
6. **FTP-Zugangsdaten nur in `.deploy/ftp.env`** (gitignored) oder aus der Umgebungsvariablen - nie im Skill, im Skript oder in git. Andere Secrets liegen auf dem Hosting in `/config/` (ausserhalb der Docroots).

## Schritt-fuer-Schritt

### 1. Stand pruefen
- `git status`, `git fetch origin --prune`
- CI: `gh run list --branch <branch> --limit 5` oder Actions-API
- PR: `gh pr view <nr>` - `mergeable`, Checks

### 2. Merge nach main
- Nur mit gruenem CI: `gh pr merge <nr> --squash` (oder --merge, je nach Vereinbarung)
- Direkte Commits auf `main` vermeiden - alles ueber PR

### 3. Render (Backend-Demo)
- Blueprint liest `render.yaml` aus `main` (`rootDir: backend-php`, `dockerfilePath: ./Dockerfile`, `healthCheckPath: /health`)
- Env-Vars mit `sync: false` live im Dashboard nachtragen:
  `JWT_SECRET`, `DB_HOST`, `DB_DATABASE`, `DB_USERNAME`, `DB_PASSWORD`,
  `CORS_ORIGINS`, `RESET_PASSWORD_URL`, `EMAIL_FROM`, `EMAIL_HOST`, `EMAIL_PORT`,
  `EMAIL_USER`, `EMAIL_PASSWORD`, `EMAIL_SECURE`
- TiDB-Werte stehen mit `value` in `render.yaml` (`DB_PORT=4000`, `DB_SSL_CA=...`); nach
  Aenderungen an `render.yaml` im Dashboard **Blueprint sync** ausloesen
- Wichtig: Env-Variablen haben in `ConfigLoader` Vorrang vor `config/*.json`
- Free-Plan: nach ~15 Min Inaktivitaet Schlaf, Cold Start ~1 Min
- Pruefung: `GET /health` -> `{"status":"ok"}`, `GET /db-check` -> `success:true`

### 4. Vercel (Frontend)
- Projekt-Import aus GitHub, **Root Directory: `frontend`**, Build `npm run build`
- Env: `VITE_API_URL_PHP=/api` (relativer Pfad!)
- **`frontend/vercel.json` ist Pflicht** (liegt im Root Directory, nicht im Repo-Root):
  - `/api/:path*` -> Render-Backend-URL: same-origin Proxy. Ohne ihn waere
    Frontend (`*.vercel.app`) und Backend (`*.onrender.com`) cross-site, das
    `SameSite=Lax`-Login-Cookie wird dann nie mitgesendet -> Login schlaegt mit
    "Serverfehler" fehl (POST /login = 200, folgendes GET /me = 401)
  - `/:path*` -> `/index.html`: SPA-Fallback, sonst liefern Deep-Links wie
    `/reset-password` (Link aus der Reset-Mail) 404
- Nach Erhalt des Domains (`<projekt>.vercel.app`): Domain in `CORS_ORIGINS` auf Render
  ergaenzen und Service neu deployen (fuer direkte API-Aufrufe/Alternativ-Zugriff;
  der Proxy selbst braucht CORS nicht)

### 5. TiDB Cloud (MySQL, Demo-DB)
- **Starter-Plan** (free forever, keine Kreditkarte), Region Frankfurt, DB `bewerbungs`
- TLS ist auf dem Public Endpoint **erzwungen** - `DB_SSL_CA=/etc/ssl/certs/isrgrootx1.pem`
  (CA liegt in `backend-php/certs/`, wird per `COPY` ins Docker-Image gepackt; ohne die Env-Var
  greifen keine SSL-Optionen; Prod-Plesk bleibt unveraendert)
- Verbindungsdaten (Connect-Dialog im TiDB-Console): Host `gateway01.eu-central-1.prod.aws.tidbcloud.com`,
  Port `4000`, User `2X3qXadiHAZ3Yr2.root`, Passwort im Connect-Dialog generiert (nur Render-Env, nie git)
- Schema einspielen: `db/schema.sql` (legt `bewerbungs` an und befuellt Seed-Daten) -
  z. B. per TiDB SQL Editor oder lokal mit PDO + `MYSQL_ATTR_SSL_CA`
- Idle-Connections werden nach 30 Min gekickt (Free-Tier) - kein Persistenz-Modus noetig,
  `DB::connect` pro Request ist korrekt

### 6. Release-Verwaltung
- Release-Branches: `release/*` (z. B. `release/version_2`); CI loest auf `release/**` aus
- Tags: annotated (`git tag -a <name> -m ...`), danach `git push origin <name>`
- Nach dem Loeschen einer Branch: `git push origin --delete <branch>`

## FTP-Deploy (Prod, Plesk, itprofi-4u.de)

Routine-Deploy von `backend-php` + `frontend/dist` auf das Prod-Hosting. Ein Kommando aus dem Repo-Root:

    powershell -ExecutionPolicy Bypass -File .opencode\skills\deploy\deploy-ftp.ps1

Optionen: `-SkipBuild` (dist aktuell), `-VerifyOnly` (nur Checks), `-SkipVerify` (nur Upload).
Die Upload-Reihenfolge ist `src -> vendor -> public -> index.php/.htaccess zuletzt`: ein abgebrochener
Transfer laesst die alte App weiterlaufen statt kaputtzugehen. Das Skript ist idempotent - bei Abbruch
einfach erneut starten (Full-Round ~15 Min wegen ~2800 Einzeldateien).

### Layout auf dem Server (FTP-Root = `/`)

| Pfad | Inhalt / Zweck |
|---|---|
| `/api.itprofi-4u.de/` | Docroot API: `index.php`, `.htaccess`, `public/`, `src/`, `vendor/` |
| `/bewerbungs.itprofi-4u.de/` | Docroot Frontend: frischer `frontend/dist/` (alte Dateien bleiben liegen, sind harmlos) |
| `/config/production.json` | DB-/Mail-Creds - **ausserhalb** der Docroots, sonst per URL downloadbar |
| `/config/.env` | `APP_ENV=production`, `JWT_SECRET` (Dotenv in `public/index.php`, immutable) |
| `/config/dev.json` | Altbestand, wird nie gelesen (APP_ENV=production) |

Warum das so liegen muss:
- `ConfigLoader` sucht `__DIR__ . "/../../../config/{env}.json"` - ab `api.../src/Config` ist das `/config/`.
- `public/index.php` laedt zusaetzlich Dotenv aus `../.env` (lokal) und `../../config/.env` (Hosting).
  Ohne Datei faellt `JWT_SECRET` auf `default_jwt_secret` zurueck - nie zulassen.
- Die lokale `backend-php/.htaccess` (`SetEnv APP_ENV dev`) darf NICHT hochgeladen werden; das Skript
  erzeugt die Server-Variante (`APP_ENV=production` + Deny fuer `.env`).

### Voraussetzungen
- WinSCP (`WinSCP.com` als rekursive FTP-Transfer-Engine; fuer Einzeldateien reicht auch `curl.exe`)
- `.deploy/ftp.env` (gitignored): `FTP_HOST=`, `FTP_USER=`, `FTP_PASS=`
- PHP 8.x + Apache/mod_rewrite (auf dem Host: 8.4), MySQL-DB aus dem Plesk-Panel

### Verifikation (faehrt das Skript mit)
1. `GET https://api.itprofi-4u.de/health` -> `{"status":"ok"}`
2. `GET https://api.itprofi-4u.de/db-check` -> `"success":true` (Fehlerfall kommt als Klartext
   `DB connection failed: ...` - `die()` in `DB::connect`, kein JSON)
3. `GET https://bewerbungs.itprofi-4u.de/` -> 200 und enthaelt den Hash des lokalen `dist/index.html`
4. `OPTIONS`-PReflicht von `https://bewerbungs.itprofi-4u.de` auf `/login` -> `Access-Control-Allow-Origin` gesetzt
5. Danach: Aenderungen per PR committen, CI auf `main` beobachten

### Ausnahmen (kein Routine-Pfad)
- **DB-Passwort-Rotation:** Plesk -> Datenbanken -> Verbindungsdaten; Wert in `/config/production.json`
  (FTP-Upload) UND lokal `config/production.json` nachziehen (beide gitignored).
  Symptom: `db-check` -> `Access denied for user ...`.
- **JWT-Secret-Rotation:** neuen Wert erzeugen -> `/config/.env` (`JWT_SECRET=...`); betrifft alle Reset-Tokens.
- **Mail-Credentials/Port:** `/config/production.json` (`EMAIL_*`), danach `POST /reset-password` testen.
- **Neue Domain/CORS:** Origin in `CORS_ORIGINS` (Env) oder Fallback in `public/index.php` ergaenzen.
- **SFTP statt FTP:** gleiche Creds auf Port 22 (Plesk SSH, im Panel aktivieren), Session-URL im Skript
  auf `sftp://` stellen - FTP selbst uebertraegt Passwoerter im Klartext.

### Fehlerbilder FTP

| Symptom | Ursache |
|---|---|
| Transfer bricht mit Timeout ab | Shell-/Skript-Timeout zu klein (~2800 Dateien, ~15 Min) - grosszuegig setzen, erneut starten (idempotent) |
| `405 ... Must be one of: OPTIONS` auf `/health` | alter Code ohne Health-Route oder Front-Controller/.htaccess fehlt |
| `db-check` -> `DB connection failed ... Access denied` | DB-Passwort rotiert (Ausnahme oben) |
| `db-check` waelt `dev.json` (Port 8889) | `APP_ENV` nicht gesetzt - `/config/.env` oder Server-.htaccess fehlt |
| Login 500 / Tokens ungueltig | `JWT_SECRET` fehlt -> `default_jwt_secret`; `/config/.env` pruefen |
| Frontend zeigt alte Version | `frontend/dist` nicht neu gebaut |

## Fehlerbilder

| Symptom | Ursache |
|---|---|
| `Config file not found` auf Render | Env-Vars fehlen (ConfigLoader ist env-first) |
| 404 auf allen Routen | Front Controller fehlt in `public/` (docroot) |
| CORS-Fehler | Domain fehlt in `CORS_ORIGINS` |
| Login "Serverfehler" (200, danach 401) | Cross-Site-Cookie: `VITE_API_URL_PHP` nicht `/api` oder `frontend/vercel.json` fehlt/veraltet |
| Deep-Link 404 (`/reset-password`) | SPA-Fallback in `frontend/vercel.json` fehlt |
| `db-check` -> `DB connection failed` | DB_Env falsch; bei TiDB: TLS vergessen (`DB_SSL_CA`) oder Passwort rotiert |
| PHPUnit exit code 2 in CI | bootstrap referenziert nicht eingecheckte Dateien |
| Vercel-Build `npm ci`-Fehler | kein Lockfile im Repo - `npm run build` nutzen |

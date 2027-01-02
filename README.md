# resume-management

[English](README.en.md) | Deutsch

[![CI](https://github.com/dit-nal-galerie/resume-management/actions/workflows/test.yml/badge.svg)](https://github.com/dit-nal-galerie/resume-management/actions/workflows/test.yml)
[![Quality Gate](https://sonarcloud.io/api/project_badges/measure?project=dit-nal-galerie_resume-management&metric=alert_status)](https://sonarcloud.io/summary/new_code?id=dit-nal-galerie_resume-management)
[![Coverage](https://sonarcloud.io/api/project_badges/measure?project=dit-nal-galerie_resume-management&metric=coverage)](https://sonarcloud.io/summary/new_code?id=dit-nal-galerie_resume-management)

**Demo:** [Frontend (Vercel)](https://resume-management-frontend-dimitri-tarnoruzkis-projects.vercel.app) · [Backend API (Render, /health)](https://resume-backend-php-demo.onrender.com/health) — Auto-Deploy aus `main`

# 📄 Projekt: Bewerbungs-/Resümee-Verwaltungssystem

## 🌟 Ziel

Ein webbasiertes System, das Benutzern hilft, den Überblick über ihre Bewerbungen zu behalten. Jeder Benutzer kann Bewerbungen (Resümees) erstellen, verwalten und den Status bis zur finalen Rückmeldung (z. B. angenommen oder abgelehnt) verfolgen.

Die Bewerbungslisten `/getResumesWithUsers` und `/resumes` verwenden ausschließlich die
Login-ID aus dem gültigen JWT zur Eigentümerzuordnung und enthalten Bewerbungen aller
zugehörigen Profile. Verknüpfte Firmen und Kontakte anderer Benutzer werden in der
Liste nicht ausgegeben.

## 🚀 Tech-Stack

- **Frontend:** React (mit TypeScript)
- **Backend:** PHP 8.3 + Slim 4 (`backend-php`, JWT als HttpOnly-Cookie)
- **Datenbank:** MySQL
- **Auth & Sicherheit:** bcrypt + LocalStorage
- **Internationalisierung:** `react-i18next` (Deutsch & Englisch)

## ✨ Features

Sitzungsbezogene Karriere-Schreibzugriffe: Jeder erfolgreiche Login erhält eine neue opake `sid`, die nur das authentifizierte `/me` zurückgibt. `X-Expected-Session-Id` ist optional und dient als zusätzlicher Hinweis: Falls gesendet, vergleicht der Server den Wert mit dem verifizierten JWT-Claim; ohne Header akzeptiert er die Anfrage weiterhin, auch bei älteren Tokens. Dies ist eine optimistische Prüfung auf veraltete Sitzungen, keine serverseitige Token-Widerrufsfunktion; bereits akzeptierte parallele Anfragen können nicht zurückgerufen werden.

Der separate Real-Stack-Karrieretest (`frontend/playwright.real-stack.config.ts`) startet eigene
Frontend- und PHP-Prozesse auf localhost, prüft vor jeder Backend-Anfrage die tatsächlich
verbundene Datenbank `bewerbungs_test` und verändert nur zufällig markierte Karrieredaten.
Er verwendet keine bestehenden Server und darf nur mit einer ausdrücklich freigegebenen,
isolierten lokalen Testdatenbank (`bewerbungs_test`) ausgeführt werden. Der Test läuft
API-only (Playwright `request`, kein Browser); er registriert bei jedem Lauf einen neuen
zufälligen Benutzer und überschreibt deshalb `REAL_STACK_LOGIN`/`REAL_STACK_PASSWORD`
mit generierten Zugangsdaten. Diese beiden Variablen nicht als Eingabe setzen. Er legt
Bildungsstation und PDF-Anhang an; Anmeldung/Consent-Synchronisierung kann zusätzlich
Audit- und Consent-Daten schreiben. Diese Datensätze bleiben nach dem Lauf bestehen:
es gibt keinen Reset und keine automatische Bereinigung. Nur ausdrücklich autorisierte
Testdatenbank verwenden und verbleibende markierte Datensätze nur nach Prüfung des Markers
manuell bereinigen. Vor einem Lauf MAMP, effektive Konfiguration und den exakten DB-Zielnamen
prüfen. Erforderlich sind `REAL_STACK_PHP` (absoluter Pfad zur MAMP-PHP-CLI),
`REAL_STACK_DB_PORT`, `REAL_STACK_DB_USER`, `REAL_STACK_DB_PASSWORD` und
`REAL_STACK_DB_SERVER_UUID` als Umgebungseinstellungen. Start:
`cd frontend && npx playwright test -c playwright.real-stack.config.ts`.
Vor dem Start muss die nicht versionierte lokale Konfiguration `config/ki.json` vorhanden sein;
der Harness wird mit `APP_ENV=ki` gestartet und lädt daraus die DB-Einstellungen. Die
Umgebungsvariablen `DB_*` haben Vorrang. `REAL_STACK_DB_SERVER_UUID` muss die unabhängig
bestätigte MySQL-Server-UUID des freigegebenen lokalen Testservers enthalten. Jede Anfrage prüft
die UUID und die tatsächlich verbundene Datenbank; fehlt oder weicht eine Identität ab, wird die
Anfrage abgewiesen. Die UUID nicht in Logs oder Dateien ablegen. Bei Abbruch können Benutzer-,
Bildungs-, Datei-, Audit- und Consent-Datensätze verbleiben; den Marker vor manueller Bereinigung
prüfen. Ports 43177 und 43178 müssen frei sein.

Profilfoto und Lebenslauf-Anhänge verwenden denselben barrierefrei beschrifteten Datei-Upload:
ein Profilfoto bzw. mehrere Anhänge je gespeichertem Eintrag. Das Profilfoto wird lokal
vorgemerkt und erst mit „Speichern“ im Profil übertragen oder gelöscht. Profil und Foto
werden nacheinander, nicht atomar gespeichert; bei einem Fotofehler bleibt die Auswahl
für einen erneuten Versuch erhalten. Lebenslauf-Anhänge werden weiterhin separat bestätigt.
Ein zusätzlicher
Dateititel wird nicht gespeichert, da das aktuelle Datenmodell keinen Titel vorsieht.

- Bildungs- und Berufsstationen unterstützen mehrere Anhänge (PDF, JPEG, PNG, WebP). Im Dialog werden Felder und Dateiauswahl, Entfernen und Sortieren zunächst lokal vorgemerkt, auch für neue Stationen; Abbrechen vor dem Speichern verwirft diese Änderungen. Speichern führt mehrere Schritte nacheinander aus und ist nicht atomar. Bei Fehlern zeigt der Dialog bestätigte Schritte und warnt bei unbekanntem Ergebnis oder Konflikten vor einem erneuten Versuch. Download und Vorschau bleiben in der Liste verfügbar. Das Profilfoto bleibt getrennt.
- In der Listenansicht löschen die Schaltflächen an gespeicherten Miniaturen einzelne Dateien sofort oder verschieben sie nach links und rechts. Bei einem Konflikt oder unklarem Ergebnis wird die Liste erneut geladen; falls das nicht gelingt, sind Änderungen bis zum erneuten Laden gesperrt.
- Bei einem fehlgeschlagenen Speicherschritt wird zusätzlich der nicht bestätigte Schritt angezeigt; bekannte Größen- und Quotenablehnungen werden konkret benannt. Ein unbekanntes Ergebnis bleibt gegen erneutes Speichern gesperrt.
- Karriere-Dateien können weiterhin per Legacy-DELETE einzeln gelöscht werden. Clients, die gegen einen gelesenen Listenstand löschen, senden zusätzlich `files: [{id, revision}, ...]`; die API prüft die vollständige Liste unter dem User-Storage-Lock und antwortet bei hinzugefügten, gelöschten oder neu sortierten/geänderten Dateien mit HTTP 409.
- Gespeicherte Bilder und PDFs lassen sich über die Dateikarte bei Bedarf in einer Vorschau öffnen.
- Bei Karriere-Anhängen werden das Limit von 5 MiB je Datei und die gemeinsame Speicherquote von 50 MiB getrennt gemeldet; der Server prüft beide Grenzen weiterhin.
- PDF-Anhänge besitzen eine sichtbare Vorschau-Schaltfläche; im Karriere-Editor können gespeicherte und vorgemerkte PDFs vor dem Speichern angezeigt werden.
- PDF-Anhänge werden lokal mit PDF.js seitenweise als Bild gerendert, ohne PDF-Links oder eingebettete Skripte auszuführen. Beschädigte und passwortgeschützte PDFs zeigen eine Fehlermeldung. SVG und andere nicht unterstützte Dateitypen werden nicht angezeigt.
- Bei Karriere-Anhängen lehnt der Client andere deklarierte Formate als JPEG, PNG, WebP und PDF vor der Aufnahme ab. Die MIME-Angabe allein ist kein Sicherheitsnachweis; der Server prüft weiterhin Inhalt und Limits.
- Im Karriere-Editor öffnen Bildminiaturen für gespeicherte und vorgemerkte Bilder eine einblendbare Vorschau, auch per Tastatur.
- Unter `/skills` lassen sich Fähigkeiten in fünf Kategorien und Listen verwalten und per Komma-Eingabe hinzufügen. Nur Technical-Listen haben einen optionalen Titel. Die Levelanzeige wird je Kategorie gespeichert; vorhandene Level bleiben beim Ausschalten erhalten. Professional, Technical und Soft bieten vier Kompetenzstufen, Languages A1–C2 und Muttersprache; Other hat keine Level.
- Erfolgreich entfernte Fähigkeiten verschwinden ohne Neuladen; die Liste wird anschließend mit dem Server abgeglichen.
- Die bisherige `/me/skills`-API und die neuen Listen verwenden getrennte Datenpfade; eine Übernahme vorhandener Fähigkeiten ist noch ungeklärt.
- Einzelne Bewerbungen sind über `/getResumeById/{resumeId}` und `/resume/{resumeId}` nur authentifiziert für den Eigentümer lesbar; fremde und fehlende Einträge liefern gleichermaßen 404.

- Bewerbungshistorie: Die Lese-Aliase einschließlich `/resume/{resumeId}/history` prüfen den Besitzer über `users.loginid` → `users.userid` → `resumes.ref`; `ref`/`refId` sind keine Autorisierung. Fremde und fehlende Bewerbungen liefern denselben JSON-404; fehlende Anmeldung oder fehlendes Profil liefern 401, ein mehrdeutiges Login-Profil liefert 409 mit `backend.error.conflict.ambiguousProfile`.
- `/changeResumeStatus` akzeptiert `resumeId`, `stateId`, `date` (`YYYY-MM-DD`) und **verpflichtend `expectedStateId`** (zuletzt gelesener Status) und liefert bei Erfolg HTTP 200 mit `{"success":true,"message":"backend.success.status.changed"}`. Die bisherigen Schreib-Aliase `/addHistory` und `/history` erwarten `resume_id`, `description` (State-ID), optional `date` und ebenfalls `expectedStateId`; Erfolg ist HTTP 201 mit demselben JSON. Alte Clients, die `expectedStateId` weglassen, erhalten HTTP 400 mit `backend.error.validation.missingData`; der Status und die History bleiben unverändert. Clients müssen vor einem Wechsel den aktuellen Status lesen und mitsenden—es gibt keinen unbedingten Legacy-Schreibpfad. Ein veralteter erwarteter Status oder ein Widerspruch zwischen Resume-Status und jüngstem History-Eintrag liefert HTTP 409 ohne Änderung; ohne History gilt für diese Prüfung Status 0. Alle Fehler sind JSON.
- Die History-Leseliste ist nach Datum aufsteigend, bei gleichem Datum nach `historyid` sortiert; die Konsistenzprüfung verwendet dagegen die höchste `historyid` als zuletzt geschriebenen Eintrag. Rückdatierungen können deshalb zu unterschiedlicher Reihenfolge führen: Welche Reihenfolge fachlich maßgeblich sein soll, ist offen und muss vor einer Änderung der Produktsemantik entschieden werden. Keine Migration erforderlich.
- Gemeinsame Dialoge, einschließlich „Über“ und Firmenauswahl, begrenzen ihre Höhe auf den sichtbaren Bildschirm: Nur der Inhalt scrollt, Titel und Aktionen bleiben sichtbar.
- Alle Seiten gliedern sich in drei abgerundete, sichtbar getrennte Bereiche: Kopf, Seiteninhalt und Fuß. Kopf und Fuß bleiben über die nutzbare Breite sichtbar; der Fuß verlinkt Datenschutz und Impressum mit mindestens 44 × 44 px großen Bedienflächen. Nur der zentrale Inhaltsbereich scrollt, nicht das Dokument.
- Das Loginformular ist im verfügbaren Inhaltsbereich zentriert und erzeugt keine zusätzliche Viewport-Höhe.
- Filter und Bewerbungskarten nutzen die verfügbare Breite; auf schmalen Displays stehen die Karten untereinander.
- Gut lesbare Formulare mit zugeordneten Feldfehlern und einheitlichen Abschnittskarten.
- Native Auswahllisten in Sprachwahl, Profil, Kontakt, Bewerbung und Status-/Historien-Dialogen reservieren Platz für den Pfeil und behalten die native Tastatur- und Touchbedienung.
- Menü und Sprachauswahl sind so hoch wie einzeilige Textfelder (42 px); auf Touchgeräten bleiben mindestens 44 × 44 px große Bedienflächen erhalten.

* Datei-Upload-Sicherheit: `FileStorageService` (finfo-MIME-Allowlist jpeg/png/webp/pdf, 5 MB,
  Zufallsnamen, BLOB) + `UploadQuotaService` (50 MB/Nutzer) — Fundament für H-07/H-11
* Font Awesome (free, SVG) auf den Hauptbuttons: Speichern, Neu und Löschen/Entfernen zeigen ein
  dekoratives Icon neben dem sichtbaren Label (H-01, ADR-4); heroicons bleiben bis L-09.
  Im Bewerbungseditor kennzeichnet ein Stift „Bearbeiten“ und eine Lupe „Firma auswählen“ bzw.
  „Kontakt auswählen“ in den Firmen- und Recruiter-Abschnitten.
  Ein Auge kennzeichnet „Anschauen/Ändern“ in der Bewerbungsliste und „Ansehen“ im
  Entwicklungsmodus des Editors. Ein Spaltensymbol kennzeichnet „Historie“ in Liste und Editor.
  Doppelpfeile nach links kennzeichnen die Zurück-Aktionen im Bewerbungseditor, beim Ändern der
  Zugangsdaten und beim Zurücksetzen des Passworts.
  Ein Häkchen kennzeichnet „Speichern“ im Bewerbungseditor, in den Firmen- und Kontaktformularen,
  im Profil und beim Ändern der Zugangsdaten.
* Einheitliche Aktionsbuttons (H-02): `Button` bietet `primary`, `secondary`, `danger` und `ghost`,
  einen Ladezustand und optionale Icons. Aktionsflächen sind mindestens 44 × 44 px groß. Die
  Tailwind-Farben `primary`, `danger`, `success` und `warning` werden nach ihrer Bedeutung verwendet.
  Bei geringer Fensterhöhe kann das geöffnete Kopfmenü als Overlay separat gescrollt werden.
  Sprachwahl und Menü sind gleich hoch; die Kontaktaktionen bleiben auch auf schmalen Displays
  in einer Zeile.

### 🔑 Benutzer & Authentifizierung

- Registrierung & Login (Loginname + Passwort)
- Bei der Registrierung wird die Anrede serverseitig geprüft; fehlende oder unbekannte Anreden liefern HTTP 400, und der gültige Wert `0` wird gespeichert.
- Geschützte Seiten prüfen die Sitzung beim Aufruf; ein HTTP-401 führt automatisch zu `/login` mit einem lokalisierten Hinweis zur abgelaufenen Sitzung. Öffentliche Seiten und die Registrierung bleiben erreichbar; Netzwerk- und Serverfehler bieten einen erneuten Versuch.
- Passwortänderung mit alter Passwortprüfung
- E-Mail muss eindeutig sein
- Daten werden sicher gespeichert (Passwort gehasht)

### 👤 Benutzerprofil

- Anzeigen & Bearbeiten von Benutzerdaten (Name, Adresse, Kontakt)
- Angemeldete Nutzer verwalten Profil-Keywords im Menü „Keywords“ als Chips: Über Plus und Bestätigen lassen sich Wörter hinzufügen, über das X entfernen und über den Griff sortieren. Jede Änderung wird sofort über `PUT /me/keywords` gespeichert (maximal 20, kleingeschrieben). Einzelne Keywords beginnen mit einem Buchstaben oder einer Zahl und enthalten keine Leerzeichen; danach sind Buchstaben, Zahlen, `+`, `#`, Punkt und Bindestrich erlaubt (je 100, insgesamt 500 Zeichen). Ungültige Eingaben werden geprüft und bleiben erhalten; Serverfehler werden angezeigt.
- Unter „Lebenslauf“ (`/career`) Stationen in Schule, Studium, Arbeit und Weiterbildung verwalten. Profil und Registrierung enthalten kein Biografie-Freitextfeld; gespeicherter Biografie-Freitext bleibt beim Speichern des Profils erhalten.
- Career-Anfragen binden die vom Server geprüfte Benutzerkennung über `X-Expected-Login-Id`; empfangene Sitzungswechsel löschen private Daten und lösen eine erneute Identitätsprüfung aus. Ein erfolgreicher Logout führt zur Login-Seite.
- Beim Löschen eines Karriereeintrags wird, sofern vorhanden, zusätzlich die geprüfte Sitzungskennung über `X-Expected-Session-Id` übermittelt.
- Im Karriere-Editor erscheinen gespeicherte Bilder als Miniaturen; Dateiauswahl, Reihenfolge und Löschen bleiben bis zum Speichern vorgemerkt. Bildabrufe sind an die überprüfte Sitzung gebunden.
- Fokus löst keine Sitzungsprüfung oder erneute Dateiabrufe aus. Verlorene Tab-Signale oder Sitzungsänderungen außerhalb der App werden dadurch nicht erkannt; bereits angezeigte Daten können bis zur nächsten Prüfung sichtbar bleiben.
- Für den Karriere-Editor ist zusätzlich eine gültige Sitzungskennung erforderlich. Fehlt sie bei einer älteren Sitzung, bitte abmelden und erneut anmelden; bestehende Anhänge werden nur beim Bearbeiten eines vorhandenen Eintrags geladen.
- Schreibzugriffe von Karriere-Entwürfen senden die ursprüngliche Sitzungs-ID als `X-Expected-Session-Id`; stimmt der mitgesendete Wert nicht mit der verifizierten Sitzung überein, antwortet der Server mit HTTP 409. Ohne den optionalen Header entfällt dieser Vergleich.
- Wenn Web Locks verfügbar sind, kann ein empfangener abgebrochener An- oder Abmeldevorgang im sichtbaren Tab erkannt und die Sitzung vor der Anzeige privater Inhalte erneut geprüft werden. Ohne Web Locks bleibt ein unvollständig signalisierter Vorgang bis zum Neuladen gesperrt.
- Für An- und Abmeldung ist eine sichere Zufallsquelle erforderlich. Ist sie nicht verfügbar, wird die Anfrage nicht gesendet; nach einem fehlgeschlagenen Abmeldeversuch warnt die aktuelle Seite, dass die Sitzung noch aktiv sein kann, und ermöglicht einen erneuten Versuch.
- Ist keine sichere Zufallsquelle verfügbar, sendet die App über BroadcastChannel und Storage ein festes, nicht geheimes Sperrsignal: Empfangende Tabs verbergen private Inhalte bis zum Neuladen und erneuter Prüfung. Sind beide Übertragungswege nicht verfügbar, können andere Tabs nicht benachrichtigt werden; es wird keine Authentifizierungsanfrage gesendet und deren bestehende Sitzung bleibt unverändert.
- An- und Abmeldung werden auch bei vorhandener sicherer Zufallsquelle blockiert, wenn keiner der beiden Übertragungswege das Startsignal annimmt. Die Übertragung erfolgt nach bestem Bemühen (best effort): Ein erfolgreicher Aufruf zeigt Verfügbarkeit an, ist aber keine Empfangsbestätigung und garantiert keine Zustellung an jeden Tab.
- Ein vorhandenes Profilfoto lässt sich per Klick oder Tastatur in einer vergrößerten Ansicht öffnen und mit Escape oder der Schließen-Schaltfläche schließen.
- Zugangsdaten (Loginname, Passwort, E-Mail) separat änderbar
- Bei Passwortänderung: altes Passwort erforderlich

### 📄 Resümees

- Erstellung neuer Lebensläufe
- Status-Tracking jeder Bewerbung (z. B. "erstellt", "gesendet", "gelesen", "abgelehnt")
- Historie sichtbar je Bewerbung

### 🤖 KI-API

- `POST /ai/complete` erfordert eine Anmeldung per JWT-HttpOnly-Cookie und JSON
  `{"prompt":"…"}` (1–20.000 Zeichen). Erfolg: HTTP 200 mit
  `{"success":true,"content":"…"}`; ungültige Eingaben liefern 400, fehlende
  Anmeldung 401, nicht verfügbare Konfiguration 503 und Providerfehler 502
  (jeweils JSON mit `success:false` und `error`).
- Für KI-Anfragen gibt es keinen separaten AI-Consent-Schalter. Die vorhandene
  Einwilligung erfasst Analytics und ist kein KI-Consent.
- `GET /ai/health` meldet die lokale Konfigurationsbereitschaft als
  `{"success":true,"available":true|false}`; bei fehlender/ungültiger Konfiguration
  wird HTTP 503 mit `available:false` zurückgegeben. Es wird kein Provider-Aufruf
  ausgeführt.

### 🌐 Internationalisierung

- Mehrsprachigkeit vorbereitet (Deutsch/Englisch)
- Verwendung von `t('key')` für alle Texte
- Native Sprachauswahl für Deutsch und Englisch

### 🍪 Einwilligung & Rechtliches

- Cookie-Banner beim ersten Besuch („Alle akzeptieren" / „Nur notwendige" / „Einstellungen")
- Einwilligung wird nur gespeichert (localStorage `consent.v1`), notwendige Cookies immer aktiv;
  die Analyse-Events selbst folgen mit dem Analytics-Dashboard `/stats` (Backlog L-15/L-16)
- Öffentliche Datenschutzerklärung unter `/privacy` und Impressum unter `/impressum`
- Links im „Über"-Dialog – beide Rechtsseiten ohne Login erreichbar, Texte platzhalterbasiert in `de` + `en`
- Serverseitige Einwilligung für Angemeldete (Tabelle `user_consent`): Abgleich mit dem
  localStorage beim Start und nach dem Login; Widerruf folgt mit `/stats` (L-16)
  (Historie bleibt auf dem Server, Banner erscheint erneut)

## 📂 Projektstruktur (Auszug)

```
project/
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── services/
│   │   └── i18n/           # Lokalisierung mit react-i18next
├── backend-php/           # Slim 4 PHP-API (einziges Backend, S-09: Node-`backend/` entfernt)
│   ├── src/
│   │   ├── Routes/         # API-Routen (api.php)
│   │   ├── Controllers/
│   │   ├── Services/
│   │   └── Middleware/
│   └── tests/              # PHPUnit
```

## 🌐 Internationalisierung (i18n)

Verwendung von `react-i18next`. Beispiel:

```tsx
import { useTranslation } from 'react-i18next';

const Component = () => {
  const { t } = useTranslation();

  return <h1>{t('welcome_message')}</h1>;
};
```

### Beispiel: `de.json`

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

### Beispiel: `en.json`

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

**Aktueller Stand (Demo-Pipeline):**

- **Frontend:** Vercel — native Git-Integration (Root Directory `frontend`, Build `npm run build`);
  `frontend/vercel.json` leitet `/api/*` same-origin an das Render-Backend weiter
  (sonst wird das Login-Cookie als Cross-Site-Cookie nicht mitgesendet) und liefert
  SPA-Deep-Links (`/reset-password`, `/profile`) über einen Fallback aus
- **Backend (Demo):** Render free, Blueprint `render.yaml`, Branch `main`
  (Docker, `backend-php/Dockerfile`, Health-Check `/health`)
- **Datenbank (Demo):** TiDB Cloud Starter (free, Frankfurt, TLS), Schema aus `db/schema.sql`
  (frische Installationen/CI = `db/schema.sql`, Updates = `db/migrations/NNN_*.sql`)
- **Migrationen:** manuell anwenden, danach `/health` und `/db-check` prüfen:
  - `db/migrations/001_user_consent.sql` (S-03, Tabelle `user_consent`):
    `mysql -h <host> -P <port> -u <user> -p <db> < db/migrations/001_user_consent.sql`
  - `db/migrations/002_audit_log.sql` (S-08, Tabelle `audit_log`, IP nur als
    SHA-256-Hash gespeichert – GDPR; Env `AUDIT_IP_PEPPER` in Prod setzen):
    `mysql -h <host> -P <port> -u <user> -p <db> < db/migrations/002_audit_log.sql`
  - `db/migrations/010_performance_indexes.sql` (S-05, Index `authentification.loginname`
    sowie Prüfung/Nachziehen der FK-Indizes `resumes(ref)`, `history(resumeid)`, `companies(ref)`):
    `mysql -h <host> -P <port> -u <user> -p <db> < db/migrations/010_performance_indexes.sql`
  - `db/migrations/011_user_photo.sql` (SCRUM-36, nullable MEDIUMBLOB-Spalte `users.photo` für Profilfotos; Upload-Limit 5 MB):
    `mysql -h <host> -P <port> -u <user> -p <db> < db/migrations/011_user_photo.sql`
  - `db/migrations/012_career_entries.sql` (SCRUM-37, private Lebenslauf-Stationen; einmalig nach 011):
    `mysql -h <host> -P <port> -u <user> -p <db> < db/migrations/012_career_entries.sql`
  - `db/migrations/013_user_skills.sql` (SCRUM-91, Kompetenzen mit Level 1–5 und Sortierreihenfolge; nach 012):
    `mysql -h <host> -P <port> -u <user> -p <db> < db/migrations/013_user_skills.sql`
    MySQL/TiDB erzwingt eindeutige Kompetenznamen je `userid` über `utf8mb4_unicode_ci` (Unicode-Collation, nicht bytegenaues Unicode-casefolding). SQLite-Tests nutzen `NOCASE`, das nur ASCII case-insensitiv behandelt; Unicode-Äquivalenz muss in MySQL/TiDB-Tests/Reviews bewertet werden. Gleichzeitige Duplikat-Inserts werden durch den Unique-Key abgewiesen. Reihenfolge ist nicht eindeutig: gleiche `display_order`-Werte sind erlaubt und werden stabil mit `id` aufgelöst.
  - `db/migrations/014_skill_lists.sql` (SCRUM-118, Kategorien, Skill-Listen und Einträge; nach 013):
    `mysql -h <host> -P <port> -u <user> -p <db> < db/migrations/014_skill_lists.sql`
    Die Migration ergänzt `skill_lists`/`skill_items` und erhält `user_skills` unverändert.
    Rollout von 013 sowie vorhandene Daten sind nicht verifiziert; vor Anwendung müssen DevOps
    je Zielumgebung den Migrationsstand und Bestand prüfen. Keine Tabellenablösung oder Daten-
    migration ohne verifizierte Datenfreiheit/Sicherung und ausdrückliche Freigabe.
  - `db/migrations/015_skill_level_preferences.sql` (SCRUM-118, persistente Level-Anzeige je Nutzer und Kategorie; nach 014):
    `mysql -h <host> -P <port> -u <user> -p <db> < db/migrations/015_skill_level_preferences.sql`
    `skill_level_preferences` speichert genau eine Boolean-Einstellung je Nutzer und fester Kategorie. Fehlende Zeile bedeutet Standard „anzeigen“ für Professional/Technical/Soft/Languages und „nicht anzeigen“ für Other; Backend materialisiert bzw. aktualisiert diese Werte. Level-Werte bleiben fachlich backend-validiert: Skills verwenden `basic`, `intermediate`, `advanced`, `expert`; Languages `A1`–`C2` oder `native`; Other hat kein Level. Listentitel sind nur für Technical zulässig. Die bestehende `skill_items.show_level`-Spalte aus 014 bleibt aus Kompatibilitätsgründen bestehen, ist aber nicht mehr maßgeblich.
    Vor manueller Anwendung MySQL-/TiDB-Kompatibilität und Migrationsstand jeder Zielumgebung prüfen; DevOps koordiniert den Rollout. Diese Dokumentation behauptet keinen erfolgten Rollout.
    - `db/migrations/016_user_keywords.sql` (SCRUM-39, `users.keywords VARCHAR(500) NULL`; maximal 20 kommagetrennte Kleinbuchstaben-Keywords):
      `mysql -h <host> -P <port> -u <user> -p <db> < db/migrations/016_user_keywords.sql`
  - `db/migrations/017_career_entry_files.sql` (SCRUM-41, geordnete BLOB-Dateien an Ausbildungs-/Berufseinträgen, maximal 5 MB je Datei; nach 012):
    `mysql -h <host> -P <port> -u <user> -p <db> < db/migrations/017_career_entry_files.sql`
    Jede Datei referenziert genau einen Eintrag mit zusammengesetztem Owner-FK; Eintragslöschung entfernt Dateien per Cascade. Die `revision`-Spalte wird bei Datei-Neusortierung als aktive optimistische Konfliktprüfung verwendet. Die gemeinsame Upload-Quota von 50 MiB je Nutzer wird für Foto, Dokumente und Karriere-Dateien serverseitig geprüft; Karriere-Dateien sind BLOBs. Agent 7 prüft Migrationsstand und MySQL/TiDB-Kompatibilität vor Rollout; Anwendung hier nicht behauptet.

- `db/migrations/018_titles.sql` (SCRUM-40, Lookup `titles` und `users.title`, Standard-ID `0` = kein Titel):
  `mysql -h <host> -P <port> -u <user> -p <db> < db/migrations/018_titles.sql`
  Enthält Prefix-/Suffix-Titel gemäß H-26. Vor Anwendung Migrationsstand und MySQL/TiDB-Kompatibilität prüfen; Agent 7 koordiniert den Rollout. Eine Anwendung wird hier nicht behauptet.

- **Produktion:** `api.itprofi-4u.de` läuft separat und wird später angebunden

### Biografie-API (SCRUM-37)

- Authentifizierte private Stationen: `{type}` ist `education` oder `experience`. `GET /me/{type}` liefert `200 {"success":true,"entries":[...]}`; `POST /me/{type}` liefert `201 {"success":true,"entry":{...}}`. `GET` bzw. `PUT /me/{type}/{id}` liefert `200 {"success":true,"entry":{...}}`; `DELETE` auf denselben Pfad liefert `200 {"success":true}`. Listen sind nach `start_date` und danach `id` absteigend sortiert.
- POST und PUT erwarten ein vollständiges JSON-Objekt: `category`, `start_date`, optional `end_date` (`null` oder weggelassen für laufend), bei education `institution`, `field_of_study`, `qualification`, bei experience `employer`, `position`, `responsibilities`. Für `education` sind `Schule`, `Studium` und `Weiterbildung` erlaubt, für `experience` nur `Arbeit`. Textfelder sind nichtleer; außer `responsibilities` höchstens 255 Unicode-Zeichen, `responsibilities` höchstens 65535 UTF-8-Bytes. Daten sind echte Kalenderdaten `YYYY-MM-DD` (Jahr 1000–9999); Ende ≥ Anfang. Antworten enthalten `id`, Kategorie, Daten und die jeweiligen Textfelder, kein `userid`.
- Eigentümer wird aus dem JWT-Login abgeleitet; Client-`userid` wird ignoriert. Ungültige Eingaben ergeben `400`, fehlende/ungültige Authentifizierung `401`, fremde oder fehlende Stationen `404`, jeweils JSON `{"success":false,"error":"..."}`. Löschung des Users löscht dessen Stationen. `resumes`/`history` betreffen Bewerbungen, nicht Lebenslaufstationen.
- Die UI bietet über „Lebenslauf“ (`/career`) separate Listen sowie das Anlegen, Bearbeiten und Löschen von Stationen in Schule, Studium, Arbeit und Weiterbildung. Der Playwright-CRUD-Test verwendet gemockte API-Antworten.

**Lokale Entwicklung:**

- Backend: Docroot `backend-php/` (Root-`index.php` leitet auf `public/index.php` weiter),
  DB-Konfig aus `config/dev.json`, Env-Variablen haben Vorrang
- Frontend: `npm run dev` (siehe `frontend/.env.development`)

## 📊 Code-Qualität (SonarQube Cloud)

- **Projekt:** [dit-nal-galerie_resume-management](https://sonarcloud.io/dashboard?id=dit-nal-galerie_resume-management)
  (Organisation `dit-nal-galerie`, Free-Plan)
- **CI-Analyse:** Der Job `sonar` in `.github/workflows/test.yml` scannt bei jedem Push auf
  `main` und bei PRs nach `main` und importiert die Test-Coverage-Reports
- **Coverage-Quellen:** PHPUnit mit Clover (`backend-php`, Treiber pcov) und Jest mit LCOV
  (`frontend`); Report-Ausgabe in `coverage/` (gitignore)
- **Automatische Analyse** von SonarQube Cloud ist deaktiviert, damit nur die
  CI-Analyse mit Coverage läuft

## ⚠️ Hinweise für Entwicklung

- Die KI wird ausschließlich vom PHP-Backend angesprochen. `AI_BASE_URL`,
  `AI_ALLOWED_HOSTS` (kommagetrennte, exakte Hostnamen-Allowlist),
  `AI_API_KEY`, `AI_MODEL` und `AI_TIMEOUT_SECONDS` sind Backend-Konfiguration
  (Timeout: 1–120 Sekunden, Standard 30); gesetzte Umgebungsvariablen überschreiben
  `config/{APP_ENV}.json`. Lokal Zugangsdaten nur in einer nicht versionierten,
  ignorierten Konfiguration wie `config/ki.json` oder in der lokalen Umgebung
  hinterlegen. Niemals Schlüssel in Frontend-Variablen (`VITE_*`), Quellcode,
  README, Logs oder Git speichern. In Produktion den Schlüssel ausschließlich als
  geschütztes Backend-Secret im Deployment-Umfeld konfigurieren und Zugriffe darauf
  beschränken. `AI_BASE_URL` wird nur akzeptiert, wenn sein Host exakt in
  `AI_ALLOWED_HOSTS` steht und öffentliche DNS-Adressen verwendet; private,
  Loopback-, Link-Local- und reservierte Adressen sind gesperrt. Redirects werden
  nicht verfolgt. Es gibt keinen separaten AI-Consent; die vorhandene
  Analytics-Einwilligung autorisiert keine KI-Anfrage.
- `loginid` und `authentification`-Tabelle beachten (Login-Daten getrennt)
- `changeAccessData` verwendet zwei Tabellen: `users` + `authentification`
- Bei `updateUser`: Wenn `loginid > 0`, wird nur `users` aktualisiert
- `useTranslate()` sollte für alle Texte eingebaut werden
- Jede neue Feature braucht Unit-Tests + E2E-Tests (siehe Skill `development`)
- Playwright-Argumente werden durchgereicht: `npm run test:e2e -- layout.spec.ts --workers=1`
  für den Layouttest, `npm run test:e2e -- --workers=1` für die gesamte Suite. Falls
  eine PowerShell-Umgebung Optionen verschluckt, denselben Befehl mit `cmd /c "..."` ausführen.
- Mit `E2E_PORT=3100` läuft Playwright auf einem isolierten Vite-Port.
- `node frontend/tests/diagnostics/career-session.cjs` prüft Karriere-Speichern,
  Session-Header, 401-Anmeldung und die Breiten 375/768 isoliert mit gemockter API
  auf den lokalen Ports 49218/49219; es wird keine Datenbank benötigt.
- Schema-Änderungen: Update-Skript in `db/migrations/` **und** Ergänzung des
  Install-Skripts `db/schema.sql`

## ✅ ToDos

- [ ] Alle Texte mit `t('key')` ersetzen
- [ ] Spracheinstellungen im UI auswählbar machen
- [ ] Tests für Passwort-Validierung einfügen
- [x] Deployment vorbereiten (Frontend & Backend) — Demo-Pipeline Render + Vercel steht

---

Mit diesem System behalten Nutzer den kompletten Bewerbungsprozess im Blick – von der Erstellung bis zur finalen Entscheidung.

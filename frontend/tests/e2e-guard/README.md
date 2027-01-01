# Guarded E2E / Geschützte E2E

## Deutsch

Dies ist eine **Risikoreduktion, keine Sandbox**. Keine Datenbank und kein
Backend starten. Der Runner kopiert die vorhandenen Specs temporär auf gleicher
Verzeichnistiefe und ersetzt dort den Playwright-Testimport durch eine automatische
Guard-Fixture; bestehende Dateien und deren Diff bleiben unverändert.

1. Dependencies und Chromium müssen bereits installiert sein. Änderungen und
   insbesondere Test-Routen vor dem Start prüfen; nur vertrauenswürdigen Code ausführen.
2. Sicherstellen, dass `localhost:43179` frei ist. Optional in PowerShell einen
   anderen dedizierten Port setzen: `$env:GUARDED_E2E_PORT='43180'`.
3. Vom Repository-Root: `node frontend/tests/e2e-guard/run.cjs` (optional
   Playwright-Argumente anhängen, z. B. `career.spec.ts`). Nicht den normalen
   E2E-Befehl verwenden: der nutzt ggf. Port 3000 und ein reales Backend.
4. Bei einer Guard-Fehlermeldung fehlende Mocks ergänzen und erneut prüfen;
   nicht als erfolgreichen Test werten. Der Prozess muss mit Exit-Code 0 enden.

Playwright startet den eigenen Vite-Prozess mit `--strictPort`, verbietet
Server-Reuse und beendet seine gestarteten Prozesse. Eine bereits belegte
Adresse führt zum Abbruch; es erfolgt keine unabhängige PID-/Socket-Validierung
nach Start (Start-Race bleibt möglich). Keine fremden Prozesse beenden.
`E2E_PORT` wird für `support.ts` passend gesetzt und `VITE_API_URL_PHP` auf
`http://guarded-api.invalid` überschrieben, nicht auf `localhost:8888`.
Service Worker sind gesperrt. Die Context-Route ist vor der ersten Navigation
registriert und gilt auch für Popups. Nicht gemockte externe Requests und
same-origin fetch/xhr werden abgebrochen und verursachen einen Testfehler.
Vite-HMR-WebSocket auf dem eigenen Origin ist ausgenommen; andere über
Playwright erfasste WebSockets werden gesperrt und gemeldet.

Grenzen: `page.route` hat Vorrang vor `context.route`; `route.continue()`,
`route.fetch()`, später registrierte Context-Routen und explizit erzeugte
Browser-Kontexte können den Guard umgehen. Der Runner passt die bestehende
Catch-all-Route in `profile-skills.spec.ts` in der Kopie so an, dass sie
blockierte Requests an den Guard weiterreicht; spätere Teständerungen müssen
überprüft werden. Playwright-APIRequestContext, Node, Vite, Plugins, Child-
Prozesse, Browser-Protokolle außerhalb der Route-Abdeckung, DNS und lokale
Dateizugriffe sind nicht isoliert. Auch erlaubte GET-Dokument-/Asset-Requests
und der HMR-Socket sind keine allgemeine Sicherheitsgrenze. Nicht gegen
unvertrauenswürdige Tests oder Code ausführen. Fehlerhafte/abgebrochene
Runner können temporäre `.guarded-e2e-*`-Ordner hinterlassen; deren Inhalt
vor manueller Entfernung prüfen.

Offline-Unit-Tests ohne Server: `node --test frontend/tests/e2e-guard/policy.test.cjs`.

## English

This reduces risk; it is **not a sandbox**. Do not start a database or backend.
The runner copies existing specs temporarily at the same directory depth and
replaces their Playwright test import with an automatic guard fixture; existing
files and their diffs remain unchanged.

1. Dependencies and Chromium must already be installed. Review changes and test
   routes first; run trusted code only.
2. Ensure `localhost:43179` is free. Optionally select a dedicated port in
   PowerShell: `$env:GUARDED_E2E_PORT='43180'`.
3. From the repository root run `node frontend/tests/e2e-guard/run.cjs`, with
   optional Playwright arguments such as `career.spec.ts`. Do not use the normal
   E2E command: it may use port 3000 and a real backend.
4. Treat any guard failure as a failure and review missing mocks. Require exit 0.

Playwright starts its own Vite with `--strictPort`, never reuses a server and
cleans up processes it starts. An occupied address causes failure; there is no
independent post-start PID/socket ownership verification (a startup race remains).
Do not terminate unrelated processes. The runner sets `E2E_PORT` for `support.ts`
and overrides `VITE_API_URL_PHP` to `http://guarded-api.invalid`, not
`localhost:8888`. Service workers are blocked. The context guard is installed
before navigation and includes popups. Unmocked external requests and same-origin
fetch/xhr are aborted and fail the test. The Vite HMR WebSocket on the local
origin is allowed; other Playwright-intercepted WebSockets are blocked and reported.

Limits: `page.route` takes precedence over `context.route`; `route.continue()`,
`route.fetch()`, later context routes, and explicitly created browser contexts
can bypass the guard. The runner adapts the existing `profile-skills.spec.ts`
catch-all in the temporary copy so blocked requests reach the guard; review future
test changes. Playwright APIRequestContext, Node, Vite, plugins, child processes,
browser protocols outside route coverage, DNS and local filesystem access are not
isolated. Allowed GET documents/assets and the HMR socket are not a security
boundary. Do not run untrusted tests or code. Interrupted runners may leave
`.guarded-e2e-*` directories; inspect them before manual removal.

Offline unit tests without a server: `node --test frontend/tests/e2e-guard/policy.test.cjs`.

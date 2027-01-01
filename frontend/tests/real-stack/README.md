# Real-stack career and skills test

The isolated harness registers a run-scoped account and tests education attachments
and the browser experience create/delete flow and education deletion. Test-only,
read-only SQL checks verify the marker and created ID independently of the application API
before and after each deletion, and the UI checks the empty state without reloading.
The education check also verifies the exact uploaded PDF row and BLOB length before
deletion and its absence afterward, without inspecting other user documents.
It requires the configured local `bewerbungs_test` database and matching server
UUID; the router checks these on every request. Test accounts are retained.
The created education and experience entries are deleted through the UI.
The Skills flow creates one `other` list and a marker-named item through the UI,
checks its unique ID with read-only SQL, deletes it in the UI and verifies both
SQL absence and the empty list without a reload. The empty list remains with the
test account. The router permits only the exact run-scoped payload and rechecks
account, list ownership and item marker before mutations.

Der isolierte Test registriert ein laufbezogenes Konto und prüft Bildungsanhänge
sowie das Erstellen und Löschen einer Berufserfahrung und das Löschen des Schuleintrags
im Browser. Separate, rein lesende SQL-Prüfungen kontrollieren Marker und ID vor und
nach dem Löschen unabhängig von der Anwendungs-API; der Leerzustand wird ohne Neuladen geprüft.
Beim Schuleintrag wird zusätzlich die konkrete hochgeladene PDF-Zeile samt BLOB-Länge
vorher und ihre Abwesenheit danach geprüft, ohne andere Nutzerdokumente abzufragen.
Der Router prüft bei jeder Anfrage die konfigurierte lokale Datenbank
`bewerbungs_test` und die Server-UUID. Testkonten bleiben bestehen; die angelegten
Bildungs- und Berufseinträge werden über die Oberfläche gelöscht.
Der Skills-Ablauf erstellt über die Oberfläche eine Liste der Kategorie `other`
und einen Eintrag mit dem Laufmarker. Eine lesende SQL-Abfrage prüft vor und nach
dem Löschen die eindeutige ID; die leere Liste wird ohne Neuladen geprüft und
bleibt beim Testkonto bestehen. Der Router begrenzt Schreibzugriffe auf den
exakten Test-Payload und prüft Konto, Listenbesitz und Eintragsmarker erneut.

## Profile keywords / Profil-Schlüsselwörter

Run separately with `npx playwright test -c frontend/playwright.real-stack-keywords.config.ts`
and the same guarded environment. A fresh run account is registered; UI login and
adding its unique marker exercise the real PUT. Read-only SQL scoped to the JWT
account verifies persistence before and after reload. The account and keyword remain.
The guard permits only the exact marker payload on an initially empty, marked account.

Separater Aufruf: `npx playwright test -c frontend/playwright.real-stack-keywords.config.ts`
mit derselben abgesicherten Umgebung. Ein frisches Testkonto meldet sich über die
Oberfläche an und fügt seinen eindeutigen Marker per echtem PUT hinzu. Eine auf
das JWT-Konto begrenzte lesende SQL-Abfrage prüft die Speicherung vor und nach dem
Neuladen. Konto und Schlüsselwort bleiben bestehen. Der Guard erlaubt nur den
exakten Marker-Payload bei einem zunächst leeren, markierten Konto.

-- SQLite-Variante der Tabellen für PHPUnit (SQLite in-memory).
-- Von den Service-Tests per file_get_contents() geladen.
-- MySQL-Pendant: db/schema.sql, Migrationen: db/migrations/001_user_consent.sql,
--                db/migrations/002_audit_log.sql,
--                db/migrations/010_performance_indexes.sql
--                db/migrations/011_user_photo.sql

CREATE TABLE IF NOT EXISTS user_consent (
    loginid INTEGER PRIMARY KEY NOT NULL, -- = authentification.id (loginid aus JWT)
    necessary INTEGER NOT NULL DEFAULT 1, -- Notwendige Cookies - immer 1
    analytics INTEGER NOT NULL DEFAULT 0, -- Analyse nur mit Einwilligung
    decided_at TEXT DEFAULT NULL, -- Zeitpunkt der letzten Entscheidung
    withdrawn_at TEXT DEFAULT NULL, -- Zeitpunkt des Widerrufs (NULL = aktiv)
    version INTEGER NOT NULL DEFAULT 1 -- Schema-Version (consent.v1)
);

-- S-05 (010_performance_indexes.sql): Login/Passwort-Reset suchen per
-- WHERE loginname = ... - hier das SQLite-Pendant des MySQL-Indizes.
-- Die uebrigen Tabellen (resumes, history, companies) werden je Testdatei
-- angelegt; ihre FK-Indizes entstehen in MySQL automatisch, in SQLite
-- sind sie fuer die Test-Queries nicht erforderlich.
CREATE TABLE IF NOT EXISTS authentification (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    loginname VARCHAR(40) NOT NULL,
    password VARCHAR(255) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_authentification_loginname
    ON authentification (loginname);

-- S-36 (011_user_photo.sql): Profilfoto als optionaler BLOB.
CREATE TABLE IF NOT EXISTS users (
    userid INTEGER PRIMARY KEY AUTOINCREMENT,
    loginid INTEGER NOT NULL,
    photo BLOB DEFAULT NULL
);

-- S-08 (002_audit_log.sql): Audit-Log – SQLite-Pendant (JSON → TEXT,
-- TIMESTAMP → TEXT DEFAULT CURRENT_TIMESTAMP). Fremdschlüssel auf
-- authentification(id) mit ON DELETE SET NULL wie in der MySQL-Variante.
CREATE TABLE IF NOT EXISTS audit_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    loginid INTEGER, -- = authentification.id; NULL = unbekannter Nutzer (z.B. Fehlversuch)
    action VARCHAR(50) NOT NULL, -- login | logout | password_change | consent_grant | consent_withdraw | status_change
    ip_hash CHAR(64), -- SHA-256(ip + AUDIT_IP_PEPPER) – nur Hash, niemals Klartext-IP (GDPR)
    user_agent VARCHAR(255), -- User-Agent, gekuerzt auf 255 Zeichen
    meta TEXT, -- nur allowlist-gefilterte Meta-Daten, keine PII
    created_at TEXT DEFAULT CURRENT_TIMESTAMP, -- Zeitpunkt des Ereignisses
    FOREIGN KEY (loginid) REFERENCES authentification (id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_audit_log_action_created
    ON audit_log (action, created_at);

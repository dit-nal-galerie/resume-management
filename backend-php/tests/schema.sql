-- SQLite-Variante der Tabellen für PHPUnit (SQLite in-memory).
-- Von den Service-Tests per file_get_contents() geladen.
-- MySQL-Pendant: db/schema.sql, Migration: db/migrations/001_user_consent.sql,
--                db/migrations/010_performance_indexes.sql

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

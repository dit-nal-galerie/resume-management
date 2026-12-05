-- SQLite-Variante der Tabellen für PHPUnit (SQLite in-memory).
-- Von den Service-Tests per file_get_contents() geladen.
-- MySQL-Pendant: db/schema.sql, Migration: db/migrations/001_user_consent.sql

CREATE TABLE IF NOT EXISTS user_consent (
    loginid INTEGER PRIMARY KEY NOT NULL, -- = authentification.id (loginid aus JWT)
    necessary INTEGER NOT NULL DEFAULT 1, -- Notwendige Cookies - immer 1
    analytics INTEGER NOT NULL DEFAULT 0, -- Analyse nur mit Einwilligung
    decided_at TEXT DEFAULT NULL, -- Zeitpunkt der letzten Entscheidung
    withdrawn_at TEXT DEFAULT NULL, -- Zeitpunkt des Widerrufs (NULL = aktiv)
    version INTEGER NOT NULL DEFAULT 1 -- Schema-Version (consent.v1)
);

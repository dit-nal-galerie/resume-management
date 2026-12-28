-- Datum: 2026-12-27
-- Zweck: Speicher fuer bis zu 20 kommaseparierte, kleingeschriebene
-- Nutzer-Keywords ergänzen.
-- Betroffene Tabelle: users
ALTER TABLE users
    ADD COLUMN keywords VARCHAR(500) NULL;

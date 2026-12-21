-- 011_user_photo.sql
-- Datum: 2026-12-20
-- Zweck: Foto-Profilbild als nullable MEDIUMBLOB speichern (max. Upload 5 MB;
--        keine Bio- oder Keywords-Spalten). MEDIUMBLOB bietet ausreichend
--        Kapazitaet fuer Dateien bis 5 MB; die Upload-Validierung setzt das Limit.
-- Betroffene Tabellen: users

ALTER TABLE users
    ADD COLUMN photo MEDIUMBLOB NULL;

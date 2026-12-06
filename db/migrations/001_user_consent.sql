-- 001_user_consent.sql
-- Datum: 2026-12-05
-- Zweck: Serverseitige Speicherung der Cookie-Einwilligung (S-03, ADR-10).
--        Angemeldete Nutzer synchronisieren ihre Entscheidung aus localStorage
--        mit dieser Tabelle; ein Widerruf bleibt als Historie erhalten
--        (withdrawn_at gesetzt), analytics wird auf 0 gesetzt.
-- Betroffene Tabellen: user_consent (neu)

CREATE TABLE IF NOT EXISTS user_consent (
    loginid INT NOT NULL COMMENT 'PK = authentification.id (loginid aus JWT)',
    necessary TINYINT(1) NOT NULL DEFAULT 1 COMMENT 'Notwendige Cookies - immer TRUE',
    analytics TINYINT(1) NOT NULL DEFAULT 0 COMMENT 'Analyse-Cookies nur mit Einwilligung',
    decided_at TIMESTAMP NULL DEFAULT NULL COMMENT 'Zeitpunkt der letzten Einwilligungsentscheidung',
    withdrawn_at TIMESTAMP NULL DEFAULT NULL COMMENT 'Zeitpunkt des Widerrufs (NULL = aktiv)',
    version INT NOT NULL DEFAULT 1 COMMENT 'Schema-Version der Einwilligung (consent.v1)',
    PRIMARY KEY (loginid),
    CONSTRAINT fk_user_consent_loginid FOREIGN KEY (loginid)
        REFERENCES authentification (id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_general_ci;

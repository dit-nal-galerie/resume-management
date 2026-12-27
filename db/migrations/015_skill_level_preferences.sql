-- Datum: 2026-12-26
-- Zweck: Persistente Level-Anzeige pro Nutzer und Skill-Kategorie (SCRUM-118).
-- Betroffene Tabellen: skill_level_preferences.
-- 014 bleibt unveraendert; insbesondere wird keine bestehende Tabelle geloescht.
CREATE TABLE IF NOT EXISTS skill_level_preferences (
    userid INT NOT NULL,
    category ENUM('professional', 'technical', 'soft', 'languages', 'other') NOT NULL,
    show_level BOOLEAN NOT NULL,
    PRIMARY KEY (userid, category),
    CONSTRAINT fk_skill_level_preferences_user FOREIGN KEY (userid)
        REFERENCES users(userid) ON DELETE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

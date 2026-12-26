-- Datum: 2026-12-25
-- Zweck: Benutzerbezogene Kompetenzen mit Level und frei sortierbarer Reihenfolge.
-- Betroffene Tabellen: user_skills.
-- Die Eindeutigkeit wird je userid durch die MySQL-8-/TiDB-Collation
-- utf8mb4_unicode_ci abgesichert; die Datenbank-Constraint ist auch bei
-- konkurrierenden Inserts atomar. Diese Collation ist nicht bytegenau Unicode-
-- casefolding (z.B. sprach-/versionsabhaengige Sonderzeichenregeln).
CREATE TABLE IF NOT EXISTS user_skills (
    id INT AUTO_INCREMENT PRIMARY KEY,
    userid INT NOT NULL,
    skill_name VARCHAR(100) NOT NULL,
    level TINYINT UNSIGNED NOT NULL DEFAULT 1,
    display_order INT NOT NULL DEFAULT 0,
    CONSTRAINT chk_user_skills_level CHECK (level BETWEEN 1 AND 5),
    CONSTRAINT uq_user_skills_user_name UNIQUE (userid, skill_name),
    KEY idx_user_skills_user_order (userid, display_order, id),
    CONSTRAINT fk_user_skills_user FOREIGN KEY (userid)
        REFERENCES users(userid) ON DELETE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

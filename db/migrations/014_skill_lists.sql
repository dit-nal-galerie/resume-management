-- Datum: 2026-12-26
-- Zweck: Kategorien, Listen und einzelne Skills fuer SCRUM-118 bereitstellen.
-- Betroffene Tabellen: skill_lists, skill_items.
-- Absichtlich keine Tabellenloeschung: SQL-seitiger fail-closed Schutz ist
-- fuer MySQL 8/TiDB nicht ausreichend portable nachgewiesen. Vor einem separat
-- freigegebenen DROP muss Agent 7 das konkrete Ziel verifizieren, Existenz und
-- Zeilenbestand pruefen, Backup bestaetigen und die Freigabe dokumentieren.
CREATE TABLE IF NOT EXISTS skill_lists (
    id INT AUTO_INCREMENT PRIMARY KEY,
    userid INT NOT NULL,
    category ENUM('professional', 'technical', 'soft', 'languages', 'other') NOT NULL,
    title VARCHAR(255) NULL,
    display_order INT NOT NULL DEFAULT 0,
    UNIQUE KEY uq_skill_lists_id_user (id, userid),
    KEY idx_skill_lists_user_category_order (userid, category, display_order, id),
    CONSTRAINT fk_skill_lists_user FOREIGN KEY (userid)
        REFERENCES users(userid) ON DELETE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS skill_items (
    id INT AUTO_INCREMENT PRIMARY KEY,
    list_id INT NOT NULL,
    userid INT NOT NULL,
    name VARCHAR(100) NOT NULL,
    -- Backend supplies NFKC + Unicode case-folded UTF-8 bytes; exact key comparison is portable.
    name_key VARBINARY(400) NOT NULL,
    level VARCHAR(16) NULL,
    show_level BOOLEAN NOT NULL DEFAULT FALSE,
    display_order INT NOT NULL DEFAULT 0,
    CONSTRAINT chk_skill_items_name_key CHECK (OCTET_LENGTH(name_key) BETWEEN 1 AND 400),
    UNIQUE KEY uq_skill_items_user_name (userid, name_key),
    KEY idx_skill_items_list_order (list_id, display_order, id),
    CONSTRAINT fk_skill_items_list_owner FOREIGN KEY (list_id, userid)
        REFERENCES skill_lists(id, userid) ON DELETE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

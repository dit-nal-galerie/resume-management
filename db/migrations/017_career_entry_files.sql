-- Datum: 2026-12-29
-- Zweck: Mehrere geordnete BLOB-Dateien je Ausbildung oder Berufserfahrung,
--        mit Owner-passendem FK-Cascade und Revisionszaehler fuer spaetere Konfliktpruefung.
-- Betroffene Tabellen: user_education, user_experience, career_entry_files.
-- Voraussetzung: 012_career_entries.sql; rollout nur nach Pruefung durch Agent 7.

ALTER TABLE user_education
    ADD UNIQUE KEY uq_education_id_user (id, userid);

ALTER TABLE user_experience
    ADD UNIQUE KEY uq_experience_id_user (id, userid);

CREATE TABLE IF NOT EXISTS career_entry_files (
    id INT AUTO_INCREMENT PRIMARY KEY,
    userid INT NOT NULL,
    education_id INT NULL,
    experience_id INT NULL,
    file_name VARCHAR(255) NOT NULL,
    mime_type VARCHAR(127) NOT NULL,
    file_size INT UNSIGNED NOT NULL,
    display_order INT NOT NULL DEFAULT 0,
    revision INT UNSIGNED NOT NULL DEFAULT 1,
    content MEDIUMBLOB NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT chk_career_file_one_parent CHECK (
        (education_id IS NOT NULL AND experience_id IS NULL)
        OR (education_id IS NULL AND experience_id IS NOT NULL)
    ),
    CONSTRAINT chk_career_file_size CHECK (file_size BETWEEN 1 AND 5242880),
    CONSTRAINT fk_career_file_education_owner
        FOREIGN KEY (education_id, userid)
        REFERENCES user_education (id, userid) ON DELETE CASCADE,
    CONSTRAINT fk_career_file_experience_owner
        FOREIGN KEY (experience_id, userid)
        REFERENCES user_experience (id, userid) ON DELETE CASCADE,
    KEY idx_career_files_education_order (education_id, display_order, id),
    KEY idx_career_files_experience_order (experience_id, display_order, id),
    KEY idx_career_files_user (userid)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci;

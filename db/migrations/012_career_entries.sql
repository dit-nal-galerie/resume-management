-- Datum: 2026-12-24
-- Zweck: Private Lebenslauf-Eintraege (Schule, Studium, Arbeit, Weiterbildung).
-- Betroffene Tabellen: user_education, user_experience.
-- Diese Datei 012 war bislang nur in einem Preview-Worktree vorhanden und ist
-- keine Grundlage fuer die Annahme, dass ein Zielsystem sie angewendet hat.

CREATE TABLE IF NOT EXISTS user_education (
    id INT AUTO_INCREMENT PRIMARY KEY,
    userid INT NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE NULL,
    category ENUM('Schule', 'Studium', 'Weiterbildung') NOT NULL DEFAULT 'Studium',
    institution VARCHAR(255) NOT NULL,
    field_of_study VARCHAR(255) NOT NULL,
    qualification VARCHAR(255) NOT NULL,
    CONSTRAINT chk_education_period CHECK (end_date IS NULL OR end_date >= start_date),
    KEY idx_education_user_start (userid, start_date),
    FOREIGN KEY (userid) REFERENCES users(userid) ON DELETE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS user_experience (
    id INT AUTO_INCREMENT PRIMARY KEY,
    userid INT NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE NULL,
    category ENUM('Arbeit') NOT NULL DEFAULT 'Arbeit',
    employer VARCHAR(255) NOT NULL,
    position VARCHAR(255) NOT NULL,
    responsibilities TEXT NOT NULL,
    CONSTRAINT chk_experience_period CHECK (end_date IS NULL OR end_date >= start_date),
    KEY idx_experience_user_start (userid, start_date),
    FOREIGN KEY (userid) REFERENCES users(userid) ON DELETE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci;

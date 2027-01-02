-- Datum: 2027-01-01
-- Zweck: Akademische Titel als erweiterbare Lookup-Werte speichern und Profilen zuordnen.
-- Betroffene Tabellen: titles, users.
-- Voraussetzung: bestehende Profil-/Anrede-Schema; Rollout durch Agent 7 koordinieren.

CREATE TABLE IF NOT EXISTS titles (
    id INT PRIMARY KEY,
    value VARCHAR(40) NOT NULL,
    position ENUM('prefix', 'suffix') NOT NULL,
    UNIQUE KEY uq_titles_value_position (value, position)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

INSERT IGNORE INTO titles (id, value, position) VALUES
    (0, 'profile.title.none', 'prefix'),
    (1, 'profile.title.profDoctor', 'prefix'),
    (2, 'profile.title.professor', 'prefix'),
    (3, 'profile.title.doctor', 'prefix'),
    (4, 'profile.title.diplIng', 'prefix'),
    (5, 'profile.title.diplKfm', 'prefix'),
    (6, 'profile.title.diplJur', 'prefix'),
    (7, 'profile.title.mag', 'prefix'),
    (8, 'profile.title.llm', 'suffix'),
    (9, 'profile.title.mba', 'suffix'),
    (10, 'profile.title.msc', 'suffix'),
    (11, 'profile.title.ma', 'suffix');

ALTER TABLE users
    ADD COLUMN title INT NOT NULL DEFAULT 0,
    ADD CONSTRAINT fk_users_title FOREIGN KEY (title) REFERENCES titles(id);

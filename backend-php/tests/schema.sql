-- SQLite-Variante der Tabellen für PHPUnit (SQLite in-memory).
-- Von den Service-Tests per file_get_contents() geladen.
-- MySQL-Pendant: db/schema.sql, Migrationen: db/migrations/001_user_consent.sql,
--                db/migrations/002_audit_log.sql,
--                db/migrations/010_performance_indexes.sql
--                db/migrations/011_user_photo.sql
--                db/migrations/012_career_entries.sql

CREATE TABLE IF NOT EXISTS user_consent (
    loginid INTEGER PRIMARY KEY NOT NULL, -- = authentification.id (loginid aus JWT)
    necessary INTEGER NOT NULL DEFAULT 1, -- Notwendige Cookies - immer 1
    analytics INTEGER NOT NULL DEFAULT 0, -- Analyse nur mit Einwilligung
    decided_at TEXT DEFAULT NULL, -- Zeitpunkt der letzten Entscheidung
    withdrawn_at TEXT DEFAULT NULL, -- Zeitpunkt des Widerrufs (NULL = aktiv)
    version INTEGER NOT NULL DEFAULT 1 -- Schema-Version (consent.v1)
);

-- S-05 (010_performance_indexes.sql): Login/Passwort-Reset suchen per
-- WHERE loginname = ... - hier das SQLite-Pendant des MySQL-Indizes.
-- Die uebrigen Tabellen (resumes, history, companies) werden je Testdatei
-- angelegt; ihre FK-Indizes entstehen in MySQL automatisch, in SQLite
-- sind sie fuer die Test-Queries nicht erforderlich.
CREATE TABLE IF NOT EXISTS authentification (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    loginname VARCHAR(40) NOT NULL,
    password VARCHAR(255) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_authentification_loginname
    ON authentification (loginname);

-- SCRUM-40: akademische Titel; 0 bedeutet kein Titel.
CREATE TABLE IF NOT EXISTS titles (
    id INTEGER PRIMARY KEY,
    value TEXT NOT NULL,
    position TEXT NOT NULL CHECK (position IN ('prefix', 'suffix')),
    UNIQUE (value, position)
);
INSERT OR IGNORE INTO titles (id, value, position) VALUES
    (0, 'profile.title.none', 'prefix'), (1, 'profile.title.profDoctor', 'prefix'),
    (2, 'profile.title.professor', 'prefix'), (3, 'profile.title.doctor', 'prefix'),
    (4, 'profile.title.diplIng', 'prefix'), (5, 'profile.title.diplKfm', 'prefix'),
    (6, 'profile.title.diplJur', 'prefix'), (7, 'profile.title.mag', 'prefix'),
    (8, 'profile.title.llm', 'suffix'), (9, 'profile.title.mba', 'suffix'),
    (10, 'profile.title.msc', 'suffix'), (11, 'profile.title.ma', 'suffix');

-- S-36 (011_user_photo.sql): Profilfoto als optionaler BLOB.
-- SQLite TEXT speichert Unicode; MySQL utf8mb4/COLLATE wird hier nicht emuliert.
CREATE TABLE IF NOT EXISTS users (
    userid INTEGER PRIMARY KEY AUTOINCREMENT,
    loginid INTEGER NOT NULL,
    photo BLOB DEFAULT NULL,
    keywords VARCHAR(500) NULL CHECK (keywords IS NULL OR length(keywords) <= 500),
    title INTEGER NOT NULL DEFAULT 0 REFERENCES titles(id)
);

CREATE TABLE IF NOT EXISTS user_education (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    userid INTEGER NOT NULL,
    start_date TEXT NOT NULL,
    end_date TEXT,
    category TEXT NOT NULL DEFAULT 'Studium'
        CHECK (category IN ('Schule', 'Studium', 'Weiterbildung')),
    institution TEXT NOT NULL CHECK (length(institution) <= 255),
    field_of_study TEXT NOT NULL CHECK (length(field_of_study) <= 255),
    qualification TEXT NOT NULL CHECK (length(qualification) <= 255),
    CHECK (end_date IS NULL OR end_date >= start_date),
    UNIQUE (id, userid),
    FOREIGN KEY (userid) REFERENCES users(userid) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_education_user_start ON user_education (userid, start_date);

CREATE TABLE IF NOT EXISTS user_experience (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    userid INTEGER NOT NULL,
    start_date TEXT NOT NULL,
    end_date TEXT,
    category TEXT NOT NULL DEFAULT 'Arbeit' CHECK (category = 'Arbeit'),
    employer TEXT NOT NULL CHECK (length(employer) <= 255),
    position TEXT NOT NULL CHECK (length(position) <= 255),
    responsibilities TEXT NOT NULL,
    CHECK (end_date IS NULL OR end_date >= start_date),
    UNIQUE (id, userid),
    FOREIGN KEY (userid) REFERENCES users(userid) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_experience_user_start ON user_experience (userid, start_date);

-- SCRUM-41: exactly one career parent; composite FK preserves parent ownership.
CREATE TABLE IF NOT EXISTS career_entry_files (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    userid INTEGER NOT NULL,
    education_id INTEGER NULL,
    experience_id INTEGER NULL,
    file_name TEXT NOT NULL CHECK (length(file_name) <= 255),
    mime_type TEXT NOT NULL CHECK (length(mime_type) <= 127),
    file_size INTEGER NOT NULL CHECK (file_size BETWEEN 1 AND 5242880),
    display_order INTEGER NOT NULL DEFAULT 0,
    revision INTEGER NOT NULL DEFAULT 1 CHECK (revision >= 1),
    content BLOB NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CHECK ((education_id IS NOT NULL AND experience_id IS NULL)
        OR (education_id IS NULL AND experience_id IS NOT NULL)),
    FOREIGN KEY (education_id, userid) REFERENCES user_education (id, userid) ON DELETE CASCADE,
    FOREIGN KEY (experience_id, userid) REFERENCES user_experience (id, userid) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_career_files_education_order
    ON career_entry_files (education_id, display_order, id);
CREATE INDEX IF NOT EXISTS idx_career_files_experience_order
    ON career_entry_files (experience_id, display_order, id);
CREATE INDEX IF NOT EXISTS idx_career_files_user ON career_entry_files (userid);

-- SCRUM-118 categorized lists.
-- SQLite BLOB key equality is byte-exact. Unlike MySQL/TiDB collations it does
-- not perform Unicode folding; the backend must supply the canonical UTF-8 key.
CREATE TABLE IF NOT EXISTS skill_lists (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    userid INTEGER NOT NULL,
    category TEXT NOT NULL CHECK (category IN ('professional', 'technical', 'soft', 'languages', 'other')),
    title TEXT NULL CHECK (title IS NULL OR length(title) <= 255),
    display_order INTEGER NOT NULL DEFAULT 0,
    UNIQUE (id, userid),
    FOREIGN KEY (userid) REFERENCES users(userid) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_skill_lists_user_category_order
    ON skill_lists (userid, category, display_order, id);

CREATE TABLE IF NOT EXISTS skill_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    list_id INTEGER NOT NULL,
    userid INTEGER NOT NULL,
    name TEXT NOT NULL CHECK (length(name) <= 100),
    name_key BLOB NOT NULL CHECK (length(name_key) BETWEEN 1 AND 400),
    level TEXT NULL CHECK (level IS NULL OR length(level) <= 16),
    show_level INTEGER NOT NULL DEFAULT 0 CHECK (show_level IN (0, 1)),
    display_order INTEGER NOT NULL DEFAULT 0,
    UNIQUE (userid, name_key),
    FOREIGN KEY (list_id, userid) REFERENCES skill_lists(id, userid) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_skill_items_list_order
    ON skill_items (list_id, display_order, id);

-- SCRUM-118: explicit display setting, unique per owner and fixed category.
CREATE TABLE IF NOT EXISTS skill_level_preferences (
    userid INTEGER NOT NULL,
    category TEXT NOT NULL CHECK (category IN ('professional', 'technical', 'soft', 'languages', 'other')),
    show_level INTEGER NOT NULL CHECK (show_level IN (0, 1)),
    PRIMARY KEY (userid, category),
    FOREIGN KEY (userid) REFERENCES users(userid) ON DELETE CASCADE
);

-- S-08 (002_audit_log.sql): Audit-Log – SQLite-Pendant (JSON → TEXT,
-- TIMESTAMP → TEXT DEFAULT CURRENT_TIMESTAMP). Fremdschlüssel auf
-- authentification(id) mit ON DELETE SET NULL wie in der MySQL-Variante.
CREATE TABLE IF NOT EXISTS audit_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    loginid INTEGER, -- = authentification.id; NULL = unbekannter Nutzer (z.B. Fehlversuch)
    action VARCHAR(50) NOT NULL, -- login | logout | password_change | consent_grant | consent_withdraw | status_change
    ip_hash CHAR(64), -- SHA-256(ip + AUDIT_IP_PEPPER) – nur Hash, niemals Klartext-IP (GDPR)
    user_agent VARCHAR(255), -- User-Agent, gekuerzt auf 255 Zeichen
    meta TEXT, -- nur allowlist-gefilterte Meta-Daten, keine PII
    created_at TEXT DEFAULT CURRENT_TIMESTAMP, -- Zeitpunkt des Ereignisses
    FOREIGN KEY (loginid) REFERENCES authentification (id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_audit_log_action_created
    ON audit_log (action, created_at);

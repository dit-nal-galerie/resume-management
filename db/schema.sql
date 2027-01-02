-- Создание базы данных
CREATE DATABASE IF NOT EXISTS bewerbungs CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci;
USE bewerbungs;

-- Таблица аутентификации пользователей

CREATE TABLE authentification (
    id INT AUTO_INCREMENT PRIMARY KEY,
    loginname VARCHAR(40) NOT NULL,
    password VARCHAR(255) NOT NULL,
    -- S-05: Login/Passwort-Reset suchen per WHERE loginname = ...
    KEY idx_authentification_loginname (loginname)
);

-- Hinweis (S-05): die Indizes ueber die Fremdschluessel-Spalten
-- resumes(ref), history(resumeid) und companies(ref) legt InnoDB bei den
-- FOREIGN KEY-Constraints weiter unten automatisch an (Migration
-- 010_performance_indexes.sql prueft sie nur und ergaenzt sie fehlende).

CREATE TABLE password_reset_tokens (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    token VARCHAR(64) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    expires_at_timestamp BIGINT NOT NULL, -- Zeitstempel für das Ablaufdatum (Unix-Zeit)
    is_used BOOLEAN DEFAULT FALSE,
    FOREIGN KEY (user_id) REFERENCES authentification(id) ON DELETE CASCADE,
    UNIQUE KEY (token)
);

-- Таблица обращений
CREATE TABLE anrede (
    id INT PRIMARY KEY, -- Уникальный идентификатор
    text VARCHAR(80) NOT NULL -- Обращение (Herr, Frau и т.д.)
);

-- SCRUM-40: erweiterbare akademische Titel; id 0 bedeutet kein Titel.
CREATE TABLE titles (
    id INT PRIMARY KEY,
    value VARCHAR(40) NOT NULL,
    position ENUM('prefix', 'suffix') NOT NULL,
    UNIQUE KEY uq_titles_value_position (value, position)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

INSERT IGNORE INTO titles (id, value, position) VALUES
    (0, 'profile.title.none', 'prefix'), (1, 'profile.title.profDoctor', 'prefix'),
    (2, 'profile.title.professor', 'prefix'), (3, 'profile.title.doctor', 'prefix'),
    (4, 'profile.title.diplIng', 'prefix'), (5, 'profile.title.diplKfm', 'prefix'),
    (6, 'profile.title.diplJur', 'prefix'), (7, 'profile.title.mag', 'prefix'),
    (8, 'profile.title.llm', 'suffix'), (9, 'profile.title.mba', 'suffix'),
    (10, 'profile.title.msc', 'suffix'), (11, 'profile.title.ma', 'suffix');

CREATE TABLE users (
    userid INT AUTO_INCREMENT PRIMARY KEY,
    loginid INT NOT NULL,
    name VARCHAR(80) NOT NULL,
    email VARCHAR(80) NOT NULL UNIQUE,
    anrede INT NOT NULL,
    city VARCHAR(100) NOT NULL,
    street VARCHAR(150) NOT NULL,
    houseNumber VARCHAR(20) NOT NULL,
    postalCode VARCHAR(20) NOT NULL,
    phone VARCHAR(20),
    mobile VARCHAR(20),
    photo MEDIUMBLOB NULL,
    title INT NOT NULL DEFAULT 0,
    -- Bis zu 20 kommaseparierte Keywords; Werte muessen kleingeschrieben sein.
    keywords VARCHAR(500) NULL,
    FOREIGN KEY (loginid) REFERENCES authentification(id) ON DELETE CASCADE,
    FOREIGN KEY (anrede) REFERENCES anrede(id) ON DELETE CASCADE,
    FOREIGN KEY (title) REFERENCES titles(id)
); 

-- Karriere-Kategorien: Schule, Studium und Weiterbildung liegen in
-- user_education.category; user_experience.category ist ausschliesslich Arbeit.
CREATE TABLE user_education (
    id INT AUTO_INCREMENT PRIMARY KEY,
    userid INT NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE NULL,
    category ENUM('Schule', 'Studium', 'Weiterbildung') NOT NULL DEFAULT 'Studium',
    institution VARCHAR(255) NOT NULL,
    field_of_study VARCHAR(255) NOT NULL,
    qualification VARCHAR(255) NOT NULL,
    CONSTRAINT chk_education_period CHECK (end_date IS NULL OR end_date >= start_date),
    UNIQUE KEY uq_education_id_user (id, userid),
    KEY idx_education_user_start (userid, start_date),
    FOREIGN KEY (userid) REFERENCES users(userid) ON DELETE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci;

CREATE TABLE user_experience (
    id INT AUTO_INCREMENT PRIMARY KEY,
    userid INT NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE NULL,
    category ENUM('Arbeit') NOT NULL DEFAULT 'Arbeit',
    employer VARCHAR(255) NOT NULL,
    position VARCHAR(255) NOT NULL,
    responsibilities TEXT NOT NULL,
    CONSTRAINT chk_experience_period CHECK (end_date IS NULL OR end_date >= start_date),
    UNIQUE KEY uq_experience_id_user (id, userid),
    KEY idx_experience_user_start (userid, start_date),
    FOREIGN KEY (userid) REFERENCES users(userid) ON DELETE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci;

-- SCRUM-41: Dateien gehoeren genau einem Karriere-Eintrag; composite FKs
-- erzwingen denselben Nutzer und loeschen BLOBs beim Loeschen des Eintrags.
CREATE TABLE career_entry_files (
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

-- SCRUM-118: categorized skill lists.
CREATE TABLE skill_lists (
    id INT AUTO_INCREMENT PRIMARY KEY,
    userid INT NOT NULL,
    category ENUM('professional', 'technical', 'soft', 'languages', 'other') NOT NULL,
    title VARCHAR(255) NULL,
    display_order INT NOT NULL DEFAULT 0,
    UNIQUE KEY uq_skill_lists_id_user (id, userid),
    KEY idx_skill_lists_user_category_order (userid, category, display_order, id),
    CONSTRAINT fk_skill_lists_user FOREIGN KEY (userid) REFERENCES users(userid) ON DELETE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE skill_items (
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

-- SCRUM-118: one persisted level-display preference per user and category.
CREATE TABLE skill_level_preferences (
    userid INT NOT NULL,
    category ENUM('professional', 'technical', 'soft', 'languages', 'other') NOT NULL,
    show_level BOOLEAN NOT NULL,
    PRIMARY KEY (userid, category),
    CONSTRAINT fk_skill_level_preferences_user FOREIGN KEY (userid) REFERENCES users(userid) ON DELETE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Таблица состояний
CREATE TABLE states (
     stateid INT PRIMARY KEY NOT NULL, -- Уникальный идентификатор
    text VARCHAR(40) NOT NULL -- Название состояния
);

-- Таблица компаний
CREATE TABLE companies (
    companyId INT AUTO_INCREMENT PRIMARY KEY, -- Уникальный идентификатор компании
    name VARCHAR(200) NOT NULL, -- Название компании
    city VARCHAR(100) NOT NULL, -- Город
    street VARCHAR(150) NOT NULL, -- Улица
    houseNumber VARCHAR(20) NOT NULL, -- Номер дома
    postalCode VARCHAR(20) NOT NULL, -- Почтовый индекс
    isrecruter BOOLEAN DEFAULT FALSE, -- Рекрутер?
    ref INT NOT NULL, -- Связь с пользователем
    FOREIGN KEY (ref) REFERENCES authentification(id)
);

-- Таблица контактов
CREATE TABLE contacts (
    contactid INT AUTO_INCREMENT PRIMARY KEY, -- Eindeutige ID für den Kontakt
    vorname VARCHAR(40) , -- Vorname des Kontakts
    name VARCHAR(40) NOT NULL, -- Nachname des Kontakts
    email VARCHAR(80) , -- E-Mail-Adresse (eindeutig)
    anrede INT NOT NULL, -- Verweis auf Tabelle `anrede`
    title VARCHAR(40), -- Titel (z. B. Dr., Prof.)
    zusatzname VARCHAR(40), -- Zusatzname (falls vorhanden)
    phone VARCHAR(20), -- Telefonnummer des Kontakts
    mobile VARCHAR(20), -- Mobilnummer des Kontakts
    company INT NOT NULL, -- Sekundärschlüssel für `companies`
    ref INT NOT NULL, -- Referenz zu `users.loginid`
    
    -- Fremdschlüssel für Integrität
    FOREIGN KEY (anrede) REFERENCES anrede(id) ON DELETE CASCADE,
    FOREIGN KEY (company) REFERENCES companies(companyId) ON DELETE CASCADE,
    FOREIGN KEY (ref) REFERENCES users (loginid) ON DELETE CASCADE
);
-- Таблица резюме
CREATE TABLE resumes (
    resumeId INT AUTO_INCREMENT PRIMARY KEY, -- Primärschlüssel
    ref INT NOT NULL, -- Fremdschlüssel (Benutzer-ID)
    position VARCHAR(255) NOT NULL, -- Position
    stateId INT NOT NULL, -- Fremdschlüssel (Status-ID)
    link VARCHAR(255), -- Link zur Bewerbung
    comment TEXT, -- Kommentar
    companyId INT NULL, -- Fremdschlüssel (Firma), NULL erlaubt
    parentCompanyId INT NULL, -- Fremdschlüssel (übergeordnete Firma), NULL erlaubt
    created DATETIME DEFAULT CURRENT_TIMESTAMP, -- Erstellungsdatum
    contactCompanyId INT NULL, -- Fremdschlüssel zu contacts (Firma), NULL erlaubt
    contactParentCompanyId INT NULL, -- Fremdschlüssel zu contacts (übergeordnete Firma), NULL erlaubt
    
    -- Fremdschlüssel-Constraints
    CONSTRAINT FK_UserRef FOREIGN KEY (ref) REFERENCES users(userid) ON DELETE CASCADE,
    CONSTRAINT FK_State FOREIGN KEY (stateId) REFERENCES states(stateid) ON DELETE CASCADE,
    CONSTRAINT FK_Company FOREIGN KEY (companyId) REFERENCES companies(companyId) ON DELETE SET NULL,
    CONSTRAINT FK_ParentCompany FOREIGN KEY (parentCompanyId) REFERENCES companies(companyId) ON DELETE SET NULL,
    CONSTRAINT FK_ContactCompany FOREIGN KEY (contactCompanyId) REFERENCES contacts(contactid) ON DELETE SET NULL,
    CONSTRAINT FK_ContactParentCompany FOREIGN KEY (contactParentCompanyId) REFERENCES contacts(contactid) ON DELETE SET NULL
);

-- Таблица истории изменений
CREATE TABLE history (
    historyid INT AUTO_INCREMENT PRIMARY KEY, -- Уникальный идентификатор записи
    resumeid INT NOT NULL, -- Связь с резюме
    date DATE NOT NULL, -- Дата изменения
    stateid INT NOT NULL, -- Состояние
    FOREIGN KEY (resumeid) REFERENCES resumes(resumeid),
    FOREIGN KEY (stateid) REFERENCES states(stateid)
);

-- Таблица Einwilligungen (Cookie-Consent, S-03 / ADR-10)
-- Eine Zeile je Nutzer; withdrawn_at = NULL bedeutet "Einwilligung aktiv".
CREATE TABLE user_consent (
    loginid INT NOT NULL, -- PK = authentification.id (loginid aus JWT)
    necessary TINYINT(1) NOT NULL DEFAULT 1, -- Notwendige Cookies - immer TRUE
    analytics TINYINT(1) NOT NULL DEFAULT 0, -- Analyse nur mit Einwilligung
    decided_at TIMESTAMP NULL DEFAULT NULL, -- Zeitpunkt der letzten Entscheidung
    withdrawn_at TIMESTAMP NULL DEFAULT NULL, -- Zeitpunkt des Widerrufs (NULL = aktiv)
    version INT NOT NULL DEFAULT 1, -- Schema-Version (consent.v1)
    PRIMARY KEY (loginid),
    FOREIGN KEY (loginid) REFERENCES authentification (id) ON DELETE CASCADE
);

-- Audit-Log (S-08): sicherheitsrelevante Ereignisse; IP nur als SHA-256-Hash
-- (GDPR, kein Klartext), meta allowlist-gefiltert ohne PII.
-- action: login | logout | password_change | consent_grant | consent_withdraw | status_change
CREATE TABLE audit_log (
    id INT AUTO_INCREMENT PRIMARY KEY,
    loginid INT NULL, -- authentification.id; NULL = unbekannter Nutzer (z.B. Fehlversuch)
    action VARCHAR(50) NOT NULL, -- login | logout | password_change | consent_grant | consent_withdraw | status_change
    ip_hash CHAR(64) NULL, -- SHA-256(ip + AUDIT_IP_PEPPER) – nur Hash, niemals Klartext-IP (GDPR)
    user_agent VARCHAR(255) NULL, -- User-Agent, gekuerzt auf 255 Zeichen
    meta JSON NULL, -- nur allowlist-gefilterte Meta-Daten, keine PII
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, -- Zeitpunkt des Ereignisses
    KEY idx_audit_log_loginid (loginid),
    KEY idx_audit_log_action_created (action, created_at),
    FOREIGN KEY (loginid) REFERENCES authentification (id) ON DELETE SET NULL
);

INSERT INTO anrede (id, text) VALUES
(0, ''),
(1, 'backend.db.salutation.mr'),
(2, 'backend.db.salutation.mrs'),
(99, 'backend.db.salutation.diverse');

-- Status (States) mit Keys statt Text
INSERT INTO states (stateid, text) VALUES
(0, 'backend.db.state.registered'),
(10, 'backend.db.state.sent'),
(20, 'backend.db.state.response_received'),
(30, 'backend.db.state.invited_to_meeting'),
(40, 'backend.db.state.canceled'),
(50, 'backend.db.state.offer_received');


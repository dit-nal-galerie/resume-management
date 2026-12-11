-- 002_audit_log.sql
-- Datum: 2026-12-11
-- Zweck: Audit-Log (S-08) – protokolliert sicherheitsrelevante Ereignisse
--        (login, logout, password_change, consent_grant, consent_withdraw,
--        status_change). Die IP wird NIE im Klartext gespeichert, sondern
--        nur als SHA-256-Hash (GDPR); meta enthält ausschließlich
--        allowlist-gefilterte Daten ohne PII (siehe App\Services\AuditLogger).
-- Betroffene Tabellen: audit_log (neu), Fremdschlüssel auf authentification
--
-- Werte für action (enum-artig, festgelegt und dokumentiert):
--   login | logout | password_change | consent_grant | consent_withdraw | status_change
--
-- Hinweis ip_hash: SHA-256(ip + Pepper aus Env AUDIT_IP_PEPPER).
--   In Produktion AUDIT_IP_PEPPER setzen – ohne Pepper ist ein IPv4-Hash
--   über den kleinen Adressraum brute-forcebar. Ohne Env-Var ist der
--   Pepper leer (deterministisch für Dev/Tests).

CREATE TABLE IF NOT EXISTS audit_log (
    id INT AUTO_INCREMENT PRIMARY KEY,
    loginid INT NULL COMMENT 'authentification.id; NULL = unbekannter Nutzer (z.B. Fehlversuch)',
    action VARCHAR(50) NOT NULL COMMENT 'login | logout | password_change | consent_grant | consent_withdraw | status_change',
    ip_hash CHAR(64) NULL COMMENT 'SHA-256(ip + AUDIT_IP_PEPPER) – nur Hash, niemals Klartext-IP (GDPR)',
    user_agent VARCHAR(255) NULL COMMENT 'User-Agent, gekuerzt auf 255 Zeichen',
    meta JSON NULL COMMENT 'Nur allowlist-gefilterte Meta-Daten, keine PII (password/email/name/Tokens nie)',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP COMMENT 'Zeitpunkt des Ereignisses',
    KEY idx_audit_log_loginid (loginid),
    KEY idx_audit_log_action_created (action, created_at),
    CONSTRAINT fk_audit_log_loginid FOREIGN KEY (loginid)
        REFERENCES authentification (id) ON DELETE SET NULL
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_general_ci;

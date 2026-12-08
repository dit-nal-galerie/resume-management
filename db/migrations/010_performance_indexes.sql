-- 010_performance_indexes.sql
-- Datum: 2026-12-07
-- Zweck: Performance-Indizes (S-05 Performance):
--        1) authentification.loginname bekommt einen Index - Login und
--           Passwort-Reset suchen mit WHERE loginname = ... , vorher wurde
--           die ganze Tabelle gelesen (Table Scan, "type: ALL").
--        2) Die in der Roadmap genannten Indizes resumes(ref),
--           history(resumeid) und companies(ref) werden geprueft: InnoDB
--           legt fuer FK-Spalten automatisch einen Index an - vorhandene
--           Indizes bleiben unberuehrt, fehlende werden angelegt (relevant
--           fuer MariaDB/TiDB/Alt-Installationen, wo das nicht zutrifft).
-- Betroffene Tabellen: authentification, resumes, history, companies
-- Idempotent: dynamisches SQL via PREPARE aus einer information_schema-
--             Abfrage. Mehrfaches Ausfuehren legt keine doppelten Indizes
--             an (es sei denn, es existieren noch keine passenden).
-- Voraussetzung: eine Datenbank muss ausgewaehlt sein (DATABASE() im
--             Pruef-Subquery), also wie folgt anwenden:
--   mysql -h <host> -P <port> -u <user> -p <db> < db/migrations/010_performance_indexes.sql

DELIMITER $$

-- 1) authentification.loginname (echter Bedarf, kein Fremdschluessel)
SET @idx_sql := (
    SELECT IF(COUNT(*) = 0,
        'CREATE INDEX idx_authentification_loginname ON authentification (loginname)',
        'SELECT ''authentification.loginname: Index vorhanden'' AS info')
    FROM information_schema.STATISTICS
    WHERE table_schema = DATABASE()
      AND table_name = 'authentification'
      AND column_name = 'loginname'
      AND seq_in_index = 1
)$$
PREPARE idx_stmt FROM @idx_sql$$
EXECUTE idx_stmt$$
DEALLOCATE PREPARE idx_stmt$$

-- 2) resumes(ref) - nur ergaenzen, falls kein Index mit ref an erster Stelle
SET @idx_sql := (
    SELECT IF(COUNT(*) = 0,
        'CREATE INDEX idx_resumes_ref ON resumes (ref)',
        'SELECT ''resumes.ref: Index vorhanden'' AS info')
    FROM information_schema.STATISTICS
    WHERE table_schema = DATABASE()
      AND table_name = 'resumes'
      AND column_name = 'ref'
      AND seq_in_index = 1
)$$
PREPARE idx_stmt FROM @idx_sql$$
EXECUTE idx_stmt$$
DEALLOCATE PREPARE idx_stmt$$

-- 3) history(resumeid) - nur ergaenzen, falls kein Index mit resumeid an erster Stelle
SET @idx_sql := (
    SELECT IF(COUNT(*) = 0,
        'CREATE INDEX idx_history_resumeid ON history (resumeid)',
        'SELECT ''history.resumeid: Index vorhanden'' AS info')
    FROM information_schema.STATISTICS
    WHERE table_schema = DATABASE()
      AND table_name = 'history'
      AND column_name = 'resumeid'
      AND seq_in_index = 1
)$$
PREPARE idx_stmt FROM @idx_sql$$
EXECUTE idx_stmt$$
DEALLOCATE PREPARE idx_stmt$$

-- 4) companies(ref) - nur ergaenzen, falls kein Index mit ref an erster Stelle
SET @idx_sql := (
    SELECT IF(COUNT(*) = 0,
        'CREATE INDEX idx_companies_ref ON companies (ref)',
        'SELECT ''companies.ref: Index vorhanden'' AS info')
    FROM information_schema.STATISTICS
    WHERE table_schema = DATABASE()
      AND table_name = 'companies'
      AND column_name = 'ref'
      AND seq_in_index = 1
)$$
PREPARE idx_stmt FROM @idx_sql$$
EXECUTE idx_stmt$$
DEALLOCATE PREPARE idx_stmt$$

DELIMITER ;

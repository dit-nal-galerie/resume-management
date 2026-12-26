<?php

declare(strict_types=1);

use PHPUnit\Framework\TestCase;

class SchemaTest extends TestCase
{
  public function testCareerMysqlSchemaDeclaresUtf8mb4WithoutConvertingUsers(): void
  {
    foreach (['../../db/schema.sql', '../../db/migrations/012_career_entries.sql'] as $path) {
      $sql = (string) file_get_contents(__DIR__ . '/' . $path);
      self::assertDoesNotMatchRegularExpression('/\bbio\b/i', $sql);
      foreach (['user_education', 'user_experience'] as $table) {
        self::assertMatchesRegularExpression(
          '/CREATE TABLE (?:IF NOT EXISTS )?' .
            $table .
            '\s*\(.*?\)\s*DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci\s*;/is',
          $sql,
        );
      }
      self::assertStringContainsString(
        "category ENUM('Schule', 'Studium', 'Weiterbildung') NOT NULL DEFAULT 'Studium'",
        $sql,
      );
      self::assertStringContainsString("category ENUM('Arbeit') NOT NULL DEFAULT 'Arbeit'", $sql);
      self::assertDoesNotMatchRegularExpression('/CONVERT\s+TO\s+CHARACTER\s+SET/i', $sql);
    }
  }

  public function testCareerSqliteUnicodeRoundTrip(): void
  {
    $pdo = new PDO('sqlite::memory:');
    $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $pdo->exec((string) file_get_contents(__DIR__ . '/schema.sql'));
    $pdo->exec('INSERT INTO users (userid, loginid) VALUES (1, 1)');
    $pdo
      ->prepare(
        'INSERT INTO user_education (userid, start_date, category, institution, field_of_study, qualification) VALUES (1, ?, ?, ?, ?, ?)',
      )
      ->execute(['2020-01-01', 'Schule', '🎓', '物理', '学位']);
    $pdo
      ->prepare(
        'INSERT INTO user_experience (userid, start_date, category, employer, position, responsibilities) VALUES (1, ?, ?, ?, ?, ?)',
      )
      ->execute(['2021-01-01', 'Arbeit', '🏢', '工程師', '🚀']);
    self::assertSame(
      ['Arbeit', 'Schule'],
      $pdo
        ->query(
          'SELECT category FROM user_education UNION ALL SELECT category FROM user_experience ORDER BY category',
        )
        ->fetchAll(PDO::FETCH_COLUMN),
    );
    self::assertSame('🎓', $pdo->query('SELECT institution FROM user_education')->fetchColumn());
    self::assertSame(
      '🚀',
      $pdo->query('SELECT responsibilities FROM user_experience')->fetchColumn(),
    );
  }

  public function testCareerSchemaConstraintsAndCascade(): void
  {
    $pdo = new PDO('sqlite::memory:');
    $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $pdo->exec('PRAGMA foreign_keys = ON');
    $pdo->exec((string) file_get_contents(__DIR__ . '/schema.sql'));
    $pdo->exec('INSERT INTO users (userid, loginid) VALUES (1, 1), (2, 2)');

    $pdo->exec(
      "INSERT INTO user_education (userid, start_date, end_date, category, institution, field_of_study, qualification) VALUES (1, '2020-01-01', NULL, 'Weiterbildung', 'School', 'Math', 'Degree')",
    );
    $pdo->exec(
      "INSERT INTO user_experience (userid, start_date, end_date, employer, position, responsibilities) VALUES (1, '2021-01-01', '2022-01-01', 'Employer', 'Role', 'Tasks'), (2, '2021-01-01', NULL, 'Other', 'Role', 'Tasks')",
    );
    try {
      $pdo->exec("UPDATE user_education SET end_date = '2019-01-01'");
      self::fail('Reversed period must fail');
    } catch (PDOException $e) {
      self::assertStringContainsString('CHECK', $e->getMessage());
    }
    try {
      $pdo->exec(
        "INSERT INTO user_education (userid, start_date, category, institution, field_of_study, qualification) VALUES (1, '2020-01-01', 'Arbeit', 'School', 'Math', 'Degree')",
      );
      self::fail('Education category outside the three education categories must fail');
    } catch (PDOException $e) {
      self::assertStringContainsString('CHECK', $e->getMessage());
    }
    try {
      $pdo->exec(
        "INSERT INTO user_experience (userid, start_date, category, employer, position, responsibilities) VALUES (1, '2021-01-01', 'Studium', 'Employer', 'Role', 'Tasks')",
      );
      self::fail('Work experience must use the Arbeit category');
    } catch (PDOException $e) {
      self::assertStringContainsString('CHECK', $e->getMessage());
    }
    $pdo->exec('DELETE FROM users WHERE userid = 1');
    self::assertSame(0, (int) $pdo->query('SELECT COUNT(*) FROM user_education')->fetchColumn());
    self::assertSame(1, (int) $pdo->query('SELECT COUNT(*) FROM user_experience')->fetchColumn());
  }

  public function testUsersPhotoIsNullableBlob(): void
  {
    $pdo = new PDO('sqlite::memory:');
    $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $pdo->exec((string) file_get_contents(__DIR__ . '/schema.sql'));

    $columns = $pdo->query("PRAGMA table_info('users')")->fetchAll(PDO::FETCH_ASSOC);
    $photo = array_values(
      array_filter($columns, fn(array $column): bool => $column['name'] === 'photo'),
    );

    self::assertCount(1, $photo);
    self::assertSame('BLOB', strtoupper($photo[0]['type']));
    self::assertSame(0, (int) $photo[0]['notnull']);
  }

  public function testMysqlPhotoMigrationUsesMediumBlobForFiveMegabyteUploads(): void
  {
    $migration = (string) file_get_contents(__DIR__ . '/../../db/migrations/011_user_photo.sql');

    self::assertMatchesRegularExpression('/ADD COLUMN photo MEDIUMBLOB NULL/i', $migration);
    // MySQL MEDIUMBLOB holds up to 16,777,215 bytes, above the 5 MiB upload cap.
    self::assertGreaterThanOrEqual(5 * 1024 * 1024, 16_777_215);
  }

  public function testUserSkillsSchemaEnforcesOwnerScopedUniquenessAndLevel(): void
  {
    $pdo = new PDO('sqlite::memory:');
    $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $pdo->exec('PRAGMA foreign_keys = ON');
    $pdo->exec((string) file_get_contents(__DIR__ . '/schema.sql'));
    $pdo->exec('INSERT INTO users (userid, loginid) VALUES (1, 1), (2, 2)');
    $insert = $pdo->prepare(
      'INSERT INTO user_skills (userid, skill_name, level, display_order) VALUES (?, ?, ?, ?)',
    );
    $insert->execute([1, 'Python', 4, 3]);
    $insert->execute([2, 'Python', 2, 3]); // Same skill is valid for another owner.
    $insert->execute([1, 'SQL', 3, 3]); // Equal order is valid; id is the stable tie-breaker.

    try {
      $insert->execute([1, 'python', 1, 4]);
      self::fail('ASCII case-insensitive duplicate for one user must fail in SQLite.');
    } catch (PDOException) {
      self::assertSame(3, (int) $pdo->query('SELECT COUNT(*) FROM user_skills')->fetchColumn());
    }

    try {
      $insert->execute([1, 'Invalid level', 6, 0]);
      self::fail('Skill level outside 1..5 must fail.');
    } catch (PDOException) {
      self::assertSame(3, (int) $pdo->query('SELECT COUNT(*) FROM user_skills')->fetchColumn());
    }

    $pdo->exec('DELETE FROM users WHERE userid = 1');
    self::assertSame(1, (int) $pdo->query('SELECT COUNT(*) FROM user_skills')->fetchColumn());
    self::assertSame(2, (int) $pdo->query('SELECT userid FROM user_skills')->fetchColumn());
  }

  public function testUserSkillsMysqlSchemaDocumentsUnicodeUniqueIndexAndOrderIndex(): void
  {
    $schema = (string) file_get_contents(__DIR__ . '/../../db/schema.sql');
    $migration = (string) file_get_contents(__DIR__ . '/../../db/migrations/013_user_skills.sql');

    foreach ([$schema, $migration] as $sql) {
      self::assertStringContainsString('UNIQUE (userid, skill_name)', $sql);
      self::assertStringContainsString(
        'idx_user_skills_user_order (userid, display_order, id)',
        $sql,
      );
      self::assertStringContainsString('utf8mb4_unicode_ci', $sql);
      self::assertStringContainsString('CHECK (level BETWEEN 1 AND 5)', $sql);
      self::assertStringNotContainsString('pdf_jobs', $sql);
      self::assertStringNotContainsString('job_search', $sql);
    }
  }
}

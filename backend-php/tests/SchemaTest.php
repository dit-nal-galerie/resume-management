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

  public function testSkillListsSchemaConstraintsIndexesAndCascade(): void
  {
    $pdo = new PDO('sqlite::memory:');
    $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $pdo->exec('PRAGMA foreign_keys = ON');
    $pdo->exec((string) file_get_contents(__DIR__ . '/schema.sql'));
    $pdo->exec('INSERT INTO users (userid, loginid) VALUES (1, 1), (2, 2)');
    $pdo->exec(
      "INSERT INTO skill_lists (userid, category, title) VALUES (1, 'technical', 'Tools')",
    );
    $pdo->exec(
      "INSERT INTO skill_items (list_id, userid, name, name_key, level, show_level) VALUES (1, 1, 'PHP', X'706870', 'C1', 1)",
    );

    self::assertSame('PHP', $pdo->query('SELECT name FROM skill_items')->fetchColumn());
    try {
      $pdo->exec("INSERT INTO skill_lists (userid, category) VALUES (1, 'invalid')");
      self::fail('Unsupported skill category must fail.');
    } catch (PDOException) {
      self::assertSame(1, (int) $pdo->query('SELECT COUNT(*) FROM skill_lists')->fetchColumn());
    }

    $pdo->exec('DELETE FROM users WHERE userid = 1');
    self::assertSame(0, (int) $pdo->query('SELECT COUNT(*) FROM skill_lists')->fetchColumn());
    self::assertSame(0, (int) $pdo->query('SELECT COUNT(*) FROM skill_items')->fetchColumn());
  }

  public function testSkillLevelPreferencesAreUniquePerUserCategoryAndCascade(): void
  {
    $pdo = new PDO('sqlite::memory:');
    $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $pdo->exec('PRAGMA foreign_keys = ON');
    $pdo->exec((string) file_get_contents(__DIR__ . '/schema.sql'));
    $pdo->exec('INSERT INTO users (userid, loginid) VALUES (1, 1), (2, 2)');
    $pdo->exec(
      "INSERT INTO skill_level_preferences (userid, category, show_level) VALUES (1, 'professional', 1), (1, 'other', 0), (2, 'professional', 0)",
    );

    try {
      $pdo->exec(
        "INSERT INTO skill_level_preferences (userid, category, show_level) VALUES (1, 'professional', 0)",
      );
      self::fail('A user may have only one preference per category.');
    } catch (PDOException) {
      self::assertSame(
        3,
        (int) $pdo->query('SELECT COUNT(*) FROM skill_level_preferences')->fetchColumn(),
      );
    }

    try {
      $pdo->exec(
        "INSERT INTO skill_level_preferences (userid, category, show_level) VALUES (1, 'invalid', 1)",
      );
      self::fail('Only the five fixed categories are allowed.');
    } catch (PDOException) {
      self::assertSame(
        3,
        (int) $pdo->query('SELECT COUNT(*) FROM skill_level_preferences')->fetchColumn(),
      );
    }

    $pdo->exec('DELETE FROM users WHERE userid = 1');
    self::assertSame(
      1,
      (int) $pdo->query('SELECT COUNT(*) FROM skill_level_preferences')->fetchColumn(),
    );
    self::assertSame(
      2,
      (int) $pdo->query('SELECT userid FROM skill_level_preferences')->fetchColumn(),
    );
  }

  public function testSkillLevelPreferenceMigrationAndFreshSchemasStayAligned(): void
  {
    $migration = (string) file_get_contents(
      __DIR__ . '/../../db/migrations/015_skill_level_preferences.sql',
    );
    $fresh = (string) file_get_contents(__DIR__ . '/../../db/schema.sql');
    $test = (string) file_get_contents(__DIR__ . '/schema.sql');
    $docs =
      (string) file_get_contents(__DIR__ . '/../../README.md') .
      (string) file_get_contents(__DIR__ . '/../../README.en.md');

    foreach ([$migration, $fresh] as $sql) {
      self::assertStringContainsString('skill_level_preferences', $sql);
      self::assertStringContainsString(
        "ENUM('professional', 'technical', 'soft', 'languages', 'other')",
        $sql,
      );
      self::assertStringContainsString('PRIMARY KEY (userid, category)', $sql);
      self::assertStringContainsString('REFERENCES users(userid) ON DELETE CASCADE', $sql);
    }
    self::assertStringContainsString('skill_level_preferences', $test);
    self::assertStringContainsString('skill_level_preferences.sql', $docs);
    self::assertStringNotContainsString('DROP TABLE', $migration);
    self::assertStringNotContainsString('user_skills', $migration);
  }

  public function testSkillListsMysqlSchemaAndMigrationOmitLegacyTableWithoutDroppingIt(): void
  {
    $schema = (string) file_get_contents(__DIR__ . '/../../db/schema.sql');
    $migration = (string) file_get_contents(__DIR__ . '/../../db/migrations/014_skill_lists.sql');
    $testSchema = (string) file_get_contents(__DIR__ . '/schema.sql');
    $diagram = (string) file_get_contents(__DIR__ . '/../../db/sql.uml');
    self::assertDoesNotMatchRegularExpression(
      '/\buser_skills\b/i',
      $schema . $testSchema . $diagram,
    );
    self::assertStringNotContainsString('DROP TABLE user_skills', $migration);
    foreach ([$schema, $migration] as $sql) {
      self::assertStringContainsString('skill_lists', $sql);
      self::assertStringContainsString('skill_items', $sql);
      self::assertStringContainsString('ON DELETE CASCADE', $sql);
      self::assertStringContainsString(
        'UNIQUE KEY uq_skill_items_user_name (userid, name_key)',
        $sql,
      );
      self::assertStringContainsString('VARBINARY(400)', $sql);
      self::assertStringContainsString('FOREIGN KEY (list_id, userid)', $sql);
      self::assertStringContainsString('REFERENCES skill_lists(id, userid)', $sql);
      self::assertStringNotContainsString('pdf_jobs', $sql);
      self::assertStringNotContainsString('job_search', $sql);
    }
  }

  public function testSkillItemsEnforceOwnerWideExactNormalizedKeyUniquenessAndListOwnership(): void
  {
    $pdo = new PDO('sqlite::memory:');
    $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $pdo->exec('PRAGMA foreign_keys = ON');
    $pdo->exec((string) file_get_contents(__DIR__ . '/schema.sql'));
    $pdo->exec('INSERT INTO users (userid, loginid) VALUES (1, 1), (2, 2)');
    $pdo->exec(
      "INSERT INTO skill_lists (userid, category) VALUES (1, 'technical'), (1, 'soft'), (2, 'technical')",
    );
    $insert = $pdo->prepare(
      'INSERT INTO skill_items (list_id, userid, name, name_key) VALUES (?, ?, ?, ?)',
    );
    $insert->execute([1, 1, 'Straße', 'strasse']);
    $insert->execute([3, 2, 'Straße', 'strasse']); // Another owner may reuse the key.

    try {
      $insert->execute([2, 1, 'STRASSE', 'strasse']); // Across lists, exact canonical bytes collide.
      self::fail('Duplicate normalized name for an owner must fail.');
    } catch (PDOException) {
      self::assertSame(2, (int) $pdo->query('SELECT COUNT(*) FROM skill_items')->fetchColumn());
    }

    try {
      $insert->execute([2, 2, 'Foreign list', 'foreign']);
      self::fail('An item cannot claim a different owner from its list.');
    } catch (PDOException) {
      self::assertSame(2, (int) $pdo->query('SELECT COUNT(*) FROM skill_items')->fetchColumn());
    }
  }
}

<?php

declare(strict_types=1);

use PHPUnit\Framework\TestCase;

class SchemaTest extends TestCase
{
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
}

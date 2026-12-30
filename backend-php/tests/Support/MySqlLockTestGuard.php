<?php

declare(strict_types=1);

namespace AppTests\Support;

use PDO;
use RuntimeException;

final class MySqlLockTestGuard
{
  private const ALLOWED_DATABASES = ['resume_test'];

  public function assertSafe(
    PDO $pdo,
    ?string $configuredDatabase,
    ?string $expectedServerUuid,
  ): void {
    if (
      $configuredDatabase === null ||
      !in_array($configuredDatabase, self::ALLOWED_DATABASES, true)
    ) {
      throw new RuntimeException(
        'MYSQL_LOCK_TEST is restricted to an explicitly allowlisted isolated database.',
      );
    }

    if ($expectedServerUuid === null || trim($expectedServerUuid) === '') {
      throw new RuntimeException(
        'MYSQL_LOCK_TEST requires an independently supplied expected MySQL server UUID.',
      );
    }

    $identity = $pdo->query('SELECT DATABASE(), @@server_uuid')->fetch(PDO::FETCH_NUM);
    if (!is_array($identity) || count($identity) < 2) {
      throw new RuntimeException('Unable to verify the selected MySQL database and server UUID.');
    }

    self::assertIdentity(
      $configuredDatabase,
      (string) $identity[0],
      (string) $identity[1],
      trim($expectedServerUuid),
    );
  }

  public static function assertIdentity(
    string $configuredDatabase,
    string $actualDatabase,
    string $actualServerUuid,
    string $expectedServerUuid,
  ): void {
    if (!in_array($configuredDatabase, self::ALLOWED_DATABASES, true)) {
      throw new RuntimeException('Configured MySQL database is not allowlisted.');
    }
    if ($actualDatabase !== $configuredDatabase) {
      throw new RuntimeException('Selected MySQL database does not match DB_DATABASE.');
    }
    if ($expectedServerUuid === '' || !hash_equals($expectedServerUuid, $actualServerUuid)) {
      throw new RuntimeException(
        'Connected MySQL server UUID does not match the independently expected UUID.',
      );
    }
  }
}

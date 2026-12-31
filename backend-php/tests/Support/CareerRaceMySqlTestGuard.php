<?php

declare(strict_types=1);

namespace AppTests\Support;

use PDO;
use RuntimeException;

/**
 * Independent opt-in boundary for destructive-free career race integration tests.
 */
final class CareerRaceMySqlTestGuard
{
  public static function assertSafe(
    PDO $pdo,
    ?string $optIn,
    ?string $configuredDatabase,
    ?string $configuredHost,
    ?string $configuredPort,
    ?string $expectedServerUuid,
  ): void {
    if ($optIn !== '1') {
      throw new RuntimeException('CAREER_RACE_MYSQL_TEST requires explicit opt-in.');
    }

    self::assertConfiguration(
      $configuredDatabase,
      $configuredHost,
      $configuredPort,
      $expectedServerUuid,
    );

    $identity = $pdo
      ->query('SELECT DATABASE(), @@server_uuid, VERSION(), @@port')
      ->fetch(PDO::FETCH_NUM);
    if (!is_array($identity) || count($identity) < 4) {
      throw new RuntimeException('Unable to verify career race MySQL target identity.');
    }

    self::assertIdentity(
      $configuredDatabase,
      $configuredHost,
      $configuredPort,
      $expectedServerUuid,
      (string) $identity[0],
      (string) $identity[1],
      (string) $identity[2],
      (string) $identity[3],
    );
  }

  public static function assertConfiguration(
    ?string $database,
    ?string $host,
    ?string $port,
    ?string $expectedServerUuid,
  ): void {
    if ($database !== 'bewerbungs_test') {
      throw new RuntimeException('Career race test is restricted to DB_DATABASE=bewerbungs_test.');
    }
    if (
      $host === null ||
      !in_array(strtolower(trim($host)), ['127.0.0.1', 'localhost', '::1'], true)
    ) {
      throw new RuntimeException('Career race test requires an explicit local MAMP host.');
    }
    if ($port === null || !ctype_digit($port) || (int) $port < 1 || (int) $port > 65535) {
      throw new RuntimeException('Career race test requires an explicit MAMP port.');
    }
    if ($expectedServerUuid === null || trim($expectedServerUuid) === '') {
      throw new RuntimeException(
        'Career race test requires an independently supplied MySQL server UUID.',
      );
    }
  }

  public static function assertIdentity(
    ?string $configuredDatabase,
    ?string $configuredHost,
    ?string $configuredPort,
    ?string $expectedServerUuid,
    string $actualDatabase,
    string $actualServerUuid,
    string $version,
    string $actualPort,
  ): void {
    self::assertConfiguration(
      $configuredDatabase,
      $configuredHost,
      $configuredPort,
      $expectedServerUuid,
    );
    if ($actualDatabase !== 'bewerbungs_test') {
      throw new RuntimeException('Connected MySQL database is not bewerbungs_test.');
    }
    if (!hash_equals(trim((string) $expectedServerUuid), $actualServerUuid)) {
      throw new RuntimeException(
        'Connected MySQL server UUID does not match the independently expected UUID.',
      );
    }
    if (!preg_match('/^8\./', $version)) {
      throw new RuntimeException('Career race integration tests require MySQL 8.');
    }
    if ($actualPort !== $configuredPort) {
      throw new RuntimeException('Connected MySQL port does not match the configured MAMP port.');
    }
  }
}

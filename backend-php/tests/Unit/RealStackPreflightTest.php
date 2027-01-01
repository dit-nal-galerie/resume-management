<?php

declare(strict_types=1);

require_once __DIR__ . '/../real-stack/preflight.php';

use PHPUnit\Framework\TestCase;

final class RealStackPreflightTest extends TestCase
{
  public function testAcceptsDedicatedLocalTargetAndIndependentUuidWithoutConnecting(): void
  {
    self::assertSame(
      [
        'host' => '127.0.0.1',
        'database' => 'bewerbungs_test',
        'port' => '8889',
        'expectedUuid' => 'independent-test-uuid',
      ],
      realStackPreflightConfiguration([
        'REAL_STACK_EXPECTED_SERVER_UUID' => ' independent-test-uuid ',
      ]),
    );
  }

  public function testRejectsWrongHostDatabaseAndMalformedPorts(): void
  {
    foreach (
      [
        ['REAL_STACK_DB_HOST' => 'localhost'],
        ['REAL_STACK_DB_NAME' => 'bewerbungs1'],
        ['REAL_STACK_DB_PORT' => '8889;DROP'],
        ['REAL_STACK_DB_PORT' => '0'],
        [],
      ]
      as $overrides
    ) {
      try {
        realStackPreflightConfiguration(
          $overrides + ['REAL_STACK_EXPECTED_SERVER_UUID' => 'independent-test-uuid'],
        );
        self::fail('Unsafe or incomplete preflight configuration was accepted.');
      } catch (RuntimeException) {
        self::assertTrue(true);
      }
    }
  }

  public function testRuntimeDoesNotConnectWithoutExplicitOptIn(): void
  {
    self::assertSame(
      1,
      runRealStackPreflight(['REAL_STACK_EXPECTED_SERVER_UUID' => 'independent-test-uuid']),
    );
  }
}

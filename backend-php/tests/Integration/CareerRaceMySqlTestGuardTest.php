<?php

declare(strict_types=1);

use AppTests\Support\CareerRaceMySqlTestGuard;
use PHPUnit\Framework\TestCase;

final class CareerRaceMySqlTestGuardTest extends TestCase
{
  public function testAcceptsExplicitLocalMampMySql8Identity(): void
  {
    CareerRaceMySqlTestGuard::assertIdentity(
      'bewerbungs_test',
      '127.0.0.1',
      '3307',
      'mamp-server',
      'bewerbungs_test',
      'mamp-server',
      '8.0.36',
      '3307',
    );
    $this->assertTrue(true);
  }

  public function testRejectsMissingOptInConfiguration(): void
  {
    $this->expectException(RuntimeException::class);
    CareerRaceMySqlTestGuard::assertConfiguration('bewerbungs_test', null, '3307', 'mamp-server');
  }

  public function testRejectsAnyDatabaseOtherThanDedicatedTestTarget(): void
  {
    $this->expectException(RuntimeException::class);
    CareerRaceMySqlTestGuard::assertConfiguration('bewerbungs', '127.0.0.1', '3307', 'mamp-server');
  }

  public function testRejectsRemoteHostOrMissingMampPort(): void
  {
    try {
      CareerRaceMySqlTestGuard::assertConfiguration(
        'bewerbungs_test',
        'db.example',
        '3307',
        'mamp-server',
      );
      self::fail('Remote database host must be rejected.');
    } catch (RuntimeException) {
      $this->assertTrue(true);
    }

    $this->expectException(RuntimeException::class);
    CareerRaceMySqlTestGuard::assertConfiguration(
      'bewerbungs_test',
      '127.0.0.1',
      null,
      'mamp-server',
    );
  }

  public function testRejectsDatabaseUuidVersionOrPortMismatch(): void
  {
    $this->expectException(RuntimeException::class);
    CareerRaceMySqlTestGuard::assertIdentity(
      'bewerbungs_test',
      '127.0.0.1',
      '3307',
      'mamp-server',
      'bewerbungs_test',
      'other-server',
      '8.0.36',
      '3307',
    );
  }

  public function testRejectsNonMysql8(): void
  {
    $this->expectException(RuntimeException::class);
    CareerRaceMySqlTestGuard::assertIdentity(
      'bewerbungs_test',
      '127.0.0.1',
      '3307',
      'mamp-server',
      'bewerbungs_test',
      'mamp-server',
      '5.7.44',
      '3307',
    );
  }
}

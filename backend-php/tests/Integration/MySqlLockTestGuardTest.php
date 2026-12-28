<?php

declare(strict_types=1);

use AppTests\Support\MySqlLockTestGuard;
use PHPUnit\Framework\TestCase;

final class MySqlLockTestGuardTest extends TestCase
{
  public function testAcceptsAllowlistedDatabaseAndMatchingServerUuid(): void
  {
    MySqlLockTestGuard::assertIdentity('resume_test', 'resume_test', 'server-a', 'server-a');
    $this->assertTrue(true);
  }

  public function testRejectsDatabaseOutsideAllowlist(): void
  {
    $this->expectException(RuntimeException::class);
    MySqlLockTestGuard::assertIdentity('bewerbungs', 'bewerbungs', 'server-a', 'server-a');
  }

  public function testRejectsSelectedDatabaseMismatch(): void
  {
    $this->expectException(RuntimeException::class);
    MySqlLockTestGuard::assertIdentity('resume_test', 'bewerbungs', 'server-a', 'server-a');
  }

  public function testRejectsMissingOrMismatchedExpectedUuid(): void
  {
    $this->expectException(RuntimeException::class);
    MySqlLockTestGuard::assertIdentity('resume_test', 'resume_test', 'server-a', '');
  }
}

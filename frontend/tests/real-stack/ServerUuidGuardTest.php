<?php
declare(strict_types=1);

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/serverUuidGuard.php';

final class ServerUuidGuardTest extends TestCase
{
  private const EXPECTED = '12345678-1234-1234-1234-123456789abc';

  public function testMatchingUuidQueriesServerIdentityAndIgnoresCase(): void
  {
    assertRealStackServerUuid(self::EXPECTED, function (string $sql): string {
      self::assertSame('SELECT @@server_uuid', $sql);
      return strtoupper(self::EXPECTED);
    });
  }

  public function testMissingOrMalformedExpectationDoesNotQuery(): void
  {
    foreach ([false, '', 'not-a-uuid', self::EXPECTED . "\n"] as $value) {
      try {
        assertRealStackServerUuid($value, function (): never {
          self::fail('Query must not run with an invalid expectation');
        });
        self::fail('Invalid expectation was accepted');
      } catch (RuntimeException $error) {
        self::assertSame('Invalid real-stack server identity configuration', $error->getMessage());
      }
    }
  }

  public function testMismatchAndMalformedServerResponseAreRejected(): void
  {
    foreach (['87654321-1234-1234-1234-123456789abc', '', false, null] as $actual) {
      try {
        assertRealStackServerUuid(self::EXPECTED, fn() => $actual);
        self::fail('Invalid server identity was accepted');
      } catch (RuntimeException $error) {
        self::assertSame('Unexpected real-stack server identity', $error->getMessage());
      }
    }
  }

  public function testQueryFailureIsRedactedAndRejected(): void
  {
    try {
      assertRealStackServerUuid(self::EXPECTED, function (): never {
        throw new RuntimeException('sensitive database error');
      });
      self::fail('Query failure was accepted');
    } catch (RuntimeException $error) {
      self::assertSame('Unable to verify real-stack server identity', $error->getMessage());
      self::assertNull($error->getPrevious());
    }
  }
}

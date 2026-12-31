<?php
declare(strict_types=1);

use Firebase\JWT\JWT;
use Firebase\JWT\Key;
use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/jwtGuard.php';

final class JwtGuardTest extends TestCase
{
  public function testUsesEffectiveApplicationSecretAndRejectsMismatch(): void
  {
    $effectiveSecret = 'fake-effective-test-secret';
    $otherSecret = 'fake-other-test-secret';
    $token = JWT::encode(
      ['loginid' => 17],
      realStackJwtSecret(['JWT_SECRET' => $effectiveSecret]),
      'HS256',
    );

    self::assertSame(
      17,
      JWT::decode($token, new Key(realStackJwtSecret(['JWT_SECRET' => $effectiveSecret]), 'HS256'))
        ->loginid,
    );
    $this->expectException(Firebase\JWT\SignatureInvalidException::class);
    JWT::decode($token, new Key(realStackJwtSecret(['JWT_SECRET' => $otherSecret]), 'HS256'));
  }

  public function testMissingSecretFailsClosedWithoutFallback(): void
  {
    $this->expectException(RuntimeException::class);
    realStackJwtSecret([]);
  }
}

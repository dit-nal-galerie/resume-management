<?php
namespace App\Services;

use Psr\Http\Message\ServerRequestInterface as Request;
use Firebase\JWT\JWT;
use Firebase\JWT\Key;

class AuthService
{
  /** Returns the authenticated JWT session identifier, or null for legacy tokens. */
  public static function getSessionIdFromToken(Request $request): ?string
  {
    $claims = self::getClaims($request);
    $sid = $claims->sid ?? null;
    return is_string($sid) && preg_match('/^[A-Za-z0-9_-]{43}$/D', $sid) ? $sid : null;
  }

  /** Missing header remains compatible; supplied values only compare to verified claims. */
  public static function expectedSessionMatches(Request $request): bool
  {
    $expected = $request->getHeaderLine('X-Expected-Session-Id');
    return $expected === '' || hash_equals(self::getSessionIdFromToken($request) ?? '', $expected);
  }

  /**
   * Liest das JWT-Token aus Cookie oder Authorization-Header
   * und gibt loginid zurück (oder null bei Fehlern/Fehlen).
   */
  public static function getUserIdFromToken(Request $request): ?int
  {
    // 1) Token aus HttpOnly-Cookie auslesen
    $cookies = $request->getCookieParams();
    $token = $cookies['token'] ?? null;

    // 2) Falls noch nichts, aus Authorization-Header holen
    if (!$token) {
      if (preg_match('/Bearer\s+(.*)$/i', $request->getHeaderLine('Authorization'), $m)) {
        $token = $m[1];
      }
    }

    if (!$token) {
      return null;
    }

    try {
      $decoded = self::decodeToken($token);
      $loginid = $decoded->loginid ?? null;
      if (
        (!is_int($loginid) && !(is_string($loginid) && preg_match('/^[1-9][0-9]*$/D', $loginid))) ||
        filter_var($loginid, FILTER_VALIDATE_INT) === false ||
        (int) $loginid < 1
      ) {
        return null;
      }
      return (int) $loginid;
    } catch (\Throwable $e) {
      // Token ungültig / abgelaufen
      return null;
    }
  }

  private static function getClaims(Request $request): ?object
  {
    $token = $request->getCookieParams()['token'] ?? null;
    if (!$token && preg_match('/Bearer\s+(.*)$/i', $request->getHeaderLine('Authorization'), $m)) {
      $token = $m[1];
    }
    if (!is_string($token) || $token === '') {
      return null;
    }
    try {
      return self::decodeToken($token);
    } catch (\Throwable) {
      return null;
    }
  }

  private static function decodeToken(string $token): object
  {
    return JWT::decode($token, new Key($_ENV['JWT_SECRET'] ?? 'default_jwt_secret', 'HS256'));
  }
}

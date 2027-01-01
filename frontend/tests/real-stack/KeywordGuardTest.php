<?php
declare(strict_types=1);

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/mutationGuard.php';
require_once __DIR__ . '/runScopeGuard.php';

final class KeywordGuardTest extends TestCase
{
  public function testKeywordAccountRequiresMarkerAndEmptyBeforeWrite(): void
  {
    assertRealStackKeywordAccount(['name' => 'marker', 'keywords' => null], 'marker', true);
    assertRealStackKeywordAccount(['name' => 'marker', 'keywords' => 'marker'], 'marker', false);
    foreach (
      [
        [false, true],
        [['name' => 'other', 'keywords' => null], true],
        [['name' => 'marker'], false],
        [['name' => 'marker', 'keywords' => 'other'], true],
      ]
      as [$row, $writing]
    ) {
      try {
        assertRealStackKeywordAccount($row, 'marker', $writing);
        self::fail('Unexpected account accepted');
      } catch (RuntimeException) {
        self::assertTrue(true);
      }
    }
  }

  public function testOnlyExactOwnedKeywordWriteIsPermitted(): void
  {
    $marker = 'realstack-12345678901234567890123456789012';
    $check = fn($method, $path, $body, $owned) => assertRealStackMutationAllowed(
      $method,
      $path,
      $body,
      $marker,
      'login',
      'email',
      'password',
      $owned,
      false,
      null,
    );
    $check('PUT', '/me/keywords', ['keywords' => [$marker]], true);
    foreach (
      [
        ['PUT', '/me/keywords', ['keywords' => [$marker]], false],
        ['PUT', '/me/keywords', ['keywords' => []], true],
        ['PUT', '/me/keywords', ['keywords' => [$marker, 'other']], true],
        ['PUT', '/me/keywords', ['keywords' => [$marker], 'extra' => true], true],
        ['POST', '/me/keywords', ['keywords' => [$marker]], true],
        ['PUT', '/me/keywords/1', ['keywords' => [$marker]], true],
      ]
      as [$method, $path, $body, $owned]
    ) {
      try {
        $check($method, $path, $body, $owned);
        self::fail('Unexpected mutation accepted');
      } catch (RuntimeException) {
        self::assertTrue(true);
      }
    }
  }

  public function testRouteAndPreflightRemainNarrow(): void
  {
    assertRealStackRouteAllowed('PUT', '/me/keywords', true, false);
    assertRealStackPreflightAllowed(
      'http://127.0.0.1:43177',
      'PUT',
      '/me/keywords',
      'content-type',
    );
    foreach (
      [
        ['PUT', '/me/keywords', false],
        ['PUT', '/me/keywords/1', true],
        ['DELETE', '/me/keywords', true],
      ]
      as [$method, $path, $owned]
    ) {
      try {
        assertRealStackRouteAllowed($method, $path, $owned, false);
        self::fail('Unexpected route accepted');
      } catch (RuntimeException) {
        self::assertTrue(true);
      }
    }
  }
}

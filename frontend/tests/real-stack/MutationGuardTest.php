<?php
declare(strict_types=1);

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/mutationGuard.php';
require_once __DIR__ . '/runScopeGuard.php';

final class MutationGuardTest extends TestCase
{
  private const MARKER = 'realstack-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
  private const LOGIN = 'rs_bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';
  private const EMAIL = 'rs@example.invalid';
  private const PASSWORD = 'in-memory-only-secret';

  private function registration(): array
  {
    return [
      'isNew' => true,
      'loginname' => self::LOGIN,
      'password' => self::PASSWORD,
      'password2' => self::PASSWORD,
      'email' => self::EMAIL,
      'name' => self::MARKER,
      'anrede' => 1,
    ];
  }

  private function assertRejected(
    string $method,
    string $path,
    mixed $body = null,
    bool $runAccount = true,
    bool $runEducation = true,
    mixed $uploadName = self::MARKER . '.pdf',
  ): void {
    try {
      assertRealStackMutationAllowed(
        $method,
        $path,
        $body,
        self::MARKER,
        self::LOGIN,
        self::EMAIL,
        self::PASSWORD,
        $runAccount,
        $runEducation,
        $uploadName,
      );
      self::fail("$method $path unexpectedly passed mutation policy");
    } catch (RuntimeException) {
      self::assertTrue(true);
    }
  }

  public function testRegistrationRequiresExactRunScopedFieldSetAndValues(): void
  {
    assertRealStackMutationAllowed(
      'POST',
      '/createOrUpdateUser',
      $this->registration(),
      self::MARKER,
      self::LOGIN,
      self::EMAIL,
      self::PASSWORD,
      false,
      false,
      null,
    );
    $extra = $this->registration();
    $extra['city'] = 'out-of-scope';
    $this->assertRejected('POST', '/createOrUpdateUser', $extra, false, false, null);
    $mismatch = $this->registration();
    $mismatch['email'] = 'other@example.invalid';
    $this->assertRejected('POST', '/createOrUpdateUser', $mismatch, false, false, null);
    $this->assertRejected('POST', '/createOrUpdateUser', ['isNew' => true], false, false, null);
  }

  public function testRejectsAllUnapprovedMutationMethodsAndPaths(): void
  {
    foreach (['PUT', 'PATCH', 'DELETE'] as $method) {
      $this->assertRejected($method, '/me/education/1/files');
      $this->assertRejected($method, '/me/education/1');
      $this->assertRejected($method, '/unrelated');
    }
    $this->assertRejected('POST', '/me/skills', ['skillName' => 'foreign']);
  }

  public function testAttachmentNeedsRunAccountOwnedRecordAndExactFilename(): void
  {
    assertRealStackMutationAllowed(
      'POST',
      '/me/education/7/files',
      null,
      self::MARKER,
      self::LOGIN,
      self::EMAIL,
      self::PASSWORD,
      true,
      true,
      self::MARKER . '.pdf',
    );
    $this->assertRejected('POST', '/me/education/7/files', null, false, true);
    $this->assertRejected('POST', '/me/education/7/files', null, true, false);
    $this->assertRejected('POST', '/me/education/7/files', null, true, true, 'foreign.pdf');
    $this->assertRejected('POST', '/me/education/7/files/8', null);
  }

  public function testEducationCreationNeedsExactShapeAndRunMarker(): void
  {
    $body = [
      'category' => 'Schule',
      'institution' => self::MARKER,
      'field_of_study' => 'real-stack',
      'qualification' => 'real-stack',
      'start_date' => '2020-01-01',
      'end_date' => null,
    ];
    assertRealStackMutationAllowed(
      'POST',
      '/me/education',
      $body,
      self::MARKER,
      self::LOGIN,
      self::EMAIL,
      self::PASSWORD,
      true,
      false,
      null,
    );
    $body['unexpected'] = 'scope escape';
    $this->assertRejected('POST', '/me/education', $body, true, false, null);
    $body['institution'] = 'foreign-record';
    unset($body['unexpected']);
    $this->assertRejected('POST', '/me/education', $body, true, false, null);
    $this->assertRejected(
      'POST',
      '/me/education',
      [
        'category' => 'Schule',
        'institution' => self::MARKER,
      ],
      false,
      false,
      null,
    );
  }

  public function testVerifiedClaimsMustMapToTheExactAccountRow(): void
  {
    $claims = (object) [
      'loginid' => 41,
      'userId' => 88,
      'loginname' => self::LOGIN,
    ];
    $account = [
      'loginid' => '41',
      'userid' => '88',
      'loginname' => self::LOGIN,
      'email' => self::EMAIL,
    ];
    self::assertTrue(realStackClaimsMatchAccount($claims, $account, self::LOGIN, self::EMAIL));

    foreach (
      [
        [(object) ['loginid' => 42, 'userId' => 88, 'loginname' => self::LOGIN], $account],
        [(object) ['loginid' => 41, 'userId' => 89, 'loginname' => self::LOGIN], $account],
        [(object) ['loginid' => 41, 'userId' => 88, 'loginname' => 'other'], $account],
        [$claims, [...$account, 'email' => 'other@example.invalid']],
        [$claims, [...$account, 'userid' => '0']],
        [$claims, false],
      ]
      as [$foreignClaims, $foreignAccount]
    ) {
      self::assertFalse(
        realStackClaimsMatchAccount($foreignClaims, $foreignAccount, self::LOGIN, self::EMAIL),
      );
    }
  }

  public function testEducationTargetMustMatchAccountAndMarkerTogether(): void
  {
    $claims = (object) ['loginid' => 41, 'userId' => 88, 'loginname' => self::LOGIN];
    $account = [
      'loginid' => 41,
      'userid' => 88,
      'loginname' => self::LOGIN,
      'email' => self::EMAIL,
    ];
    $education = [
      'id' => '73',
      'institution' => self::MARKER,
      'loginid' => '41',
      'userid' => '88',
    ];
    self::assertTrue(
      realStackEducationMatchesAccount(
        $claims,
        $account,
        $education,
        self::LOGIN,
        self::EMAIL,
        self::MARKER,
        73,
      ),
    );
    foreach (
      [
        [...$education, 'id' => '74'],
        [...$education, 'institution' => 'foreign'],
        [...$education, 'loginid' => '42'],
        [...$education, 'userid' => '89'],
      ]
      as $foreignEducation
    ) {
      self::assertFalse(
        realStackEducationMatchesAccount(
          $claims,
          $account,
          $foreignEducation,
          self::LOGIN,
          self::EMAIL,
          self::MARKER,
          73,
        ),
      );
    }
  }

  public function testRegistrationCollisionCallbacksFailClosedWithoutDatabase(): void
  {
    $calls = [];
    assertRealStackRegistrationAvailable(
      function (string $candidate) use (&$calls): bool {
        $calls[] = 'login:' . $candidate;
        return false;
      },
      function (string $candidate) use (&$calls): bool {
        $calls[] = 'email:' . $candidate;
        return false;
      },
      self::LOGIN,
      self::EMAIL,
    );
    self::assertCount(2, $calls);

    foreach (['login', 'email'] as $collision) {
      try {
        assertRealStackRegistrationAvailable(
          fn() => $collision === 'login',
          fn() => $collision === 'email',
          self::LOGIN,
          self::EMAIL,
        );
        self::fail("$collision collision unexpectedly passed");
      } catch (RuntimeException) {
        self::assertTrue(true);
      }
    }
  }

  public function testOnlyOwnedGetRoutesAndExplicitPostRoutesAreAdmitted(): void
  {
    foreach (
      [
        ['GET', '/me', true, false],
        ['GET', '/me/education', true, false],
        ['GET', '/me/education/73/files', true, true],
        ['GET', '/me/education/73/files/9', true, true],
        ['POST', '/createOrUpdateUser', false, false],
        ['POST', '/login', false, false],
        ['POST', '/me/education', true, false],
        ['POST', '/me/education/73/files', true, true],
      ]
      as [$method, $path, $account, $education]
    ) {
      assertRealStackRouteAllowed($method, $path, $account, $education);
    }
    foreach (
      [
        ['HEAD', '/me', true, false],
        ['OPTIONS', '/me/education', true, false],
        ['GET', '/foreign', true, false],
        ['GET', '/me/education/74/files', true, false],
        ['POST', '/me/education/73/files', true, false],
        ['POST', '/me/education', false, false],
        ['PUT', '/me/education', true, false],
        ['PATCH', '/me/education/73/files', true, true],
        ['DELETE', '/me/education/73/files/9', true, true],
      ]
      as [$method, $path, $account, $education]
    ) {
      try {
        assertRealStackRouteAllowed($method, $path, $account, $education);
        self::fail("$method $path unexpectedly passed route policy");
      } catch (RuntimeException) {
        self::assertTrue(true);
      }
    }
  }

  public function testGuardDiagnosticsDoNotExposeExceptionDetailsOrUnsafePaths(): void
  {
    $diagnostic = realStackGuardDiagnostic(
      new RuntimeException('secret token and SQL parameters must not appear'),
      'GET',
      '/me?token=secret',
      503,
    );
    self::assertSame(
      'real-stack guard rejected status=503 method=GET path=[invalid-path] exception=RuntimeException',
      $diagnostic,
    );
    self::assertStringNotContainsString('secret', $diagnostic);
  }
}

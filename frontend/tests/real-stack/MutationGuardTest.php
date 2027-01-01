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

  public function testSkillPolicyRejectsUnownedTargetsAndUnexpectedPayloads(): void
  {
    $call = fn($method, $path, $body, $account, $list, $item) => assertRealStackMutationAllowed(
      $method,
      $path,
      $body,
      self::MARKER,
      self::LOGIN,
      self::EMAIL,
      self::PASSWORD,
      $account,
      false,
      null,
      false,
      $list,
      $item,
    );
    $call('POST', '/me/skill-lists', ['category' => 'other', 'title' => null], true, false, false);
    $call(
      'POST',
      '/me/skill-lists/7/items/batch',
      ['items' => [['name' => self::MARKER]]],
      true,
      true,
      false,
    );
    $call('DELETE', '/me/skill-items/8', null, true, false, true);
    foreach (
      [
        ['POST', '/me/skill-lists', ['category' => 'other', 'title' => null], false, false, false],
        [
          'POST',
          '/me/skill-lists',
          ['category' => 'technical', 'title' => null],
          true,
          false,
          false,
        ],
        [
          'POST',
          '/me/skill-lists/7/items/batch',
          ['items' => [['name' => self::MARKER]]],
          true,
          false,
          false,
        ],
        [
          'POST',
          '/me/skill-lists/7/items/batch',
          ['items' => [['name' => 'foreign']]],
          true,
          true,
          false,
        ],
        [
          'POST',
          '/me/skill-lists/7/items/batch',
          ['items' => [['name' => self::MARKER, 'level' => null]]],
          true,
          true,
          false,
        ],
        ['DELETE', '/me/skill-items/8', null, true, false, false],
        ['DELETE', '/me/skill-items/8', [], true, false, true],
      ]
      as $args
    ) {
      try {
        $call(...$args);
        self::fail('Unexpected skill mutation accepted');
      } catch (RuntimeException) {
        self::assertTrue(true);
      }
    }
    assertRealStackRouteAllowed('DELETE', '/me/skill-items/8', true, false, false, false, true);
    foreach (
      [['DELETE', '/me/skill-items/8'], ['POST', '/me/skill-lists/7/items/batch']]
      as [$method, $path]
    ) {
      try {
        assertRealStackRouteAllowed($method, $path, true, false);
        self::fail('Unowned skill route accepted');
      } catch (RuntimeException) {
        self::assertTrue(true);
      }
    }
  }

  public function testSkillTargetsRequireExactOwnerAndMarker(): void
  {
    $account = ['userid' => '5'];
    $list = ['id' => '7', 'userid' => '5', 'category' => 'other', 'title' => null];
    $item = [
      'id' => '8',
      'userid' => '5',
      'list_userid' => '5',
      'category' => 'other',
      'title' => null,
      'name' => self::MARKER,
    ];
    self::assertTrue(realStackSkillListMatchesAccount($list, $account, 7));
    self::assertTrue(realStackSkillItemMatchesAccount($item, $account, 8, self::MARKER));
    foreach (
      ['userid' => '6', 'category' => 'technical', 'title' => 'foreign', 'id' => '9']
      as $key => $value
    ) {
      self::assertFalse(realStackSkillListMatchesAccount([...$list, $key => $value], $account, 7));
      self::assertFalse(
        realStackSkillItemMatchesAccount([...$item, $key => $value], $account, 8, self::MARKER),
      );
    }
    self::assertFalse(
      realStackSkillItemMatchesAccount([...$item, 'list_userid' => '6'], $account, 8, self::MARKER),
    );
    self::assertFalse(
      realStackSkillItemMatchesAccount([...$item, 'name' => 'foreign'], $account, 8, self::MARKER),
    );
    self::assertFalse(realStackSkillItemMatchesAccount($item, [], 8, self::MARKER));
  }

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
      if ($method !== 'DELETE') {
        $this->assertRejected($method, '/me/education/1');
      }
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

  public function testEducationDeleteRequiresOwnedMarkedTargetAndEmptyBody(): void
  {
    assertRealStackRouteAllowed('DELETE', '/me/education/73', true, true);
    assertRealStackMutationAllowed(
      'DELETE',
      '/me/education/73',
      null,
      self::MARKER,
      self::LOGIN,
      self::EMAIL,
      self::PASSWORD,
      true,
      true,
      null,
    );
    $this->assertRejected('DELETE', '/me/education/73', null, false, true);
    $this->assertRejected('DELETE', '/me/education/73', null, true, false);
    $this->assertRejected('DELETE', '/me/education/73', ['unexpected' => true], true, true);
    $this->assertRejected('DELETE', '/me/education/0', null, true, true);
    foreach ([[false, true], [true, false]] as [$account, $education]) {
      try {
        assertRealStackRouteAllowed('DELETE', '/me/education/73', $account, $education);
        self::fail('Unowned education delete admitted');
      } catch (RuntimeException) {
        self::assertTrue(true);
      }
    }
    assertRealStackRouteAllowed('GET', '/__real_stack_education_check', true, false);
    try {
      assertRealStackRouteAllowed('GET', '/__real_stack_education_check', false, false);
      self::fail('Unauthenticated education check admitted');
    } catch (RuntimeException) {
      self::assertTrue(true);
    }
  }

  public function testEducationFileCheckRequiresExactIdentityAndOwner(): void
  {
    $account = ['userid' => '88'];
    $row = [
      'id' => '42',
      'userid' => '88',
      'education_id' => '73',
      'experience_id' => null,
      'file_name' => self::MARKER . '.pdf',
    ];
    self::assertTrue(realStackEducationFileMatchesAccount($row, $account, 73, 42, self::MARKER));
    foreach (
      [
        ['id', '43'],
        ['userid', '89'],
        ['education_id', '74'],
        ['experience_id', '1'],
        ['file_name', 'foreign.pdf'],
      ]
      as [$key, $value]
    ) {
      $foreign = $row;
      $foreign[$key] = $value;
      self::assertFalse(
        realStackEducationFileMatchesAccount($foreign, $account, 73, 42, self::MARKER),
      );
    }
    self::assertFalse(realStackEducationFileMatchesAccount($row, [], 73, 42, self::MARKER));
    self::assertFalse(realStackEducationFileMatchesAccount(false, $account, 73, 42, self::MARKER));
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

  public function testExperiencePolicyRequiresExactPayloadAndOwnedTarget(): void
  {
    $body = [
      'category' => 'Arbeit',
      'employer' => self::MARKER,
      'position' => 'real-stack',
      'responsibilities' => 'real-stack',
      'start_date' => '2020-01-01',
      'end_date' => null,
    ];
    assertRealStackMutationAllowed(
      'POST',
      '/me/experience',
      $body,
      self::MARKER,
      self::LOGIN,
      self::EMAIL,
      self::PASSWORD,
      true,
      false,
      null,
    );
    $this->assertRejected(
      'POST',
      '/me/experience',
      [...$body, 'end_date' => ''],
      true,
      false,
      null,
    );
    $this->assertRejected(
      'POST',
      '/me/experience',
      [...$body, 'employer' => 'foreign'],
      true,
      false,
      null,
    );
    $this->assertRejected('POST', '/me/experience', [...$body, 'extra' => 'x'], true, false, null);
    $this->assertRejected('POST', '/me/experience', $body, false, false, null);
    $this->assertRejected('DELETE', '/me/experience/73', null, true, false, null);
    assertRealStackMutationAllowed(
      'DELETE',
      '/me/experience/73',
      null,
      self::MARKER,
      self::LOGIN,
      self::EMAIL,
      self::PASSWORD,
      true,
      false,
      null,
      true,
    );
    assertRealStackRouteAllowed('DELETE', '/me/experience/73', true, false, true);
    foreach (
      [
        ['DELETE', '/me/experience/73', true, false, false],
        ['DELETE', '/me/experience/0', true, false, true],
        ['GET', '/me/experience/73/files', true, false, false],
      ]
      as $route
    ) {
      try {
        assertRealStackRouteAllowed(...$route);
        self::fail('Unowned experience route unexpectedly admitted');
      } catch (RuntimeException) {
        self::assertTrue(true);
      }
    }
    $this->assertRejected('PUT', '/me/experience/73', $body);
    $claims = (object) ['loginid' => 41, 'userId' => 88, 'loginname' => self::LOGIN];
    $account = [
      'loginid' => 41,
      'userid' => 88,
      'loginname' => self::LOGIN,
      'email' => self::EMAIL,
    ];
    $row = ['id' => 73, 'employer' => self::MARKER, 'loginid' => 41, 'userid' => 88];
    self::assertTrue(
      realStackExperienceMatchesAccount(
        $claims,
        $account,
        $row,
        self::LOGIN,
        self::EMAIL,
        self::MARKER,
        73,
      ),
    );
    foreach (
      [['id' => 74], ['employer' => 'foreign'], ['loginid' => 42], ['userid' => 89]]
      as $changed
    ) {
      self::assertFalse(
        realStackExperienceMatchesAccount(
          $claims,
          $account,
          [...$row, ...$changed],
          self::LOGIN,
          self::EMAIL,
          self::MARKER,
          73,
        ),
      );
    }
  }

  public function testPreflightIsRestrictedToBrowserRoutesAndHeaders(): void
  {
    assertRealStackPreflightAllowed(
      'http://127.0.0.1:43177',
      'DELETE',
      '/me/experience/73',
      'x-expected-login-id,x-expected-session-id',
    );
    assertRealStackPreflightAllowed(
      'http://127.0.0.1:43177',
      'DELETE',
      '/me/education/73',
      'x-expected-login-id,x-expected-session-id',
    );
    foreach (
      [
        ['http://evil.invalid', 'DELETE', '/me/experience/73', ''],
        ['http://127.0.0.1:43177', 'DELETE', '/me/education/0', ''],
        ['http://127.0.0.1:43177', 'PUT', '/me/experience/73', ''],
        ['http://127.0.0.1:43177', 'POST', '/me/experience', 'authorization'],
      ]
      as $arguments
    ) {
      try {
        assertRealStackPreflightAllowed(...$arguments);
        self::fail('Unexpected preflight admitted');
      } catch (RuntimeException) {
        self::assertTrue(true);
      }
    }
  }
}

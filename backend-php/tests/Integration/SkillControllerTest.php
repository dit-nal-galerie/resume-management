<?php

declare(strict_types=1);

use App\Controllers\SkillController;
use App\Services\SkillService;
use PHPUnit\Framework\TestCase;
use Slim\Factory\AppFactory;

final class SkillControllerTest extends TestCase
{
  use TestHelpers;

  private PDO $db;
  private SkillController $controller;

  protected function setUp(): void
  {
    $this->db = new PDO('sqlite::memory:');
    $this->db->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $this->db->exec('CREATE TABLE users (userid INTEGER PRIMARY KEY, loginid INTEGER NOT NULL)');
    $this->db->exec(
      'CREATE TABLE user_skills (
        id INTEGER PRIMARY KEY AUTOINCREMENT, userid INTEGER NOT NULL, skill_name VARCHAR(100) NOT NULL,
        level INTEGER NOT NULL DEFAULT 1 CHECK(level BETWEEN 1 AND 5), display_order INTEGER NOT NULL DEFAULT 0,
        CONSTRAINT uq_user_skills_user_name UNIQUE(userid, skill_name),
        FOREIGN KEY(userid) REFERENCES users(userid) ON DELETE CASCADE
      )',
    );
    $this->db->exec('INSERT INTO users (userid, loginid) VALUES (10, 1), (20, 2)');
    $this->controller = new SkillController(new SkillService($this->db));
  }

  public function testListsOnlyAuthenticatedOwnersSkillsAndForeignDeleteIsNotFound(): void
  {
    $this->db->exec(
      "INSERT INTO user_skills (id, userid, skill_name) VALUES (1, 10, 'PHP'), (2, 20, 'Rust')",
    );
    $listed = $this->controller->list($this->makeAuthRequest(), $this->makeResponse());
    self::assertSame(
      [['id' => 1, 'skillName' => 'PHP', 'level' => 1, 'displayOrder' => 0]],
      $this->jsonBody($listed)['skills'],
    );

    $deleted = $this->controller->delete(
      $this->makeAuthRequest('DELETE', '/me/skills/2'),
      $this->makeResponse(),
      ['id' => '2'],
    );
    self::assertSame(404, $deleted->getStatusCode());
    self::assertSame(
      1,
      (int) $this->db->query('SELECT COUNT(*) FROM user_skills WHERE id=2')->fetchColumn(),
    );
  }

  public function testValidatesNameLevelAndOrderBoundaries(): void
  {
    foreach (
      [
        ['skillName' => '', 'level' => 1],
        ['skillName' => str_repeat('x', 101), 'level' => 1],
        ['skillName' => 'PHP', 'level' => 0],
        ['skillName' => 'PHP', 'level' => 6],
        ['skillName' => 'PHP', 'level' => '1'],
        ['skillName' => 'PHP', 'level' => 1, 'displayOrder' => -1],
      ]
      as $body
    ) {
      $response = $this->controller->create(
        $this->makeAuthRequest('POST', '/me/skills', $body),
        $this->makeResponse(),
      );
      self::assertSame(400, $response->getStatusCode());
      self::assertSame(
        'backend.error.validation.invalidSkill',
        $this->jsonBody($response)['error'],
      );
    }

    $response = $this->controller->create(
      $this->makeAuthRequest('POST', '/me/skills', [
        'skillName' => str_repeat('ü', 100),
        'level' => 5,
      ]),
      $this->makeResponse(),
    );
    self::assertSame(201, $response->getStatusCode());
    self::assertSame(5, $this->jsonBody($response)['skill']['level']);
  }

  public function testDuplicateAndCaseCollisionReturnConflictWithoutRaceWindow(): void
  {
    foreach (['Rust', 'rust'] as $name) {
      $response = $this->controller->create(
        $this->makeAuthRequest('POST', '/me/skills', ['skillName' => $name]),
        $this->makeResponse(),
      );
      self::assertSame(201, $response->getStatusCode());
    }
    $duplicate = $this->controller->create(
      $this->makeAuthRequest('POST', '/me/skills', ['skillName' => 'Rust']),
      $this->makeResponse(),
    );
    self::assertSame(409, $duplicate->getStatusCode());
    self::assertSame('backend.error.conflict.skillExists', $this->jsonBody($duplicate)['error']);
  }

  public function testUnauthenticatedRequestIsRejected(): void
  {
    $response = $this->controller->list($this->makeRequest(), $this->makeResponse());
    self::assertSame(401, $response->getStatusCode());
    self::assertSame('backend.error.auth.unauthorized', $this->jsonBody($response)['error']);
  }

  public function testRegisteredSkillRoutesRejectMissingOrMismatchedIdentityWithoutMutation(): void
  {
    $this->db->exec("INSERT INTO user_skills (id, userid, skill_name) VALUES (9, 20, 'Foreign')");
    $app = AppFactory::create();
    $register = require __DIR__ . '/../../src/Routes/api.php';
    $register($app);
    $app->addRoutingMiddleware();
    $app->addErrorMiddleware(false, false, false);

    foreach (
      [
        ['GET', '/me/skills', []],
        ['POST', '/me/skills', ['skillName' => 'New skill']],
        ['DELETE', '/me/skills/9', []],
      ]
      as [$method, $path, $body]
    ) {
      $request = fn(?string $expected) => $this->makeRequest(
        $method,
        $path,
        $body,
        [],
        $this->makeToken(['loginid' => 1]),
      )->withHeader('X-Expected-Login-Id', $expected ?? '');

      $missing = $app->handle($request(null));
      self::assertSame(400, $missing->getStatusCode(), "missing header: $method $path");
      self::assertSame(
        'backend.error.auth.expectedLoginIdRequired',
        $this->jsonBody($missing)['error'],
      );

      $mismatch = $app->handle($request('2'));
      self::assertSame(409, $mismatch->getStatusCode(), "mismatch: $method $path");
      self::assertSame('backend.error.auth.identityChanged', $this->jsonBody($mismatch)['error']);
    }

    self::assertSame(
      [['id' => 9, 'userid' => 20, 'skill_name' => 'Foreign', 'level' => 1, 'display_order' => 0]],
      $this->db->query('SELECT * FROM user_skills')->fetchAll(PDO::FETCH_ASSOC),
    );
  }
}

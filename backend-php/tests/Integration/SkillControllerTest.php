<?php

declare(strict_types=1);

use App\Controllers\SkillController;
use App\Services\SkillListService;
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
    $this->db->exec("CREATE TABLE skill_lists (
      id INTEGER PRIMARY KEY AUTOINCREMENT, userid INTEGER NOT NULL,
      category TEXT NOT NULL, title TEXT NULL, display_order INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY(userid) REFERENCES users(userid) ON DELETE CASCADE
    )");
    $this->db->exec("CREATE TABLE skill_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT, list_id INTEGER NOT NULL, userid INTEGER NOT NULL,
      name TEXT NOT NULL, name_key BLOB NOT NULL, level TEXT NULL, show_level INTEGER NOT NULL DEFAULT 0,
      display_order INTEGER NOT NULL DEFAULT 0, UNIQUE(userid, name_key),
      FOREIGN KEY(list_id) REFERENCES skill_lists(id) ON DELETE CASCADE
    )");
    $this->db->exec(
      'CREATE TABLE skill_level_preferences (userid INTEGER NOT NULL, category TEXT NOT NULL, show_level INTEGER NOT NULL, PRIMARY KEY(userid, category))',
    );
    $this->db->exec('INSERT INTO users (userid, loginid) VALUES (10, 1), (20, 2)');
    $this->controller = new SkillController(new SkillService($this->db));
  }

  public function testListsOnlyAuthenticatedOwnersSkillsAndForeignDeleteIsNotFound(): void
  {
    $this->db->exec(
      "INSERT INTO skill_lists (id, userid, category, title) VALUES (1, 10, 'other', NULL), (2, 20, 'other', NULL)",
    );
    $this->db->exec(
      "INSERT INTO skill_items (id, list_id, userid, name, name_key, level) VALUES (1, 1, 10, 'PHP', X'706870', '1'), (2, 2, 20, 'Rust', X'72757374', '1')",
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
      (int) $this->db->query('SELECT COUNT(*) FROM skill_items WHERE id=2')->fetchColumn(),
    );
  }

  public function testValidatesNameLevelAndOrderBoundaries(): void
  {
    foreach (
      [
        ['skillName' => '', 'level' => 1],
        ['skillName' => str_repeat('x', 101), 'level' => 1],
        ['skillName' => str_repeat("\u{FDFA}", 13), 'level' => 1],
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
    $first = $this->controller->create(
      $this->makeAuthRequest('POST', '/me/skills', ['skillName' => 'Rust']),
      $this->makeResponse(),
    );
    self::assertSame(201, $first->getStatusCode());
    $caseCollision = $this->controller->create(
      $this->makeAuthRequest('POST', '/me/skills', ['skillName' => 'rust']),
      $this->makeResponse(),
    );
    self::assertSame(409, $caseCollision->getStatusCode());
    $duplicate = $this->controller->create(
      $this->makeAuthRequest('POST', '/me/skills', ['skillName' => 'Rust']),
      $this->makeResponse(),
    );
    self::assertSame(409, $duplicate->getStatusCode());
    self::assertSame('backend.error.conflict.skillExists', $this->jsonBody($duplicate)['error']);
  }

  public function testLegacyWritesUseDefaultOtherListAndAreVisibleWithSameItemId(): void
  {
    $created = $this->controller->create(
      $this->makeAuthRequest('POST', '/me/skills', [
        'skillName' => 'PHP',
        'level' => 4,
        'displayOrder' => 3,
      ]),
      $this->makeResponse(),
    );
    self::assertSame(201, $created->getStatusCode());
    $legacy = $this->jsonBody($created)['skill'];
    $lists = new SkillListService($this->db);
    $ownerLists = $lists->lists(1);
    self::assertCount(1, $ownerLists);
    self::assertSame('other', $ownerLists[0]['category']);
    self::assertNull($ownerLists[0]['title']);
    $items = $lists->items(1, $ownerLists[0]['id']);
    self::assertSame($legacy['id'], $items[0]['id']);
    self::assertSame('PHP', $items[0]['name']);
    self::assertSame('4', $items[0]['level']);

    $createdViaLists = $lists->addItems(1, $ownerLists[0]['id'], [
      [
        'name' => 'php',
        'level' => null,
        'showLevel' => false,
        'displayOrder' => 0,
      ],
    ]);
    self::assertCount(1, $createdViaLists);
    $legacyDuplicate = $this->controller->create(
      $this->makeAuthRequest('POST', '/me/skills', ['skillName' => 'PHP']),
      $this->makeResponse(),
    );
    self::assertSame(409, $legacyDuplicate->getStatusCode());
  }

  public function testUnauthenticatedRequestIsRejected(): void
  {
    $response = $this->controller->list($this->makeRequest(), $this->makeResponse());
    self::assertSame(401, $response->getStatusCode());
    self::assertSame('backend.error.auth.unauthorized', $this->jsonBody($response)['error']);
  }

  public function testRegisteredSkillRoutesRejectMissingOrMismatchedIdentityWithoutMutation(): void
  {
    $this->db->exec(
      "INSERT INTO skill_lists (id, userid, category, title) VALUES (9, 20, 'other', NULL)",
    );
    $this->db->exec(
      "INSERT INTO skill_items (id, list_id, userid, name, name_key, level) VALUES (9, 9, 20, 'Foreign', X'666f726569676e', '1')",
    );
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
      [
        [
          'id' => 9,
          'list_id' => 9,
          'userid' => 20,
          'name' => 'Foreign',
          'name_key' => 'foreign',
          'level' => '1',
          'show_level' => 0,
          'display_order' => 0,
        ],
      ],
      $this->db->query('SELECT * FROM skill_items')->fetchAll(PDO::FETCH_ASSOC),
    );
  }
}

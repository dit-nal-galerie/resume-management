<?php

declare(strict_types=1);

use App\Controllers\SkillListController;
use App\Services\SkillListService;
use PHPUnit\Framework\TestCase;

final class SkillListControllerTest extends TestCase
{
  use TestHelpers;

  private PDO $db;
  private SkillListController $controller;

  protected function setUp(): void
  {
    $this->db = new PDO('sqlite::memory:');
    $this->db->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $this->db->exec('PRAGMA foreign_keys = ON');
    $this->db->exec('CREATE TABLE users (userid INTEGER PRIMARY KEY, loginid INTEGER NOT NULL)');
    $this->db->exec(
      "CREATE TABLE skill_lists (id INTEGER PRIMARY KEY AUTOINCREMENT, userid INTEGER NOT NULL, category TEXT NOT NULL CHECK(category IN ('professional','technical','soft','languages','other')), title TEXT NULL, display_order INTEGER NOT NULL DEFAULT 0, FOREIGN KEY(userid) REFERENCES users(userid) ON DELETE CASCADE)",
    );
    $this->db->exec(
      'CREATE TABLE skill_level_preferences (userid INTEGER NOT NULL, category TEXT NOT NULL, show_level INTEGER NOT NULL, PRIMARY KEY(userid, category), FOREIGN KEY(userid) REFERENCES users(userid) ON DELETE CASCADE)',
    );
    $this->db->exec(
      'CREATE TABLE skill_items (id INTEGER PRIMARY KEY AUTOINCREMENT, userid INTEGER NOT NULL, list_id INTEGER NOT NULL, name TEXT NOT NULL, name_key BLOB NOT NULL CHECK (length(name_key) BETWEEN 1 AND 400), level TEXT NULL, show_level INTEGER NOT NULL DEFAULT 0, display_order INTEGER NOT NULL DEFAULT 0, UNIQUE(userid, name_key), FOREIGN KEY(userid) REFERENCES users(userid) ON DELETE CASCADE, FOREIGN KEY(list_id) REFERENCES skill_lists(id) ON DELETE CASCADE)',
    );
    $this->db->exec('INSERT INTO users (userid, loginid) VALUES (10, 1), (20, 2)');
    $this->controller = new SkillListController(new SkillListService($this->db));
  }

  public function testCreatesListsAndBatchItemsAndListsOnlyOwnerData(): void
  {
    $created = $this->controller->createList(
      $this->makeAuthRequest('POST', '/me/skill-lists', ['category' => 'technical']),
      $this->makeResponse(),
    );
    self::assertSame(201, $created->getStatusCode());
    $listId = $this->jsonBody($created)['list']['id'];

    $batch = $this->controller->addItems(
      $this->makeAuthRequest('POST', "/me/skill-lists/$listId/items/batch", [
        'items' => [
          ['name' => 'PHP', 'level' => 'advanced', 'showLevel' => true],
          ['name' => 'SQL'],
        ],
      ]),
      $this->makeResponse(),
      ['listId' => (string) $listId],
    );
    self::assertSame(201, $batch->getStatusCode());
    self::assertTrue($this->jsonBody($batch)['items'][0]['showLevel']);
    self::assertCount(2, $this->jsonBody($batch)['items']);
    self::assertSame($listId, $this->jsonBody($batch)['items'][0]['listId']);
    self::assertCount(
      1,
      $this->jsonBody($this->controller->lists($this->makeAuthRequest(), $this->makeResponse()))[
        'lists'
      ],
    );
  }

  public function testRejectsUnknownCategoryAndInvalidLanguageLevelWithoutPartialBatch(): void
  {
    foreach (
      [['category' => 'unknown'], ['category' => 'languages', 'title' => str_repeat('x', 256)]]
      as $body
    ) {
      self::assertSame(
        400,
        $this->controller
          ->createList(
            $this->makeAuthRequest('POST', '/me/skill-lists', $body),
            $this->makeResponse(),
          )
          ->getStatusCode(),
      );
    }

    $list = $this->controller->createList(
      $this->makeAuthRequest('POST', '/me/skill-lists', [
        'category' => 'languages',
        'title' => null,
      ]),
      $this->makeResponse(),
    );
    $listId = $this->jsonBody($list)['list']['id'];
    $invalid = $this->controller->addItems(
      $this->makeAuthRequest('POST', "/me/skill-lists/$listId/items", [
        'items' => [
          ['name' => 'English', 'level' => 'fluent'],
          ['name' => 'German', 'level' => 'B2'],
        ],
      ]),
      $this->makeResponse(),
      ['listId' => (string) $listId],
    );
    self::assertSame(400, $invalid->getStatusCode());
    self::assertSame(0, (int) $this->db->query('SELECT COUNT(*) FROM skill_items')->fetchColumn());
  }

  public function testListAndItemUpdateDeleteLifecycle(): void
  {
    $list = $this->controller->createList(
      $this->makeAuthRequest('POST', '/me/skill-lists', [
        'category' => 'technical',
        'title' => 'Tools',
      ]),
      $this->makeResponse(),
    );
    $listId = $this->jsonBody($list)['list']['id'];
    $added = $this->controller->addItems(
      $this->makeAuthRequest('POST', "/me/skill-lists/$listId/items", ['name' => 'PHP']),
      $this->makeResponse(),
      ['listId' => (string) $listId],
    );
    $itemId = $this->jsonBody($added)['items'][0]['id'];

    $updatedItem = $this->controller->updateItem(
      $this->makeAuthRequest('PUT', "/me/skill-items/$itemId", [
        'name' => 'PHP 8',
        'level' => 'advanced',
      ]),
      $this->makeResponse(),
      ['id' => (string) $itemId],
    );
    self::assertSame(200, $updatedItem->getStatusCode());

    $updatedList = $this->controller->updateList(
      $this->makeAuthRequest('PUT', "/me/skill-lists/$listId", [
        'category' => 'professional',
        'title' => null,
      ]),
      $this->makeResponse(),
      ['id' => (string) $listId],
    );
    self::assertSame(200, $updatedList->getStatusCode());
    self::assertSame(
      200,
      $this->controller
        ->deleteItem(
          $this->makeAuthRequest('DELETE', "/me/skill-items/$itemId"),
          $this->makeResponse(),
          ['id' => (string) $itemId],
        )
        ->getStatusCode(),
    );
    self::assertSame(
      200,
      $this->controller
        ->deleteList(
          $this->makeAuthRequest('DELETE', "/me/skill-lists/$listId"),
          $this->makeResponse(),
          ['id' => (string) $listId],
        )
        ->getStatusCode(),
    );
  }

  public function testForeignListAndItemsAreNotReadableOrMutableAndUnauthenticatedIsRejected(): void
  {
    $this->db->exec("INSERT INTO skill_lists (id, userid, category) VALUES (1, 20, 'technical')");
    $this->db->exec(
      "INSERT INTO skill_items (id, userid, list_id, name, name_key) VALUES (1, 20, 1, 'Foreign', X'666f726569676e')",
    );
    $foreign = $this->controller->items(
      $this->makeAuthRequest('GET', '/me/skill-lists/1/items'),
      $this->makeResponse(),
      ['listId' => '1'],
    );
    self::assertSame(404, $foreign->getStatusCode());
    $delete = $this->controller->deleteItem(
      $this->makeAuthRequest('DELETE', '/me/skill-items/1'),
      $this->makeResponse(),
      ['id' => '1'],
    );
    self::assertSame(404, $delete->getStatusCode());
    self::assertSame(
      401,
      $this->controller->lists($this->makeRequest(), $this->makeResponse())->getStatusCode(),
    );
    self::assertSame(
      1,
      (int) $this->db->query('SELECT COUNT(*) FROM skill_items WHERE id=1')->fetchColumn(),
    );
  }

  public function testNameKeyUsesNfkcAndFullUnicodeCaseFold(): void
  {
    self::assertSame(SkillListService::nameKey('Straße'), SkillListService::nameKey('STRASSE'));
    self::assertSame(
      SkillListService::nameKey('Ｋｅｙｂｏａｒｄ'),
      SkillListService::nameKey('keyboard'),
    );
  }

  public function testCategoryLevelPreferenceDefaultsUpdatesAndEnforcesOwnership(): void
  {
    $defaults = $this->controller->levelPreferences(
      $this->makeAuthRequest(),
      $this->makeResponse(),
    );
    self::assertSame(
      [
        'professional' => true,
        'technical' => true,
        'soft' => true,
        'languages' => true,
        'other' => false,
      ],
      $this->jsonBody($defaults)['preferences'],
    );
    $updated = $this->controller->updateLevelPreference(
      $this->makeAuthRequest('PUT', '/me/skill-level-preferences', [
        'category' => 'technical',
        'showLevel' => false,
      ]),
      $this->makeResponse(),
    );
    self::assertSame(200, $updated->getStatusCode());
    self::assertFalse(
      $this->jsonBody(
        $this->controller->levelPreferences($this->makeAuthRequest(), $this->makeResponse()),
      )['preferences']['technical'],
    );
    self::assertTrue(
      $this->jsonBody(
        $this->controller->levelPreferences(
          $this->makeRequest('GET', '/', [], [], $this->makeToken(['loginid' => 2])),
          $this->makeResponse(),
        ),
      )['preferences']['technical'],
    );
    self::assertSame(
      400,
      $this->controller
        ->updateLevelPreference(
          $this->makeAuthRequest('PUT', '/me/skill-level-preferences', [
            'category' => 'Technical',
            'showLevel' => true,
          ]),
          $this->makeResponse(),
        )
        ->getStatusCode(),
    );
  }

  public function testTitlesAndLevelsAreCategorySpecificAndCategoryChangeIsAtomic(): void
  {
    $badTitle = $this->controller->createList(
      $this->makeAuthRequest('POST', '/me/skill-lists', [
        'category' => 'professional',
        'title' => 'Not allowed',
      ]),
      $this->makeResponse(),
    );
    self::assertSame(400, $badTitle->getStatusCode());

    $professional = $this->jsonBody(
      $this->controller->createList(
        $this->makeAuthRequest('POST', '/me/skill-lists', ['category' => 'professional']),
        $this->makeResponse(),
      ),
    )['list'];
    $created = $this->controller->addItems(
      $this->makeAuthRequest('POST', '/me/skill-lists/' . $professional['id'] . '/items', [
        'name' => 'Leadership',
        'level' => 'basic',
        'showLevel' => false,
      ]),
      $this->makeResponse(),
      ['listId' => (string) $professional['id']],
    );
    self::assertSame(201, $created->getStatusCode());

    $badLevel = $this->controller->addItems(
      $this->makeAuthRequest('POST', '/me/skill-lists/' . $professional['id'] . '/items', [
        'name' => 'Invalid',
        'level' => 'fluent',
      ]),
      $this->makeResponse(),
      ['listId' => (string) $professional['id']],
    );
    self::assertSame(400, $badLevel->getStatusCode());
    $changeToOther = $this->controller->updateList(
      $this->makeAuthRequest('PUT', '/me/skill-lists/' . $professional['id'], [
        'category' => 'other',
        'title' => null,
      ]),
      $this->makeResponse(),
      ['id' => (string) $professional['id']],
    );
    self::assertSame(400, $changeToOther->getStatusCode());
    self::assertSame(
      'professional',
      $this->jsonBody($this->controller->lists($this->makeAuthRequest(), $this->makeResponse()))[
        'lists'
      ][0]['category'],
    );
  }

  public function testLanguageContractRetainsMutterspracheAndAcceptsNativeWhileOtherHasNoLevel(): void
  {
    $languageId = $this->jsonBody(
      $this->controller->createList(
        $this->makeAuthRequest('POST', '/me/skill-lists', ['category' => 'languages']),
        $this->makeResponse(),
      ),
    )['list']['id'];
    foreach (['A1', 'C2', 'Muttersprache', 'native'] as $level) {
      self::assertSame(
        201,
        $this->controller
          ->addItems(
            $this->makeAuthRequest('POST', "/me/skill-lists/$languageId/items", [
              'name' => 'Language ' . $level,
              'level' => $level,
            ]),
            $this->makeResponse(),
            ['listId' => (string) $languageId],
          )
          ->getStatusCode(),
      );
    }

    $otherId = $this->jsonBody(
      $this->controller->createList(
        $this->makeAuthRequest('POST', '/me/skill-lists', ['category' => 'other']),
        $this->makeResponse(),
      ),
    )['list']['id'];
    self::assertSame(
      201,
      $this->controller
        ->addItems(
          $this->makeAuthRequest('POST', "/me/skill-lists/$otherId/items", ['name' => 'Misc']),
          $this->makeResponse(),
          ['listId' => (string) $otherId],
        )
        ->getStatusCode(),
    );
    self::assertSame(
      400,
      $this->controller
        ->addItems(
          $this->makeAuthRequest('POST', "/me/skill-lists/$otherId/items", [
            'name' => 'Invalid misc',
            'level' => 'basic',
          ]),
          $this->makeResponse(),
          ['listId' => (string) $otherId],
        )
        ->getStatusCode(),
    );
  }

  public function testDuplicateKeyReturnsConflictAndBatchRollsBackAtomically(): void
  {
    $list = $this->controller->createList(
      $this->makeAuthRequest('POST', '/me/skill-lists', ['category' => 'technical']),
      $this->makeResponse(),
    );
    $listId = $this->jsonBody($list)['list']['id'];
    $first = $this->controller->addItems(
      $this->makeAuthRequest('POST', "/me/skill-lists/$listId/items", ['name' => 'Straße']),
      $this->makeResponse(),
      ['listId' => (string) $listId],
    );
    self::assertSame(201, $first->getStatusCode());

    $conflict = $this->controller->addItems(
      $this->makeAuthRequest('POST', "/me/skill-lists/$listId/items/batch", [
        'items' => [['name' => 'Other'], ['name' => 'STRASSE']],
      ]),
      $this->makeResponse(),
      ['listId' => (string) $listId],
    );
    self::assertSame(409, $conflict->getStatusCode());
    self::assertSame(1, (int) $this->db->query('SELECT COUNT(*) FROM skill_items')->fetchColumn());
  }
}

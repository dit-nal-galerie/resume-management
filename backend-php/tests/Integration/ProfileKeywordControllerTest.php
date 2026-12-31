<?php

declare(strict_types=1);

use App\Controllers\ProfileKeywordController;
use App\Services\ProfileKeywordService;
use PHPUnit\Framework\TestCase;

final class ProfileKeywordControllerTest extends TestCase
{
  use TestHelpers;

  private PDO $db;
  private ProfileKeywordController $controller;

  protected function setUp(): void
  {
    $this->db = new PDO('sqlite::memory:');
    $this->db->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $this->db->exec(
      'CREATE TABLE users (userid INTEGER PRIMARY KEY, loginid INTEGER NOT NULL, keywords VARCHAR(500) NULL)',
    );
    $this->db->exec('CREATE TABLE skill_lists (id INTEGER PRIMARY KEY, userid INTEGER NOT NULL)');
    $this->db->exec(
      'CREATE TABLE skill_items (id INTEGER PRIMARY KEY, list_id INTEGER NOT NULL, userid INTEGER NOT NULL, name TEXT NOT NULL, display_order INTEGER NOT NULL DEFAULT 0)',
    );
    $this->db->exec(
      'CREATE TABLE user_experience (id INTEGER PRIMARY KEY, userid INTEGER NOT NULL, start_date TEXT, employer TEXT, position TEXT, responsibilities TEXT)',
    );
    $this->db->exec(
      'CREATE TABLE user_education (id INTEGER PRIMARY KEY, userid INTEGER NOT NULL, start_date TEXT, institution TEXT, field_of_study TEXT, qualification TEXT)',
    );
    $this->db->exec('INSERT INTO users (userid, loginid) VALUES (10, 1)');
    $this->controller = new ProfileKeywordController(new ProfileKeywordService($this->db));
  }

  public function testGenerateAndEditedListSaveRoutesUseJwtOwnerAndValidateLimit(): void
  {
    $generated = $this->controller->generate(
      $this->makeRequest(
        'POST',
        '/me/generate-keywords',
        [],
        [],
        $this->makeToken(['loginid' => 1]),
      ),
      $this->makeResponse(),
    );
    self::assertSame(200, $generated->getStatusCode());
    self::assertSame([], $this->jsonBody($generated)['keywords']);

    $saved = $this->controller->save(
      $this->makeRequest(
        'PUT',
        '/me/keywords',
        ['keywords' => ['Rust']],
        [],
        $this->makeToken(['loginid' => 1]),
      ),
      $this->makeResponse(),
    );
    self::assertSame(['rust'], $this->jsonBody($saved)['keywords']);

    $invalid = $this->controller->generate(
      $this->makeRequest(
        'POST',
        '/me/generate-keywords',
        ['limit' => 21],
        [],
        $this->makeToken(['loginid' => 1]),
      ),
      $this->makeResponse(),
    );
    self::assertSame(400, $invalid->getStatusCode());
    self::assertSame(
      'backend.error.validation.invalidKeywords',
      $this->jsonBody($invalid)['error'],
    );
  }
}

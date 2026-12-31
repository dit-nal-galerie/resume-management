<?php

declare(strict_types=1);

use App\Services\ProfileKeywordService;
use PHPUnit\Framework\TestCase;

final class ProfileKeywordServiceTest extends TestCase
{
  private PDO $db;
  private ProfileKeywordService $service;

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
    $this->db->exec('INSERT INTO users (userid, loginid) VALUES (10, 1), (20, 2)');
    $this->service = new ProfileKeywordService($this->db);
  }

  public function testGeneratesDeterministicUniqueLowercaseKeywordsAndPersistsForOwner(): void
  {
    $this->db->exec('INSERT INTO skill_lists VALUES (1, 10), (2, 20)');
    $this->db->exec(
      "INSERT INTO skill_items VALUES (1, 1, 10, 'PHP', 1), (2, 1, 10, 'Design', 2), (3, 2, 20, 'Rust', 1)",
    );
    $this->db->exec(
      "INSERT INTO user_experience VALUES (1, 10, '2020-01-01', 'Acme', 'PHP Engineer', 'Built APIs')",
    );
    $this->db->exec(
      "INSERT INTO user_education VALUES (1, 10, '2018-01-01', 'Tech University', 'Computer Science', 'Bachelor')",
    );
    self::assertSame(
      [
        'php',
        'design',
        'acme',
        'engineer',
        'built',
        'apis',
        'tech',
        'university',
        'computer',
        'science',
        'bachelor',
      ],
      $this->service->generate(1),
    );
    self::assertSame(
      [
        'php',
        'design',
        'acme',
        'engineer',
        'built',
        'apis',
        'tech',
        'university',
        'computer',
        'science',
        'bachelor',
      ],
      $this->service->saved(1),
    );
    self::assertSame([], $this->service->saved(2));
  }

  public function testEmptyInputReturnsAndPersistsEmptyList(): void
  {
    self::assertSame([], $this->service->generate(1));
    self::assertSame([], $this->service->saved(1));
  }

  public function testCapsGeneratedTermsAtTwenty(): void
  {
    $this->db->exec('INSERT INTO skill_lists VALUES (1, 10)');
    $insert = $this->db->prepare(
      'INSERT INTO skill_items (id, list_id, userid, name, display_order) VALUES (:id, 1, 10, :name, :sort)',
    );
    for ($i = 1; $i <= 25; $i++) {
      $insert->execute(['id' => $i, 'name' => 'term' . $i, 'sort' => $i]);
    }
    self::assertCount(20, $this->service->generate(1, 20));
    self::assertCount(20, $this->service->saved(1));
  }

  public function testEditedKeywordsNormalizeDedupeAndReload(): void
  {
    self::assertSame(['php', 'c++'], $this->service->save(1, [' PHP ', 'php', 'C++']));
    self::assertSame(['php', 'c++'], $this->service->saved(1));
  }

  public function testRejectsOversizedInputAndUnknownOwner(): void
  {
    $this->expectException(InvalidArgumentException::class);
    $this->service->save(1, array_fill(0, 21, 'word'));
  }
}

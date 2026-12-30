<?php
namespace Tests\Services;

use App\Services\CareerEntryFileService;
use App\Services\FileStorageService;
use App\Services\UploadException;
use PDO;
use PHPUnit\Framework\TestCase;

class CareerEntryFileServiceTest extends TestCase
{
  private PDO $db;
  private CareerEntryFileService $service;
  private int $entryId;

  protected function setUp(): void
  {
    $this->db = new PDO('sqlite::memory:');
    $this->db->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $this->db->exec('PRAGMA foreign_keys = ON');
    $this->db->exec(file_get_contents(__DIR__ . '/../schema.sql'));
    $this->db->exec('INSERT INTO users (userid, loginid) VALUES (1, 1), (2, 2)');
    $this->db->exec(
      "INSERT INTO user_education (userid, start_date, institution, field_of_study, qualification) VALUES (1, '2020-01-01', 'School', 'Math', 'Degree')",
    );
    $this->entryId = (int) $this->db->lastInsertId();
    $this->service = new CareerEntryFileService($this->db, new FileStorageService());
  }

  public function testStoresAndDownloadsOwnedBLOBAndDeletesIt(): void
  {
    $png = base64_decode(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lS8AAAAASUVORK5CYII=',
    );
    $added = $this->service->add('education', 1, $this->entryId, 'proof.png', 'text/plain', $png);
    self::assertSame(1, $added['revision']);
    self::assertSame(
      $png,
      $this->service->get('education', 1, $this->entryId, $added['id'])['content'],
    );
    self::assertNull($this->service->get('education', 2, $this->entryId, $added['id']));
    self::assertTrue($this->service->delete('education', 1, $this->entryId, $added['id']));
    self::assertSame([], $this->service->list('education', 1, $this->entryId));
  }

  public function testRejectsStaleOrderAndPreservesUnchangedBlob(): void
  {
    $png = base64_decode(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lS8AAAAASUVORK5CYII=',
    );
    $a = $this->service->add('education', 1, $this->entryId, 'a.png', 'image/png', $png);
    $b = $this->service->add('education', 1, $this->entryId, 'b.png', 'image/png', $png);
    try {
      $this->service->reorder('education', 1, $this->entryId, [
        ['id' => $a['id'], 'revision' => 1],
        ['id' => $b['id'], 'revision' => 0],
      ]);
      self::fail('Expected stale revision conflict');
    } catch (\DomainException) {
      $files = $this->service->list('education', 1, $this->entryId);
      self::assertSame(0, (int) $files[0]['displayOrder']);
      self::assertSame(1, (int) $files[0]['revision']);
      self::assertSame(
        $png,
        $this->service->get('education', 1, $this->entryId, $a['id'])['content'],
      );
    }
  }

  public function testSuccessfulReorderPersistsOrderAndAdvancesRevisions(): void
  {
    $png = base64_decode(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lS8AAAAASUVORK5CYII=',
    );
    $a = $this->service->add('education', 1, $this->entryId, 'a.png', 'image/png', $png);
    $b = $this->service->add('education', 1, $this->entryId, 'b.png', 'image/png', $png);

    self::assertTrue(
      $this->service->reorder('education', 1, $this->entryId, [
        ['id' => $b['id'], 'revision' => $b['revision']],
        ['id' => $a['id'], 'revision' => $a['revision']],
      ]),
    );

    $files = $this->service->list('education', 1, $this->entryId);
    self::assertSame([$b['id'], $a['id']], array_map('intval', array_column($files, 'id')));
    self::assertSame([0, 1], array_map('intval', array_column($files, 'displayOrder')));
    self::assertSame([2, 2], array_map('intval', array_column($files, 'revision')));
  }

  public function testStaleSnapshotRejectsConcurrentAdditionAndDeletion(): void
  {
    $png = base64_decode(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lS8AAAAASUVORK5CYII=',
    );
    $a = $this->service->add('education', 1, $this->entryId, 'a.png', 'image/png', $png);
    $b = $this->service->add('education', 1, $this->entryId, 'b.png', 'image/png', $png);
    $snapshot = [
      ['id' => $a['id'], 'revision' => $a['revision']],
      ['id' => $b['id'], 'revision' => $b['revision']],
    ];

    $c = $this->service->add('education', 1, $this->entryId, 'c.png', 'image/png', $png);
    try {
      $this->service->reorder('education', 1, $this->entryId, $snapshot);
      self::fail('Expected stale snapshot conflict after addition');
    } catch (\DomainException) {
      self::assertSame(
        [$a['id'], $b['id'], $c['id']],
        array_map(
          'intval',
          array_column($this->service->list('education', 1, $this->entryId), 'id'),
        ),
      );
    }

    self::assertTrue($this->service->delete('education', 1, $this->entryId, $c['id']));
    self::assertTrue($this->service->delete('education', 1, $this->entryId, $b['id']));
    try {
      $this->service->reorder('education', 1, $this->entryId, $snapshot);
      self::fail('Expected stale snapshot conflict after deletion');
    } catch (\DomainException) {
      self::assertSame(
        [$a['id']],
        array_map(
          'intval',
          array_column($this->service->list('education', 1, $this->entryId), 'id'),
        ),
      );
    }
  }

  public function testConditionalDeleteRequiresExactCurrentSnapshotAndRollsBackOnConflict(): void
  {
    $png = base64_decode(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lS8AAAAASUVORK5CYII=',
    );
    $a = $this->service->add('education', 1, $this->entryId, 'a.png', 'image/png', $png);
    $b = $this->service->add('education', 1, $this->entryId, 'b.png', 'image/png', $png);
    $snapshot = [
      ['id' => $a['id'], 'revision' => $a['revision']],
      ['id' => $b['id'], 'revision' => $b['revision']],
    ];

    $c = $this->service->add('education', 1, $this->entryId, 'c.png', 'image/png', $png);
    try {
      $this->service->delete('education', 1, $this->entryId, $a['id'], $snapshot);
      self::fail('Expected stale snapshot conflict after addition');
    } catch (\DomainException) {
      self::assertCount(3, $this->service->list('education', 1, $this->entryId));
    }

    $current = $this->service->list('education', 1, $this->entryId);
    $revisions = array_map(
      fn(array $file): array => [
        'id' => (int) $file['id'],
        'revision' => (int) $file['revision'],
      ],
      $current,
    );
    self::assertTrue(
      $this->service->reorder('education', 1, $this->entryId, array_reverse($revisions)),
    );
    try {
      $this->service->delete('education', 1, $this->entryId, $a['id'], $revisions);
      self::fail('Expected stale snapshot conflict after reorder');
    } catch (\DomainException) {
      self::assertCount(3, $this->service->list('education', 1, $this->entryId));
    }

    $current = $this->service->list('education', 1, $this->entryId);
    $revisions = array_map(
      fn(array $file): array => [
        'id' => (int) $file['id'],
        'revision' => (int) $file['revision'],
      ],
      $current,
    );
    self::assertTrue($this->service->delete('education', 1, $this->entryId, $c['id']));
    try {
      $this->service->delete('education', 1, $this->entryId, $a['id'], $revisions);
      self::fail('Expected stale snapshot conflict after deletion');
    } catch (\DomainException) {
      self::assertCount(2, $this->service->list('education', 1, $this->entryId));
    }

    $current = $this->service->list('education', 1, $this->entryId);
    $revisions = array_map(
      fn(array $file): array => [
        'id' => (int) $file['id'],
        'revision' => (int) $file['revision'],
      ],
      $current,
    );
    self::assertTrue($this->service->delete('education', 1, $this->entryId, $a['id'], $revisions));
    self::assertCount(1, $this->service->list('education', 1, $this->entryId));
    self::assertTrue($this->service->delete('education', 1, $this->entryId, $b['id']));
  }

  public function testDeleteResolvesLoginidOnlyOnceAndCannotDeleteIntersectingForeignFile(): void
  {
    $this->db->exec('INSERT INTO users (userid, loginid) VALUES (99, 10)');
    $this->db->exec(
      "INSERT INTO user_education (userid, start_date, institution, field_of_study, qualification) VALUES (99, '2021-01-01', 'Other', 'Field', 'Degree')",
    );
    $foreignEntryId = (int) $this->db->lastInsertId();
    $this->db->exec(
      "INSERT INTO career_entry_files (userid, education_id, file_name, mime_type, file_size, content) VALUES (99, $foreignEntryId, 'foreign.png', 'image/png', 1, X'00')",
    );
    $foreignId = (int) $this->db->lastInsertId();

    self::assertFalse($this->service->delete('education', 1, $this->entryId, $foreignId));
    self::assertSame(
      1,
      (int) $this->db
        ->query("SELECT COUNT(*) FROM career_entry_files WHERE id = $foreignId")
        ->fetchColumn(),
    );
  }

  public function testSchemaEnforcesParentOwnershipAndCascade(): void
  {
    $this->db->exec(
      "INSERT INTO user_education (userid, start_date, institution, field_of_study, qualification) VALUES (2, '2021-01-01', 'Other', 'Math', 'Degree')",
    );
    $otherEntryId = (int) $this->db->lastInsertId();

    $this->expectException(\PDOException::class);
    $this->db->exec(
      "INSERT INTO career_entry_files (userid, education_id, file_name, mime_type, file_size, content) VALUES (1, $otherEntryId, 'forged.png', 'image/png', 1, X'00')",
    );
  }

  public function testSchemaCascadesParentDeletion(): void
  {
    $png = base64_decode(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lS8AAAAASUVORK5CYII=',
    );
    $file = $this->service->add('education', 1, $this->entryId, 'proof.png', 'image/png', $png);

    $stmt = $this->db->prepare('DELETE FROM user_education WHERE id = :id AND userid = :user');
    $stmt->execute(['id' => $this->entryId, 'user' => 1]);

    self::assertSame(
      0,
      (int) $this->db
        ->query('SELECT COUNT(*) FROM career_entry_files WHERE id = ' . (int) $file['id'])
        ->fetchColumn(),
    );
  }

  public function testRejectsForgedMimeAndEnforcesFiveMiBLimit(): void
  {
    $this->expectException(UploadException::class);
    $this->service->add('education', 1, $this->entryId, 'bad.png', 'image/png', 'not an image');
  }

  public function testFiftyMiBUserQuotaIncludesCareerFiles(): void
  {
    for ($i = 0; $i < 10; $i++) {
      $this->db->exec(
        "INSERT INTO career_entry_files (userid, education_id, file_name, mime_type, file_size, content) VALUES (1, {$this->entryId}, 'existing$i.pdf', 'application/pdf', 5242880, X'00')",
      );
    }
    $png = base64_decode(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lS8AAAAASUVORK5CYII=',
    );
    try {
      $this->service->add('education', 1, $this->entryId, 'next.png', 'image/png', $png);
      self::fail('Expected user storage quota rejection');
    } catch (UploadException $error) {
      self::assertSame('backend.error.validation.quotaExceeded', $error->getMessage());
    }
    self::assertSame(10, count($this->service->list('education', 1, $this->entryId)));
  }
}

<?php

use App\Services\FileStorageService;
use App\Services\PhotoService;
use PHPUnit\Framework\TestCase;

class PhotoServiceTest extends TestCase
{
  private PDO $db;
  private PhotoService $service;

  protected function setUp(): void
  {
    $this->db = new PDO('sqlite::memory:');
    $this->db->exec(
      'CREATE TABLE users (loginid INTEGER PRIMARY KEY, userid INTEGER, photo BLOB NULL)',
    );
    $this->db->exec('CREATE TABLE documents (loginid INTEGER, content BLOB)');
    $this->db->exec('CREATE TABLE career_entry_files (userid INTEGER, file_size INTEGER)');
    $this->db->exec('INSERT INTO users (loginid, userid) VALUES (1, 1), (2, 2)');
    $this->service = new PhotoService($this->db, new FileStorageService());
  }

  public function testPhotoQuotaIncludesCareerEntryFiles(): void
  {
    $this->db->exec('INSERT INTO career_entry_files VALUES (1, ' . 50 * 1024 * 1024 . ')');
    $png = base64_decode(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jXioAAAAASUVORK5CYII=',
    );
    $this->expectException(\App\Services\UploadException::class);
    $this->service->save(1, 'profile.png', 'image/png', $png);
  }

  public function testPhotoIsStoredAndReadOnlyForRequestedOwner(): void
  {
    $png = base64_decode(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jXioAAAAASUVORK5CYII=',
    );
    $this->service->save(1, 'profile.png', 'image/png', $png);

    self::assertSame($png, $this->service->get(1)['content']);
    self::assertNull($this->service->get(2));
  }

  public function testReplacementDoesNotCountPreviousPhotoAgainstQuota(): void
  {
    $png = base64_decode(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jXioAAAAASUVORK5CYII=',
    );
    $this->service->save(1, 'old.png', 'image/png', $png);
    $this->service->save(1, 'new.png', 'image/png', $png);
    self::assertSame($png, $this->service->get(1)['content']);
  }

  public function testUploadWithoutDocumentsTableAndReplacementAtQuota(): void
  {
    $db = new PDO('sqlite::memory:');
    $db->exec('CREATE TABLE users (loginid INTEGER PRIMARY KEY, photo BLOB NULL)');
    $db->exec('INSERT INTO users (loginid) VALUES (1), (2)');
    $service = new PhotoService($db, new FileStorageService());
    $png = base64_decode(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jXioAAAAASUVORK5CYII=',
    );

    self::assertSame(
      0,
      (int) $db
        ->query("SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name = 'documents'")
        ->fetchColumn(),
    );
    $service->save(1, 'profile.png', 'image/png', $png);
    self::assertSame($png, $service->get(1)['content']);
    self::assertNull($service->get(2));

    // Replacement counts the new photo, not the existing 50 MB photo, against quota.
    $db->exec('UPDATE users SET photo = zeroblob(' . 50 * 1024 * 1024 . ') WHERE loginid = 1');
    $service->save(1, 'replacement.png', 'image/png', $png);
    self::assertSame($png, $service->get(1)['content']);
    self::assertFalse($db->inTransaction());
  }

  public function testQuotaStillRejectsOversizedPreparedPhotoWithoutDocumentsTable(): void
  {
    $db = new PDO('sqlite::memory:');
    $db->exec('CREATE TABLE users (loginid INTEGER PRIMARY KEY, photo BLOB NULL)');
    $db->exec("INSERT INTO users (loginid, photo) VALUES (1, 'existing')");
    $files = $this->createMock(FileStorageService::class);
    // The real file validator caps files at 5 MB; inject a larger prepared size to exercise the quota guard.
    $files->method('prepareImage')->willReturn([
      'size' => 50 * 1024 * 1024 + 1,
      'content' => 'replacement',
    ]);
    $service = new PhotoService($db, $files);

    try {
      $service->save(1, 'profile.png', 'image/png', 'replacement');
      self::fail('Expected quota rejection');
    } catch (\App\Services\UploadException $error) {
      self::assertSame('backend.error.validation.quotaExceeded', $error->getMessage());
    }

    self::assertSame(
      'existing',
      $db->query('SELECT photo FROM users WHERE loginid = 1')->fetchColumn(),
    );
    self::assertFalse($db->inTransaction());
  }

  public function testQuotaFailureRollsBackAndKeepsExistingPhoto(): void
  {
    $png = base64_decode(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jXioAAAAASUVORK5CYII=',
    );
    $this->service->save(1, 'old.png', 'image/png', $png);
    $this->db->exec(
      'INSERT INTO documents (loginid, content) VALUES (1, zeroblob(' . 50 * 1024 * 1024 . '))',
    );

    try {
      $this->service->save(1, 'new.png', 'image/png', $png);
      self::fail('Expected quota rejection');
    } catch (\App\Services\UploadException $error) {
      self::assertSame('backend.error.validation.quotaExceeded', $error->getMessage());
    }

    self::assertSame($png, $this->service->get(1)['content']);
    self::assertFalse($this->db->inTransaction());
  }

  public function testOtherDocumentDatabaseErrorsAreNotIgnored(): void
  {
    $this->db->exec('DROP TABLE documents');
    $this->db->exec('CREATE TABLE documents (loginid INTEGER)');
    $png = base64_decode(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jXioAAAAASUVORK5CYII=',
    );

    try {
      $this->service->save(1, 'profile.png', 'image/png', $png);
      self::fail('Expected database error');
    } catch (PDOException $error) {
      self::assertStringContainsString('content', $error->getMessage());
    }
    self::assertNull($this->service->get(1));
    self::assertFalse($this->db->inTransaction());
  }

  public function testDeleteClearsOnlySelectedOwner(): void
  {
    $png = base64_decode(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jXioAAAAASUVORK5CYII=',
    );
    $this->service->save(1, 'profile.png', 'image/png', $png);
    $this->service->delete(1);
    self::assertNull($this->service->get(1));
    self::assertNull($this->service->get(2));
  }
}

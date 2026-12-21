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
    $this->db->exec('CREATE TABLE users (loginid INTEGER PRIMARY KEY, photo BLOB NULL)');
    $this->db->exec('CREATE TABLE documents (loginid INTEGER, content BLOB)');
    $this->db->exec('INSERT INTO users (loginid) VALUES (1), (2)');
    $this->service = new PhotoService($this->db, new FileStorageService());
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

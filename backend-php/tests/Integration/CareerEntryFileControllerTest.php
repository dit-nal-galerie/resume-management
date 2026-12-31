<?php

declare(strict_types=1);

use App\Controllers\CareerEntryFileController;
use App\Services\CareerEntryFileService;
use App\Services\FileStorageService;
use PHPUnit\Framework\TestCase;
use Slim\Psr7\Factory\StreamFactory;
use Slim\Psr7\UploadedFile;

final class CareerEntryFileControllerTest extends TestCase
{
  use TestHelpers;

  private PDO $db;
  private CareerEntryFileController $controller;
  private int $entryId;
  private string $png;

  protected function setUp(): void
  {
    $this->db = new PDO('sqlite::memory:');
    $this->db->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $this->db->exec(file_get_contents(__DIR__ . '/../schema.sql'));
    $this->db->exec('INSERT INTO users (userid, loginid) VALUES (10, 99), (99, 10)');
    $this->db->exec(
      "INSERT INTO user_education (userid, start_date, institution, field_of_study, qualification) VALUES (10, '2020-01-01', 'Owned', 'Field', 'Degree')",
    );
    $this->entryId = (int) $this->db->lastInsertId();
    $this->controller = new CareerEntryFileController(
      new CareerEntryFileService($this->db, new FileStorageService()),
    );
    $this->png = (string) base64_decode(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lS8AAAAASUVORK5CYII=',
    );
  }

  private function upload(
    ?string $token,
    string $filename = 'résumé "proof".png',
    int $error = UPLOAD_ERR_OK,
  ): \Psr\Http\Message\ServerRequestInterface {
    $file = new UploadedFile(
      (new StreamFactory())->createStream($this->png),
      $filename,
      'image/png',
      strlen($this->png),
      $error,
    );
    return $this->makeRequest(
      'POST',
      "/me/education/{$this->entryId}/files",
      [],
      [],
      $token,
    )->withUploadedFiles(['file' => $file]);
  }

  public function testResolvesJwtLoginidAndProtectsForeignFilesAndDownloadHeaders(): void
  {
    $response = $this->controller->handle(
      $this->upload($this->makeToken(['loginid' => 99, 'userid' => 99])),
      $this->makeResponse(),
      ['type' => 'education', 'id' => (string) $this->entryId],
    );
    self::assertSame(201, $response->getStatusCode());
    $file = $this->jsonBody($response)['file'];
    self::assertSame('résumé proof.png', $file['name']);
    self::assertSame(
      10,
      (int) $this->db->query('SELECT userid FROM career_entry_files')->fetchColumn(),
    );
    self::assertSame(
      $this->entryId,
      (int) $this->db->query('SELECT education_id FROM career_entry_files')->fetchColumn(),
    );
    self::assertNotNull(
      (new CareerEntryFileService($this->db, new FileStorageService()))->get(
        'education',
        99,
        $this->entryId,
        (int) $file['id'],
      ),
    );
    $download = $this->controller->handle(
      $this->makeRequest('GET', '/', [], [], $this->makeToken(['loginid' => 99, 'userid' => 99])),
      $this->makeResponse(),
      ['type' => 'education', 'id' => (string) $this->entryId, 'fileId' => (string) $file['id']],
    );
    self::assertSame($this->png, (string) $download->getBody());
    self::assertSame('image/png', $download->getHeaderLine('Content-Type'));
    self::assertSame('nosniff', $download->getHeaderLine('X-Content-Type-Options'));
    self::assertSame('private, no-store', $download->getHeaderLine('Cache-Control'));
    self::assertStringContainsString('proof.png', $download->getHeaderLine('Content-Disposition'));
    $foreign = $this->controller->handle(
      $this->makeRequest('GET', '/', [], [], $this->makeToken(['loginid' => 10])),
      $this->makeResponse(),
      ['type' => 'education', 'id' => (string) $this->entryId, 'fileId' => (string) $file['id']],
    );
    self::assertSame(404, $foreign->getStatusCode());
  }

  public function testUnauthorizedAndIniUploadSizeResponses(): void
  {
    self::assertSame(
      401,
      $this->controller
        ->handle($this->upload(null), $this->makeResponse(), [
          'type' => 'education',
          'id' => (string) $this->entryId,
        ])
        ->getStatusCode(),
    );
    $tooLarge = $this->controller->handle(
      $this->upload($this->makeToken(['loginid' => 99]), 'large.png', UPLOAD_ERR_INI_SIZE),
      $this->makeResponse(),
      ['type' => 'education', 'id' => (string) $this->entryId],
    );
    self::assertSame(413, $tooLarge->getStatusCode());
    self::assertSame('backend.error.validation.fileTooLarge', $this->jsonBody($tooLarge)['error']);
  }

  public function testMalformedReorderIsRejectedWithoutPartialMutation(): void
  {
    $service = new CareerEntryFileService($this->db, new FileStorageService());
    $a = $service->add('education', 99, $this->entryId, 'a.png', 'image/png', $this->png);
    $b = $service->add('education', 99, $this->entryId, 'b.png', 'image/png', $this->png);
    $request = $this->makeRequest(
      'PUT',
      '/',
      ['files' => [['id' => $b['id'], 'revision' => 1], ['id' => 0]]],
      [],
      $this->makeToken(['loginid' => 99]),
    );
    $response = $this->controller->handle($request, $this->makeResponse(), [
      'type' => 'education',
      'id' => (string) $this->entryId,
    ]);
    self::assertSame(400, $response->getStatusCode());
    self::assertSame(0, (int) $service->list('education', 99, $this->entryId)[0]['displayOrder']);
    self::assertSame(1, (int) $service->list('education', 99, $this->entryId)[0]['revision']);
  }

  public function testConditionalDeleteReturnsConflictForStaleListAndLegacyDeleteStillWorks(): void
  {
    $service = new CareerEntryFileService($this->db, new FileStorageService());
    $a = $service->add('education', 99, $this->entryId, 'a.png', 'image/png', $this->png);
    $b = $service->add('education', 99, $this->entryId, 'b.png', 'image/png', $this->png);
    $snapshot = [
      ['id' => $a['id'], 'revision' => $a['revision']],
      ['id' => $b['id'], 'revision' => $b['revision']],
    ];
    $service->add('education', 99, $this->entryId, 'c.png', 'image/png', $this->png);

    $stale = $this->controller->handle(
      $this->makeRequest(
        'DELETE',
        '/',
        ['files' => $snapshot],
        [],
        $this->makeToken(['loginid' => 99]),
      ),
      $this->makeResponse(),
      ['type' => 'education', 'id' => (string) $this->entryId, 'fileId' => (string) $a['id']],
    );
    self::assertSame(409, $stale->getStatusCode());
    self::assertSame(3, count($service->list('education', 99, $this->entryId)));

    $legacy = $this->controller->handle(
      $this->makeRequest('DELETE', '/', [], [], $this->makeToken(['loginid' => 99])),
      $this->makeResponse(),
      ['type' => 'education', 'id' => (string) $this->entryId, 'fileId' => (string) $a['id']],
    );
    self::assertSame(200, $legacy->getStatusCode());
    self::assertSame(2, count($service->list('education', 99, $this->entryId)));
  }
}

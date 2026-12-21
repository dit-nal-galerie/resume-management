<?php

declare(strict_types=1);

use App\Controllers\PhotoController;
use App\Services\FileStorageService;
use App\Services\PhotoService;
use PHPUnit\Framework\TestCase;
use Psr\Container\ContainerInterface;
use Psr\Http\Message\ServerRequestInterface;
use Slim\Psr7\Factory\StreamFactory;
use Slim\Psr7\UploadedFile;

/** Exercises the HTTP/controller contract against SQLite and real services. */
final class PhotoControllerTest extends TestCase
{
  use TestHelpers;

  private PDO $db;
  private PhotoController $controller;

  protected function setUp(): void
  {
    $this->db = new PDO('sqlite::memory:');
    $this->db->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $this->db->exec('CREATE TABLE users (loginid INTEGER PRIMARY KEY, photo BLOB NULL)');
    $this->db->exec('CREATE TABLE documents (loginid INTEGER, content BLOB)');
    $this->db->exec('INSERT INTO users (loginid) VALUES (1), (2)');
    $this->controller = new PhotoController(new PhotoService($this->db, new FileStorageService()));
  }

  private function png(): string
  {
    return (string) base64_decode(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jXioAAAAASUVORK5CYII=',
    );
  }

  private function uploadRequest(
    string $content,
    ?string $token,
    string $filename = 'photo.png',
    int $error = UPLOAD_ERR_OK,
  ): ServerRequestInterface {
    $stream = (new StreamFactory())->createStream($content);
    $file = new UploadedFile($stream, $filename, 'image/png', strlen($content), $error);
    return $this->makeRequest('POST', '/me/photo', [], [], $token)->withUploadedFiles([
      'file' => $file,
    ]);
  }

  public function testAuthenticatedUploadGetAndDeleteFlow(): void
  {
    $upload = $this->controller->upload(
      $this->uploadRequest($this->png(), $this->makeToken()),
      $this->makeResponse(),
    );
    self::assertSame(200, $upload->getStatusCode());
    self::assertTrue($this->jsonBody($upload)['success']);

    $get = $this->controller->get(
      $this->makeAuthRequest('GET', '/me/photo'),
      $this->makeResponse(),
    );
    $get->getBody()->rewind();
    self::assertSame($this->png(), (string) $get->getBody());
    self::assertSame('image/png', $get->getHeaderLine('Content-Type'));
    self::assertSame('private, no-store', $get->getHeaderLine('Cache-Control'));

    $delete = $this->controller->delete(
      $this->makeAuthRequest('DELETE', '/me/photo'),
      $this->makeResponse(),
    );
    self::assertSame(200, $delete->getStatusCode());
    self::assertTrue($this->jsonBody($delete)['success']);
    self::assertNull($this->db->query('SELECT photo FROM users WHERE loginid = 1')->fetchColumn());
  }

  public function testUploadSucceedsWithoutOptionalDocumentsTable(): void
  {
    $this->db->exec('DROP TABLE documents');
    $response = $this->controller->upload(
      $this->uploadRequest($this->png(), $this->makeToken()),
      $this->makeResponse(),
    );

    self::assertSame(200, $response->getStatusCode());
    self::assertSame(
      $this->png(),
      $this->db->query('SELECT photo FROM users WHERE loginid = 1')->fetchColumn(),
    );
    self::assertFalse($this->db->inTransaction());
  }

  public function testEveryRouteRejectsUnauthenticatedRequest(): void
  {
    self::assertSame(
      401,
      $this->controller
        ->upload($this->uploadRequest($this->png(), null), $this->makeResponse())
        ->getStatusCode(),
    );
    self::assertSame(
      401,
      $this->controller->get($this->makeRequest(), $this->makeResponse())->getStatusCode(),
    );
    self::assertSame(
      401,
      $this->controller->delete($this->makeRequest(), $this->makeResponse())->getStatusCode(),
    );
  }

  public function testUploadValidatesMissingFileTypeSizeAndUnknownOwner(): void
  {
    $missing = $this->makeAuthRequest('POST', '/me/photo');
    self::assertSame(
      400,
      $this->controller->upload($missing, $this->makeResponse())->getStatusCode(),
    );

    $badType = $this->controller->upload(
      $this->uploadRequest('<?php echo 1;', $this->makeToken(), 'bad.png'),
      $this->makeResponse(),
    );
    self::assertSame(400, $badType->getStatusCode());
    self::assertSame(
      'backend.error.validation.invalidFileType',
      $this->jsonBody($badType)['error'],
    );

    $tooLarge = $this->controller->upload(
      $this->uploadRequest(
        $this->png() .
          str_repeat('x', FileStorageService::MAX_FILE_SIZE + 1 - strlen($this->png())),
        $this->makeToken(),
      ),
      $this->makeResponse(),
    );
    self::assertSame(413, $tooLarge->getStatusCode());
    self::assertSame('backend.error.validation.fileTooLarge', $this->jsonBody($tooLarge)['error']);

    $failedUpload = $this->controller->upload(
      $this->uploadRequest('', $this->makeToken(), error: UPLOAD_ERR_PARTIAL),
      $this->makeResponse(),
    );
    self::assertSame(400, $failedUpload->getStatusCode());
    self::assertSame(
      'backend.error.validation.missingFields',
      $this->jsonBody($failedUpload)['error'],
    );

    $unknown = $this->controller->upload(
      $this->uploadRequest($this->png(), $this->makeToken(['loginid' => 999])),
      $this->makeResponse(),
    );
    self::assertSame(404, $unknown->getStatusCode());
  }

  public function testRegisteredPhotoRoutesDispatchThroughSlim(): void
  {
    $container = new class ($this->controller) implements ContainerInterface {
      public function __construct(private PhotoController $controller) {}

      public function get(string $id): mixed
      {
        if ($id === PhotoController::class) {
          return $this->controller;
        }
        throw new RuntimeException('Unexpected container entry: ' . $id);
      }

      public function has(string $id): bool
      {
        return $id === PhotoController::class;
      }
    };

    $app = \Slim\Factory\AppFactory::create(null, $container);
    $registerRoutes = require __DIR__ . '/../../src/Routes/api.php';
    $registerRoutes($app);
    $app->addRoutingMiddleware();

    $get = $app->handle($this->makeAuthRequest('GET', '/me/photo'));
    self::assertSame(404, $get->getStatusCode());

    $post = $app->handle($this->uploadRequest($this->png(), $this->makeToken()));
    self::assertSame(200, $post->getStatusCode());
    self::assertTrue($this->jsonBody($post)['success']);

    $get = $app->handle($this->makeAuthRequest('GET', '/me/photo'));
    $get->getBody()->rewind();
    self::assertSame($this->png(), (string) $get->getBody());

    $delete = $app->handle($this->makeAuthRequest('DELETE', '/me/photo'));
    self::assertSame(200, $delete->getStatusCode());
    self::assertTrue($this->jsonBody($delete)['success']);
  }

  public function testGetNotFoundAndOperationsAreIsolatedByTokenOwner(): void
  {
    $missing = $this->controller->get(
      $this->makeAuthRequest('GET', '/me/photo'),
      $this->makeResponse(),
    );
    self::assertSame(404, $missing->getStatusCode());
    self::assertSame('backend.error.notFound.photoNotFound', $this->jsonBody($missing)['error']);

    $this->controller->upload(
      $this->uploadRequest($this->png(), $this->makeToken()),
      $this->makeResponse(),
    );
    $other = $this->controller->get(
      $this->makeRequest('GET', '/me/photo', [], [], $this->makeToken(['loginid' => 2])),
      $this->makeResponse(),
    );
    self::assertSame(404, $other->getStatusCode());
    $this->controller->delete(
      $this->makeRequest('DELETE', '/me/photo', [], [], $this->makeToken(['loginid' => 2])),
      $this->makeResponse(),
    );
    self::assertNotNull(
      $this->db->query('SELECT photo FROM users WHERE loginid = 1')->fetchColumn(),
    );
  }

  public function testQuotaErrorMapsTo413AndPreservesCurrentPhoto(): void
  {
    $this->controller->upload(
      $this->uploadRequest($this->png(), $this->makeToken()),
      $this->makeResponse(),
    );
    $this->db->exec(
      'INSERT INTO documents (loginid, content) VALUES (1, zeroblob(' . 50 * 1024 * 1024 . '))',
    );
    $response = $this->controller->upload(
      $this->uploadRequest($this->png(), $this->makeToken()),
      $this->makeResponse(),
    );

    self::assertSame(413, $response->getStatusCode());
    self::assertSame('backend.error.validation.quotaExceeded', $this->jsonBody($response)['error']);
    self::assertSame(
      $this->png(),
      $this->controller
        ->get($this->makeAuthRequest(), $this->makeResponse())
        ->getBody()
        ->__toString(),
    );
  }
}

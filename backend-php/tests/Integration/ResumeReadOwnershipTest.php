<?php
declare(strict_types=1);

use App\Controllers\ResumeController;
use App\Services\ResumeService;
use PHPUnit\Framework\TestCase;
use Psr\Container\ContainerInterface;
use Slim\Factory\AppFactory;

final class ResumeReadOwnershipTest extends TestCase
{
  use TestHelpers;

  private PDO $db;
  private \Slim\App $app;

  protected function setUp(): void
  {
    $this->db = new PDO('sqlite::memory:');
    $this->db->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $this->db->exec('CREATE TABLE users (userid INTEGER PRIMARY KEY, loginid INTEGER NOT NULL)');
    $this->db->exec(
      'CREATE TABLE companies (companyId INTEGER PRIMARY KEY, name TEXT, city TEXT, street TEXT, houseNumber TEXT, postalCode TEXT, isrecruter INTEGER, ref INTEGER)',
    );
    $this->db->exec(
      'CREATE TABLE contacts (contactid INTEGER PRIMARY KEY, anrede INTEGER, title TEXT, vorname TEXT, zusatzname TEXT, name TEXT, email TEXT, phone TEXT, mobile TEXT, ref INTEGER)',
    );
    $this->db->exec(
      'CREATE TABLE resumes (resumeId INTEGER PRIMARY KEY, ref INTEGER, position TEXT, link TEXT, comment TEXT, created TEXT, companyId INTEGER, parentCompanyId INTEGER, contactCompanyId INTEGER, contactParentCompanyId INTEGER)',
    );
    $this->db->exec(
      'CREATE TABLE history (historyid INTEGER PRIMARY KEY, resumeId INTEGER, stateId INTEGER)',
    );
    $this->db->exec('CREATE TABLE states (stateid INTEGER PRIMARY KEY, text TEXT)');
    // loginid 11 equals the other user's userid: OR-based ID resolution would leak.
    $this->db->exec('INSERT INTO users VALUES (11, 1), (22, 11)');
    $this->db->exec(
      "INSERT INTO companies (companyId, name, ref) VALUES (10, 'Owner company', 1), (20, 'Other private company', 11)",
    );
    $this->db->exec(
      "INSERT INTO contacts (contactid, name, ref) VALUES (10, 'Owner contact', 1), (20, 'Other private contact', 11)",
    );
    $this->db->exec(
      "INSERT INTO resumes VALUES (101, 11, 'Owner private position', 'https://example.test', 'private note', '2026-01-01', 10, 10, 10, 10), (202, 22, 'Other position', NULL, NULL, '2026-01-01', 20, 20, 20, 20), (303, 11, 'Broken links', NULL, NULL, '2026-01-01', 20, 20, 20, 20)",
    );
    $this->db->exec("INSERT INTO states VALUES (1, 'Applied'), (2, 'Interview')");
    $this->db->exec('INSERT INTO history VALUES (1, 101, 1), (2, 101, 2)');

    $controller = new ResumeController(new ResumeService($this->db));
    $container = new class ($controller) implements ContainerInterface {
      public function __construct(private ResumeController $controller) {}
      public function get(string $id): mixed
      {
        if ($id === ResumeController::class) {
          return $this->controller;
        }
        throw new RuntimeException('Unexpected container entry ' . $id);
      }
      public function has(string $id): bool
      {
        return $id === ResumeController::class;
      }
    };
    $this->app = AppFactory::create(null, $container);
    $register = require __DIR__ . '/../../src/Routes/api.php';
    $register($this->app);
    $this->app->addBodyParsingMiddleware();
    $this->app->addRoutingMiddleware();
  }

  public function testBothRoutesAuthenticateAndEnforceOwnershipInQuery(): void
  {
    foreach (['/getResumeById/', '/resume/'] as $prefix) {
      $anonymous = $this->app->handle($this->makeRequest('GET', $prefix . '101'));
      self::assertSame(401, $anonymous->getStatusCode());
      self::assertSame(
        ['success' => false, 'error' => 'backend.error.auth.unauthorized'],
        $this->jsonBody($anonymous),
      );
      $expired = $this->app->handle(
        $this->makeRequest(
          'GET',
          $prefix . '101',
          [],
          [],
          $this->makeToken(['exp' => time() - 60]),
        ),
      );
      self::assertSame(401, $expired->getStatusCode());
      $owner = $this->app->handle(
        $this->makeRequest('GET', $prefix . '101', [], [], $this->makeToken()),
      );
      self::assertSame(200, $owner->getStatusCode());
      $body = $this->jsonBody($owner);
      self::assertSame(101, $body['resumeId']);
      self::assertSame(11, $body['ref']);
      self::assertSame('Owner private position', $body['position']);
      self::assertSame('private note', $body['comment']);
      self::assertSame(2, $body['stateId']);
      self::assertSame('Interview', $body['stateText']);
      self::assertSame('Owner company', $body['company']['name']);
      self::assertSame('Owner contact', $body['contactCompany']['name']);

      $other = $this->app->handle(
        $this->makeRequest('GET', $prefix . '101', [], [], $this->makeToken(['loginid' => 11])),
      );
      $missing = $this->app->handle(
        $this->makeRequest('GET', $prefix . '999', [], [], $this->makeToken(['loginid' => 11])),
      );
      self::assertSame(404, $other->getStatusCode());
      self::assertSame(404, $missing->getStatusCode());
      self::assertSame($this->jsonBody($missing), $this->jsonBody($other));
      self::assertSame(
        ['success' => false, 'error' => 'backend.error.notFound.resumeNotFound'],
        $this->jsonBody($other),
      );
      self::assertStringNotContainsString('private', (string) $other->getBody());
      $unknown = $this->app->handle(
        $this->makeRequest('GET', $prefix . '101', [], [], $this->makeToken(['loginid' => 999])),
      );
      self::assertSame(404, $unknown->getStatusCode());
      $bearer = $this->makeRequest('GET', $prefix . '101')->withHeader(
        'Authorization',
        'Bearer ' . $this->makeToken(),
      );
      self::assertSame(200, $this->app->handle($bearer)->getStatusCode());
    }
  }

  public function testForeignLinkedObjectsAreNotExposed(): void
  {
    foreach (['/getResumeById/303', '/resume/303'] as $path) {
      $response = $this->app->handle($this->makeAuthRequest('GET', $path));
      self::assertSame(200, $response->getStatusCode());
      $body = $this->jsonBody($response);
      foreach (
        ['company', 'recrutingCompany', 'contactCompany', 'contactRecrutingCompany']
        as $field
      ) {
        self::assertNull($body[$field]);
      }
      self::assertStringNotContainsString('Other private', (string) $response->getBody());
    }
  }
}

<?php

declare(strict_types=1);

use App\Controllers\ContactController;
use App\Controllers\HistoryController;
use App\Controllers\ResumeController;
use App\Services\ContactService;
use App\Services\HistoryService;
use App\Services\ResumeService;
use PHPUnit\Framework\TestCase;
use Psr\Container\ContainerInterface;
use Psr\Http\Message\ResponseInterface;
use Slim\App;
use Slim\Factory\AppFactory;
use Slim\Psr7\Factory\ServerRequestFactory;

class StatusRacePDO extends PDO
{
  public ?Closure $beforeTransaction = null;
  public bool $throwOnResumeUpdate = false;

  public function prepare(string $query, array $options = []): PDOStatement|false
  {
    if ($this->throwOnResumeUpdate && str_contains($query, 'UPDATE resumes')) {
      $this->throwOnResumeUpdate = false;
      throw new Error('sensitive_database_secret UPDATE resumes');
    }
    return parent::prepare($query, $options);
  }

  public function beginTransaction(): bool
  {
    if ($this->beforeTransaction !== null) {
      $callback = $this->beforeTransaction;
      $this->beforeTransaction = null;
      $callback($this);
    }
    return parent::beginTransaction();
  }
}

/**
 * Exercise the registered Slim routes and JWT authentication with a real SQLite DB.
 * Login 10 owns profiles 20 and 30; the unrelated profile 10 belongs to login 99.
 */
class IdentityOwnershipRoutesTest extends TestCase
{
  use TestHelpers;

  private PDO $db;
  private App $app;

  protected function setUp(): void
  {
    $this->db = new StatusRacePDO('sqlite::memory:');
    $this->db->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $this->db->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
    $this->db->exec(
      <<<'SQL'
      CREATE TABLE users (userid INTEGER PRIMARY KEY, loginid INTEGER NOT NULL);
      CREATE TABLE resumes (
        resumeId INTEGER PRIMARY KEY AUTOINCREMENT, ref INTEGER, position TEXT, stateId INTEGER,
        link TEXT, comment TEXT, companyId INTEGER, parentCompanyId INTEGER,
        contactCompanyId INTEGER, contactParentCompanyId INTEGER, created TEXT
      );
      CREATE TABLE companies (
        companyId INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, city TEXT, street TEXT,
        houseNumber TEXT, postalCode TEXT, isrecruter INTEGER, ref INTEGER
      );
      CREATE TABLE contacts (
        contactid INTEGER PRIMARY KEY AUTOINCREMENT, anrede INTEGER, title TEXT, vorname TEXT,
        zusatzname TEXT, name TEXT, email TEXT, phone TEXT, mobile TEXT, company INTEGER, ref INTEGER
      );
      CREATE TABLE states (stateid INTEGER PRIMARY KEY, text TEXT);
      CREATE TABLE history (
        historyid INTEGER PRIMARY KEY AUTOINCREMENT, resumeid INTEGER, stateid INTEGER, date TEXT
      );
      CREATE TABLE audit_log (
        id INTEGER PRIMARY KEY AUTOINCREMENT, loginid INTEGER, action TEXT, ip_hash TEXT,
        user_agent TEXT, meta TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP
      );
      INSERT INTO users VALUES (10, 99), (20, 10), (30, 10);
      INSERT INTO states VALUES (0, 'Initial'), (1, 'One'), (2, 'Two'), (3, 'Three'), (4, 'Four');
      INSERT INTO resumes (resumeId, ref, position, stateId) VALUES
        (100, 10, 'Foreign', 1), (200, 20, 'First', 1), (300, 30, 'Second', 1);
      INSERT INTO history (resumeid, stateid, date) VALUES (200, 1, '2026-01-01');
      INSERT INTO companies (companyId, name, ref) VALUES (1, 'Owned company', 10), (2, 'Foreign company', 99);
      INSERT INTO contacts (contactid, anrede, vorname, name, email, company, ref) VALUES
        (1, 1, 'Own', 'Contact', 'own@example.com', 1, 10),
        (2, 1, 'Foreign', 'Contact', 'foreign@example.com', 2, 99);
      SQL
      ,
    );

    $resume = (new ReflectionClass(ResumeController::class))->newInstanceWithoutConstructor();
    (new ReflectionProperty(ResumeController::class, 'service'))->setValue(
      $resume,
      new ResumeService($this->db),
    );
    $contact = (new ReflectionClass(ContactController::class))->newInstanceWithoutConstructor();
    (new ReflectionProperty(ContactController::class, 'service'))->setValue(
      $contact,
      new ContactService($this->db),
    );
    $history = (new ReflectionClass(HistoryController::class))->newInstanceWithoutConstructor();
    (new ReflectionProperty(HistoryController::class, 'service'))->setValue(
      $history,
      new HistoryService($this->db),
    );
    $container = new class ($resume, $contact, $history) implements ContainerInterface {
      public function __construct(
        private object $resume,
        private object $contact,
        private object $history,
      ) {}

      public function get(string $id): mixed
      {
        return match ($id) {
          ResumeController::class => $this->resume,
          HistoryController::class => $this->history,
          default => $this->contact,
        };
      }

      public function has(string $id): bool
      {
        return in_array(
          $id,
          [ResumeController::class, ContactController::class, HistoryController::class],
          true,
        );
      }
    };
    $this->app = AppFactory::create(null, $container);
    $registerRoutes = require __DIR__ . '/../../src/Routes/api.php';
    $registerRoutes($this->app);
    $this->app->addBodyParsingMiddleware();
    $this->app->addRoutingMiddleware();
  }

  private function route(
    string $method,
    string $path,
    array $body = [],
    array $query = [],
  ): ResponseInterface {
    // The userid claim is deliberately misleading: the verified loginid is authoritative.
    $token = $this->makeToken(['loginid' => 10, 'userid' => 10]);
    return $this->app->handle($this->makeRequest($method, $path, $body, $query, $token));
  }

  private function routeEncoded(string $path, string $contentType, string $body): ResponseInterface
  {
    $request = (new ServerRequestFactory())
      ->createServerRequest('POST', $path)
      ->withHeader('Content-Type', $contentType)
      ->withCookieParams(['token' => $this->makeToken(['loginid' => 10, 'userid' => 10])]);
    $request->getBody()->write($body);
    $request->getBody()->rewind();

    return $this->app->handle($request);
  }

  public function testProtectedRoutesRejectMissingInvalidAndExpiredTokens(): void
  {
    $before = $this->snapshot();
    $expired = $this->makeToken(['loginid' => 10, 'exp' => time() - 3600]);
    foreach ([null, 'invalid-token', $expired] as $token) {
      foreach (
        [
          ['GET', '/resumes', []],
          ['GET', '/getResumesWithUsers', []],
          ['POST', '/resume', ['position' => 'Unauthorized']],
          ['POST', '/updateOrCreateResume', ['resumeId' => 200, 'position' => 'Unauthorized']],
          [
            'POST',
            '/changeResumeStatus',
            ['resumeId' => 200, 'stateId' => 2, 'expectedStateId' => 1],
          ],
          ['GET', '/contacts', []],
          ['POST', '/contact', ['name' => 'Unauthorized']],
          ['POST', '/addContact', ['name' => 'Unauthorized']],
          ['POST', '/createOrUpdateContact', ['name' => 'Unauthorized']],
        ]
        as [$method, $path, $body]
      ) {
        $response = $this->app->handle($this->makeRequest($method, $path, $body, [], $token));
        self::assertSame(401, $response->getStatusCode(), "$method $path");
        self::assertFalse($this->jsonBody($response)['success']);
        self::assertSame($before, $this->snapshot());
      }
    }
  }

  private function snapshot(): array
  {
    $snapshot = [];
    foreach (['resumes', 'companies', 'contacts', 'history', 'audit_log'] as $table) {
      $snapshot[$table] = $this->db->query("SELECT * FROM $table ORDER BY 1")->fetchAll();
    }
    return $snapshot;
  }

  public function testDriftRejectsAllThreeUiWriteFlowsWithoutSideEffects(): void
  {
    $this->db->exec('DELETE FROM users WHERE userid = 30');
    $this->db->exec("INSERT INTO history (resumeid, stateid, date) VALUES (200, 2, '2026-01-02')");
    $before = $this->snapshot();
    $form = [
      'resumeId' => 200,
      'position' => 'Must not change',
      'stateId' => 3,
      'expectedStateId' => 1,
      'company' => ['companyId' => 1, 'name' => 'Must not change'],
      'contactCompany' => ['contactid' => 1, 'name' => 'Must not change'],
      'recrutingCompany' => ['name' => 'Must not be created'],
    ];
    // Full form, status modal, and history modal; both form aliases are registered routes.
    foreach (
      [
        ['/resume', $form],
        ['/updateOrCreateResume', $form],
        [
          '/changeResumeStatus',
          ['resumeId' => 200, 'stateId' => 3, 'expectedStateId' => 1, 'date' => '2026-01-03'],
        ],
        [
          '/changeResumeStatus',
          ['resumeId' => 200, 'stateId' => 4, 'expectedStateId' => 1, 'date' => '2025-01-03'],
        ],
      ]
      as [$path, $payload]
    ) {
      $response = $this->route('POST', $path, $payload);
      self::assertSame(409, $response->getStatusCode(), $path);
      self::assertSame(
        ['success' => false, 'error' => 'backend.error.conflict.statusOutOfSync'],
        $this->jsonBody($response),
      );
      self::assertSame($before, $this->snapshot());
      self::assertFalse($this->db->inTransaction());
    }
  }

  public function testMissingHistoryMeansZeroAndRejectsNonzeroStatus(): void
  {
    $this->db->exec('DELETE FROM users WHERE userid = 30');
    $this->db->exec('DELETE FROM history WHERE resumeid = 200');
    $before = $this->snapshot();
    foreach (['/resume', '/updateOrCreateResume', '/changeResumeStatus'] as $path) {
      $response = $this->route('POST', $path, [
        'resumeId' => 200,
        'position' => 'Must not change',
        'stateId' => 2,
        'expectedStateId' => 1,
        'date' => '2026-01-02',
        'company' => ['name' => 'Must not be created'],
      ]);
      self::assertSame(409, $response->getStatusCode(), $path);
      self::assertSame(
        'backend.error.conflict.statusOutOfSync',
        $this->jsonBody($response)['error'],
      );
      self::assertSame($before, $this->snapshot());
      self::assertFalse($this->db->inTransaction());
    }
    $this->db->exec('UPDATE resumes SET stateId = 0 WHERE resumeId = 200');
    $response = $this->route('POST', '/changeResumeStatus', [
      'resumeId' => 200,
      'stateId' => 2,
      'expectedStateId' => 0,
      'date' => '2026-01-02',
    ]);
    self::assertSame(200, $response->getStatusCode());
    self::assertSame(
      2,
      (int) $this->db->query('SELECT stateId FROM resumes WHERE resumeId=200')->fetchColumn(),
    );
    self::assertSame(
      2,
      (int) $this->db->query('SELECT stateid FROM history WHERE resumeid=200')->fetchColumn(),
    );
  }

  public function testLatestHistoryUsesHighestIdRatherThanNewestDate(): void
  {
    $this->db->exec('DELETE FROM users WHERE userid = 30');
    $this->db->exec("UPDATE history SET date = '2030-01-01' WHERE resumeid = 200");
    $this->db->exec("INSERT INTO history (resumeid, stateid, date) VALUES (200, 2, '2020-01-01')");
    $before = $this->snapshot();
    $response = $this->route('POST', '/resume', [
      'resumeId' => 200,
      'position' => 'Must not change',
      'stateId' => 1,
    ]);
    self::assertSame(409, $response->getStatusCode());
    self::assertSame('backend.error.conflict.statusOutOfSync', $this->jsonBody($response)['error']);
    self::assertSame($before, $this->snapshot());

    $this->db->exec('UPDATE resumes SET stateId = 2 WHERE resumeId = 200');
    $response = $this->route('POST', '/changeResumeStatus', [
      'resumeId' => 200,
      'stateId' => 3,
      'expectedStateId' => 2,
      'date' => '2019-01-01',
    ]);
    self::assertSame(200, $response->getStatusCode());
    self::assertSame(
      3,
      (int) $this->db
        ->query('SELECT stateid FROM history WHERE resumeid=200 ORDER BY historyid DESC LIMIT 1')
        ->fetchColumn(),
    );
  }

  public function testListAndDetailDisplayTheSameLatestHistoryBaseline(): void
  {
    // Avoid the separate SCRUM-102 resolver issue while testing the status projection.
    $this->db->exec('DELETE FROM users WHERE userid IN (10, 30)');
    $this->db->exec("UPDATE history SET date='2030-01-01' WHERE resumeid=200");
    $this->db->exec("INSERT INTO history (resumeid,stateid,date) VALUES (200,2,'2020-01-01')");
    foreach (['/resumes', '/getResumesWithUsers'] as $path) {
      $response = $this->route('GET', $path);
      self::assertSame(200, $response->getStatusCode());
      self::assertSame(2, $this->jsonBody($response)[0]['stateId']);
      self::assertSame('Two', $this->jsonBody($response)[0]['stateText']);
    }
    foreach (['/resume/200', '/getResumeById/200'] as $path) {
      $response = $this->route('GET', $path);
      self::assertSame(200, $response->getStatusCode());
      self::assertSame(2, $this->jsonBody($response)['stateId']);
      self::assertSame('Two', $this->jsonBody($response)['stateText']);
    }
    $response = $this->route('POST', '/updateOrCreateResume', [
      'resumeId' => 200,
      'stateId' => 3,
      'expectedStateId' => 2,
      'position' => 'Must not change',
    ]);
    self::assertSame(409, $response->getStatusCode());
    self::assertSame('backend.error.conflict.statusOutOfSync', $this->jsonBody($response)['error']);
  }

  public function testInitialStatusLabelWithoutHistoryAndSubsequentTransition(): void
  {
    $this->db->exec('DELETE FROM users WHERE userid IN (10, 30)');
    $this->db->exec("UPDATE states SET text='backend.db.state.registered' WHERE stateid=0");
    $this->db->exec("INSERT INTO states VALUES (10, 'backend.db.state.sent')");
    $this->db->exec('UPDATE resumes SET stateId=0 WHERE resumeId=200');
    $this->db->exec('DELETE FROM history WHERE resumeid=200');

    foreach (['/resumes', '/getResumesWithUsers'] as $path) {
      $response = $this->route('GET', $path);
      self::assertSame(200, $response->getStatusCode());
      self::assertSame(0, $this->jsonBody($response)[0]['stateId']);
      self::assertSame('backend.db.state.registered', $this->jsonBody($response)[0]['stateText']);
    }
    foreach (['/resume/200', '/getResumeById/200'] as $path) {
      $response = $this->route('GET', $path);
      self::assertSame(200, $response->getStatusCode());
      self::assertSame(0, $this->jsonBody($response)['stateId']);
      self::assertSame('backend.db.state.registered', $this->jsonBody($response)['stateText']);
    }
    self::assertSame(
      0,
      (int) $this->db->query('SELECT COUNT(*) FROM history WHERE resumeid=200')->fetchColumn(),
    );

    $response = $this->route('POST', '/changeResumeStatus', [
      'resumeId' => 200,
      'stateId' => 10,
      'expectedStateId' => 0,
      'date' => '2026-01-02',
    ]);
    self::assertSame(200, $response->getStatusCode());
    self::assertSame(10, $this->jsonBody($response)['stateId']);
    self::assertSame(
      1,
      (int) $this->db->query('SELECT COUNT(*) FROM history WHERE resumeid=200')->fetchColumn(),
    );
    self::assertSame(
      10,
      (int) $this->db->query('SELECT stateid FROM history WHERE resumeid=200')->fetchColumn(),
    );
    foreach (['/resumes', '/getResumesWithUsers'] as $path) {
      $row = $this->jsonBody($this->route('GET', $path))[0];
      self::assertSame(10, $row['stateId']);
      self::assertSame('backend.db.state.sent', $row['stateText']);
    }
    foreach (['/resume/200', '/getResumeById/200'] as $path) {
      $row = $this->jsonBody($this->route('GET', $path));
      self::assertSame(10, $row['stateId']);
      self::assertSame('backend.db.state.sent', $row['stateText']);
    }
  }

  public function testAmbiguousProfileWritesAreRejectedWithoutSideEffectsOnAllAliases(): void
  {
    $before = $this->snapshot();
    foreach (['/resume', '/updateOrCreateResume'] as $path) {
      foreach ([null, 200, 300] as $id) {
        $body = [
          'position' => 'Must not change',
          'stateId' => 2,
          'company' => ['name' => 'Must not be created'],
          'contactCompany' => ['name' => 'Must not be created', 'email' => 'new@example.com'],
        ];
        if ($id !== null) {
          $body['resumeId'] = $id;
        }
        $response = $this->route('POST', $path, $body);
        self::assertSame(409, $response->getStatusCode(), "$path id=" . ($id ?? 'new'));
        self::assertFalse($this->jsonBody($response)['success']);
        self::assertSame($before, $this->snapshot());
      }
    }
    foreach ([200, 300] as $id) {
      $response = $this->route('POST', '/changeResumeStatus', [
        'resumeId' => $id,
        'stateId' => 2,
        'expectedStateId' => 1,
        'date' => '2026-01-01',
      ]);
      self::assertSame(409, $response->getStatusCode());
      self::assertFalse($this->jsonBody($response)['success']);
      self::assertSame($before, $this->snapshot());
    }
  }

  public function testAmbiguousProfilesCannotReadResumeLists(): void
  {
    $before = $this->snapshot();
    foreach (['/resumes', '/getResumesWithUsers'] as $path) {
      $response = $this->route('GET', $path);
      self::assertSame(409, $response->getStatusCode(), $path);
      self::assertSame(
        ['success' => false, 'error' => 'backend.error.conflict.ambiguousProfile'],
        $this->jsonBody($response),
      );
      self::assertSame($before, $this->snapshot());
    }
  }

  public function testResumeCreationUsesAnOwnedProfileAndJwtLoginForNestedRecords(): void
  {
    $this->db->exec('DELETE FROM users WHERE userid = 30');
    $response = $this->route('POST', '/resume', [
      'ref' => 10,
      'position' => 'New role',
      'stateId' => 2,
      'expectedStateId' => 1,
      'company' => ['name' => 'New company'],
      'contactCompany' => ['name' => 'New contact', 'email' => 'new@example.com'],
    ]);
    self::assertSame(200, $response->getStatusCode());
    $id = $this->jsonBody($response)['resumeId'];
    self::assertSame(2, $this->jsonBody($response)['stateId']);
    $row = $this->db->query("SELECT * FROM resumes WHERE resumeId = $id")->fetch();
    self::assertSame(20, (int) $row['ref']);
    self::assertSame(2, (int) $row['stateId']);
    self::assertSame(
      1,
      (int) $this->db
        ->query("SELECT COUNT(*) FROM history WHERE resumeid = $id AND stateid = 2")
        ->fetchColumn(),
    );
    self::assertSame(
      10,
      (int) $this->db
        ->query("SELECT ref FROM companies WHERE companyId = {$row['companyId']}")
        ->fetchColumn(),
    );
    self::assertSame(
      10,
      (int) $this->db
        ->query("SELECT ref FROM contacts WHERE contactid = {$row['contactCompanyId']}")
        ->fetchColumn(),
    );
  }

  public function testCreationReturnsZeroStateConsistentWithDatabaseAndHistory(): void
  {
    $this->db->exec('DELETE FROM users WHERE userid = 30');
    foreach (['/resume', '/updateOrCreateResume'] as $path) {
      $response = $this->route('POST', $path, ['position' => 'Initial role', 'stateId' => 0]);
      self::assertSame(200, $response->getStatusCode(), $path);
      $body = $this->jsonBody($response);
      self::assertSame(0, $body['stateId']);
      $id = (int) $body['resumeId'];
      self::assertSame(
        0,
        (int) $this->db->query("SELECT stateId FROM resumes WHERE resumeId=$id")->fetchColumn(),
      );
      // No history is the representation of the initial zero state.
      self::assertSame(
        0,
        (int) $this->db->query("SELECT COUNT(*) FROM history WHERE resumeid=$id")->fetchColumn(),
      );
    }
  }

  public function testResumeCreationRejectsAmbiguousMultipleProfilesWithoutSideEffects(): void
  {
    $response = $this->route('POST', '/resume', [
      'position' => 'Ambiguous',
      'company' => ['name' => 'Must not be created'],
    ]);
    self::assertSame(409, $response->getStatusCode());
    self::assertSame(3, (int) $this->db->query('SELECT COUNT(*) FROM resumes')->fetchColumn());
    self::assertSame(2, (int) $this->db->query('SELECT COUNT(*) FROM companies')->fetchColumn());
  }

  public function testUniqueProfileUpdateDoesNotMutateCollidingForeignResumeOrHistory(): void
  {
    $this->db->exec('DELETE FROM users WHERE userid = 30');
    $response = $this->route('POST', '/updateOrCreateResume', [
      'resumeId' => 200,
      'position' => 'Updated owned',
      'stateId' => 1,
    ]);
    self::assertSame(200, $response->getStatusCode());
    self::assertSame(
      'Updated owned',
      $this->db->query('SELECT position FROM resumes WHERE resumeId = 200')->fetchColumn(),
    );
    $response = $this->route('POST', '/resume', [
      'resumeId' => 100,
      'position' => 'Unauthorized',
      'stateId' => 2,
    ]);
    self::assertSame(404, $response->getStatusCode());
    self::assertFalse($this->jsonBody($response)['success']);
    self::assertSame(
      'Foreign',
      $this->db->query('SELECT position FROM resumes WHERE resumeId = 100')->fetchColumn(),
    );
    self::assertSame(
      0,
      (int) $this->db->query('SELECT COUNT(*) FROM history WHERE resumeid = 100')->fetchColumn(),
    );
    $response = $this->route('POST', '/resume', [
      'resumeId' => 999,
      'position' => 'Missing',
      'stateId' => 2,
      'company' => ['name' => 'Must not be created'],
    ]);
    self::assertSame(404, $response->getStatusCode());
    self::assertFalse($this->jsonBody($response)['success']);
    self::assertSame(2, (int) $this->db->query('SELECT COUNT(*) FROM companies')->fetchColumn());
  }

  public function testForeignResumeWithForgedStatusAndNestedRecordsIsRejectedOnBothAliases(): void
  {
    $this->db->exec('DELETE FROM users WHERE userid = 30');
    $before = $this->snapshot();
    foreach (['/resume', '/updateOrCreateResume'] as $path) {
      $response = $this->route('POST', $path, [
        'resumeId' => 100,
        'position' => 'Must not change',
        'expectedStateId' => 1,
        'stateId' => 2,
        'company' => ['companyId' => 1, 'name' => 'Must not change'],
        'contactCompany' => ['contactid' => 1, 'name' => 'Must not change'],
        'recrutingCompany' => ['name' => 'Must not be created'],
        'contactRecrutingCompany' => ['name' => 'Must not be created'],
      ]);
      self::assertSame(404, $response->getStatusCode(), $path);
      self::assertSame(
        ['success' => false, 'error' => 'backend.error.notFound.applicationNotFound'],
        $this->jsonBody($response),
      );
      self::assertSame($before, $this->snapshot(), $path);
      self::assertFalse($this->db->inTransaction(), $path);
    }
  }

  public function testUniqueProfileStatusChangesButNotCollidingForeignResume(): void
  {
    $this->db->exec('DELETE FROM users WHERE userid = 30');
    foreach ([200] as $id) {
      $response = $this->route('POST', '/changeResumeStatus', [
        'resumeId' => $id,
        'stateId' => 2,
        'expectedStateId' => 1,
        'date' => '2026-01-01',
      ]);
      self::assertSame(200, $response->getStatusCode());
      self::assertStringStartsWith('application/json', $response->getHeaderLine('Content-Type'));
      self::assertSame(
        ['success' => true, 'message' => 'backend.success.status.changed', 'stateId' => 2],
        $this->jsonBody($response),
      );
      self::assertSame('Accept', $response->getHeaderLine('Vary'));
      self::assertSame(
        2,
        (int) $this->db->query("SELECT stateId FROM resumes WHERE resumeId = $id")->fetchColumn(),
      );
      self::assertSame(
        1,
        (int) $this->db
          ->query("SELECT COUNT(*) FROM history WHERE resumeid = $id AND stateid = 2")
          ->fetchColumn(),
      );
    }
    $response = $this->route('POST', '/changeResumeStatus', [
      'resumeId' => 100,
      'stateId' => 2,
      'expectedStateId' => 1,
      'date' => '2026-01-01',
    ]);
    self::assertSame(404, $response->getStatusCode());
    self::assertSame(
      1,
      (int) $this->db->query('SELECT stateId FROM resumes WHERE resumeId = 100')->fetchColumn(),
    );
    self::assertSame(
      0,
      (int) $this->db->query('SELECT COUNT(*) FROM history WHERE resumeid = 100')->fetchColumn(),
    );
  }

  public function testStatusAndHistoryModalRequestsBothWriteTheirDatedHistory(): void
  {
    $this->db->exec('DELETE FROM users WHERE userid = 30');
    // Both frontend dialogs call the same registered route with this payload shape.
    foreach (
      [
        ['resumeId' => 200, 'stateId' => 2, 'expectedStateId' => 1, 'date' => '2026-01-02'],
        ['resumeId' => 200, 'stateId' => 3, 'expectedStateId' => 2, 'date' => '2026-01-03'],
      ]
      as $payload
    ) {
      $response = $this->route('POST', '/changeResumeStatus', $payload);
      self::assertSame(200, $response->getStatusCode());
      self::assertTrue($this->jsonBody($response)['success']);
      self::assertSame($payload['stateId'], $this->jsonBody($response)['stateId']);
      self::assertSame(
        $payload['stateId'],
        (int) $this->db->query('SELECT stateId FROM resumes WHERE resumeId=200')->fetchColumn(),
      );
      self::assertSame(
        $payload['stateId'],
        (int) $this->db
          ->query('SELECT stateid FROM history WHERE resumeid=200 ORDER BY historyid DESC LIMIT 1')
          ->fetchColumn(),
      );
    }
    self::assertSame(
      3,
      (int) $this->db->query('SELECT stateId FROM resumes WHERE resumeId=200')->fetchColumn(),
    );
    $history = $this->db
      ->query('SELECT stateid, date FROM history WHERE resumeid=200 ORDER BY historyid')
      ->fetchAll();
    self::assertSame([1, 2, 3], array_map('intval', array_column($history, 'stateid')));
    self::assertSame(['2026-01-01', '2026-01-02', '2026-01-03'], array_column($history, 'date'));
    // Login 10 owns profile 20; the JWT always carries the login ID.
    $token = $this->makeToken(['loginid' => 10]);
    $response = $this->app->handle(
      $this->makeRequest('GET', '/getHistoryByResumeId', [], ['resumeId' => 200], $token),
    );
    self::assertSame(200, $response->getStatusCode());
    self::assertSame(
      [
        ['date' => '2026-01-01', 'status' => 'One'],
        ['date' => '2026-01-02', 'status' => 'Two'],
        ['date' => '2026-01-03', 'status' => 'Three'],
      ],
      $this->jsonBody($response),
    );
  }

  public function testStaleSequentialModalUpdateDoesNotChangeStatusOrHistory(): void
  {
    $this->db->exec('DELETE FROM users WHERE userid = 30');
    $response = $this->route('POST', '/changeResumeStatus', [
      'resumeId' => 200,
      'stateId' => 2,
      'expectedStateId' => 1,
      'date' => '2026-01-02',
    ]);
    self::assertSame(200, $response->getStatusCode());
    $before = $this->snapshot();
    $response = $this->route('POST', '/changeResumeStatus', [
      'resumeId' => 200,
      'stateId' => 3,
      'expectedStateId' => 1,
      'date' => '2026-01-03',
    ]);
    self::assertSame(409, $response->getStatusCode());
    self::assertSame(
      ['success' => false, 'error' => 'backend.error.conflict.statusChanged'],
      $this->jsonBody($response),
    );
    self::assertSame($before, $this->snapshot());
    self::assertSame(
      2,
      (int) $this->db->query('SELECT stateId FROM resumes WHERE resumeId=200')->fetchColumn(),
    );
    self::assertSame([1, 2], array_map('intval', array_column($before['history'], 'stateid')));
    self::assertFalse($this->db->inTransaction());
  }

  public function testModalRejectsMissingMalformedAndUnknownStatesWithoutSideEffects(): void
  {
    $this->db->exec('DELETE FROM users WHERE userid = 30');
    $before = $this->snapshot();
    $cases = [
      ['stateId' => 2],
      ['expectedStateId' => 1],
      ['stateId' => 999, 'expectedStateId' => 1],
    ];
    foreach ([null, 'junk', [], -1, 1.5, true] as $invalid) {
      $cases[] = ['stateId' => 2, 'expectedStateId' => $invalid];
      $cases[] = ['stateId' => $invalid, 'expectedStateId' => 1];
    }
    foreach ($cases as $fields) {
      $response = $this->route(
        'POST',
        '/changeResumeStatus',
        $fields + [
          'resumeId' => 200,
          'date' => '2026-01-02',
        ],
      );
      self::assertSame(400, $response->getStatusCode(), json_encode($fields));
      self::assertStringStartsWith('application/json', $response->getHeaderLine('Content-Type'));
      self::assertFalse($this->jsonBody($response)['success']);
      self::assertSame($before, $this->snapshot());
      self::assertFalse($this->db->inTransaction());
    }
  }

  public function testModalStateZeroMustExistInStatesTable(): void
  {
    $this->db->exec('DELETE FROM users WHERE userid = 30');
    $payload = ['resumeId' => 200, 'stateId' => 0, 'expectedStateId' => 1, 'date' => '2026-01-02'];
    $response = $this->route('POST', '/changeResumeStatus', $payload);
    self::assertSame(200, $response->getStatusCode());
    self::assertSame(
      0,
      (int) $this->db->query('SELECT stateId FROM resumes WHERE resumeId=200')->fetchColumn(),
    );

    $this->db->exec('DELETE FROM states WHERE stateid = 0');
    $before = $this->snapshot();
    $response = $this->route('POST', '/changeResumeStatus', [
      'resumeId' => 200,
      'stateId' => 0,
      'expectedStateId' => 0,
      'date' => '2026-01-03',
    ]);
    self::assertSame(400, $response->getStatusCode());
    self::assertStringStartsWith('application/json', $response->getHeaderLine('Content-Type'));
    self::assertFalse($this->jsonBody($response)['success']);
    self::assertSame($before, $this->snapshot());
  }

  public function testModalForeignOwnershipAndPlainTextErrorsAreJsonWithoutSideEffects(): void
  {
    $this->db->exec('DELETE FROM users WHERE userid = 30');
    $before = $this->snapshot();
    $token = $this->makeToken(['loginid' => 10]);
    foreach (
      [
        [['resumeId' => 100, 'stateId' => 2, 'expectedStateId' => 1], 404],
        [['resumeId' => 200, 'stateId' => 2], 400],
        [['resumeId' => 200, 'stateId' => 2, 'expectedStateId' => 3], 409],
      ]
      as [$body, $status]
    ) {
      $request = $this->makeRequest(
        'POST',
        '/changeResumeStatus',
        $body + ['date' => '2026-01-02'],
        [],
        $token,
      )->withHeader('Accept', 'text/plain');
      $response = $this->app->handle($request);
      self::assertSame($status, $response->getStatusCode());
      self::assertStringStartsWith('application/json', $response->getHeaderLine('Content-Type'));
      self::assertFalse($this->jsonBody($response)['success']);
      self::assertSame($before, $this->snapshot());
      self::assertFalse($this->db->inTransaction());
    }
  }

  public function testLegacyFullFormRejectsStaleStateAndAcceptsCurrentStateWithoutHistory(): void
  {
    $this->db->exec('DELETE FROM users WHERE userid = 30');
    $response = $this->route('POST', '/changeResumeStatus', [
      'resumeId' => 200,
      'stateId' => 2,
      'expectedStateId' => 1,
      'date' => '2026-01-01',
    ]);
    self::assertSame(200, $response->getStatusCode());
    $afterStatusChange = $this->snapshot();
    self::assertCount(2, $afterStatusChange['history']);

    $form = [
      'resumeId' => 200,
      'position' => 'Edited role',
      'stateId' => 1,
      'link' => 'https://example.com/job',
      'comment' => 'Edited comment',
      'company' => ['companyId' => 1, 'name' => 'Edited company'],
      'contactCompany' => ['contactid' => 1, 'name' => 'Edited contact'],
      'recrutingCompany' => ['name' => 'New recruiter'],
    ];
    foreach (['/resume', '/updateOrCreateResume'] as $path) {
      $response = $this->route('POST', $path, $form);
      self::assertSame(409, $response->getStatusCode(), $path);
      self::assertSame(
        ['success' => false, 'error' => 'backend.error.conflict.statusChanged'],
        $this->jsonBody($response),
      );
      self::assertSame($afterStatusChange, $this->snapshot());
      self::assertFalse($this->db->inTransaction());
    }

    $form['stateId'] = 2;
    $response = $this->route('POST', '/updateOrCreateResume', $form);
    self::assertSame(200, $response->getStatusCode());
    self::assertTrue($this->jsonBody($response)['success']);
    $afterFreshForm = $this->snapshot();
    self::assertSame($afterStatusChange['history'], $afterFreshForm['history']);
    self::assertSame($afterStatusChange['audit_log'], $afterFreshForm['audit_log']);
    $row = $this->db->query('SELECT position, stateId FROM resumes WHERE resumeId = 200')->fetch();
    self::assertSame('Edited role', $row['position']);
    self::assertSame(2, (int) $row['stateId']);
    self::assertSame(
      'Edited company',
      $this->db->query('SELECT name FROM companies WHERE companyId = 1')->fetchColumn(),
    );
  }

  public function testFullFormWithoutBaselinePreservesCurrentStatusAndRejectsMismatchedStatusForJsonAndFormBodies(): void
  {
    $this->db->exec('DELETE FROM users WHERE userid = 30');
    foreach (['/resume', '/updateOrCreateResume'] as $path) {
      foreach (
        [
          [
            'application/json',
            ['resumeId' => 200, 'position' => 'Current-state edit', 'stateId' => 1],
          ],
          [
            'application/x-www-form-urlencoded',
            ['resumeId' => 200, 'position' => 'Current-state edit', 'stateId' => 1],
          ],
        ]
        as [$contentType, $payload]
      ) {
        $body =
          $contentType === 'application/json'
            ? json_encode($payload, JSON_THROW_ON_ERROR)
            : http_build_query($payload);
        $response = $this->routeEncoded($path, $contentType, $body);
        self::assertSame(200, $response->getStatusCode(), "$path $contentType");
        self::assertSame(
          1,
          (int) $this->db->query('SELECT stateId FROM resumes WHERE resumeId = 200')->fetchColumn(),
        );
        self::assertSame(
          'Current-state edit',
          $this->db->query('SELECT position FROM resumes WHERE resumeId = 200')->fetchColumn(),
        );

        $beforeStale = $this->snapshot();
        $stalePayload = [
          'resumeId' => 200,
          'position' => 'Must not be written',
          'stateId' => 2,
        ];
        $staleBody =
          $contentType === 'application/json'
            ? json_encode($stalePayload, JSON_THROW_ON_ERROR)
            : http_build_query($stalePayload);
        $stale = $this->routeEncoded($path, $contentType, $staleBody);
        self::assertSame(409, $stale->getStatusCode(), "$path $contentType stale status");
        self::assertSame(
          ['success' => false, 'error' => 'backend.error.conflict.statusChanged'],
          $this->jsonBody($stale),
        );
        self::assertSame($beforeStale, $this->snapshot());
        self::assertFalse($this->db->inTransaction());
      }
    }
  }

  public function testFullFormExplicitStatusChangesUpdateHistoryAtomicallyOnBothAliases(): void
  {
    $this->db->exec('DELETE FROM users WHERE userid = 30');
    foreach ([['/resume', 1, 2], ['/updateOrCreateResume', 2, 3]] as [$path, $baseline, $state]) {
      $response = $this->route('POST', $path, [
        'resumeId' => 200,
        'position' => "Updated $state",
        'stateId' => $state,
        'expectedStateId' => $baseline,
        'company' => ['companyId' => 1, 'name' => "Company $state"],
        'contactCompany' => ['contactid' => 1, 'name' => "Contact $state"],
      ]);
      self::assertSame(200, $response->getStatusCode(), $path);
      self::assertTrue($this->jsonBody($response)['success']);
      self::assertSame($state, $this->jsonBody($response)['stateId']);
      $row = $this->db
        ->query('SELECT position, stateId FROM resumes WHERE resumeId = 200')
        ->fetch();
      self::assertSame("Updated $state", $row['position']);
      self::assertSame($state, (int) $row['stateId']);
      self::assertSame(
        "Company $state",
        $this->db->query('SELECT name FROM companies WHERE companyId = 1')->fetchColumn(),
      );
      self::assertSame(
        "Contact $state",
        $this->db->query('SELECT name FROM contacts WHERE contactid = 1')->fetchColumn(),
      );
      self::assertFalse($this->db->inTransaction());
    }
    $history = $this->db
      ->query('SELECT resumeid, stateid, date FROM history ORDER BY historyid')
      ->fetchAll();
    self::assertCount(3, $history);
    self::assertSame([200, 200, 200], array_map('intval', array_column($history, 'resumeid')));
    self::assertSame([1, 2, 3], array_map('intval', array_column($history, 'stateid')));
    self::assertNotEmpty($history[0]['date']);
    self::assertNotEmpty($history[1]['date']);
    $audit = $this->db
      ->query('SELECT loginid, action, meta FROM audit_log ORDER BY id')
      ->fetchAll();
    self::assertCount(2, $audit);
    foreach ($audit as $index => $entry) {
      self::assertSame(10, (int) $entry['loginid']);
      self::assertSame('status_change', $entry['action']);
      self::assertSame(
        ['resumeId' => 200, 'from' => $index + 1, 'to' => $index + 2],
        json_decode($entry['meta'], true),
      );
    }
  }

  public function testUnchangedBaselinePreservesConcurrentModalStatusAndSavesOtherFields(): void
  {
    $this->db->exec('DELETE FROM users WHERE userid = 30');
    $response = $this->route('POST', '/changeResumeStatus', [
      'resumeId' => 200,
      'stateId' => 2,
      'expectedStateId' => 1,
      'date' => '2026-01-01',
    ]);
    self::assertSame(200, $response->getStatusCode());
    $afterModal = $this->snapshot();
    self::assertCount(2, $afterModal['history']);

    foreach (['/resume', '/updateOrCreateResume'] as $path) {
      $response = $this->route('POST', $path, [
        'resumeId' => 200,
        'position' => "Edited via $path",
        'stateId' => 1,
        'expectedStateId' => 1,
        'company' => ['companyId' => 1, 'name' => "Edited via $path"],
        'contactCompany' => ['contactid' => 1, 'name' => "Edited via $path"],
      ]);
      self::assertSame(200, $response->getStatusCode(), $path);
      self::assertTrue($this->jsonBody($response)['success']);
      self::assertSame(2, $this->jsonBody($response)['stateId']);
      $row = $this->db
        ->query('SELECT position, stateId FROM resumes WHERE resumeId = 200')
        ->fetch();
      self::assertSame("Edited via $path", $row['position']);
      self::assertSame(2, (int) $row['stateId']);
      self::assertSame(
        "Edited via $path",
        $this->db->query('SELECT name FROM companies WHERE companyId = 1')->fetchColumn(),
      );
      self::assertSame(
        "Edited via $path",
        $this->db->query('SELECT name FROM contacts WHERE contactid = 1')->fetchColumn(),
      );
      self::assertSame($afterModal['history'], $this->snapshot()['history']);
      self::assertFalse($this->db->inTransaction());
    }
  }

  public function testStaleExplicitStatusChangeRollsBackAllNestedChanges(): void
  {
    $this->db->exec('DELETE FROM users WHERE userid = 30');
    $response = $this->route('POST', '/changeResumeStatus', [
      'resumeId' => 200,
      'stateId' => 2,
      'expectedStateId' => 1,
      'date' => '2026-01-01',
    ]);
    self::assertSame(200, $response->getStatusCode());
    $before = $this->snapshot();

    foreach (['/resume', '/updateOrCreateResume'] as $path) {
      $response = $this->route('POST', $path, [
        'resumeId' => 200,
        'position' => 'Must roll back',
        'stateId' => 3,
        'expectedStateId' => 1,
        'company' => ['companyId' => 1, 'name' => 'Must roll back'],
        'contactCompany' => ['contactid' => 1, 'name' => 'Must roll back'],
        'recrutingCompany' => ['name' => 'Must not be created'],
        'contactRecrutingCompany' => ['name' => 'Must not be created'],
      ]);
      self::assertSame(409, $response->getStatusCode(), $path);
      self::assertSame(
        ['success' => false, 'error' => 'backend.error.conflict.statusChanged'],
        $this->jsonBody($response),
      );
      self::assertSame($before, $this->snapshot());
      self::assertSame($before['audit_log'], $this->snapshot()['audit_log']);
      self::assertFalse($this->db->inTransaction());
    }
  }

  public function testInvalidStatusOrBaselineIsRejectedWithoutSideEffects(): void
  {
    $this->db->exec('DELETE FROM users WHERE userid = 30');
    $before = $this->snapshot();
    $cases = [];
    foreach ([null, 'junk', [], -1] as $invalid) {
      $cases[] = ['stateId' => 2, 'expectedStateId' => $invalid];
      $cases[] = ['stateId' => $invalid, 'expectedStateId' => 1];
    }
    foreach (['/resume', '/updateOrCreateResume'] as $path) {
      foreach ($cases as $fields) {
        $response = $this->route(
          'POST',
          $path,
          $fields + [
            'resumeId' => 200,
            'position' => 'Must not change',
            'company' => ['companyId' => 1, 'name' => 'Must not change'],
            'contactCompany' => ['contactid' => 1, 'name' => 'Must not change'],
            'recrutingCompany' => ['name' => 'Must not be created'],
          ],
        );
        self::assertSame(400, $response->getStatusCode(), $path . ' ' . json_encode($fields));
        self::assertFalse($this->jsonBody($response)['success']);
        self::assertSame($before, $this->snapshot());
        self::assertFalse($this->db->inTransaction());
      }
    }
  }

  public function testUnknownStateIsRejectedForBothFormAliasesAndCreation(): void
  {
    $this->db->exec('DELETE FROM users WHERE userid = 30');
    $before = $this->snapshot();
    foreach (['/resume', '/updateOrCreateResume'] as $path) {
      foreach ([0, 200] as $resumeId) {
        $response = $this->route('POST', $path, [
          'resumeId' => $resumeId,
          'stateId' => 99999,
          'expectedStateId' => 1,
          'company' => ['name' => 'Must not be created'],
        ]);
        self::assertSame(400, $response->getStatusCode());
        self::assertSame(
          'backend.error.validation.invalidState',
          $this->jsonBody($response)['error'],
        );
        self::assertSame($before, $this->snapshot());
      }
    }
  }

  public function testUpdateWithoutStatePreservesCurrentStatusAndHistory(): void
  {
    $this->db->exec('DELETE FROM users WHERE userid = 30');
    $response = $this->route('POST', '/changeResumeStatus', [
      'resumeId' => 200,
      'stateId' => 2,
      'expectedStateId' => 1,
      'date' => '2026-01-01',
    ]);
    self::assertSame(200, $response->getStatusCode());
    $before = $this->snapshot();

    $response = $this->route('POST', '/resume', [
      'resumeId' => 200,
      'position' => 'Edited without status',
    ]);
    self::assertSame(200, $response->getStatusCode());
    self::assertTrue($this->jsonBody($response)['success']);
    $row = $this->db->query('SELECT position, stateId FROM resumes WHERE resumeId = 200')->fetch();
    self::assertSame('Edited without status', $row['position']);
    self::assertSame(2, (int) $row['stateId']);
    $after = $this->snapshot();
    self::assertSame($before['history'], $after['history']);
    self::assertSame($before['audit_log'], $after['audit_log']);
  }

  public function testUpdateWithoutSelectedStatePreservesStatusEvenWithBaseline(): void
  {
    $this->db->exec('DELETE FROM users WHERE userid = 30');
    $response = $this->route('POST', '/changeResumeStatus', [
      'resumeId' => 200,
      'stateId' => 2,
      'expectedStateId' => 1,
      'date' => '2026-01-01',
    ]);
    self::assertSame(200, $response->getStatusCode());
    $before = $this->snapshot();
    $response = $this->route('POST', '/resume', [
      'resumeId' => 200,
      'position' => 'Edited without selected state',
      'expectedStateId' => 1,
    ]);
    self::assertSame(200, $response->getStatusCode());
    self::assertSame(2, $this->jsonBody($response)['stateId']);
    $row = $this->db->query('SELECT position, stateId FROM resumes WHERE resumeId = 200')->fetch();
    self::assertSame('Edited without selected state', $row['position']);
    self::assertSame(2, (int) $row['stateId']);
    self::assertSame($before['history'], $this->snapshot()['history']);
  }

  public function testUnchangedBaselinePreservesStatusChangedBeforeTransaction(): void
  {
    $this->db->exec('DELETE FROM users WHERE userid = 30');
    $this->db->beforeTransaction = static function (PDO $db): void {
      $db->exec('UPDATE resumes SET stateId = 2 WHERE resumeId = 200');
      $db->exec("INSERT INTO history (resumeid, stateid, date) VALUES (200, 2, '2026-01-02')");
    };
    $response = $this->route('POST', '/resume', [
      'resumeId' => 200,
      'position' => 'Edited during race',
      'stateId' => 1,
      'expectedStateId' => 1,
    ]);
    self::assertNull($this->db->beforeTransaction);
    self::assertSame(200, $response->getStatusCode());
    $row = $this->db->query('SELECT position, stateId FROM resumes WHERE resumeId = 200')->fetch();
    self::assertSame('Edited during race', $row['position']);
    self::assertSame(2, (int) $row['stateId']);
    self::assertSame(2, (int) $this->db->query('SELECT COUNT(*) FROM history')->fetchColumn());
    self::assertFalse($this->db->inTransaction());
  }

  public function testExplicitStatusChangeRejectsStateChangedAfterOwnershipCheck(): void
  {
    $this->db->exec('DELETE FROM users WHERE userid = 30');
    $this->db->beforeTransaction = static function (PDO $db): void {
      $db->exec('UPDATE resumes SET stateId = 2 WHERE resumeId = 200');
      $db->exec("INSERT INTO history (resumeid, stateid, date) VALUES (200, 2, '2026-01-02')");
    };
    $response = $this->route('POST', '/updateOrCreateResume', [
      'resumeId' => 200,
      'position' => 'Must roll back',
      'stateId' => 3,
      'expectedStateId' => 1,
      'company' => ['companyId' => 1, 'name' => 'Must roll back'],
      'contactCompany' => ['contactid' => 1, 'name' => 'Must roll back'],
      'recrutingCompany' => ['name' => 'Must roll back'],
    ]);
    self::assertNull($this->db->beforeTransaction);
    self::assertSame(409, $response->getStatusCode());
    self::assertSame('backend.error.conflict.statusChanged', $this->jsonBody($response)['error']);
    self::assertSame(
      'First',
      $this->db->query('SELECT position FROM resumes WHERE resumeId=200')->fetchColumn(),
    );
    self::assertSame(
      2,
      (int) $this->db->query('SELECT stateId FROM resumes WHERE resumeId=200')->fetchColumn(),
    );
    self::assertSame(2, (int) $this->db->query('SELECT COUNT(*) FROM companies')->fetchColumn());
    self::assertSame(
      'Owned company',
      $this->db->query('SELECT name FROM companies WHERE companyId = 1')->fetchColumn(),
    );
    self::assertSame(
      'Contact',
      $this->db->query('SELECT name FROM contacts WHERE contactid = 1')->fetchColumn(),
    );
    self::assertSame(2, (int) $this->db->query('SELECT COUNT(*) FROM history')->fetchColumn());
    self::assertFalse($this->db->inTransaction());
  }

  private function assertSanitizedDatabaseError(ResponseInterface $response): void
  {
    self::assertSame(500, $response->getStatusCode());
    self::assertStringStartsWith('application/json', $response->getHeaderLine('Content-Type'));
    self::assertSame(
      ['success' => false, 'error' => 'backend.error.database'],
      $this->jsonBody($response),
    );
    $body = (string) $response->getBody();
    self::assertStringNotContainsString('sensitive_database_secret', $body);
    self::assertStringNotContainsString('SQLSTATE', $body);
    self::assertStringNotContainsString('INSERT INTO', $body);
    self::assertStringNotContainsString('UPDATE resumes', $body);
  }

  public function testResumeCreateAndUpdateDatabaseErrorsAreSanitizedAndRolledBack(): void
  {
    $this->db->exec('DELETE FROM users WHERE userid = 30');
    $this->db->exec(
      "CREATE TRIGGER reject_resume_update BEFORE UPDATE ON resumes BEGIN SELECT RAISE(ABORT, 'sensitive_database_secret UPDATE resumes'); END",
    );
    $this->db->exec(
      "CREATE TRIGGER reject_resume_insert BEFORE INSERT ON resumes BEGIN SELECT RAISE(ABORT, 'sensitive_database_secret INSERT INTO resumes'); END",
    );
    $before = $this->snapshot();
    foreach (
      [
        ['/updateOrCreateResume', ['resumeId' => 200, 'stateId' => 1]],
        ['/resume', ['stateId' => 1]],
      ]
      as [$path, $fields]
    ) {
      $response = $this->route(
        'POST',
        $path,
        $fields + [
          'position' => 'Must roll back',
          'company' => ['name' => 'Must roll back'],
          'contactCompany' => ['name' => 'Must roll back', 'email' => 'rollback@example.com'],
        ],
      );
      $this->assertSanitizedDatabaseError($response);
      self::assertSame($before, $this->snapshot());
      self::assertFalse($this->db->inTransaction());
    }
  }

  public function testStatusHistoryInsertFailureRollsBackStatusAndOtherSideEffects(): void
  {
    $this->db->exec('DELETE FROM users WHERE userid = 30');
    $this->db->exec(
      "CREATE TRIGGER reject_history BEFORE INSERT ON history BEGIN SELECT RAISE(ABORT, 'sensitive_database_secret INSERT INTO history'); END",
    );
    $before = $this->snapshot();
    $response = $this->route('POST', '/changeResumeStatus', [
      'resumeId' => 200,
      'stateId' => 2,
      'expectedStateId' => 1,
      'date' => '2026-01-01',
    ]);
    $this->assertSanitizedDatabaseError($response);
    self::assertSame($before, $this->snapshot());
    self::assertFalse($this->db->inTransaction());
  }

  public function testFullFormHistoryFailureRollsBackStatusAndNestedChanges(): void
  {
    $this->db->exec('DELETE FROM users WHERE userid = 30');
    $this->db->exec(
      "CREATE TRIGGER reject_history BEFORE INSERT ON history BEGIN SELECT RAISE(ABORT, 'sensitive_database_secret INSERT INTO history'); END",
    );
    $before = $this->snapshot();
    foreach (['/resume', '/updateOrCreateResume'] as $path) {
      $response = $this->route('POST', $path, [
        'resumeId' => 200,
        'position' => 'Must roll back',
        'stateId' => 2,
        'expectedStateId' => 1,
        'company' => ['companyId' => 1, 'name' => 'Must roll back'],
        'contactCompany' => ['contactid' => 1, 'name' => 'Must roll back'],
        'recrutingCompany' => ['name' => 'Must not be created'],
        'contactRecrutingCompany' => ['name' => 'Must not be created'],
      ]);
      $this->assertSanitizedDatabaseError($response);
      self::assertSame($before, $this->snapshot());
      self::assertSame($before['audit_log'], $this->snapshot()['audit_log']);
      self::assertFalse($this->db->inTransaction());
    }
  }

  public function testMalformedNestedValuesAreRejectedWithoutPartialWrites(): void
  {
    $this->db->exec('DELETE FROM users WHERE userid = 30');
    $before = $this->snapshot();
    $cases = [];
    foreach (
      ['company', 'recrutingCompany', 'contactCompany', 'contactRecrutingCompany']
      as $field
    ) {
      foreach (
        ['invalid', 42, true, ['name' => ['invalid']], ['name' => new stdClass()]]
        as $invalid
      ) {
        $nested = ['company' => ['name' => 'Must roll back']];
        $nested[$field] = $invalid;
        $cases[] = $nested;
      }
    }
    foreach (['/resume', '/updateOrCreateResume'] as $path) {
      foreach ([0, 200] as $resumeId) {
        foreach ($cases as $nested) {
          $response = $this->route(
            'POST',
            $path,
            [
              'resumeId' => $resumeId,
              'position' => 'Must not change',
              'stateId' => 1,
            ] + $nested,
          );
          self::assertSame(400, $response->getStatusCode(), $path . ' ' . json_encode($nested));
          self::assertStringStartsWith(
            'application/json',
            $response->getHeaderLine('Content-Type'),
          );
          self::assertFalse($this->jsonBody($response)['success']);
          self::assertSame($before, $this->snapshot());
          self::assertFalse($this->db->inTransaction());
        }
      }
    }
  }

  public function testUnexpectedThrowableRollsBackNestedWritesAndReturnsSanitizedJson(): void
  {
    $this->db->exec('DELETE FROM users WHERE userid = 30');
    $before = $this->snapshot();
    $this->db->throwOnResumeUpdate = true;
    $response = $this->route('POST', '/resume', [
      'resumeId' => 200,
      'position' => 'Must roll back',
      'stateId' => 2,
      'expectedStateId' => 1,
      'company' => ['name' => 'Must roll back'],
      'contactCompany' => ['name' => 'Must roll back', 'email' => 'rollback@example.com'],
    ]);
    self::assertFalse($this->db->throwOnResumeUpdate, 'The fault injection must have run');
    $this->assertSanitizedDatabaseError($response);
    self::assertSame($before, $this->snapshot());
    self::assertFalse($this->db->inTransaction());
  }

  public function testStatusPlainTextSuccessRequiresExplicitAccept(): void
  {
    $this->db->exec('DELETE FROM users WHERE userid = 30');
    $token = $this->makeToken(['loginid' => 10]);
    $request = $this->makeRequest(
      'POST',
      '/changeResumeStatus',
      [
        'resumeId' => 200,
        'stateId' => 2,
        'expectedStateId' => 1,
        'date' => '2026-01-01',
      ],
      [],
      $token,
    )->withHeader('Accept', 'text/plain');
    $response = $this->app->handle($request);
    self::assertSame(200, $response->getStatusCode());
    self::assertSame('text/plain', $response->getHeaderLine('Content-Type'));
    self::assertSame('backend.success.status.changed', (string) $response->getBody());
    self::assertSame(
      2,
      (int) $this->db->query('SELECT stateId FROM resumes WHERE resumeId=200')->fetchColumn(),
    );
    self::assertSame(
      2,
      (int) $this->db->query('SELECT COUNT(*) FROM history WHERE resumeid=200')->fetchColumn(),
    );
  }

  public function testStatusCompareAndSwapRejectsAnInterveningStateChange(): void
  {
    $this->db->exec('DELETE FROM users WHERE userid = 30');
    // The competing write commits after the service's SELECT and before its transaction.
    $this->db->beforeTransaction = static function (PDO $db): void {
      $db->exec('UPDATE resumes SET stateId = 3 WHERE resumeId = 200');
      $db->exec("INSERT INTO history (resumeid, stateid, date) VALUES (200, 3, '2026-01-02')");
    };
    $response = $this->route('POST', '/changeResumeStatus', [
      'resumeId' => 200,
      'stateId' => 2,
      'expectedStateId' => 1,
      'date' => '2026-01-01',
    ]);
    self::assertNull($this->db->beforeTransaction, 'The race injection must have run');
    self::assertSame(409, $response->getStatusCode());
    self::assertFalse($this->jsonBody($response)['success']);
    self::assertSame(
      3,
      (int) $this->db->query('SELECT stateId FROM resumes WHERE resumeId = 200')->fetchColumn(),
    );
    self::assertSame(2, (int) $this->db->query('SELECT COUNT(*) FROM history')->fetchColumn());
    self::assertSame(0, (int) $this->db->query('SELECT COUNT(*) FROM audit_log')->fetchColumn());
    self::assertFalse($this->db->inTransaction());
  }

  public function testResumeNestedForeignRecordsAreRejectedAndRolledBack(): void
  {
    $this->db->exec('DELETE FROM users WHERE userid = 30');
    foreach (
      [
        ['company' => ['companyId' => 2, 'name' => 'Stolen']],
        [
          'company' => ['companyId' => 1, 'name' => 'Changed'],
          'contactCompany' => ['contactid' => 2, 'name' => 'Stolen'],
        ],
      ]
      as $nested
    ) {
      $response = $this->route(
        'POST',
        '/resume',
        [
          'resumeId' => 200,
          'position' => 'Changed',
          'stateId' => 1,
        ] + $nested,
      );
      self::assertSame(404, $response->getStatusCode());
      self::assertSame(
        'Owned company',
        $this->db->query('SELECT name FROM companies WHERE companyId=1')->fetchColumn(),
      );
      self::assertSame(
        'Foreign company',
        $this->db->query('SELECT name FROM companies WHERE companyId=2')->fetchColumn(),
      );
      self::assertSame(
        99,
        (int) $this->db->query('SELECT ref FROM contacts WHERE contactid=2')->fetchColumn(),
      );
      self::assertSame(
        'First',
        $this->db->query('SELECT position FROM resumes WHERE resumeId=200')->fetchColumn(),
      );
      self::assertSame(1, (int) $this->db->query('SELECT COUNT(*) FROM history')->fetchColumn());
    }
  }

  public function testContactsReadAndCreateUseJwtLoginNotCollidingUserid(): void
  {
    $response = $this->route('GET', '/contacts');
    self::assertSame(200, $response->getStatusCode());
    self::assertSame(
      [1],
      array_map('intval', array_column($this->jsonBody($response), 'contactid')),
    );
    $response = $this->route('POST', '/contact', [
      'vorname' => 'New',
      'name' => 'Person',
      'email' => 'new@example.com',
      'anrede' => 1,
      'company' => 1,
      'ref' => 99,
    ]);
    self::assertSame(201, $response->getStatusCode());
    $id = $this->jsonBody($response)['contactid'];
    self::assertSame(
      10,
      (int) $this->db->query("SELECT ref FROM contacts WHERE contactid = $id")->fetchColumn(),
    );
  }

  public function testContactUpdateCannotTakeOverAnotherLoginContact(): void
  {
    $response = $this->route('POST', '/addContact', [
      'contactid' => 1,
      'vorname' => 'Updated',
      'name' => 'Contact',
      'email' => 'own@example.com',
      'anrede' => 1,
      'company' => 1,
    ]);
    self::assertSame(200, $response->getStatusCode());
    self::assertSame(
      'Updated',
      $this->db->query('SELECT vorname FROM contacts WHERE contactid = 1')->fetchColumn(),
    );
    $this->route('POST', '/createOrUpdateContact', [
      'contactid' => 2,
      'vorname' => 'Changed',
      'name' => 'Person',
      'email' => 'changed@example.com',
      'anrede' => 1,
      'company' => 1,
    ]);
    $row = $this->db->query('SELECT ref, vorname FROM contacts WHERE contactid = 2')->fetch();
    self::assertSame(99, (int) $row['ref']);
    self::assertSame('Foreign', $row['vorname']);
  }
}

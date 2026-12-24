<?php
use PHPUnit\Framework\TestCase;
use App\Services\ResumeService;
use App\Controllers\ResumeController;
use Psr\Container\ContainerInterface;
use Slim\Factory\AppFactory;
use Slim\App;

class ResumeServiceTest extends TestCase
{
  use TestHelpers;

  private ResumeService $service;
  private PDO $pdo;
  private App $app;

  protected function setUp(): void
  {
    $this->pdo = new PDO('sqlite::memory:');
    $this->pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);

    $this->pdo->exec(
      'CREATE TABLE users (
        userid INTEGER PRIMARY KEY AUTOINCREMENT,
        loginid INTEGER,
        name TEXT
      )',
    );
    $this->pdo->exec("INSERT INTO users (userid, loginid, name) VALUES (1, 1, 'John Doe')");

    $this->pdo->exec(
      'CREATE TABLE companies (
        companyId INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT,
        city TEXT,
        street TEXT,
        houseNumber TEXT,
        postalCode TEXT,
        isrecruter INTEGER DEFAULT 0,
        ref INTEGER
      )',
    );

    $this->pdo->exec(
      'CREATE TABLE contacts (
        contactid INTEGER PRIMARY KEY AUTOINCREMENT,
        anrede INTEGER,
        title TEXT,
        vorname TEXT,
        zusatzname TEXT,
        name TEXT,
        email TEXT,
        phone TEXT,
        mobile TEXT,
        company INTEGER,
        ref INTEGER
      )',
    );

    $this->pdo->exec(
      'CREATE TABLE resumes (
        resumeId INTEGER PRIMARY KEY AUTOINCREMENT,
        ref INTEGER,
        position TEXT,
        stateId INTEGER DEFAULT 0,
        link TEXT,
        comment TEXT,
        companyId INTEGER,
        parentCompanyId INTEGER,
        contactCompanyId INTEGER,
        contactParentCompanyId INTEGER,
        created TEXT
      )',
    );

    $this->pdo->exec(
      'CREATE TABLE history (
        historyid INTEGER PRIMARY KEY AUTOINCREMENT,
        resumeid INTEGER,
        date TEXT,
        stateid INTEGER
      )',
    );
    $this->pdo->exec('CREATE TABLE states (stateid INTEGER PRIMARY KEY, text TEXT)');
    $this->pdo->exec(
      "INSERT INTO states (stateid, text) VALUES (1, 'one'), (2, 'two'), (3, 'three'), (4, 'four')",
    );

    // S-08: audit_log für den Audit-Test von changeResumeStatus.
    $this->pdo->exec(
      'CREATE TABLE audit_log (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        loginid INTEGER,
        action VARCHAR(50) NOT NULL,
        ip_hash CHAR(64),
        user_agent VARCHAR(255),
        meta TEXT,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
      )',
    );

    $this->service = new ResumeService($this->pdo);
    $controller = (new ReflectionClass(ResumeController::class))->newInstanceWithoutConstructor();
    (new ReflectionProperty(ResumeController::class, 'service'))->setValue(
      $controller,
      $this->service,
    );
    $container = new class ($controller) implements ContainerInterface {
      public function __construct(private ResumeController $controller) {}

      public function get(string $id): mixed
      {
        return $this->controller;
      }

      public function has(string $id): bool
      {
        return $id === ResumeController::class;
      }
    };
    $this->app = AppFactory::createFromContainer($container);
    $registerRoutes = require __DIR__ . '/../../src/Routes/api.php';
    $registerRoutes($this->app);
  }

  public static function listPaths(): array
  {
    return [['/getResumesWithUsers'], ['/resumes']];
  }

  /** @dataProvider listPaths */
  public function testListRequiresAnExistingAuthenticatedLogin(string $path): void
  {
    foreach ([null, 'invalid', $this->makeToken(['loginid' => 999])] as $token) {
      $response = $this->app->handle($this->makeRequest('GET', $path, [], [], $token));
      $this->assertSame(401, $response->getStatusCode());
      $this->assertFalse($this->jsonBody($response)['success']);
    }

    // A userid matching the token must not impersonate a non-existent loginid.
    $this->pdo->exec("INSERT INTO users (userid, loginid, name) VALUES (999, 300, 'Other')");
    $response = $this->app->handle(
      $this->makeRequest('GET', $path, [], [], $this->makeToken(['loginid' => 999])),
    );
    $this->assertSame(401, $response->getStatusCode());
  }

  /** @dataProvider listPaths */
  public function testListIsolatesCollidingIdentitiesAndRelatedObjects(string $path): void
  {
    $this->pdo->exec("
      INSERT INTO users (userid, loginid, name) VALUES
        (2, 20, 'Other'), (20, 30, 'Collision'), (40, 60, 'Earlier collision'),
        (50, 40, 'Actual owner');
      INSERT INTO companies (companyId, name, ref) VALUES
        (1, 'Own company', 20), (2, 'Foreign company', 30);
      INSERT INTO contacts (contactid, name, company, ref) VALUES
        (1, 'Own contact', 1, 20), (2, 'Foreign contact', 2, 30);
      INSERT INTO resumes (resumeId, ref, position, companyId, parentCompanyId, contactCompanyId, contactParentCompanyId)
      VALUES
        (10, 2, 'Owned', 1, 1, 1, 1),
        (11, 2, 'Foreign links', 2, 2, 2, 2),
        (12, 20, 'Foreign resume', 2, 2, 2, 2),
        (13, 40, 'Earlier foreign resume', NULL, NULL, NULL, NULL),
        (14, 50, 'Actual owner resume', NULL, NULL, NULL, NULL);
    ");
    $request = $this->makeRequest('GET', $path, [], [], $this->makeToken(['loginid' => 20]));
    $response = $this->app->handle($request);
    $this->assertSame(200, $response->getStatusCode());
    $rows = array_column($this->jsonBody($response), null, 'resumeId');
    $this->assertCount(2, $rows);
    $this->assertArrayNotHasKey(12, $rows);
    $this->assertSame('Own company', $rows[10]['company']['name']);
    $this->assertSame('Own company', $rows[10]['recrutingCompany']['name']);
    $this->assertSame('Own contact', $rows[10]['contactCompany']['name']);
    $this->assertSame('Own contact', $rows[10]['contactRecrutingCompany']['name']);
    foreach (['company', 'recrutingCompany', 'contactCompany', 'contactRecrutingCompany'] as $key) {
      $this->assertNull($rows[11][$key]);
    }
    $response = $this->app->handle(
      $this->makeRequest('GET', $path, [], [], $this->makeToken(['loginid' => 40])),
    );
    $this->assertSame(200, $response->getStatusCode());
    $this->assertSame([14], array_column($this->jsonBody($response), 'resumeId'));
  }

  /** @dataProvider listPaths */
  public function testListIncludesEveryProfileOfLoginWithoutLeakingForeignData(string $path): void
  {
    $this->pdo->exec("
      INSERT INTO users (userid, loginid, name) VALUES
        (2, 20, 'First'), (3, 20, 'Second'), (20, 30, 'Collision'), (4, 40, 'Empty');
      INSERT INTO companies (companyId, name, ref) VALUES
        (1, 'Shared company', 20), (2, 'Foreign company', 30);
      INSERT INTO contacts (contactid, name, company, ref) VALUES
        (1, 'Shared contact', 1, 20), (2, 'Foreign contact', 2, 30);
      INSERT INTO resumes (resumeId, ref, position, companyId, parentCompanyId, contactCompanyId, contactParentCompanyId)
      VALUES
        (10, 2, 'First profile', 1, 2, 1, 2),
        (11, 3, 'Second profile', 2, 1, 2, 1),
        (12, 20, 'Foreign profile', 2, 2, 2, 2);
    ");
    $response = $this->app->handle(
      $this->makeRequest('GET', $path, [], [], $this->makeToken(['loginid' => 20])),
    );
    $this->assertSame(200, $response->getStatusCode());
    $rows = array_column($this->jsonBody($response), null, 'resumeId');
    $this->assertCount(2, $rows);
    $this->assertSame(2, $rows[10]['ref']);
    $this->assertSame(3, $rows[11]['ref']);
    $this->assertArrayNotHasKey(12, $rows);
    $this->assertSame('Shared company', $rows[10]['company']['name']);
    $this->assertNull($rows[10]['recrutingCompany']);
    $this->assertSame('Shared contact', $rows[10]['contactCompany']['name']);
    $this->assertNull($rows[10]['contactRecrutingCompany']);
    $this->assertNull($rows[11]['company']);
    $this->assertSame('Shared company', $rows[11]['recrutingCompany']['name']);
    $this->assertNull($rows[11]['contactCompany']);
    $this->assertSame('Shared contact', $rows[11]['contactRecrutingCompany']['name']);

    $response = $this->app->handle(
      $this->makeRequest('GET', $path, [], [], $this->makeToken(['loginid' => 30])),
    );
    $this->assertSame(200, $response->getStatusCode());
    $this->assertSame([12], array_column($this->jsonBody($response), 'resumeId'));
    $response = $this->app->handle(
      $this->makeRequest('GET', $path, [], [], $this->makeToken(['loginid' => 40])),
    );
    $this->assertSame(200, $response->getStatusCode());
    $this->assertSame([], $this->jsonBody($response));
  }

  /** @dataProvider listPaths */
  public function testListPreservesCompleteResponseAndLatestHistoryAcrossProfiles(
    string $path,
  ): void {
    $this->pdo->exec("
      INSERT INTO users (userid, loginid, name) VALUES (2, 20, 'First'), (3, 20, 'Second');
      INSERT OR REPLACE INTO states (stateid, text) VALUES (1, 'Applied'), (2, 'Interview'), (3, 'Offer');
      INSERT INTO companies (companyId, name, city, street, houseNumber, postalCode, isrecruter, ref) VALUES
        (10, 'Company', 'Berlin', 'Main', '10a', '10115', 0, 20),
        (11, 'Recruiter', 'Bonn', 'Side', '22', '53111', 1, 20);
      INSERT INTO contacts (contactid, anrede, title, vorname, zusatzname, name, email, phone, mobile, company, ref) VALUES
        (30, 1, 'Dr', 'Alex', 'A', 'Smith', 'alex@example.test', '123', '456', 10, 20),
        (31, 2, 'Prof', 'Sam', 'B', 'Jones', 'sam@example.test', '789', '012', 11, 20);
      INSERT INTO resumes (resumeId, ref, position, stateId, link, comment, created, companyId, parentCompanyId, contactCompanyId, contactParentCompanyId) VALUES
        (100, 2, 'Developer', 3, 'https://example.test/one', 'First comment', '2026-01-01', 10, 11, 30, 31),
        (101, 3, 'Designer', 1, 'https://example.test/two', 'Second comment', '2026-02-01', 11, 10, 31, 30),
        (102, 3, 'No history', 3, NULL, NULL, '2026-03-01', NULL, NULL, NULL, NULL);
      INSERT INTO history (historyid, resumeid, stateid, date) VALUES
        (1, 100, 1, '2026-12-01'), (2, 101, 2, '2026-12-02'),
        (3, 100, 2, '2026-01-01'), (4, 101, 3, '2026-01-02');
    ");
    $company = [
      'companyId' => 10,
      'name' => 'Company',
      'city' => 'Berlin',
      'street' => 'Main',
      'houseNumber' => '10a',
      'postalCode' => '10115',
      'isRecruter' => false,
      'ref' => 20,
    ];
    $recruiter = [
      'companyId' => 11,
      'name' => 'Recruiter',
      'city' => 'Bonn',
      'street' => 'Side',
      'houseNumber' => '22',
      'postalCode' => '53111',
      'isRecruter' => true,
      'ref' => 20,
    ];
    $contact = [
      'contactid' => 30,
      'anrede' => 1,
      'title' => 'Dr',
      'vorname' => 'Alex',
      'zusatzname' => 'A',
      'name' => 'Smith',
      'email' => 'alex@example.test',
      'phone' => '123',
      'mobile' => '456',
    ];
    $recruiterContact = [
      'contactid' => 31,
      'anrede' => 2,
      'title' => 'Prof',
      'vorname' => 'Sam',
      'zusatzname' => 'B',
      'name' => 'Jones',
      'email' => 'sam@example.test',
      'phone' => '789',
      'mobile' => '012',
    ];
    $expected = [
      100 => [
        'resumeId' => 100,
        'ref' => 2,
        'position' => 'Developer',
        'stateId' => 2,
        'stateText' => 'Interview',
        'link' => 'https://example.test/one',
        'comment' => 'First comment',
        'created' => '2026-01-01',
        'company' => $company,
        'recrutingCompany' => $recruiter,
        'contactCompany' => $contact,
        'contactRecrutingCompany' => $recruiterContact,
      ],
      101 => [
        'resumeId' => 101,
        'ref' => 3,
        'position' => 'Designer',
        'stateId' => 3,
        'stateText' => 'Offer',
        'link' => 'https://example.test/two',
        'comment' => 'Second comment',
        'created' => '2026-02-01',
        'company' => $recruiter,
        'recrutingCompany' => $company,
        'contactCompany' => $recruiterContact,
        'contactRecrutingCompany' => $contact,
      ],
      102 => [
        'resumeId' => 102,
        'ref' => 3,
        'position' => 'No history',
        'stateId' => 0,
        'stateText' => null,
        'link' => null,
        'comment' => null,
        'created' => '2026-03-01',
        'company' => null,
        'recrutingCompany' => null,
        'contactCompany' => null,
        'contactRecrutingCompany' => null,
      ],
    ];
    $response = $this->app->handle(
      $this->makeRequest('GET', $path, [], [], $this->makeToken(['loginid' => 20])),
    );
    $this->assertSame(200, $response->getStatusCode());
    $rows = $this->jsonBody($response);
    $this->assertCount(3, $rows);
    $indexed = array_column($rows, null, 'resumeId');
    ksort($indexed);
    $this->assertSame($expected, $indexed);
  }

  public function testUpdateOrCreateResumeRequiresAuth(): void
  {
    $request = $this->makeRequest('POST', '/updateOrCreateResume', ['position' => 'Dev']);
    $response = $this->service->updateOrCreateResume($request, $this->makeResponse());

    $this->assertSame(401, $response->getStatusCode());
    $this->assertFalse($this->jsonBody($response)['success']);
  }

  public function testInsertResumeSuccessfully(): void
  {
    $request = $this->makeAuthRequest('POST', '/updateOrCreateResume', [
      'position' => 'Senior Developer',
      'company' => ['name' => 'Tech Solutions Inc.'],
      'stateId' => 1,
    ]);
    $response = $this->service->updateOrCreateResume($request, $this->makeResponse());

    $this->assertSame(200, $response->getStatusCode());
    $body = $this->jsonBody($response);
    $this->assertTrue($body['success']);
    $this->assertGreaterThan(0, $body['resumeId']);

    // Firma angelegt
    $companies = (int) $this->pdo->query('SELECT COUNT(*) FROM companies')->fetchColumn();
    $this->assertSame(1, $companies);

    // Resume inkl. stateId angelegt (Node-Parität; war vorher nicht enthalten)
    $resume = $this->pdo
      ->query('SELECT ref, position, stateId, created FROM resumes')
      ->fetch(PDO::FETCH_ASSOC);
    $this->assertSame(1, (int) $resume['ref']);
    $this->assertSame('Senior Developer', $resume['position']);
    $this->assertSame(1, (int) $resume['stateId']);
    $this->assertNotEmpty($resume['created']);

    // History-Eintrag, weil stateId > 0
    $history = (int) $this->pdo->query('SELECT COUNT(*) FROM history')->fetchColumn();
    $this->assertSame(1, $history);
  }

  public function testUpdateResumeSuccessfully(): void
  {
    $this->pdo->exec(
      "INSERT INTO resumes (resumeId, ref, position, stateId, created)
       VALUES (7, 1, 'Old Position', 0, '2026-01-01 10:00:00')",
    );

    $request = $this->makeAuthRequest('POST', '/updateOrCreateResume', [
      'resumeId' => 7,
      'position' => 'New Position',
      'stateId' => 20,
    ]);
    $response = $this->service->updateOrCreateResume($request, $this->makeResponse());

    $this->assertSame(200, $response->getStatusCode());
    $body = $this->jsonBody($response);
    $this->assertTrue($body['success']);
    $this->assertSame(7, $body['resumeId']);

    $resume = $this->pdo
      ->query('SELECT position, stateId FROM resumes WHERE resumeId = 7')
      ->fetch(PDO::FETCH_ASSOC);
    $this->assertSame('New Position', $resume['position']);
    $this->assertSame(20, (int) $resume['stateId']);
  }

  /* ----------------------------------------------------------------------
   * changeResumeStatus
   * -------------------------------------------------------------------- */

  private function insertResume(int $id, int $ref, int $stateId): void
  {
    $st = $this->pdo->prepare(
      'INSERT INTO resumes (resumeId, ref, position, stateId, created)
       VALUES (:id, :ref, :pos, :sid, :created)',
    );
    $st->execute([
      'id' => $id,
      'ref' => $ref,
      'pos' => 'Entwickler',
      'sid' => $stateId,
      'created' => '2026-01-01 10:00:00',
    ]);
  }

  public function testChangeResumeStatusRequiresToken(): void
  {
    $request = $this->makeRequest('POST', '/changeResumeStatus', [
      'resumeId' => 1,
      'stateId' => 2,
      'date' => '2026-02-03',
    ]);

    $response = $this->service->changeResumeStatus($request, $this->makeResponse());

    $this->assertSame(401, $response->getStatusCode());
    $this->assertSame(
      ['success' => false, 'error' => 'backend.error.auth.unauthorized'],
      $this->jsonBody($response),
    );
  }

  public function testChangeResumeStatusRequiresStateAndDate(): void
  {
    $request = $this->makeAuthRequest('POST', '/changeResumeStatus', ['resumeId' => 1]);

    $response = $this->service->changeResumeStatus($request, $this->makeResponse());

    $this->assertSame(400, $response->getStatusCode());
    $this->assertSame(
      ['success' => false, 'error' => 'backend.error.validation.missingData'],
      $this->jsonBody($response),
    );
  }

  public function testChangeResumeStatusReturns401ForUnknownUser(): void
  {
    // Token mit loginid, das in der users-Tabelle nicht existiert
    $token = $this->makeToken(['loginid' => 999]);
    $request = $this->makeRequest(
      'POST',
      '/changeResumeStatus',
      [
        'resumeId' => 1,
        'stateId' => 2,
        'date' => '2026-02-03',
        'expectedStateId' => 0,
      ],
      [],
      $token,
    );

    $response = $this->service->changeResumeStatus($request, $this->makeResponse());

    $this->assertSame(401, $response->getStatusCode());
    $this->assertSame(
      ['success' => false, 'error' => 'backend.error.auth.unauthorized'],
      $this->jsonBody($response),
    );
  }

  public function testChangeResumeStatusReturns404WhenResumeMissing(): void
  {
    $request = $this->makeAuthRequest('POST', '/changeResumeStatus', [
      'resumeId' => 999,
      'stateId' => 2,
      'date' => '2026-02-03',
      'expectedStateId' => 0,
    ]);

    $response = $this->service->changeResumeStatus($request, $this->makeResponse());

    $this->assertSame(404, $response->getStatusCode());
    $this->assertSame(
      ['success' => false, 'error' => 'backend.error.notFound.applicationNotFound'],
      $this->jsonBody($response),
    );
  }

  public function testChangeResumeStatusReturns404ForForeignResume(): void
  {
    // ref = 2 gehört zu einem anderen Nutzer (Test-User hat userid 1)
    $this->insertResume(10, 2, 1);

    $request = $this->makeAuthRequest('POST', '/changeResumeStatus', [
      'resumeId' => 10,
      'stateId' => 2,
      'date' => '2026-02-03',
      'expectedStateId' => 1,
    ]);

    $response = $this->service->changeResumeStatus($request, $this->makeResponse());

    $this->assertSame(404, $response->getStatusCode());
    $this->assertSame(
      ['success' => false, 'error' => 'backend.error.notFound.applicationNotFound'],
      $this->jsonBody($response),
    );
  }

  public function testChangeResumeStatusReturns400WhenStateAlreadySet(): void
  {
    $this->insertResume(11, 1, 2);
    $this->pdo->exec("INSERT INTO history (resumeid, stateid, date) VALUES (11, 2, '2026-01-01')");

    $request = $this->makeAuthRequest('POST', '/changeResumeStatus', [
      'resumeId' => 11,
      'stateId' => 2,
      'date' => '2026-02-03',
      'expectedStateId' => 2,
    ]);

    $response = $this->service->changeResumeStatus($request, $this->makeResponse());

    $this->assertSame(400, $response->getStatusCode());
    $this->assertSame(
      ['success' => false, 'error' => 'backend.error.conflict.statusAlreadySet'],
      $this->jsonBody($response),
    );

    // Kein History-Eintrag bei unverändertem Status
    $history = (int) $this->pdo->query('SELECT COUNT(*) FROM history')->fetchColumn();
    $this->assertSame(1, $history);
  }

  public function testChangeResumeStatusUpdatesResumeAndWritesHistory(): void
  {
    $this->insertResume(12, 1, 0);

    $request = $this->makeAuthRequest('POST', '/changeResumeStatus', [
      'resumeId' => 12,
      'stateId' => 3,
      'date' => '2026-03-04',
      'expectedStateId' => 0,
    ]);

    $response = $this->service->changeResumeStatus($request, $this->makeResponse());

    $this->assertSame(200, $response->getStatusCode());
    $this->assertSame(
      ['success' => true, 'message' => 'backend.success.status.changed'],
      $this->jsonBody($response),
    );

    $stateId = $this->pdo->query('SELECT stateId FROM resumes WHERE resumeId = 12')->fetchColumn();
    $this->assertSame(3, (int) $stateId);

    $history = $this->pdo
      ->query('SELECT resumeid, stateid, date FROM history WHERE resumeid = 12')
      ->fetch(PDO::FETCH_ASSOC);
    $this->assertSame(3, (int) $history['stateid']);
    $this->assertSame('2026-03-04', $history['date']);
  }

  public function testChangeResumeStatusWritesAuditLogRow(): void
  {
    $this->insertResume(13, 1, 0);

    $request = $this->makeAuthRequest('POST', '/changeResumeStatus', [
      'resumeId' => 13,
      'stateId' => 4,
      'date' => '2026-03-05',
      'expectedStateId' => 0,
    ]);
    $response = $this->service->changeResumeStatus($request, $this->makeResponse());

    $this->assertSame(200, $response->getStatusCode());

    $rows = $this->pdo->query('SELECT * FROM audit_log')->fetchAll();
    $this->assertCount(1, $rows);
    $this->assertSame('status_change', $rows[0]['action']);
    $this->assertSame(1, (int) $rows[0]['loginid']);

    $meta = json_decode((string) $rows[0]['meta'], true);
    $this->assertSame(13, $meta['resumeId']);
    $this->assertSame(0, $meta['from']);
    $this->assertSame(4, $meta['to']);

    // Kein PII (kein Name/E-Mail des Bewerbers) im Meta.
    $this->assertStringNotContainsString('John', (string) $rows[0]['meta']);
  }

  /* ----------------------------------------------------------------------
   * upsertCompany - Bool-Cast des Recruter-Flags (H-25, php:S2761)
   * -------------------------------------------------------------------- */

  /**
   * @dataProvider recruterProvider
   */
  public function testUpsertCompanyCastsIsRecruterToBool(mixed $input, int $expected): void
  {
    $request = $this->makeAuthRequest('POST', '/updateOrCreateResume', [
      'position' => 'Entwickler',
      'company' => ['name' => 'ACME', 'isRecruter' => $input],
    ]);
    $response = $this->service->updateOrCreateResume($request, $this->makeResponse());

    $this->assertSame(200, $response->getStatusCode());
    $this->assertSame(
      $expected,
      (int) $this->pdo->query('SELECT isrecruter FROM companies')->fetchColumn(),
    );
  }

  public static function recruterProvider(): array
  {
    return [
      'true -> 1' => [true, 1],
      'String "1" -> 1' => ['1', 1],
      'String "recruiting" -> 1' => ['recruiting', 1],
      'false -> 0' => [false, 0],
      '0 -> 0' => [0, 0],
      'String "0" -> 0' => ['0', 0],
      'leerer String -> 0' => ['', 0],
    ];
  }

  public function testUpsertCompanyDefaultsToZeroWithoutRecruterFlag(): void
  {
    $request = $this->makeAuthRequest('POST', '/updateOrCreateResume', [
      'position' => 'Entwickler',
      'company' => ['name' => 'ACME'],
    ]);
    $response = $this->service->updateOrCreateResume($request, $this->makeResponse());

    $this->assertSame(200, $response->getStatusCode());
    $this->assertSame(
      0,
      (int) $this->pdo->query('SELECT isrecruter FROM companies')->fetchColumn(),
    );
  }
}

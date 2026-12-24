<?php

declare(strict_types=1);

use App\Controllers\HistoryController;
use App\Controllers\ResumeController;
use App\Services\HistoryService;
use App\Services\ResumeService;
use PHPUnit\Framework\TestCase;
use Psr\Container\ContainerInterface;
use Psr\Http\Message\ResponseInterface;
use Slim\App;
use Slim\Factory\AppFactory;
use Slim\Psr7\Factory\ServerRequestFactory;

/** Exercises the registered routes with real services and an isolated database. */
final class HistoryDispatchTest extends TestCase
{
  use TestHelpers;

  private PDO $db;
  private App $app;

  protected function setUp(): void
  {
    $this->db = new PDO('sqlite::memory:');
    $this->db->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $this->db->exec('CREATE TABLE users (userid INTEGER PRIMARY KEY, loginid INTEGER)');
    $this->db->exec(
      'CREATE TABLE resumes (resumeId INTEGER PRIMARY KEY, ref INTEGER, stateId INTEGER)',
    );
    $this->db->exec('CREATE TABLE states (stateid INTEGER PRIMARY KEY, text TEXT)');
    $this->db->exec(
      'CREATE TABLE history (historyid INTEGER PRIMARY KEY, resumeid INTEGER, date TEXT, stateid INTEGER)',
    );
    $this->db->exec(
      'CREATE TABLE audit_log (id INTEGER PRIMARY KEY, loginid INTEGER, action TEXT, ip_hash TEXT, user_agent TEXT, meta TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP)',
    );
    $this->db->exec('INSERT INTO users VALUES (11, 101), (22, 202)');
    $this->db->exec('INSERT INTO resumes VALUES (7, 11, 1), (8, 22, 1)');
    $this->db->exec("INSERT INTO states VALUES (1, 'Applied'), (2, 'Interview')");
    $this->db->exec(
      "INSERT INTO history (resumeid, date, stateid) VALUES (7, '2026-01-01', 1), (8, '2026-01-02', 1)",
    );

    // Controllers currently construct their own DB; inject the actual services without connecting externally.
    $history = (new ReflectionClass(HistoryController::class))->newInstanceWithoutConstructor();
    (new ReflectionProperty(HistoryController::class, 'service'))->setValue(
      $history,
      new HistoryService($this->db),
    );
    $resume = (new ReflectionClass(ResumeController::class))->newInstanceWithoutConstructor();
    (new ReflectionProperty(ResumeController::class, 'service'))->setValue(
      $resume,
      new ResumeService($this->db),
    );
    $container = new class ($history, $resume) implements ContainerInterface {
      public function __construct(
        private HistoryController $history,
        private ResumeController $resume,
      ) {}
      public function get(string $id): mixed
      {
        return match ($id) {
          HistoryController::class => $this->history,
          ResumeController::class => $this->resume,
          default => throw new RuntimeException('Unexpected container entry: ' . $id),
        };
      }
      public function has(string $id): bool
      {
        return in_array($id, [HistoryController::class, ResumeController::class], true);
      }
    };
    $this->app = AppFactory::create(null, $container);
    $registerRoutes = require __DIR__ . '/../../src/Routes/api.php';
    $registerRoutes($this->app);
    $this->app->addBodyParsingMiddleware();
    $this->app->addRoutingMiddleware();
    $this->app->addErrorMiddleware(false, false, false);
  }

  private function dispatch(
    string $method,
    string $path,
    array $body = [],
    array $query = [],
    bool $auth = true,
  ): ResponseInterface {
    $token = $auth ? $this->makeToken(['loginid' => 101, 'userid' => 11]) : null;
    return $this->app->handle($this->makeRequest($method, $path, $body, $query, $token));
  }

  private function dispatchEncoded(
    string $path,
    string $contentType,
    string $body,
  ): ResponseInterface {
    $request = (new ServerRequestFactory())
      ->createServerRequest('POST', $path)
      ->withHeader('Content-Type', $contentType)
      ->withCookieParams(['token' => $this->makeToken(['loginid' => 101, 'userid' => 11])]);
    $request->getBody()->write($body);
    $request->getBody()->rewind();

    return $this->app->handle($request);
  }

  private function assertJsonError(
    ResponseInterface $response,
    int $status,
    ?string $key = null,
  ): void {
    self::assertSame($status, $response->getStatusCode());
    self::assertStringContainsString('application/json', $response->getHeaderLine('Content-Type'));
    $body = $this->jsonBody($response);
    self::assertFalse($body['success']);
    self::assertNotEmpty($body['error']);
    if ($key !== null) {
      self::assertSame($key, $body['error']);
    }
  }

  public static function lookupRoutes(): array
  {
    return [
      'canonical' => ['GET', '/resume/7/history', [], []],
      'existing path alias' => ['GET', '/history/7', [], []],
      'legacy GET' => ['GET', '/getHistoryByResumeId', [], ['resumeId' => 7]],
      'legacy POST' => ['POST', '/getHistoryByResumeId', ['resumeId' => 7], []],
    ];
  }

  /** @dataProvider lookupRoutes */
  public function testOwnerCanReadEveryHistoryAlias(
    string $method,
    string $path,
    array $body,
    array $query,
  ): void {
    $response = $this->dispatch($method, $path, $body, $query);
    self::assertSame(200, $response->getStatusCode());
    self::assertSame([['date' => '2026-01-01', 'status' => 'Applied']], $this->jsonBody($response));
  }

  public static function foreignLookupRoutes(): array
  {
    return [
      ['GET', '/resume/8/history', [], []],
      ['GET', '/history/8', [], []],
      ['GET', '/getHistoryByResumeId', [], ['resumeId' => 8]],
      ['POST', '/getHistoryByResumeId', ['resumeId' => 8], []],
    ];
  }

  /** @dataProvider foreignLookupRoutes */
  public function testForeignHistoryIsNotDisclosed(
    string $method,
    string $path,
    array $body,
    array $query,
  ): void {
    $foreign = $this->dispatch($method, $path, $body, $query);
    $missing = $this->dispatch(
      $method,
      str_replace('/8', '/999', $path),
      $body ? ['resumeId' => 999] : [],
      $query ? ['resumeId' => 999] : [],
    );
    $this->assertJsonError($foreign, 404);
    $this->assertJsonError($missing, 404);
    self::assertSame($this->jsonBody($missing), $this->jsonBody($foreign));
  }

  /** @dataProvider lookupRoutes */
  public function testAnonymousHistoryRequestsAreRejected(
    string $method,
    string $path,
    array $body,
    array $query,
  ): void {
    $this->assertJsonError($this->dispatch($method, $path, $body, $query, false), 401);
  }

  public function testStatusTransitionUpdatesHistoryForProfileOwner(): void
  {
    $response = $this->dispatch('POST', '/changeResumeStatus', [
      'resumeId' => 7,
      'stateId' => 2,
      'date' => '2026-02-03',
      'expectedStateId' => 1,
    ]);
    self::assertSame(200, $response->getStatusCode());
    self::assertSame(
      2,
      (int) $this->db->query('SELECT stateId FROM resumes WHERE resumeId = 7')->fetchColumn(),
    );
    self::assertSame(
      1,
      (int) $this->db
        ->query(
          "SELECT COUNT(*) FROM history WHERE resumeid = 7 AND stateid = 2 AND date = '2026-02-03'",
        )
        ->fetchColumn(),
    );
  }

  public static function writeRoutes(): array
  {
    return [['/addHistory'], ['/history']];
  }

  /** @dataProvider writeRoutes */
  public function testLegacyWritesUseStatusTransition(string $path): void
  {
    $response = $this->dispatch('POST', $path, [
      'resume_id' => 7,
      'description' => 2,
      'expectedStateId' => 1,
    ]);
    self::assertContains($response->getStatusCode(), [200, 201]);
    self::assertSame(
      2,
      (int) $this->db->query('SELECT stateId FROM resumes WHERE resumeId = 7')->fetchColumn(),
    );
    self::assertSame(
      1,
      (int) $this->db
        ->query('SELECT COUNT(*) FROM history WHERE resumeid = 7 AND stateid = 2')
        ->fetchColumn(),
    );
  }

  /** @dataProvider writeRoutes */
  public function testLegacyWritesRejectUnknownStateWithoutMutation(string $path): void
  {
    $historyBefore = (int) $this->db->query('SELECT COUNT(*) FROM history')->fetchColumn();

    $response = $this->dispatch('POST', $path, [
      'resume_id' => 7,
      'description' => 999,
      'expectedStateId' => 1,
    ]);

    $this->assertJsonError($response, 400, 'backend.error.validation.invalidState');
    self::assertSame(
      1,
      (int) $this->db->query('SELECT stateId FROM resumes WHERE resumeId = 7')->fetchColumn(),
    );
    self::assertSame(
      $historyBefore,
      (int) $this->db->query('SELECT COUNT(*) FROM history')->fetchColumn(),
    );
  }

  /** @dataProvider writeRoutes */
  public function testLegacyWritesRejectForeignRequests(string $path): void
  {
    $foreign = $this->dispatch('POST', $path, [
      'resume_id' => 8,
      'description' => 2,
      'expectedStateId' => 1,
    ]);
    $missing = $this->dispatch('POST', $path, [
      'resume_id' => 999,
      'description' => 2,
      'expectedStateId' => 1,
    ]);
    $this->assertJsonError($foreign, 404, 'backend.error.notFound.applicationNotFound');
    $this->assertJsonError($missing, 404, 'backend.error.notFound.applicationNotFound');
    self::assertSame($this->jsonBody($missing), $this->jsonBody($foreign));
    self::assertSame(2, (int) $this->db->query('SELECT COUNT(*) FROM history')->fetchColumn());
  }

  /** @dataProvider writeRoutes */
  public function testLegacyWritesRejectAnonymousRequests(string $path): void
  {
    $this->assertJsonError(
      $this->dispatch('POST', $path, ['resume_id' => 7, 'description' => 2], [], false),
      401,
      'backend.error.auth.unauthorized',
    );
    self::assertSame(2, (int) $this->db->query('SELECT COUNT(*) FROM history')->fetchColumn());
  }

  public static function invalidStatusRequests(): array
  {
    return [
      'anonymous' => [
        ['resumeId' => 7, 'stateId' => 2, 'date' => '2026-02-03', 'expectedStateId' => 1],
        false,
        401,
        'backend.error.auth.unauthorized',
      ],
      'foreign' => [
        ['resumeId' => 8, 'stateId' => 2, 'date' => '2026-02-03', 'expectedStateId' => 1],
        true,
        404,
        'backend.error.notFound.applicationNotFound',
      ],
      'missing fields' => [['resumeId' => 7], true, 400, 'backend.error.validation.missingData'],
    ];
  }

  public function testForeignAndMissingStatusTransitionsAreIndistinguishable(): void
  {
    $body = ['resumeId' => 8, 'stateId' => 2, 'date' => '2026-02-03', 'expectedStateId' => 1];
    $foreign = $this->dispatch('POST', '/changeResumeStatus', $body);
    $body['resumeId'] = 999;
    $missing = $this->dispatch('POST', '/changeResumeStatus', $body);
    $this->assertJsonError($foreign, 404, 'backend.error.notFound.applicationNotFound');
    $this->assertJsonError($missing, 404, 'backend.error.notFound.applicationNotFound');
    self::assertSame($this->jsonBody($missing), $this->jsonBody($foreign));
    self::assertSame(2, (int) $this->db->query('SELECT COUNT(*) FROM history')->fetchColumn());
    self::assertSame(
      1,
      (int) $this->db->query('SELECT stateId FROM resumes WHERE resumeId = 8')->fetchColumn(),
    );
  }

  /** @dataProvider lookupRoutes */
  public function testDuplicateLoginCannotReadHistory(
    string $method,
    string $path,
    array $body,
    array $query,
  ): void {
    $this->db->exec('INSERT INTO users VALUES (33, 101)');
    $response = $this->dispatch($method, $path, $body, $query);
    $this->assertJsonError($response, 409, 'backend.error.conflict.ambiguousProfile');
  }

  public static function transitionRoutes(): array
  {
    return [
      'status' => [
        '/changeResumeStatus',
        ['resumeId' => 7, 'stateId' => 2, 'date' => '2026-02-03', 'expectedStateId' => 1],
      ],
      'addHistory' => [
        '/addHistory',
        ['resume_id' => 7, 'description' => 2, 'expectedStateId' => 1],
      ],
      'history' => ['/history', ['resume_id' => 7, 'description' => 2, 'expectedStateId' => 1]],
    ];
  }

  /** @dataProvider transitionRoutes */
  public function testDuplicateLoginCannotWriteHistory(string $path, array $body): void
  {
    $this->db->exec('INSERT INTO users VALUES (33, 101)');
    $response = $this->dispatch('POST', $path, $body);
    $this->assertJsonError($response, 409, 'backend.error.conflict.ambiguousProfile');
    self::assertSame(
      1,
      (int) $this->db->query('SELECT stateId FROM resumes WHERE resumeId = 7')->fetchColumn(),
    );
    self::assertSame(2, (int) $this->db->query('SELECT COUNT(*) FROM history')->fetchColumn());
  }

  /** @dataProvider transitionRoutes */
  public function testMissingProfileCannotWriteHistory(string $path, array $body): void
  {
    $this->db->exec('DELETE FROM users WHERE loginid = 101');
    $response = $this->dispatch('POST', $path, $body);
    $this->assertJsonError($response, 401, 'backend.error.auth.unauthorized');
    self::assertSame(
      1,
      (int) $this->db->query('SELECT stateId FROM resumes WHERE resumeId = 7')->fetchColumn(),
    );
    self::assertSame(2, (int) $this->db->query('SELECT COUNT(*) FROM history')->fetchColumn());
  }

  /** @dataProvider lookupRoutes */
  public function testMissingProfileCannotReadHistory(
    string $method,
    string $path,
    array $body,
    array $query,
  ): void {
    $this->db->exec('DELETE FROM users WHERE loginid = 101');
    $this->assertJsonError(
      $this->dispatch($method, $path, $body, $query),
      401,
      'backend.error.auth.unauthorized',
    );
  }

  /** @dataProvider transitionRoutes */
  public function testNoHistoryUsesZeroBaseline(string $path, array $body): void
  {
    $this->db->exec('DELETE FROM history WHERE resumeid = 7');
    $this->db->exec('UPDATE resumes SET stateId = 0 WHERE resumeId = 7');
    $body['expectedStateId'] = 0;
    $response = $this->dispatch('POST', $path, $body);
    self::assertContains($response->getStatusCode(), [200, 201]);
    self::assertSame(
      2,
      (int) $this->db->query('SELECT stateId FROM resumes WHERE resumeId = 7')->fetchColumn(),
    );
    self::assertSame(
      1,
      (int) $this->db
        ->query('SELECT COUNT(*) FROM history WHERE resumeid = 7 AND stateid = 2')
        ->fetchColumn(),
    );
  }

  /** @dataProvider transitionRoutes */
  public function testNoHistoryWithNonzeroResumeStateIsDrift(string $path, array $body): void
  {
    $this->db->exec('DELETE FROM history WHERE resumeid = 7');
    $response = $this->dispatch('POST', $path, $body);
    $this->assertJsonError($response, 409, 'backend.error.conflict.statusOutOfSync');
    self::assertSame(
      1,
      (int) $this->db->query('SELECT stateId FROM resumes WHERE resumeId = 7')->fetchColumn(),
    );
    self::assertSame(
      0,
      (int) $this->db->query('SELECT COUNT(*) FROM history WHERE resumeid = 7')->fetchColumn(),
    );
  }

  /** @dataProvider transitionRoutes */
  public function testWritesRequireExpectedState(string $path, array $body): void
  {
    unset($body['expectedStateId']);
    $response = $this->dispatch('POST', $path, $body);
    $this->assertJsonError($response, 400, 'backend.error.validation.missingData');
    self::assertSame(
      1,
      (int) $this->db->query('SELECT stateId FROM resumes WHERE resumeId = 7')->fetchColumn(),
    );
    self::assertSame(2, (int) $this->db->query('SELECT COUNT(*) FROM history')->fetchColumn());
  }

  public static function invalidStatusDates(): array
  {
    return [['not-a-date'], ['2026-02-30'], ['2026/02/28'], ['2026-2-8']];
  }

  /** @dataProvider invalidStatusDates */
  public function testStatusWritesRejectMalformedDatesWithoutMutation(string $date): void
  {
    $requests = [
      [
        '/changeResumeStatus',
        ['resumeId' => 7, 'stateId' => 2, 'expectedStateId' => 1, 'date' => $date],
      ],
      [
        '/addHistory',
        ['resume_id' => 7, 'description' => 2, 'expectedStateId' => 1, 'date' => $date],
      ],
      ['/history', ['resume_id' => 7, 'description' => 2, 'expectedStateId' => 1, 'date' => $date]],
    ];

    foreach ($requests as [$path, $body]) {
      $response = $this->dispatch('POST', $path, $body);
      $this->assertJsonError($response, 400, 'backend.error.validation.missingData');
      self::assertSame(
        1,
        (int) $this->db->query('SELECT stateId FROM resumes WHERE resumeId = 7')->fetchColumn(),
      );
      self::assertSame(2, (int) $this->db->query('SELECT COUNT(*) FROM history')->fetchColumn());
    }
  }

  /** @dataProvider writeRoutes */
  public function testLegacyWritesWithoutExpectedStateAreRejectedWithoutMutation(string $path): void
  {
    $response = $this->dispatch('POST', $path, [
      'resume_id' => 7,
      'description' => 2,
    ]);

    $this->assertJsonError($response, 400, 'backend.error.validation.missingData');
    self::assertSame(
      1,
      (int) $this->db->query('SELECT stateId FROM resumes WHERE resumeId = 7')->fetchColumn(),
    );
    self::assertSame(2, (int) $this->db->query('SELECT COUNT(*) FROM history')->fetchColumn());
  }

  /** @dataProvider writeRoutes */
  public function testLegacyWritesWithoutExpectedStateRejectJsonAndFormBodies(string $path): void
  {
    foreach (
      [
        ['application/json', '{"resume_id":7,"description":2}'],
        ['application/x-www-form-urlencoded', 'resume_id=7&description=2'],
      ]
      as [$contentType, $body]
    ) {
      $response = $this->dispatchEncoded($path, $contentType, $body);
      $this->assertJsonError($response, 400, 'backend.error.validation.missingData');
      self::assertSame(
        1,
        (int) $this->db->query('SELECT stateId FROM resumes WHERE resumeId = 7')->fetchColumn(),
      );
      self::assertSame(2, (int) $this->db->query('SELECT COUNT(*) FROM history')->fetchColumn());
    }
  }

  /** @dataProvider transitionRoutes */
  public function testStaleRetryDoesNotWrite(string $path, array $body): void
  {
    $first = $this->dispatch('POST', $path, $body);
    self::assertContains($first->getStatusCode(), [200, 201]);
    $history = $this->db
      ->query('SELECT * FROM history ORDER BY historyid')
      ->fetchAll(PDO::FETCH_ASSOC);
    $retry = $this->dispatch('POST', $path, $body);
    $this->assertJsonError($retry, 409, 'backend.error.conflict.statusChanged');
    self::assertSame(
      2,
      (int) $this->db->query('SELECT stateId FROM resumes WHERE resumeId = 7')->fetchColumn(),
    );
    self::assertSame(
      $history,
      $this->db->query('SELECT * FROM history ORDER BY historyid')->fetchAll(PDO::FETCH_ASSOC),
    );
  }

  /** @dataProvider transitionRoutes */
  public function testInconsistentLatestHistoryRejectsTransition(string $path, array $body): void
  {
    $this->db->exec("INSERT INTO history (resumeid, date, stateid) VALUES (7, '2026-01-02', 2)");
    $history = $this->db
      ->query('SELECT * FROM history ORDER BY historyid')
      ->fetchAll(PDO::FETCH_ASSOC);
    $response = $this->dispatch('POST', $path, $body);
    $this->assertJsonError($response, 409, 'backend.error.conflict.statusOutOfSync');
    self::assertSame(
      1,
      (int) $this->db->query('SELECT stateId FROM resumes WHERE resumeId = 7')->fetchColumn(),
    );
    self::assertSame(
      $history,
      $this->db->query('SELECT * FROM history ORDER BY historyid')->fetchAll(PDO::FETCH_ASSOC),
    );
  }

  /** @dataProvider invalidStatusRequests */
  public function testStatusErrorsAreJsonAndDoNotChangeData(
    array $body,
    bool $auth,
    int $status,
    string $key,
  ): void {
    $this->assertJsonError(
      $this->dispatch('POST', '/changeResumeStatus', $body, [], $auth),
      $status,
      $key,
    );
    self::assertSame(
      1,
      (int) $this->db->query('SELECT stateId FROM resumes WHERE resumeId = 7')->fetchColumn(),
    );
    self::assertSame(2, (int) $this->db->query('SELECT COUNT(*) FROM history')->fetchColumn());
  }

  public function testHistoryInsertFailureRollsBackStatus(): void
  {
    $this->db->exec(
      "CREATE TRIGGER reject_history BEFORE INSERT ON history BEGIN SELECT RAISE(ABORT, 'history insert failed'); END",
    );
    $response = $this->dispatch('POST', '/changeResumeStatus', [
      'resumeId' => 7,
      'stateId' => 2,
      'date' => '2026-02-03',
      'expectedStateId' => 1,
    ]);
    self::assertSame(
      1,
      (int) $this->db->query('SELECT stateId FROM resumes WHERE resumeId = 7')->fetchColumn(),
    );
    self::assertSame(2, (int) $this->db->query('SELECT COUNT(*) FROM history')->fetchColumn());
    self::assertFalse($this->db->inTransaction());
    $this->assertJsonError($response, 500, 'backend.error.database');
  }
}

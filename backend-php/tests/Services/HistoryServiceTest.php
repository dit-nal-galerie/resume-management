<?php
use PHPUnit\Framework\TestCase;
use App\Services\HistoryService;

class HistoryServiceTest extends TestCase
{
  use TestHelpers;

  private HistoryService $service;
  private PDO $pdo;

  protected function setUp(): void
  {
    $this->pdo = new PDO('sqlite::memory:');
    $this->pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);

    $this->pdo->exec('CREATE TABLE users (userid INTEGER PRIMARY KEY, loginid INTEGER)');
    $this->pdo->exec('INSERT INTO users (userid, loginid) VALUES (1, 1)');
    $this->pdo->exec(
      'CREATE TABLE resumes (resumeId INTEGER PRIMARY KEY AUTOINCREMENT, ref INTEGER, stateid INTEGER DEFAULT 0)',
    );
    $this->pdo->exec('CREATE TABLE states (stateid INTEGER PRIMARY KEY, text TEXT)');
    $this->pdo->exec(
      'CREATE TABLE audit_log (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        loginid INTEGER,
        action TEXT NOT NULL,
        ip_hash TEXT,
        user_agent TEXT,
        meta TEXT,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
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

    $this->service = new HistoryService($this->pdo);
  }

  public function testAddHistory(): void
  {
    $this->pdo->exec('INSERT INTO resumes (resumeId, ref) VALUES (1, 1)');
    $this->pdo->exec("INSERT INTO states (stateid, text) VALUES (10, 'gesendet')");
    $request = $this->makeAuthRequest('POST', '/addHistory', [
      'resume_id' => 1,
      'description' => 10,
      'expectedStateId' => 0,
    ]);
    $response = $this->service->addHistory($request, $this->makeResponse());

    $this->assertSame(201, $response->getStatusCode());
    $body = $this->jsonBody($response);
    $this->assertTrue($body['success']);

    $count = $this->pdo->query('SELECT COUNT(*) FROM history')->fetchColumn();
    $date = $this->pdo->query('SELECT date FROM history')->fetchColumn();
    $this->assertSame(1, (int) $count);
    $this->assertNotEmpty($date); // date ist NOT NULL und wird jetzt mitgeschrieben
    $this->assertSame(
      10,
      (int) $this->pdo->query('SELECT stateid FROM resumes WHERE resumeId = 1')->fetchColumn(),
    );
  }

  public function testAddHistoryRequiresFields(): void
  {
    $request = $this->makeAuthRequest('POST', '/addHistory', ['resume_id' => 1]);
    $response = $this->service->addHistory($request, $this->makeResponse());

    $this->assertSame(400, $response->getStatusCode());
    $this->assertSame(
      ['success' => false, 'error' => 'backend.error.validation.missingData'],
      $this->jsonBody($response),
    );
  }

  public function testGetHistoryByResume(): void
  {
    $this->pdo->exec('INSERT INTO resumes (resumeId, ref) VALUES (1, 1)');
    $this->pdo->exec("INSERT INTO states (stateid, text) VALUES (10, 'gesendet')");
    $this->pdo->exec("INSERT INTO history (resumeid, date, stateid) VALUES (1, '2026-01-01', 10)");

    $request = $this->makeAuthRequest('GET', '/getHistoryByResume', [], ['resumeId' => 1]);
    $response = $this->service->getHistoryByResume($request, $this->makeResponse());

    $this->assertSame(200, $response->getStatusCode());
    $entries = $this->jsonBody($response);
    $this->assertCount(1, $entries);
    $this->assertSame('gesendet', $entries[0]['status']);
  }

  public function testGetHistoryRequiresAuth(): void
  {
    $request = $this->makeRequest('GET', '/getHistoryByResume', [], ['resumeId' => 1]);
    $response = $this->service->getHistoryByResume($request, $this->makeResponse());

    $this->assertSame(401, $response->getStatusCode());
    $this->assertSame(
      ['success' => false, 'error' => 'backend.error.auth.unauthorized'],
      $this->jsonBody($response),
    );
  }

  public function testGetHistoryWithoutPermission(): void
  {
    // Resume gehört einem anderen User (ref = 99), JWT sagt loginid = 1
    $this->pdo->exec('INSERT INTO resumes (resumeId, ref) VALUES (1, 99)');

    $request = $this->makeAuthRequest('GET', '/getHistoryByResume', [], ['resumeId' => 1]);
    $response = $this->service->getHistoryByResume($request, $this->makeResponse());

    $this->assertSame(404, $response->getStatusCode());
    $this->assertFalse($this->jsonBody($response)['success'] ?? false);
  }
}
